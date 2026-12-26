import { CrewMember, DepartmentId, ROLE_LABELS, RoleLevel, UserAccount } from '../types/clacket';

export type TabId =
  | 'overview'
  | 'breakdown'
  | 'dood'
  | 'storyboard'
  | 'lookbook'
  | 'locations'
  | 'schedule'
  | 'director'
  | 'callsheet'
  | 'continuity'
  | 'extras'
  | 'equipment'
  | 'dpr'
  | 'dailies'
  | 'tasks'
  | 'messaging'
  | 'budget'
  | 'documents'
  | 'crew'
  | 'ai';

export type NavGroupId =
  | 'command'
  | 'story'
  | 'planning'
  | 'onset'
  | 'post_comms'
  | 'people_finance';

export type NavIconKey =
  | 'LayoutDashboard'
  | 'Bot'
  | 'Scissors'
  | 'TableProperties'
  | 'Film'
  | 'Palette'
  | 'CalendarRange'
  | 'MapPin'
  | 'Package'
  | 'ClipboardCheck'
  | 'Monitor'
  | 'ListChecks'
  | 'Users'
  | 'FileSpreadsheet'
  | 'Video'
  | 'FileText'
  | 'KanbanSquare'
  | 'MessageSquare'
  | 'Wallet';

export type AccessMode = 'full' | 'edit' | 'view' | 'personal';

export interface RoleAccessDetail {
  mode: AccessMode;
  label: string;
  note: string;
}

export interface NavGroupMeta {
  id: NavGroupId;
  label: string;
  description: string;
  shortLabel: string;
}

export interface NavModuleMeta {
  id: TabId;
  label: string;
  shortDesc: string;
  group: NavGroupId;
  iconKey: NavIconKey;
  allowedRoles: RoleLevel[];
  roleAccess: Partial<Record<RoleLevel, RoleAccessDetail>>;
}

export interface PreviewPreset {
  id: string;
  label: string;
  role: RoleLevel;
  dept: DepartmentId;
  memberId: string;
  jobTitle: string;
}

export const ACCESS_MODE_LABELS: Record<AccessMode, string> = {
  full: 'کنترل کامل',
  edit: 'ویرایش',
  view: 'مشاهده',
  personal: 'شخصی',
};

export const ROLE_PREVIEW_PRESETS: PreviewPreset[] = [
  {
    id: 'L1_admin',
    label: 'L1 · کارگردانی و مدیریت کل',
    role: 'L1',
    dept: 'management',
    memberId: 'crew_01',
    jobTitle: 'ادمین و کارگردانی',
  },
  {
    id: 'L2_prod',
    label: 'L2 · مدیر تولید',
    role: 'L2',
    dept: 'production',
    memberId: 'crew_04',
    jobTitle: 'مدیر تولید',
  },
  {
    id: 'L2_dop',
    label: 'L2 · مدیر فیلم‌برداری',
    role: 'L2',
    dept: 'cinematography',
    memberId: 'crew_05',
    jobTitle: 'مدیر فیلم‌برداری',
  },
  {
    id: 'L2_edit',
    label: 'L2 · سرپرست تدوین',
    role: 'L2',
    dept: 'editing',
    memberId: 'crew_06',
    jobTitle: 'سرپرست تدوین',
  },
  {
    id: 'L3_art',
    label: 'L3 · هنری و پشتیبانی',
    role: 'L3',
    dept: 'art_support',
    memberId: 'crew_14',
    jobTitle: 'طراح صحنه',
  },
  {
    id: 'L4_crew',
    label: 'L4 · عوامل اجرا و صحنه',
    role: 'L4',
    dept: 'crew',
    memberId: 'crew_18',
    jobTitle: 'عامل صحنه',
  },
];

export const ROLE_OVERVIEW_META: Record<
  RoleLevel,
  {
    badge: string;
    title: string;
    headline: string;
    summary: string;
    primaryCta: string;
    focusSummary: string;
  }
> = {
  L1: {
    badge: 'سطح یک',
    title: 'مدیریت کل و کارگردانی',
    headline: 'اتاق فرمان کل پروژه',
    summary:
      'کنترل کامل زمان‌بندی، آفیش روزانه، بودجه و هزینه‌های روز، سطح دسترسی اعضای تیم و تحلیل هوشمند گلوگاه‌ها.',
    primaryCta: 'مدیریت آفیش امروز',
    focusSummary: 'دسترسی کامل به تمام ۲۰ بخش پروژه، امور مالی و مدیریت اعضا',
  },
  L2: {
    badge: 'سطح دو',
    title: 'مدیران دپارتمان',
    headline: 'میز مدیریت و هماهنگی دپارتمان',
    summary:
      'برنامه‌ریزی کارهای دپارتمان، مدیریت آفیش، کنترل تجهیزات، بازبینی راش و پیگیری ساعت‌کار تیم بدون دسترسی به بودجه محرمانه.',
    primaryCta: 'هماهنگی آفیش امروز',
    focusSummary: 'مدیریت عملیات، تیم و فایل‌های دپارتمان (۱۹ بخش فعال)',
  },
  L3: {
    badge: 'سطح سه',
    title: 'دستیاران و گروه هنری',
    headline: 'میز اجرا و پشتیبانی صحنه',
    summary:
      'تفکیک سکانس‌ها، ثبت مراحل وظایف محول‌شده، مدیریت لوکیشن و مراجع بصری و مشاهده فقط‌خواندنی اسناد و راش‌ها.',
    primaryCta: 'بررسی آفیش امروز',
    focusSummary: 'همکاری روی صحنه و ثبت پیشرفت کارها (۱۷ بخش فعال)',
  },
  L4: {
    badge: 'سطح چهار',
    title: 'عوامل اجرا و صحنه',
    headline: 'برنامه امروز و وظایف من',
    summary:
      'نمای ساده و متمرکز برای مشاهده ساعت حضور، آدرس لوکیشن، تایید آفیش روزانه، پیگیری کارهای محول‌شده و گفت‌وگوی تیمی.',
    primaryCta: 'مشاهده و تایید آفیش امروز',
    focusSummary: 'نمای سبک صحنه: آفیش، برنامه سکانس‌ها و پیام‌های تیم (۱۲ بخش فعال)',
  },
};

export const NAV_GROUPS: NavGroupMeta[] = [
  {
    id: 'command',
    label: 'اتاق فرمان',
    shortLabel: 'فرمان',
    description: 'نمای کلی وضعیت پروژه، شاخص‌ها و تحلیل هوشمند',
  },
  {
    id: 'story',
    label: 'فیلم‌نامه و پیش‌تولید',
    shortLabel: 'پیش‌تولید',
    description: 'تفکیک متن، برنامه حضور بازیگران و طراحی زبان بصری',
  },
  {
    id: 'planning',
    label: 'زمان‌بندی و تدارکات',
    shortLabel: 'برنامه‌ریزی',
    description: 'چیدمان سکانس‌ها، لوکیشن‌ها، مجوزها و تجهیزات',
  },
  {
    id: 'onset',
    label: 'عملیات سر صحنه',
    shortLabel: 'سر صحنه',
    description: 'آفیش روزانه، مانیتور کارگردان، راکورد، هنروران و گزارش پایان روز',
  },
  {
    id: 'post_comms',
    label: 'تدوین، اسناد و ارتباطات',
    shortLabel: 'اسناد و تدوین',
    description: 'بازبینی راش، بایگانی نسخه‌ها، پیگیری وظایف و گفت‌وگوی دپارتمان‌ها',
  },
  {
    id: 'people_finance',
    label: 'عوامل و امور مالی',
    shortLabel: 'تیم و مالی',
    description: 'فهرست اعضا، ساعت‌کار، بودجه مصوب و هزینه‌های روز',
  },
];

export const NAV_ITEMS: NavModuleMeta[] = [
  // 1. اتاق فرمان
  {
    id: 'overview',
    label: 'نمای کل پروژه',
    shortDesc: 'شاخص‌های زنده، نمودار پیشرفت سکانس‌ها و خلاصه روز',
    group: 'command',
    iconKey: 'LayoutDashboard',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'نمای کلان', note: 'همراه با بودجه، هزینه‌های روز و گلوگاه‌ها' },
      L2: { mode: 'edit', label: 'نمای دپارتمان', note: 'پیشرفت تیم، آفیش و سکانس‌ها بدون اطلاعات مالی' },
      L3: { mode: 'edit', label: 'نمای اجرا', note: 'وظایف، آفیش، سکانس‌ها و وضعیت پشتیبانی' },
      L4: { mode: 'personal', label: 'برنامه من', note: 'ساعت آفیش، وظایف شخصی و اعلان‌های امروز' },
    },
  },
  {
    id: 'ai',
    label: 'تحلیل هوشمند و خودکارسازی',
    shortDesc: 'تشخیص گلوگاه‌های برنامه، پیش‌بینی اثر تغییرات و قوانین خودکار',
    group: 'command',
    iconKey: 'Bot',
    allowedRoles: ['L1', 'L2'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تحلیل مالی و زمانی و ساخت قوانین خودکار' },
      L2: { mode: 'edit', label: 'تحلیل دپارتمان', note: 'پیشنهادهای زمان‌بندی و هماهنگی دپارتمان‌ها' },
    },
  },

  // 2. فیلم‌نامه و پیش‌تولید
  {
    id: 'breakdown',
    label: 'تفکیک فیلم‌نامه',
    shortDesc: 'استخراج بازیگران، آکسسوار، لباس و نیازهای فنی هر سکانس',
    group: 'story',
    iconKey: 'Scissors',
    allowedRoles: ['L1', 'L2', 'L3'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'ورود فیلم‌نامه، تایید نهایی و ارسال هشدار به تیم' },
      L2: { mode: 'edit', label: 'ویرایش', note: 'افزودن و به‌روزرسانی عناصر سکانس‌ها' },
      L3: { mode: 'edit', label: 'تکمیل عناصر', note: 'ثبت جزئیات آکسسوار، لباس و گریم سکانس' },
    },
  },
  {
    id: 'dood',
    label: 'برنامه حضور بازیگران',
    shortDesc: 'ماتریس روز-بازیگر و لوکیشن برای حذف روزهای توقف اضافه',
    group: 'story',
    iconKey: 'TableProperties',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تحلیل کامل روزهای بازی، توقف و خروجی چاپی' },
      L2: { mode: 'edit', label: 'برنامه‌ریزی', note: 'پایش حضور بازیگران و چاپ جدول' },
      L3: { mode: 'view', label: 'مشاهده', note: 'دسترسی فقط‌خواندنی به تقویم بازیگران' },
      L4: { mode: 'view', label: 'مشاهده', note: 'بررسی روزهای حضور بازیگران صحنه' },
    },
  },
  {
    id: 'storyboard',
    label: 'دکوپاژ و دوربین',
    shortDesc: 'طراحی پلان‌ها، میزانسن، لنز، زاویه دوربین و پیش‌نمایش سه‌بعدی',
    group: 'story',
    iconKey: 'Film',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تایید شات‌لیست، ویرایش میزانسن و چاپ' },
      L2: { mode: 'edit', label: 'ویرایش', note: 'طراحی پلان‌ها، انتخاب لنز و به‌روزرسانی چیدمان' },
      L3: { mode: 'edit', label: 'همکاری', note: 'ثبت یادداشت فنی و آماده‌سازی صحنه' },
      L4: { mode: 'view', label: 'مشاهده', note: 'دیدن فهرست پلان‌ها برای آمادگی اجرا' },
    },
  },
  {
    id: 'lookbook',
    label: 'دفترچه بصری و لباس',
    shortDesc: 'بانک تصاویر مرجع نور، رنگ، طراحی صحنه، گریم و لباس',
    group: 'story',
    iconKey: 'Palette',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'ثبت، تایید و مدیریت تمام مراجع بصری' },
      L2: { mode: 'edit', label: 'ویرایش', note: 'افزودن مراجع دپارتمان و برچسب‌گذاری سکانس' },
      L3: { mode: 'edit', label: 'افزودن مرجع', note: 'ثبت عکس لباس، گریم و آکسسوار مرجع' },
      L4: { mode: 'view', label: 'مشاهده', note: 'مرور فقط‌خواندنی فضای بصری صحنه' },
    },
  },

  // 3. زمان‌بندی و تدارکات
  {
    id: 'schedule',
    label: 'تخته زمان‌بندی',
    shortDesc: 'چیدمان روزهای فیلم‌برداری، جابه‌جایی سکانس و هشدار تداخل',
    group: 'planning',
    iconKey: 'CalendarRange',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'قفل روزها، جابه‌جایی سکانس و بروزرسانی خودکار کارها' },
      L2: { mode: 'edit', label: 'ویرایش برنامه', note: 'جابه‌جایی سکانس‌ها و بررسی هشدارها' },
      L3: { mode: 'view', label: 'مشاهده', note: 'مرور جدول روزها و وضعیت سکانس‌ها' },
      L4: { mode: 'view', label: 'مشاهده', note: 'دیدن روز و نوبت فیلم‌برداری سکانس‌ها' },
    },
  },
  {
    id: 'locations',
    label: 'لوکیشن‌ها و مجوزها',
    shortDesc: 'اطلاعات بازدید مکان، نشانی، هماهنگ‌کننده و وضعیت مجوزها',
    group: 'planning',
    iconKey: 'MapPin',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'ثبت لوکیشن، تایید مجوز و مدیریت قراردادها' },
      L2: { mode: 'edit', label: 'ویرایش', note: 'به‌روزرسانی وضعیت مجوز و بسته دپارتمان‌ها' },
      L3: { mode: 'edit', label: 'هماهنگی', note: 'ثبت جزئیات بازدید و هماهنگی میدانی' },
      L4: { mode: 'view', label: 'مشاهده', note: 'دسترسی به نشانی و راهنمای حضور در لوکیشن' },
    },
  },
  {
    id: 'equipment',
    label: 'انبار تجهیزات و اجاره',
    shortDesc: 'کنترل وضعیت دوربین، نور، صدا، تامین‌کنندگان و تحویل روزانه',
    group: 'planning',
    iconKey: 'Package',
    allowedRoles: ['L1', 'L2', 'L3'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تایید رزرو، هزینه اجاره و چاپ لیست تحویل' },
      L2: { mode: 'edit', label: 'مدیریت', note: 'رزرو تجهیزات، تحویل و کنترل بازگشت' },
      L3: { mode: 'edit', label: 'ثبت وضعیت', note: 'اعلام آماده‌سازی یا نقص فنی تجهیزات' },
    },
  },

  // 4. عملیات سر صحنه
  {
    id: 'callsheet',
    label: 'آفیش روزانه',
    shortDesc: 'برنامه رسمی روز فیلم‌برداری، ساعت حضور، نقشه و تایید عوامل',
    group: 'onset',
    iconKey: 'ClipboardCheck',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'تدوین و انتشار', note: 'ساخت چند آفیش، همگام‌سازی و چاپ نسخه رسمی' },
      L2: { mode: 'edit', label: 'ویرایش', note: 'تنظیم ساعت‌ها و پیگیری تایید حضور تیم' },
      L3: { mode: 'personal', label: 'مشاهده و تایید', note: 'دیدن برنامه روز و ثبت تایید حضور خود' },
      L4: { mode: 'personal', label: 'آفیش من', note: 'ساعت حضور، نشانی لوکیشن و تایید یک‌کلیکی' },
    },
  },
  {
    id: 'director',
    label: 'مانیتور کارگردان',
    shortDesc: 'پایش زنده وضعیت برداشت، یادداشت کارگردان و سرعت پیشرفت روز',
    group: 'onset',
    iconKey: 'Monitor',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'ثبت یادداشت کارگردان، انتخاب برداشت و اولویت‌بندی' },
      L2: { mode: 'edit', label: 'پایش زنده', note: 'مشاهده وضعیت برداشت‌ها و هماهنگی اجرا' },
      L3: { mode: 'view', label: 'مشاهده', note: 'پیگیری زنده پلان در حال فیلم‌برداری' },
      L4: { mode: 'view', label: 'مشاهده', note: 'آگاهی از سکانس و برداشت فعال سر صحنه' },
    },
  },
  {
    id: 'continuity',
    label: 'ثبت برداشت و کلاکت',
    shortDesc: 'گزارش منشی صحنه، راکورد لباس و تصویر، لنز و تایم‌کد برداشت‌ها',
    group: 'onset',
    iconKey: 'ListChecks',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تایید برداشت‌های منتخب و چاپ گزارش راکورد' },
      L2: { mode: 'edit', label: 'ویرایش', note: 'بازبینی و اصلاح مشخصات فنی برداشت‌ها' },
      L3: { mode: 'edit', label: 'ثبت برداشت', note: 'ثبت سریع کلاکت، لنز و یادداشت پیوستگی' },
      L4: { mode: 'view', label: 'مشاهده', note: 'دیدن وضعیت برداشت‌ها بدون امکان تغییر' },
    },
  },
  {
    id: 'extras',
    label: 'هنروران و پذیرایی',
    shortDesc: 'مدیریت ورود هنروران، گریم، لباس، استقرار صحنه، غذا و تسویه',
    group: 'onset',
    iconKey: 'Users',
    allowedRoles: ['L1', 'L2', 'L3'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'مدیریت کامل فهرست، بودجه پذیرایی و تایید تسویه' },
      L2: { mode: 'edit', label: 'مدیریت', note: 'جابه‌جایی وضعیت هنروران و برنامه پذیرایی' },
      L3: { mode: 'edit', label: 'اجرا', note: 'ثبت حضور، گریم، لباس و استقرار در صحنه' },
    },
  },
  {
    id: 'dpr',
    label: 'گزارش پایان روز',
    shortDesc: 'جمع‌بندی صفحه‌های گرفته‌شده، زمان پایان کار، اتفاقات و پشتیبان‌گیری',
    group: 'onset',
    iconKey: 'FileSpreadsheet',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'تایید نهایی', note: 'ویرایش، امضای نهایی و چاپ گزارش رسمی روز' },
      L2: { mode: 'edit', label: 'تدوین', note: 'ثبت آمار روز، یادداشت‌ها و تحویل راش' },
      L3: { mode: 'edit', label: 'افزودن یادداشت', note: 'تکمیل گزارش دپارتمان در پایان روز' },
      L4: { mode: 'view', label: 'مشاهده', note: 'دیدن خلاصه عملکرد و ساعت پایان روز گذشته' },
    },
  },

  // 5. تدوین، اسناد و ارتباطات
  {
    id: 'dailies',
    label: 'بازبینی راش و تایم‌کد',
    shortDesc: 'پخش راش، ثبت نظر روی فریم و ارسال فهرست برش به نرم‌افزار تدوین',
    group: 'post_comms',
    iconKey: 'Video',
    allowedRoles: ['L1', 'L2', 'L3'],
    roleAccess: {
      L1: { mode: 'full', label: 'تایید نهایی', note: 'آپلود، تایید راش، حاشیه‌نویسی و خروجی تدوین' },
      L2: { mode: 'edit', label: 'بازبینی', note: 'ثبت نظر تایم‌کددار و مدیریت وضعیت تدوین' },
      L3: { mode: 'view', label: 'مشاهده', note: 'تماشای راش و افزودن یادداشت اصلاحی' },
    },
  },
  {
    id: 'documents',
    label: 'بایگانی اسناد و نسخه‌ها',
    shortDesc: 'نسخه‌های رنگی فیلم‌نامه، قراردادها، نقشه‌ها و فایل‌های مرجع',
    group: 'post_comms',
    iconKey: 'FileText',
    allowedRoles: ['L1', 'L2', 'L3'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'آپلود، مدیریت نسخه‌ها و حذف فایل‌های پروژه' },
      L2: { mode: 'edit', label: 'بارگذاری دپارتمان', note: 'افزودن و به‌روزرسانی اسناد بخش خود' },
      L3: { mode: 'view', label: 'فقط‌خواندنی', note: 'مطالعه و دریافت نسخه‌های مصوب اسناد' },
    },
  },
  {
    id: 'tasks',
    label: 'پیگیری وظایف',
    shortDesc: 'تابلوی کار، چک‌لیست مراحل، وابستگی‌ها و خط زمانی اجرا',
    group: 'post_comms',
    iconKey: 'KanbanSquare',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تعریف کار، تعیین دسترسی، تغییر اولویت و تایید نهایی' },
      L2: { mode: 'edit', label: 'مدیریت تیم', note: 'واگذاری و پیگیری کارهای دپارتمان خود' },
      L3: { mode: 'edit', label: 'ثبت پیشرفت', note: 'انجام مراحل چک‌لیست و اعلام آماده بازبینی' },
      L4: { mode: 'personal', label: 'کارهای عمومی', note: 'مشاهده و تیک‌زدن وظایف محول‌شده به خود' },
    },
  },
  {
    id: 'messaging',
    label: 'گفت‌وگو و اعلان‌ها',
    shortDesc: 'کانال‌های جداگانه هر دپارتمان، پیام‌های سنجاق‌شده و اعلان فوری',
    group: 'post_comms',
    iconKey: 'MessageSquare',
    allowedRoles: ['L1', 'L2', 'L3', 'L4'],
    roleAccess: {
      L1: { mode: 'full', label: 'همه کانال‌ها', note: 'مدیریت تمام کانال‌ها، سنجاق و ارسال اعلان سراسری' },
      L2: { mode: 'edit', label: 'کانال‌های تولید', note: 'ارسال پیام، سنجاق و هماهنگی بین دپارتمان‌ها' },
      L3: { mode: 'edit', label: 'گفت‌وگوی تیمی', note: 'حضور در کانال‌های عمومی و دپارتمان خود' },
      L4: { mode: 'edit', label: 'کانال عمومی', note: 'دریافت اعلان‌های صحنه و پاسخ سریع' },
    },
  },

  // 6. عوامل و امور مالی
  {
    id: 'crew',
    label: 'اعضای تیم و ساعت‌کار',
    shortDesc: 'مدیریت نقش‌ها، سطح دسترسی هر عضو در پروژه و تایم‌کارت روزانه',
    group: 'people_finance',
    iconKey: 'Users',
    allowedRoles: ['L1', 'L2'],
    roleAccess: {
      L1: { mode: 'full', label: 'کنترل کامل', note: 'تغییر سطح L1 تا L4 اعضا، نرخ روزانه و تایید نهایی' },
      L2: { mode: 'edit', label: 'ثبت ساعت‌کار', note: 'مشاهده اعضای تیم و بررسی اضافه‌کاری' },
    },
  },
  {
    id: 'budget',
    label: 'بودجه و هزینه‌های روز',
    shortDesc: 'برآورد مصوب، حواله‌های خرید، هزینه واقعی و هشدار انحراف مالی',
    group: 'people_finance',
    iconKey: 'Wallet',
    allowedRoles: ['L1'],
    roleAccess: {
      L1: { mode: 'full', label: 'محرمانه · کامل', note: 'کنترل انحصاری بودجه، حواله‌ها و هزینه داغ روز' },
    },
  },
];

export function getAccessibleNavItems(role: RoleLevel): NavModuleMeta[] {
  return NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
}

export function getGroupedNav(role: RoleLevel): Array<NavGroupMeta & { items: NavModuleMeta[] }> {
  const allowed = getAccessibleNavItems(role);
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: allowed.filter((item) => item.group === group.id),
  })).filter((group) => group.items.length > 0);
}

export function getRoleAccessCounts(): Record<RoleLevel, number> {
  return {
    L1: getAccessibleNavItems('L1').length,
    L2: getAccessibleNavItems('L2').length,
    L3: getAccessibleNavItems('L3').length,
    L4: getAccessibleNavItems('L4').length,
  };
}

export interface ResolveProjectRoleInput {
  userEmail?: string | null;
  userUid?: string | null;
  account?: Pick<UserAccount, 'roleLevel' | 'department' | 'crewMemberId' | 'displayName'> | null;
  projectCrew: Array<
    Pick<CrewMember, 'memberId' | 'name' | 'jobTitle' | 'roleLevel' | 'department' | 'assignedUid'>
  >;
  bootstrappedAdminEmail: string;
}

export interface ResolvedProjectRole {
  role: RoleLevel;
  department: DepartmentId;
  memberId: string;
  jobTitle: string;
  source: 'admin' | 'project_crew' | 'global_account';
  sourceLabel: string;
}

export function resolveEffectiveProjectRole(input: ResolveProjectRoleInput): ResolvedProjectRole {
  const normalizedEmail = (input.userEmail || '').trim().toLowerCase();
  const adminEmail = input.bootstrappedAdminEmail.trim().toLowerCase();
  const matchedCrew = input.userUid
    ? input.projectCrew.find((member) => member.assignedUid && member.assignedUid === input.userUid)
    : undefined;

  if (normalizedEmail && adminEmail && normalizedEmail === adminEmail) {
    return {
      role: 'L1',
      department: 'management',
      memberId: matchedCrew?.memberId || input.account?.crewMemberId || 'crew_01',
      jobTitle: matchedCrew?.jobTitle || 'ادمین و کارگردانی',
      source: 'admin',
      sourceLabel: 'مدیر کل پلتفرم',
    };
  }

  if (matchedCrew) {
    return {
      role: matchedCrew.roleLevel,
      department: matchedCrew.department,
      memberId: matchedCrew.memberId,
      jobTitle: matchedCrew.jobTitle || ROLE_LABELS[matchedCrew.roleLevel].title,
      source: 'project_crew',
      sourceLabel: 'سمت ثبت‌شده در این پروژه',
    };
  }

  const fallbackRole: RoleLevel = input.account?.roleLevel ?? 'L4';
  const fallbackDept: DepartmentId = input.account?.department ?? 'crew';

  return {
    role: fallbackRole,
    department: fallbackDept,
    memberId: input.account?.crewMemberId || 'crew_18',
    jobTitle: ROLE_LABELS[fallbackRole].title,
    source: 'global_account',
    sourceLabel: 'سطح پیش‌فرض حساب',
  };
}
