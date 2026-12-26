import type {
  BudgetItem,
  CallSheet,
  ClacketProject,
  CrewMember,
  DepartmentId,
  ProductionLocation,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import { DEPARTMENT_LABELS } from '../types/clacket';

export interface KeyCrewRoleTemplate {
  id: string;
  jobTitle: string;
  department: DepartmentId;
  roleLevel: RoleLevel;
  accessHint: string;
}

export const KEY_CREW_ROLE_TEMPLATES: ReadonlyArray<KeyCrewRoleTemplate> = [
  {
    id: 'producer',
    jobTitle: 'تهیه‌کننده',
    department: 'management',
    roleLevel: 'L1',
    accessHint: 'دسترسی کامل شامل بودجه، عوامل و تأیید نهایی',
  },
  {
    id: 'director',
    jobTitle: 'کارگردان',
    department: 'management',
    roleLevel: 'L1',
    accessHint: 'فرمان پروژه، دکوپاژ، راش‌ها و تأیید هنری',
  },
  {
    id: 'production_manager',
    jobTitle: 'مدیر تولید',
    department: 'production',
    roleLevel: 'L2',
    accessHint: 'آفیش، زمان‌بندی، تدارکات و هماهنگی تیم بدون بودجه محرمانه',
  },
  {
    id: 'first_ad',
    jobTitle: 'دستیار اول کارگردان',
    department: 'production',
    roleLevel: 'L2',
    accessHint: 'برنامه روز، سکانس‌ها، هنروران و پیگیری سرصحنه',
  },
  {
    id: 'dop',
    jobTitle: 'مدیر فیلم‌برداری',
    department: 'cinematography',
    roleLevel: 'L2',
    accessHint: 'دکوپاژ، لنز، تجهیزات تصویر و بازبینی راش',
  },
  {
    id: 'editor',
    jobTitle: 'سرپرست تدوین',
    department: 'editing',
    roleLevel: 'L2',
    accessHint: 'بازبینی راش، تایم‌کد، گزارش پایان روز و اسناد',
  },
  {
    id: 'sound_mixer',
    jobTitle: 'صدابردار',
    department: 'cinematography',
    roleLevel: 'L3',
    accessHint: 'آفیش، سکانس‌ها، برداشت‌ها و تجهیزات صدا',
  },
  {
    id: 'script_supervisor',
    jobTitle: 'منشی صحنه',
    department: 'production',
    roleLevel: 'L3',
    accessHint: 'ثبت برداشت و کلاکت، پیوستگی و گزارش روزانه',
  },
  {
    id: 'art_designer',
    jobTitle: 'طراح صحنه و لباس',
    department: 'art_support',
    roleLevel: 'L3',
    accessHint: 'تفکیک متن، دفترچه بصری و هماهنگی لوکیشن',
  },
  {
    id: 'location_runner',
    jobTitle: 'عامل اجرا و پشتیبانی صحنه',
    department: 'crew',
    roleLevel: 'L4',
    accessHint: 'نمای سبک صحنه: آفیش من، نشانی و پیام‌های عمومی',
  },
];

export interface ReadinessItem {
  id: 'info' | 'crew' | 'scene' | 'location' | 'callsheet' | 'budget';
  label: string;
  detail: string;
  done: boolean;
  required: boolean;
}

export interface ProjectReadiness {
  items: ReadinessItem[];
  completedCount: number;
  totalCount: number;
  percent: number;
  needsSetupBanner: boolean;
}

export function evaluateProjectReadiness(params: {
  project: Pick<ClacketProject, 'title' | 'directorName' | 'startDateIso' | 'summary'> | null;
  crew: ReadonlyArray<Pick<CrewMember, 'memberId'>>;
  scenes: ReadonlyArray<Pick<ScheduleScene, 'sceneId'>>;
  locations: ReadonlyArray<Pick<ProductionLocation, 'locationId'>>;
  callSheets: ReadonlyArray<Pick<CallSheet, 'callSheetId'>>;
  budgetItems: ReadonlyArray<Pick<BudgetItem, 'itemId'>>;
}): ProjectReadiness {
  const { project, crew, scenes, locations, callSheets, budgetItems } = params;

  const hasInfo = Boolean(
    project?.title?.trim() && project?.directorName?.trim() && project?.startDateIso?.trim()
  );
  const hasCrew = crew.length >= 2;
  const hasScene = scenes.length >= 1;
  const hasLocation = locations.length >= 1;
  const hasCallSheet = callSheets.length >= 1;
  const hasBudget = budgetItems.length >= 1;

  const items: ReadinessItem[] = [
    {
      id: 'info',
      label: 'مشخصات و شناسنامه پروژه',
      detail: hasInfo ? `${project?.title} · کارگردان: ${project?.directorName}` : 'نام فیلم، کارگردان و تاریخ شروع را تکمیل کنید.',
      done: hasInfo,
      required: true,
    },
    {
      id: 'crew',
      label: 'تعیین عوامل کلیدی و سطح دسترسی',
      detail:
        crew.length === 0
          ? 'هنوز هیچ عضوی به پروژه اضافه نشده است.'
          : crew.length === 1
            ? 'تنها یک نفر ثبت شده؛ سایر عوامل کلیدی را اضافه کنید.'
            : `${crew.length} عضو در ساختار پروژه ثبت شده‌اند.`,
      done: hasCrew,
      required: true,
    },
    {
      id: 'scene',
      label: 'ثبت اولین سکانس برنامه',
      detail: hasScene ? `${scenes.length} سکانس در برنامه پروژه ثبت است.` : 'حداقل یک سکانس برای شروع زمان‌بندی اضافه کنید.',
      done: hasScene,
      required: true,
    },
    {
      id: 'location',
      label: 'ثبت اولین لوکیشن اصلی',
      detail: hasLocation ? `${locations.length} لوکیشن در پروژه تعریف شده است.` : 'لوکیشن اصلی یا دفتر پروژه را ثبت کنید.',
      done: hasLocation,
      required: false,
    },
    {
      id: 'callsheet',
      label: 'آماده‌سازی آفیش روز اول',
      detail: hasCallSheet ? `${callSheets.length} آفیش در پروژه وجود دارد.` : 'آفیش روز اول برای هماهنگی عوامل آماده نیست.',
      done: hasCallSheet,
      required: false,
    },
    {
      id: 'budget',
      label: 'برآورد اولیه بودجه (ویژه مدیر)',
      detail: hasBudget ? `${budgetItems.length} ردیف مالی ثبت شده است.` : 'ردیف‌های اولیه بودجه را در بخش مالی اضافه کنید.',
      done: hasBudget,
      required: false,
    },
  ];

  const completedCount = items.filter((item) => item.done).length;
  const totalCount = items.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const needsSetupBanner = !hasInfo || !hasCrew || !hasScene || !hasLocation;

  return {
    items,
    completedCount,
    totalCount,
    percent,
    needsSetupBanner,
  };
}

export function getMissingKeyRoles(
  crew: ReadonlyArray<Pick<CrewMember, 'jobTitle'>>
): KeyCrewRoleTemplate[] {
  const existingTitles = new Set(
    crew.map((member) => member.jobTitle.trim().toLowerCase())
  );
  return KEY_CREW_ROLE_TEMPLATES.filter(
    (tpl) => !existingTitles.has(tpl.jobTitle.trim().toLowerCase())
  );
}

export interface RoleHomeProfile {
  heading: string;
  subtitle: string;
  roleLabel: string;
}

export function getRoleHomeProfile(
  roleLevel: RoleLevel,
  department: DepartmentId,
  jobTitle?: string
): RoleHomeProfile {
  const deptLabel = DEPARTMENT_LABELS[department] || 'پروژه';
  const cleanJob = (jobTitle || '').trim();

  switch (roleLevel) {
    case 'L1':
      return {
        heading: 'اتاق مدیریت پروژه',
        subtitle: 'مرور وضعیت روز، عوامل، سکانس‌ها و موارد نیازمند تصمیم مدیر',
        roleLabel: cleanJob || 'ادمین و کارگردانی',
      };
    case 'L2':
      return {
        heading: `میز ${cleanJob || `مدیر ${deptLabel}`}`,
        subtitle: `هماهنگی کارها، سکانس‌ها و آفیش دپارتمان ${deptLabel}`,
        roleLabel: cleanJob || `سرپرست ${deptLabel}`,
      };
    case 'L3':
      return {
        heading: 'برنامه اجرا و صحنه',
        subtitle: `چک‌لیست روزانه، سکانس‌های فعال و هماهنگی با ${deptLabel}`,
        roleLabel: cleanJob || 'دستیار و پشتیبانی',
      };
    case 'L4':
      return {
        heading: 'برنامه امروز من',
        subtitle: 'ساعت حضور، نشانی لوکیشن، تأیید آفیش و پیام‌های عمومی صحنه',
        roleLabel: cleanJob || 'عوامل صحنه',
      };
  }
}
