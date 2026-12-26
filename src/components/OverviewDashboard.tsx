import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Columns2,
  Eye,
  EyeOff,
  Film,
  Hash,
  LayoutGrid,
  MessageSquare,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  BudgetItem,
  CallSheet,
  CallSheetRsvp,
  ChannelMessage,
  CrewMember,
  DailyReport,
  DEPARTMENT_LABELS,
  DepartmentId,
  DepartmentPackage,
  ExtraPerson,
  ProductionTask,
  ROLE_LABELS,
  RoleLevel,
  ScheduleScene,
  VoiceWasteTask,
} from '../types/clacket';
import { ROLE_OVERVIEW_META } from '../config/navigationCatalog';
import {
  formatJalaliDate,
  formatJalaliTime,
  formatScriptEighths,
  formatToman,
  toPersianDigits,
} from '../utils/jalali';
import {
  BentoSpan,
  BentoWidgetId,
  ROLE_WORKSPACE_PRESETS,
  useWorkspace,
} from '../context/WorkspaceContext';
import { LiveProductionBentoWidget } from './LiveProductionBentoWidget';
import { SceneStatusPieChart } from './SceneStatusPieChart';
import { SceneStatusKey } from '../domain/productionEngines';
import {
  bentoHoverMotion,
  cardTapMotion,
  dashboardCardVariants,
  dashboardMastheadVariants,
  dashboardStaggerContainer,
  kpiHoverMotion,
  STUDIO_SPRING_CARD,
  STUDIO_SPRING_HOVER,
  STUDIO_SPRING_PROGRESS,
} from '../utils/motionPresets';

interface OverviewProps {
  effectiveRole: RoleLevel;
  effectiveDept?: DepartmentId;
  effectiveJobTitle?: string;
  roleSourceLabel?: string;
  projectTitle?: string;
  accessibleModuleCount?: number;
  totalModuleCount?: number;
  currentMemberId?: string;
  scenes: ScheduleScene[];
  callSheet: CallSheet | null;
  rsvps: CallSheetRsvp[];
  dailyReports: DailyReport[];
  tasks: ProductionTask[];
  budgetItems: BudgetItem[];
  crew: CrewMember[];
  messages: ChannelMessage[];
  voiceWasteTasks?: VoiceWasteTask[];
  extras?: ExtraPerson[];
  deptPackages?: DepartmentPackage[];
  onNavigate: (tab: string) => void;
  onOpenCustomizer: () => void;
  onOpenRoleMatrix?: () => void;
  onToggleRsvp?: (memberId: string, nextConfirmed: boolean) => Promise<void>;
  onToggleStage?: (task: ProductionTask, stageId: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const WIDGET_LABELS: Record<BentoWidgetId, string> = {
  live_pulse: 'نبض زنده روز فیلم‌برداری',
  scenes: 'پیشرفت سکانس‌ها و تداخل‌ها',
  tasks: 'وظایف اولویت‌دار دپارتمان‌ها',
  comms: 'گفت‌وگوی زنده دپارتمان‌ها',
  callsheet: 'آفیش روزانه و وضعیت حضور',
  dpr: 'گزارش پایان روز (DPR)',
  budget: 'بودجه و هزینه‌های روز (L1)',
};

const SPAN_CLASS_MAP: Record<BentoSpan, string> = {
  full: 'lg:col-span-12',
  wide: 'lg:col-span-7',
  half: 'lg:col-span-5',
};

const SPAN_LABEL_MAP: Record<BentoSpan, string> = {
  full: 'تمام‌عرض',
  wide: 'عریض',
  half: 'متعادل',
};

export const OverviewDashboard: React.FC<OverviewProps> = ({
  effectiveRole,
  effectiveDept,
  effectiveJobTitle,
  roleSourceLabel,
  projectTitle = 'کلاکت',
  accessibleModuleCount,
  totalModuleCount,
  currentMemberId,
  scenes,
  callSheet,
  rsvps,
  dailyReports,
  tasks,
  budgetItems,
  crew,
  messages,
  voiceWasteTasks = [],
  extras = [],
  deptPackages = [],
  onNavigate,
  onOpenCustomizer,
  onOpenRoleMatrix,
  onToggleRsvp,
  onToggleStage,
  onNotify,
}) => {
  const {
    prefs,
    applyRolePreset,
    toggleWidgetVisible,
    toggleWidgetSpan,
    moveWidget,
    resetBento,
  } = useWorkspace();

  const [editBento, setEditBento] = useState(false);
  const [selectedSceneStatus, setSelectedSceneStatus] = useState<SceneStatusKey | 'all'>('all');

  const isL1 = effectiveRole === 'L1';
  const isL4 = effectiveRole === 'L4';

  const confirmedCount = rsvps.filter((r) => r.confirmed).length;
  const totalRsvp = rsvps.length || crew.length || 50;
  const rsvpPercent = Math.round((confirmedCount / Math.max(1, totalRsvp)) * 100);

  const wrappedScenes = scenes.filter((s) => s.status === 'wrapped').length;
  const conflictScenes = scenes.filter((s) => Boolean(s.conflictNote && s.conflictNote.trim()));

  const activeTasks = tasks.filter((t) => t.status !== 'approved');
  const criticalTasks = activeTasks.filter((t) => t.priority === 'critical' || t.status === 'revision');

  const latestReport = dailyReports[0] ?? null;
  const dprDelta = latestReport ? latestReport.shotEighths - latestReport.plannedEighths : 0;

  const totalPlanned = budgetItems.reduce((sum, b) => sum + b.plannedToman, 0);
  const totalCommitted = budgetItems.reduce((sum, b) => sum + b.actualToman + b.hotCostToman, 0);
  const totalHotCost = budgetItems.reduce((sum, b) => sum + b.hotCostToman, 0);
  const overrunItems = budgetItems.filter(
    (b) => b.plannedToman > 0 && (b.actualToman + b.hotCostToman) / b.plannedToman > 1.05
  );

  const recentMessages = [...messages].slice(-4).reverse();

  // Filter widgets strictly by role permissions
  const roleAllowedWidgets = prefs.bentoWidgets.filter((w) => {
    if (w.id === 'budget' && !isL1) return false;
    if (w.id === 'tasks' && isL4) return false;
    return true;
  });

  const visibleWidgets = roleAllowedWidgets.filter((w) => w.visible);
  const hiddenWidgets = roleAllowedWidgets.filter((w) => !w.visible);

  const renderWidgetBody = (id: BentoWidgetId) => {
    switch (id) {
      case 'live_pulse':
        return (
          <LiveProductionBentoWidget
            effectiveRole={effectiveRole}
            currentMemberId={currentMemberId}
            callSheet={callSheet}
            rsvps={rsvps}
            budgetItems={budgetItems}
            tasks={tasks}
            scenes={scenes}
            dailyReports={dailyReports}
            crew={crew}
            onNavigate={onNavigate}
            onToggleRsvp={onToggleRsvp}
            onToggleStage={onToggleStage}
          />
        );

      case 'scenes':
        return (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink font-display">پیشرفت سکانس‌ها و تداخل‌های فعال</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  همگام با تخته زمان‌بندی و آفیش روزانه
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                تخته زمان‌بندی
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <SceneStatusPieChart
              scenes={scenes}
              selectedStatus={selectedSceneStatus}
              onSelectStatus={setSelectedSceneStatus}
            />

            <div className="divide-y divide-line">
              {(() => {
                const filteredScenes =
                  selectedSceneStatus === 'all'
                    ? scenes
                    : scenes.filter((s) => s.status === selectedSceneStatus);
                if (filteredScenes.length === 0) {
                  return (
                    <div className="py-5 text-center text-xs text-ink-muted">
                      سکانسی با این وضعیت ثبت نشده است.
                    </div>
                  );
                }
                return filteredScenes.slice(0, 5).map((scene) => (
                <div
                  key={scene.sceneId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span className="tabular-nums-mono text-accent-text font-semibold">
                        سکانس {scene.sceneNumber}
                      </span>
                      <span aria-hidden="true" className="text-ink-muted">·</span>
                      <span className="truncate">{scene.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                      <span>روز {toPersianDigits(scene.shootDay)} ({formatJalaliDate(scene.shootDateIso, 'short')})</span>
                      <span aria-hidden="true">·</span>
                      <span>{scene.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums-mono">{formatScriptEighths(scene.eighths)}</span>
                    </div>
                    {scene.conflictNote && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300 pt-0.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{scene.conflictNote}</span>
                      </div>
                    )}
                  </div>

                  <div className="text-xs font-medium shrink-0">
                    {scene.status === 'wrapped' && (
                      <span className="text-emerald-600 dark:text-emerald-400">فیلم‌برداری شد</span>
                    )}
                    {scene.status === 'in_progress' && (
                      <span className="text-accent-text">در حال اجرا</span>
                    )}
                    {scene.status === 'delayed' && (
                      <span className="text-red-500 dark:text-red-400">دارای تاخیر</span>
                    )}
                    {scene.status === 'scheduled' && (
                      <span className="text-ink-muted">برنامه‌ریزی شده</span>
                    )}
                  </div>
                </div>
                ));
              })()}
            </div>
          </>
        );

      case 'tasks':
        return (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink font-display">وظایف اولویت‌دار و مراحل تکمیل</h2>
                <p className="text-xs text-ink-muted mt-0.5">پیشرفت لحظه‌ای چک‌لیست مراحل دپارتمان‌ها</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                بورد وظایف
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-line">
              {activeTasks.slice(0, 4).map((task) => {
                const doneStages = task.stages.filter((s) => s.done).length;
                return (
                  <div key={task.taskId} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-ink leading-snug">{task.title}</p>
                      <span className="text-xs tabular-nums-mono text-accent-text font-semibold shrink-0">
                        {toPersianDigits(task.progressPercent)}٪
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                      <span>{task.assigneeName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DEPARTMENT_LABELS[task.department]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums-mono">
                        {toPersianDigits(doneStages)} از {toPersianDigits(task.stages.length)} مرحله
                      </span>
                    </div>
                    <div className="h-1.5 bg-surface-inset rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${task.progressPercent}%` }}
                        transition={STUDIO_SPRING_PROGRESS}
                        className={`h-full rounded-full ${
                          task.priority === 'critical' ? 'bg-red-500' : 'bg-accent'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        );

      case 'comms':
        return (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink font-display">گفت‌وگوی زنده دپارتمان‌ها</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  آخرین پیام‌های هماهنگی صحنه، تولید و تدوین
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('messaging')}
                className="text-xs text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                گفت‌وگو و اعلان‌ها
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentMessages.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-muted">
                هنوز پیامی ثبت نشده است.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {recentMessages.map((msg) => (
                  <div key={msg.messageId} className="py-3 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent-border text-accent-text text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {msg.senderName.slice(0, 1)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="font-semibold text-ink truncate">{msg.senderName}</span>
                          <span className="text-ink-muted" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted">
                            <Hash className="w-3 h-3" />
                            {msg.channel}
                          </span>
                        </div>
                        <span className="text-[11px] text-ink-muted tabular-nums-mono shrink-0">
                          {msg.createdAt ? formatJalaliTime(msg.createdAt.toDate()) : 'اکنون'}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed line-clamp-2">
                        {msg.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        );

      case 'callsheet':
        return (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink font-display">
                  آفیش روز {toPersianDigits(callSheet?.shootDay ?? 12)} و آمادگی تیم
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {callSheet?.location ?? 'عمارت نوفل‌لوشاتو'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('callsheet')}
                className="text-xs text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                آفیش روزانه
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="studio-inset rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-ink-muted block">ساعت آفیش عمومی</span>
                <span className="text-lg font-bold text-ink tabular-nums-mono">
                  {callSheet?.generalCallTime ?? '۱۴:۳۰'}
                </span>
              </div>
              <div className="studio-inset rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-ink-muted block">تاییدیه ۵۰ عامل</span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums-mono">
                  {toPersianDigits(confirmedCount)}/{toPersianDigits(totalRsvp)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>آب‌وهوا: {callSheet?.weatherSummary ?? 'نیمه‌ابری خنک'}</span>
                <span className="tabular-nums-mono font-medium text-accent-text">
                  {toPersianDigits(rsvpPercent)}٪ آماده
                </span>
              </div>
              <div className="h-2 bg-surface-inset rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${rsvpPercent}%` }}
                  transition={STUDIO_SPRING_PROGRESS}
                  className="h-full bg-accent rounded-full"
                />
              </div>
            </div>
          </>
        );

      case 'dpr':
        return (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink font-display">آخرین گزارش‌های روزانه صحنه (DPR)</h2>
                <p className="text-xs text-ink-muted mt-0.5">عملکرد فیلم‌برداری و یادداشت‌های پایان روز</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('dpr')}
                className="text-xs text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                مشاهده همه
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-line">
              {dailyReports.slice(0, 3).map((rep) => {
                const diff = rep.shotEighths - rep.plannedEighths;
                return (
                  <div key={rep.reportId} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between text-sm font-medium text-ink">
                      <span>گزارش روز {toPersianDigits(rep.shootDay)} ({formatJalaliDate(rep.dateIso, 'short')})</span>
                      <span
                        className={`text-xs tabular-nums-mono font-semibold ${
                          diff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
                        }`}
                      >
                        {diff >= 0 ? '+' : ''}
                        {formatScriptEighths(diff)}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed line-clamp-2">
                      {rep.sceneNotes}
                    </p>
                    <div className="text-[11px] text-ink-muted">
                      ثبت‌کننده: {rep.authorName} · پایان کار: {rep.wrapTime}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        );

      case 'budget':
        return (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink font-display">پایش بودجه کل و هزینه داغ (ویژه L1)</h2>
                <p className="text-xs text-ink-muted mt-0.5">جمع هزینه‌های واقعی و تعهدات روز صحنه به تومان</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="text-xs text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                جزئیات بودجه
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="studio-inset rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-ink-muted block">بودجه مصوب</span>
                <span className="text-base font-bold text-ink tabular-nums-mono">
                  {formatToman(totalPlanned, true)}
                </span>
              </div>
              <div className="studio-inset rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-ink-muted block">هزینه داغ روزانه (Hot Cost)</span>
                <span className="text-base font-bold text-accent-text tabular-nums-mono">
                  {formatToman(totalHotCost, true)}
                </span>
              </div>
              <div className="studio-inset rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-ink-muted block">ردیف‌های بالای آستانه +۵٪</span>
                <span
                  className={`text-base font-bold tabular-nums-mono ${
                    overrunItems.length > 0 ? 'text-red-500 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {toPersianDigits(overrunItems.length)} ردیف
                </span>
              </div>
            </div>
          </>
        );
    }
  };

  return (
    <div className="studio-stack">
      {/* Contextual Studio Masthead */}
      <motion.div
        variants={dashboardMastheadVariants}
        initial="hidden"
        animate="show"
        className="studio-surface rounded-2xl studio-card-pad flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <span className="text-accent-text font-semibold tabular-nums-mono">
              {effectiveRole} · {effectiveJobTitle ?? ROLE_LABELS[effectiveRole].title}
            </span>
            {effectiveDept && (
              <>
                <span aria-hidden="true" className="text-ink-muted">·</span>
                <span>{DEPARTMENT_LABELS[effectiveDept]}</span>
              </>
            )}
            <span aria-hidden="true" className="text-ink-muted">·</span>
            <span>پروژه «{projectTitle}»</span>
            <span aria-hidden="true" className="text-ink-muted">·</span>
            <span>{formatJalaliDate(new Date(), 'long')}</span>
          </div>
          <h1 className="text-2xl lg:text-[26px] font-bold text-ink font-display [text-wrap:balance]">
            {ROLE_OVERVIEW_META[effectiveRole].headline}
          </h1>
          <p className="text-sm text-ink-secondary max-w-2xl leading-relaxed">
            {ROLE_OVERVIEW_META[effectiveRole].summary}
          </p>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-xs text-ink-muted">
            {roleSourceLabel && (
              <>
                <span>{roleSourceLabel}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {accessibleModuleCount !== undefined && totalModuleCount !== undefined && (
              <>
                <span className="tabular-nums-mono text-ink-secondary">
                  {toPersianDigits(accessibleModuleCount)} از {toPersianDigits(totalModuleCount)} بخش در دسترس
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {onOpenRoleMatrix && (
              <button
                type="button"
                onClick={onOpenRoleMatrix}
                className="text-accent-text hover:underline cursor-pointer"
              >
                مقایسه دسترسی سطوح در این پروژه
              </button>
            )}
          </div>
          {(voiceWasteTasks.length > 0 || (!isL4 && (extras.length > 0 || deptPackages.length > 0))) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] tabular-nums-mono text-ink-secondary">
              {voiceWasteTasks.length > 0 && (
                <span className="rounded-lg border border-line bg-surface-inset px-2.5 py-1">
                  دیتای پرت باز:{' '}
                  <strong className="text-amber-400">
                    {toPersianDigits(
                      voiceWasteTasks.filter(
                        (v) => v.status === 'raw' || v.status === 'suggested' || v.status === 'open'
                      ).length
                    )}
                  </strong>
                </span>
              )}
              {!isL4 && extras.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('extras')}
                  className="rounded-lg border border-line bg-surface-inset hover:border-accent-border px-2.5 py-1 cursor-pointer transition-colors"
                >
                  هنروران امروز: <strong className="text-ink">{toPersianDigits(extras.length)} نفر</strong>
                </button>
              )}
              {!isL4 && deptPackages.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('locations')}
                  className="rounded-lg border border-line bg-surface-inset hover:border-accent-border px-2.5 py-1 cursor-pointer transition-colors"
                >
                  پکیج‌های دپارتمان: <strong className="text-ink">{toPersianDigits(deptPackages.length)}</strong>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1.5, scale: 1.015, transition: STUDIO_SPRING_HOVER }}
            whileTap={cardTapMotion}
            onClick={() => onNavigate('callsheet')}
            className="px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer shadow-sm"
          >
            {ROLE_OVERVIEW_META[effectiveRole].primaryCta}
          </motion.button>

          {!isL4 && (
            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.015, transition: STUDIO_SPRING_HOVER }}
              whileTap={cardTapMotion}
              onClick={() => onNavigate('ai')}
              className="px-4 py-2.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-ink font-medium text-xs sm:text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-accent-text" />
              تحلیل هوشمند گلوگاه‌ها
            </motion.button>
          )}

          <motion.button
            type="button"
            whileHover={{ y: -1.5, scale: 1.015, transition: STUDIO_SPRING_HOVER }}
            whileTap={cardTapMotion}
            onClick={() => setEditBento((v) => !v)}
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              editBento
                ? 'bg-accent-soft border-accent-border text-accent-text font-semibold'
                : 'bg-surface-inset border-line text-ink-secondary hover:text-ink hover:border-line-strong'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{editBento ? 'پایان ویرایش Bento' : 'چیدمان Bento'}</span>
          </motion.button>
        </div>
      </motion.div>

      {/* Bento Customization & Role Presets Bar (Appears smoothly in Edit Mode) */}
      <AnimatePresence>
        {editBento && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="studio-surface rounded-2xl p-4 border-accent-border space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-ink">پیش‌تنظیم نقش‌ها:</span>
                {ROLE_WORKSPACE_PRESETS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => {
                      applyRolePreset(pr.id);
                      onNotify?.(`پیش‌تنظیم «${pr.title}» روی فضای کار اعمال شد.`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap ${
                      prefs.activePreset === pr.id
                        ? 'bg-accent text-accent-ink font-semibold'
                        : 'bg-surface-inset border border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {pr.title}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCustomizer}
                  className="px-3 py-1.5 rounded-lg bg-surface-inset border border-line text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-accent-text" />
                  تنظیم تم و رنگ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetBento();
                    onNotify?.('چیدمان ویجت‌های داشبورد بازنشانی شد.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-surface-inset border border-line text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  بازنشانی
                </button>
              </div>
            </div>

            {hiddenWidgets.length > 0 && (
              <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2 text-xs">
                <span className="text-ink-muted">ویجت‌های مخفی‌شده (کلیک برای بازگردانی):</span>
                {hiddenWidgets.map((hw) => (
                  <button
                    key={hw.id}
                    type="button"
                    onClick={() => toggleWidgetVisible(hw.id)}
                    className="px-2.5 py-1 rounded-lg bg-surface-inset border border-line hover:border-accent-border text-ink inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-accent-text" />
                    {WIDGET_LABELS[hw.id]}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Primary KPI Strip (Staggered Spring Entrance + Tactile Hover Lift) */}
      <motion.div
        variants={dashboardStaggerContainer}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <motion.button
          type="button"
          variants={dashboardCardVariants}
          whileHover={kpiHoverMotion}
          whileTap={cardTapMotion}
          onClick={() => onNavigate('callsheet')}
          className="text-right studio-surface hover:border-accent-border hover:shadow-md rounded-2xl studio-card-pad transition-[border-color,box-shadow] cursor-pointer space-y-3 will-change-transform"
        >
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>آمادگی آفیش روز {toPersianDigits(callSheet?.shootDay ?? 12)}</span>
            <ClipboardCheck className="w-4 h-4 text-accent-text" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-ink tabular-nums-mono">
              {toPersianDigits(confirmedCount)}/{toPersianDigits(totalRsvp)}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 tabular-nums-mono font-medium">
              ({toPersianDigits(rsvpPercent)}٪ تایید)
            </span>
          </div>
          <div className="h-1.5 w-full bg-surface-inset rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${rsvpPercent}%` }}
              transition={STUDIO_SPRING_PROGRESS}
              className="h-full bg-accent rounded-full"
            />
          </div>
        </motion.button>

        <motion.button
          type="button"
          variants={dashboardCardVariants}
          whileHover={kpiHoverMotion}
          whileTap={cardTapMotion}
          onClick={() => onNavigate('schedule')}
          className="text-right studio-surface hover:border-accent-border hover:shadow-md rounded-2xl studio-card-pad transition-[border-color,box-shadow] cursor-pointer space-y-3 will-change-transform"
        >
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span>تایملاین و سکانس‌ها</span>
            <Film className="w-4 h-4 text-ink-secondary" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-ink tabular-nums-mono">
              {toPersianDigits(wrappedScenes)}/{toPersianDigits(scenes.length)}
            </span>
            <span className="text-xs text-ink-muted">سکانس پایان‌یافته</span>
          </div>
          <div className="text-xs text-accent-text font-medium">
            {toPersianDigits(conflictScenes.length)} هشدار تداخل زمان‌بندی
          </div>
        </motion.button>

        {!isL4 ? (
          <motion.button
            type="button"
            variants={dashboardCardVariants}
            whileHover={kpiHoverMotion}
            whileTap={cardTapMotion}
            onClick={() => onNavigate('tasks')}
            className="text-right studio-surface hover:border-accent-border hover:shadow-md rounded-2xl studio-card-pad transition-[border-color,box-shadow] cursor-pointer space-y-3 will-change-transform"
          >
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span>وظایف فعال دپارتمان‌ها</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink tabular-nums-mono">
                {toPersianDigits(activeTasks.length)}
              </span>
              <span className="text-xs text-ink-muted">تسک در جریان</span>
            </div>
            <div className="text-xs text-red-500 dark:text-red-400 font-medium">
              {toPersianDigits(criticalTasks.length)} مورد بحرانی یا نیازمند اصلاح
            </div>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            variants={dashboardCardVariants}
            whileHover={kpiHoverMotion}
            whileTap={cardTapMotion}
            onClick={() => onNavigate('dpr')}
            className="text-right studio-surface hover:border-accent-border hover:shadow-md rounded-2xl studio-card-pad transition-[border-color,box-shadow] cursor-pointer space-y-3 will-change-transform"
          >
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span>گزارش روزانه صحنه (DPR)</span>
              <CalendarClock className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink tabular-nums-mono">
                روز {toPersianDigits(latestReport?.shootDay ?? 11)}
              </span>
              <span
                className={`text-xs tabular-nums-mono font-semibold ${
                  dprDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
                }`}
              >
                {dprDelta >= 0 ? '+' : ''}
                {formatScriptEighths(dprDelta)}
              </span>
            </div>
            <div className="text-xs text-ink-muted">
              ساعت Wrap قبلی: {latestReport?.wrapTime ?? '۲۲:۱۵'}
            </div>
          </motion.button>
        )}

        {isL1 ? (
          <motion.button
            type="button"
            variants={dashboardCardVariants}
            whileHover={kpiHoverMotion}
            whileTap={cardTapMotion}
            onClick={() => onNavigate('budget')}
            className="text-right studio-surface hover:border-accent-border hover:shadow-md rounded-2xl studio-card-pad transition-[border-color,box-shadow] cursor-pointer space-y-3 will-change-transform"
          >
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span>بودجه + هزینه داغ (L1)</span>
              <Wallet className="w-4 h-4 text-accent-text" />
            </div>
            <div className="text-xl font-bold text-ink tabular-nums-mono">
              {formatToman(totalCommitted, true)}
            </div>
            <div className="text-xs text-ink-muted flex items-center justify-between gap-2">
              <span>از {formatToman(totalPlanned, true)}</span>
              <span className={overrunItems.length > 0 ? 'text-red-500 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}>
                داغ: {formatToman(totalHotCost, true)}
              </span>
            </div>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            variants={dashboardCardVariants}
            whileHover={kpiHoverMotion}
            whileTap={cardTapMotion}
            onClick={() => onNavigate('messaging')}
            className="text-right studio-surface hover:border-accent-border hover:shadow-md rounded-2xl studio-card-pad transition-[border-color,box-shadow] cursor-pointer space-y-3 will-change-transform"
          >
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span>پیام‌رسان دپارتمان‌ها</span>
              <MessageSquare className="w-4 h-4 text-accent-text" />
            </div>
            <div className="text-2xl font-bold text-ink tabular-nums-mono">
              {toPersianDigits(messages.length)} پیام
            </div>
            <div className="text-xs text-ink-muted truncate">
              {recentMessages[0]?.body ?? 'کانال‌های هماهنگی زنده فعال'}
            </div>
          </motion.button>
        )}
      </motion.div>

      {/* Customizable 12-Column Spring Bento Grid */}
      <motion.div
        variants={dashboardStaggerContainer}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5"
      >
        {visibleWidgets.map((widget, idx) => (
          <motion.section
            key={widget.id}
            layout
            variants={dashboardCardVariants}
            whileHover={editBento ? undefined : bentoHoverMotion}
            transition={STUDIO_SPRING_CARD}
            className={`${
              SPAN_CLASS_MAP[widget.span] ?? 'lg:col-span-5'
            } studio-surface rounded-2xl studio-card-pad space-y-4 transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-lg will-change-transform ${
              editBento ? 'ring-1 ring-accent-border' : ''
            }`}
          >
            {editBento && (
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-line text-[11px]">
                <span className="font-semibold text-accent-text">{WIDGET_LABELS[widget.id]}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidget(widget.id, 'up')}
                    title="انتقال به جلو"
                    className="p-1.5 rounded-lg bg-surface-inset border border-line hover:border-line-strong text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === visibleWidgets.length - 1}
                    onClick={() => moveWidget(widget.id, 'down')}
                    title="انتقال به عقب"
                    className="p-1.5 rounded-lg bg-surface-inset border border-line hover:border-line-strong text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidgetSpan(widget.id)}
                    title="تغییر عرض کارت"
                    className="px-2 py-1 rounded-lg bg-surface-inset border border-line hover:border-line-strong text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>{SPAN_LABEL_MAP[widget.span] ?? 'متعادل'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidgetVisible(widget.id)}
                    title="مخفی‌کردن ویجت"
                    className="p-1.5 rounded-lg bg-surface-inset border border-line hover:border-red-500/40 text-ink-secondary hover:text-red-500 cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {renderWidgetBody(widget.id)}
          </motion.section>
        ))}
      </motion.div>
    </div>
  );
};
