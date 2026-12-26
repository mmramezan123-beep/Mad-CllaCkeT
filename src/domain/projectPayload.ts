import type {
  ClacketProject,
  ProductionType,
  ProjectLifecycleStatus,
} from '../types/clacket';

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const VALID_PRODUCTION_TYPES: ReadonlyArray<ProductionType> = [
  'feature',
  'series',
  'commercial',
  'documentary',
  'short_film',
  'music_video',
  'animation',
  'telefilm',
  'web_show',
  'corporate',
  'educational',
  'stage_event',
];

const VALID_PROJECT_STATUSES: ReadonlyArray<ProjectLifecycleStatus> = [
  'pre_production',
  'shooting',
  'post_production',
  'wrapped',
];

export type CreateProjectInput = Omit<
  ClacketProject,
  'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'
>;

export interface ProjectCreationDocs {
  project: {
    projectId: string;
    ownerId: string;
    title: string;
    productionType: ProductionType;
    status: ProjectLifecycleStatus;
    directorName: string;
    startDateIso: string;
    summary: string;
  };
  starterCrew: {
    memberId: string;
    ownerId: string;
    projectId: string;
    name: string;
    jobTitle: string;
    roleLevel: 'L1';
    department: 'management';
    status: 'on_set';
    tasksCompleted: number;
    onTimeRate: number;
    stagesLogged: number;
    avgRsvpMinutes: number;
    assignedUid: string;
  } | null;
  starterScene: {
    sceneId: string;
    ownerId: string;
    projectId: string;
    sceneNumber: string;
    title: string;
    intExt: 'INT';
    dayNight: 'DAY';
    eighths: number;
    shootDay: number;
    shootDateIso: string;
    phase: 'pre_production';
    location: string;
    department: 'cinematography';
    status: 'scheduled';
    conflictNote: string;
  } | null;
  starterCallSheet: {
    callSheetId: string;
    ownerId: string;
    projectId: string;
    shootDay: number;
    dateIso: string;
    title: string;
    location: string;
    locationAddress: string;
    weatherSummary: string;
    sunrise: string;
    sunset: string;
    generalCallTime: string;
    deptCallTimes: Record<string, string>;
    sceneIds: string[];
    safetyNotes: string;
    published: boolean;
  } | null;
  starterBudgetItem: {
    itemId: string;
    ownerId: string;
    projectId: string;
    accountCode: string;
    category: 'ATL';
    department: 'management';
    title: string;
    plannedToman: number;
    actualToman: number;
    hotCostToman: number;
    notes: string;
  } | null;
  starterMessage: {
    messageId: string;
    ownerId: string;
    projectId: string;
    channel: 'general';
    senderUid: string;
    senderName: string;
    senderRole: 'L1';
    body: string;
    linkedTaskTitle: string;
  } | null;
}

export function sanitizeClip(value: string | undefined | null, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function isValidFirestoreId(id: string): boolean {
  return SAFE_ID_REGEX.test(id);
}

export function normalizeStartDateIso(raw: string | undefined | null, fallbackIso?: string): string {
  const today = fallbackIso && fallbackIso.trim().length >= 8 && fallbackIso.trim().length <= 32
    ? fallbackIso.trim().slice(0, 32)
    : new Date().toISOString().slice(0, 10);
  const candidate = (raw ?? '').trim().slice(0, 32);
  if (candidate.length >= 8 && candidate.length <= 32) {
    return candidate;
  }
  return today;
}

export function normalizeProductionType(raw: string | undefined | null): ProductionType {
  return VALID_PRODUCTION_TYPES.includes(raw as ProductionType)
    ? (raw as ProductionType)
    : 'feature';
}

export function normalizeProjectStatus(raw: string | undefined | null): ProjectLifecycleStatus {
  return VALID_PROJECT_STATUSES.includes(raw as ProjectLifecycleStatus)
    ? (raw as ProjectLifecycleStatus)
    : 'pre_production';
}

export function buildNewProjectDocs(params: {
  ownerUid: string;
  ownerName: string;
  payload: CreateProjectInput;
  withStarterTemplate: boolean;
  ids: {
    projectId: string;
    crewId: string;
    sceneId: string;
    callSheetId: string;
    budgetId: string;
    messageId: string;
  };
  fallbackDateIso?: string;
}): ProjectCreationDocs {
  const { ownerUid, ownerName, payload, withStarterTemplate, ids, fallbackDateIso } = params;

  const cleanOwnerUid = ownerUid.trim();
  if (!isValidFirestoreId(cleanOwnerUid)) {
    throw new Error('نشست کاربری معتبر نیست. لطفاً دوباره وارد حساب شوید.');
  }
  if (!isValidFirestoreId(ids.projectId)) {
    throw new Error('شناسه پروژه معتبر نیست.');
  }

  const title = sanitizeClip(payload.title, 160);
  if (!title) {
    throw new Error('نام پروژه نمی‌تواند خالی باشد.');
  }

  const directorName = sanitizeClip(payload.directorName, 120);
  if (!directorName) {
    throw new Error('نام کارگردان نمی‌تواند خالی باشد.');
  }

  const productionType = normalizeProductionType(payload.productionType);
  const status = normalizeProjectStatus(payload.status);
  const startDateIso = normalizeStartDateIso(payload.startDateIso, fallbackDateIso);
  const summary = sanitizeClip(payload.summary, 600);
  const safeActorName = sanitizeClip(ownerName, 120) || directorName || 'مدیر پروژه';

  const project: ProjectCreationDocs['project'] = {
    projectId: ids.projectId,
    ownerId: cleanOwnerUid,
    title,
    productionType,
    status,
    directorName,
    startDateIso,
    summary,
  };

  if (!withStarterTemplate) {
    return {
      project,
      starterCrew: null,
      starterScene: null,
      starterCallSheet: null,
      starterBudgetItem: null,
      starterMessage: null,
    };
  }

  if (
    !isValidFirestoreId(ids.crewId) ||
    !isValidFirestoreId(ids.sceneId) ||
    !isValidFirestoreId(ids.callSheetId) ||
    !isValidFirestoreId(ids.budgetId) ||
    !isValidFirestoreId(ids.messageId)
  ) {
    throw new Error('شناسه‌های قالب شروع پروژه معتبر نیستند.');
  }

  return {
    project,
    starterCrew: {
      memberId: ids.crewId,
      ownerId: cleanOwnerUid,
      projectId: ids.projectId,
      name: safeActorName,
      jobTitle: 'تهیه‌کننده و مدیر پروژه',
      roleLevel: 'L1',
      department: 'management',
      status: 'on_set',
      tasksCompleted: 0,
      onTimeRate: 100,
      stagesLogged: 0,
      avgRsvpMinutes: 2,
      assignedUid: cleanOwnerUid,
    },
    starterScene: {
      sceneId: ids.sceneId,
      ownerId: cleanOwnerUid,
      projectId: ids.projectId,
      sceneNumber: '01',
      title: sanitizeClip(`سکانس افتتاحیه — ${title}`, 180),
      intExt: 'INT',
      dayNight: 'DAY',
      eighths: 16,
      shootDay: 1,
      shootDateIso: startDateIso,
      phase: 'pre_production',
      location: 'لوکیشن اصلی روز اول',
      department: 'cinematography',
      status: 'scheduled',
      conflictNote: '',
    },
    starterCallSheet: {
      callSheetId: ids.callSheetId,
      ownerId: cleanOwnerUid,
      projectId: ids.projectId,
      shootDay: 1,
      dateIso: startDateIso,
      title: sanitizeClip(`آفیش روز اول — ${title}`, 180),
      location: 'لوکیشن اصلی روز اول',
      locationAddress: 'تهران — هماهنگی از طریق دفتر تولید',
      weatherSummary: 'صاف و معتدل',
      sunrise: '۰۶:۳۰',
      sunset: '۱۸:۰۰',
      generalCallTime: '۰۷:۰۰',
      deptCallTimes: {
        management: '۰۶:۳۰',
        production: '۰۶:۰۰',
        cinematography: '۰۶:۴۵',
        art_support: '۰۶:۳۰',
        editing: '۰۹:۰۰',
        crew: '۰۷:۰۰',
      },
      sceneIds: [ids.sceneId],
      safetyNotes: 'جلسه توجیهی ایمنی سرصحنه ۱۵ دقیقه پیش از شروع فیلم‌برداری برگزار می‌شود.',
      published: false,
    },
    starterBudgetItem: {
      itemId: ids.budgetId,
      ownerId: cleanOwnerUid,
      projectId: ids.projectId,
      accountCode: '100-ATL',
      category: 'ATL',
      department: 'management',
      title: 'پیش‌تولید، فیلم‌نامه و کارگردانی',
      plannedToman: 1_500_000_000,
      actualToman: 0,
      hotCostToman: 0,
      notes: 'ردیف پایه ایجادشده همراه با پروژه جدید',
    },
    starterMessage: {
      messageId: ids.messageId,
      ownerId: cleanOwnerUid,
      projectId: ids.projectId,
      channel: 'general',
      senderUid: cleanOwnerUid,
      senderName: safeActorName,
      senderRole: 'L1',
      body: sanitizeClip(`فضای کاری پروژه «${title}» ایجاد شد. خوش آمدید!`, 1000),
      linkedTaskTitle: '',
    },
  };
}

export function sanitizeProjectPatch(
  patch: Partial<Pick<ClacketProject, 'title' | 'productionType' | 'status' | 'directorName' | 'startDateIso' | 'summary'>>
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    const title = sanitizeClip(patch.title, 160);
    if (!title) {
      throw new Error('نام پروژه نمی‌تواند خالی باشد.');
    }
    clean.title = title;
  }
  if (patch.productionType !== undefined) {
    clean.productionType = normalizeProductionType(patch.productionType);
  }
  if (patch.status !== undefined) {
    clean.status = normalizeProjectStatus(patch.status);
  }
  if (patch.directorName !== undefined) {
    const directorName = sanitizeClip(patch.directorName, 120);
    if (!directorName) {
      throw new Error('نام کارگردان نمی‌تواند خالی باشد.');
    }
    clean.directorName = directorName;
  }
  if (patch.startDateIso !== undefined) {
    clean.startDateIso = normalizeStartDateIso(patch.startDateIso);
  }
  if (patch.summary !== undefined) {
    clean.summary = sanitizeClip(patch.summary, 600);
  }
  return clean;
}

export function parseProjectMutationError(err: unknown): {
  title: string;
  detail: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? 'خطای نامشخص');
  let parsedError = raw;
  let path = '';
  let emailVerified: boolean | null | undefined;

  try {
    const obj = JSON.parse(raw) as {
      error?: string;
      path?: string | null;
      authInfo?: { emailVerified?: boolean | null };
    };
    if (obj && typeof obj === 'object' && typeof obj.error === 'string') {
      parsedError = obj.error;
      path = obj.path ?? '';
      emailVerified = obj.authInfo?.emailVerified;
    }
  } catch {
    // Plain error message (e.g., validation error)
  }

  const lower = parsedError.toLowerCase();

  if (lower.includes('quota exceeded')) {
    return {
      title: 'سقف سهمیه روزانه پایگاه داده پر شده است',
      detail: 'سهمیه روزانه Firestore به پایان رسیده است و بامداد به وقت اقیانوس آرام بازنشانی می‌شود.',
    };
  }

  if (emailVerified === false) {
    return {
      title: 'ایمیل حساب کاربری تأیید نشده است',
      detail: 'برای ساخت یا ویرایش پروژه، ایمیل حساب گوگل باید تأیید شده باشد.',
    };
  }

  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied') || lower.includes('permission_denied')) {
    return {
      title: 'عدم دسترسی برای ثبت پروژه جدید',
      detail: path
        ? `دسترسی نوشتن در مسیر ${path} رد شد. فقط مدیر سطح ۱ (L1) با ایمیل تأییدشده مجاز به ساخت پروژه است.`
        : 'فقط مدیر سطح ۱ (L1) با ایمیل تأییدشده مجاز به ساخت پروژه است.',
    };
  }

  if (lower.includes('unauthenticated')) {
    return {
      title: 'نشست کاربری منقضی شده است',
      detail: 'لطفاً یک‌بار خارج شوید و دوباره با حساب گوگل وارد شوید.',
    };
  }

  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return {
      title: 'ارتباط با سرور برقرار نشد',
      detail: 'لطفاً اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
    };
  }

  if (lower.includes('invalid-argument') || lower.includes('failed-precondition')) {
    return {
      title: 'ساختار داده‌های پروژه نامعتبر است',
      detail: parsedError,
    };
  }

  return {
    title: 'خطا در ثبت اطلاعات پروژه',
    detail: path ? `${parsedError} (${path})` : parsedError,
  };
}
