import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  FolderKanban,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  BudgetItem,
  CallSheet,
  ClacketProject,
  CrewMember,
  DEPARTMENT_LABELS,
  DepartmentId,
  PRODUCTION_TYPE_LABELS,
  ProductionLocation,
  ProductionType,
  ProjectLifecycleStatus,
  ROLE_LABELS,
  RoleLevel,
  ScheduleScene,
  UserAccount,
} from '../types/clacket';
import {
  evaluateProjectReadiness,
  getMissingKeyRoles,
  KeyCrewRoleTemplate,
} from '../domain/projectSetup';
import { toPersianDigits } from '../utils/jalali';

type SetupStepId = 'info' | 'crew' | 'basics';

const STATUS_LABELS: Record<ProjectLifecycleStatus, string> = {
  pre_production: 'پیش‌تولید',
  shooting: 'فیلم‌برداری',
  post_production: 'پس‌تولید',
  wrapped: 'پایان‌یافته',
};

interface ProjectAdminSetupViewProps {
  project: ClacketProject;
  isNewProject?: boolean;
  users: UserAccount[];
  crew: CrewMember[];
  scenes: ScheduleScene[];
  locations: ProductionLocation[];
  callSheets: CallSheet[];
  budgetItems: BudgetItem[];
  onUpdateProject: (
    projectId: string,
    patch: Partial<
      Pick<
        ClacketProject,
        'title' | 'productionType' | 'status' | 'directorName' | 'startDateIso' | 'summary'
      >
    >
  ) => Promise<void>;
  onCreateCrewMember: (payload: {
    name: string;
    jobTitle: string;
    roleLevel: RoleLevel;
    department: DepartmentId;
    status: CrewMember['status'];
    email: string;
    phone: string;
    dailyRateToman: number;
  }) => Promise<void>;
  onUpdateCrewMember: (
    memberId: string,
    patch: Partial<
      Pick<CrewMember, 'roleLevel' | 'department' | 'status' | 'jobTitle' | 'assignedUid'>
    >
  ) => Promise<void>;
  onDeleteCrewMember: (memberId: string) => Promise<void>;
  onCreateScene: (payload: {
    sceneNumber: string;
    title: string;
    location: string;
    intExt: ScheduleScene['intExt'];
    dayNight: ScheduleScene['dayNight'];
    shootDay: number;
  }) => Promise<void>;
  onCreateLocation: (payload: {
    name: string;
    address: string;
    contactName: string;
  }) => Promise<void>;
  onEnterWorkspace: () => void;
  onNavigateModule: (tab: string) => void;
  onOpenHub: () => void;
  onNotify: (msg: string) => void;
}

export const ProjectAdminSetupView: React.FC<ProjectAdminSetupViewProps> = ({
  project,
  isNewProject = false,
  users,
  crew,
  scenes,
  locations,
  callSheets,
  budgetItems,
  onUpdateProject,
  onCreateCrewMember,
  onUpdateCrewMember,
  onDeleteCrewMember,
  onCreateScene,
  onCreateLocation,
  onEnterWorkspace,
  onNavigateModule,
  onOpenHub,
  onNotify,
}) => {
  const [step, setStep] = useState<SetupStepId>(isNewProject ? 'crew' : 'info');

  // Step 1 — Project Identity
  const [title, setTitle] = useState(project.title);
  const [productionType, setProductionType] = useState<ProductionType>(project.productionType);
  const [status, setStatus] = useState<ProjectLifecycleStatus>(project.status);
  const [directorName, setDirectorName] = useState(project.directorName);
  const [startDateIso, setStartDateIso] = useState(project.startDateIso);
  const [summary, setSummary] = useState(project.summary);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);

  // Step 2 — Crew Assignment
  const [crewName, setCrewName] = useState('');
  const [crewJobTitle, setCrewJobTitle] = useState('');
  const [crewDept, setCrewDept] = useState<DepartmentId>('production');
  const [crewRole, setCrewRole] = useState<RoleLevel>('L2');
  const [crewEmail, setCrewEmail] = useState('');
  const [crewPhone, setCrewPhone] = useState('');
  const [crewRate, setCrewRate] = useState('');
  const [crewError, setCrewError] = useState<string | null>(null);
  const [addingCrew, setAddingCrew] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  // Step 3 — Quick Basics
  const [sceneNumber, setSceneNumber] = useState('');
  const [sceneTitle, setSceneTitle] = useState('');
  const [sceneLocation, setSceneLocation] = useState('');
  const [sceneIntExt, setSceneIntExt] = useState<ScheduleScene['intExt']>('INT');
  const [sceneDayNight, setSceneDayNight] = useState<ScheduleScene['dayNight']>('DAY');
  const [addingScene, setAddingScene] = useState(false);

  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locContact, setLocContact] = useState('');
  const [addingLoc, setAddingLoc] = useState(false);
  const [basicsError, setBasicsError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(project.title);
    setProductionType(project.productionType);
    setStatus(project.status);
    setDirectorName(project.directorName);
    setStartDateIso(project.startDateIso);
    setSummary(project.summary);
  }, [project]);

  const readiness = useMemo(
    () =>
      evaluateProjectReadiness({
        project,
        crew,
        scenes,
        locations,
        callSheets,
        budgetItems,
      }),
    [project, crew, scenes, locations, callSheets, budgetItems]
  );

  const missingKeyRoles = useMemo(() => getMissingKeyRoles(crew), [crew]);

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDirector = directorName.trim();
    if (!cleanTitle) {
      setInfoError('نام فیلم یا پروژه را وارد کنید.');
      return;
    }
    if (!cleanDirector) {
      setInfoError('نام کارگردان را وارد کنید.');
      return;
    }
    setInfoError(null);
    setSavingInfo(true);
    try {
      await onUpdateProject(project.projectId, {
        title: cleanTitle,
        productionType,
        status,
        directorName: cleanDirector,
        startDateIso: startDateIso.trim() || new Date().toISOString().slice(0, 10),
        summary: summary.trim(),
      });
      onNotify('مشخصات پروژه ذخیره شد.');
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : 'خطا در ذخیره مشخصات پروژه.');
    } finally {
      setSavingInfo(false);
    }
  };

  const applyRoleTemplate = (tpl: KeyCrewRoleTemplate) => {
    setCrewJobTitle(tpl.jobTitle);
    setCrewDept(tpl.department);
    setCrewRole(tpl.roleLevel);
    setCrewError(null);
  };

  const handleAddCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crewName.trim()) {
      setCrewError('نام عضو جدید را وارد کنید.');
      return;
    }
    if (!crewJobTitle.trim()) {
      setCrewError('سمت یا نقش در پروژه را مشخص کنید.');
      return;
    }
    setCrewError(null);
    setAddingCrew(true);
    try {
      const numericRate = Number(crewRate.replace(/[^\d]/g, '')) || 0;
      await onCreateCrewMember({
        name: crewName.trim(),
        jobTitle: crewJobTitle.trim(),
        roleLevel: crewRole,
        department: crewDept,
        status: 'active',
        email: crewEmail.trim(),
        phone: crewPhone.trim(),
        dailyRateToman: numericRate,
      });
      setCrewName('');
      setCrewJobTitle('');
      setCrewEmail('');
      setCrewPhone('');
      setCrewRate('');
      onNotify('عضو جدید با موفقیت به عوامل پروژه اضافه شد.');
    } catch (err) {
      setCrewError(err instanceof Error ? err.message : 'خطا در افزودن عضو.');
    } finally {
      setAddingCrew(false);
    }
  };

  const handleMemberPatch = async (
    memberId: string,
    patch: Partial<Pick<CrewMember, 'roleLevel' | 'department' | 'assignedUid'>>
  ) => {
    setBusyMemberId(memberId);
    try {
      await onUpdateCrewMember(memberId, patch);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleQuickAddScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sceneTitle.trim()) {
      setBasicsError('عنوان سکانس را وارد کنید.');
      return;
    }
    setBasicsError(null);
    setAddingScene(true);
    try {
      await onCreateScene({
        sceneNumber: sceneNumber.trim() || String(scenes.length + 1).padStart(2, '0'),
        title: sceneTitle.trim(),
        location: sceneLocation.trim() || locations[0]?.name || 'لوکیشن اصلی',
        intExt: sceneIntExt,
        dayNight: sceneDayNight,
        shootDay: 1,
      });
      setSceneNumber('');
      setSceneTitle('');
      setSceneLocation('');
      onNotify('سکانس جدید به برنامه پروژه اضافه شد.');
    } catch (err) {
      setBasicsError(err instanceof Error ? err.message : 'خطا در ثبت سکانس.');
    } finally {
      setAddingScene(false);
    }
  };

  const handleQuickAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locName.trim()) {
      setBasicsError('نام لوکیشن را وارد کنید.');
      return;
    }
    setBasicsError(null);
    setAddingLoc(true);
    try {
      await onCreateLocation({
        name: locName.trim(),
        address: locAddress.trim() || 'در حال هماهنگی نشانی دقیق',
        contactName: locContact.trim() || project.directorName,
      });
      setLocName('');
      setLocAddress('');
      setLocContact('');
      onNotify('لوکیشن جدید به پروژه اضافه شد.');
    } catch (err) {
      setBasicsError(err instanceof Error ? err.message : 'خطا در ثبت لوکیشن.');
    } finally {
      setAddingLoc(false);
    }
  };

  const steps: Array<{ id: SetupStepId; index: string; label: string; hint: string }> = [
    { id: 'info', index: '۰۱', label: 'شناسنامه پروژه', hint: 'اطلاعات پایه فیلم' },
    {
      id: 'crew',
      index: '۰۲',
      label: 'عوامل و سطح دسترسی',
      hint: `${toPersianDigits(crew.length)} نفر`,
    },
    {
      id: 'basics',
      index: '۰۳',
      label: 'اطلاعات شروع',
      hint: `${toPersianDigits(readiness.completedCount)}/${toPersianDigits(readiness.totalCount)} تکمیل`,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10" dir="rtl">
      {/* Calm Admin Masthead */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
        <div className="space-y-1.5 min-w-0">
          <div className="text-xs text-ink-muted flex flex-wrap items-center gap-2">
            <span>مدیریت پروژه</span>
            <span aria-hidden="true">·</span>
            <span>{PRODUCTION_TYPE_LABELS[project.productionType]}</span>
            <span aria-hidden="true">·</span>
            <span>کارگردان: {project.directorName}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-ink font-display tracking-tight truncate">
            {isNewProject ? `راه‌اندازی «${project.title}»` : `تنظیمات و عوامل «${project.title}»`}
          </h1>
          <p className="text-sm text-ink-secondary max-w-2xl">
            {isNewProject
              ? 'پروژه با دسترسی ادمین برای شما باز شد. عوامل را مشخص کنید تا هر نفر دقیقاً فضای کاری متناسب با سمت خودش را ببیند.'
              : 'مشخصات پایه، اعضای تیم، سطح دسترسی هر عضو در این پروژه و پیش‌نیازهای شروع را مدیریت کنید.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenHub}
            className="h-10 px-3.5 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>همه پروژه‌ها</span>
          </button>
          <button
            type="button"
            onClick={onEnterWorkspace}
            className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <span>ورود به فضای کاری</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Minimal 3-Step Horizontal Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-surface-inset border border-line">
        {steps.map((item) => {
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`px-4 py-3 rounded-xl text-right transition cursor-pointer flex items-center justify-between gap-2 ${
                active
                  ? 'bg-surface border border-line-strong text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface/60 border border-transparent'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{item.label}</div>
                <div className="text-[11px] text-ink-muted tabular-nums-mono mt-0.5">
                  {item.hint}
                </div>
              </div>
              <span
                className={`text-xs font-mono tabular-nums-mono shrink-0 ${
                  active ? 'text-accent-text font-bold' : 'text-ink-muted'
                }`}
              >
                {item.index}
              </span>
            </button>
          );
        })}
      </div>

      {/* Progress Hairline */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>آمادگی پروژه برای شروع</span>
          <span className="tabular-nums-mono font-medium text-ink">
            {toPersianDigits(readiness.percent)}٪ ({toPersianDigits(readiness.completedCount)} از{' '}
            {toPersianDigits(readiness.totalCount)})
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-surface-inset overflow-hidden">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${readiness.percent}%` }}
          />
        </div>
      </div>

      {/* Active Step Content */}
      <motion.div
        key={step}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* STEP 1: Project Identity */}
        {step === 'info' && (
          <form
            noValidate
            onSubmit={handleSaveInfo}
            className="studio-surface rounded-2xl p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-ink font-display">شناسنامه پروژه</h2>
              <p className="text-xs text-ink-muted">
                اطلاعات اصلی نمایش‌داده‌شده در صفحه پروژه‌ها، آفیش‌ها و گزارش‌ها
              </p>
            </div>

            {infoError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                {infoError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">نام فیلم / پروژه</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl studio-input text-sm"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">کارگردان</span>
                <input
                  type="text"
                  value={directorName}
                  onChange={(e) => setDirectorName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl studio-input text-sm"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">نوع تولید</span>
                <select
                  value={productionType}
                  onChange={(e) => setProductionType(e.target.value as ProductionType)}
                  className="w-full h-11 px-3.5 rounded-xl studio-input text-sm"
                >
                  {(Object.keys(PRODUCTION_TYPE_LABELS) as ProductionType[]).map((key) => (
                    <option key={key} value={key}>
                      {PRODUCTION_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">وضعیت فعلی</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectLifecycleStatus)}
                  className="w-full h-11 px-3.5 rounded-xl studio-input text-sm"
                >
                  {(Object.keys(STATUS_LABELS) as ProjectLifecycleStatus[]).map((key) => (
                    <option key={key} value={key}>
                      {STATUS_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block md:col-span-2">
                <span className="text-xs font-medium text-ink-secondary">تاریخ شروع (میلادی)</span>
                <input
                  type="date"
                  value={startDateIso}
                  onChange={(e) => setStartDateIso(e.target.value)}
                  className="w-full sm:w-64 h-11 px-3.5 rounded-xl studio-input text-sm font-mono"
                />
              </label>

              <label className="space-y-1.5 block md:col-span-2">
                <span className="text-xs font-medium text-ink-secondary">خلاصه کوتاه یا یادداشت تولید</span>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="توضیح مختصر درباره ژانر، تعداد روزهای تخمینی یا اهداف پروژه..."
                  className="w-full px-3.5 py-2.5 rounded-xl studio-input text-sm resize-none"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
              <button
                type="submit"
                disabled={savingInfo}
                className="h-10 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{savingInfo ? 'در حال ذخیره...' : 'ذخیره مشخصات'}</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('crew')}
                className="h-10 px-4 rounded-xl border border-line bg-surface-elevated hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>مرحله بعد: عوامل</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Crew & Project-Level RBAC */}
        {step === 'crew' && (
          <div className="space-y-6">
            {/* Add Crew Panel */}
            <form
              noValidate
              onSubmit={handleAddCrew}
              className="studio-surface rounded-2xl p-6 space-y-5"
            >
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-ink font-display">افزودن عضو جدید به پروژه</h2>
                <p className="text-xs text-ink-muted">
                  سطح دسترسی هر فرد فقط در همین پروژه اعمال می‌شود و تعیین می‌کند چه بخش‌هایی برای او باز شود.
                </p>
              </div>

              {missingKeyRoles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs text-ink-secondary font-medium">
                    سمت‌های پیشنهادی کلیدی (انتخاب سریع):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {missingKeyRoles.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyRoleTemplate(tpl)}
                        title={tpl.accessHint}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition cursor-pointer whitespace-nowrap ${
                          crewJobTitle === tpl.jobTitle
                            ? 'bg-accent text-accent-ink border-accent font-semibold'
                            : 'bg-surface-inset border-line text-ink-secondary hover:text-ink hover:border-line-strong'
                        }`}
                      >
                        {tpl.jobTitle} · {tpl.roleLevel}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {crewError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                  {crewError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">نام و نام خانوادگی</span>
                  <input
                    type="text"
                    value={crewName}
                    onChange={(e) => setCrewName(e.target.value)}
                    placeholder="مثلاً: رضا شریفی"
                    className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">سمت در پروژه</span>
                  <input
                    type="text"
                    value={crewJobTitle}
                    onChange={(e) => setCrewJobTitle(e.target.value)}
                    placeholder="مثلاً: مدیر فیلم‌برداری"
                    className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">دپارتمان</span>
                  <select
                    value={crewDept}
                    onChange={(e) => setCrewDept(e.target.value as DepartmentId)}
                    className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                  >
                    {(Object.keys(DEPARTMENT_LABELS) as DepartmentId[]).map((dept) => (
                      <option key={dept} value={dept}>
                        {DEPARTMENT_LABELS[dept]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">سطح دسترسی در پروژه</span>
                  <select
                    value={crewRole}
                    onChange={(e) => setCrewRole(e.target.value as RoleLevel)}
                    className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                  >
                    <option value="L1">L1 · مدیریت کل و ادمین</option>
                    <option value="L2">L2 · مدیر دپارتمان</option>
                    <option value="L3">L3 · دستیار و گروه هنری</option>
                    <option value="L4">L4 · عوامل صحنه</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">ایمیل (اختیاری)</span>
                  <input
                    type="email"
                    value={crewEmail}
                    onChange={(e) => setCrewEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full h-9 px-3 rounded-lg studio-input text-xs font-mono"
                    dir="ltr"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">شماره تماس (اختیاری)</span>
                  <input
                    type="tel"
                    value={crewPhone}
                    onChange={(e) => setCrewPhone(e.target.value)}
                    placeholder="0912..."
                    className="w-full h-9 px-3 rounded-lg studio-input text-xs font-mono"
                    dir="ltr"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] text-ink-muted">دستمزد روزانه · تومان (اختیاری)</span>
                  <input
                    type="text"
                    value={crewRate}
                    onChange={(e) => setCrewRate(e.target.value)}
                    placeholder="مثلاً: 5000000"
                    className="w-full h-9 px-3 rounded-lg studio-input text-xs font-mono tabular-nums-mono"
                    dir="ltr"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={addingCrew}
                  className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{addingCrew ? 'در حال ثبت...' : 'افزودن به پروژه'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStep('basics')}
                  className="h-10 px-4 rounded-xl border border-line bg-surface-elevated hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>مرحله بعد: اطلاعات شروع</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            {/* Clean Hairline Crew Roster Table */}
            <div className="studio-surface rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-ink font-display">
                  عوامل ثبت‌شده ({toPersianDigits(crew.length)})
                </h3>
                <span className="text-xs text-ink-muted">
                  تغییر سطح دسترسی بلافاصله برای همان فرد در این پروژه اعمال می‌شود
                </span>
              </div>

              {crew.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  هنوز عضوی در این پروژه ثبت نشده است. از فرم بالا اولین عضو را اضافه کنید.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface-inset text-ink-muted text-right">
                        <th className="py-2.5 px-4 font-medium">نام و سمت</th>
                        <th className="py-2.5 px-3 font-medium">دپارتمان</th>
                        <th className="py-2.5 px-3 font-medium">سطح دسترسی</th>
                        <th className="py-2.5 px-3 font-medium">حساب متصل</th>
                        <th className="py-2.5 px-4 font-medium text-left">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {crew.map((member) => {
                        const isBusy = busyMemberId === member.memberId;
                        return (
                          <tr
                            key={member.memberId}
                            className="hover:bg-surface-hover/50 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-ink">{member.name}</div>
                              <div className="text-[11px] text-ink-muted mt-0.5">
                                {member.jobTitle}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                disabled={isBusy}
                                value={member.department}
                                onChange={(e) =>
                                  void handleMemberPatch(member.memberId, {
                                    department: e.target.value as DepartmentId,
                                  })
                                }
                                aria-label={`دپارتمان ${member.name}`}
                                className="h-8 px-2 rounded-lg studio-input text-xs"
                              >
                                {(Object.keys(DEPARTMENT_LABELS) as DepartmentId[]).map((dept) => (
                                  <option key={dept} value={dept}>
                                    {DEPARTMENT_LABELS[dept]}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                disabled={isBusy}
                                value={member.roleLevel}
                                onChange={(e) =>
                                  void handleMemberPatch(member.memberId, {
                                    roleLevel: e.target.value as RoleLevel,
                                  })
                                }
                                aria-label={`سطح دسترسی ${member.name}`}
                                className="h-8 px-2 rounded-lg studio-input text-xs font-medium"
                              >
                                {(['L1', 'L2', 'L3', 'L4'] as RoleLevel[]).map((lvl) => (
                                  <option key={lvl} value={lvl}>
                                    {lvl} · {ROLE_LABELS[lvl].title}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                disabled={isBusy}
                                value={member.assignedUid || ''}
                                onChange={(e) =>
                                  void handleMemberPatch(member.memberId, {
                                    assignedUid: e.target.value,
                                  })
                                }
                                aria-label={`اتصال حساب ${member.name}`}
                                className="h-8 px-2 rounded-lg studio-input text-xs max-w-[180px]"
                              >
                                <option value="">بدون حساب متصل</option>
                                {users.map((u) => (
                                  <option key={u.uid} value={u.uid}>
                                    {u.displayName}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-left">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void onDeleteCrewMember(member.memberId)}
                                aria-label={`حذف ${member.name}`}
                                className="h-8 w-8 rounded-lg hover:bg-red-500/10 text-ink-muted hover:text-red-500 inline-flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: Essential Starters & Launch */}
        {step === 'basics' && (
          <div className="space-y-6">
            {basicsError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                {basicsError}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Quick Add First Scene */}
              <form
                noValidate
                onSubmit={handleQuickAddScene}
                className="studio-surface rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-ink font-display">افزودن سریع سکانس</h2>
                  <span className="text-xs text-ink-muted tabular-nums-mono">
                    {toPersianDigits(scenes.length)} سکانس ثبت شده
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={sceneNumber}
                    onChange={(e) => setSceneNumber(e.target.value)}
                    placeholder="شماره (01)"
                    className="h-10 px-3 rounded-xl studio-input text-xs font-mono"
                  />
                  <select
                    value={sceneIntExt}
                    onChange={(e) => setSceneIntExt(e.target.value as ScheduleScene['intExt'])}
                    className="h-10 px-2.5 rounded-xl studio-input text-xs"
                  >
                    <option value="INT">داخلی</option>
                    <option value="EXT">خارجی</option>
                    <option value="INT_EXT">داخلی/خارجی</option>
                  </select>
                  <select
                    value={sceneDayNight}
                    onChange={(e) => setSceneDayNight(e.target.value as ScheduleScene['dayNight'])}
                    className="h-10 px-2.5 rounded-xl studio-input text-xs"
                  >
                    <option value="DAY">روز</option>
                    <option value="NIGHT">شب</option>
                    <option value="DAWN">سحر</option>
                    <option value="DUSK">غروب</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={sceneTitle}
                  onChange={(e) => setSceneTitle(e.target.value)}
                  placeholder="عنوان سکانس (مثلاً: گفت‌وگوی آشپزخانه)"
                  className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                />
                <input
                  type="text"
                  value={sceneLocation}
                  onChange={(e) => setSceneLocation(e.target.value)}
                  placeholder="نام لوکیشن (اختیاری)"
                  className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                />
                <button
                  type="submit"
                  disabled={addingScene}
                  className="h-9 px-4 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5 text-accent-text" />
                  <span>{addingScene ? 'در حال ثبت...' : 'افزودن سکانس'}</span>
                </button>
              </form>

              {/* Quick Add First Location */}
              <form
                noValidate
                onSubmit={handleQuickAddLocation}
                className="studio-surface rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-ink font-display">ثبت سریع لوکیشن</h2>
                  <span className="text-xs text-ink-muted tabular-nums-mono">
                    {toPersianDigits(locations.length)} لوکیشن ثبت شده
                  </span>
                </div>
                <input
                  type="text"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  placeholder="نام لوکیشن (مثلاً: خانه قدیمی خیابان نوفل)"
                  className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                />
                <input
                  type="text"
                  value={locAddress}
                  onChange={(e) => setLocAddress(e.target.value)}
                  placeholder="نشانی دقیق یا محدوده"
                  className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                />
                <input
                  type="text"
                  value={locContact}
                  onChange={(e) => setLocContact(e.target.value)}
                  placeholder="نام هماهنگ‌کننده لوکیشن"
                  className="w-full h-10 px-3 rounded-xl studio-input text-xs"
                />
                <button
                  type="submit"
                  disabled={addingLoc}
                  className="h-9 px-4 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <MapPin className="w-3.5 h-3.5 text-accent-text" />
                  <span>{addingLoc ? 'در حال ثبت...' : 'افزودن لوکیشن'}</span>
                </button>
              </form>
            </div>

            {/* Readiness Checklist */}
            <div className="studio-surface rounded-2xl divide-y divide-line overflow-hidden">
              {readiness.items.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        item.done ? 'text-emerald-500' : 'text-ink-muted'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-ink">{item.label}</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">{item.detail}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.id === 'info') setStep('info');
                      else if (item.id === 'crew') setStep('crew');
                      else if (item.id === 'scene') onNavigateModule('schedule');
                      else if (item.id === 'location') onNavigateModule('locations');
                      else if (item.id === 'callsheet') onNavigateModule('callsheet');
                      else if (item.id === 'budget') onNavigateModule('budget');
                    }}
                    className="text-xs font-medium text-accent-text hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {item.done ? 'بازبینی' : 'تکمیل'}
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="h-11 px-6 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <span>پایان راه‌اندازی و ورود به فضای کاری</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
