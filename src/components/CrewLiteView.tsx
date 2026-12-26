import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Film,
  Mic,
  Volume2,
} from 'lucide-react';
import {
  CallSheet,
  CallSheetRsvp,
  DEPARTMENT_LABELS,
  DepartmentId,
  StoryboardShot,
  VoiceWasteStatus,
  VoiceWasteTask,
} from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

interface CrewLiteViewProps {
  currentMemberId: string;
  callSheet: CallSheet | null;
  rsvps: CallSheetRsvp[];
  shots: StoryboardShot[];
  voiceWasteTasks: VoiceWasteTask[];
  onToggleRsvp: (memberId: string, nextConfirmed: boolean) => Promise<void>;
  onUpdateVoiceStatus: (wasteId: string, status: VoiceWasteStatus) => Promise<void>;
  onSendQuickPing: (dept: DepartmentId, msg: string) => Promise<void>;
  onOpenVoiceWaste: () => void;
}

const DEPTS: DepartmentId[] = [
  'management',
  'production',
  'cinematography',
  'editing',
  'art_support',
  'crew',
];

export const CrewLiteView: React.FC<CrewLiteViewProps> = ({
  currentMemberId,
  callSheet,
  rsvps,
  shots,
  voiceWasteTasks,
  onToggleRsvp,
  onUpdateVoiceStatus,
  onSendQuickPing,
  onOpenVoiceWaste,
}) => {
  const [activeDept, setActiveDept] = useState<DepartmentId>('cinematography');
  const [unitReady, setUnitReady] = useState(false);

  const myRsvp = useMemo(
    () => rsvps.find((r) => r.memberId === currentMemberId) ?? null,
    [rsvps, currentMemberId]
  );

  const nextShot = useMemo(() => {
    const sorted = [...shots].sort((a, b) => a.orderIndex - b.orderIndex);
    return sorted[0] ?? null;
  }, [shots]);

  const deptWaste = useMemo(
    () =>
      voiceWasteTasks.filter(
        (t) =>
          t.department === activeDept &&
          (t.status === 'open' || t.status === 'raw' || t.status === 'suggested' || t.status === 'assigned')
      ),
    [voiceWasteTasks, activeDept]
  );

  const deptCallTime =
    callSheet?.deptCallTimes?.[activeDept] ?? callSheet?.generalCallTime ?? '۰۷:۰۰';

  return (
    <div className="max-w-lg mx-auto space-y-4 pb-20" dir="rtl">
      {/* Unit Switcher */}
      <div className="studio-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink font-display">نمای سریع موبایل عوامل صحنه</h2>
          <span className="text-[11px] px-2.5 py-1 rounded-lg bg-accent-soft border border-accent-border text-accent-text font-bold tabular-nums-mono">
            آفیش: {deptCallTime}
          </span>
        </div>

        <select
          aria-label="انتخاب دپارتمان فعال"
          value={activeDept}
          onChange={(e) => setActiveDept(e.target.value as DepartmentId)}
          className="w-full h-12 px-3 rounded-xl studio-input text-sm font-semibold"
        >
          {DEPTS.map((d) => (
            <option key={d} value={d}>
              {DEPARTMENT_LABELS[d]}
            </option>
          ))}
        </select>

        {/* Big Touch-Friendly Buttons (>=48px) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = !unitReady;
              setUnitReady(next);
              if (next) {
                void onSendQuickPing(
                  activeDept,
                  `واحد ${DEPARTMENT_LABELS[activeDept]} اعلام آماده‌باش کامل کرد.`
                );
              }
            }}
            className={`min-h-12 px-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition border ${
              unitReady
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-surface-elevated border-line text-ink hover:bg-surface-hover'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{unitReady ? 'واحد آماده است' : 'اعلام آماده‌باش'}</span>
          </button>

          <button
            type="button"
            disabled={!callSheet}
            onClick={() => void onToggleRsvp(currentMemberId, !(myRsvp?.confirmed ?? false))}
            className={`min-h-12 px-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition border ${
              myRsvp?.confirmed
                ? 'bg-accent text-accent-ink border-accent'
                : 'bg-surface-elevated border-line text-ink hover:bg-surface-hover'
            } disabled:opacity-50`}
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>{myRsvp?.confirmed ? 'حضور تایید شده' : 'تایید حضور آفیش'}</span>
          </button>
        </div>
      </div>

      {/* Next Shot Summary */}
      {nextShot && (
        <div className="studio-surface rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Film className="w-4 h-4 text-accent-text" />
              پلان پیش‌رو
            </span>
            <span className="tabular-nums-mono">
              سکانس {toPersianDigits(nextShot.sceneNumber)} · {nextShot.shotNumber}
            </span>
          </div>
          <div className="text-sm font-bold text-ink">{nextShot.title}</div>
          <p className="text-xs text-ink-secondary leading-relaxed">{nextShot.actionNotes}</p>
        </div>
      )}

      {/* Department Open Voice Waste Queue */}
      <div className="studio-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink font-display flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-accent-text" />
            دستورات باز {DEPARTMENT_LABELS[activeDept]} ({toPersianDigits(deptWaste.length)})
          </h3>
          <button
            type="button"
            onClick={() =>
              void onSendQuickPing(
                activeDept,
                `درخواست بررسی سریع توسط واحد ${DEPARTMENT_LABELS[activeDept]}`
              )
            }
            className="h-9 px-3 rounded-xl bg-surface-elevated border border-line text-xs text-ink-secondary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-accent-text" />
            <span>پیجر</span>
          </button>
        </div>

        {deptWaste.length === 0 ? (
          <p className="text-xs text-ink-muted py-4 text-center">
            در حال حاضر دستور باز فوری برای این دپارتمان ثبت نشده است.
          </p>
        ) : (
          <div className="space-y-2">
            {deptWaste.map((item) => (
              <div
                key={item.wasteId}
                className="p-3 rounded-xl bg-surface-elevated border border-line flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-bold text-ink truncate">{item.title}</div>
                  <div className="text-[11px] text-ink-muted">
                    سکانس {toPersianDigits(item.sceneNumber)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onUpdateVoiceStatus(item.wasteId, 'done')}
                  className="min-h-11 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-xs font-bold shrink-0 cursor-pointer"
                >
                  انجام شد
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Thumb Action Trigger */}
      <button
        type="button"
        onClick={onOpenVoiceWaste}
        className="w-full min-h-12 rounded-2xl bg-accent hover:bg-accent-hover text-accent-ink text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
      >
        <Mic className="w-4 h-4" />
        <span>ضبط دستور صوتی جدید سر صحنه</span>
      </button>
    </div>
  );
};
