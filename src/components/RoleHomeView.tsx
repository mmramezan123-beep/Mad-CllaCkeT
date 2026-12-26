import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  MessageSquare,
  Mic,
  Settings,
  Sun,
  Sunrise,
  Sunset,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BudgetItem,
  CallSheet,
  CallSheetRsvp,
  ChannelMessage,
  ClacketProject,
  CrewMember,
  DailyReport,
  DEPARTMENT_LABELS,
  DepartmentId,
  PRODUCTION_TYPE_LABELS,
  ProductionLocation,
  ProductionTask,
  RoleLevel,
  ScheduleScene,
  VoiceWasteTask,
} from '../types/clacket';
import { evaluateProjectReadiness, getRoleHomeProfile } from '../domain/projectSetup';
import { isVoiceWasteUnhandled } from '../domain/voiceWastePipeline';
import { SceneStatusKey } from '../domain/productionEngines';
import { SceneStatusPieChart } from './SceneStatusPieChart';
import { formatJalaliDate, formatToman, toPersianDigits } from '../utils/jalali';

interface RoleHomeViewProps {
  project: ClacketProject | null;
  effectiveRole: RoleLevel;
  effectiveDept: DepartmentId;
  effectiveJobTitle: string;
  currentMemberId?: string;
  scenes: ScheduleScene[];
  locations: ProductionLocation[];
  callSheet: CallSheet | null;
  callSheets: CallSheet[];
  rsvps: CallSheetRsvp[];
  dailyReports: DailyReport[];
  tasks: ProductionTask[];
  budgetItems: BudgetItem[];
  crew: CrewMember[];
  messages: ChannelMessage[];
  voiceWasteTasks: VoiceWasteTask[];
  onNavigate: (tab: string) => void;
  onOpenProjectSetup: () => void;
  onOpenVoiceWaste: () => void;
  onToggleRsvp?: (memberId: string, nextConfirmed: boolean) => Promise<void>;
  onToggleStage?: (task: ProductionTask, stageId: string) => Promise<void>;
}

const SCENE_STATUS_TEXT: Record<SceneStatusKey, string> = {
  scheduled: 'برنامه‌ریزی‌شده',
  in_progress: 'در حال ضبط',
  wrapped: 'تمام‌شده',
  delayed: 'دارای تأخیر',
};

const DAY_NIGHT_TEXT: Record<ScheduleScene['dayNight'], string> = {
  DAY: 'روز',
  NIGHT: 'شب',
  DAWN: 'سحر',
  DUSK: 'غروب',
};

export const RoleHomeView: React.FC<RoleHomeViewProps> = ({
  project,
  effectiveRole,
  effectiveDept,
  effectiveJobTitle,
  currentMemberId,
  scenes,
  locations,
  callSheet,
  callSheets,
  rsvps,
  tasks,
  budgetItems,
  crew,
  messages,
  voiceWasteTasks,
  onNavigate,
  onOpenProjectSetup,
  onOpenVoiceWaste,
  onToggleRsvp,
  onToggleStage,
}) => {
  const [selectedSceneStatus, setSelectedSceneStatus] = useState<SceneStatusKey | 'all'>('all');
  const [togglingRsvp, setTogglingRsvp] = useState(false);

  const profile = useMemo(
    () => getRoleHomeProfile(effectiveRole, effectiveDept, effectiveJobTitle),
    [effectiveRole, effectiveDept, effectiveJobTitle]
  );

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

  const wrappedCount = scenes.filter((s) => s.status === 'wrapped').length;
  const scenePct = scenes.length > 0 ? Math.round((wrappedCount / scenes.length) * 100) : 0;
  const confirmedRsvps = rsvps.filter((r) => r.confirmed).length;
  const totalCrewForRsvp = rsvps.length || crew.length;
  const myRsvp = useMemo(
    () => (currentMemberId ? rsvps.find((r) => r.memberId === currentMemberId) ?? null : null),
    [rsvps, currentMemberId]
  );

  const unhandledWaste = useMemo(
    () => voiceWasteTasks.filter((w) => isVoiceWasteUnhandled(w.status)),
    [voiceWasteTasks]
  );
  const deptWaste = useMemo(
    () => unhandledWaste.filter((w) => w.department === effectiveDept),
    [unhandledWaste, effectiveDept]
  );

  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== 'approved'), [tasks]);
  const deptTasks = useMemo(
    () => activeTasks.filter((t) => t.department === effectiveDept),
    [activeTasks, effectiveDept]
  );
  const criticalOrRevisionTasks = useMemo(
    () => activeTasks.filter((t) => t.priority === 'critical' || t.status === 'revision'),
    [activeTasks]
  );

  const totalPlannedBudget = budgetItems.reduce((sum, b) => sum + b.plannedToman, 0);
  const totalCommittedBudget = budgetItems.reduce(
    (sum, b) => sum + b.actualToman + b.hotCostToman,
    0
  );
  const budgetPct =
    totalPlannedBudget > 0 ? Math.round((totalCommittedBudget / totalPlannedBudget) * 100) : 0;
  const overrunCount = budgetItems.filter(
    (b) => b.plannedToman > 0 && (b.actualToman + b.hotCostToman) / b.plannedToman > 1.05
  ).length;

  const filteredScenes = useMemo(
    () =>
      selectedSceneStatus === 'all'
        ? scenes
        : scenes.filter((s) => s.status === selectedSceneStatus),
    [scenes, selectedSceneStatus]
  );

  const handleRsvpClick = async () => {
    if (!onToggleRsvp || !currentMemberId) return;
    setTogglingRsvp(true);
    try {
      await onToggleRsvp(currentMemberId, !myRsvp?.confirmed);
    } finally {
      setTogglingRsvp(false);
    }
  };

  // =========================================================================
  // L4 — Calm One-Screen Personal Set Card (zero admin/budget/analytics noise)
  // =========================================================================
  if (effectiveRole === 'L4') {
    const myCallTime =
      callSheet?.deptCallTimes?.[effectiveDept] ?? callSheet?.generalCallTime ?? '—';
    const publicTasks = activeTasks.filter((t) => t.visibility === 'all_crew').slice(0, 5);
    const recentMsgs = [...messages].slice(-4).reverse();

    return (
      <div className="max-w-3xl mx-auto space-y-6 pb-8" dir="rtl">
        <div className="space-y-1">
          <div className="text-xs text-ink-muted">
            {project?.title ?? 'کلاکت'} · {formatJalaliDate(new Date(), 'long')}
          </div>
          <h1 className="text-2xl font-bold text-ink font-display">{profile.heading}</h1>
          <p className="text-sm text-ink-secondary">{profile.subtitle}</p>
        </div>

        {/* Single Dominant Call Sheet Focal Card */}
        <div className="studio-surface rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-ink-muted">
                {callSheet ? `آفیش روز ${toPersianDigits(callSheet.shootDay)}` : 'آفیش فعال'}
              </div>
              <div className="text-4xl font-bold text-ink font-display tabular-nums-mono">
                {callSheet ? toPersianDigits(myCallTime) : 'در انتظار انتشار'}
              </div>
              <div className="text-xs text-ink-secondary">
                {callSheet?.location || 'لوکیشن هنوز ثبت نشده است'}
              </div>
            </div>

            {callSheet && onToggleRsvp && currentMemberId && (
              <button
                type="button"
                disabled={togglingRsvp}
                onClick={() => void handleRsvpClick()}
                className={`h-11 px-5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                  myRsvp?.confirmed
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-accent hover:bg-accent-hover text-accent-ink'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{myRsvp?.confirmed ? 'حضور تأیید شده' : 'تأیید حضور من'}</span>
              </button>
            )}
          </div>

          {callSheet && (
            <div className="pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-ink-secondary">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <span className="truncate">{callSheet.locationAddress || callSheet.location}</span>
              </div>
              <div className="flex items-center gap-2 tabular-nums-mono">
                <Sunrise className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <span>طلوع {toPersianDigits(callSheet.sunrise)}</span>
                <span aria-hidden="true">·</span>
                <Sunset className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <span>غروب {toPersianDigits(callSheet.sunset)}</span>
              </div>
              <div className="flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <span className="truncate">{callSheet.weatherSummary}</span>
              </div>
            </div>
          )}

          {callSheet?.safetyNotes && (
            <div className="pt-3 border-t border-line text-xs text-ink-secondary leading-relaxed">
              نکته ایمنی: {callSheet.safetyNotes}
            </div>
          )}
        </div>

        {/* Clean Public Tasks */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">کارهای امروز صحنه</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs text-accent-text hover:underline cursor-pointer"
            >
              همه وظایف
            </button>
          </div>
          <div className="studio-surface rounded-2xl divide-y divide-line overflow-hidden">
            {publicTasks.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-muted">
                فعلاً کار عمومی بازی ثبت نشده است.
              </div>
            ) : (
              publicTasks.map((task) => (
                <div key={task.taskId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">{task.title}</div>
                    <div className="text-[11px] text-ink-muted mt-0.5">
                      {DEPARTMENT_LABELS[task.department]}
                      {task.sceneNumber ? ` · سکانس ${toPersianDigits(task.sceneNumber)}` : ''}
                    </div>
                  </div>
                  <span className="text-[11px] text-ink-muted tabular-nums-mono shrink-0">
                    {toPersianDigits(task.progressPercent)}٪
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Quiet Messages */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">آخرین پیام‌های تیم</h2>
            <button
              type="button"
              onClick={() => onNavigate('messaging')}
              className="text-xs text-accent-text hover:underline cursor-pointer"
            >
              باز کردن گفت‌وگو
            </button>
          </div>
          <div className="studio-surface rounded-2xl divide-y divide-line overflow-hidden">
            {recentMsgs.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-muted">پیامی ثبت نشده است.</div>
            ) : (
              recentMsgs.map((msg) => (
                <div key={msg.messageId} className="px-5 py-3 space-y-0.5">
                  <div className="text-[11px] text-ink-muted">{msg.senderName}</div>
                  <div className="text-xs text-ink leading-relaxed">{msg.body}</div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Minimal 4-Link Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {[
            { label: 'آفیش روزانه', tab: 'callsheet', icon: ClipboardCheck },
            { label: 'زمان‌بندی', tab: 'schedule', icon: CalendarRange },
            { label: 'لوکیشن‌ها', tab: 'locations', icon: MapPin },
            { label: 'گفت‌وگو', tab: 'messaging', icon: MessageSquare },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="h-11 px-3 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-accent-text shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // L3 — Floor & Craft Workspace (Call-time + Interactive Checklist + Scenes)
  // =========================================================================
  if (effectiveRole === 'L3') {
    const focusTasks = (deptTasks.length > 0 ? deptTasks : activeTasks).slice(0, 6);
    const myCallTime =
      callSheet?.deptCallTimes?.[effectiveDept] ?? callSheet?.generalCallTime ?? '—';

    return (
      <div className="space-y-6 pb-8" dir="rtl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
          <div className="space-y-1">
            <div className="text-xs text-ink-muted">
              {project?.title ?? 'کلاکت'} · {profile.roleLabel} · {DEPARTMENT_LABELS[effectiveDept]}
            </div>
            <h1 className="text-2xl font-bold text-ink font-display">{profile.heading}</h1>
            <p className="text-sm text-ink-secondary">{profile.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {callSheet && onToggleRsvp && currentMemberId && (
              <button
                type="button"
                disabled={togglingRsvp}
                onClick={() => void handleRsvpClick()}
                className={`h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  myRsvp?.confirmed
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-accent text-accent-ink hover:bg-accent-hover'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{myRsvp?.confirmed ? 'حضور تأیید شد' : 'تأیید حضور من'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenVoiceWaste}
              className="h-10 px-3.5 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-accent-text" />
              <span>ثبت دیتای پرت</span>
            </button>
          </div>
        </div>

        {/* Clean Single-Row Call Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-line studio-surface rounded-2xl overflow-hidden">
          <div className="p-4 space-y-1">
            <div className="text-[11px] text-ink-muted">ساعت حضور بخش</div>
            <div className="text-lg font-bold text-ink tabular-nums-mono">
              {callSheet ? toPersianDigits(myCallTime) : '—'}
            </div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-[11px] text-ink-muted">لوکیشن امروز</div>
            <div className="text-sm font-semibold text-ink truncate">
              {callSheet?.location || 'ثبت‌نشده'}
            </div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-[11px] text-ink-muted">سکانس‌های باقی‌مانده</div>
            <div className="text-lg font-bold text-ink tabular-nums-mono">
              {toPersianDigits(Math.max(0, scenes.length - wrappedCount))}
            </div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-[11px] text-ink-muted">وظایف باز</div>
            <div className="text-lg font-bold text-ink tabular-nums-mono">
              {toPersianDigits(focusTasks.length)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Task Checklist */}
          <section className="lg:col-span-7 studio-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h2 className="text-base font-bold text-ink font-display">چک‌لیست اجرای امروز</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs text-accent-text hover:underline cursor-pointer"
              >
                تابلوی وظایف
              </button>
            </div>
            <div className="divide-y divide-line">
              {focusTasks.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  وظیفه فعالی برای پیگیری وجود ندارد.
                </div>
              ) : (
                focusTasks.map((task) => {
                  const firstOpenStage = task.stages.find((st) => !st.done);
                  return (
                    <div key={task.taskId} className="px-5 py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-ink">{task.title}</div>
                          <div className="text-[11px] text-ink-muted mt-0.5">
                            {DEPARTMENT_LABELS[task.department]}
                            {task.sceneNumber ? ` · سکانس ${toPersianDigits(task.sceneNumber)}` : ''}
                            {' · '}
                            {toPersianDigits(task.progressPercent)}٪
                          </div>
                        </div>
                        {firstOpenStage && onToggleStage && (
                          <button
                            type="button"
                            onClick={() => void onToggleStage(task, firstOpenStage.id)}
                            className="h-7 px-2.5 rounded-lg border border-line bg-surface-inset hover:border-accent-border text-[11px] text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer shrink-0"
                          >
                            تیک: {firstOpenStage.title}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Upcoming Scenes & Craft Tools */}
          <section className="lg:col-span-5 studio-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h2 className="text-base font-bold text-ink font-display">سکانس‌های پیش‌رو</h2>
              <button
                type="button"
                onClick={() => onNavigate('breakdown')}
                className="text-xs text-accent-text hover:underline cursor-pointer"
              >
                تفکیک متن
              </button>
            </div>
            <div className="divide-y divide-line">
              {scenes.slice(0, 5).map((sc) => (
                <div key={sc.sceneId} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      سکانس {toPersianDigits(sc.sceneNumber)} · {sc.title}
                    </div>
                    <div className="text-[11px] text-ink-muted truncate mt-0.5">
                      {sc.location} · {DAY_NIGHT_TEXT[sc.dayNight]}
                    </div>
                  </div>
                  <span className="text-[11px] text-ink-secondary shrink-0">
                    {SCENE_STATUS_TEXT[sc.status]}
                  </span>
                </div>
              ))}
              {scenes.length === 0 && (
                <div className="py-10 text-center text-xs text-ink-muted">
                  هنوز سکانسی ثبت نشده است.
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-line bg-surface-inset flex flex-wrap gap-3 text-xs">
              <button type="button" onClick={() => onNavigate('continuity')} className="text-accent-text hover:underline cursor-pointer">
                ثبت برداشت
              </button>
              <button type="button" onClick={() => onNavigate('lookbook')} className="text-accent-text hover:underline cursor-pointer">
                دفترچه بصری
              </button>
              <button type="button" onClick={() => onNavigate('locations')} className="text-accent-text hover:underline cursor-pointer">
                لوکیشن‌ها
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // L2 — Department Lead Desk (NO confidential budget anywhere!)
  // =========================================================================
  if (effectiveRole === 'L2') {
    const leadTasks = (deptTasks.length > 0 ? deptTasks : activeTasks).slice(0, 6);
    const leadWaste = deptWaste.length > 0 ? deptWaste : unhandledWaste;

    return (
      <div className="space-y-6 pb-8" dir="rtl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
          <div className="space-y-1">
            <div className="text-xs text-ink-muted">
              {project?.title ?? 'کلاکت'} · دپارتمان {DEPARTMENT_LABELS[effectiveDept]}
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-ink font-display">{profile.heading}</h1>
            <p className="text-sm text-ink-secondary">{profile.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('callsheet')}
              className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              آفیش امروز
            </button>
            <button
              type="button"
              onClick={onOpenVoiceWaste}
              className="h-10 px-3.5 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-accent-text" />
              <span>دیتای پرت ({toPersianDigits(leadWaste.length)})</span>
            </button>
          </div>
        </div>

        {/* Clean 3-Column Department KPI Strip (Zero Budget Leaks) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-line studio-surface rounded-2xl overflow-hidden">
          <div className="p-5 space-y-1">
            <div className="text-xs text-ink-muted">پیشرفت سکانس‌ها</div>
            <div className="text-2xl font-bold text-ink tabular-nums-mono">
              {toPersianDigits(scenePct)}٪
            </div>
            <div className="text-[11px] text-ink-secondary tabular-nums-mono">
              {toPersianDigits(wrappedCount)} از {toPersianDigits(scenes.length)} سکانس
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-ink-muted">وظایف باز دپارتمان</div>
            <div className="text-2xl font-bold text-ink tabular-nums-mono">
              {toPersianDigits(deptTasks.length)}
            </div>
            <div className="text-[11px] text-ink-secondary tabular-nums-mono">
              مجموع کل باز: {toPersianDigits(activeTasks.length)}
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-ink-muted">تأیید حضور عوامل</div>
            <div className="text-2xl font-bold text-ink tabular-nums-mono">
              {toPersianDigits(confirmedRsvps)} / {toPersianDigits(totalCrewForRsvp)}
            </div>
            <div className="text-[11px] text-ink-secondary">
              {callSheet ? `آفیش روز ${toPersianDigits(callSheet.shootDay)}` : 'آفیش فعال ندارد'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Department Tasks */}
          <section className="lg:col-span-7 studio-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h2 className="text-base font-bold text-ink font-display">
                پیگیری وظایف {DEPARTMENT_LABELS[effectiveDept]}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs text-accent-text hover:underline cursor-pointer"
              >
                همه وظایف
              </button>
            </div>
            <div className="divide-y divide-line">
              {leadTasks.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  همه کارهای دپارتمان انجام شده است.
                </div>
              ) : (
                leadTasks.map((task) => {
                  const firstOpenStage = task.stages.find((st) => !st.done);
                  return (
                    <div key={task.taskId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink truncate">{task.title}</div>
                        <div className="text-[11px] text-ink-muted mt-0.5">
                          مسئول: {task.assigneeName}
                          {task.sceneNumber ? ` · سکانس ${toPersianDigits(task.sceneNumber)}` : ''}
                          {' · '}
                          {toPersianDigits(task.progressPercent)}٪
                        </div>
                      </div>
                      {firstOpenStage && onToggleStage && (
                        <button
                          type="button"
                          onClick={() => void onToggleStage(task, firstOpenStage.id)}
                          className="h-7 px-2.5 rounded-lg border border-line bg-surface-inset hover:border-accent-border text-[11px] text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer shrink-0"
                        >
                          انجام مرحله
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Department Queue & Call Sheet */}
          <div className="lg:col-span-5 space-y-6">
            <section className="studio-surface rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-line flex items-center justify-between">
                <h2 className="text-base font-bold text-ink font-display">دیتای پرت منتظر بررسی</h2>
                <button
                  type="button"
                  onClick={onOpenVoiceWaste}
                  className="text-xs text-accent-text hover:underline cursor-pointer"
                >
                  باز کردن صف
                </button>
              </div>
              <div className="divide-y divide-line">
                {leadWaste.length === 0 ? (
                  <div className="py-7 text-center text-xs text-ink-muted">
                    مورد بررسی‌نشده‌ای باقی نمانده است.
                  </div>
                ) : (
                  leadWaste.slice(0, 4).map((w) => (
                    <div key={w.wasteId} className="px-5 py-3 space-y-0.5">
                      <div className="text-xs font-semibold text-ink truncate">{w.title}</div>
                      <div className="text-[11px] text-ink-muted">
                        {DEPARTMENT_LABELS[w.department]}
                        {w.sceneNumber ? ` · سکانس ${toPersianDigits(w.sceneNumber)}` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="studio-surface rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-ink">هماهنگی سریع دپارتمان</h2>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
                <button type="button" onClick={() => onNavigate('schedule')} className="text-accent-text hover:underline cursor-pointer">
                  تخته زمان‌بندی
                </button>
                <button type="button" onClick={() => onNavigate('equipment')} className="text-accent-text hover:underline cursor-pointer">
                  تجهیزات
                </button>
                <button type="button" onClick={() => onNavigate('dailies')} className="text-accent-text hover:underline cursor-pointer">
                  بازبینی راش
                </button>
                <button type="button" onClick={() => onNavigate('dpr')} className="text-accent-text hover:underline cursor-pointer">
                  گزارش پایان روز
                </button>
                <button type="button" onClick={() => onNavigate('messaging')} className="text-accent-text hover:underline cursor-pointer">
                  پیام‌ها
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // L1 — Executive Project Admin Studio (Calm, Crisp, Full Oversight)
  // =========================================================================
  return (
    <div className="space-y-6 pb-8" dir="rtl">
      {/* Quiet Editorial Masthead */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
        <div className="space-y-1 min-w-0">
          <div className="text-xs text-ink-muted flex flex-wrap items-center gap-2">
            <span>{project ? PRODUCTION_TYPE_LABELS[project.productionType] : 'پروژه'}</span>
            {project?.directorName && (
              <>
                <span aria-hidden="true">·</span>
                <span>کارگردان: {project.directorName}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{formatJalaliDate(new Date(), 'long')}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-ink font-display tracking-tight truncate">
            {project?.title ?? profile.heading}
          </h1>
          <p className="text-sm text-ink-secondary">{profile.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('callsheet')}
            className="h-10 px-3.5 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-accent-text" />
            <span>آفیش امروز</span>
          </button>
          <button
            type="button"
            onClick={onOpenProjectSetup}
            className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>تنظیمات و عوامل</span>
          </button>
        </div>
      </div>

      {/* Subtle Setup Banner only when project setup is still incomplete */}
      {readiness.needsSetupBanner && (
        <div className="px-5 py-3.5 rounded-2xl border border-accent-border bg-accent-soft/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-ink">
              راه‌اندازی پروژه تکمیل نشده است ({toPersianDigits(readiness.completedCount)} از{' '}
              {toPersianDigits(readiness.totalCount)} مرحله)
            </div>
            <div className="text-[11px] text-ink-secondary">
              عوامل کلیدی، اولین سکانس و لوکیشن اصلی را مشخص کنید تا فضای کاری هر نقش دقیق تنظیم شود.
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenProjectSetup}
            className="h-9 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
          >
            <span>تکمیل تنظیمات</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column Single-Level Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-line studio-surface rounded-2xl overflow-hidden">
        <div className="p-5 space-y-1">
          <div className="text-xs text-ink-muted">پیشرفت سکانس‌ها</div>
          <div className="text-2xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(scenePct)}٪
          </div>
          <div className="text-[11px] text-ink-secondary tabular-nums-mono">
            {toPersianDigits(wrappedCount)} از {toPersianDigits(scenes.length)} سکانس
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs text-ink-muted">تأیید حضور عوامل</div>
          <div className="text-2xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(confirmedRsvps)} / {toPersianDigits(totalCrewForRsvp)}
          </div>
          <div className="text-[11px] text-ink-secondary tabular-nums-mono">
            {toPersianDigits(crew.length)} عضو ثبت‌شده
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs text-ink-muted">دیتای پرت منتظر بررسی</div>
          <div className="text-2xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(unhandledWaste.length)}
          </div>
          <button
            type="button"
            onClick={onOpenVoiceWaste}
            className="text-[11px] text-accent-text hover:underline cursor-pointer"
          >
            باز کردن صف بررسی
          </button>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs text-ink-muted">مصرف بودجه</div>
          <div className="text-2xl font-bold text-ink tabular-nums-mono">
            {totalPlannedBudget > 0 ? `${toPersianDigits(budgetPct)}٪` : '—'}
          </div>
          <div className="text-[11px] text-ink-secondary truncate tabular-nums-mono">
            {totalPlannedBudget > 0
              ? `${formatToman(totalCommittedBudget)} از ${formatToman(totalPlannedBudget)}`
              : 'بودجه‌ای ثبت نشده'}
          </div>
        </div>
      </div>

      {/* Balanced 2-Column Executive Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right: Scene Progress Chart & Hairline Scene Rows */}
        <section className="lg:col-span-7 studio-surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink font-display">وضعیت فیلم‌برداری سکانس‌ها</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                برای فیلتر کردن، روی هر بخش نمودار کلیک کنید
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="text-xs text-accent-text hover:underline whitespace-nowrap cursor-pointer"
            >
              تخته زمان‌بندی
            </button>
          </div>

          <SceneStatusPieChart
            scenes={scenes}
            selectedStatus={selectedSceneStatus}
            onSelectStatus={setSelectedSceneStatus}
          />

          <div className="divide-y divide-line">
            {filteredScenes.length === 0 ? (
              <div className="py-6 text-center text-xs text-ink-muted">
                سکانسی با این وضعیت ثبت نشده است.
              </div>
            ) : (
              filteredScenes.slice(0, 4).map((sc) => (
                <div key={sc.sceneId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      سکانس {toPersianDigits(sc.sceneNumber)} · {sc.title}
                    </div>
                    <div className="text-[11px] text-ink-muted truncate mt-0.5">
                      {sc.location} · روز {toPersianDigits(sc.shootDay)}
                    </div>
                  </div>
                  <span className="text-[11px] text-ink-secondary shrink-0">
                    {SCENE_STATUS_TEXT[sc.status]}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Left: Immediate Admin Actions Queue */}
        <section className="lg:col-span-5 studio-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex items-center justify-between">
            <h2 className="text-base font-bold text-ink font-display">نیازمند تصمیم مدیر</h2>
            <span className="text-xs text-ink-muted tabular-nums-mono">
              {toPersianDigits(
                unhandledWaste.length + criticalOrRevisionTasks.length + overrunCount
              )}{' '}
              مورد
            </span>
          </div>

          <div className="divide-y divide-line">
            {overrunCount > 0 && (
              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-red-600 dark:text-red-300">
                    {toPersianDigits(overrunCount)} ردیف بودجه بیش از سقف مجاز
                  </div>
                  <div className="text-[11px] text-ink-muted mt-0.5">نیازمند بازبینی مالی مدیر</div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('budget')}
                  className="text-xs text-accent-text hover:underline shrink-0 cursor-pointer"
                >
                  بررسی
                </button>
              </div>
            )}

            {unhandledWaste.slice(0, 3).map((w) => (
              <div key={w.wasteId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink truncate">{w.title}</div>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    دیتای پرت · {DEPARTMENT_LABELS[w.department]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenVoiceWaste}
                  className="text-xs text-accent-text hover:underline shrink-0 cursor-pointer"
                >
                  بررسی
                </button>
              </div>
            ))}

            {criticalOrRevisionTasks.slice(0, 3).map((t) => (
              <div key={t.taskId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink truncate">{t.title}</div>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    وظیفه فوری · {t.assigneeName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs text-accent-text hover:underline shrink-0 cursor-pointer"
                >
                  پیگیری
                </button>
              </div>
            ))}

            {overrunCount === 0 &&
              unhandledWaste.length === 0 &&
              criticalOrRevisionTasks.length === 0 && (
                <div className="py-10 text-center text-xs text-ink-muted">
                  همه موارد فوری پروژه بررسی و رسیدگی شده‌اند.
                </div>
              )}
          </div>
        </section>
      </div>

      {/* Calm Admin Shortcuts Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          { label: 'مدیریت عوامل و تیم', icon: Users, onClick: onOpenProjectSetup },
          { label: 'بودجه و هزینه‌های روز', icon: Wallet, onClick: () => onNavigate('budget') },
          { label: 'تخته زمان‌بندی', icon: CalendarRange, onClick: () => onNavigate('schedule') },
          { label: 'گفت‌وگو و اعلان‌ها', icon: MessageSquare, onClick: () => onNavigate('messaging') },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="h-11 px-3.5 rounded-xl border border-line bg-surface hover:bg-surface-hover text-xs font-medium text-ink inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Icon className="w-3.5 h-3.5 text-accent-text shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
