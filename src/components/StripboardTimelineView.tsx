import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  FilePlus2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AvailabilityBlock,
  CallSheet,
  DEPARTMENT_LABELS,
  DepartmentId,
  ExtraPerson,
  PHASE_LABELS,
  ProductionLocation,
  ProductionPhase,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import {
  computeTurnaroundAlerts,
  detectScheduleConflicts,
} from '../domain/productionEngines';
import { downloadCsvFile } from '../utils/exportFiles';
import {
  addDaysIso,
  formatJalaliDate,
  formatScriptEighths,
  toPersianDigits,
} from '../utils/jalali';
import { FirstAdCommandView } from './FirstAdCommandView';

interface StripboardProps {
  effectiveRole: RoleLevel;
  scenes: ScheduleScene[];
  callSheet: CallSheet | null;
  callSheets?: CallSheet[];
  locations?: ProductionLocation[];
  availabilities?: AvailabilityBlock[];
  extras?: ExtraPerson[];
  onCreateScene: (
    payload: Omit<ScheduleScene, 'sceneId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateScene: (
    scene: ScheduleScene,
    patch: Partial<
      Pick<ScheduleScene, 'shootDay' | 'shootDateIso' | 'status' | 'conflictNote' | 'locked' | 'revisionColor'>
    >
  ) => Promise<void>;
  onSyncToCallSheet: (dayNumber: number, daySceneIds: string[]) => Promise<void>;
  onCreateCallSheetForDay?: (dayNumber: number, dayScenes: ScheduleScene[]) => Promise<void>;
  onSendDeptPing?: (dept: DepartmentId, message: string) => Promise<void>;
  onDeleteScene?: (sceneId: string) => Promise<void>;
}

const INT_EXT_LABELS: Record<ScheduleScene['intExt'], string> = {
  INT: 'داخلی',
  EXT: 'خارجی',
  INT_EXT: 'داخلی/خارجی',
};

const DAY_NIGHT_LABELS: Record<ScheduleScene['dayNight'], string> = {
  DAY: 'روز',
  NIGHT: 'شب',
  DAWN: 'سحر',
  DUSK: 'غروب',
};

function stripColorClasses(
  intExt: ScheduleScene['intExt'],
  dayNight: ScheduleScene['dayNight']
): string {
  if (dayNight === 'NIGHT' || dayNight === 'DUSK') {
    return intExt === 'EXT'
      ? 'bg-indigo-50/90 border-indigo-200 text-indigo-950 dark:bg-indigo-950/50 dark:border-indigo-500/30 dark:text-indigo-100'
      : 'bg-sky-50/90 border-sky-200 text-sky-950 dark:bg-sky-950/45 dark:border-sky-500/30 dark:text-sky-100';
  }
  return intExt === 'EXT'
    ? 'bg-amber-50/90 border-amber-200 text-amber-950 dark:bg-amber-950/35 dark:border-amber-500/35 dark:text-amber-100'
    : 'bg-surface-inset border-line-strong text-ink';
}

export const StripboardTimelineView: React.FC<StripboardProps> = ({
  effectiveRole,
  scenes,
  callSheet,
  callSheets = [],
  locations = [],
  availabilities = [],
  extras = [],
  onCreateScene,
  onUpdateScene,
  onSyncToCallSheet,
  onCreateCallSheetForDay,
  onSendDeptPing,
  onDeleteScene,
}) => {
  const [viewMode, setViewMode] = useState<'stripboard' | 'timeline' | 'command_1st_ad'>(
    'stripboard'
  );
  const [phaseFilter, setPhaseFilter] = useState<'all' | ProductionPhase>('all');
  const [episodeFilter, setEpisodeFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDeleteSceneId, setConfirmDeleteSceneId] = useState<string | null>(null);

  // New scene form state
  const [sceneNumber, setSceneNumber] = useState('');
  const [title, setTitle] = useState('');
  const [intExt, setIntExt] = useState<ScheduleScene['intExt']>('INT');
  const [dayNight, setDayNight] = useState<ScheduleScene['dayNight']>('DAY');
  const [eighths, setEighths] = useState(12);
  const [shootDay, setShootDay] = useState(13);
  const [phase, setPhase] = useState<ProductionPhase>('production');
  const [locationId, setLocationId] = useState('');
  const [location, setLocation] = useState('');
  const [department, setDepartment] = useState<DepartmentId>('cinematography');
  const [episodeNumber, setEpisodeNumber] = useState<number>(1);
  const [shootingBlock, setShootingBlock] = useState('بلوک ۱');
  const [estimatedWrapTime, setEstimatedWrapTime] = useState('21:00');
  const [conflictNote, setConflictNote] = useState('');

  const canEditFull = effectiveRole === 'L1';
  const canUpdateStatus = effectiveRole === 'L1' || effectiveRole === 'L2';

  const availableEpisodes = useMemo(() => {
    const eps = Array.from(
      new Set(
        scenes
          .map((s) => s.episodeNumber)
          .filter((ep): ep is string => typeof ep === 'string' && ep.trim().length > 0)
      )
    ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return eps;
  }, [scenes]);

  const turnaroundAlerts = useMemo(() => {
    const sheets = callSheets.length > 0 ? callSheets : callSheet ? [callSheet] : [];
    return computeTurnaroundAlerts(scenes, sheets);
  }, [scenes, callSheets, callSheet]);

  const scheduleConflicts = useMemo(
    () => detectScheduleConflicts(scenes, availabilities, extras),
    [scenes, availabilities, extras]
  );

  const filteredScenes = useMemo(() => {
    return scenes
      .filter((s) => {
        if (phaseFilter !== 'all' && s.phase !== phaseFilter) return false;
        if (episodeFilter !== 'all' && s.episodeNumber !== episodeFilter) return false;
        return true;
      })
      .sort((a, b) => a.shootDay - b.shootDay || a.sceneNumber.localeCompare(b.sceneNumber));
  }, [scenes, phaseFilter, episodeFilter]);

  const groupedByDay = useMemo(() => {
    const map = new Map<number, ScheduleScene[]>();
    for (const sc of filteredScenes) {
      const list = map.get(sc.shootDay) ?? [];
      list.push(sc);
      map.set(sc.shootDay, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredScenes]);

  const handleExportCsv = () => {
    downloadCsvFile(
      'clacket-stripboard-schedule.csv',
      [
        'روز فیلم‌برداری',
        'تاریخ',
        'قسمت',
        'بلوک',
        'شماره سکانس',
        'عنوان سکانس',
        'داخلی/خارجی',
        'روز/شب',
        'حجم (هشتم صفحه)',
        'لوکیشن',
        'دپارتمان',
        'ساعت تقریبی Wrap',
        'وضعیت',
      ],
      filteredScenes.map((s) => [
        s.shootDay,
        s.shootDateIso,
        s.episodeNumber ?? '',
        s.shootingBlock ?? '',
        s.sceneNumber,
        s.title,
        INT_EXT_LABELS[s.intExt],
        DAY_NIGHT_LABELS[s.dayNight],
        s.eighths,
        s.location,
        DEPARTMENT_LABELS[s.department],
        s.estimatedWrapTime ?? '',
        s.status,
      ])
    );
    setToast('جدول استریپ‌بورد با فرمت CSV اکسل دانلود شد.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sceneNumber.trim() || !title.trim() || !location.trim()) return;
    setSaving(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      await onCreateScene({
        sceneNumber: sceneNumber.trim(),
        title: title.trim(),
        intExt,
        dayNight,
        eighths: Number(eighths) || 8,
        shootDay: Number(shootDay) || 13,
        shootDateIso: addDaysIso(todayIso, (Number(shootDay) || 13) - 12),
        phase,
        location: location.trim(),
        locationId: locationId || undefined,
        episodeNumber: episodeNumber > 0 ? String(episodeNumber) : undefined,
        shootingBlock: shootingBlock.trim() || undefined,
        estimatedWrapTime: estimatedWrapTime.trim() || undefined,
        department,
        status: 'scheduled',
        conflictNote: conflictNote.trim(),
      });
      setSceneNumber('');
      setTitle('');
      setLocation('');
      setLocationId('');
      setConflictNote('');
      setShowModal(false);
      setToast('سکانس جدید به استریپ‌بورد اضافه شد.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="studio-stack">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">
            تخته‌نوار سکانس‌ها (Stripboard) و تایملاین شمسی
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            استاندارد سینمایی داخلی/خارجی و روز/شب، پشتیبانی قسمت/بلوک سریال و هشدار خودکار استراحت کمتر از ۱۲ ساعت (Turnaround)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented View Toggle */}
          <div className="flex items-center p-1 studio-surface rounded-xl">
            {(
              [
                { id: 'stripboard', label: 'Stripboard سینمایی' },
                { id: 'timeline', label: 'تایملاین فازها (شمسی)' },
                {
                  id: 'command_1st_ad',
                  label:
                    scheduleConflicts.length > 0
                      ? `فرماندهی 1st AD (${toPersianDigits(scheduleConflicts.length)})`
                      : 'فرماندهی 1st AD',
                },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'text-accent-ink' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="stripViewTab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-accent"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-ink hover:border-accent-border inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent-text" />
            CSV
          </button>

          {canEditFull && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowModal(true)}
              className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              افزودن سکانس جدید
            </motion.button>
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

      {/* Turnaround <12h Automated Safety Alert Banner */}
      {turnaroundAlerts.length > 0 && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-rose-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              هشدار نقض استراحت ۱۲ ساعته عوامل (Turnaround Violation) — {toPersianDigits(turnaroundAlerts.length)} مورد شناسایی شد:
            </span>
          </div>
          <div className="space-y-1 text-ink-secondary">
            {turnaroundAlerts.map((a, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{a.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Phase + Episode Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 studio-surface rounded-xl w-fit">
          {(['all', 'pre_production', 'production', 'post_production'] as const).map((ph) => {
            const active = phaseFilter === ph;
            return (
              <button
                key={ph}
                type="button"
                onClick={() => setPhaseFilter(ph)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-accent-text' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="stripPhaseTab"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-accent-soft border border-accent-border"
                  />
                )}
                <span className="relative z-10">{ph === 'all' ? 'همه فازها' : PHASE_LABELS[ph]}</span>
              </button>
            );
          })}
        </div>

        {availableEpisodes.length > 0 && (
          <select
            aria-label="فیلتر قسمت سریال"
            value={episodeFilter}
            onChange={(e) => setEpisodeFilter(e.target.value)}
            className="h-9 px-3 rounded-xl studio-input text-xs"
          >
            <option value="all">همه قسمت‌ها (فیلم / سریال)</option>
            {availableEpisodes.map((ep) => (
              <option key={ep} value={ep}>
                قسمت {toPersianDigits(ep)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Mode 1: Cinema Stripboard */}
      <AnimatePresence mode="wait">
        {viewMode === 'stripboard' ? (
          <motion.div
            key="stripboard-mode"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            {groupedByDay.length === 0 ? (
              <div className="studio-surface rounded-2xl p-10 text-center space-y-3">
                <Clapperboard className="w-8 h-8 text-ink-muted mx-auto" />
                <p className="text-sm text-ink-secondary">سکانسی در این فیلتر ثبت نشده است.</p>
              </div>
            ) : (
              groupedByDay.map(([dayNum, dayScenes]) => {
                const totalEighths = dayScenes.reduce((acc, s) => acc + s.eighths, 0);
                const dateIso = dayScenes[0]?.shootDateIso;
                const isSyncedWithToday = callSheet?.shootDay === dayNum;
                const hasExistingCallSheet = callSheets.some((c) => c.shootDay === dayNum);
                return (
                  <div key={dayNum} className="studio-surface rounded-2xl overflow-hidden">
                    {/* Day Break Header */}
                    <div className="px-5 py-3.5 bg-surface-elevated border-b border-line flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="font-display font-bold text-ink">
                          روز {toPersianDigits(dayNum)} تولید
                        </span>
                        <span aria-hidden="true" className="text-ink-muted">·</span>
                        <span className="text-ink-secondary inline-flex items-center gap-1.5 text-xs">
                          <Calendar className="w-3.5 h-3.5 text-accent-text" />
                          {formatJalaliDate(dateIso, 'long')}
                        </span>
                        <span aria-hidden="true" className="text-ink-muted">·</span>
                        <span className="text-xs text-ink-muted tabular-nums-mono">
                          مجموع: {formatScriptEighths(totalEighths)} ({toPersianDigits(dayScenes.length)} سکانس)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canUpdateStatus && onCreateCallSheetForDay && !hasExistingCallSheet && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onCreateCallSheetForDay(dayNum, dayScenes);
                              setToast(`کال‌شیت اختصاصی روز ${toPersianDigits(dayNum)} ساخته شد.`);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:border-accent-border text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FilePlus2 className="w-3.5 h-3.5 text-accent-text" />
                            ساخت کال‌شیت این روز
                          </button>
                        )}
                        {canUpdateStatus && callSheet && (
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() =>
                              onSyncToCallSheet(
                                dayNum,
                                dayScenes.map((s) => s.sceneId)
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-accent-soft border border-accent-border hover:bg-accent hover:text-accent-ink text-xs font-medium text-accent-text inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {isSyncedWithToday ? 'به‌روزرسانی آفیش این روز' : 'همگام‌سازی با کال‌شیت'}
                          </motion.button>
                        )}
                      </div>
                    </div>

                    {/* Strips List */}
                    <div className="p-4 space-y-2.5">
                      {dayScenes.map((sc) => (
                        <div
                          key={sc.sceneId}
                          className={`rounded-xl border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${stripColorClasses(
                            sc.intExt,
                            sc.dayNight
                          )}`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                              <span className="tabular-nums-mono text-accent-text">#{sc.sceneNumber}</span>
                              {sc.episodeNumber && (
                                <span className="text-[11px] font-bold opacity-80 tabular-nums-mono">
                                  قسمت {toPersianDigits(sc.episodeNumber)}
                                  {sc.shootingBlock ? ` · ${sc.shootingBlock}` : ''}
                                </span>
                              )}
                              <span>
                                {INT_EXT_LABELS[sc.intExt]} / {DAY_NIGHT_LABELS[sc.dayNight]}
                              </span>
                              <span aria-hidden="true" className="opacity-40">·</span>
                              <span className="font-bold">{sc.title}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs opacity-80">
                              <span>{sc.location}</span>
                              <span aria-hidden="true">·</span>
                              <span>{PHASE_LABELS[sc.phase]}</span>
                              <span aria-hidden="true">·</span>
                              <span>{DEPARTMENT_LABELS[sc.department]}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums-mono">{formatScriptEighths(sc.eighths)}</span>
                              {sc.estimatedWrapTime && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums-mono">Wrap ~ {sc.estimatedWrapTime}</span>
                                </>
                              )}
                            </div>

                            {sc.conflictNote && (
                              <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300 font-medium pt-1">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>هشدار تعارض: {sc.conflictNote}</span>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {canEditFull && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                title="انتقال به روز بعد"
                                onClick={() =>
                                  onUpdateScene(sc, {
                                    shootDay: sc.shootDay + 1,
                                    shootDateIso: addDaysIso(sc.shootDateIso, 1),
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-surface/80 hover:bg-surface border border-line text-xs text-ink inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                انتقال به روز {toPersianDigits(sc.shootDay + 1)}
                              </motion.button>
                            )}

                            {canUpdateStatus ? (
                              <select
                                aria-label="وضعیت سکانس"
                                value={sc.status}
                                onChange={(e) =>
                                  onUpdateScene(sc, {
                                    status: e.target.value as ScheduleScene['status'],
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg studio-input text-xs cursor-pointer"
                              >
                                <option value="scheduled">برنامه‌ریزی شده</option>
                                <option value="in_progress">در حال فیلم‌برداری</option>
                                <option value="wrapped">پایان یافت (Wrap + اتومیشن تدوین)</option>
                                <option value="delayed">دارای تاخیر / گلوگاه</option>
                              </select>
                            ) : (
                              <span className="text-xs font-medium px-2 py-1">
                                {sc.status === 'wrapped'
                                  ? 'پایان یافت'
                                  : sc.status === 'in_progress'
                                  ? 'در حال اجرا'
                                  : sc.status === 'delayed'
                                  ? 'تاخیر'
                                  : 'زمان‌بندی شده'}
                              </span>
                            )}
                            {canEditFull && onDeleteScene && (
                              confirmDeleteSceneId === sc.sceneId ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteScene(sc.sceneId);
                                    setConfirmDeleteSceneId(null);
                                    setToast(`سکانس #${sc.sceneNumber} حذف شد.`);
                                  }}
                                  className="rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                                >
                                  تایید حذف؟
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSceneId(sc.sceneId)}
                                  title="حذف سکانس از استریپ‌بورد"
                                  className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </motion.div>
        ) : viewMode === 'timeline' ? (
          /* Mode 2: Jalali Phase Timeline */
          <motion.div
            key="timeline-mode"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="studio-surface studio-card-pad rounded-2xl space-y-4 overflow-x-auto"
          >
            <div className="flex items-center justify-between text-xs text-ink-secondary pb-3 border-b border-line">
              <span>نقشه زمان‌بندی فازها (پیش‌تولید ← فیلم‌برداری ← پست‌پروداکشن)</span>
              <span className="tabular-nums-mono text-ink-muted">
                تقویم شمسی · {toPersianDigits(filteredScenes.length)} بلوک عملیاتی
              </span>
            </div>

            <div className="space-y-3 min-w-[640px]">
              {filteredScenes.map((sc) => {
                const minDay = Math.min(...filteredScenes.map((x) => x.shootDay), 1);
                const offsetPercent = Math.min(72, Math.max(0, (sc.shootDay - minDay) * 10));
                const widthPercent = Math.min(28, Math.max(14, Math.round(sc.eighths * 0.9)));
                const barColor =
                  sc.status === 'wrapped'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                    : sc.status === 'delayed'
                    ? 'bg-rose-600 dark:bg-rose-500 text-white'
                    : sc.phase === 'post_production'
                    ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950'
                    : 'bg-accent text-accent-ink';

                return (
                  <div key={sc.sceneId} className="grid grid-cols-12 items-center gap-3 py-1.5">
                    <div className="col-span-4 min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">
                        سکانس {sc.sceneNumber} — {sc.title}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {formatJalaliDate(sc.shootDateIso, 'numeric')} · {PHASE_LABELS[sc.phase]}
                      </div>
                    </div>

                    <div className="col-span-8 relative h-8 studio-inset rounded-lg overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className={`absolute top-1 bottom-1 rounded-md px-2.5 flex items-center justify-between text-[11px] font-semibold origin-right ${barColor}`}
                        style={{
                          right: `${offsetPercent}%`,
                          width: `${widthPercent}%`,
                        }}
                      >
                        <span className="truncate">روز {toPersianDigits(sc.shootDay)}</span>
                        {sc.status === 'wrapped' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      </motion.div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : viewMode === 'command_1st_ad' ? (
          <motion.div
            key="command-1st-ad-mode"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <FirstAdCommandView
              effectiveRole={effectiveRole}
              scenes={scenes}
              availabilities={availabilities}
              extras={extras}
              onUpdateScene={onUpdateScene}
              onSendPing={onSendDeptPing ?? (async () => {})}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Create Scene Modal (L1) */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto studio-surface rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-ink">
                  افزودن سکانس جدید به Stripboard
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="بستن"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-ink-secondary mb-1">شماره سکانس</label>
                    <input
                      required
                      value={sceneNumber}
                      onChange={(e) => setSceneNumber(e.target.value)}
                      placeholder="مثلاً 27B"
                      className="w-full h-9 px-3 rounded-xl studio-input"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">روز فیلم‌برداری</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={shootDay}
                      onChange={(e) => setShootDay(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">قسمت (سریال)</label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={episodeNumber}
                      onChange={(e) => setEpisodeNumber(Number(e.target.value) || 0)}
                      className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-ink-secondary mb-1">عنوان سکانس</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلاً پشت‌بام هتل — مواجهه پایانی"
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-ink-secondary mb-1">داخلی/خارجی</label>
                    <select
                      value={intExt}
                      onChange={(e) => setIntExt(e.target.value as ScheduleScene['intExt'])}
                      className="w-full h-9 px-2 rounded-xl studio-input"
                    >
                      <option value="INT">داخلی</option>
                      <option value="EXT">خارجی</option>
                      <option value="INT_EXT">داخلی/خارجی</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">زمان نور</label>
                    <select
                      value={dayNight}
                      onChange={(e) => setDayNight(e.target.value as ScheduleScene['dayNight'])}
                      className="w-full h-9 px-2 rounded-xl studio-input"
                    >
                      <option value="DAY">روز</option>
                      <option value="NIGHT">شب</option>
                      <option value="DAWN">سحر</option>
                      <option value="DUSK">غروب</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">حجم (هشتم صفحه)</label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={eighths}
                      onChange={(e) => setEighths(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-ink-secondary mb-1">فاز پروژه</label>
                    <select
                      value={phase}
                      onChange={(e) => setPhase(e.target.value as ProductionPhase)}
                      className="w-full h-9 px-2 rounded-xl studio-input"
                    >
                      <option value="pre_production">پیش‌تولید</option>
                      <option value="production">فیلم‌برداری</option>
                      <option value="post_production">پست‌پروداکشن</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">بلوک فیلم‌برداری</label>
                    <input
                      value={shootingBlock}
                      onChange={(e) => setShootingBlock(e.target.value)}
                      placeholder="بلوک ۱"
                      className="w-full h-9 px-3 rounded-xl studio-input"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">تخمین Wrap</label>
                    <input
                      type="time"
                      value={estimatedWrapTime}
                      onChange={(e) => setEstimatedWrapTime(e.target.value)}
                      className="w-full h-9 px-2 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {locations.length > 0 && (
                    <div>
                      <label className="block text-ink-secondary mb-1">انتخاب از بانک لوکیشن‌ها</label>
                      <select
                        value={locationId}
                        onChange={(e) => {
                          setLocationId(e.target.value);
                          const found = locations.find((l) => l.locationId === e.target.value);
                          if (found) setLocation(found.name);
                        }}
                        className="w-full h-9 px-2 rounded-xl studio-input"
                      >
                        <option value="">لوکیشن دستی...</option>
                        {locations.map((l) => (
                          <option key={l.locationId} value={l.locationId}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className={locations.length > 0 ? '' : 'col-span-2'}>
                    <label className="block text-ink-secondary mb-1">نام لوکیشن *</label>
                    <input
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="نام لوکیشن"
                      className="w-full h-9 px-3 rounded-xl studio-input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-ink-secondary mb-1">دپارتمان محور</label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value as DepartmentId)}
                      className="w-full h-9 px-2 rounded-xl studio-input"
                    >
                      {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-ink-secondary mb-1">یادداشت یا هشدار تداخل</label>
                    <input
                      value={conflictNote}
                      onChange={(e) => setConflictNote(e.target.value)}
                      placeholder="مثلاً نیاز به مجوز ترافیکی"
                      className="w-full h-9 px-3 rounded-xl studio-input"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl text-xs text-ink-secondary hover:text-ink hover:bg-surface-hover cursor-pointer"
                  >
                    انصراف
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'در حال ذخیره...' : 'ثبت در Stripboard'}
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
