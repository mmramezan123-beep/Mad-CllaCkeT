import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  History,
  KeyRound,
  Plus,
  Save,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  AuditSeverity,
  CrewMember,
  CrewPrivate,
  CrewTimecard,
  DEPARTMENT_LABELS,
  DepartmentId,
  ProductionTask,
  ROLE_LABELS,
  RoleLevel,
  UserAccount,
} from '../types/clacket';
import { computeTimecardMetrics, RBAC_ACCESS_MATRIX } from '../domain/productionEngines';
import { downloadCsvFile } from '../utils/exportFiles';
import { formatJalaliDate, formatJalaliTime, formatToman, toPersianDigits } from '../utils/jalali';
import { useWorkspace } from '../context/WorkspaceContext';

interface CrewPerformanceProps {
  effectiveRole: RoleLevel;
  effectiveDept: DepartmentId;
  crew: CrewMember[];
  users?: UserAccount[];
  crewPrivateMap: Record<string, CrewPrivate>;
  tasks?: ProductionTask[];
  timecards?: CrewTimecard[];
  auditLogs?: AuditLogEntry[];
  onUpdateCrewMember: (
    memberId: string,
    patch: Partial<Pick<CrewMember, 'roleLevel' | 'department' | 'status'>>
  ) => Promise<void>;
  onDeleteCrewMember?: (memberId: string) => Promise<void>;
  onCreateCrewMember?: (payload: {
    name: string;
    jobTitle: string;
    roleLevel: RoleLevel;
    department: DepartmentId;
    status: CrewMember['status'];
    dailyRateToman?: number;
    phone?: string;
  }) => Promise<void>;
  onCreateTimecard?: (
    payload: Omit<
      CrewTimecard,
      'timecardId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onUpdateTimecardStatus?: (
    timecardId: string,
    status: CrewTimecard['status']
  ) => Promise<void>;
  onDeleteTimecard?: (timecardId: string) => Promise<void>;
  onUpdateUserRbac?: (
    uid: string,
    patch: {
      roleLevel: RoleLevel;
      department: DepartmentId;
      crewMemberId?: string;
      previousCrewMemberId?: string;
      subLeadFlag?: boolean;
    }
  ) => Promise<void>;
}

const TIMECARD_STATUS_LABELS: Record<CrewTimecard['status'], { label: string; cls: string }> = {
  draft: {
    label: 'پیش‌نویس',
    cls: 'border-slate-500/40 bg-slate-500/12 text-slate-400',
  },
  submitted: {
    label: 'ثبت‌شده (در انتظار تایید)',
    cls: 'border-amber-500/40 bg-amber-500/12 text-amber-400',
  },
  approved: {
    label: 'تاییدشده',
    cls: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400',
  },
};

export const CrewPerformanceView: React.FC<CrewPerformanceProps> = ({
  effectiveRole,
  effectiveDept,
  crew,
  users = [],
  crewPrivateMap,
  tasks = [],
  timecards = [],
  auditLogs = [],
  onUpdateCrewMember,
  onDeleteCrewMember,
  onCreateCrewMember,
  onCreateTimecard,
  onUpdateTimecardStatus,
  onDeleteTimecard,
  onUpdateUserRbac,
}) => {
  const { chartTheme } = useWorkspace();
  const [subTab, setSubTab] = useState<'roster' | 'timecards' | 'rbac' | 'audit'>('roster');
  const [rbacDrafts, setRbacDrafts] = useState<
    Record<string, { roleLevel: RoleLevel; department: DepartmentId; crewMemberId: string }>
  >({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<'all' | RoleLevel>('all');
  const [deptFilter, setDeptFilter] = useState<'all' | DepartmentId>(
    effectiveRole === 'L2' ? effectiveDept : 'all'
  );
  const [search, setSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSeverity, setAuditSeverity] = useState<'all' | AuditSeverity>('all');
  const [confirmDeleteCrewId, setConfirmDeleteCrewId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add Member Modal State (L1)
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newJobTitle, setNewJobTitle] = useState('');
  const [newRoleLevel, setNewRoleLevel] = useState<RoleLevel>('L3');
  const [newDept, setNewDept] = useState<DepartmentId>('cinematography');
  const [newDailyRate, setNewDailyRate] = useState(12_000_000);
  const [newPhone, setNewPhone] = useState('');
  const [savingMember, setSavingMember] = useState(false);

  // Timecard Form State
  const [tcMemberId, setTcMemberId] = useState(crew[0]?.memberId ?? '');
  const [tcShootDay, setTcShootDay] = useState(1);
  const [tcDateIso, setTcDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [tcCallIn, setTcCallIn] = useState('07:00');
  const [tcMealOut, setTcMealOut] = useState('13:00');
  const [tcMealIn, setTcMealIn] = useState('13:45');
  const [tcWrapOut, setTcWrapOut] = useState('19:30');
  const [tcNotes, setTcNotes] = useState('');
  const [savingTc, setSavingTc] = useState(false);

  const isL1 = effectiveRole === 'L1';
  const canApproveTc = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canLogTc = effectiveRole === 'L1' || effectiveRole === 'L2' || effectiveRole === 'L3';

  const scopedCrew = useMemo(() => {
    return crew.filter((c) => {
      if (effectiveRole === 'L2' && c.department !== effectiveDept && c.roleLevel !== 'L4') {
        return false;
      }
      if (levelFilter !== 'all' && c.roleLevel !== levelFilter) return false;
      if (deptFilter !== 'all' && c.department !== deptFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!c.name.toLowerCase().includes(q) && !c.jobTitle.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [crew, effectiveRole, effectiveDept, levelFilter, deptFilter, search]);

  // Compute real live task/timecard counts per member
  const memberLiveMetrics = useMemo(() => {
    const map: Record<string, { liveTasksDone: number; totalOtHours: number }> = {};
    for (const m of crew) {
      map[m.memberId] = { liveTasksDone: 0, totalOtHours: 0 };
    }
    for (const t of tasks) {
      if (t.status === 'approved') {
        const matched = crew.find((c) => c.name === t.assigneeName);
        if (matched) map[matched.memberId].liveTasksDone += 1;
      }
    }
    for (const tc of timecards) {
      if (map[tc.memberId]) {
        map[tc.memberId].totalOtHours += tc.overtimeHours;
      }
    }
    return map;
  }, [crew, tasks, timecards]);

  const deptSummaryChart = useMemo(() => {
    const groups: Record<string, { name: string; تعداد: number; sumRate: number }> = {};
    for (const m of scopedCrew) {
      if (!groups[m.department]) {
        groups[m.department] = {
          name: DEPARTMENT_LABELS[m.department].replace('دپارتمان ', ''),
          تعداد: 0,
          sumRate: 0,
        };
      }
      groups[m.department].تعداد += 1;
      groups[m.department].sumRate += m.onTimeRate;
    }
    return Object.values(groups).map((g) => ({
      name: g.name,
      میانگین_عملکرد: Math.round(g.sumRate / Math.max(1, g.تعداد)),
    }));
  }, [scopedCrew]);

  const roleCounts = useMemo(
    () => ({
      L1: crew.filter((c) => c.roleLevel === 'L1').length,
      L2: crew.filter((c) => c.roleLevel === 'L2').length,
      L3: crew.filter((c) => c.roleLevel === 'L3').length,
      L4: crew.filter((c) => c.roleLevel === 'L4').length,
    }),
    [crew]
  );

  // Live preview of the timecard being entered
  const liveTcPreview = useMemo(() => {
    const priv = crewPrivateMap[tcMemberId];
    return computeTimecardMetrics(
      tcCallIn,
      tcMealOut,
      tcMealIn,
      tcWrapOut,
      priv?.dailyRateToman ?? 0
    );
  }, [tcCallIn, tcMealOut, tcMealIn, tcWrapOut, tcMemberId, crewPrivateMap]);

  const handleCreateMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateCrewMember || !newName.trim() || !newJobTitle.trim()) return;
    setSavingMember(true);
    try {
      await onCreateCrewMember({
        name: newName.trim(),
        jobTitle: newJobTitle.trim(),
        roleLevel: newRoleLevel,
        department: newDept,
        status: 'active',
        dailyRateToman: isL1 ? Math.max(0, Number(newDailyRate) || 0) : undefined,
        phone: newPhone.trim() || undefined,
      });
      setNewName('');
      setNewJobTitle('');
      setNewPhone('');
      setAddMemberOpen(false);
      setToast('عضو جدید با موفقیت به فهرست عوامل پروژه اضافه شد.');
    } finally {
      setSavingMember(false);
    }
  };

  const handleCreateTimecardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateTimecard) return;
    const member = crew.find((c) => c.memberId === tcMemberId) ?? crew[0];
    if (!member) return;
    setSavingTc(true);
    try {
      await onCreateTimecard({
        memberId: member.memberId,
        crewName: member.name,
        department: member.department,
        shootDay: tcShootDay,
        dateIso: tcDateIso,
        callIn: tcCallIn,
        mealOut: tcMealOut,
        mealIn: tcMealIn,
        wrapOut: tcWrapOut,
        regularHours: liveTcPreview.regularHours,
        overtimeHours: liveTcPreview.overtimeHours,
        mealPenaltyCount: liveTcPreview.mealPenaltyCount,
        status: 'submitted',
        notes: tcNotes.trim(),
      });
      setTcNotes('');
      setToast(`تایم‌کارت روز ${toPersianDigits(tcShootDay)} برای ${member.name} ثبت شد.`);
    } finally {
      setSavingTc(false);
    }
  };

  const handleExportTimecardsCsv = () => {
    downloadCsvFile(
      'clacket-crew-timecards.csv',
      [
        'نام عضو',
        'دپارتمان',
        'روز فیلم‌برداری',
        'تاریخ',
        'ورود (Call-In)',
        'شروع ناهار',
        'پایان ناهار',
        'پایان کار (Wrap)',
        'ساعت عادی',
        'اضافه‌کاری',
        'جریمه تاخیر غذا',
        'وضعیت',
        ...(isL1 ? ['برآورد پرداخت (تومان)'] : []),
      ],
      timecards.map((tc) => {
        const priv = crewPrivateMap[tc.memberId];
        const calc = computeTimecardMetrics(
          tc.callIn,
          tc.mealOut,
          tc.mealIn,
          tc.wrapOut,
          priv?.dailyRateToman ?? 0
        );
        return [
          tc.crewName,
          DEPARTMENT_LABELS[tc.department],
          tc.shootDay,
          tc.dateIso,
          tc.callIn,
          tc.mealOut,
          tc.mealIn,
          tc.wrapOut,
          tc.regularHours,
          tc.overtimeHours,
          tc.mealPenaltyCount > 0 ? `بله (${tc.mealPenaltyCount} جریمه)` : 'خیر',
          TIMECARD_STATUS_LABELS[tc.status].label,
          ...(isL1 ? [calc.estimatedPayToman] : []),
        ];
      })
    );
    setToast('جدول تایم‌کارت‌ها و اضافه‌کاری با فرمت CSV اکسل دانلود شد.');
  };

  return (
    <div className="studio-stack">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">
            عوامل، دسترسی‌ها و تایم‌کارت روزانه ({toPersianDigits(crew.length)} نفر)
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            {isL1
              ? 'مدیریت کامل عوامل L1 تا L4، ثبت عضو جدید، کنترل نرخ روزانه و محاسبه خودکار اضافه‌کاری و جریمه تاخیر غذا'
              : `پایش عوامل و تایم‌کارت اعضای ${DEPARTMENT_LABELS[effectiveDept]}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-Tab Switcher */}
          <div className="flex items-center p-1 studio-surface rounded-xl">
            {(
              [
                { id: 'roster', label: `عوامل (${toPersianDigits(crew.length)})` },
                { id: 'timecards', label: `تایم‌کارت و اضافه‌کاری (${toPersianDigits(timecards.length)})` },
                ...(isL1
                  ? [
                      {
                        id: 'rbac' as const,
                        label: `سطوح دسترسی L1–L4 (${toPersianDigits(users.length)})`,
                      },
                      {
                        id: 'audit' as const,
                        label: `تاریخچه ممیزی (${toPersianDigits(auditLogs.length)})`,
                      },
                    ]
                  : []),
              ] as const
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                    active ? 'text-accent-ink' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="crewSubTab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-accent"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {isL1 && onCreateCrewMember && (
            <button
              type="button"
              onClick={() => setAddMemberOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              افزودن عضو جدید
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'roster' ? (
        <>
          {/* Role Hierarchy Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {(['L1', 'L2', 'L3', 'L4'] as RoleLevel[]).map((lvl) => {
              const active = levelFilter === lvl;
              return (
                <motion.button
                  key={lvl}
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => setLevelFilter((prev) => (prev === lvl ? 'all' : lvl))}
                  className={`text-right rounded-2xl p-4 border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-accent-soft border-accent-border'
                      : 'studio-surface hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-accent-text tabular-nums-mono">{lvl}</span>
                    <span className="text-sm font-bold text-ink tabular-nums-mono">
                      {toPersianDigits(roleCounts[lvl])} نفر
                    </span>
                  </div>
                  <div className="font-display text-xs font-bold text-ink">{ROLE_LABELS[lvl].title}</div>
                  <p className="text-[11px] text-ink-secondary leading-relaxed line-clamp-2">
                    {ROLE_LABELS[lvl].desc}
                  </p>
                </motion.button>
              );
            })}
          </div>

          {/* Performance Chart */}
          <div className="studio-surface studio-card-pad rounded-2xl space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-bold text-ink">
                میانگین نرخ تحویل به‌موقع دپارتمان‌ها
              </span>
              <span className="text-ink-muted tabular-nums-mono">
                جامعه آماری: {toPersianDigits(scopedCrew.length)} عضو
              </span>
            </div>
            <div className="h-52 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptSummaryChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} />
                  <XAxis dataKey="name" stroke={chartTheme.axisStroke} fontSize={11} />
                  <YAxis domain={[0, 100]} stroke={chartTheme.axisStroke} fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartTheme.tooltipBg,
                      border: `1px solid ${chartTheme.tooltipBorder}`,
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: chartTheme.tooltipText,
                    }}
                  />
                  <Bar dataKey="میانگین_عملکرد" fill={chartTheme.accentHex} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* High-Density Crew Table */}
          <div className="studio-surface rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-ink-muted absolute right-3 top-2.5 pointer-events-none" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="جستجوی نام یا سمت عضو..."
                  className="w-full h-9 pr-9 pl-3 rounded-xl studio-input text-xs"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-ink-secondary">
                {isL1 && (
                  <select
                    aria-label="فیلتر دپارتمان"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value as 'all' | DepartmentId)}
                    className="h-9 px-3 rounded-xl studio-input text-xs"
                  >
                    <option value="all">همه دپارتمان‌ها</option>
                    {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                )}
                <span className="inline-flex items-center gap-1 tabular-nums-mono text-ink-muted">
                  <Users className="w-3.5 h-3.5" /> {toPersianDigits(scopedCrew.length)} نفر
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-line text-[11px] text-ink-muted">
                    <th className="py-3 px-4 font-medium">نام و سمت</th>
                    <th className="py-3 px-3 font-medium">سطح</th>
                    <th className="py-3 px-3 font-medium">دپارتمان</th>
                    <th className="py-3 px-3 font-medium">تسک‌های تکمیل‌شده</th>
                    <th className="py-3 px-3 font-medium">اضافه‌کاری ثبت‌شده</th>
                    <th className="py-3 px-3 font-medium">تحویل به‌موقع</th>
                    {isL1 && <th className="py-3 px-3 font-medium">دستمزد روزانه (L1)</th>}
                    <th className="py-3 px-4 font-medium">وضعیت حضور</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-xs">
                  {scopedCrew.map((m) => {
                    const live = memberLiveMetrics[m.memberId];
                    const totalDone = m.tasksCompleted + (live?.liveTasksDone ?? 0);
                    const priv = crewPrivateMap[m.memberId];

                    return (
                      <tr key={m.memberId} className="hover:bg-surface-hover h-11 transition-colors">
                        <td className="py-2 px-4">
                          <div className="font-medium text-ink">{m.name}</div>
                          <div className="text-[11px] text-ink-muted">{m.jobTitle}</div>
                        </td>
                        <td className="py-2 px-3">
                          {isL1 ? (
                            <select
                              aria-label={`سطح دسترسی ${m.name}`}
                              value={m.roleLevel}
                              onChange={(e) =>
                                onUpdateCrewMember(m.memberId, {
                                  roleLevel: e.target.value as RoleLevel,
                                })
                              }
                              className="h-7 px-2 rounded-lg studio-input text-accent-text tabular-nums-mono text-xs font-semibold"
                            >
                              <option value="L1">L1</option>
                              <option value="L2">L2</option>
                              <option value="L3">L3</option>
                              <option value="L4">L4</option>
                            </select>
                          ) : (
                            <span className="tabular-nums-mono text-accent-text font-semibold">
                              {m.roleLevel}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-ink-secondary whitespace-nowrap">
                          {DEPARTMENT_LABELS[m.department]}
                        </td>
                        <td className="py-2 px-3 tabular-nums-mono text-ink">
                          {toPersianDigits(totalDone)}
                        </td>
                        <td className="py-2 px-3 tabular-nums-mono text-ink-secondary">
                          {live?.totalOtHours
                            ? `${toPersianDigits(Number(live.totalOtHours.toFixed(1)))} ساعت`
                            : '۰ ساعت'}
                        </td>
                        <td className="py-2 px-3 tabular-nums-mono font-medium">
                          <span
                            className={
                              m.onTimeRate >= 90
                                ? 'text-emerald-500'
                                : m.onTimeRate >= 85
                                ? 'text-amber-500'
                                : 'text-rose-500'
                            }
                          >
                            {toPersianDigits(m.onTimeRate)}٪
                          </span>
                        </td>
                        {isL1 && (
                          <td className="py-2 px-3 tabular-nums-mono text-ink whitespace-nowrap">
                            {priv ? (
                              <span className="inline-flex items-center gap-1">
                                <Shield className="w-3 h-3 text-accent-text" />
                                {formatToman(priv.dailyRateToman, true)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        )}
                        <td className="py-2 px-4">
                          <div className="flex items-center justify-between gap-2">
                            {isL1 ? (
                              <select
                                aria-label={`وضعیت ${m.name}`}
                                value={m.status}
                                onChange={(e) =>
                                  onUpdateCrewMember(m.memberId, {
                                    status: e.target.value as CrewMember['status'],
                                  })
                                }
                                className="h-7 px-2 rounded-lg studio-input text-[11px]"
                              >
                                <option value="on_set">حاضر سر صحنه</option>
                                <option value="active">فعال (استودیو/تدارکات)</option>
                                <option value="off_duty">استراحت</option>
                              </select>
                            ) : (
                              <span className="text-[11px] text-ink-secondary">
                                {m.status === 'on_set'
                                  ? 'حاضر سر صحنه'
                                  : m.status === 'active'
                                  ? 'فعال'
                                  : 'استراحت'}
                              </span>
                            )}
                            {isL1 && onDeleteCrewMember && (
                              confirmDeleteCrewId === m.memberId ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteCrewMember(m.memberId);
                                    setConfirmDeleteCrewId(null);
                                    setToast(`عضو «${m.name}» حذف شد.`);
                                  }}
                                  className="rounded-lg bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                                >
                                  حذف؟
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCrewId(m.memberId)}
                                  title="حذف عضو"
                                  className="p-1 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : subTab === 'timecards' ? (
        /* DIGITAL TIMECARDS & OVERTIME TAB */
        <div className="space-y-5">
          {canLogTc && onCreateTimecard && (
            <form
              onSubmit={handleCreateTimecardSubmit}
              className="studio-surface studio-card-pad rounded-2xl space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-ink">
                  <Clock className="w-4 h-4 text-accent-text" />
                  <span>ثبت تایم‌کارت دیجیتال روزانه (استاندارد ۱۲ ساعت + جریمه تاخیر غذا)</span>
                </div>
                <button
                  type="button"
                  onClick={handleExportTimecardsCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-accent-text" />
                  خروجی اکسل CSV
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div className="col-span-2">
                  <label className="block text-ink-secondary mb-1">عضو تیم</label>
                  <select
                    value={tcMemberId}
                    onChange={(e) => setTcMemberId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl studio-input"
                  >
                    {crew.map((c) => (
                      <option key={c.memberId} value={c.memberId}>
                        {c.name} ({c.jobTitle})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">روز فیلم‌برداری</label>
                  <input
                    type="number"
                    min={1}
                    value={tcShootDay}
                    onChange={(e) => setTcShootDay(Number(e.target.value) || 1)}
                    className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">ورود (Call-In)</label>
                  <input
                    type="time"
                    value={tcCallIn}
                    onChange={(e) => setTcCallIn(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">شروع ناهار</label>
                  <input
                    type="time"
                    value={tcMealOut}
                    onChange={(e) => setTcMealOut(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">پایان ناهار</label>
                  <input
                    type="time"
                    value={tcMealIn}
                    onChange={(e) => setTcMealIn(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">پایان (Wrap-Out)</label>
                  <input
                    type="time"
                    value={tcWrapOut}
                    onChange={(e) => setTcWrapOut(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
              </div>

              {/* Live Calculated Preview Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-elevated/40 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-4 tabular-nums-mono">
                  <span>
                    ساعت عادی:{' '}
                    <strong className="text-ink">{toPersianDigits(liveTcPreview.regularHours)}h</strong>
                  </span>
                  <span>
                    اضافه‌کاری (۱.۵×):{' '}
                    <strong
                      className={
                        liveTcPreview.overtimeHours > 0 ? 'text-amber-400' : 'text-emerald-400'
                      }
                    >
                      {toPersianDigits(liveTcPreview.overtimeHours)}h
                    </strong>
                  </span>
                  {liveTcPreview.mealPenaltyCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-rose-400 font-bold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      هشدار جریمه تاخیر غذا ({toPersianDigits(liveTcPreview.mealPenaltyCount)} مورد)
                    </span>
                  )}
                  {isL1 && liveTcPreview.estimatedPayToman > 0 && (
                    <span className="text-accent-text font-bold">
                      برآورد روز: {formatToman(liveTcPreview.estimatedPayToman, true)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={tcNotes}
                    onChange={(e) => setTcNotes(e.target.value)}
                    placeholder="یادداشت (اختیاری)"
                    className="h-8 px-2.5 rounded-lg studio-input text-xs w-44"
                  />
                  <button
                    type="submit"
                    disabled={savingTc}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent hover:bg-accent-hover px-4 py-1.5 text-xs font-bold text-accent-ink cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    ثبت تایم‌کارت
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Timecards Ledger Table */}
          <div className="studio-surface rounded-2xl overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-line text-[11px] text-ink-muted">
                  <th className="py-3 px-4 font-medium">نام و دپارتمان</th>
                  <th className="py-3 px-3 font-medium">روز / تاریخ</th>
                  <th className="py-3 px-3 font-medium">بازه حضور (Call → Wrap)</th>
                  <th className="py-3 px-3 font-medium">عادی / اضافه‌کاری</th>
                  <th className="py-3 px-3 font-medium">جریمه غذا</th>
                  {isL1 && <th className="py-3 px-3 font-medium">برآورد دستمزد + OT (L1)</th>}
                  <th className="py-3 px-3 font-medium">وضعیت تایید</th>
                  {isL1 && <th className="py-3 px-4 font-medium text-left">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs">
                {timecards.map((tc) => {
                  const priv = crewPrivateMap[tc.memberId];
                  const calc = computeTimecardMetrics(
                    tc.callIn,
                    tc.mealOut,
                    tc.mealIn,
                    tc.wrapOut,
                    priv?.dailyRateToman ?? 0
                  );
                  return (
                    <tr key={tc.timecardId} className="hover:bg-surface-hover transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink">{tc.crewName}</div>
                        <div className="text-[11px] text-ink-muted">
                          {DEPARTMENT_LABELS[tc.department]}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums-mono whitespace-nowrap">
                        <div className="font-semibold text-ink">روز {toPersianDigits(tc.shootDay)}</div>
                        <div className="text-[11px] text-ink-muted">
                          {formatJalaliDate(tc.dateIso, 'short')}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums-mono text-ink-secondary whitespace-nowrap">
                        {tc.callIn} ← {tc.wrapOut}
                        <div className="text-[10px] text-ink-muted">
                          ناهار: {tc.mealOut} تا {tc.mealIn}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums-mono whitespace-nowrap">
                        <span className="text-ink">{toPersianDigits(tc.regularHours)}h</span>
                        <span className="mx-1 text-ink-muted">/</span>
                        <span
                          className={
                            tc.overtimeHours > 0 ? 'font-bold text-amber-400' : 'text-ink-muted'
                          }
                        >
                          +{toPersianDigits(tc.overtimeHours)}h OT
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {tc.mealPenaltyCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" /> {toPersianDigits(tc.mealPenaltyCount)} مورد
                          </span>
                        ) : (
                          <span className="text-emerald-500">ندارد</span>
                        )}
                      </td>
                      {isL1 && (
                        <td className="py-3 px-3 tabular-nums-mono font-semibold text-accent-text whitespace-nowrap">
                          {calc.estimatedPayToman > 0
                            ? formatToman(calc.estimatedPayToman, true)
                            : '—'}
                        </td>
                      )}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {canApproveTc && onUpdateTimecardStatus ? (
                          <select
                            aria-label={`وضعیت تایم‌کارت ${tc.crewName}`}
                            value={tc.status}
                            onChange={(e) =>
                              onUpdateTimecardStatus(
                                tc.timecardId,
                                e.target.value as CrewTimecard['status']
                              )
                            }
                            className={`h-7 px-2 rounded-lg border text-[11px] font-bold focus:outline-none ${TIMECARD_STATUS_LABELS[tc.status].cls}`}
                          >
                            <option value="draft">پیش‌نویس</option>
                            <option value="submitted">در انتظار تایید</option>
                            <option value="approved">تاییدشده</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${TIMECARD_STATUS_LABELS[tc.status].cls}`}
                          >
                            {TIMECARD_STATUS_LABELS[tc.status].label}
                          </span>
                        )}
                      </td>
                      {isL1 && onDeleteTimecard && (
                        <td className="py-3 px-4 text-left">
                          <button
                            type="button"
                            onClick={() => onDeleteTimecard(tc.timecardId)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {subTab === 'rbac' && isL1 && (
        <div className="space-y-5">
          {/* Live Firebase Users RBAC Assignment Console */}
          <div className="studio-surface rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-accent-text" />
                <div>
                  <h2 className="font-display text-sm font-bold text-ink">
                    مدیریت حساب‌های کاربری احراز هویت‌شده (مجموعه users در Firestore)
                  </h2>
                  <p className="text-[11px] text-ink-secondary mt-0.5">
                    هر کاربر جدید به‌صورت خودکار با سطح L4 وارد می‌شود؛ از این جدول می‌توانید سطح دسترسی واقعی (L1–L4)، دپارتمان و اتصال به پرونده عضو تیم را تغییر دهید.
                  </p>
                </div>
              </div>
              <span className="text-xs text-ink-muted tabular-nums-mono">
                {toPersianDigits(users.length)} حساب ثبت‌شده
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-line text-[11px] text-ink-muted">
                    <th className="py-3 px-4 font-medium">نام حساب و شناسه UID</th>
                    <th className="py-3 px-3 font-medium">سطح دسترسی (RBAC)</th>
                    <th className="py-3 px-3 font-medium">دپارتمان مجاز</th>
                    <th className="py-3 px-3 font-medium">اتصال به پرونده عضو (crewMemberId)</th>
                    <th className="py-3 px-4 font-medium text-left">ذخیره تغییرات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-xs">
                  {users.map((u) => {
                    const draft = rbacDrafts[u.uid] ?? {
                      roleLevel: u.roleLevel,
                      department: u.department,
                      crewMemberId: u.crewMemberId ?? '',
                    };
                    const dirty =
                      draft.roleLevel !== u.roleLevel ||
                      draft.department !== u.department ||
                      draft.crewMemberId !== (u.crewMemberId ?? '');

                    return (
                      <tr key={u.uid} className="hover:bg-surface-hover transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-ink">{u.displayName}</div>
                          <div className="text-[10px] text-ink-muted font-mono truncate max-w-[200px]">
                            {u.uid}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            aria-label={`سطح کاربری ${u.displayName}`}
                            value={draft.roleLevel}
                            onChange={(e) =>
                              setRbacDrafts((prev) => ({
                                ...prev,
                                [u.uid]: {
                                  ...draft,
                                  roleLevel: e.target.value as RoleLevel,
                                },
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg studio-input text-xs font-semibold text-accent-text tabular-nums-mono"
                          >
                            <option value="L1">L1 — فرماندهی ارشد</option>
                            <option value="L2">L2 — مدیر دپارتمان</option>
                            <option value="L3">L3 — پشتیبانی و دستیار</option>
                            <option value="L4">L4 — عوامل صحنه</option>
                          </select>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            aria-label={`دپارتمان کاربری ${u.displayName}`}
                            value={draft.department}
                            onChange={(e) =>
                              setRbacDrafts((prev) => ({
                                ...prev,
                                [u.uid]: {
                                  ...draft,
                                  department: e.target.value as DepartmentId,
                                },
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg studio-input text-xs"
                          >
                            {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            aria-label={`پرونده عضو ${u.displayName}`}
                            value={draft.crewMemberId}
                            onChange={(e) =>
                              setRbacDrafts((prev) => ({
                                ...prev,
                                [u.uid]: {
                                  ...draft,
                                  crewMemberId: e.target.value,
                                },
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg studio-input text-xs max-w-[220px]"
                          >
                            <option value="">بدون اتصال به لیست عوامل</option>
                            {crew.map((c) => (
                              <option key={c.memberId} value={c.memberId}>
                                {c.name} ({c.roleLevel} · {c.jobTitle})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-left">
                          <button
                            type="button"
                            disabled={!dirty || savingUid === u.uid || !onUpdateUserRbac}
                            onClick={async () => {
                              if (!onUpdateUserRbac) return;
                              setSavingUid(u.uid);
                              try {
                                await onUpdateUserRbac(u.uid, {
                                  roleLevel: draft.roleLevel,
                                  department: draft.department,
                                  crewMemberId: draft.crewMemberId,
                                  previousCrewMemberId: u.crewMemberId ?? '',
                                });
                                setRbacDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[u.uid];
                                  return next;
                                });
                                setToast(
                                  `سطح دسترسی ${u.displayName} به ${draft.roleLevel} به‌روزرسانی و در Firestore ذخیره شد.`
                                );
                              } finally {
                                setSavingUid(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingUid === u.uid ? 'ذخیره...' : 'اعمال سطح'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-muted">
                        حساب کاربری ثبت‌شده‌ای یافت نشد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Authoritative L1-L4 Database Isolation Matrix */}
          <div className="studio-surface rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-line flex items-center gap-2">
              <Shield className="w-4 h-4 text-accent-text" />
              <div>
                <h2 className="font-display text-sm font-bold text-ink">
                  ماتریس سطوح دسترسی دیتابیس (اعمال‌شده در Firestore Security Rules)
                </h2>
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  ساختار ایزوله‌سازی داده‌ها در سطح سرور برای جلوگیری از نشت کوئری (List Leakage) و ارتقای غیرمجاز نقش‌ها
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-line text-[11px] text-ink-muted">
                    <th className="py-3 px-4 font-medium">مجموعه دیتابیس (Collection)</th>
                    <th className="py-3 px-3 font-medium">کلید ایزوله‌سازی</th>
                    <th className="py-3 px-3 font-medium text-accent-text">L1 فرماندهی</th>
                    <th className="py-3 px-3 font-medium">L2 مدیر دپارتمان</th>
                    <th className="py-3 px-3 font-medium">L3 پشتیبانی/دستیار</th>
                    <th className="py-3 px-3 font-medium">L4 عوامل صحنه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-xs">
                  {RBAC_ACCESS_MATRIX.map((row) => (
                    <tr key={row.collection} className="hover:bg-surface-hover transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink">{row.labelFa}</div>
                        <div className="text-[10px] font-mono text-ink-muted">{row.collection}</div>
                      </td>
                      <td className="py-3 px-3 text-[11px] font-mono text-ink-secondary">
                        {row.isolationKey}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        {row.L1}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-ink-secondary">{row.L2}</td>
                      <td className="py-3 px-3 text-[11px] text-ink-secondary">{row.L3}</td>
                      <td className="py-3 px-3 text-[11px] text-ink-muted">{row.L4}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'audit' && isL1 && (
        <div className="studio-surface rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-accent-text" />
              <div>
                <h2 className="font-display text-sm font-bold text-ink">
                  تاریخچه ممیزی تغییرناپذیر (Immutable Audit Log — سطح L1)
                </h2>
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  ثبت خودکار و غیرقابل ویرایش تغییرات حساس RBAC، بودجه، کال‌شیت، پروژه و حذف رکوردها در Firestore
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="جستجوی کاربر، عملیات یا رکورد..."
                  className="h-8 pr-8 pl-3 rounded-xl studio-input text-xs w-52"
                />
              </div>
              <select
                aria-label="فیلتر اهمیت ممیزی"
                value={auditSeverity}
                onChange={(e) => setAuditSeverity(e.target.value as 'all' | AuditSeverity)}
                className="h-8 px-2.5 rounded-xl studio-input text-xs"
              >
                <option value="all">همه سطوح اهمیت</option>
                <option value="info">اطلاع‌رسانی (Info)</option>
                <option value="warning">هشدار (Warning)</option>
                <option value="critical">حساس / بحرانی (Critical)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-line text-[11px] text-ink-muted">
                  <th className="py-3 px-4 font-medium">زمان ثبت</th>
                  <th className="py-3 px-3 font-medium">عامل (کاربر و نقش)</th>
                  <th className="py-3 px-3 font-medium">عملیات / ماژول</th>
                  <th className="py-3 px-3 font-medium">شرح جزئیات</th>
                  <th className="py-3 px-4 font-medium">سطح</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs">
                {auditLogs
                  .filter((log) => {
                    if (auditSeverity !== 'all' && log.severity !== auditSeverity) return false;
                    const q = auditSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      log.actorName.toLowerCase().includes(q) ||
                      log.action.toLowerCase().includes(q) ||
                      log.entityType.toLowerCase().includes(q) ||
                      log.summary.toLowerCase().includes(q)
                    );
                  })
                  .map((log) => {
                    const sevCls =
                      log.severity === 'critical'
                        ? 'border-rose-500/40 bg-rose-500/12 text-rose-400'
                        : log.severity === 'warning'
                        ? 'border-amber-500/40 bg-amber-500/12 text-amber-400'
                        : 'border-sky-500/40 bg-sky-500/12 text-sky-400';
                    const dt = log.createdAt ? log.createdAt.toDate() : null;
                    return (
                      <tr key={log.logId} className="hover:bg-surface-hover transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums-mono text-[11px] text-ink-secondary">
                          {dt ? `${formatJalaliDate(dt, 'short')} · ${formatJalaliTime(dt)}` : 'اکنون'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-semibold text-ink">{log.actorName}</div>
                          <div className="text-[10px] font-mono text-accent-text">{log.actorRole}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-mono text-[11px] text-ink">{log.action}</div>
                          <div className="text-[10px] text-ink-muted font-mono">{log.entityType}</div>
                        </td>
                        <td className="py-3 px-3 text-ink-secondary max-w-md">{log.summary}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex rounded-lg border px-2 py-0.5 text-[10px] font-bold ${sevCls}`}>
                            {log.severity === 'critical'
                              ? 'حساس'
                              : log.severity === 'warning'
                              ? 'هشدار'
                              : 'عادی'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-ink-muted">
                      هنوز رویداد ممیزی برای این پروژه ثبت نشده است. با انجام عملیات حساس (تغییر RBAC، بودجه، کال‌شیت یا حذف رکورد) گزارش‌ها به‌صورت خودکار ثبت می‌شوند.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* L1 Crew Onboarding Modal */}
      {addMemberOpen && isL1 && onCreateCrewMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-line studio-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-sm font-black text-ink">افزودن عضو جدید به تیم تولید</h3>
              <button
                type="button"
                onClick={() => setAddMemberOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMemberSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-ink-secondary mb-1">نام و نام خانوادگی *</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثلاً: کیانوش رضایی"
                  className="w-full h-9 px-3 rounded-xl studio-input"
                />
              </div>
              <div>
                <label className="block text-ink-secondary mb-1">سمت تخصصی *</label>
                <input
                  required
                  value={newJobTitle}
                  onChange={(e) => setNewJobTitle(e.target.value)}
                  placeholder="مثلاً: فوکوس‌پولر دوربین A (1st AC)"
                  className="w-full h-9 px-3 rounded-xl studio-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-ink-secondary mb-1">سطح دسترسی</label>
                  <select
                    value={newRoleLevel}
                    onChange={(e) => setNewRoleLevel(e.target.value as RoleLevel)}
                    className="w-full h-9 px-2.5 rounded-xl studio-input"
                  >
                    <option value="L1">L1 — فرماندهی</option>
                    <option value="L2">L2 — سرپرست</option>
                    <option value="L3">L3 — متخصص</option>
                    <option value="L4">L4 — دستیار/تدارکات</option>
                  </select>
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">دپارتمان</label>
                  <select
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value as DepartmentId)}
                    className="w-full h-9 px-2.5 rounded-xl studio-input"
                  >
                    {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-ink-secondary mb-1">نرخ روزانه (تومان — L1)</label>
                  <input
                    type="number"
                    min={0}
                    value={newDailyRate}
                    onChange={(e) => setNewDailyRate(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">شماره تماس (محرمانه L1)</label>
                  <input
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="0912..."
                    className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setAddMemberOpen(false)}
                  className="px-4 py-2 rounded-xl border border-line text-ink-secondary cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="px-5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingMember ? 'در حال ثبت...' : 'افزودن به عوامل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
