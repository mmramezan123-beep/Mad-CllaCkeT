import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clapperboard,
  ClipboardCheck,
  Clock,
  Disc,
  Download,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ContinuityTake,
  LinedCoverageLine,
  RoleLevel,
  ScheduleScene,
  ScriptBreakdown,
  ShotSize,
  StoryboardShot,
  TakeStatus,
} from '../types/clacket';
import { CAMERA_BODIES, CINEMA_LENSES, SHOT_SIZE_LABELS } from '../data/storyboardCatalog';
import { aggregateContinuityToDpr, sanitizeMediaUrl } from '../domain/productionEngines';
import { getAuthHeaders } from '../firebase';
import {
  resolveLocalMediaObjectUrl,
  saveLocalMediaFile,
} from '../services/localMediaVault';
import {
  downloadCsvFile,
  downloadTextFile,
  generateContinuityAle,
} from '../utils/exportFiles';
import { toPersianDigits } from '../utils/jalali';

interface ContinuitySlateViewProps {
  roleLevel: RoleLevel;
  userName: string;
  scenes: ScheduleScene[];
  storyboardShots: StoryboardShot[];
  takes: ContinuityTake[];
  scriptBreakdowns?: ScriptBreakdown[];
  onUpdateLinedCoverage?: (breakdownId: string, linedCoverage: LinedCoverageLine[]) => Promise<void>;
  onCreateTake: (
    payload: Omit<ContinuityTake, 'takeId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleCircleTake: (take: ContinuityTake) => Promise<void>;
  onDeleteTake: (takeId: string) => Promise<void>;
  onSyncToDpr: (
    shootDay: number,
    dateIso: string,
    plannedEighths: number,
    shotEighths: number,
    plannedSetups: number,
    completedSetups: number,
    notes: string
  ) => Promise<void>;
  onPrintContinuity: (shootDay: number) => void;
}

interface AiContinuityCheckResult {
  matchScorePercent: number;
  verdict: 'match' | 'minor_drift' | 'mismatch';
  summary: string;
  discrepancies: Array<{ area: string; severity: 'high' | 'medium' | 'low'; detail: string }>;
}

const LINED_COLORS = ['#f59e0b', '#10b981', '#38bdf8', '#ec4899', '#a855f7'];

async function compressImageToJpegBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر قابل پردازش نیست.'));
      img.onload = () => {
        const maxWidth = 1024;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('عدم دسترسی به بوم فشرده‌سازی تصویر'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const TAKE_STATUS_META: Record<TakeStatus, { label: string; badge: string }> = {
  good: {
    label: 'خوب (Good)',
    badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  },
  hold: {
    label: 'ذخیره (Hold)',
    badge: 'border-sky-500/40 bg-sky-500/15 text-sky-400',
  },
  ng: {
    label: 'نامناسب (NG)',
    badge: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
  },
  false_start: {
    label: 'شروع ناقص (FS)',
    badge: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
  },
};

function TakeRefPhotoThumb({
  photoUrl,
  localPhotoId,
  onOpen,
}: {
  photoUrl?: string;
  localPhotoId?: string;
  onOpen: (src: string) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    async function load() {
      if (localPhotoId) {
        const obj = await resolveLocalMediaObjectUrl(localPhotoId);
        if (!cancelled && obj) {
          revoked = obj;
          setSrc(obj);
          return;
        }
      }
      const safe = sanitizeMediaUrl(photoUrl);
      if (!cancelled) setSrc(safe);
    }
    load();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [photoUrl, localPhotoId]);

  if (!src) return null;
  return (
    <button
      type="button"
      onClick={() => onOpen(src)}
      className="mt-2 inline-flex items-center gap-2 rounded-lg border border-line bg-surface p-1 hover:border-accent-border cursor-pointer"
    >
      <img src={src} alt="مرجع تداوم" className="h-10 w-16 rounded object-cover" />
      <span className="px-1.5 text-[10px] font-semibold text-accent-text">مشاهده عکس تداوم</span>
    </button>
  );
}

export function ContinuitySlateView({
  roleLevel,
  userName,
  scenes,
  storyboardShots,
  takes,
  scriptBreakdowns = [],
  onUpdateLinedCoverage,
  onCreateTake,
  onToggleCircleTake,
  onDeleteTake,
  onSyncToDpr,
  onPrintContinuity,
}: ContinuitySlateViewProps) {
  const canLog = roleLevel === 'L1' || roleLevel === 'L2' || roleLevel === 'L3';
  const canSyncDpr = roleLevel === 'L1' || roleLevel === 'L2';
  const canDelete = roleLevel === 'L1' || roleLevel === 'L2';
  const isL4 = roleLevel === 'L4';

  const [activeSubTab, setActiveSubTab] = useState<'log' | 'lined' | 'ai_check'>('log');

  const availableDays = useMemo(() => {
    const set = new Set<number>();
    scenes.forEach((s) => set.add(s.shootDay));
    takes.forEach((t) => set.add(t.shootDay));
    const arr = Array.from(set).sort((a, b) => b - a);
    return arr.length > 0 ? arr : [12];
  }, [scenes, takes]);

  const [selectedDay, setSelectedDay] = useState<number>(availableDays[0] ?? 12);
  const [circleOnly, setCircleOnly] = useState(false);

  const dayScenes = useMemo(() => {
    const matching = scenes.filter((s) => s.shootDay === selectedDay);
    return matching.length > 0 ? matching : scenes;
  }, [scenes, selectedDay]);

  const [selectedSceneId, setSelectedSceneId] = useState<string>(dayScenes[0]?.sceneId ?? '');
  const [shotNumber, setShotNumber] = useState('1A');
  const [cameraRoll, setCameraRoll] = useState('A015');
  const [soundRoll, setSoundRoll] = useState('S012');
  const [lensSpec, setLensSpec] = useState('ARRI ALEXA 35 · Cooke Anamorphic 40mm · T2.3');
  const [durationSec, setDurationSec] = useState(38);
  const [status, setStatus] = useState<TakeStatus>('good');
  const [isCircleTake, setIsCircleTake] = useState(true);
  const [eyeline, setEyeline] = useState('');
  const [continuityNotes, setContinuityNotes] = useState('');
  const [refPhotoFile, setRefPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncingDpr, setSyncingDpr] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // Lined Script Coverage State
  const [selectedBreakdownId, setSelectedBreakdownId] = useState<string>(
    scriptBreakdowns[0]?.breakdownId ?? ''
  );
  const [lineShotNumber, setLineShotNumber] = useState('1A');
  const [lineShotSize, setLineShotSize] = useState<ShotSize>('MS');
  const [lineStart, setLineStart] = useState(1);
  const [lineEnd, setLineEnd] = useState(3);
  const [lineStyle, setLineStyle] = useState<'straight' | 'squiggle'>('straight');
  const [lineColorHex, setLineColorHex] = useState(LINED_COLORS[0]);
  const [savingLine, setSavingLine] = useState(false);

  useEffect(() => {
    if (!selectedBreakdownId && scriptBreakdowns.length > 0) {
      setSelectedBreakdownId(scriptBreakdowns[0].breakdownId);
    }
  }, [scriptBreakdowns, selectedBreakdownId]);

  // AI Continuity Vision Check State
  const [aiRefFile, setAiRefFile] = useState<File | null>(null);
  const [aiCurrFile, setAiCurrFile] = useState<File | null>(null);
  const [aiRefPreview, setAiRefPreview] = useState<string | null>(null);
  const [aiCurrPreview, setAiCurrPreview] = useState<string | null>(null);
  const [aiCheckNotes, setAiCheckNotes] = useState('');
  const [aiChecking, setAiChecking] = useState(false);
  const [aiCheckResult, setAiCheckResult] = useState<AiContinuityCheckResult | null>(null);
  const [aiCheckError, setAiCheckError] = useState<string | null>(null);

  // Live On-Set Stopwatch Timer
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [stopwatchSec, setStopwatchSec] = useState(0);

  useEffect(() => {
    if (!stopwatchRunning) return;
    const t = window.setInterval(() => {
      setStopwatchSec((s) => {
        const next = s + 1;
        setDurationSec(next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [stopwatchRunning]);

  useEffect(() => {
    if (dayScenes.length > 0 && !dayScenes.some((s) => s.sceneId === selectedSceneId)) {
      setSelectedSceneId(dayScenes[0].sceneId);
    }
  }, [dayScenes, selectedSceneId]);

  const activeScene = useMemo(
    () => scenes.find((s) => s.sceneId === selectedSceneId) ?? dayScenes[0] ?? null,
    [scenes, dayScenes, selectedSceneId]
  );

  const matchingStoryboardShot = useMemo(() => {
    if (!activeScene) return null;
    return (
      storyboardShots.find(
        (sh) =>
          sh.sceneNumber === activeScene.sceneNumber &&
          sh.shotNumber.toLowerCase() === shotNumber.trim().toLowerCase()
      ) ??
      storyboardShots.find((sh) => sh.sceneNumber === activeScene.sceneNumber) ??
      null
    );
  }, [storyboardShots, activeScene, shotNumber]);

  useEffect(() => {
    if (!matchingStoryboardShot) return;
    const cam = CAMERA_BODIES.find((c) => c.id === matchingStoryboardShot.cameraBodyId);
    const lens = CINEMA_LENSES.find((l) => l.id === matchingStoryboardShot.lensBrandId);
    if (cam && lens) {
      setLensSpec(
        `${cam.brand} ${cam.model} · ${lens.brand} ${matchingStoryboardShot.focalLengthMm}mm · T${matchingStoryboardShot.tStop}`
      );
    }
  }, [matchingStoryboardShot?.shotId]);

  const dayTakes = useMemo(
    () => takes.filter((t) => t.shootDay === selectedDay),
    [takes, selectedDay]
  );

  const visibleTakes = useMemo(
    () => (circleOnly ? dayTakes.filter((t) => t.isCircleTake) : dayTakes),
    [dayTakes, circleOnly]
  );

  const nextTakeNumber = useMemo(() => {
    if (!activeScene) return 1;
    const existing = dayTakes.filter(
      (t) =>
        t.sceneNumber === activeScene.sceneNumber &&
        t.shotNumber.toLowerCase() === shotNumber.trim().toLowerCase()
    );
    return existing.length > 0 ? Math.max(...existing.map((t) => t.takeNumber)) + 1 : 1;
  }, [dayTakes, activeScene, shotNumber]);

  const plannedEighthsForDay = useMemo(
    () =>
      scenes
        .filter((s) => s.shootDay === selectedDay)
        .reduce((acc, s) => acc + s.eighths, 0),
    [scenes, selectedDay]
  );

  const dprSummary = useMemo(
    () => aggregateContinuityToDpr(takes, scenes, selectedDay),
    [takes, scenes, selectedDay]
  );

  const cameraRolls = useMemo(
    () => Array.from(new Set(dayTakes.map((t) => t.cameraRoll).filter(Boolean))),
    [dayTakes]
  );

  const totalDurationMinutes = useMemo(
    () => Math.round((dprSummary.totalRecordedSec / 60) * 10) / 10,
    [dprSummary.totalRecordedSec]
  );

  const handleLogTake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canLog || !activeScene) return;
    setSubmitting(true);
    setStopwatchRunning(false);
    setFeedback(null);
    try {
      let referencePhotoLocalId: string | undefined;
      if (refPhotoFile) {
        const saved = await saveLocalMediaFile(refPhotoFile);
        referencePhotoLocalId = saved.id;
      }

      await onCreateTake({
        shootDay: selectedDay,
        sceneId: activeScene.sceneId,
        sceneNumber: activeScene.sceneNumber,
        shotNumber: shotNumber.trim() || '1A',
        takeNumber: nextTakeNumber,
        isCircleTake: status === 'good' && isCircleTake,
        cameraRoll: cameraRoll.trim() || 'A015',
        soundRoll: soundRoll.trim() || 'S012',
        lensSpec: lensSpec.trim(),
        durationSec: Math.max(1, durationSec),
        eyeline: eyeline.trim() || 'چپ به راست (محور ۱۸۰ درجه)',
        continuityNotes: continuityNotes.trim() || 'ثبت برداشت سرصحنه',
        referencePhotoLocalId,
        status,
        loggedByName: userName,
        syncedToDpr: false,
      });
      setEyeline('');
      setContinuityNotes('');
      setRefPhotoFile(null);
      setStopwatchSec(0);
      setFeedback(
        `برداشت ${toPersianDigits(nextTakeNumber)} از پلان ${shotNumber} سکانس ${toPersianDigits(activeScene.sceneNumber)} روی کلاکت ثبت شد.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportAle = () => {
    const aleContent = generateContinuityAle(dayTakes, `Clacket Day ${selectedDay}`);
    downloadTextFile(
      aleContent,
      `clacket-continuity-day${selectedDay}.ale`,
      'text/plain;charset=utf-8'
    );
    setFeedback('فایل استاندارد Avid ALE برای ورود به Media Composer / Resolve دانلود شد.');
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      `clacket-continuity-day${selectedDay}.csv`,
      ['Day', 'Scene', 'Shot', 'Take', 'CircleTake', 'CamRoll', 'SoundRoll', 'DurationSec', 'Lens', 'Status', 'Eyeline', 'Notes'],
      dayTakes.map((t) => [
        t.shootDay,
        t.sceneNumber,
        t.shotNumber,
        t.takeNumber,
        t.isCircleTake ? 'YES' : 'NO',
        t.cameraRoll,
        t.soundRoll,
        t.durationSec,
        t.lensSpec,
        t.status,
        t.eyeline,
        t.continuityNotes,
      ])
    );
    setFeedback('گزارش برداشت‌های روز به فرمت CSV اکسل دانلود شد.');
  };

  const handleSyncToDpr = async () => {
    if (!canSyncDpr || dayTakes.length === 0) return;
    setSyncingDpr(true);
    setFeedback(null);
    try {
      const dateIso = dayScenes[0]?.shootDateIso || new Date().toISOString().slice(0, 10);
      const shotEighths =
        dprSummary.shotEighths > 0
          ? dprSummary.shotEighths
          : Math.max(1, Math.round((plannedEighthsForDay || 16) * 0.75));
      await onSyncToDpr(
        selectedDay,
        dateIso,
        plannedEighthsForDay || 16,
        shotEighths,
        Math.max(dprSummary.completedSetups, 10),
        dprSummary.completedSetups,
        `${dprSummary.summaryNotes} زمان کل مفید ضبط‌شده: ${toPersianDigits(totalDurationMinutes)} دقیقه.`
      );
      setFeedback(
        `گزارش روزانه (DPR) روز ${toPersianDigits(selectedDay)} با ${toPersianDigits(dprSummary.completedSetups)} ستاپ و ${toPersianDigits(dprSummary.circleTakesCount)} برداشت برگزیده ثبت شد.`
      );
    } finally {
      setSyncingDpr(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Digital Cinema Clapperboard Header */}
      <div className="overflow-hidden rounded-2xl border border-line studio-surface">
        <div
          className="h-3 w-full opacity-80"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, var(--cl-accent) 0px, var(--cl-accent) 18px, #111319 18px, #111319 36px)',
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-text">
                <Clapperboard className="h-3.5 w-3.5" />
                منشی صحنه و کلاکت دیجیتال · Continuity & Slate
              </span>
              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
                className="rounded-lg studio-input px-2.5 py-1 text-xs font-bold"
              >
                {availableDays.map((d) => (
                  <option key={d} value={d}>
                    روز فیلم‌برداری {toPersianDigits(d)}
                  </option>
                ))}
              </select>
            </div>
            <h2 className="mt-2 text-lg font-black text-ink">
              کرنومتر زنده سرصحنه، عکس مرجع تداوم، خروجی Avid ALE و تجمیع خودکار DPR
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAle}
              disabled={dayTakes.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-bold text-ink hover:border-accent-border cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-accent-text" />
              <span>خروجی Avid ALE</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={dayTakes.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-bold text-ink hover:border-accent-border cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-ink-secondary" />
              <span>CSV</span>
            </button>
            {canSyncDpr && (
              <button
                type="button"
                onClick={handleSyncToDpr}
                disabled={syncingDpr || dayTakes.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>{syncingDpr ? 'در حال ثبت DPR...' : 'تجمیع در گزارش DPR'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPrintContinuity(selectedDay)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3.5 py-2 text-xs font-bold text-ink hover:border-accent-border cursor-pointer"
            >
              <Printer className="h-4 w-4 text-accent-text" />
              <span>چاپ / PDF</span>
            </button>
          </div>
        </div>

        {/* Live Digital Slate Readout Strip */}
        <div className="grid grid-cols-2 divide-x divide-x-reverse divide-line border-t border-line bg-surface-elevated/40 sm:grid-cols-5">
          <div className="p-3 text-center">
            <div className="text-[10px] font-semibold text-ink-muted">ستاپ‌های انجام‌شده</div>
            <div className="mt-0.5 tabular-nums-mono text-xl font-black text-ink">
              {toPersianDigits(dprSummary.completedSetups)}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[10px] font-semibold text-ink-muted">کل برداشت‌های امروز</div>
            <div className="mt-0.5 tabular-nums-mono text-xl font-black text-ink">
              {toPersianDigits(dprSummary.totalTakes)}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[10px] font-semibold text-amber-400">Circle Takes برگزیده</div>
            <div className="mt-0.5 tabular-nums-mono text-xl font-black text-amber-400">
              {toPersianDigits(dprSummary.circleTakesCount)}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[10px] font-semibold text-ink-muted">کارت‌های دوربین</div>
            <div className="mt-0.5 truncate tabular-nums-mono text-sm font-black text-sky-400">
              {cameraRolls.join(' · ') || '—'}
            </div>
          </div>
          <div className="col-span-2 p-3 text-center sm:col-span-1">
            <div className="text-[10px] font-semibold text-ink-muted">زمان مفید ضبط</div>
            <div className="mt-0.5 tabular-nums-mono text-xl font-black text-emerald-400">
              {toPersianDigits(totalDurationMinutes)} دقیقه
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl studio-surface w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('log')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'log'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Clapperboard className="h-3.5 w-3.5" />
          کلاکت و گزارش برداشت‌ها
        </button>
        {!isL4 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('lined')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              activeSubTab === 'lined'
                ? 'bg-accent text-accent-ink'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            فیلم‌نامه خط‌کشی‌شده (Lined Script)
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveSubTab('ai_check')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'ai_check'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          مقایسه هوشمند تداوم تصویر (AI)
        </button>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeSubTab === 'lined' && !isL4 ? (() => {
        const activeBd =
          scriptBreakdowns.find((b) => b.breakdownId === selectedBreakdownId) ??
          scriptBreakdowns[0] ??
          null;
        const scriptLines = (activeBd?.scriptText ?? '').split('\n');
        const coverages = activeBd?.linedCoverage ?? [];

        const handleAddCoverage = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!activeBd || !onUpdateLinedCoverage || !canLog) return;
          const startL = Math.max(1, Math.min(scriptLines.length || 1, lineStart));
          const endL = Math.max(startL, Math.min(scriptLines.length || startL, lineEnd));
          setSavingLine(true);
          try {
            const nextList: LinedCoverageLine[] = [
              ...coverages,
              {
                lineId: `line_${Date.now()}`,
                shotNumber: lineShotNumber.trim() || '1A',
                shotSize: lineShotSize,
                startLine: startL,
                endLine: endL,
                style: lineStyle,
                colorHex: lineColorHex,
              },
            ];
            await onUpdateLinedCoverage(activeBd.breakdownId, nextList);
            setFeedback(`پوشش پلان ${lineShotNumber} روی خطوط ${toPersianDigits(startL)} تا ${toPersianDigits(endL)} ثبت شد.`);
          } finally {
            setSavingLine(false);
          }
        };

        const handleRemoveCoverage = async (lineId: string) => {
          if (!activeBd || !onUpdateLinedCoverage || !canLog) return;
          await onUpdateLinedCoverage(
            activeBd.breakdownId,
            coverages.filter((c) => c.lineId !== lineId)
          );
          setFeedback('خط پوشش پلان از فیلم‌نامه حذف شد.');
        };

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {canLog && (
              <form
                onSubmit={handleAddCoverage}
                className="xl:col-span-4 rounded-2xl border border-line studio-surface p-5 space-y-3 text-xs h-fit"
              >
                <div className="font-black text-ink border-b border-line pb-2.5">
                  افزودن خط پوشش پلان روی متن فیلم‌نامه
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">انتخاب سکانس تجزیه‌شده</label>
                  <select
                    value={activeBd?.breakdownId ?? ''}
                    onChange={(e) => setSelectedBreakdownId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl studio-input"
                  >
                    {scriptBreakdowns.map((b) => (
                      <option key={b.breakdownId} value={b.breakdownId}>
                        سکانس {toPersianDigits(b.sceneNumber)} — {b.sceneTitle}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-ink-secondary mb-1">شماره پلان</label>
                    <input
                      value={lineShotNumber}
                      onChange={(e) => setLineShotNumber(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">اندازه نما</label>
                    <select
                      value={lineShotSize}
                      onChange={(e) => setLineShotSize(e.target.value as ShotSize)}
                      className="w-full h-9 px-2 rounded-xl studio-input"
                    >
                      {(Object.keys(SHOT_SIZE_LABELS) as ShotSize[]).map((sz) => (
                        <option key={sz} value={sz}>
                          {sz} — {SHOT_SIZE_LABELS[sz].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">از خط</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, scriptLines.length)}
                      value={lineStart}
                      onChange={(e) => setLineStart(Number(e.target.value) || 1)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">تا خط</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, scriptLines.length)}
                      value={lineEnd}
                      onChange={(e) => setLineEnd(Number(e.target.value) || 1)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-ink-secondary mb-1">نوع خط پوشش</label>
                    <select
                      value={lineStyle}
                      onChange={(e) => setLineStyle(e.target.value as 'straight' | 'squiggle')}
                      className="w-full h-9 px-2 rounded-xl studio-input"
                    >
                      <option value="straight">خط صاف (روی دوربین / On-Cam)</option>
                      <option value="squiggle">خط موج‌دار (خارج کادر / Off-Cam)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">رنگ پلان</label>
                    <div className="flex items-center gap-1.5 pt-1.5">
                      {LINED_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setLineColorHex(hex)}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            lineColorHex === hex ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingLine || !activeBd || !onUpdateLinedCoverage}
                  className="w-full h-10 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-black cursor-pointer disabled:opacity-50"
                >
                  {savingLine ? 'در حال ذخیره...' : 'ثبت خط پوشش روی فیلم‌نامه'}
                </button>
              </form>
            )}

            <div className={`${canLog ? 'xl:col-span-8' : 'xl:col-span-12'} rounded-2xl border border-line studio-surface p-5 space-y-4`}>
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div>
                  <h3 className="text-sm font-black text-ink">
                    فیلم‌نامه خط‌کشی‌شده (Lined Script) {activeBd ? `— سکانس ${toPersianDigits(activeBd.sceneNumber)}` : ''}
                  </h3>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    خط صاف نشانگر پوشش مستقیم پلان در کادر و خط موج‌دار نشانگر دیالوگ/اکشن خارج از کادر است.
                  </p>
                </div>
                {coverages.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {coverages.map((cv) => (
                      <span
                        key={cv.lineId}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-inset px-2 py-1 text-[10px] font-bold"
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cv.colorHex }} />
                        <span>{cv.shotNumber} ({cv.shotSize})</span>
                        <span className="tabular-nums-mono text-ink-muted">
                          خط {toPersianDigits(cv.startLine)}-{toPersianDigits(cv.endLine)}
                        </span>
                        {canLog && onUpdateLinedCoverage && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCoverage(cv.lineId)}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                            title="حذف خط پوشش"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {!activeBd ? (
                <div className="p-8 text-center text-xs text-ink-muted">
                  هنوز متن فیلم‌نامه تجزیه‌شده‌ای در بخش Script Breakdown ثبت نشده است.
                </div>
              ) : (
                <div className="space-y-1 max-h-[540px] overflow-y-auto bg-surface-inset/50 rounded-xl p-4 border border-line">
                  {scriptLines.map((lineText, idx) => {
                    const lineNum = idx + 1;
                    const activeCols = coverages.filter(
                      (c) => lineNum >= c.startLine && lineNum <= c.endLine
                    );
                    return (
                      <div key={lineNum} className="flex items-stretch gap-3 min-h-[28px]">
                        <span className="w-7 text-left tabular-nums-mono text-[10px] text-ink-muted pt-1 select-none shrink-0">
                          {toPersianDigits(lineNum)}
                        </span>
                        <div className="flex items-stretch gap-1 shrink-0 min-w-[44px]">
                          {coverages.map((cv) => {
                            const inside = lineNum >= cv.startLine && lineNum <= cv.endLine;
                            if (!inside) {
                              return <span key={cv.lineId} className="w-3 shrink-0" />;
                            }
                            return (
                              <div
                                key={cv.lineId}
                                title={`پلان ${cv.shotNumber} (${cv.shotSize})`}
                                className="w-3 flex items-center justify-center relative"
                              >
                                {cv.style === 'straight' ? (
                                  <span
                                    className="w-0.5 h-full block rounded-full"
                                    style={{ backgroundColor: cv.colorHex }}
                                  />
                                ) : (
                                  <svg viewBox="0 0 10 28" className="w-2.5 h-full overflow-visible">
                                    <path
                                      d="M5 0 Q9 7 5 14 Q1 21 5 28"
                                      fill="none"
                                      stroke={cv.colorHex}
                                      strokeWidth="2"
                                    />
                                  </svg>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <p
                          className={`text-xs leading-6 flex-1 py-0.5 px-2 rounded ${
                            activeCols.length > 0 ? 'text-ink font-medium bg-surface/60' : 'text-ink-secondary'
                          }`}
                        >
                          {lineText || ' '}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })() : activeSubTab === 'ai_check' ? (
        <div className="rounded-2xl border border-line studio-surface p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div>
              <h3 className="text-sm font-black text-ink flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent-text" />
                بررسی هوشمند تداوم تصویر (AI Continuity Vision Check)
              </h3>
              <p className="text-xs text-ink-secondary mt-1">
                عکس مرجع برداشت قبلی و فریم فعلی صحنه را انتخاب کنید تا هوش مصنوعی اختلاف‌های لباس، گریم، آکسسوار و زاویه نور را گزارش کند.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-line bg-surface-inset p-4 space-y-2.5">
              <label className="block font-bold text-ink">۱. تصویر مرجع (Reference Frame)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setAiRefFile(file);
                  setAiCheckError(null);
                  if (file) {
                    setAiRefPreview(URL.createObjectURL(file));
                  } else {
                    setAiRefPreview(null);
                  }
                }}
                className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-accent-text"
              />
              {aiRefPreview ? (
                <img
                  src={aiRefPreview}
                  alt="فریم مرجع"
                  className="h-44 w-full rounded-xl object-cover border border-line"
                />
              ) : (
                <div className="h-44 rounded-xl border border-dashed border-line flex flex-col items-center justify-center text-ink-muted gap-1.5">
                  <Upload className="w-5 h-5" />
                  <span>بارگذاری عکس مرجع تداوم</span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface-inset p-4 space-y-2.5">
              <label className="block font-bold text-ink">۲. تصویر فعلی صحنه (Current Setup)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setAiCurrFile(file);
                  setAiCheckError(null);
                  if (file) {
                    setAiCurrPreview(URL.createObjectURL(file));
                  } else {
                    setAiCurrPreview(null);
                  }
                }}
                className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-accent-text"
              />
              {aiCurrPreview ? (
                <img
                  src={aiCurrPreview}
                  alt="فریم فعلی"
                  className="h-44 w-full rounded-xl object-cover border border-line"
                />
              ) : (
                <div className="h-44 rounded-xl border border-dashed border-line flex flex-col items-center justify-center text-ink-muted gap-1.5">
                  <Upload className="w-5 h-5" />
                  <span>بارگذاری عکس وضعیت فعلی صحنه</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end text-xs">
            <div className="flex-1">
              <label className="block font-semibold text-ink-secondary mb-1">
                نکات حساس تداوم برای بررسی دقیق‌تر (اختیاری)
              </label>
              <input
                value={aiCheckNotes}
                onChange={(e) => setAiCheckNotes(e.target.value)}
                placeholder="مثلاً: لیوان چای دست راست، عینک روی جیب کت، ساعت مچی..."
                className="w-full h-10 px-3 rounded-xl studio-input"
              />
            </div>
            <button
              type="button"
              disabled={aiChecking || !aiRefFile || !aiCurrFile}
              onClick={async () => {
                if (!aiRefFile || !aiCurrFile) return;
                setAiChecking(true);
                setAiCheckError(null);
                try {
                  const [referenceImageBase64, currentImageBase64] = await Promise.all([
                    compressImageToJpegBase64(aiRefFile),
                    compressImageToJpegBase64(aiCurrFile),
                  ]);
                  const headers = await getAuthHeaders();
                  const res = await fetch('/api/ai/continuity-check', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                      referenceImageBase64,
                      currentImageBase64,
                      sceneNumber: activeScene?.sceneNumber || '1',
                      continuityNotes: aiCheckNotes,
                    }),
                  });
                  const json = await res.json();
                  if (!res.ok || !json.ok || !json.data) {
                    throw new Error(json.error || 'خطا در تحلیل تداوم تصویر');
                  }
                  setAiCheckResult(json.data as AiContinuityCheckResult);
                } catch (err) {
                  setAiCheckError(
                    err instanceof Error ? err.message : 'خطا در ارتباط با سرویس تحلیل تصویر'
                  );
                } finally {
                  setAiChecking(false);
                }
              }}
              className="h-10 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {aiChecking ? 'در حال مقایسه فریم‌ها...' : 'اجرای بررسی تداوم با AI'}
            </button>
          </div>

          {aiCheckError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{aiCheckError}</span>
            </div>
          )}

          {aiCheckResult && (
            <div className="rounded-2xl border border-line bg-surface-inset p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-xs font-black ${
                      aiCheckResult.verdict === 'match'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : aiCheckResult.verdict === 'minor_drift'
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {aiCheckResult.verdict === 'match'
                      ? 'تطابق کامل تداوم'
                      : aiCheckResult.verdict === 'minor_drift'
                      ? 'انحراف جزئی تداوم'
                      : 'مغایرت جدی تداوم'}
                  </span>
                  <span className="tabular-nums-mono text-sm font-black text-ink">
                    امتیاز تطابق: {toPersianDigits(aiCheckResult.matchScorePercent)}٪
                  </span>
                </div>
              </div>
              <p className="text-xs text-ink leading-relaxed">{aiCheckResult.summary}</p>
              {aiCheckResult.discrepancies.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-line">
                  {aiCheckResult.discrepancies.map((d, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-line bg-surface p-3 flex items-start justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-ink">{d.area}</div>
                        <p className="text-ink-secondary mt-0.5">{d.detail}</p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                          d.severity === 'high'
                            ? 'bg-rose-500/15 text-rose-400'
                            : d.severity === 'medium'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-sky-500/15 text-sky-400'
                        }`}
                      >
                        {d.severity === 'high' ? 'فوری' : d.severity === 'medium' ? 'متوسط' : 'جزئی'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Rapid On-Set Slate Logger + Live Stopwatch (L1-L3) */}
        {canLog && (
          <form
            onSubmit={handleLogTake}
            className="space-y-3.5 rounded-2xl border border-line studio-surface p-5 text-xs xl:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2 font-black text-ink">
                <Plus className="h-4 w-4 text-accent-text" />
                <span>ثبت برداشت جدید سرصحنه</span>
              </div>
              <span className="rounded-lg bg-accent-soft px-2.5 py-1 tabular-nums-mono text-xs font-black text-accent-text">
                TAKE {toPersianDigits(nextTakeNumber)}
              </span>
            </div>

            {/* Live On-Set Stopwatch Widget */}
            <div className="rounded-xl border border-accent-border bg-accent-soft/40 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] text-ink-secondary">کرنومتر زنده برداشت (Action → Cut)</div>
                <div className="text-lg font-black tabular-nums-mono text-ink mt-0.5">
                  {String(Math.floor(stopwatchSec / 60)).padStart(2, '0')}:
                  {String(stopwatchSec % 60).padStart(2, '0')}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStopwatchRunning((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black cursor-pointer ${
                    stopwatchRunning
                      ? 'bg-rose-500 text-white'
                      : 'bg-accent text-accent-ink'
                  }`}
                >
                  {stopwatchRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {stopwatchRunning ? 'کات (Cut)' : 'حرکت!'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStopwatchRunning(false);
                    setStopwatchSec(0);
                  }}
                  title="صفر کردن کرنومتر"
                  className="p-1.5 rounded-xl border border-line bg-surface text-ink-secondary hover:text-ink cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">سکانس</label>
                <select
                  value={selectedSceneId}
                  onChange={(e) => setSelectedSceneId(e.target.value)}
                  className="w-full rounded-xl studio-input px-2.5 py-2"
                >
                  {dayScenes.map((sc) => (
                    <option key={sc.sceneId} value={sc.sceneId}>
                      سکانس {toPersianDigits(sc.sceneNumber)} — {sc.title.slice(0, 22)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">شماره پلان (Shot)</label>
                <input
                  value={shotNumber}
                  onChange={(e) => setShotNumber(e.target.value)}
                  placeholder="1A"
                  className="w-full rounded-xl studio-input px-2.5 py-2 tabular-nums-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">رول دوربین</label>
                <input
                  value={cameraRoll}
                  onChange={(e) => setCameraRoll(e.target.value)}
                  className="w-full rounded-xl studio-input px-2.5 py-2 tabular-nums-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">رول صدا</label>
                <input
                  value={soundRoll}
                  onChange={(e) => setSoundRoll(e.target.value)}
                  className="w-full rounded-xl studio-input px-2.5 py-2 tabular-nums-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">مدت (ثانیه)</label>
                <input
                  type="number"
                  min={1}
                  max={1800}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value) || 1)}
                  className="w-full rounded-xl studio-input px-2.5 py-2 tabular-nums-mono"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-semibold text-ink-secondary">تجهیزات دوربین و لنز</label>
                {matchingStoryboardShot && (
                  <span className="text-[10px] text-emerald-400">
                    خودکار از پلان {matchingStoryboardShot.shotNumber}
                  </span>
                )}
              </div>
              <input
                value={lensSpec}
                onChange={(e) => setLensSpec(e.target.value)}
                className="w-full rounded-xl studio-input px-2.5 py-2 tabular-nums-mono text-[11px]"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-semibold text-ink-secondary">وضعیت برداشت</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(TAKE_STATUS_META) as TakeStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatus(st);
                      if (st !== 'good') setIsCircleTake(false);
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition cursor-pointer ${
                      status === st
                        ? TAKE_STATUS_META[st].badge
                        : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
                    }`}
                  >
                    {TAKE_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCircleTake((v) => !v)}
              disabled={status !== 'good'}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-xs font-bold transition disabled:opacity-40 cursor-pointer ${
                isCircleTake && status === 'good'
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-line bg-surface-elevated text-ink-muted'
              }`}
            >
              <Star className={`h-4 w-4 ${isCircleTake && status === 'good' ? 'fill-amber-400' : ''}`} />
              <span>
                {isCircleTake && status === 'good'
                  ? 'برداشت برگزیده (Circle Take)'
                  : 'علامت‌گذاری Circle Take'}
              </span>
            </button>

            <div>
              <label className="mb-1 block font-semibold text-ink-secondary">
                خط نگاه و جهت حرکت (Eyeline & Axis)
              </label>
              <input
                value={eyeline}
                onChange={(e) => setEyeline(e.target.value)}
                placeholder="مثلاً: آرش رو به راست کادر، دست چپ روی کیف..."
                className="w-full rounded-xl studio-input px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-ink-secondary">
                یادداشت تداوم (لباس، گریم، آکسسوار، دیالوگ)
              </label>
              <textarea
                rows={2}
                value={continuityNotes}
                onChange={(e) => setContinuityNotes(e.target.value)}
                placeholder="توضیحات دقیق برای تدوینگر و تداوم پلان بعدی..."
                className="w-full rounded-xl studio-input px-3 py-2"
              />
            </div>

            <div className="rounded-xl border border-line bg-surface-elevated/40 p-2.5 space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                <ImageIcon className="w-3.5 h-3.5 text-accent-text" />
                عکس مرجع تداوم صحنه / لباس / گریم (اختیاری)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setRefPhotoFile(e.target.files?.[0] ?? null)}
                className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-2 file:py-1 file:text-[11px] file:font-bold file:text-accent-text"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !activeScene}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-xs font-black text-accent-ink transition hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
            >
              <Clapperboard className="h-4 w-4" />
              <span>{submitting ? 'در حال ثبت...' : `ثبت برداشت ${toPersianDigits(nextTakeNumber)} روی کلاکت`}</span>
            </button>
          </form>
        )}

        {/* Take Log Table */}
        <div
          className={`space-y-3 rounded-2xl border border-line studio-surface p-5 ${
            canLog ? 'xl:col-span-8' : 'xl:col-span-12'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="text-xs font-black text-ink">
              گزارش برداشت‌های روز {toPersianDigits(selectedDay)} ({toPersianDigits(visibleTakes.length)} برداشت)
            </div>
            <button
              type="button"
              onClick={() => setCircleOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                circleOnly
                  ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                  : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              <span>فقط برداشت‌های برگزیده (Circle Takes)</span>
            </button>
          </div>

          {visibleTakes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-10 text-center text-xs text-ink-muted">
              هنوز برداشتی برای این روز ثبت نشده است.
            </div>
          ) : (
            <div className="max-h-[620px] space-y-2.5 overflow-y-auto pl-0.5">
              {visibleTakes.map((tk) => (
                <div
                  key={tk.takeId}
                  className={`rounded-xl border p-3.5 transition ${
                    tk.isCircleTake
                      ? 'border-amber-500/45 bg-amber-500/[0.06]'
                      : 'border-line bg-surface-elevated/40'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-surface px-2.5 py-1 tabular-nums-mono text-xs font-black text-accent-text">
                        SC {toPersianDigits(tk.sceneNumber)} · {tk.shotNumber} · T{toPersianDigits(tk.takeNumber)}
                      </span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${TAKE_STATUS_META[tk.status].badge}`}
                      >
                        {TAKE_STATUS_META[tk.status].label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 tabular-nums-mono text-[10px] text-ink-muted">
                        <Camera className="h-3 w-3" />
                        {tk.cameraRoll}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 tabular-nums-mono text-[10px] text-ink-muted">
                        <Disc className="h-3 w-3" />
                        {tk.soundRoll}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums-mono text-[10px] text-ink-muted">
                        <Clock className="h-3 w-3" />
                        {toPersianDigits(tk.durationSec)} ثانیه
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canLog && (
                        <button
                          type="button"
                          onClick={() => onToggleCircleTake(tk)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition cursor-pointer ${
                            tk.isCircleTake
                              ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                              : 'border-line bg-surface text-ink-muted hover:text-amber-300'
                          }`}
                        >
                          <Star className={`h-3 w-3 ${tk.isCircleTake ? 'fill-amber-400' : ''}`} />
                          <span>{tk.isCircleTake ? 'برگزیده' : 'نشان برگزیده'}</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteTake(tk.takeId)}
                          className="rounded-lg p-1.5 text-ink-muted hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                          title="حذف برداشت"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 tabular-nums-mono text-[11px] text-ink-muted">{tk.lensSpec}</div>

                  {tk.eyeline && (
                    <div className="mt-1.5 text-[11px] text-sky-400">
                      <span className="font-bold">خط نگاه:</span> {tk.eyeline}
                    </div>
                  )}

                  <p className="mt-1 text-xs leading-6 text-ink">{tk.continuityNotes}</p>

                  {(tk.referencePhotoLocalId || tk.referencePhotoUrl) && (
                    <TakeRefPhotoThumb
                      photoUrl={tk.referencePhotoUrl}
                      localPhotoId={tk.referencePhotoLocalId}
                      onOpen={(src) => setLightboxSrc(src)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Reference Photo Lightbox */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxSrc(null)}
        >
          <div className="relative max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxSrc(null)}
              className="absolute -top-3 -left-3 rounded-full bg-surface border border-line p-1.5 text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxSrc}
              alt="مرجع تداوم"
              className="max-h-[80vh] rounded-2xl border border-line object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
