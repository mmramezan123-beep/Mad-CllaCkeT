import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpLeft,
  CalendarRange,
  CheckSquare,
  Download,
  Filter,
  GitBranch,
  LayoutGrid,
  Link2,
  Lock,
  Plus,
  Printer,
  Search,
  Shield,
  Square,
  Table2,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CrewMember,
  DEPARTMENT_LABELS,
  DepartmentId,
  PHASE_LABELS,
  ProductionPhase,
  ProductionTask,
  RoleLevel,
  ScheduleScene,
  TASK_STATUS_LABELS,
  TASK_VISIBILITY_META,
  TaskPriority,
  TaskStage,
  TaskStatus,
  TaskVisibility,
} from '../types/clacket';
import {
  buildTaskTimelineRows,
  canRoleCreateTaskVisibility,
  canRoleViewTaskVisibility,
  filterTasksByRoleAndScope,
} from '../domain/productionEngines';
import { downloadCsvFile } from '../utils/exportFiles';
import { formatJalaliDate, toPersianDigits } from '../utils/jalali';

interface TasksPipelineProps {
  effectiveRole: RoleLevel;
  effectiveDept: DepartmentId;
  actorName: string;
  currentMemberId?: string;
  tasks: ProductionTask[];
  scenes: ScheduleScene[];
  crew: CrewMember[];
  onCreateTask: (payload: {
    title: string;
    description: string;
    phase: ProductionPhase;
    department: DepartmentId;
    visibility: TaskVisibility;
    sceneId?: string;
    sceneNumber?: string;
    shootDay?: number;
    startDateIso?: string;
    dependsOnTaskIds?: string[];
    milestoneTag?: string;
    assigneeMemberId: string;
    assigneeName: string;
    priority: TaskPriority;
    dueDateIso: string;
    stages: TaskStage[];
  }) => Promise<void>;
  onUpdateTaskMeta?: (
    taskId: string,
    patch: Partial<{
      visibility: TaskVisibility;
      phase: ProductionPhase;
      department: DepartmentId;
      sceneId: string;
      sceneNumber: string;
      shootDay: number;
      startDateIso: string;
      dueDateIso: string;
      milestoneTag: string;
      priority: TaskPriority;
    }>
  ) => Promise<void>;
  onToggleStage: (task: ProductionTask, stageId: string) => Promise<void>;
  onAddStage: (task: ProductionTask, stageTitle: string) => Promise<void>;
  onChangeStatus: (task: ProductionTask, nextStatus: TaskStatus) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onJumpToSchedule?: () => void;
  onPrintTasks?: () => void;
}

const COLUMNS: TaskStatus[] = ['queued', 'in_progress', 'pending_review', 'revision', 'approved'];
const PHASES: ProductionPhase[] = ['pre_production', 'production', 'post_production'];
const ALL_VISIBILITIES: TaskVisibility[] = ['l1_only', 'l1_l2', 'l1_l3', 'all_crew'];

const PRIORITY_TEXT: Record<TaskPriority, { label: string; cls: string }> = {
  critical: { label: 'بحرانی', cls: 'text-rose-600 dark:text-rose-400 font-semibold' },
  high: { label: 'بالا', cls: 'text-amber-700 dark:text-amber-400 font-medium' },
  medium: { label: 'متوسط', cls: 'text-sky-600 dark:text-sky-400' },
  low: { label: 'عادی', cls: 'text-ink-muted' },
};

const PHASE_ACCENT: Record<ProductionPhase, string> = {
  pre_production: 'bg-sky-500',
  production: 'bg-amber-500',
  post_production: 'bg-emerald-500',
};

const VISIBILITY_TEXT_CLASS: Record<TaskVisibility, string> = {
  l1_only: 'text-rose-600 dark:text-rose-400',
  l1_l2: 'text-amber-700 dark:text-amber-400',
  l1_l3: 'text-sky-600 dark:text-sky-400',
  all_crew: 'text-emerald-600 dark:text-emerald-400',
};

export const TasksPipelineView: React.FC<TasksPipelineProps> = ({
  effectiveRole,
  effectiveDept,
  actorName,
  currentMemberId,
  tasks,
  scenes,
  crew,
  onCreateTask,
  onUpdateTaskMeta,
  onToggleStage,
  onAddStage,
  onChangeStatus,
  onDeleteTask,
  onJumpToSchedule,
  onPrintTasks,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'timeline' | 'kanban'>('table');
  const [phaseFilter, setPhaseFilter] = useState<'all' | ProductionPhase>('all');
  const [deptFilter, setDeptFilter] = useState<'all' | DepartmentId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | TaskVisibility>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(tasks[0]?.taskId ?? null);
  const [newStageInput, setNewStageInput] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  // Create task form state
  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultDueIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  }, []);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [phase, setPhase] = useState<ProductionPhase>('production');
  const [department, setDepartment] = useState<DepartmentId>(
    effectiveRole === 'L2' ? effectiveDept : 'cinematography'
  );
  const [visibility, setVisibility] = useState<TaskVisibility>('l1_l3');
  const [selectedSceneId, setSelectedSceneId] = useState('');
  const [sceneNumber, setSceneNumber] = useState('');
  const [shootDay, setShootDay] = useState<number>(0);
  const [startDateIso, setStartDateIso] = useState(todayIso);
  const [dueDateIso, setDueDateIso] = useState(defaultDueIso);
  const [milestoneTag, setMilestoneTag] = useState('');
  const [dependsOnTaskId, setDependsOnTaskId] = useState('');
  const [assigneeMemberId, setAssigneeMemberId] = useState(crew[0]?.memberId ?? 'crew_05');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [stagesText, setStagesText] = useState(
    'بررسی نیازمندی‌های صحنه و تجهیزات\nاجرای فنی مرحله اصلی\nبازبینی نهایی مدیر دپارتمان'
  );
  const [saving, setSaving] = useState(false);

  const canCreate = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canApprove = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canEditMeta = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canDelete = effectiveRole === 'L1';

  const allowedVisibilities = useMemo(
    () => ALL_VISIBILITIES.filter((v) => canRoleViewTaskVisibility(effectiveRole, v)),
    [effectiveRole]
  );

  const creatableVisibilities = useMemo(
    () => ALL_VISIBILITIES.filter((v) => canRoleCreateTaskVisibility(effectiveRole, v)),
    [effectiveRole]
  );

  const filteredTasks = useMemo(() => {
    return filterTasksByRoleAndScope(tasks, {
      roleLevel: effectiveRole,
      phase: phaseFilter,
      department: deptFilter,
      status: statusFilter,
      priority: priorityFilter,
      visibility: visibilityFilter,
      onlyMineMemberId: onlyMine ? currentMemberId ?? null : null,
      searchQuery,
    });
  }, [
    tasks,
    effectiveRole,
    phaseFilter,
    deptFilter,
    statusFilter,
    priorityFilter,
    visibilityFilter,
    onlyMine,
    currentMemberId,
    searchQuery,
  ]);

  const timelineBundle = useMemo(
    () => buildTaskTimelineRows(filteredTasks, scenes, todayIso),
    [filteredTasks, scenes, todayIso]
  );

  const timelineRowById = useMemo(() => {
    const map = new Map<string, (typeof timelineBundle.rows)[number]>();
    for (const r of timelineBundle.rows) {
      map.set(r.task.taskId, r);
    }
    return map;
  }, [timelineBundle]);

  const phaseCounts = useMemo(
    () => ({
      pre_production: filteredTasks.filter((t) => t.phase === 'pre_production').length,
      production: filteredTasks.filter((t) => t.phase === 'production').length,
      post_production: filteredTasks.filter((t) => t.phase === 'post_production').length,
      overdue: timelineBundle.rows.filter((r) => r.isOverdue).length,
      linkedToScene: timelineBundle.rows.filter((r) => Boolean(r.linkedScene || r.task.sceneNumber)).length,
    }),
    [filteredTasks, timelineBundle]
  );

  const selectedTask = useMemo(() => {
    return (
      filteredTasks.find((t) => t.taskId === selectedTaskId) ??
      filteredTasks[0] ??
      null
    );
  }, [filteredTasks, selectedTaskId]);

  const selectedTimelineRow = selectedTask ? timelineRowById.get(selectedTask.taskId) ?? null : null;

  const assignableCrew = useMemo(() => {
    if (visibility === 'all_crew') return crew;
    if (visibility === 'l1_only') return crew.filter((c) => c.roleLevel === 'L1');
    if (visibility === 'l1_l2') return crew.filter((c) => c.roleLevel === 'L1' || c.roleLevel === 'L2');
    return crew.filter((c) => c.roleLevel !== 'L4');
  }, [crew, visibility]);

  const handleSceneSelectInModal = (sceneIdVal: string) => {
    setSelectedSceneId(sceneIdVal);
    if (!sceneIdVal) {
      setSceneNumber('');
      setShootDay(0);
      return;
    }
    const found = scenes.find((s) => s.sceneId === sceneIdVal);
    if (found) {
      setSceneNumber(found.sceneNumber);
      setShootDay(found.shootDay);
      setPhase(found.phase);
      if (found.shootDateIso) {
        setDueDateIso(found.shootDateIso);
        const startD = new Date(`${found.shootDateIso.slice(0, 10)}T00:00:00Z`);
        if (Number.isFinite(startD.getTime())) {
          startD.setUTCDate(startD.getUTCDate() - 2);
          setStartDateIso(startD.toISOString().slice(0, 10));
        }
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const targetMember =
        crew.find((c) => c.memberId === assigneeMemberId) ?? assignableCrew[0] ?? crew[0];
      const parsedStages: TaskStage[] = stagesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 12)
        .map((line, i) => ({
          id: `st_${Date.now()}_${i}`,
          title: line,
          done: false,
        }));

      const safeVisibility: TaskVisibility = canRoleCreateTaskVisibility(effectiveRole, visibility)
        ? visibility
        : 'l1_l3';

      await onCreateTask({
        title: title.trim(),
        description: description.trim() || 'تسک اجرایی ثبت‌شده در پایپ‌لاین کلاکت',
        phase,
        department,
        visibility: safeVisibility,
        sceneId: selectedSceneId || '',
        sceneNumber: sceneNumber.trim(),
        shootDay: shootDay || 0,
        startDateIso: startDateIso || todayIso,
        dueDateIso: dueDateIso || startDateIso || todayIso,
        dependsOnTaskIds: dependsOnTaskId ? [dependsOnTaskId] : [],
        milestoneTag: milestoneTag.trim(),
        assigneeMemberId: targetMember?.memberId ?? assigneeMemberId,
        assigneeName: targetMember?.name ?? actorName,
        priority,
        stages:
          parsedStages.length > 0
            ? parsedStages
            : [{ id: `st_${Date.now()}_0`, title: 'شروع و تحویل مرحله اول', done: false }],
      });
      setTitle('');
      setDescription('');
      setSelectedSceneId('');
      setSceneNumber('');
      setShootDay(0);
      setMilestoneTag('');
      setDependsOnTaskId('');
      setShowCreate(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !newStageInput.trim()) return;
    await onAddStage(selectedTask, newStageInput.trim());
    setNewStageInput('');
  };

  const handleQuickMetaUpdate = async (
    patch: Parameters<NonNullable<TasksPipelineProps['onUpdateTaskMeta']>>[1]
  ) => {
    if (!selectedTask || !onUpdateTaskMeta) return;
    setSavingMeta(true);
    try {
      await onUpdateTaskMeta(selectedTask.taskId, patch);
    } finally {
      setSavingMeta(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      `clacket-tasks-${effectiveRole.toLowerCase()}.csv`,
      [
        'عنوان وظیفه',
        'فاز تولید',
        'دپارتمان',
        'سطح دسترسی',
        'سکانس متصل',
        'روز فیلم‌برداری',
        'مایل‌استون',
        'مسئول اجرا',
        'اولویت',
        'وضعیت',
        'پیشرفت (%)',
        'تاریخ شروع',
        'تاریخ سررسید',
      ],
      filteredTasks.map((t) => {
        const row = timelineRowById.get(t.taskId);
        return [
          t.title,
          PHASE_LABELS[t.phase],
          DEPARTMENT_LABELS[t.department],
          TASK_VISIBILITY_META[t.visibility]?.shortLabel ?? t.visibility,
          t.sceneNumber ? `سکانس ${t.sceneNumber}` : '—',
          row?.linkedScene?.shootDay ?? (t.shootDay || '—'),
          t.milestoneTag || '—',
          t.assigneeName,
          PRIORITY_TEXT[t.priority].label,
          TASK_STATUS_LABELS[t.status],
          t.progressPercent,
          row?.effectiveStartIso ?? t.startDateIso ?? t.dueDateIso,
          t.dueDateIso,
        ];
      })
    );
  };

  const isStatusOptionDisabled = (st: TaskStatus) => {
    if (st === 'approved' && !canApprove) return true;
    if (effectiveRole === 'L4' && st === 'revision') return true;
    return false;
  };

  const canModifySelectedTaskStages = (task: ProductionTask) => {
    if (task.status === 'approved' && effectiveRole !== 'L1') return false;
    if (effectiveRole === 'L4' && task.visibility !== 'all_crew') return false;
    return true;
  };

  const activeFiltersCount =
    (phaseFilter !== 'all' ? 1 : 0) +
    (deptFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (visibilityFilter !== 'all' ? 1 : 0) +
    (onlyMine ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <div className="studio-stack">
      {/* Header & View Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">
            جدول وظایف، تایم‌لاین فازها و سطوح دسترسی (پیش‌تولید تا پس‌تولید)
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            نمای فعال برای سطح <strong className="text-accent-text">{effectiveRole}</strong> — تسک‌های متصل به استریپ‌بورد با فیلتر نقش‌محور و پیگیری مرحله‌به‌مرحله
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 studio-surface rounded-xl">
            {(
              [
                { id: 'table', label: 'جدول ساختاریافته', icon: Table2 },
                { id: 'timeline', label: 'تایم‌لاین متصل', icon: CalendarRange },
                { id: 'kanban', label: 'کانبان', icon: LayoutGrid },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`relative px-3 py-1.5 text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active ? 'text-accent-ink font-semibold' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="tasksViewTab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-accent"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {onPrintTasks && (
            <button
              type="button"
              onClick={onPrintTasks}
              className="h-9 px-3 rounded-xl studio-surface hover:border-accent-border text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-accent-text" />
              چاپ تسک‌ها
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 rounded-xl studio-surface hover:border-accent-border text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-accent-text" />
            خروجی CSV
          </button>

          {canCreate && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowCreate(true)}
              className="h-9 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              تعریف تسک جدید
            </motion.button>
          )}
        </div>
      </div>

      {/* Phase & Timeline KPI Strip (Single-Elevation, Zero-Pill) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setPhaseFilter(phaseFilter === 'pre_production' ? 'all' : 'pre_production')}
          className={`text-right rounded-xl p-3.5 border transition-colors cursor-pointer ${
            phaseFilter === 'pre_production'
              ? 'bg-accent-soft border-accent-border'
              : 'studio-surface hover:border-line-strong'
          }`}
        >
          <div className="text-[11px] text-ink-muted">پیش‌تولید</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-display text-lg font-bold text-ink tabular-nums-mono">
              {toPersianDigits(phaseCounts.pre_production)}
            </span>
            <span className="w-2 h-2 rounded-full bg-sky-500" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPhaseFilter(phaseFilter === 'production' ? 'all' : 'production')}
          className={`text-right rounded-xl p-3.5 border transition-colors cursor-pointer ${
            phaseFilter === 'production'
              ? 'bg-accent-soft border-accent-border'
              : 'studio-surface hover:border-line-strong'
          }`}
        >
          <div className="text-[11px] text-ink-muted">فیلم‌برداری</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-display text-lg font-bold text-ink tabular-nums-mono">
              {toPersianDigits(phaseCounts.production)}
            </span>
            <span className="w-2 h-2 rounded-full bg-amber-500" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPhaseFilter(phaseFilter === 'post_production' ? 'all' : 'post_production')}
          className={`text-right rounded-xl p-3.5 border transition-colors cursor-pointer ${
            phaseFilter === 'post_production'
              ? 'bg-accent-soft border-accent-border'
              : 'studio-surface hover:border-line-strong'
          }`}
        >
          <div className="text-[11px] text-ink-muted">پست‌پروداکشن</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-display text-lg font-bold text-ink tabular-nums-mono">
              {toPersianDigits(phaseCounts.post_production)}
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </div>
        </button>

        <div className="rounded-xl p-3.5 studio-surface">
          <div className="text-[11px] text-ink-muted">متصل به سکانس</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-display text-lg font-bold text-accent-text tabular-nums-mono">
              {toPersianDigits(phaseCounts.linkedToScene)}
            </span>
            <Link2 className="w-3.5 h-3.5 text-accent-text" />
          </div>
        </div>

        <div className="rounded-xl p-3.5 studio-surface">
          <div className="text-[11px] text-ink-muted">دارای تاخیر سررسید</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span
              className={`font-display text-lg font-bold tabular-nums-mono ${
                phaseCounts.overdue > 0 ? 'text-rose-500' : 'text-emerald-500'
              }`}
            >
              {toPersianDigits(phaseCounts.overdue)}
            </span>
            <AlertTriangle
              className={`w-3.5 h-3.5 ${
                phaseCounts.overdue > 0 ? 'text-rose-500' : 'text-ink-muted'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Role-Aware Multi-Dimensional Filter Toolbar */}
      <div className="studio-surface rounded-2xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute right-3 top-2.5 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در عنوان، مسئول، سکانس یا مایل‌استون..."
              className="w-full h-9 pr-8 pl-3 rounded-xl studio-input text-xs"
            />
          </div>

          <select
            aria-label="فیلتر سطح دسترسی"
            value={visibilityFilter}
            onChange={(e) => setVisibilityFilter(e.target.value as 'all' | TaskVisibility)}
            className="h-9 px-2.5 rounded-xl studio-input text-xs"
          >
            <option value="all">سطح دسترسی: همه ({effectiveRole})</option>
            {allowedVisibilities.map((vis) => (
              <option key={vis} value={vis}>
                {TASK_VISIBILITY_META[vis].label}
              </option>
            ))}
          </select>

          <select
            aria-label="فیلتر دپارتمان"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value as 'all' | DepartmentId)}
            className="h-9 px-2.5 rounded-xl studio-input text-xs"
          >
            <option value="all">همه دپارتمان‌ها</option>
            {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            aria-label="فیلتر وضعیت"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
            className="h-9 px-2.5 rounded-xl studio-input text-xs"
          >
            <option value="all">همه وضعیت‌ها</option>
            {COLUMNS.map((st) => (
              <option key={st} value={st}>
                {TASK_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <select
            aria-label="فیلتر اولویت"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            className="h-9 px-2.5 rounded-xl studio-input text-xs"
          >
            <option value="all">همه اولویت‌ها</option>
            <option value="critical">بحرانی</option>
            <option value="high">بالا</option>
            <option value="medium">متوسط</option>
            <option value="low">عادی</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line text-[11px] text-ink-secondary">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-accent-text" />
              محدوده کوئری دیتابیس سطح {effectiveRole}:{' '}
              <strong className="text-ink">
                {allowedVisibilities.map((v) => TASK_VISIBILITY_META[v].shortLabel).join(' / ')}
              </strong>
            </span>

            {currentMemberId && (
              <button
                type="button"
                onClick={() => setOnlyMine((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  onlyMine
                    ? 'bg-accent-soft border-accent-border text-accent-text font-semibold'
                    : 'border-line text-ink-secondary hover:text-ink'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                فقط تسک‌های من
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="tabular-nums-mono text-ink-muted">
              نمایش {toPersianDigits(filteredTasks.length)} از {toPersianDigits(tasks.length)} تسک
            </span>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPhaseFilter('all');
                  setDeptFilter('all');
                  setStatusFilter('all');
                  setPriorityFilter('all');
                  setVisibilityFilter('all');
                  setOnlyMine(false);
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 text-accent-text hover:underline cursor-pointer"
              >
                <Filter className="w-3 h-3" />
                پاک‌کردن فیلترها
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Table / Connected Timeline / Kanban + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8">
          <AnimatePresence mode="wait">
            {viewMode === 'table' && (
              <motion.div
                key="table-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="studio-surface rounded-2xl overflow-x-auto"
              >
                {filteredTasks.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2">
                    <p className="text-xs font-medium text-ink">
                      هیچ تسکی با فیلترهای انتخاب‌شده در سطح دسترسی {effectiveRole} یافت نشد.
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      فیلتر فاز، دپارتمان یا جستجو را تغییر دهید یا از دکمه تعریف تسک جدید استفاده کنید.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="border-b border-line text-[11px] text-ink-muted">
                        <th className="py-3 px-4 font-medium">وظیفه و مایل‌استون</th>
                        <th className="py-3 px-2.5 font-medium">فاز / دپارتمان</th>
                        <th className="py-3 px-2.5 font-medium">سطح</th>
                        <th className="py-3 px-2.5 font-medium">اتصال تایم‌لاین</th>
                        <th className="py-3 px-2.5 font-medium">مسئول</th>
                        <th className="py-3 px-2.5 font-medium">وضعیت و پیشرفت</th>
                        <th className="py-3 px-3 font-medium">بازه شمسی</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-xs">
                      {filteredTasks.map((t) => {
                        const row = timelineRowById.get(t.taskId);
                        const isSelected = selectedTask?.taskId === t.taskId;
                        const shootDayDisplay = row?.linkedScene?.shootDay ?? (t.shootDay || 0);
                        return (
                          <tr
                            key={t.taskId}
                            onClick={() => setSelectedTaskId(t.taskId)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-accent-soft' : 'hover:bg-surface-hover'
                            }`}
                          >
                            <td className="py-2.5 px-4 max-w-[240px]">
                              <div className="font-semibold text-ink truncate">{t.title}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                                <span className={PRIORITY_TEXT[t.priority].cls}>
                                  {PRIORITY_TEXT[t.priority].label}
                                </span>
                                {t.milestoneTag && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-ink-secondary">{t.milestoneTag}</span>
                                  </>
                                )}
                                {row && row.blockedByTitles.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                                      <GitBranch className="w-3 h-3" />
                                      وابسته به {toPersianDigits(row.blockedByTitles.length)} تسک
                                    </span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 text-ink">
                                <span className={`w-1.5 h-1.5 rounded-full ${PHASE_ACCENT[t.phase]}`} />
                                <span>{PHASE_LABELS[t.phase]}</span>
                              </div>
                              <div className="text-[11px] text-ink-muted mt-0.5">
                                {DEPARTMENT_LABELS[t.department].replace('دپارتمان ', '')}
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap tabular-nums-mono">
                              <span className={`font-semibold text-[11px] ${VISIBILITY_TEXT_CLASS[t.visibility]}`}>
                                {TASK_VISIBILITY_META[t.visibility]?.shortLabel ?? t.visibility}
                              </span>
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              {t.sceneNumber || shootDayDisplay > 0 ? (
                                <div className="space-y-0.5">
                                  {t.sceneNumber && (
                                    <div className="text-accent-text font-medium tabular-nums-mono">
                                      سکانس {t.sceneNumber}
                                    </div>
                                  )}
                                  {shootDayDisplay > 0 && (
                                    <div className="text-[11px] text-ink-muted tabular-nums-mono">
                                      روز {toPersianDigits(shootDayDisplay)}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-ink-muted">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 text-ink-secondary whitespace-nowrap">
                              {t.assigneeName}
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-ink font-medium">
                                  {TASK_STATUS_LABELS[t.status]}
                                </span>
                                <span className="tabular-nums-mono text-ink-muted">
                                  {toPersianDigits(t.progressPercent)}٪
                                </span>
                              </div>
                              <div className="mt-1 h-1 w-24 bg-line rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-accent rounded-full transition-all"
                                  style={{ width: `${t.progressPercent}%` }}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap tabular-nums-mono text-[11px]">
                              <div className={row?.isOverdue ? 'text-rose-500 font-semibold' : 'text-ink'}>
                                {formatJalaliDate(t.dueDateIso, 'numeric')}
                              </div>
                              <div className="text-ink-muted">
                                شروع: {formatJalaliDate(row?.effectiveStartIso ?? t.dueDateIso, 'numeric')}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </motion.div>
            )}

            {viewMode === 'timeline' && (
              <motion.div
                key="timeline-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="studio-surface rounded-2xl p-4 space-y-4 overflow-x-auto"
              >
                {/* Timeline Header Scale + Stripboard Shoot Day Markers */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line text-xs">
                  <div className="flex items-center gap-2 font-display font-bold text-ink">
                    <CalendarRange className="w-4 h-4 text-accent-text" />
                    <span>تایم‌لاین یکپارچه تسک‌ها متصل به روزهای فیلم‌برداری Stripboard</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-ink-muted tabular-nums-mono">
                    <span>
                      بازه: {formatJalaliDate(timelineBundle.minDateIso, 'short')} تا{' '}
                      {formatJalaliDate(timelineBundle.maxDateIso, 'short')} (
                      {toPersianDigits(timelineBundle.totalSpanDays)} روز)
                    </span>
                    {onJumpToSchedule && (
                      <button
                        type="button"
                        onClick={onJumpToSchedule}
                        className="inline-flex items-center gap-1 text-accent-text hover:underline cursor-pointer"
                      >
                        باز کردن Stripboard
                        <ArrowUpLeft className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Shoot-Day Axis Reference */}
                <div className="min-w-[640px] space-y-4">
                  <div className="grid grid-cols-12 items-center gap-3">
                    <div className="col-span-4 text-[11px] text-ink-muted font-medium">
                      فاز و عنوان تسک
                    </div>
                    <div className="col-span-8 relative h-7 rounded-lg bg-surface-inset border border-line px-2 flex items-center" dir="ltr">
                      <span className="text-[10px] text-ink-muted tabular-nums-mono">
                        {formatJalaliDate(timelineBundle.minDateIso, 'numeric')}
                      </span>
                      {timelineBundle.shootDayMarkers.map((marker) => (
                        <div
                          key={marker.shootDay}
                          style={{ left: `${marker.offsetPercent}%` }}
                          title={`روز فیلم‌برداری ${marker.shootDay} (${formatJalaliDate(marker.dateIso, 'short')}) · ${marker.sceneCount} سکانس`}
                          className="absolute top-1 bottom-1 -translate-x-1/2 flex items-center"
                        >
                          <span className="px-1.5 py-0.5 rounded bg-accent-soft border border-accent-border text-[10px] font-bold text-accent-text whitespace-nowrap">
                            D{marker.shootDay}
                          </span>
                        </div>
                      ))}
                      <span className="ml-auto text-[10px] text-ink-muted tabular-nums-mono">
                        {formatJalaliDate(timelineBundle.maxDateIso, 'numeric')}
                      </span>
                    </div>
                  </div>

                  {/* Phase-grouped Timeline Swimlanes */}
                  {PHASES.map((ph) => {
                    const phaseRows = timelineBundle.rows.filter((r) => r.task.phase === ph);
                    if (phaseRows.length === 0) return null;
                    return (
                      <div key={ph} className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-ink-secondary pt-1">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${PHASE_ACCENT[ph]}`} />
                            {PHASE_LABELS[ph]} ({toPersianDigits(phaseRows.length)} تسک)
                          </span>
                        </div>

                        {phaseRows.map((row) => {
                          const { task } = row;
                          const isSelected = selectedTask?.taskId === task.taskId;
                          return (
                            <button
                              key={task.taskId}
                              type="button"
                              onClick={() => setSelectedTaskId(task.taskId)}
                              className={`w-full grid grid-cols-12 items-center gap-3 p-2 rounded-xl border text-right transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-accent-soft border-accent-border'
                                  : 'bg-surface-inset/50 border-line hover:border-line-strong'
                              }`}
                            >
                              <div className="col-span-4 min-w-0">
                                <div className="text-xs font-semibold text-ink truncate">
                                  {task.title}
                                </div>
                                <div className="text-[10px] text-ink-muted flex items-center gap-1.5 mt-0.5">
                                  <span className={VISIBILITY_TEXT_CLASS[task.visibility]}>
                                    {TASK_VISIBILITY_META[task.visibility]?.shortLabel}
                                  </span>
                                  <span>·</span>
                                  <span className="truncate">{task.assigneeName}</span>
                                  {task.sceneNumber && (
                                    <>
                                      <span>·</span>
                                      <span className="text-accent-text tabular-nums-mono">
                                        S{task.sceneNumber}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div
                                className="col-span-8 relative h-8 rounded-lg bg-surface border border-line/70 overflow-hidden"
                                dir="ltr"
                              >
                                {/* Shoot Day vertical guide lines */}
                                {timelineBundle.shootDayMarkers.map((m) => (
                                  <div
                                    key={m.shootDay}
                                    style={{ left: `${m.offsetPercent}%` }}
                                    className="absolute top-0 bottom-0 w-px bg-accent/25 pointer-events-none"
                                  />
                                ))}

                                {/* Gantt Bar */}
                                <div
                                  style={{
                                    left: `${row.offsetPercent}%`,
                                    width: `${row.widthPercent}%`,
                                  }}
                                  className={`absolute top-1.5 bottom-1.5 rounded-md overflow-hidden border ${
                                    row.isOverdue
                                      ? 'border-rose-500/60 bg-rose-500/15'
                                      : task.status === 'approved'
                                      ? 'border-emerald-500/60 bg-emerald-500/15'
                                      : 'border-accent-border bg-accent-soft'
                                  }`}
                                >
                                  <div
                                    style={{ width: `${task.progressPercent}%` }}
                                    className={`h-full ${
                                      row.isOverdue
                                        ? 'bg-rose-500/55'
                                        : task.status === 'approved'
                                        ? 'bg-emerald-500/55'
                                        : PHASE_ACCENT[task.phase]
                                    } opacity-80`}
                                  />
                                  <span className="absolute inset-0 px-1.5 flex items-center justify-between text-[10px] font-semibold text-ink tabular-nums-mono">
                                    <span>{toPersianDigits(task.progressPercent)}%</span>
                                    {row.blockedByTitles.length > 0 && (
                                      <Lock className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                                    )}
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}

                  {timelineBundle.rows.length === 0 && (
                    <p className="text-xs text-ink-muted text-center py-8">
                      موردی برای نمایش در تایم‌لاین وجود ندارد.
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {viewMode === 'kanban' && (
              <motion.div
                key="kanban-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {COLUMNS.map((colStatus) => {
                  const colTasks = filteredTasks.filter((t) => t.status === colStatus);
                  return (
                    <div
                      key={colStatus}
                      className="studio-surface rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between pb-2.5 border-b border-line">
                        <span className="text-xs font-semibold text-ink">
                          {TASK_STATUS_LABELS[colStatus]}
                        </span>
                        <span className="text-xs text-ink-muted tabular-nums-mono">
                          {toPersianDigits(colTasks.length)}
                        </span>
                      </div>

                      {colTasks.length === 0 ? (
                        <p className="text-[11px] text-ink-muted py-5 text-center">
                          موردی وجود ندارد
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {colTasks.map((t) => {
                            const active = selectedTask?.taskId === t.taskId;
                            const doneSteps = t.stages.filter((s) => s.done).length;
                            return (
                              <motion.button
                                key={t.taskId}
                                type="button"
                                whileTap={{ scale: 0.985 }}
                                onClick={() => setSelectedTaskId(t.taskId)}
                                className={`w-full text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                                  active
                                    ? 'bg-accent-soft border-accent-border'
                                    : 'bg-surface-inset border-line hover:border-line-strong'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className={PRIORITY_TEXT[t.priority].cls}>
                                    {PRIORITY_TEXT[t.priority].label} ·{' '}
                                    <span className={VISIBILITY_TEXT_CLASS[t.visibility]}>
                                      {TASK_VISIBILITY_META[t.visibility]?.shortLabel}
                                    </span>
                                  </span>
                                  <span className="text-ink-muted tabular-nums-mono">
                                    {toPersianDigits(t.progressPercent)}٪
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-ink leading-relaxed">
                                  {t.title}
                                </p>
                                <div className="text-[11px] text-ink-secondary flex flex-wrap items-center gap-1.5">
                                  <span>{t.assigneeName}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums-mono">
                                    {toPersianDigits(doneSteps)}/{toPersianDigits(t.stages.length)} مرحله
                                  </span>
                                  {t.sceneNumber && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-accent-text font-medium">
                                        سکانس {t.sceneNumber}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="h-1.5 bg-line rounded-full overflow-hidden">
                                  <motion.div
                                    initial={false}
                                    animate={{ width: `${t.progressPercent}%` }}
                                    transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                                    className="h-full bg-accent rounded-full"
                                  />
                                </div>
                              </motion.button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Left Column: Stage Completion & Timeline Inspector */}
        <div className="xl:col-span-4 studio-surface studio-card-pad rounded-2xl space-y-5 sticky top-20">
          {selectedTask ? (
            <>
              <div className="space-y-2 pb-4 border-b border-line">
                <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${PHASE_ACCENT[selectedTask.phase]}`} />
                    {DEPARTMENT_LABELS[selectedTask.department]} · {PHASE_LABELS[selectedTask.phase]}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteTask(selectedTask.taskId)}
                      title="حذف وظیفه"
                      className="p-1 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-surface-hover cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <h2 className="font-display text-base font-bold text-ink leading-snug">
                  {selectedTask.title}
                </h2>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {selectedTask.description}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-2 text-[11px]">
                  <div className="rounded-lg bg-surface-inset p-2 border border-line">
                    <div className="text-ink-muted">سطح دسترسی</div>
                    <div className={`font-semibold mt-0.5 ${VISIBILITY_TEXT_CLASS[selectedTask.visibility]}`}>
                      {TASK_VISIBILITY_META[selectedTask.visibility]?.label}
                    </div>
                  </div>
                  <div className="rounded-lg bg-surface-inset p-2 border border-line">
                    <div className="text-ink-muted">مسئول اجرا</div>
                    <div className="font-semibold text-ink mt-0.5 truncate">
                      {selectedTask.assigneeName}
                    </div>
                  </div>
                  <div className="rounded-lg bg-surface-inset p-2 border border-line">
                    <div className="text-ink-muted">بازه تایم‌لاین (شمسی)</div>
                    <div className="font-medium text-ink tabular-nums-mono mt-0.5">
                      {formatJalaliDate(
                        selectedTimelineRow?.effectiveStartIso ?? selectedTask.dueDateIso,
                        'numeric'
                      )}{' '}
                      ← {formatJalaliDate(selectedTask.dueDateIso, 'numeric')}
                    </div>
                  </div>
                  <div className="rounded-lg bg-surface-inset p-2 border border-line">
                    <div className="text-ink-muted">اتصال به سکانس</div>
                    <div className="font-medium text-accent-text mt-0.5 flex items-center justify-between gap-1">
                      <span className="truncate tabular-nums-mono">
                        {selectedTask.sceneNumber
                          ? `سکانس ${selectedTask.sceneNumber}${
                              selectedTimelineRow?.linkedScene
                                ? ` (روز ${toPersianDigits(selectedTimelineRow.linkedScene.shootDay)})`
                                : selectedTask.shootDay
                                ? ` (روز ${toPersianDigits(selectedTask.shootDay)})`
                                : ''
                            }`
                          : 'بدون سکانس'}
                      </span>
                      {selectedTask.sceneNumber && onJumpToSchedule && (
                        <button
                          type="button"
                          onClick={onJumpToSchedule}
                          title="مشاهده در Stripboard"
                          className="text-accent-text hover:underline shrink-0 cursor-pointer"
                        >
                          <ArrowUpLeft className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {selectedTimelineRow && selectedTimelineRow.blockedByTitles.length > 0 && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5" />
                      وابسته به تکمیل پیش‌نیازها:
                    </div>
                    <ul className="list-disc pr-4 space-y-0.5">
                      {selectedTimelineRow.blockedByTitles.map((bt, idx) => (
                        <li key={idx}>{bt}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* L1/L2 Quick Metadata & RBAC Visibility Controls */}
              {canEditMeta &&
                onUpdateTaskMeta &&
                (selectedTask.status !== 'approved' || effectiveRole === 'L1') && (
                  <div className="space-y-2.5 pb-4 border-b border-line text-xs">
                    <div className="text-[11px] font-semibold text-ink-secondary">
                      تنظیمات اتصال تایم‌لاین و سطح دسترسی ({effectiveRole})
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-ink-muted mb-1">سطح دسترسی</label>
                        <select
                          disabled={savingMeta}
                          value={selectedTask.visibility}
                          onChange={(e) =>
                            handleQuickMetaUpdate({
                              visibility: e.target.value as TaskVisibility,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg studio-input text-[11px]"
                        >
                          {creatableVisibilities.map((v) => (
                            <option key={v} value={v}>
                              {TASK_VISIBILITY_META[v].shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-muted mb-1">اتصال به سکانس</label>
                        <select
                          disabled={savingMeta}
                          value={selectedTask.sceneId || ''}
                          onChange={(e) => {
                            const sc = scenes.find((s) => s.sceneId === e.target.value);
                            void handleQuickMetaUpdate({
                              sceneId: sc?.sceneId ?? '',
                              sceneNumber: sc?.sceneNumber ?? '',
                              shootDay: sc?.shootDay ?? 0,
                            });
                          }}
                          className="w-full h-8 px-2 rounded-lg studio-input text-[11px]"
                        >
                          <option value="">بدون اتصال سکانس</option>
                          {scenes.map((sc) => (
                            <option key={sc.sceneId} value={sc.sceneId}>
                              سکانس {sc.sceneNumber} · روز {toPersianDigits(sc.shootDay)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

              {/* Status transition */}
              <div className="space-y-2">
                <label className="block text-xs text-ink-secondary">وضعیت در پایپ‌لاین</label>
                <select
                  value={selectedTask.status}
                  disabled={!canModifySelectedTaskStages(selectedTask)}
                  onChange={(e) => onChangeStatus(selectedTask, e.target.value as TaskStatus)}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs disabled:opacity-60"
                >
                  {COLUMNS.map((st) => (
                    <option key={st} value={st} disabled={isStatusOptionDisabled(st)}>
                      {TASK_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
                {selectedTask.status === 'approved' && effectiveRole !== 'L1' && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    این وظیفه تایید نهایی شده و قفل است (فقط L1 امکان بازگشایی دارد).
                  </p>
                )}
              </div>

              {/* Stages Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">مراحل تکمیل‌شده وظیفه</span>
                  <span className="text-xs tabular-nums-mono text-accent-text font-semibold">
                    {toPersianDigits(selectedTask.progressPercent)}٪ تکمیل
                  </span>
                </div>

                <div className="h-1.5 bg-line rounded-full overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ width: `${selectedTask.progressPercent}%` }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="h-full bg-accent rounded-full"
                  />
                </div>

                <div className="space-y-2">
                  {selectedTask.stages.map((st) => {
                    const locked = !canModifySelectedTaskStages(selectedTask);
                    return (
                      <motion.button
                        key={st.id}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        disabled={locked}
                        onClick={() => onToggleStage(selectedTask, st.id)}
                        className={`w-full text-right p-3 rounded-xl border flex items-start gap-2.5 transition-colors cursor-pointer disabled:opacity-60 ${
                          st.done
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-surface-inset border-line hover:border-accent-border'
                        }`}
                      >
                        {st.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-ink-muted mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div
                            className={`text-xs leading-snug ${
                              st.done ? 'text-ink-secondary line-through' : 'text-ink font-medium'
                            }`}
                          >
                            {st.title}
                          </div>
                          {st.done && st.completedBy && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400/90">
                              ثبت توسط {st.completedBy} ·{' '}
                              {formatJalaliDate(st.completedAtIso, 'short')}
                            </div>
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>

                {/* Add New Stage */}
                {selectedTask.stages.length < 12 && canModifySelectedTaskStages(selectedTask) && (
                  <form onSubmit={handleAddStage} className="flex gap-2 pt-2">
                    <input
                      value={newStageInput}
                      onChange={(e) => setNewStageInput(e.target.value)}
                      placeholder="افزودن مرحله جدید به چک‌لیست..."
                      className="flex-1 h-9 px-3 rounded-xl studio-input text-xs"
                    />
                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.96 }}
                      className="px-3.5 h-9 rounded-xl bg-accent-soft border border-accent-border hover:bg-accent hover:text-accent-ink text-xs font-semibold text-accent-text transition-colors cursor-pointer"
                    >
                      افزودن
                    </motion.button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-ink-muted text-center py-8">
              یک تسک را از جدول یا تایم‌لاین انتخاب کنید تا جزئیات و چک‌لیست آن نمایش داده شود.
            </p>
          )}
        </div>
      </div>

      {/* Create Task Modal */}
      <AnimatePresence>
        {showCreate && canCreate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setShowCreate(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl studio-surface rounded-2xl p-6 space-y-4 shadow-2xl my-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-ink">
                  تعریف وظیفه جدید متصل به تایم‌لاین و سطح دسترسی
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  aria-label="بستن"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleCreate} className="space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-xs text-ink-secondary mb-1">عنوان وظیفه *</label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="مثلاً آماده‌سازی ژنراتور سایلنت برای سکانس 01A"
                      className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">برچسب مایل‌استون</label>
                    <input
                      value={milestoneTag}
                      onChange={(e) => setMilestoneTag(e.target.value)}
                      placeholder="مثلاً قفل دکور / آفیش روز ۲"
                      className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-ink-secondary mb-1">توضیحات فنی</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full p-2.5 rounded-xl studio-input text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">سطح دسترسی (L1–L4)</label>
                    <select
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value as TaskVisibility)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input text-xs"
                    >
                      {creatableVisibilities.map((v) => (
                        <option key={v} value={v}>
                          {TASK_VISIBILITY_META[v].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">دپارتمان</label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value as DepartmentId)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input text-xs"
                    >
                      {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">مسئول انجام</label>
                    <select
                      value={assigneeMemberId}
                      onChange={(e) => setAssigneeMemberId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input text-xs"
                    >
                      {assignableCrew.map((c) => (
                        <option key={c.memberId} value={c.memberId}>
                          {c.name} ({c.roleLevel} · {c.jobTitle})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">فاز تولید</label>
                    <select
                      value={phase}
                      onChange={(e) => setPhase(e.target.value as ProductionPhase)}
                      className="w-full h-9 px-2 rounded-xl studio-input text-xs"
                    >
                      <option value="pre_production">پیش‌تولید</option>
                      <option value="production">فیلم‌برداری</option>
                      <option value="post_production">پست‌پروداکشن</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">اولویت</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                      className="w-full h-9 px-2 rounded-xl studio-input text-xs"
                    >
                      <option value="critical">بحرانی</option>
                      <option value="high">بالا</option>
                      <option value="medium">متوسط</option>
                      <option value="low">عادی</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">تاریخ شروع</label>
                    <input
                      type="date"
                      value={startDateIso}
                      onChange={(e) => setStartDateIso(e.target.value)}
                      className="w-full h-9 px-2 rounded-xl studio-input text-xs tabular-nums-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">تاریخ سررسید</label>
                    <input
                      type="date"
                      value={dueDateIso}
                      onChange={(e) => setDueDateIso(e.target.value)}
                      className="w-full h-9 px-2 rounded-xl studio-input text-xs tabular-nums-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">
                      اتصال به سکانس در Stripboard (تنظیم خودکار تاریخ و روز)
                    </label>
                    <select
                      value={selectedSceneId}
                      onChange={(e) => handleSceneSelectInModal(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input text-xs"
                    >
                      <option value="">بدون اتصال سکانس (تسک عمومی فاز)</option>
                      {scenes.map((sc) => (
                        <option key={sc.sceneId} value={sc.sceneId}>
                          سکانس {sc.sceneNumber} — {sc.title} (روز {toPersianDigits(sc.shootDay)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">
                      پیش‌نیاز (وابستگی به تسک دیگر)
                    </label>
                    <select
                      value={dependsOnTaskId}
                      onChange={(e) => setDependsOnTaskId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl studio-input text-xs"
                    >
                      <option value="">بدون پیش‌نیاز</option>
                      {tasks.map((t) => (
                        <option key={t.taskId} value={t.taskId}>
                          [{PHASE_LABELS[t.phase]}] {t.title.slice(0, 48)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-ink-secondary mb-1">
                    مراحل تکمیل (هر خط یک مرحله — حداکثر ۱۲ مرحله)
                  </label>
                  <textarea
                    rows={3}
                    value={stagesText}
                    onChange={(e) => setStagesText(e.target.value)}
                    className="w-full p-2.5 rounded-xl studio-input text-xs leading-relaxed"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="px-3.5 py-2 rounded-xl text-xs text-ink-secondary hover:text-ink hover:bg-surface-hover cursor-pointer"
                  >
                    انصراف
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'در حال ثبت...' : 'ایجاد تسک و ثبت در تایم‌لاین'}
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
