import { Timestamp } from 'firebase/firestore';

export type RoleLevel = 'L1' | 'L2' | 'L3' | 'L4';

export type DepartmentId =
  | 'management'
  | 'production'
  | 'cinematography'
  | 'editing'
  | 'art_support'
  | 'crew';

export type ProductionPhase =
  | 'pre_production'
  | 'production'
  | 'post_production';

export type TaskStatus =
  | 'queued'
  | 'in_progress'
  | 'pending_review'
  | 'revision'
  | 'approved';

export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';

export interface UserAccount {
  uid: string;
  displayName: string;
  roleLevel: RoleLevel;
  department: DepartmentId;
  crewMemberId?: string;
  roleCode?: string;
  subLeadFlag?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CrewMember {
  memberId: string;
  ownerId: string;
  projectId: string;
  name: string;
  jobTitle: string;
  roleLevel: RoleLevel;
  department: DepartmentId;
  status: 'on_set' | 'active' | 'off_duty';
  tasksCompleted: number;
  onTimeRate: number;
  stagesLogged: number;
  avgRsvpMinutes: number;
  assignedUid?: string;
  roleCode?: string;
  subLeadFlag?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CrewPrivate {
  memberId: string;
  ownerId: string;
  projectId?: string;
  assignedUid?: string;
  email: string;
  phone: string;
  emergencyContact?: string;
  dailyRateToman: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ScheduleScene {
  sceneId: string;
  ownerId: string;
  projectId: string;
  sceneNumber: string;
  title: string;
  intExt: 'INT' | 'EXT' | 'INT_EXT';
  dayNight: 'DAY' | 'NIGHT' | 'DAWN' | 'DUSK';
  eighths: number;
  shootDay: number;
  shootDateIso: string;
  phase: ProductionPhase;
  location: string;
  department: DepartmentId;
  status: 'scheduled' | 'in_progress' | 'wrapped' | 'delayed';
  conflictNote?: string;
  episodeNumber?: string;
  shootingBlock?: string;
  locationId?: string;
  estimatedWrapTime?: string;
  setupMinutes?: number;
  extrasNeededCount?: number;
  locked?: boolean;
  revisionColor?: ScriptRevisionColor;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CallSheet {
  callSheetId: string;
  ownerId: string;
  projectId: string;
  shootDay: number;
  dateIso: string;
  title: string;
  location: string;
  locationAddress?: string;
  locationMapUrl?: string;
  locationId?: string;
  nearestHospital?: string;
  parkingNotes?: string;
  weatherSummary: string;
  sunrise: string;
  sunset: string;
  generalCallTime: string;
  deptCallTimes: Record<string, string>;
  sceneIds: string[];
  safetyNotes: string;
  published: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CallSheetRsvp {
  memberId: string;
  callSheetId: string;
  ownerId: string;
  projectId: string;
  crewName: string;
  roleLevel: RoleLevel;
  department: DepartmentId;
  confirmed: boolean;
  confirmedByUid?: string;
  note?: string;
  updatedAt?: Timestamp;
}

export interface DailyReport {
  reportId: string;
  ownerId: string;
  projectId: string;
  shootDay: number;
  dateIso: string;
  plannedEighths: number;
  shotEighths: number;
  plannedSetups: number;
  completedSetups: number;
  wrapTime: string;
  delayMinutes: number;
  delayReason?: string;
  sceneNotes: string;
  cameraRollsSummary?: string;
  soundRollsSummary?: string;
  mealPenalties?: number;
  safetyLog?: string;
  authorName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TaskStage {
  id: string;
  title: string;
  done: boolean;
  completedBy?: string;
  completedAtIso?: string;
  note?: string;
}

export type TaskVisibility = 'l1_only' | 'l1_l2' | 'l1_l3' | 'all_crew';

export const TASK_VISIBILITY_META: Record<
  TaskVisibility,
  { shortLabel: string; label: string; minRole: RoleLevel; desc: string }
> = {
  l1_only: {
    shortLabel: 'فقط L1',
    label: 'محرمانه فرماندهی (L1)',
    minRole: 'L1',
    desc: 'فقط قابل مشاهده و مدیریت توسط سطح L1 (تهیه‌کننده، کارگردان، ادمین)',
  },
  l1_l2: {
    shortLabel: 'L1–L2',
    label: 'مدیران دپارتمان (L1–L2)',
    minRole: 'L2',
    desc: 'قابل مشاهده و پیگیری توسط فرماندهی ارشد و مدیران دپارتمان‌ها',
  },
  l1_l3: {
    shortLabel: 'L1–L3',
    label: 'دپارتمان و پشتیبانی (L1–L3)',
    minRole: 'L3',
    desc: 'قابل مشاهده و تیک‌زدن مراحل توسط سطوح L1 تا L3 (پشتیبانی و دستیاران)',
  },
  all_crew: {
    shortLabel: 'همه (L1–L4)',
    label: 'عوامل اجرایی و صحنه (L1–L4)',
    minRole: 'L4',
    desc: 'تسک‌های اجرایی مشترک قابل مشاهده و گزارش پیشرفت توسط کل عوامل صحنه',
  },
};

export interface ProductionTask {
  taskId: string;
  ownerId: string;
  projectId: string;
  visibility: TaskVisibility;
  title: string;
  description: string;
  phase: ProductionPhase;
  department: DepartmentId;
  sceneId?: string;
  sceneNumber?: string;
  shootDay?: number;
  startDateIso?: string;
  dependsOnTaskIds?: string[];
  milestoneTag?: string;
  assigneeMemberId: string;
  assigneeName: string;
  assigneeUid?: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDateIso: string;
  stages: TaskStage[];
  progressPercent: number;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BudgetItem {
  itemId: string;
  ownerId: string;
  projectId: string;
  accountCode: string;
  category: 'ATL' | 'BTL' | 'POST' | 'CONTINGENCY';
  department: DepartmentId;
  title: string;
  plannedToman: number;
  actualToman: number;
  hotCostToman: number;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ScriptRevisionColor =
  | 'white'
  | 'blue'
  | 'pink'
  | 'yellow'
  | 'green'
  | 'goldenrod';

export interface ProjectDocument {
  docId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  title: string;
  category: 'script' | 'shotlist' | 'storyboard' | 'dailies' | 'logistics' | 'editing';
  department: DepartmentId;
  version: string;
  revisionColor?: ScriptRevisionColor;
  summary: string;
  attachmentUrl?: string;
  localMediaId?: string;
  fileName?: string;
  mimeType?: string;
  uploadedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChannelMessage {
  messageId: string;
  ownerId: string;
  projectId: string;
  channel: 'general' | 'management' | 'production' | 'cinematography' | 'editing' | 'art_support';
  senderUid: string;
  senderName: string;
  senderRole: RoleLevel;
  body: string;
  linkedTaskTitle?: string;
  pinned?: boolean;
  attachmentLabel?: string;
  attachmentUrl?: string;
  attachmentLocalMediaId?: string;
  attachmentKind?: 'image' | 'pdf' | 'location' | 'link';
  createdAt?: Timestamp;
}

export interface LiveNotification {
  notifId: string;
  ownerId: string;
  projectId: string;
  targetScope: 'all' | RoleLevel;
  targetDepartment: 'all' | DepartmentId;
  title: string;
  body: string;
  kind: 'callsheet' | 'task' | 'bottleneck' | 'budget' | 'automation';
  severity: 'info' | 'warning' | 'critical';
  readByUids: string[];
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AutomationRule {
  ruleId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l2';
  name: string;
  triggerEvent: 'scene_wrapped' | 'task_completed' | 'budget_overrun' | 'callsheet_published';
  sourceDepartment: DepartmentId;
  targetDepartment: DepartmentId;
  actionSummary: string;
  enabled: boolean;
  runsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiBottleneckItem {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium';
  department: DepartmentId;
  rootCause: string;
  scheduleImpact: string;
  budgetImpactToman: number;
  recommendedAction: string;
  autoActionType: 'create_task' | 'send_alert' | 'create_automation';
  autoTaskTitle: string;
}

export interface AiAnalysisResponse {
  executiveSummary: string;
  healthStatus: 'nominal' | 'caution' | 'critical';
  bottlenecks: AiBottleneckItem[];
  budgetForecast: {
    projectedVarianceToman: number;
    riskSummary: string;
    savingTips: string[];
  };
  automationSuggestions: {
    name: string;
    triggerEvent: 'scene_wrapped' | 'task_completed' | 'budget_overrun' | 'callsheet_published';
    sourceDepartment: DepartmentId;
    targetDepartment: DepartmentId;
    actionSummary: string;
  }[];
}

export const DEPARTMENT_LABELS: Record<DepartmentId, string> = {
  management: 'کارگردانی و مدیریت کل',
  production: 'تولید و برنامه‌ریزی',
  cinematography: 'فیلم‌برداری و نور',
  editing: 'تدوین و پس‌تولید',
  art_support: 'صحنه، لباس و پشتیبانی',
  crew: 'عوامل اجرا و صحنه',
};

export const ROLE_LABELS: Record<RoleLevel, { short: string; title: string; count: number; desc: string }> = {
  L1: {
    short: 'L1',
    title: 'مدیریت کل و کارگردانی',
    count: 3,
    desc: 'کنترل کامل برنامه، بودجه و هزینه‌های روز، تحلیل هوشمند، مدیریت اعضا و تایید نهایی',
  },
  L2: {
    short: 'L2',
    title: 'مدیران دپارتمان',
    count: 3,
    desc: 'برنامه‌ریزی و پیگیری تیم، تجهیزات، آفیش، بایگانی دپارتمان و ساعت‌کار بدون بودجه محرمانه',
  },
  L3: {
    short: 'L3',
    title: 'دستیاران و گروه هنری',
    count: 11,
    desc: 'تکمیل تفکیک فیلم‌نامه، ثبت برداشت و مراحل کارها و مشاهده فقط‌خواندنی اسناد و راش‌ها',
  },
  L4: {
    short: 'L4',
    title: 'عوامل اجرا و صحنه',
    count: 33,
    desc: 'مشاهده آفیش روزانه و تایید حضور، برنامه سکانس‌ها، لوکیشن، کارهای شخصی و گفت‌وگوی تیمی',
  },
};

export const PHASE_LABELS: Record<ProductionPhase, string> = {
  pre_production: 'پیش‌تولید',
  production: 'فیلم‌برداری',
  post_production: 'پس‌تولید',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  queued: 'در صف انجام',
  in_progress: 'در حال اجرا',
  pending_review: 'منتظر تایید',
  revision: 'نیازمند اصلاح',
  approved: 'تایید نهایی',
};

export type ShotSize = 'EWS' | 'WS' | 'FS' | 'MS' | 'MCU' | 'CU' | 'ECU' | 'OTS' | 'POV';
export type CameraAngle = 'eye_level' | 'low_angle' | 'high_angle' | 'dutch' | 'overhead';
export type AspectRatioPreset = '2.39:1' | '1.85:1' | '16:9' | '4:3';
export type ActorPose = 'standing' | 'walking' | 'running' | 'sitting' | 'talking' | 'ots_back' | 'examining';
export type ActorFacing = 'front' | 'left' | 'right' | 'back';

export interface WardrobeSpec {
  coatColor: string;
  shirtColor: string;
  trouserColor: string;
  accentColor: string;
  skinTone: string;
  hairColor: string;
  coatStyle: 'trench' | 'blazer' | 'overcoat' | 'jacket' | 'cardigan';
  costumeLabel: string;
  hasProp?: 'briefcase' | 'folder' | 'umbrella' | 'lantern' | 'none';
}

export interface StoryboardActorPlacement {
  instanceId: string;
  characterId: string;
  name: string;
  roleLabel: string;
  xPercent: number; // 8..92 horizontal stage position
  distanceM: number; // 1.2..18 meters from camera (drives perspective scale & optical DoF blur)
  pose: ActorPose;
  facing: ActorFacing;
  heightScale: number; // 0.85..1.15
  wardrobe: WardrobeSpec;
}

export interface Previz3dState {
  focalLengthMm: number;
  lighting: 'rain_noir' | 'golden_hour' | 'tungsten_basement' | 'daylight_studio';
  camPreset: 'wide_master' | 'ots_right' | 'low_hero' | 'top_blocking';
  camPos?: number[];
  targetPos?: number[];
}

export interface StoryboardShot {
  shotId: string;
  ownerId: string;
  projectId: string;
  sceneId: string;
  sceneNumber: string;
  shotNumber: string;
  orderIndex: number;
  title: string;
  setId: string;
  lightingMood: string;
  shotSize: ShotSize;
  cameraAngle: CameraAngle;
  cameraMovement: string;
  cameraBodyId: string;
  lensBrandId: string;
  focalLengthMm: number;
  tStop: number;
  focusDistanceM: number;
  aspectRatio: AspectRatioPreset;
  durationSec: number;
  actors: StoryboardActorPlacement[];
  actionNotes: string;
  dialogue: string;
  directorNotes?: string;
  previz3dState?: Previz3dState;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// =========================================================================
// Clacket V2 Entities (Multi-Project, Breakdown, DOOD, Continuity, Dailies)
// =========================================================================

export type ProductionType =
  | 'feature'
  | 'series'
  | 'commercial'
  | 'documentary'
  | 'short_film'
  | 'music_video'
  | 'animation'
  | 'telefilm'
  | 'web_show'
  | 'corporate'
  | 'educational'
  | 'stage_event';
export type ProjectLifecycleStatus = 'pre_production' | 'shooting' | 'post_production' | 'wrapped';

export interface ClacketProject {
  projectId: string;
  ownerId: string;
  title: string;
  productionType: ProductionType;
  status: ProjectLifecycleStatus;
  directorName: string;
  startDateIso: string;
  summary: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const PRODUCTION_TYPE_LABELS: Record<ProductionType, string> = {
  feature: 'فیلم سینمایی بلند',
  series: 'سریال نمایش خانگی',
  short_film: 'فیلم کوتاه',
  telefilm: 'تله‌فیلم',
  documentary: 'مستند بلند',
  animation: 'انیمیشن و پویانمایی',
  commercial: 'تیزر تبلیغاتی',
  music_video: 'موزیک ویدیو',
  web_show: 'برنامه و تاک‌شو اینترنتی',
  corporate: 'فیلم سازمانی و صنعتی',
  educational: 'محتوای آموزشی ویدیویی',
  stage_event: 'تئاتر و رویداد زنده',
};

export type BreakdownCategory =
  | 'cast'
  | 'extras'
  | 'props'
  | 'wardrobe'
  | 'makeup'
  | 'vehicles'
  | 'vfx'
  | 'stunts'
  | 'location';

export interface BreakdownElement {
  id: string;
  category: BreakdownCategory;
  name: string;
  quantity: number;
  department: DepartmentId;
  notes?: string;
}

export interface ScriptBreakdown {
  breakdownId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  sceneId: string;
  sceneNumber: string;
  sceneTitle: string;
  scriptText: string;
  elements: BreakdownElement[];
  linedCoverage?: LinedCoverageLine[];
  version: string;
  updatedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const BREAKDOWN_CATEGORY_META: Record<
  BreakdownCategory,
  { label: string; department: DepartmentId; badgeClass: string; dotColor: string }
> = {
  cast: {
    label: 'بازیگر اصلی (Cast)',
    department: 'management',
    badgeClass: 'bg-red-500/12 border-red-500/35 text-red-600 dark:text-red-300',
    dotColor: '#EF4444',
  },
  extras: {
    label: 'هنرور (Extras)',
    department: 'production',
    badgeClass: 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-300',
    dotColor: '#10B981',
  },
  props: {
    label: 'آکسسوار (Props)',
    department: 'art_support',
    badgeClass: 'bg-purple-500/12 border-purple-500/35 text-purple-600 dark:text-purple-300',
    dotColor: '#A855F7',
  },
  wardrobe: {
    label: 'لباس (Wardrobe)',
    department: 'art_support',
    badgeClass: 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300',
    dotColor: '#F59E0B',
  },
  makeup: {
    label: 'گریم و مو (Makeup)',
    department: 'art_support',
    badgeClass: 'bg-pink-500/12 border-pink-500/35 text-pink-600 dark:text-pink-300',
    dotColor: '#EC4899',
  },
  vehicles: {
    label: 'خودرو و نقلیه (Vehicles)',
    department: 'production',
    badgeClass: 'bg-sky-500/12 border-sky-500/35 text-sky-600 dark:text-sky-300',
    dotColor: '#0EA5E9',
  },
  vfx: {
    label: 'جلوه‌های ویژه (VFX)',
    department: 'editing',
    badgeClass: 'bg-cyan-500/12 border-cyan-500/35 text-cyan-600 dark:text-cyan-300',
    dotColor: '#06B6D4',
  },
  stunts: {
    label: 'بدلکاری و ایمنی (Stunts)',
    department: 'production',
    badgeClass: 'bg-orange-500/12 border-orange-500/35 text-orange-600 dark:text-orange-300',
    dotColor: '#F97316',
  },
  location: {
    label: 'لوکیشن و صحنه (Location)',
    department: 'production',
    badgeClass: 'bg-indigo-500/12 border-indigo-500/35 text-indigo-600 dark:text-indigo-300',
    dotColor: '#6366F1',
  },
};

export type DoodCode = '' | 'S' | 'W' | 'H' | 'D' | 'P' | 'F' | 'SW' | 'WF' | 'SWF';

export interface DoodCell {
  shootDay: number;
  dateIso: string;
  code: DoodCode;
  sceneNumbers: string[];
}

export interface DoodRow {
  elementName: string;
  category: BreakdownCategory;
  cells: DoodCell[];
  workDays: number;
  holdDays: number;
  dropPickups: number;
  totalSpanDays: number;
  estimatedHoldCostToman: number;
}

export interface DoodSummary {
  shootDays: { shootDay: number; dateIso: string; sceneCount: number }[];
  rows: DoodRow[];
  totalWorkUnits: number;
  totalHoldDays: number;
  totalHoldCostToman: number;
}

export type TakeStatus = 'good' | 'ng' | 'false_start' | 'hold';

export interface ContinuityTake {
  takeId: string;
  ownerId: string;
  projectId: string;
  shootDay: number;
  sceneId: string;
  sceneNumber: string;
  shotNumber: string;
  takeNumber: number;
  isCircleTake: boolean;
  cameraRoll: string;
  soundRoll: string;
  lensSpec: string;
  durationSec: number;
  eyeline: string;
  continuityNotes: string;
  status: TakeStatus;
  loggedByName: string;
  syncedToDpr: boolean;
  referencePhotoUrl?: string;
  referencePhotoLocalId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DailiesReviewStatus = 'pending_review' | 'revision' | 'approved';

export interface DailiesStroke {
  id: string;
  color: string;
  tool: 'pen' | 'arrow' | 'box';
  points: Array<{ x: number; y: number }>;
}

export interface DailiesComment {
  id: string;
  timecode: string;
  timecodeSec: number;
  authorName: string;
  authorRole: RoleLevel;
  body: string;
  resolved: boolean;
  linkedTaskId?: string;
  annotationStrokes?: DailiesStroke[];
  createdAtIso: string;
}

export interface DailiesReview {
  reviewId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  title: string;
  sceneNumber: string;
  version: string;
  durationSec: number;
  fps?: 24 | 25 | 30;
  videoUrl?: string;
  localVideoId?: string;
  status: DailiesReviewStatus;
  circleTakeRef?: string;
  thumbnailSetId: string;
  uploaderName: string;
  comments: DailiesComment[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// =========================================================================
// Clacket V3 Entities (Locations, Equipment, Timecards, Purchase Orders)
// =========================================================================

export const SCRIPT_REVISION_META: Record<
  ScriptRevisionColor,
  { label: string; dotHex: string; chipClass: string }
> = {
  white: {
    label: 'نسخه سفید (اصلی)',
    dotHex: '#E5E7EB',
    chipClass: 'text-ink border-line-strong bg-surface-inset',
  },
  blue: {
    label: 'بازنویسی آبی (Rev 1)',
    dotHex: '#3B82F6',
    chipClass: 'text-sky-600 dark:text-sky-300 border-sky-500/35 bg-sky-500/10',
  },
  pink: {
    label: 'بازنویسی صورتی (Rev 2)',
    dotHex: '#EC4899',
    chipClass: 'text-pink-600 dark:text-pink-300 border-pink-500/35 bg-pink-500/10',
  },
  yellow: {
    label: 'بازنویسی زرد (Rev 3)',
    dotHex: '#EAB308',
    chipClass: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/10',
  },
  green: {
    label: 'بازنویسی سبز (Rev 4)',
    dotHex: '#10B981',
    chipClass: 'text-emerald-600 dark:text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
  },
  goldenrod: {
    label: 'بازنویسی طلایی (Rev 5)',
    dotHex: '#D97706',
    chipClass: 'text-orange-600 dark:text-orange-300 border-orange-500/35 bg-orange-500/10',
  },
};

export type LocationPermitStatus = 'approved' | 'pending' | 'expired';

export interface ProductionLocation {
  locationId: string;
  ownerId: string;
  projectId: string;
  name: string;
  address: string;
  mapUrl?: string;
  permitStatus: LocationPermitStatus;
  dailyFeeToman: number;
  powerSpecs: string;
  parkingNotes: string;
  soundNotes: string;
  contactName: string;
  contactPhone?: string;
  photoUrl?: string;
  localPhotoId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type EquipmentCategory = 'camera' | 'lens' | 'lighting' | 'grip' | 'sound' | 'power';
export type EquipmentStatus = 'reserved' | 'checked_out' | 'returned' | 'damaged';

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  camera: 'بدنه دوربین و مانیتور',
  lens: 'لنز و فیلتر',
  lighting: 'نورپردازی',
  grip: 'حرکتی و گریپ',
  sound: 'صدابرداری',
  power: 'برق و ژنراتور',
};

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  reserved: 'رزرو شده',
  checked_out: 'تحویل روی صحنه',
  returned: 'عودت داده شده',
  damaged: 'نیازمند تعمیر',
};

export interface EquipmentItem {
  equipmentId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  name: string;
  category: EquipmentCategory;
  vendorName: string;
  serialNumber: string;
  quantity: number;
  dailyRateToman: number;
  status: EquipmentStatus;
  assignedShootDays: number[];
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TimecardStatus = 'draft' | 'submitted' | 'approved';

export interface CrewTimecard {
  timecardId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  memberId: string;
  crewName: string;
  department: DepartmentId;
  shootDay: number;
  dateIso: string;
  callIn: string;
  mealOut: string;
  mealIn: string;
  wrapOut: string;
  regularHours: number;
  overtimeHours: number;
  mealPenaltyCount: number;
  status: TimecardStatus;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PurchaseOrderStatus = 'pending' | 'approved' | 'paid';

export interface PurchaseOrder {
  poId: string;
  ownerId: string;
  projectId: string;
  budgetItemId: string;
  accountCode: string;
  vendorName: string;
  description: string;
  amountToman: number;
  dateIso: string;
  status: PurchaseOrderStatus;
  receiptUrl?: string;
  receiptLocalMediaId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiScriptImportScene {
  sceneNumber: string;
  title: string;
  intExt: 'INT' | 'EXT' | 'INT_EXT';
  dayNight: 'DAY' | 'NIGHT' | 'DAWN' | 'DUSK';
  eighths: number;
  location: string;
  episodeNumber?: string;
  synopsis: string;
  scriptExcerpt: string;
  elements: Array<{
    name: string;
    category: BreakdownCategory;
    quantity: number;
    notes?: string;
  }>;
}

// =========================================================================
// Clacket V4 Merged Entities (Extras, Lookbook, Packages, Availability,
// Voice Waste Tasks, Post Pipeline, Festivals, Lined Script, Actor Beats, DIT Bridge)
// =========================================================================

export interface LinedCoverageLine {
  lineId: string;
  shotNumber: string;
  shotSize: ShotSize;
  startLine: number;
  endLine: number;
  style: 'straight' | 'squiggle';
  colorHex: string;
  note?: string;
}

export type ExtraStatus = 'waiting' | 'makeup' | 'wardrobe' | 'on_set' | 'settled';

export const EXTRA_STATUS_LABELS: Record<ExtraStatus, { label: string; colorClass: string }> = {
  waiting: { label: 'انتظار پذیرش', colorClass: 'text-ink-secondary border-line-strong bg-surface-inset' },
  makeup: { label: 'در گریم', colorClass: 'text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10' },
  wardrobe: { label: 'در اتاق لباس', colorClass: 'text-pink-600 dark:text-pink-300 border-pink-500/40 bg-pink-500/10' },
  on_set: { label: 'مستقر در صحنه', colorClass: 'text-emerald-600 dark:text-emerald-300 border-emerald-500/40 bg-emerald-500/10' },
  settled: { label: 'تسویه و خروج', colorClass: 'text-sky-600 dark:text-sky-300 border-sky-500/40 bg-sky-500/10' },
};

export interface ExtraPerson {
  extraId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  fullName: string;
  nationalIdMasked: string;
  phone: string;
  gender: 'male' | 'female';
  ageGroup: 'child' | 'young' | 'adult' | 'senior';
  clothingSize: string;
  shoeSize: string;
  assignedScenes: string[];
  shootDay: number;
  callTime: string;
  status: ExtraStatus;
  voucherSigned: boolean;
  dailyFeeToman: number;
  wardrobeNote: string;
  makeupNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LookbookAssetKind = 'color_palette' | 'wardrobe_lock' | 'set_material' | 'makeup_test';

export interface LookbookAsset {
  assetId: string;
  ownerId: string;
  projectId: string;
  kind: LookbookAssetKind;
  title: string;
  sceneNumbers: string[];
  characterName?: string;
  swatches: string[];
  materialFinish: string;
  lightingTempK: number;
  revisionColor: ScriptRevisionColor;
  locked: boolean;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PackageBillingUnit = 'daily' | 'weekly' | 'flat';
export type PackageStatus = 'quoted' | 'reserved' | 'confirmed' | 'on_set' | 'returned';

export interface DepartmentPackage {
  packageId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  department: DepartmentId;
  title: string;
  vendorName: string;
  itemsSummary: string;
  billingUnit: PackageBillingUnit;
  unitCostToman: number;
  quantityDays: number;
  status: PackageStatus;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AvailabilityKind = 'blackout' | 'permit_pending' | 'permit_approved' | 'hold';

export interface AvailabilityBlock {
  blockId: string;
  ownerId: string;
  projectId: string;
  entityType: 'cast' | 'location' | 'equipment';
  entityName: string;
  startDateIso: string;
  endDateIso: string;
  shootDaysAffected: number[];
  kind: AvailabilityKind;
  permitRef?: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type VoiceWasteUrgency = 'immediate' | 'today' | 'next_day';
export type VoiceWasteStage = 'raw' | 'suggested' | 'approved' | 'assigned';
export type VoiceWasteLegacyStatus = 'open' | 'in_progress' | 'resolved' | 'done';
export type VoiceWasteStatus = VoiceWasteStage | VoiceWasteLegacyStatus;

export interface VoiceWasteTask {
  wasteId: string;
  ownerId: string;
  projectId: string;
  title: string;
  department: DepartmentId;
  sceneNumber: string;
  urgency: VoiceWasteUrgency;
  source: 'voice' | 'text' | 'quick_text';
  transcript: string;
  status: VoiceWasteStatus;
  assigneeName?: string;
  approvedByName?: string;
  linkedTaskId?: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PostStageTrack = 'linear' | 'parallel_color' | 'parallel_sound';
export type PostStageStatus = 'pending' | 'in_progress' | 'review' | 'approved';

export interface PostStage {
  stageId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  orderIndex: number;
  title: string;
  track: PostStageTrack;
  status: PostStageStatus;
  progressPercent: number;
  ownerName: string;
  dueDateIso: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FestivalTier = 'A-List' | 'Regional' | 'National';
export type FestivalStatus = 'research' | 'epk_prep' | 'submitted' | 'selected';

export interface FestivalTarget {
  targetId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  name: string;
  country: string;
  tier: FestivalTier;
  deadlineIso: string;
  status: FestivalStatus;
  feeToman: number;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActorEmotionalBeat {
  sceneId: string;
  sceneNumber: string;
  characterId: string;
  characterName: string;
  actorName: string;
  shootDay: number;
  location: string;
  beforeEmotion: string;
  peakBeat: string;
  afterEmotion: string;
  continuityProp: string;
  wardrobeNote: string;
  keyLine: string;
}

export interface BridgeJobManifest {
  jobId: string;
  projectTitle: string;
  shootDay: number;
  sceneNumber: string;
  cardLabel: string;
  drivePrimary: string;
  driveBackup: string;
  driveOffsite: string;
  checksumAlgorithm: 'SHA-256' | 'xxHash64';
  proxyFormat: 'ProRes422Proxy_1080p' | 'H264_1080p';
  createXmlTimeline: boolean;
  createdAtIso: string;
}

// =========================================================================
// Clacket V5 Hardening Entities (Audit Logs, Actor Script Notes, DIT Backups)
// =========================================================================

export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLogEntry {
  logId: string;
  ownerId: string;
  projectId: string;
  actorUid: string;
  actorName: string;
  actorRole: RoleLevel;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  severity: AuditSeverity;
  createdAt?: Timestamp;
}

export interface ActorScriptNote {
  noteId: string;
  ownerId: string;
  projectId: string;
  sceneId: string;
  sceneNumber: string;
  characterName: string;
  actorName: string;
  shootDay: number;
  location: string;
  beforeEmotion: string;
  peakBeat: string;
  afterEmotion: string;
  continuityProp: string;
  wardrobeNote: string;
  keyLine: string;
  personalNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DitBackupLog {
  backupId: string;
  ownerId: string;
  projectId: string;
  visibility: 'l1_l3';
  shootDay: number;
  sceneNumber: string;
  cardLabel: string;
  drivePrimary: string;
  driveBackup: string;
  driveOffsite: string;
  checksumAlgorithm: 'SHA-256' | 'xxHash64';
  checksumHash: string;
  proxyFormat: 'ProRes422Proxy_1080p' | 'H264_1080p';
  verified321: boolean;
  notes: string;
  loggedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}





