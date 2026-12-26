import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CloudSun,
  Columns3,
  Eye,
  EyeOff,
  Flame,
  LayoutGrid,
  ListChecks,
  Lock,
  MapPin,
  RotateCcw,
  Rows3,
  SlidersHorizontal,
  Sunrise,
  Sunset,
  Wallet,
} from 'lucide-react';
import {
  BudgetItem,
  CallSheet,
  CallSheetRsvp,
  CrewMember,
  DailyReport,
  DEPARTMENT_LABELS,
  ProductionTask,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import {
  formatJalaliDate,
  formatScriptEighths,
  formatToman,
  toPersianDigits,
} from '../utils/jalali';
import {
  LivePulseLayoutMode,
  LivePulseModuleId,
  useWorkspace,
} from '../context/WorkspaceContext';
import {
  cardTapMotion,
  STUDIO_SPRING_CARD,
  STUDIO_SPRING_HOVER,
  STUDIO_SPRING_PROGRESS,
  tileHoverMotion,
} from '../utils/motionPresets';

interface LiveProductionBentoWidgetProps {
  effectiveRole: RoleLevel;
  currentMemberId?: string;
  callSheet: CallSheet | null;
  rsvps: CallSheetRsvp[];
  budgetItems: BudgetItem[];
  tasks: ProductionTask[];
  scenes: ScheduleScene[];
  dailyReports: DailyReport[];
  crew: CrewMember[];
  onNavigate: (tab: string) => void;
  onToggleRsvp?: (memberId: string, nextConfirmed: boolean) => Promise<void>;
  onToggleStage?: (task: ProductionTask, stageId: string) => Promise<void>;
}

const MODULE_META: Record<
  LivePulseModuleId,
  { label: string; shortLabel: string; nonL1Label?: string; l4Label?: string }
> = {
  callsheet: {
    label: 'آفیش روزانه و آمادگی تیم',
    shortLabel: 'آفیش روزانه',
  },
  hotcost: {
    label: 'هزینه‌های روز صحنه',
    shortLabel: 'هزینه‌های روز',
    nonL1Label: 'ریتم فیلم‌برداری و صحنه',
  },
  critical_tasks: {
    label: 'کارهای حیاتی دپارتمان‌ها',
    shortLabel: 'کارهای حیاتی',
    l4Label: 'سکانس‌های امروز صحنه',
  },
};

const LAYOUT_MODES: { id: LivePulseLayoutMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'asymmetric', label: 'نامتقارن', icon: LayoutGrid },
  { id: 'balanced', label: 'متوازن', icon: Columns3 },
  { id: 'compact', label: 'فشرده', icon: Rows3 },
];

export const LiveProductionBentoWidget: React.FC<LiveProductionBentoWidgetProps> = ({
  effectiveRole,
  currentMemberId,
  callSheet,
  rsvps,
  budgetItems,
  tasks,
  scenes,
  dailyReports,
  crew,
  onNavigate,
  onToggleRsvp,
  onToggleStage,
}) => {
  const {
    prefs,
    setLivePulseLayout,
    toggleLivePulseModule,
    moveLivePulseModule,
    toggleLivePulseAlertsOnly,
    resetLivePulse,
  } = useWorkspace();

  const [configOpen, setConfigOpen] = useState(false);
  const [busyRsvp, setBusyRsvp] = useState(false);
  const [busyStageKey, setBusyStageKey] = useState<string | null>(null);

  const isL1 = effectiveRole === 'L1';
  const isL4 = effectiveRole === 'L4';
  const { layoutMode, moduleOrder, hiddenModules, alertsOnly } = prefs.livePulseConfig;

  // --- Call Sheet Metrics ---
  const confirmedCount = useMemo(() => rsvps.filter((r) => r.confirmed).length, [rsvps]);
  const totalRsvp = rsvps.length || crew.length || 50;
  const pendingRsvpCount = Math.max(0, totalRsvp - confirmedCount);
  const rsvpPercent = Math.round((confirmedCount / Math.max(1, totalRsvp)) * 100);

  const myRsvp = useMemo(
    () => (currentMemberId ? rsvps.find((r) => r.memberId === currentMemberId) : undefined),
    [rsvps, currentMemberId]
  );

  const deptCallEntries = useMemo(() => {
    if (!callSheet?.deptCallTimes) return [];
    return Object.entries(callSheet.deptCallTimes).slice(0, 4);
  }, [callSheet]);

  // --- Hot Cost Budget Metrics (L1 only) ---
  const totalPlanned = useMemo(
    () => budgetItems.reduce((sum, b) => sum + b.plannedToman, 0),
    [budgetItems]
  );
  const totalActual = useMemo(
    () => budgetItems.reduce((sum, b) => sum + b.actualToman, 0),
    [budgetItems]
  );
  const totalHotCost = useMemo(
    () => budgetItems.reduce((sum, b) => sum + b.hotCostToman, 0),
    [budgetItems]
  );
  const totalCommitted = totalActual + totalHotCost;
  const burnPercent = totalPlanned > 0 ? Math.min(100, Math.round((totalCommitted / totalPlanned) * 100)) : 0;

  const overrunItems = useMemo(
    () =>
      budgetItems.filter(
        (b) => b.plannedToman > 0 && (b.actualToman + b.hotCostToman) / b.plannedToman > 1.05
      ),
    [budgetItems]
  );

  const spotlightBudgetItems = useMemo(() => {
    const base = alertsOnly
      ? budgetItems.filter(
          (b) =>
            b.hotCostToman > 0 &&
            (b.plannedToman > 0 ? (b.actualToman + b.hotCostToman) / b.plannedToman > 1.0 : true)
        )
      : budgetItems;
    return [...base]
      .sort((a, b) => b.hotCostToman - a.hotCostToman)
      .slice(0, layoutMode === 'compact' ? 2 : 3);
  }, [budgetItems, alertsOnly, layoutMode]);

  // --- Non-L1 Operational Velocity (RBAC safe replacement for Hot Cost) ---
  const wrappedScenesCount = useMemo(
    () => scenes.filter((s) => s.status === 'wrapped').length,
    [scenes]
  );
  const conflictScenes = useMemo(
    () => scenes.filter((s) => Boolean(s.conflictNote && s.conflictNote.trim())),
    [scenes]
  );
  const latestReport = dailyReports[0] ?? null;
  const dprDelta = latestReport ? latestReport.shotEighths - latestReport.plannedEighths : 0;

  // --- Critical Tasks Metrics (L1-L3) ---
  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== 'approved'), [tasks]);
  const criticalAndRevisionTasks = useMemo(
    () =>
      activeTasks.filter(
        (t) => t.priority === 'critical' || t.status === 'revision' || t.priority === 'high'
      ),
    [activeTasks]
  );

  const displayedTasks = useMemo(() => {
    const source = alertsOnly
      ? activeTasks.filter((t) => t.priority === 'critical' || t.status === 'revision')
      : criticalAndRevisionTasks.length > 0
      ? criticalAndRevisionTasks
      : activeTasks;

    const priorityRank = { critical: 0, high: 1, medium: 2, low: 3 };
    return [...source]
      .sort((a, b) => {
        const aRev = a.status === 'revision' ? -1 : 0;
        const bRev = b.status === 'revision' ? -1 : 0;
        if (aRev !== bRev) return aRev - bRev;
        return priorityRank[a.priority] - priorityRank[b.priority];
      })
      .slice(0, layoutMode === 'compact' ? 2 : 3);
  }, [activeTasks, criticalAndRevisionTasks, alertsOnly, layoutMode]);

  // --- Today's Scenes (L4 safe replacement for Tasks) ---
  const todayScenes = useMemo(() => {
    if (!callSheet?.sceneIds?.length) return scenes.slice(0, 3);
    const matched = scenes.filter((s) => callSheet.sceneIds.includes(s.sceneId));
    return (matched.length > 0 ? matched : scenes).slice(0, 3);
  }, [callSheet, scenes]);

  const activeModuleOrder = useMemo(
    () => moduleOrder.filter((id) => !hiddenModules.includes(id)),
    [moduleOrder, hiddenModules]
  );

  const handleQuickRsvp = async () => {
    if (!currentMemberId || !onToggleRsvp || busyRsvp) return;
    setBusyRsvp(true);
    try {
      await onToggleRsvp(currentMemberId, !(myRsvp?.confirmed ?? false));
    } finally {
      setBusyRsvp(false);
    }
  };

  const handleQuickStageCheck = async (task: ProductionTask, stageId: string) => {
    if (!onToggleStage || busyStageKey) return;
    const key = `${task.taskId}:${stageId}`;
    setBusyStageKey(key);
    try {
      await onToggleStage(task, stageId);
    } finally {
      setBusyStageKey(null);
    }
  };

  // Asymmetric Bento span computation based on count & index
  const getTileSpanClass = (index: number, count: number): string => {
    if (count === 1) return 'lg:col-span-12';
    if (count === 2) {
      if (layoutMode === 'asymmetric') {
        return index === 0 ? 'lg:col-span-7' : 'lg:col-span-5';
      }
      return 'lg:col-span-6';
    }
    // 3 active tiles
    if (layoutMode === 'balanced') return 'lg:col-span-4';
    if (layoutMode === 'compact') return 'lg:col-span-4';
    // Asymmetric hero Bento: Tile 0 takes 5 cols full height, Tiles 1 & 2 take 7 cols or split 4/3/5
    if (index === 0) return 'lg:col-span-5';
    if (index === 1) return 'lg:col-span-4';
    return 'lg:col-span-3';
  };

  const getModuleTitle = (id: LivePulseModuleId) => {
    if (id === 'hotcost' && !isL1) return MODULE_META.hotcost.nonL1Label ?? MODULE_META.hotcost.shortLabel;
    if (id === 'critical_tasks' && isL4) return MODULE_META.critical_tasks.l4Label ?? MODULE_META.critical_tasks.shortLabel;
    return MODULE_META[id].shortLabel;
  };

  // SVG Ring Progress Geometry
  const ringRadius = 25;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - rsvpPercent / 100);

  const renderCallSheetTile = () => (
    <div className="h-full flex flex-col justify-between gap-4">
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink font-display truncate">
                آفیش امروز · روز {toPersianDigits(callSheet?.shootDay ?? 12)}
              </h3>
              <p className="text-[11px] text-ink-muted flex items-center gap-1 truncate mt-0.5">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{callSheet?.location ?? 'عمارت نوفل‌لوشاتو'}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('callsheet')}
            className="text-[11px] font-medium text-accent-text hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
          >
            کال‌شیت
            <ArrowUpLeft className="w-3 h-3" />
          </button>
        </div>

        {/* Hero Time + Circular RSVP Gauge */}
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="space-y-1">
            <span className="text-[11px] text-ink-muted block">ساعت آفیش عمومی (General Call)</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-[28px] font-bold text-ink tabular-nums-mono tracking-tight">
                {callSheet?.generalCallTime ?? '۱۴:۳۰'}
              </span>
              <span className="text-xs text-ink-secondary">
                {callSheet?.dateIso ? formatJalaliDate(callSheet.dateIso, 'short') : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-ink-secondary pt-0.5">
              <span className="inline-flex items-center gap-1">
                <CloudSun className="w-3.5 h-3.5 text-accent-text" />
                {callSheet?.weatherSummary ?? 'نیمه‌ابری خنک'}
              </span>
              {callSheet?.sunrise && (
                <span className="inline-flex items-center gap-1 tabular-nums-mono text-ink-muted">
                  <Sunrise className="w-3 h-3" />
                  {callSheet.sunrise}
                </span>
              )}
              {callSheet?.sunset && (
                <span className="inline-flex items-center gap-1 tabular-nums-mono text-ink-muted">
                  <Sunset className="w-3 h-3" />
                  {callSheet.sunset}
                </span>
              )}
            </div>
          </div>

          {/* Crisp SVG Ring Gauge */}
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                className="text-line-strong opacity-60"
              />
              <motion.circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="var(--cl-accent)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                initial={{ strokeDashoffset: ringCircumference }}
                animate={{ strokeDashoffset: ringOffset }}
                transition={STUDIO_SPRING_PROGRESS}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-xs font-bold text-ink tabular-nums-mono">
                {toPersianDigits(rsvpPercent)}٪
              </span>
              <span className="text-[9px] text-ink-muted mt-0.5 tabular-nums-mono">
                {toPersianDigits(confirmedCount)}/{toPersianDigits(totalRsvp)}
              </span>
            </div>
          </div>
        </div>

        {/* Department Call Times Mini-Strip (hidden in ultra-compact mode if alertsOnly) */}
        {layoutMode !== 'compact' && deptCallEntries.length > 0 && (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line">
            {deptCallEntries.map(([deptKey, callTime]) => (
              <div
                key={deptKey}
                className="flex items-center justify-between gap-2 text-[11px] py-1 px-2 rounded-lg bg-surface/70 border border-line"
              >
                <span className="text-ink-secondary truncate">
                  {DEPARTMENT_LABELS[deptKey as keyof typeof DEPARTMENT_LABELS] ?? deptKey}
                </span>
                <span className="tabular-nums-mono font-semibold text-ink shrink-0">
                  {callTime}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Status + One-Tap Personal RSVP */}
      <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2">
        <span className="text-[11px] text-ink-secondary">
          {pendingRsvpCount > 0 ? (
            <span className="text-amber-600 dark:text-amber-300 font-medium">
              {toPersianDigits(pendingRsvpCount)} عضو در انتظار تایید حضور
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              تاییدیه کامل ۵۰ عضو ثبت شد
            </span>
          )}
        </span>

        {currentMemberId && onToggleRsvp && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.03, transition: STUDIO_SPRING_HOVER }}
            whileTap={cardTapMotion}
            disabled={busyRsvp}
            onClick={handleQuickRsvp}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              myRsvp?.confirmed
                ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                : 'bg-accent hover:bg-accent-hover text-accent-ink'
            }`}
          >
            <Check className="w-3 h-3" />
            <span>{myRsvp?.confirmed ? 'حضور شما تایید شد' : 'تایید آنی حضور من'}</span>
          </motion.button>
        )}
      </div>
    </div>
  );

  const renderHotCostTile = () => {
    if (!isL1) {
      // Strict RBAC Boundary: Non-L1 sees Live Scene & DPR Velocity instead of confidential budget Toman figures
      const scenePercent =
        scenes.length > 0 ? Math.round((wrappedScenesCount / scenes.length) * 100) : 0;

      return (
        <div className="h-full flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-surface border border-line text-accent-text flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-ink font-display truncate">
                    ریتم صحنه و پیشرفت فیلم‌برداری
                  </h3>
                  <p className="text-[11px] text-ink-muted truncate mt-0.5">
                    جایگزین عملیاتی (بودجه داغ ویژه سطح L1 است)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('dpr')}
                className="text-[11px] font-medium text-accent-text hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
              >
                DPR
                <ArrowUpLeft className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="text-[11px] text-ink-muted block">سکانس‌های پایان‌یافته</span>
                <span className="text-2xl font-bold text-ink tabular-nums-mono">
                  {toPersianDigits(wrappedScenesCount)} / {toPersianDigits(scenes.length)}
                </span>
              </div>
              <div className="text-left">
                <span className="text-[11px] text-ink-muted block">اختلاف DPR اخیر</span>
                <span
                  className={`text-sm font-bold tabular-nums-mono ${
                    dprDelta >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-500 dark:text-red-400'
                  }`}
                >
                  {dprDelta >= 0 ? '+' : ''}
                  {formatScriptEighths(dprDelta)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                <span>تکمیل کل فیلم‌نامه</span>
                <span className="tabular-nums-mono font-semibold text-accent-text">
                  {toPersianDigits(scenePercent)}٪
                </span>
              </div>
              <div className="h-2 bg-surface rounded-full overflow-hidden border border-line">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${scenePercent}%` }}
                  transition={STUDIO_SPRING_PROGRESS}
                  className="h-full bg-accent rounded-full"
                />
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2 text-[11px]">
            <span className="text-ink-muted inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              دسترسی مالی L1 محافظت‌شده
            </span>
            <span
              className={
                conflictScenes.length > 0
                  ? 'text-amber-600 dark:text-amber-300 font-medium'
                  : 'text-emerald-600 dark:text-emerald-400 font-medium'
              }
            >
              {toPersianDigits(conflictScenes.length)} تداخل فعال
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col justify-between gap-4">
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-ink font-display truncate">
                  بودجه داغ (Hot Cost · L1)
                </h3>
                <p className="text-[11px] text-ink-muted truncate mt-0.5">
                  تعهدات امروز + مصرف کل به تومان
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="text-[11px] font-medium text-accent-text hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
            >
              جزئیات مالی
              <ArrowUpLeft className="w-3 h-3" />
            </button>
          </div>

          {/* Primary Hot Cost Number + Committed Burn Meter */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="text-[11px] text-ink-muted block">هزینه داغ امروز</span>
                <span className="text-xl sm:text-2xl font-bold text-accent-text tabular-nums-mono">
                  {formatToman(totalHotCost, true)}
                </span>
              </div>
              <div className="text-left">
                <span className="text-[11px] text-ink-muted block">مصرف از مصوب</span>
                <span className="text-sm font-bold text-ink tabular-nums-mono">
                  {toPersianDigits(burnPercent)}٪
                </span>
              </div>
            </div>

            <div className="h-2 bg-surface rounded-full overflow-hidden border border-line">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${burnPercent}%` }}
                transition={STUDIO_SPRING_PROGRESS}
                className={`h-full rounded-full ${
                  overrunItems.length > 0 ? 'bg-amber-500' : 'bg-accent'
                }`}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums-mono">
              <span>تعهد کل: {formatToman(totalCommitted, true)}</span>
              <span>مصوب: {formatToman(totalPlanned, true)}</span>
            </div>
          </div>

          {/* Top Hot Cost Accounts */}
          {spotlightBudgetItems.length > 0 ? (
            <div className="space-y-2 pt-2 border-t border-line">
              {spotlightBudgetItems.map((item) => {
                const ratio =
                  item.plannedToman > 0
                    ? Math.round(((item.actualToman + item.hotCostToman) / item.plannedToman) * 100)
                    : 0;
                const isOver = ratio > 105;
                return (
                  <div key={item.itemId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-ink font-medium truncate">
                        <span className="tabular-nums-mono text-[10px] text-ink-muted ml-1.5">
                          {item.accountCode}
                        </span>
                        {item.title}
                      </span>
                      <span
                        className={`text-[11px] tabular-nums-mono font-semibold shrink-0 ${
                          isOver ? 'text-red-500 dark:text-red-400' : 'text-accent-text'
                        }`}
                      >
                        +{formatToman(item.hotCostToman, true)}
                      </span>
                    </div>
                    <div className="h-1 bg-surface rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOver ? 'bg-red-500' : 'bg-accent/80'
                        }`}
                        style={{ width: `${Math.min(100, ratio)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-3 text-center text-[11px] text-emerald-600 dark:text-emerald-400 border-t border-line">
              هیچ ردیف بودجه‌ای بالای آستانه هشدار نیست.
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-ink-secondary">
            <Wallet className="w-3.5 h-3.5 text-ink-muted" />
            {toPersianDigits(budgetItems.length)} سرفصل فعال
          </span>
          <span
            className={`font-semibold tabular-nums-mono ${
              overrunItems.length > 0
                ? 'text-red-500 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {overrunItems.length > 0
              ? `${toPersianDigits(overrunItems.length)} ردیف بالای +۵٪`
              : 'کنترل بودجه نرمال'}
          </span>
        </div>
      </div>
    );
  };

  const renderCriticalTasksTile = () => {
    if (isL4) {
      // Strict RBAC Boundary: L4 sees Today's Call Sheet Scenes rather than confidential L1-L3 tasks
      return (
        <div className="h-full flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-surface border border-line text-accent-text flex items-center justify-center shrink-0">
                  <ListChecks className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-ink font-display truncate">
                    سکانس‌های برنامه امروز
                  </h3>
                  <p className="text-[11px] text-ink-muted truncate mt-0.5">
                    ترتیب اجرای صحنه متصل به آفیش
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-[11px] font-medium text-accent-text hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
              >
                تایملاین
                <ArrowUpLeft className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-line">
              {todayScenes.map((sc) => (
                <div key={sc.sceneId} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink">
                    <span className="truncate">
                      <span className="tabular-nums-mono text-accent-text font-semibold ml-1">
                        {sc.sceneNumber}
                      </span>
                      {sc.title}
                    </span>
                    <span className="tabular-nums-mono text-[11px] text-ink-muted shrink-0">
                      {formatScriptEighths(sc.eighths)}
                    </span>
                  </div>
                  <div className="text-[11px] text-ink-secondary truncate">{sc.location}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2.5 border-t border-line flex items-center justify-between text-[11px] text-ink-muted">
            <span>تعداد سکانس امروز: {toPersianDigits(todayScenes.length)}</span>
            <span className="text-accent-text font-medium">همگام با کال‌شیت</span>
          </div>
        </div>
      );
    }

    const criticalCount = activeTasks.filter(
      (t) => t.priority === 'critical' || t.status === 'revision'
    ).length;

    return (
      <div className="h-full flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                  criticalCount > 0
                    ? 'bg-red-500/12 border-red-500/30 text-red-500 dark:text-red-400'
                    : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-ink font-display truncate">
                  تسک‌های حیاتی ({toPersianDigits(criticalCount)})
                </h3>
                <p className="text-[11px] text-ink-muted truncate mt-0.5">
                  تیک سریع مرحله بعدی مستقیم از اتاق فرمان
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-[11px] font-medium text-accent-text hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
            >
              پایپ‌لاین
              <ArrowUpLeft className="w-3 h-3" />
            </button>
          </div>

          {displayedTasks.length === 0 ? (
            <div className="py-6 text-center space-y-1.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="text-xs text-ink-secondary">
                {alertsOnly
                  ? 'هیچ تسک بحرانی یا نیازمند اصلاحی باقی نمانده است.'
                  : 'همه وظایف دپارتمان‌ها در وضعیت پایدار هستند.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedTasks.map((task) => {
                const doneCount = task.stages.filter((s) => s.done).length;
                const nextStage = task.stages.find((s) => !s.done);
                const stageKey = nextStage ? `${task.taskId}:${nextStage.id}` : '';
                const isCritical = task.priority === 'critical' || task.status === 'revision';

                return (
                  <div
                    key={task.taskId}
                    className="rounded-xl bg-surface/80 border border-line p-2.5 space-y-2 transition-colors hover:border-line-strong"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink leading-snug line-clamp-1">
                          {task.title}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-ink-muted mt-0.5">
                          <span className="truncate">{task.assigneeName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{DEPARTMENT_LABELS[task.department]}</span>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] tabular-nums-mono font-bold shrink-0 ${
                          isCritical ? 'text-red-500 dark:text-red-400' : 'text-accent-text'
                        }`}
                      >
                        {toPersianDigits(task.progressPercent)}٪
                      </span>
                    </div>

                    <div className="h-1 bg-surface-inset rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${task.progressPercent}%` }}
                        transition={STUDIO_SPRING_PROGRESS}
                        className={`h-full rounded-full ${
                          isCritical ? 'bg-red-500' : 'bg-accent'
                        }`}
                      />
                    </div>

                    {nextStage && onToggleStage && layoutMode !== 'compact' && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[10px] text-ink-secondary truncate">
                          گام بعدی: {nextStage.title}
                        </span>
                        <button
                          type="button"
                          disabled={busyStageKey === stageKey}
                          onClick={() => handleQuickStageCheck(task, nextStage.id)}
                          className="px-2 py-0.5 rounded-md bg-accent-soft border border-accent-border text-accent-text hover:bg-accent hover:text-accent-ink text-[10px] font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          {busyStageKey === stageKey ? '...' : 'ثبت انجام'}
                        </button>
                      </div>
                    )}

                    {(!nextStage || layoutMode === 'compact') && (
                      <div className="flex items-center justify-between text-[10px] text-ink-muted tabular-nums-mono">
                        <span>
                          {toPersianDigits(doneCount)} از {toPersianDigits(task.stages.length)} مرحله
                        </span>
                        <span>{task.status === 'revision' ? 'نیازمند اصلاح' : 'اولویت بالا'}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2 text-[11px]">
          <span className="text-ink-secondary">
            کل تسک‌های باز: <strong className="tabular-nums-mono text-ink">{toPersianDigits(activeTasks.length)}</strong>
          </span>
          <span
            className={`font-medium ${
              criticalCount > 0
                ? 'text-red-500 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {criticalCount > 0
              ? `${toPersianDigits(criticalCount)} نیازمند اقدام فوری`
              : 'بدون گلوگاه بحرانی'}
          </span>
        </div>
      </div>
    );
  };

  const renderSubModule = (id: LivePulseModuleId) => {
    switch (id) {
      case 'callsheet':
        return renderCallSheetTile();
      case 'hotcost':
        return renderHotCostTile();
      case 'critical_tasks':
        return renderCriticalTasksTile();
    }
  };

  return (
    <div className="space-y-4">
      {/* Unified Bento Command Header & Inline Customizer Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-ink font-display">
              پالس لحظه‌ای تولید — داشبورد ترکیبی Bento
            </h2>
            <span className="text-[11px] tabular-nums-mono text-accent-text font-semibold">
              روز {toPersianDigits(callSheet?.shootDay ?? 12)}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            تلفیق زنده «آفیش امروز»، «{isL1 ? 'بودجه داغ' : 'ریتم صحنه'}» و «{isL4 ? 'سکانس‌های امروز' : 'تسک‌های حیاتی'}» در یک نمای قابل شخصی‌سازی
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Alerts-Only Quick Filter */}
          <button
            type="button"
            onClick={toggleLivePulseAlertsOnly}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              alertsOnly
                ? 'bg-red-500/12 border-red-500/35 text-red-500 dark:text-red-400 font-semibold'
                : 'bg-surface-inset border-line text-ink-secondary hover:text-ink'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{alertsOnly ? 'فقط بحرانی‌ها (فعال)' : 'تمرکز روی هشدارها'}</span>
          </button>

          {/* Layout Mode Segmented Switch */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-surface-inset border border-line">
            {LAYOUT_MODES.map((m) => {
              const Icon = m.icon;
              const active = layoutMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLivePulseLayout(m.id)}
                  title={m.label}
                  className={`h-7 px-2 rounded-md text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-Tile Customizer Toggle */}
          <button
            type="button"
            onClick={() => setConfigOpen((v) => !v)}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              configOpen
                ? 'bg-accent-soft border-accent-border text-accent-text font-semibold'
                : 'bg-surface-inset border-line text-ink-secondary hover:text-ink'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>تنظیم کاشی‌ها</span>
          </button>
        </div>
      </div>

      {/* Expandable Inline Sub-Module Customizer Bar */}
      <AnimatePresence>
        {configOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="studio-inset rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-ink-secondary ml-1">
                  ترتیب و نمایش ماژول‌های داخلی:
                </span>
                {moduleOrder.map((modId, idx) => {
                  const isHidden = hiddenModules.includes(modId);
                  return (
                    <div
                      key={modId}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                        isHidden
                          ? 'bg-surface-inset border-line text-ink-muted opacity-70'
                          : 'bg-surface border-accent-border text-ink font-medium'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleLivePulseModule(modId)}
                        title={isHidden ? 'نمایش ماژول' : 'مخفی‌کردن ماژول'}
                        className="inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isHidden ? (
                          <EyeOff className="w-3 h-3 text-ink-muted" />
                        ) : (
                          <Eye className="w-3 h-3 text-accent-text" />
                        )}
                        <span>{getModuleTitle(modId)}</span>
                      </button>

                      {idx < moduleOrder.length - 1 && (
                        <button
                          type="button"
                          onClick={() => moveLivePulseModule(modId, 'next')}
                          title="جابه‌جایی با کاشی بعدی"
                          className="mr-1 p-0.5 rounded hover:bg-surface-hover text-ink-muted hover:text-ink cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={resetLivePulse}
                className="text-[11px] text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer self-end lg:self-auto"
              >
                <RotateCcw className="w-3 h-3" />
                <span>چیدمان پیش‌فرض</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Internal Bento Sub-Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <AnimatePresence mode="popLayout">
          {activeModuleOrder.map((modId, idx) => (
            <motion.div
              key={modId}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.965 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { ...STUDIO_SPRING_CARD, delay: idx * 0.05 },
              }}
              exit={{ opacity: 0, y: 10, scale: 0.965, transition: { duration: 0.16 } }}
              whileHover={tileHoverMotion}
              transition={STUDIO_SPRING_CARD}
              className={`${getTileSpanClass(idx, activeModuleOrder.length)} studio-inset rounded-2xl ${
                layoutMode === 'compact' ? 'p-3.5' : 'p-4 sm:p-5'
              } hover:border-line-strong hover:shadow-md transition-[border-color,box-shadow] will-change-transform`}
            >
              {renderSubModule(modId)}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
