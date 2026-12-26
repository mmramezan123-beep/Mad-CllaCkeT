import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BellRing,
  Clock,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Sunrise,
  Unlock,
} from 'lucide-react';
import {
  AvailabilityBlock,
  DEPARTMENT_LABELS,
  DepartmentId,
  ExtraPerson,
  RoleLevel,
  SCRIPT_REVISION_META,
  ScheduleScene,
  ScriptRevisionColor,
} from '../types/clacket';
import {
  calculateStripDayTimings,
  detectScheduleConflicts,
} from '../domain/productionEngines';
import { toPersianDigits } from '../utils/jalali';

interface FirstAdCommandViewProps {
  effectiveRole: RoleLevel;
  scenes: ScheduleScene[];
  availabilities: AvailabilityBlock[];
  extras: ExtraPerson[];
  onUpdateScene: (
    scene: ScheduleScene,
    patch: Partial<
      Pick<
        ScheduleScene,
        'shootDay' | 'shootDateIso' | 'status' | 'conflictNote' | 'locked' | 'revisionColor'
      >
    >
  ) => Promise<void>;
  onSendPing: (dept: DepartmentId, msg: string) => Promise<void>;
}

const DEPTS: DepartmentId[] = [
  'management',
  'production',
  'cinematography',
  'editing',
  'art_support',
  'crew',
];

export const FirstAdCommandView: React.FC<FirstAdCommandViewProps> = ({
  effectiveRole,
  scenes,
  availabilities,
  extras,
  onUpdateScene,
  onSendPing,
}) => {
  const canEdit = effectiveRole === 'L1' || effectiveRole === 'L2';
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const days = scenes.map((s) => s.shootDay).sort((a, b) => a - b);
    return days[0] ?? 12;
  });
  const [planBOpen, setPlanBOpen] = useState(false);
  const [deptReadyMap, setDeptReadyMap] = useState<Record<DepartmentId, boolean>>({
    management: true,
    production: true,
    cinematography: true,
    editing: false,
    art_support: true,
    crew: false,
  });

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const shootDays = useMemo(
    () => Array.from(new Set(scenes.map((s) => s.shootDay))).sort((a, b) => a - b),
    [scenes]
  );

  const dayScenes = useMemo(
    () => scenes.filter((s) => s.shootDay === selectedDay),
    [scenes, selectedDay]
  );

  const dayTiming = useMemo(() => calculateStripDayTimings(dayScenes), [dayScenes]);
  const conflicts = useMemo(
    () => detectScheduleConflicts(scenes, availabilities, extras),
    [scenes, availabilities, extras]
  );

  const readyDeptCount = Object.values(deptReadyMap).filter(Boolean).length;
  const wrappedScenes = dayScenes.filter((s) => s.status === 'wrapped').length;
  const scheduleDeltaMinutes = useMemo(() => {
    const delayCount = dayScenes.filter((s) => s.status === 'delayed').length;
    return delayCount > 0 ? delayCount * 28 : -(wrappedScenes * 8);
  }, [dayScenes, wrappedScenes]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${toPersianDigits(String(m).padStart(2, '0'))}:${toPersianDigits(
      String(s).padStart(2, '0')
    )}`;
  };

  const handleTriggerPlanB = async () => {
    if (!canEdit) return;
    const outdoorDayScenes = dayScenes.filter((s) => s.intExt !== 'INT' && !s.locked);
    for (const sc of outdoorDayScenes) {
      await onUpdateScene(sc, {
        shootDay: selectedDay + 1,
        conflictNote: 'جابه‌جایی با Plan B جوی به روز بعد',
      });
    }
    setPlanBOpen(false);
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Top 4 Command KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="studio-surface rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>انحراف زمان‌بندی (Delta)</span>
            <Clock className="w-4 h-4 text-accent-text" />
          </div>
          <div
            className={`text-xl font-bold tabular-nums-mono ${
              scheduleDeltaMinutes > 0
                ? 'text-red-500'
                : 'text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {scheduleDeltaMinutes > 0
              ? `+${toPersianDigits(scheduleDeltaMinutes)} دقیقه تاخیر`
              : `${toPersianDigits(Math.abs(scheduleDeltaMinutes))} دقیقه جلوتر`}
          </div>
          <p className="text-[11px] text-ink-muted">
            کل بار روز: {toPersianDigits(dayTiming.totalEighths)} هشتم ·{' '}
            {toPersianDigits(Math.round((dayTiming.totalDayMinutes / 60) * 10) / 10)} ساعت
          </p>
        </div>

        <div className="studio-surface rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>کرنومتر ست‌آپ پلان</span>
            <span className="tabular-nums-mono font-bold text-ink">{formatTimer(elapsedSec)}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              className="flex-1 h-8 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              {timerRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{timerRunning ? 'توقف' : 'شروع'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setElapsedSec(0);
              }}
              aria-label="بازنشانی کرنومتر"
              className="h-8 w-8 rounded-lg bg-surface-elevated border border-line text-ink-secondary flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="studio-surface rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>ساعت طلایی و غروب</span>
            <Sunrise className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">۱۸:۳۵ تا ۱۹:۱۵</div>
          <p className="text-[11px] text-ink-muted">
            آماده‌باش دپارتمان‌ها: {toPersianDigits(readyDeptCount)} از{' '}
            {toPersianDigits(DEPTS.length)} واحد
          </p>
        </div>

        <div className="studio-surface rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>طرح جایگزین جوی / اضطراری</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setPlanBOpen(true)}
            className="h-9 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            اجرای Plan B (انتقال سکانس‌های خارجی)
          </button>
        </div>
      </div>

      {/* 6-Department Live Readiness Lights + Quick Ping */}
      <div className="studio-surface rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink font-display">
            چراغ آماده‌باش دپارتمان‌ها (Readiness Grid)
          </h2>
          <span className="text-[11px] text-ink-muted">
            کلیک روی چراغ برای تغییر وضعیت · زنگ برای پیجر فوری دپارتمان
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {DEPTS.map((dept) => {
            const ready = deptReadyMap[dept];
            return (
              <div
                key={dept}
                className={`p-3 rounded-xl border space-y-2 ${
                  ready
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : 'bg-surface-inset border-line'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-ink truncate">
                    {DEPARTMENT_LABELS[dept]}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void onSendPing(
                        dept,
                        `فراخوان فوری دستیار اول کارگردان به واحد ${DEPARTMENT_LABELS[dept]}`
                      )
                    }
                    title={`ارسال پیجر فوری به ${DEPARTMENT_LABELS[dept]}`}
                    className="p-1 rounded-md text-ink-muted hover:text-accent-text cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDeptReadyMap((prev) => ({ ...prev, [dept]: !prev[dept] }))
                  }
                  className={`w-full h-7 rounded-lg text-[11px] font-bold cursor-pointer ${
                    ready
                      ? 'bg-emerald-500 text-white'
                      : 'bg-surface-elevated border border-line text-ink-secondary'
                  }`}
                >
                  {ready ? 'آماده اجرا' : 'در حال آماده‌سازی'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Conflict Detection Strip */}
      {conflicts.length > 0 && (
        <div className="studio-surface rounded-2xl p-4 space-y-2.5 border border-amber-500/35">
          <div className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>هشدارهای هوشمند تداخل برنامه ({toPersianDigits(conflicts.length)})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {conflicts.map((al) => (
              <div
                key={al.id}
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  al.severity === 'critical'
                    ? 'bg-red-500/10 border-red-500/35 text-red-600 dark:text-red-300'
                    : 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300'
                }`}
              >
                <div className="font-bold">{al.title}</div>
                <div className="text-[11px] opacity-90">{al.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Day Selector & Scene Lock / Revision Strips */}
      <div className="studio-surface rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            {shootDays.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  selectedDay === day
                    ? 'bg-accent text-accent-ink'
                    : 'bg-surface-inset border border-line text-ink-secondary hover:text-ink'
                }`}
              >
                روز {toPersianDigits(day)}
              </button>
            ))}
          </div>
          <div className="text-xs text-ink-muted tabular-nums-mono">
            ست‌آپ: {toPersianDigits(dayTiming.setupMinutes)} دقیقه · فیلم‌برداری:{' '}
            {toPersianDigits(dayTiming.shootMinutes)} دقیقه · ناهار/گریم:{' '}
            {toPersianDigits(dayTiming.makeupWardrobeMinutes + dayTiming.cateringBreakMinutes)} دقیقه
          </div>
        </div>

        <div className="space-y-2">
          {dayScenes.map((sc) => {
            const revMeta =
              SCRIPT_REVISION_META[(sc.revisionColor ?? 'white') as ScriptRevisionColor];
            return (
              <div
                key={sc.sceneId}
                className="p-3 rounded-xl bg-surface-elevated border border-line flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-accent-soft border border-accent-border text-accent-text text-xs font-bold tabular-nums-mono">
                    {toPersianDigits(sc.sceneNumber)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-ink truncate">{sc.title}</div>
                    <div className="text-[11px] text-ink-muted">
                      {sc.location} · {sc.intExt}/{sc.dayNight} ·{' '}
                      {toPersianDigits(sc.eighths)} هشتم
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-md border ${revMeta.chipClass}`}
                  >
                    {revMeta.label}
                  </span>

                  {canEdit && (
                    <>
                      <select
                        aria-label={`رنگ بازنویسی سکانس ${sc.sceneNumber}`}
                        value={sc.revisionColor ?? 'white'}
                        onChange={(e) =>
                          void onUpdateScene(sc, {
                            revisionColor: e.target.value as ScriptRevisionColor,
                          })
                        }
                        className="h-8 px-2 rounded-lg studio-input text-[11px]"
                      >
                        {(Object.keys(SCRIPT_REVISION_META) as ScriptRevisionColor[]).map(
                          (color) => (
                            <option key={color} value={color}>
                              {SCRIPT_REVISION_META[color].label}
                            </option>
                          )
                        )}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateScene(sc, { locked: !sc.locked })
                        }
                        className={`h-8 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer ${
                          sc.locked
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                            : 'bg-surface border-line text-ink-secondary'
                        }`}
                      >
                        {sc.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        <span>{sc.locked ? 'قفل' : 'آزاد'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(sc.locked) || sc.shootDay <= 1}
                        onClick={() =>
                          void onUpdateScene(sc, { shootDay: Math.max(1, sc.shootDay - 1) })
                        }
                        title="انتقال به روز قبل"
                        className="h-8 w-8 rounded-lg bg-surface border border-line text-ink-secondary flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(sc.locked)}
                        onClick={() =>
                          void onUpdateScene(sc, { shootDay: sc.shootDay + 1 })
                        }
                        title="انتقال به روز بعد"
                        className="h-8 w-8 rounded-lg bg-surface border border-line text-ink-secondary flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Plan B Confirmation Modal */}
      {planBOpen && (
        <div
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPlanBOpen(false)}
        >
          <div
            className="w-full max-w-md studio-surface border border-line rounded-2xl p-5 space-y-4 shadow-[var(--cl-shadow-overlay)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-ink font-display">
              اجرای Plan B جوی برای روز {toPersianDigits(selectedDay)}
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              سکانس‌های خارجی یا ترکیبی غیرقفل روز {toPersianDigits(selectedDay)} به روز{' '}
              {toPersianDigits(selectedDay + 1)} منتقل می‌شوند تا تیم روی سکانس‌های داخلی کاور بماند.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlanBOpen(false)}
                className="h-9 px-4 rounded-xl bg-surface-elevated border border-line text-xs text-ink-secondary cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => void handleTriggerPlanB()}
                className="h-9 px-4 rounded-xl bg-accent text-accent-ink text-xs font-bold cursor-pointer"
              >
                تایید و جابه‌جایی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
