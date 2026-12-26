import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { extractText } from 'unpdf';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
  firestoreDatabaseId?: string;
};

const BOOTSTRAPPED_ADMIN_EMAIL = 'm.m.ramezan123@gmail.com';
type RoleLevel = 'L1' | 'L2' | 'L3' | 'L4';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const app = express();
app.use(express.json({ limit: '15mb' }));

interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  authRole?: RoleLevel;
}

// Per-UID sliding window rate limiter for AI endpoints (20 requests / 60s)
const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_REQUESTS = 20;
const aiRateStore = new Map<string, number[]>();

// Short-TTL role lookup cache (30s) keyed by UID
const ROLE_CACHE_TTL_MS = 30_000;
const roleCache = new Map<string, { role: RoleLevel; expiresAt: number }>();

function isValidRole(value: unknown): value is RoleLevel {
  return value === 'L1' || value === 'L2' || value === 'L3' || value === 'L4';
}

async function resolveVerifiedUserRole(
  uid: string,
  email: string | undefined,
  emailVerified: boolean | undefined,
  idToken: string
): Promise<RoleLevel> {
  if (emailVerified && email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return 'L1';
  }

  const now = Date.now();
  const cached = roleCache.get(uid);
  if (cached && cached.expiresAt > now) {
    return cached.role;
  }

  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const projectId = encodeURIComponent(firebaseConfig.projectId);
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/users/${encodeURIComponent(uid)}`;

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        fields?: { roleLevel?: { stringValue?: string } };
      };
      const dbRole = json?.fields?.roleLevel?.stringValue;
      const resolved: RoleLevel = isValidRole(dbRole) ? dbRole : 'L4';
      roleCache.set(uid, { role: resolved, expiresAt: now + ROLE_CACHE_TTL_MS });
      return resolved;
    }
  } catch (err) {
    console.warn('Role lookup via Firestore REST failed; defaulting to L4:', err instanceof Error ? err.message : err);
  }
  return 'L4';
}

function sanitizeSnapshotForRole(snapshot: unknown, role: RoleLevel): Record<string, unknown> {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return {};
  }
  if (role === 'L1') {
    return snapshot as Record<string, unknown>;
  }
  const copy: Record<string, unknown> = { ...(snapshot as Record<string, unknown>) };
  const restrictedKeys = [
    'budgetItems',
    'budgetSummary',
    'budgetTotalToman',
    'budgetVarianceToman',
    'hotCostToman',
    'purchaseOrders',
    'crewPrivate',
    'crewPrivateMap',
    'dailyRates',
  ];
  for (const key of restrictedKeys) {
    if (key in copy) {
      delete copy[key];
    }
  }
  return copy;
}

function checkRateLimit(uid: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = aiRateStore.get(uid) ?? [];
  const recent = existing.filter((ts) => now - ts < AI_RATE_WINDOW_MS);
  if (recent.length >= AI_RATE_MAX_REQUESTS) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((AI_RATE_WINDOW_MS - (now - oldest)) / 1000));
    aiRateStore.set(uid, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  aiRateStore.set(uid, recent);
  return { allowed: true, retryAfterSec: 0 };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'دسترسی غیرمجاز: توکن احراز هویت معتبر ارسال نشده است.',
    });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({
      ok: false,
      error: 'توکن احراز هویت نامعتبر است.',
    });
    return;
  }

  try {
    // verifyIdToken(token) without checkRevoked requires zero IAM permissions
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.authUid = decoded.uid;
    req.authEmail = decoded.email;
    req.authRole = await resolveVerifiedUserRole(
      decoded.uid,
      decoded.email,
      decoded.email_verified,
      idToken
    );

    const rate = checkRateLimit(decoded.uid);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        ok: false,
        error: `تعداد درخواست‌های هوش مصنوعی بیش از حد مجاز است. لطفاً ${rate.retryAfterSec} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    next();
  } catch (err) {
    console.warn('Firebase ID token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({
      ok: false,
      error: 'نشست کاربری منقضی شده یا نامعتبر است. لطفاً مجدداً وارد شوید.',
    });
  }
}

function requireRoles(allowed: RoleLevel[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const role = req.authRole ?? 'L4';
    if (!allowed.includes(role)) {
      res.status(403).json({
        ok: false,
        error: `سطح دسترسی شما (${role}) مجوز استفاده از این قابلیت هوش مصنوعی را ندارد.`,
      });
      return;
    }
    next();
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('کلید GEMINI_API_KEY روی سرور تنظیم نشده است. لطفاً در بخش Settings > Secrets کلید را بررسی کنید.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const analysisResponseSchema = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: {
      type: Type.STRING,
      description: 'خلاصه مدیریتی وضعیت تولید فیلم به فارسی روان و حرفه‌ای سینمایی',
    },
    healthStatus: {
      type: Type.STRING,
      enum: ['nominal', 'caution', 'critical'],
      description: 'وضعیت کلی سلامت پروژه',
    },
    bottlenecks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          severity: { type: Type.STRING, enum: ['critical', 'high', 'medium'] },
          department: {
            type: Type.STRING,
            enum: ['management', 'production', 'cinematography', 'editing', 'art_support', 'crew'],
          },
          rootCause: { type: Type.STRING },
          scheduleImpact: { type: Type.STRING },
          budgetImpactToman: { type: Type.INTEGER },
          recommendedAction: { type: Type.STRING },
          autoActionType: {
            type: Type.STRING,
            enum: ['create_task', 'send_alert', 'create_automation'],
          },
          autoTaskTitle: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'severity',
          'department',
          'rootCause',
          'scheduleImpact',
          'budgetImpactToman',
          'recommendedAction',
          'autoActionType',
          'autoTaskTitle',
        ],
      },
    },
    budgetForecast: {
      type: Type.OBJECT,
      properties: {
        projectedVarianceToman: { type: Type.INTEGER },
        riskSummary: { type: Type.STRING },
        savingTips: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['projectedVarianceToman', 'riskSummary', 'savingTips'],
    },
    automationSuggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          triggerEvent: {
            type: Type.STRING,
            enum: ['scene_wrapped', 'task_completed', 'budget_overrun', 'callsheet_published'],
          },
          sourceDepartment: {
            type: Type.STRING,
            enum: ['management', 'production', 'cinematography', 'editing', 'art_support', 'crew'],
          },
          targetDepartment: {
            type: Type.STRING,
            enum: ['management', 'production', 'cinematography', 'editing', 'art_support', 'crew'],
          },
          actionSummary: { type: Type.STRING },
        },
        required: ['name', 'triggerEvent', 'sourceDepartment', 'targetDepartment', 'actionSummary'],
      },
    },
  },
  required: ['executiveSummary', 'healthStatus', 'bottlenecks', 'budgetForecast', 'automationSuggestions'],
};

const breakdownResponseSchema = {
  type: Type.OBJECT,
  properties: {
    synopsis: {
      type: Type.STRING,
      description: 'خلاصه یک‌خطی سکانس برای Stripboard به فارسی',
    },
    elements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'نام عنصر استخراج‌شده به فارسی دقیقاً همان‌طور که در سکانس آمده یا معادل استاندارد سینمایی آن' },
          category: {
            type: Type.STRING,
            enum: ['cast', 'extras', 'props', 'wardrobe', 'makeup', 'vehicles', 'vfx', 'stunts', 'location'],
          },
          quantity: { type: Type.INTEGER },
          notes: { type: Type.STRING },
        },
        required: ['name', 'category', 'quantity'],
      },
    },
  },
  required: ['synopsis', 'elements'],
};

app.post('/api/ai/analyze', requireFirebaseAuth, requireRoles(['L1', 'L2']), async (req: AuthenticatedRequest, res) => {
  try {
    const { snapshot, mode, scenarioPrompt } = req.body ?? {};
    if (!snapshot || typeof snapshot !== 'object') {
      res.status(400).json({ ok: false, error: 'داده‌های وضعیت پروژه برای تحلیل ارسال نشده است.' });
      return;
    }

    const verifiedRole: RoleLevel = req.authRole ?? 'L4';
    const safeSnapshot = sanitizeSnapshotForRole(snapshot, verifiedRole);
    const ai = getGeminiClient();
    const isWhatIf = mode === 'what_if' && typeof scenarioPrompt === 'string' && scenarioPrompt.trim().length > 0;

    const systemInstruction = `شما «دستیار ارشد تولید و برنامه‌ریزی سینما» در پلتفرم کلاکت (Clacket) هستید.
وظیفه شما تحلیل عمیق داده‌های واقعی یک پروژه فیلم‌سازی ۵۰ نفره (ساختار L1 تا L4) از پیش‌تولید تا پست‌پروداکشن است.
- تمامی پاسخ‌ها، تحلیل‌ها، عناوین تسک و پیشنهادهای اصلاحی باید به زبان فارسی شفاف، تخصصی و کاربردی سینمایی باشند.
- مبالغ مالی بر حسب تومان هستند.
- گلوگاه‌ها را بر اساس تعارض واقعی بین Stripboard، گزارش روزانه (DPR)، جدول DOOD، تاخیر تسک‌ها، درصد تاییدیه آفیش (RSVP)، اشباع بار کاری اعضا و هزینه داغ روزانه (Hot Cost) استخراج کنید.
- برای هر گلوگاه یک اقدام اصلاحی دقیق و قابل تبدیل به تسک یا اعلان ارائه دهید.
- اگر کاربر سطح L2 باشد، در بخش پیش‌بینی بودجه عدد دقیق محرمانه ندهید و صرفاً برآورد ریسک عملیاتی ارائه دهید (مگر داده‌های بودجه در snapshot موجود باشد).
- پاسخ را دقیقاً مطابق اسکیمای JSON مشخص‌شده و بدون متن اضافه برگردانید.`;

    const promptText = isWhatIf
      ? `سناریوی شبیه‌سازی بحران (What-If) که مدیر پروژه می‌خواهد اثر زنجیره‌ای آن را بررسی کند:
«${String(scenarioPrompt).slice(0, 600)}»

داده‌های زنده پروژه در لحظه فعلی (سطح احرازشده کاربر: ${verifiedRole}):
${JSON.stringify(safeSnapshot).slice(0, 18000)}

اثر دقیق این سناریو روی جدول زمان‌بندی، کال‌شیت، گلوگاه‌های دپارتمانی، انحراف بودجه (تومان) و قوانین اتومیشن پیشنهادی را تحلیل کن.`
      : `تحلیل جامع و کشف گلوگاه‌های زنده پروژه فیلم‌سازی (سطح احرازشده کاربر: ${verifiedRole}):
${JSON.stringify(safeSnapshot).slice(0, 18000)}

حداقل ۳ تا ۴ گلوگاه کلیدی و واقعی، پیش‌بینی انحراف بودجه به تومان و ۲ تا ۳ قانون اتومیشن پیشنهادی برای اتصال دپارتمان‌های تولید، فیلم‌برداری، هنری و تدوین استخراج کن.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-carbon',
      contents: promptText,
      config: {
        systemInstruction,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        },
        responseMimeType: 'application/json',
        responseSchema: analysisResponseSchema,
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    res.json({ ok: true, data: parsed, model: 'gemini-4-carbon' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/analyze error:', err);
    const message = err instanceof Error ? err.message : 'خطا در ارتباط با سرویس هوش مصنوعی';
    res.status(500).json({ ok: false, error: message });
  }
});

app.post('/api/ai/breakdown', requireFirebaseAuth, requireRoles(['L1', 'L2', 'L3']), async (req: AuthenticatedRequest, res) => {
  try {
    const { sceneHeading, scriptText } = req.body ?? {};
    if (typeof scriptText !== 'string' || scriptText.trim().length < 10) {
      res.status(400).json({ ok: false, error: 'متن فیلم‌نامه سکانس برای تجزیه خیلی کوتاه است.' });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = `شما دستیار اول کارگردان (1st AD) و متخصص تجزیه فیلم‌نامه (Script Breakdown) در سینمای حرفه‌ای هستید.
متن فارسی سکانس را تحلیل کرده و تمامی عناصر تولیدی را در ۹ دسته استاندارد استخراج کنید:
- cast: بازیگران اصلی و دیالوگ‌دار
- extras: هنروران و سیاهی‌لشکر
- props: آکسسوار و وسایل دست بازیگر
- wardrobe: لباس و پوشش خاص
- makeup: گریم، زخم، خیس بودن یا طراحی مو
- vehicles: خودروها، موتورها و وسایل نقلیه صحنه
- vfx: جلوه‌های ویژه بصری و میدانی (پرده سبز، باران مصنوعی، حذف سیم، دیجیتال)
- stunts: بدلکاری، صحنه‌های اکشن، هماهنگی ایمنی و ریسک میدانی
- location: ویژگی‌های خاص لوکیشن، دکور یا الزامات مکانی صحنه
از تکرار عناصر یکسان پرهیز کنید و پاسخ را دقیقاً در قالب JSON تعیین‌شده برگردانید.`;

    const promptText = `سرتیتر سکانس: ${String(sceneHeading ?? '').slice(0, 200)}

متن سکانس:
${scriptText.slice(0, 6000)}

عناصر تولیدی این سکانس و خلاصه یک‌خطی آن را دقیقاً استخراج کن.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-neon',
      contents: promptText,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: breakdownResponseSchema,
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    res.json({ ok: true, data: parsed, model: 'gemini-4-neon' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/breakdown error:', err);
    const message = err instanceof Error ? err.message : 'خطا در تجزیه هوشمند فیلم‌نامه';
    res.status(500).json({ ok: false, error: message });
  }
});

app.post('/api/ai/storyboard-render', requireFirebaseAuth, requireRoles(['L1', 'L2', 'L3']), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      sceneTitle,
      setDescription,
      colorPalette,
      lightingMood,
      cameraBody,
      lensBrand,
      lensOpticalCharacter,
      focalLengthMm,
      tStop,
      focusDistanceM,
      aspectRatio,
      shotSize,
      cameraAngle,
      cameraMovement,
      actors,
      actionNotes,
      dialogue,
      renderStyle,
    } = req.body ?? {};

    if (!sceneTitle || !lensBrand) {
      res.status(400).json({ ok: false, error: 'اطلاعات سکانس و لنز برای تولید فریم ارسال نشده است.' });
      return;
    }

    const ai = getGeminiClient();

    const styleDirective =
      renderStyle === 'sketch'
        ? 'High-craft professional Hollywood film storyboard illustration, dynamic charcoal & ink linework with subtle warm amber and cool slate gouache wash shading, clean directional movement arrows omitted, crisp architectural perspective.'
        : renderStyle === 'concept'
        ? 'Cinematic concept art color-key frame for film pre-production, painterly atmospheric lighting, bold chiaroscuro mood, exact color-palette fidelity.'
        : 'Photorealistic cinema film still frame shot on real cinema camera and glass, authentic optical physics, natural skin texture, filmic dynamic range, no UI overlays or text.';

    const actorLines = Array.isArray(actors) && actors.length > 0
      ? actors
          .slice(0, 8)
          .map((a: Record<string, unknown>, idx: number) => {
            const x = Number(a.xPercent ?? 50);
            const horiz = x < 35 ? 'frame left' : x > 65 ? 'frame right' : 'center frame';
            const dist = Number(a.distanceM ?? 4);
            const depth = dist < 3 ? 'close foreground' : dist > 7 ? 'far background' : 'midground';
            const wardrobe = (a.wardrobe as Record<string, unknown>) ?? {};
            return `Actor ${idx + 1}: ${String(a.name ?? 'Character')} positioned at ${horiz} in ${depth} (${dist.toFixed(1)}m from lens), pose: ${String(a.pose ?? 'standing')}, facing: ${String(a.facing ?? 'front')}, wearing locked wardrobe: ${String(wardrobe.costumeLabel ?? 'dark cinema attire')} (outer ${String(wardrobe.coatColor ?? '#222')}, inner ${String(wardrobe.shirtColor ?? '#ddd')}, accent ${String(wardrobe.accentColor ?? '#a64')}).`;
          })
          .join('\n')
      : 'Empty atmospheric set composition with no characters.';

    const paletteText = Array.isArray(colorPalette) ? colorPalette.join(', ') : '#0F141B, #F59E0B, #3B4A3E';

    const prompt = `${styleDirective}

FIXED FILM SET & LIGHTING:
Scene: ${String(sceneTitle)}
Environment: ${String(setDescription ?? 'Historic moody Tehran cinema location')}
Lighting Mood: ${String(lightingMood ?? 'Dramatic night neo-noir tungsten & cool fill')}
Locked Production Color Palette: ${paletteText}

CAMERA & REAL OPTICAL GLASS SIMULATION:
Camera Sensor: ${String(cameraBody ?? 'ARRI ALEXA 35')}
Lens Brand & Glass: ${String(lensBrand)} at ${Number(focalLengthMm ?? 50)}mm, aperture T${Number(tStop ?? 2.0)}, focus plane at ${Number(focusDistanceM ?? 3.5)}m.
Optical Glass Characteristics: ${String(lensOpticalCharacter ?? 'Organic cinematic falloff and bokeh')}
Framing & Composition: Shot size ${String(shotSize ?? 'MS')}, camera angle ${String(cameraAngle ?? 'eye_level')}, movement feel: ${String(cameraMovement ?? 'Static')}, aspect framing ${String(aspectRatio ?? '2.39:1')}.

BLOCKING & LOCKED WARDROBE ACTORS:
${actorLines}

DRAMATIC ACTION:
${String(actionNotes ?? 'Tense dramatic beat inside the locked set.')}
${dialogue ? `Emotional context of spoken line: "${String(dialogue).slice(0, 220)}"` : ''}

CRITICAL: Do NOT render any text, watermarks, film borders, subtitles, or UI labels on the image. Render purely the cinematic frame.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: '16:9',
        },
      },
    });

    let imageDataUrl: string | null = null;
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType ?? 'image/png';
        imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageDataUrl) {
      res.status(502).json({ ok: false, error: 'مدل تصویری فریمی برنگرداند. لطفاً دوباره تلاش کنید.' });
      return;
    }

    res.json({ ok: true, imageDataUrl, model: 'gemini-3.1-flash-lite-image' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/storyboard-render error:', err);
    const message = err instanceof Error ? err.message : 'خطا در رندر تصویر استوری‌برد با هوش مصنوعی';
    res.status(500).json({ ok: false, error: message });
  }
});

const scriptImportResponseSchema = {
  type: Type.OBJECT,
  properties: {
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sceneNumber: { type: Type.STRING },
          title: { type: Type.STRING },
          intExt: { type: Type.STRING, enum: ['INT', 'EXT', 'INT_EXT'] },
          dayNight: { type: Type.STRING, enum: ['DAY', 'NIGHT', 'DAWN', 'DUSK'] },
          eighths: { type: Type.INTEGER },
          location: { type: Type.STRING },
          episodeNumber: { type: Type.STRING },
          synopsis: { type: Type.STRING },
          scriptExcerpt: { type: Type.STRING },
          elements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  enum: ['cast', 'extras', 'props', 'wardrobe', 'makeup', 'vehicles', 'vfx', 'stunts', 'location'],
                },
                quantity: { type: Type.INTEGER },
                notes: { type: Type.STRING },
              },
              required: ['name', 'category', 'quantity'],
            },
          },
        },
        required: [
          'sceneNumber',
          'title',
          'intExt',
          'dayNight',
          'eighths',
          'location',
          'synopsis',
          'scriptExcerpt',
          'elements',
        ],
      },
    },
  },
  required: ['scenes'],
};

const callSheetDraftSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    generalCallTime: { type: Type.STRING },
    weatherSummary: { type: Type.STRING },
    safetyNotes: { type: Type.STRING },
    parkingNotes: { type: Type.STRING },
    deptCallTimes: {
      type: Type.OBJECT,
      properties: {
        management: { type: Type.STRING },
        production: { type: Type.STRING },
        cinematography: { type: Type.STRING },
        art_support: { type: Type.STRING },
        editing: { type: Type.STRING },
        crew: { type: Type.STRING },
      },
      required: ['management', 'production', 'cinematography', 'art_support', 'editing', 'crew'],
    },
  },
  required: ['title', 'generalCallTime', 'weatherSummary', 'safetyNotes', 'parkingNotes', 'deptCallTimes'],
};

app.post('/api/scripts/parse-file', requireFirebaseAuth, requireRoles(['L1', 'L2', 'L3']), async (req: AuthenticatedRequest, res) => {
  try {
    const { fileName, mimeType, dataBase64 } = req.body ?? {};
    if (typeof fileName !== 'string' || !fileName.trim()) {
      res.status(400).json({ ok: false, error: 'نام فایل معتبر نیست.' });
      return;
    }
    if (typeof dataBase64 !== 'string' || dataBase64.length < 4) {
      res.status(400).json({ ok: false, error: 'محتوای فایل ارسال نشده است.' });
      return;
    }

    const base64Clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ ok: false, error: 'حجم فایل بیش از سقف مجاز ۱۰ مگابایت است.' });
      return;
    }

    const lowerName = fileName.trim().toLowerCase();
    const lowerMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
    const warnings: string[] = [];

    // 1. Excel / CSV (.xlsx, .xls, .csv)
    if (
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.csv') ||
      lowerMime.includes('spreadsheetml') ||
      lowerMime.includes('ms-excel') ||
      lowerMime === 'text/csv'
    ) {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheets = workbook.SheetNames.slice(0, 12).map((sheetName) => {
        const ws = workbook.Sheets[sheetName];
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          defval: '',
          blankrows: false,
        });
        const nonEmpty = matrix.filter((row) =>
          Array.isArray(row) && row.some((cell) => String(cell ?? '').trim().length > 0)
        );
        const headerRow = nonEmpty[0] ? nonEmpty[0].map((c) => String(c ?? '').trim()) : [];
        const dataRows = nonEmpty
          .slice(1, 301)
          .map((row) => headerRow.map((_, colIdx) => String(row[colIdx] ?? '').trim()));
        return {
          name: sheetName,
          headers: headerRow,
          rows: dataRows,
          rowCount: Math.max(0, nonEmpty.length - 1),
        };
      });

      const textLines: string[] = [];
      for (const sheet of sheets) {
        textLines.push(`--- شیت: ${sheet.name} ---`);
        if (sheet.headers.length > 0) {
          textLines.push(sheet.headers.join(' | '));
        }
        for (const r of sheet.rows.slice(0, 120)) {
          textLines.push(r.join(' | '));
        }
      }
      const extractedText = textLines.join('\n').trim();
      const words = extractedText ? extractedText.split(/\s+/).filter(Boolean).length : 0;

      res.json({
        ok: true,
        data: {
          fileName: fileName.trim(),
          mimeType: lowerMime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: buffer.length,
          kind: 'excel',
          extractedText,
          wordCount: words,
          pageEstimate: Math.max(1, sheets.reduce((sum, s) => sum + Math.max(1, Math.ceil(s.rowCount / 25)), 0)),
          sheets,
          warnings,
        },
      });
      return;
    }

    // 2. Word (.docx)
    if (
      lowerName.endsWith('.docx') ||
      lowerMime.includes('wordprocessingml')
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const extractedText = (result.value ?? '').trim();
      if (result.messages?.length) {
        warnings.push('برخی استایل‌های پیشرفته Word هنگام استخراج متن ساده شدند.');
      }
      const words = extractedText ? extractedText.split(/\s+/).filter(Boolean).length : 0;
      res.json({
        ok: true,
        data: {
          fileName: fileName.trim(),
          mimeType: lowerMime || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          sizeBytes: buffer.length,
          kind: 'word',
          extractedText,
          wordCount: words,
          pageEstimate: Math.max(1, Math.ceil(words / 240)),
          warnings,
        },
      });
      return;
    }

    if (lowerName.endsWith('.doc') || lowerMime === 'application/msword') {
      res.status(400).json({
        ok: false,
        error: 'فرمت قدیمی .doc پشتیبانی مستقیم نمی‌شود؛ لطفاً فایل را با فرمت .docx یا .pdf ذخیره و بارگذاری کنید.',
      });
      return;
    }

    // 3. PDF (.pdf)
    if (lowerName.endsWith('.pdf') || lowerMime === 'application/pdf') {
      const pdfResult = await extractText(new Uint8Array(buffer), { mergePages: true });
      const rawPdfText: string | string[] = pdfResult.text;
      const extractedText = Array.isArray(rawPdfText)
        ? rawPdfText.join('\n').trim()
        : String(rawPdfText ?? '').trim();
      const totalPages = pdfResult.totalPages || 0;
      const words = extractedText ? extractedText.split(/\s+/).filter(Boolean).length : 0;
      const isLikelyScanned = totalPages > 0 && extractedText.length < 60;
      if (isLikelyScanned) {
        warnings.push('این PDF احتمالاً اسکن‌شده یا تصویری است؛ برای خواندن دقیق از دکمه «تحلیل هوشمند با AI» استفاده کنید.');
      }

      res.json({
        ok: true,
        data: {
          fileName: fileName.trim(),
          mimeType: 'application/pdf',
          sizeBytes: buffer.length,
          kind: 'pdf',
          extractedText,
          wordCount: words,
          pageEstimate: Math.max(1, totalPages || Math.ceil(words / 240)),
          pdfPageCount: totalPages,
          isLikelyScanned,
          warnings,
        },
      });
      return;
    }

    // 4. Text / Fountain / Markdown
    const extractedText = buffer.toString('utf-8').trim();
    const words = extractedText ? extractedText.split(/\s+/).filter(Boolean).length : 0;
    res.json({
      ok: true,
      data: {
        fileName: fileName.trim(),
        mimeType: lowerMime || 'text/plain',
        sizeBytes: buffer.length,
        kind: 'text',
        extractedText,
        wordCount: words,
        pageEstimate: Math.max(1, Math.ceil(words / 240)),
        warnings,
      },
    });
  } catch (err: unknown) {
    console.error('/api/scripts/parse-file error:', err);
    const message = err instanceof Error ? err.message : 'خطا در خواندن فایل';
    res.status(500).json({ ok: false, error: `خواندن فایل ناموفق بود: ${message}` });
  }
});

app.post('/api/ai/script-import', requireFirebaseAuth, requireRoles(['L1', 'L2']), async (req: AuthenticatedRequest, res) => {
  try {
    const { rawScript, defaultEpisode, pdfBase64, fileName } = req.body ?? {};
    const hasPdf = typeof pdfBase64 === 'string' && pdfBase64.length > 20;
    const hasText = typeof rawScript === 'string' && rawScript.trim().length >= 25;

    if (!hasPdf && !hasText) {
      res.status(400).json({
        ok: false,
        error: 'متن فیلم‌نامه برای تجزیه خیلی کوتاه است (حداقل ۲۵ کاراکتر) یا فایل PDF معتبری ارسال نشده است.',
      });
      return;
    }

    const ai = getGeminiClient();
    const contents: unknown = hasPdf
      ? [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: pdfBase64.includes(',') ? pdfBase64.split(',')[1] : pdfBase64,
            },
          },
          `نام فایل: ${String(fileName || 'script.pdf')}\nشماره قسمت پیش‌فرض (در صورت سریال): ${String(defaultEpisode || '۱')}\nلطفاً تمام سکانس‌ها و عناصر ۹گانه این فیلم‌نامه PDF فارسی/انگلیسی را دقیق استخراج کنید.`,
        ]
      : `شماره قسمت پیش‌فرض (در صورت سریال): ${String(defaultEpisode || '۱')}\n\nمتن کامل فیلم‌نامه جهت تفکیک سکانس و استخراج عناصر تولید:\n${String(rawScript).slice(0, 28000)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-neon',
      contents: contents as string,
      config: {
        systemInstruction: `شما دستیار اول کارگردان (1st AD) متخصص تفکیک فیلم‌نامه (Script Import & Breakdown) برای فیلم بلند و سریال ایرانی در پلتفرم کلاکت هستید.
متن فیلم‌نامه فارسی، انگلیسی، جدول اکسل، سند Word یا PDF (حتی اسکن‌شده) را بخوانید و هر سکانس را به شکل ساختاریافته استخراج کنید:
- شماره سکانس (sceneNumber)، عنوان گویا، داخلی/خارجی (INT/EXT/INT_EXT)، روز/شب (DAY/NIGHT/DAWN/DUSK)
- برآورد دقیق طول سکانس به هشتم صفحه (eighths بین ۱ تا ۶۴)
- نام لوکیشن تمیز و یکدست، خلاصه یک‌خطی، متن برش‌خورده همان سکانس (scriptExcerpt)
- تمام عناصر تولید در ۹ دسته استاندارد (cast, extras, props, wardrobe, makeup, vehicles, vfx, stunts, location)
حداکثر ۲۰ سکانس در هر بار پردازش برگردانید و دقیقاً مطابق اسکیمای JSON پاسخ دهید.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: scriptImportResponseSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{"scenes":[]}');
    res.json({ ok: true, data: parsed, model: 'gemini-4-neon' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/script-import error:', err);
    const message = err instanceof Error ? err.message : 'خطا در ورود و تفکیک هوشمند فیلم‌نامه';
    res.status(500).json({ ok: false, error: message });
  }
});

app.post('/api/ai/callsheet-draft', requireFirebaseAuth, requireRoles(['L1', 'L2']), async (req: AuthenticatedRequest, res) => {
  try {
    const { shootDay, scenes, locationInfo, equipmentNames } = req.body ?? {};
    if (!Array.isArray(scenes) || scenes.length === 0) {
      res.status(400).json({ ok: false, error: 'برای تولید پیش‌نویس کال‌شیت، حداقل یک سکانس لازم است.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-neon',
      contents: JSON.stringify({
        shootDay: Number(shootDay) || 1,
        scenes: scenes.slice(0, 15),
        locationInfo: locationInfo ?? null,
        equipmentNames: Array.isArray(equipmentNames) ? equipmentNames.slice(0, 20) : [],
      }),
      config: {
        systemInstruction: `شما دستیار اول کارگردان (1st AD) در سینمای ایران هستید. بر اساس سکانس‌های روز فیلم‌برداری، اطلاعات لوکیشن و تجهیزات، پیش‌نویس حرفه‌ای کال‌شیت فارسی را تولید کنید:
- ساعات آفیش تفکیکی منطقی برای هر دپارتمان (مثلاً تولید ۴۵ دقیقه زودتر از آفیش عمومی، فیلم‌برداری ۱۵ دقیقه زودتر، تدوین ساعت ۹ صبح یا مطابق شیفت شب)
- نکات ایمنی دقیق متناسب با شرایط سکانس‌ها (شب‌کاری، باران، ژنراتور، بدلکاری یا برق)
- نکات پارکینگ و لجستیک
ساعات را در قالب HH:MM (مثلاً 06:30 یا 14:30) برگردانید و دقیقاً مطابق اسکیمای JSON پاسخ دهید.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: callSheetDraftSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({ ok: true, data: parsed, model: 'gemini-4-neon' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/callsheet-draft error:', err);
    const message = err instanceof Error ? err.message : 'خطا در تولید هوشمند پیش‌نویس کال‌شیت';
    res.status(500).json({ ok: false, error: message });
  }
});

const voiceToTaskSchema = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'متن دقیق فارسی گفتار ضبط‌شده سر صحنه',
    },
    title: {
      type: Type.STRING,
      description: 'عنوان کوتاه، عملیاتی و فوری تسک استخراج‌شده (حداکثر ۱۲ کلمه)',
    },
    department: {
      type: Type.STRING,
      enum: ['management', 'production', 'cinematography', 'editing', 'art_support', 'crew'],
      description: 'دپارتمان مسئول اجرا',
    },
    urgency: {
      type: Type.STRING,
      enum: ['immediate', 'today', 'next_day'],
    },
    sceneNumber: {
      type: Type.STRING,
      description: 'شماره سکانس مرتبط',
    },
  },
  required: ['transcript', 'title', 'department', 'urgency', 'sceneNumber'],
};

const continuityCheckSchema = {
  type: Type.OBJECT,
  properties: {
    matchScorePercent: { type: Type.INTEGER },
    verdict: { type: Type.STRING, enum: ['match', 'minor_drift', 'mismatch'] },
    summary: { type: Type.STRING },
    discrepancies: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          area: { type: Type.STRING },
          severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
          detail: { type: Type.STRING },
        },
        required: ['area', 'severity', 'detail'],
      },
    },
  },
  required: ['matchScorePercent', 'verdict', 'summary', 'discrepancies'],
};

app.post('/api/ai/voice-to-task', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { audioBase64, mimeType, textHint, activeSceneNumber } = req.body ?? {};
    const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 32;
    const hasText = typeof textHint === 'string' && textHint.trim().length > 0;

    if (!hasAudio && !hasText) {
      res.status(400).json({ ok: false, error: 'صوت یا یادداشت متنی برای تبدیل به تسک ارسال نشده است.' });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = `شما موتور هوشمند «ثبت سریع دیتای پرت» (Voice-to-Task) در پلتفرم مدیریت تولید فیلم «کلاکت» هستید.
وظیفه شما دریافت پیام صوتی یا یادداشت فوری سر صحنه، رونویسی دقیق به فارسی روان سینمایی، استخراج یک تسک کوتاه و شفاف، تعیین فوریت (immediate, today, next_day) و ارجاع به یکی از ۶ دپارتمان اصلی:
- management (کارگردانی، منشی صحنه و برنامه‌ریزی)
- production (تولید، لوکیشن، پذیرایی، هنروران، ایمنی و تدارکات)
- cinematography (فیلم‌برداری، لنز، نور، برق، ژنراتور و گریپ)
- editing (تدوین، DIT بکاپ 3-2-1، صدا و پس‌تولید)
- art_support (صحنه، دکور، آکسسوار، لباس و گریم)
- crew (عوامل اجرایی و صحنه)
پاسخ را صرفاً در قالب JSON مطابق اسکیما برگردانید.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (hasAudio) {
      parts.push({
        inlineData: {
          mimeType: typeof mimeType === 'string' && mimeType ? mimeType : 'audio/webm',
          data: audioBase64,
        },
      });
      parts.push({
        text: `این فایل صوتی سر صحنه ضبط شده است (سکانس فعال: ${String(activeSceneNumber || '12A')}). گفتار فارسی را دقیق رونویسی کن و تسک عملیاتی و دپارتمان مسئول را استخراج کن.`,
      });
    } else {
      parts.push({
        text: `یادداشت سریع سر صحنه (سکانس فعال: ${String(activeSceneNumber || '12A')}):\n«${String(textHint).slice(0, 700)}»\nآن را به یک تسک ساختاریافته و ارجاع‌شده به دپارتمان تبدیل کن.`,
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: voiceToTaskSchema,
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ok: true, data: parsed, model: 'gemini-4-hydrogen' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/voice-to-task error:', err);
    const message = err instanceof Error ? err.message : 'خطا در پردازش صوتی دیتای پرت';
    res.status(500).json({ ok: false, error: message });
  }
});

app.post('/api/ai/continuity-check', requireFirebaseAuth, requireRoles(['L1', 'L2', 'L3']), async (req: AuthenticatedRequest, res) => {
  try {
    const { referenceImageBase64, currentImageBase64, sceneNumber, continuityNotes } = req.body ?? {};
    const refClean =
      typeof referenceImageBase64 === 'string'
        ? referenceImageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
        : '';
    const curClean =
      typeof currentImageBase64 === 'string'
        ? currentImageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
        : '';

    if (refClean.length < 100 || curClean.length < 100) {
      res.status(400).json({
        ok: false,
        error: 'برای مقایسه هوشمند راکورد، هر دو فریم مرجع و فریم فعلی مورد نیاز است.',
      });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = `شما منشی صحنه ارشد (Script Supervisor) در سینمای حرفه‌ای هستید.
دو فریم را مقایسه کنید (فریم اول: فریم مرجع تاییدشده؛ فریم دوم: فریم برداشت جدید) و هرگونه تفاوت در راکورد لباس، موقعیت آکسسوار، جهت نگاه، مو، گریم یا نور را به فارسی کوتاه و دقیق گزارش دهید.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: 'image/jpeg', data: refClean } },
          { inlineData: { mimeType: 'image/jpeg', data: curClean } },
          {
            text: `سکانس ${String(sceneNumber || '12A')} — یادداشت راکورد منشی صحنه: ${String(
              continuityNotes || 'بررسی راکورد لباس، آکسسوار و نور'
            )}. تفاوت‌های دو فریم را با درصد انطباق گزارش کن.`,
          },
        ],
      },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: continuityCheckSchema,
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ok: true, data: parsed, model: 'gemini-4-hydrogen' });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/continuity-check error:', err);
    const message = err instanceof Error ? err.message : 'خطا در بررسی هوشمند راکورد فریم‌ها';
    res.status(500).json({ ok: false, error: message });
  }
});

app.post('/api/ai/copilot-chat', requireFirebaseAuth, requireRoles(['L1', 'L2', 'L3', 'L4']), async (req: AuthenticatedRequest, res) => {
  try {
    const { messages, snapshot } = req.body ?? {};
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ ok: false, error: 'پیامی برای دستیار هوشمند کارگردان ارسال نشده است.' });
      return;
    }

    const verifiedRole: RoleLevel = req.authRole ?? 'L4';
    const safeSnapshot = sanitizeSnapshotForRole(snapshot, verifiedRole);
    const ai = getGeminiClient();
    const systemInstruction = `شما «کوپایلت هوشمند کارگردان و تولید» در پلتفرم کلاکت هستید.
- همیشه به فارسی شفاف، کوتاه، دقیق و با لحن یک برنامه‌ریز ارشد سینمای حرفه‌ای پاسخ دهید.
- پاسخ‌های خود را مستقیماً به داده‌های زنده پروژه (سکانس‌ها، پلان‌های استوری‌بورد، برداشت‌های Circle Take، هنروران، بودجه/تومان، لوک‌بوک و دیتای پرت باز) مستند کنید.
- سطح دسترسی احرازشده کاربر: ${verifiedRole}. اگر سطح L1 نیست، ارقام محرمانه قرارداد و دستمزد افراد را فاش نکنید.`;

    const historyText = messages
      .slice(-8)
      .map((m: { role?: string; text?: string }) =>
        `${m.role === 'user' ? 'کارگردان/کاربر' : 'دستیار کلاکت'}: ${String(m.text ?? '').slice(0, 800)}`
      )
      .join('\n');

    const prompt = `وضعیت زنده پروژه در لحظه فعلی:\n${JSON.stringify(safeSnapshot).slice(
      0,
      14000
    )}\n\nتاریخچه گفت‌وگو:\n${historyText}\n\nپاسخ دقیق، کاربردی و کوتاه بعدی دستیار کلاکت:`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    res.json({
      ok: true,
      reply: (response.text ?? '').trim() || 'پاسخی دریافت نشد. لطفاً دوباره تلاش کنید.',
      model: 'gemini-4-hydrogen',
    });
  } catch (err: unknown) {
    console.error('Gemini /api/ai/copilot-chat error:', err);
    const message = err instanceof Error ? err.message : 'خطا در ارتباط با دستیار هوشمند کارگردان';
    res.status(500).json({ ok: false, error: message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'clacket-api', version: '3.4' });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Clacket V2 server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Clacket server:', err);
  process.exit(1);
});
