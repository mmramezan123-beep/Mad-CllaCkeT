import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Clock,
  Disc,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Save,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { ContinuityTake, DailyReport, RoleLevel } from '../types/clacket';
import { downloadCsvFile } from '../utils/exportFiles';
import { formatJalaliDate, formatScriptEighths, toPersianDigits } from '../utils/jalali';

interface DailyReportsProps {
  effectiveRole: RoleLevel;
  authorName: string;
  reports: DailyReport[];
  continuityTakes?: ContinuityTake[];
  onCreateReport: (
    payload: Omit<DailyReport, 'reportId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateReport?: (
    reportId: string,
    patch: Partial<
      Pick<
        DailyReport,
        'plannedEighths' | 'shotEighths' | 'plannedSetups' | 'completedSetups' | 'wrapTime' | 'delayMinutes' | 'delayReason' | 'safetyLog' | 'sceneNotes'
      >
    >
  ) => Promise<void>;
  onDeleteReport?: (reportId: string) => Promise<void>;
  onPrintDpr?: (report?: DailyReport) => void;
}

export const DailyReportsView: React.FC<DailyReportsProps> = ({
  effectiveRole,
  authorName,
  reports,
  continuityTakes = [],
  onCreateReport,
  onUpdateReport,
  onDeleteReport,
  onPrintDpr,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [shootDay, setShootDay] = useState((reports[0]?.shootDay ?? 11) + 1);
  const [plannedEighths, setPlannedEighths] = useState(24);
  const [shotEighths, setShotEighths] = useState(22);
  const [plannedSetups, setPlannedSetups] = useState(18);
  const [completedSetups, setCompletedSetups] = useState(17);
  const [wrapTime, setWrapTime] = useState('۲۳:۳۰');
  const [delayMinutes, setDelayMinutes] = useState(25);
  const [delayReason, setDelayReason] = useState('');
  const [cameraRollsSummary, setCameraRollsSummary] = useState('');
  const [soundRollsSummary, setSoundRollsSummary] = useState('');
  const [mealPenalties, setMealPenalties] = useState(0);
  const [safetyLog, setSafetyLog] = useState('بدون حادثه ایمنی');
  const [sceneNotes, setSceneNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editShotEighths, setEditShotEighths] = useState(0);
  const [editCompletedSetups, setEditCompletedSetups] = useState(0);
  const [editWrapTime, setEditWrapTime] = useState('');
  const [editDelayMinutes, setEditDelayMinutes] = useState(0);
  const [editDelayReason, setEditDelayReason] = useState('');
  const [editSceneNotes, setEditSceneNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canCreate = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canDelete = effectiveRole === 'L1';

  const startEditReport = (rep: DailyReport) => {
    setEditingReportId(rep.reportId);
    setEditShotEighths(rep.shotEighths);
    setEditCompletedSetups(rep.completedSetups);
    setEditWrapTime(rep.wrapTime);
    setEditDelayMinutes(rep.delayMinutes);
    setEditDelayReason(rep.delayReason ?? '');
    setEditSceneNotes(rep.sceneNotes ?? '');
    setConfirmDeleteId(null);
  };

  const commitEditReport = async (reportId: string) => {
    if (!onUpdateReport) return;
    setSaving(true);
    try {
      await onUpdateReport(reportId, {
        shotEighths: Math.max(0, Number(editShotEighths) || 0),
        completedSetups: Math.max(0, Number(editCompletedSetups) || 0),
        wrapTime: editWrapTime.trim() || '۲۲:۰۰',
        delayMinutes: Math.max(0, Number(editDelayMinutes) || 0),
        delayReason: editDelayReason.trim(),
        sceneNotes: editSceneNotes.trim(),
      });
      setEditingReportId(null);
    } finally {
      setSaving(false);
    }
  };

  // Auto-populate camera/sound rolls summary from Continuity Takes for selected shootDay
  useEffect(() => {
    if (!showForm) return;
    const dayTakes = continuityTakes.filter((t) => t.shootDay === shootDay);
    if (dayTakes.length > 0) {
      const camRolls = Array.from(new Set(dayTakes.map((t) => t.cameraRoll).filter(Boolean)));
      const sndRolls = Array.from(new Set(dayTakes.map((t) => t.soundRoll).filter(Boolean)));
      if (camRolls.length > 0) setCameraRollsSummary(camRolls.join('، '));
      if (sndRolls.length > 0) setSoundRollsSummary(sndRolls.join('، '));
    }
  }, [showForm, shootDay, continuityTakes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sceneNotes.trim()) return;
    setSaving(true);
    try {
      await onCreateReport({
        shootDay,
        dateIso: new Date().toISOString().slice(0, 10),
        plannedEighths,
        shotEighths,
        plannedSetups,
        completedSetups,
        wrapTime,
        delayMinutes,
        delayReason: delayReason.trim(),
        cameraRollsSummary: cameraRollsSummary.trim() || undefined,
        soundRollsSummary: soundRollsSummary.trim() || undefined,
        mealPenalties: Math.max(0, Number(mealPenalties) || 0),
        safetyLog: safetyLog.trim() || undefined,
        sceneNotes: sceneNotes.trim(),
        authorName,
      });
      setDelayReason('');
      setSceneNotes('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      'clacket-dpr-reports.csv',
      [
        'روز',
        'تاریخ',
        'برنامه (هشتم)',
        'ضبط‌شده (هشتم)',
        'پلان برنامه',
        'پلان انجام',
        'Wrap',
        'تاخیر (دقیقه)',
        'علت تاخیر',
        'رول دوربین',
        'رول صدا',
        'جریمه غذا',
        'گزارش ایمنی',
        'یادداشت صحنه',
      ],
      reports.map((r) => [
        r.shootDay,
        r.dateIso,
        r.plannedEighths,
        r.shotEighths,
        r.plannedSetups,
        r.completedSetups,
        r.wrapTime,
        r.delayMinutes,
        r.delayReason ?? '',
        r.cameraRollsSummary ?? '',
        r.soundRollsSummary ?? '',
        r.mealPenalties ?? 0,
        r.safetyLog ?? '',
        r.sceneNotes ?? '',
      ])
    );
  };

  return (
    <div className="studio-stack">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">گزارش‌های روزانه صحنه (DPR)</h1>
          <p className="text-xs text-ink-secondary mt-1">
            مقایسه صفحات برنامه‌ریزی‌شده و ضبط‌شده، رول‌های دوربین/صدا، ایمنی صحنه، جریمه غذا و چاپ تاریخی هر روز
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reports.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl bg-surface-elevated border border-line hover:border-accent-border text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-accent-text" />
              خروجی CSV
            </button>
          )}
          {onPrintDpr && reports.length > 0 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onPrintDpr(undefined)}
              className="px-3.5 py-2 rounded-xl bg-surface-elevated border border-line hover:border-accent-border text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-accent-text" />
              چاپ کل گزارش‌ها
            </motion.button>
          )}
          {canCreate && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowForm((v) => !v)}
              className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap w-fit transition-colors"
            >
              <Plus className="w-4 h-4" />
              ثبت گزارش پایان روز (DPR)
            </motion.button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showForm && canCreate && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onSubmit={handleSubmit}
            className="studio-surface border-accent-border studio-card-pad rounded-2xl space-y-4"
          >
            <h2 className="font-display text-sm font-bold text-ink">
              فرم ثبت گزارش پایان روز فیلم‌برداری (DPR کامل)
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">روز فیلم‌برداری</label>
                <input
                  type="number"
                  value={shootDay}
                  onChange={(e) => setShootDay(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">برنامه (هشتم صفحه)</label>
                <input
                  type="number"
                  value={plannedEighths}
                  onChange={(e) => setPlannedEighths(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">گرفته‌شده (هشتم)</label>
                <input
                  type="number"
                  value={shotEighths}
                  onChange={(e) => setShotEighths(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">پلان انجام‌شده / کل</label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={completedSetups}
                    onChange={(e) => setCompletedSetups(Number(e.target.value))}
                    className="w-full h-9 px-2 rounded-xl studio-input text-xs tabular-nums-mono"
                  />
                  <span className="text-ink-muted">/</span>
                  <input
                    type="number"
                    value={plannedSetups}
                    onChange={(e) => setPlannedSetups(Number(e.target.value))}
                    className="w-full h-9 px-2 rounded-xl studio-input text-xs tabular-nums-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">ساعت پایان (Wrap)</label>
                <input
                  value={wrapTime}
                  onChange={(e) => setWrapTime(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">رول‌های دوربین (خودکار)</label>
                <input
                  value={cameraRollsSummary}
                  onChange={(e) => setCameraRollsSummary(e.target.value)}
                  placeholder="A015، A016"
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">رول‌های صدا (خودکار)</label>
                <input
                  value={soundRollsSummary}
                  onChange={(e) => setSoundRollsSummary(e.target.value)}
                  placeholder="S012"
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">تعداد جریمه تاخیر غذا</label>
                <input
                  type="number"
                  min={0}
                  value={mealPenalties}
                  onChange={(e) => setMealPenalties(Number(e.target.value) || 0)}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">تاخیر (دقیقه)</label>
                <input
                  type="number"
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">علت تاخیر (در صورت وجود)</label>
                <input
                  value={delayReason}
                  onChange={(e) => setDelayReason(e.target.value)}
                  placeholder="مثلاً اصلاح نور یا جابه‌جایی تجهیزات"
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">گزارش ایمنی صحنه (Safety Log)</label>
                <input
                  value={safetyLog}
                  onChange={(e) => setSafetyLog(e.target.value)}
                  placeholder="بدون حادثه ایمنی / توضیحات"
                  className="w-full h-9 px-3 rounded-xl studio-input text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-ink-secondary mb-1">
                خلاصه گزارش صحنه و تحویل راش
              </label>
              <textarea
                required
                rows={3}
                value={sceneNotes}
                onChange={(e) => setSceneNotes(e.target.value)}
                placeholder="وضعیت سکانس‌های پایان‌یافته، کارت‌های تحویل‌شده به DIT و تذکرات فردا..."
                className="w-full p-3 rounded-xl studio-input text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-ink-secondary hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                انصراف
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'در حال ثبت...' : 'انتشار گزارش روزانه'}
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Reports List */}
      <div className="space-y-4">
        {reports.length === 0 ? (
          <div className="studio-surface rounded-2xl p-10 text-center space-y-2">
            <FileSpreadsheet className="w-8 h-8 text-ink-muted mx-auto" />
            <p className="text-sm text-ink-secondary">هنوز گزارش روزانه‌ای ثبت نشده است.</p>
          </div>
        ) : (
          reports.map((rep) => {
            const pageDelta = rep.shotEighths - rep.plannedEighths;
            const setupDelta = rep.completedSetups - rep.plannedSetups;
            const ahead = pageDelta >= 0;

            return (
              <div key={rep.reportId} className="studio-surface studio-card-pad rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-line">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
                    <span className="font-display">گزارش روز {toPersianDigits(rep.shootDay)}</span>
                    <span aria-hidden="true" className="text-ink-muted">·</span>
                    <span className="text-xs font-normal text-ink-secondary">
                      {formatJalaliDate(rep.dateIso, 'long')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
                    <span className="inline-flex items-center gap-1 tabular-nums-mono">
                      <Clock className="w-3.5 h-3.5 text-accent-text" /> Wrap: {rep.wrapTime}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{rep.authorName}</span>
                    {onPrintDpr && (
                      <button
                        type="button"
                        onClick={() => onPrintDpr(rep)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-elevated px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-accent-border cursor-pointer"
                      >
                        <Printer className="w-3 h-3 text-accent-text" />
                        چاپ این روز
                      </button>
                    )}
                    {canCreate && onUpdateReport && editingReportId !== rep.reportId && (
                      <button
                        type="button"
                        onClick={() => startEditReport(rep)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-elevated px-2 py-1 text-[11px] font-semibold text-ink hover:border-accent-border cursor-pointer"
                      >
                        <Pencil className="w-3 h-3 text-accent-text" />
                        ویرایش
                      </button>
                    )}
                    {canDelete && onDeleteReport && (
                      confirmDeleteId === rep.reportId ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteReport(rep.reportId);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                        >
                          تایید حذف؟
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rep.reportId)}
                          title="حذف گزارش"
                          className="p-1 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {editingReportId === rep.reportId && (
                  <div className="rounded-xl border border-accent-border bg-surface-elevated/50 p-3.5 space-y-3 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-ink-secondary mb-1">گرفته‌شده (هشتم)</label>
                        <input
                          type="number"
                          value={editShotEighths}
                          onChange={(e) => setEditShotEighths(Number(e.target.value))}
                          className="w-full h-8 px-2.5 rounded-lg studio-input tabular-nums-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-secondary mb-1">پلان انجام‌شده</label>
                        <input
                          type="number"
                          value={editCompletedSetups}
                          onChange={(e) => setEditCompletedSetups(Number(e.target.value))}
                          className="w-full h-8 px-2.5 rounded-lg studio-input tabular-nums-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-secondary mb-1">ساعت Wrap</label>
                        <input
                          value={editWrapTime}
                          onChange={(e) => setEditWrapTime(e.target.value)}
                          className="w-full h-8 px-2.5 rounded-lg studio-input tabular-nums-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-secondary mb-1">تاخیر (دقیقه)</label>
                        <input
                          type="number"
                          value={editDelayMinutes}
                          onChange={(e) => setEditDelayMinutes(Number(e.target.value))}
                          className="w-full h-8 px-2.5 rounded-lg studio-input tabular-nums-mono"
                        />
                      </div>
                    </div>
                    <input
                      value={editDelayReason}
                      onChange={(e) => setEditDelayReason(e.target.value)}
                      placeholder="علت تاخیر..."
                      className="w-full h-8 px-2.5 rounded-lg studio-input"
                    />
                    <textarea
                      rows={2}
                      value={editSceneNotes}
                      onChange={(e) => setEditSceneNotes(e.target.value)}
                      className="w-full p-2.5 rounded-lg studio-input"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingReportId(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-ink-secondary hover:text-ink cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> انصراف
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => commitEditReport(rep.reportId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1 font-bold text-accent-ink cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" /> ذخیره تغییرات
                      </button>
                    </div>
                  </div>
                )}

                {/* Variance Metrics Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="studio-inset rounded-xl p-4 space-y-1">
                    <div className="text-[11px] text-ink-secondary">عملکرد صفحات فیلمنامه</div>
                    <div className="text-sm font-semibold text-ink tabular-nums-mono">
                      {formatScriptEighths(rep.shotEighths)} از {formatScriptEighths(rep.plannedEighths)}
                    </div>
                    <div
                      className={`text-xs inline-flex items-center gap-1 tabular-nums-mono font-medium ${
                        ahead ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {ahead ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                      {ahead ? '+' : ''}
                      {formatScriptEighths(pageDelta)} {ahead ? 'جلوتر از برنامه' : 'عقب‌تر از برنامه'}
                    </div>
                  </div>

                  <div className="studio-inset rounded-xl p-4 space-y-1">
                    <div className="text-[11px] text-ink-secondary">پلان‌های فیلم‌برداری‌شده (Setups)</div>
                    <div className="text-sm font-semibold text-ink tabular-nums-mono">
                      {toPersianDigits(rep.completedSetups)} از {toPersianDigits(rep.plannedSetups)} پلان
                    </div>
                    <div
                      className={`text-xs tabular-nums-mono font-medium ${
                        setupDelta >= 0 ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      اختلاف: {setupDelta >= 0 ? '+' : ''}
                      {toPersianDigits(setupDelta)} پلان
                    </div>
                  </div>

                  <div className="studio-inset rounded-xl p-4 space-y-1">
                    <div className="text-[11px] text-ink-secondary">مجموع تاخیر صحنه</div>
                    <div className="text-sm font-semibold text-ink tabular-nums-mono">
                      {toPersianDigits(rep.delayMinutes)} دقیقه
                    </div>
                    <div className="text-xs text-ink-muted truncate">
                      {rep.delayReason || 'بدون تاخیر بحرانی'}
                    </div>
                  </div>
                </div>

                {/* Camera/Sound Rolls + Safety + Meal Penalties Row */}
                {(rep.cameraRollsSummary || rep.soundRollsSummary || rep.safetyLog || (rep.mealPenalties ?? 0) > 0) && (
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-secondary bg-surface-elevated/40 rounded-xl px-3.5 py-2 border border-line">
                    {rep.cameraRollsSummary && (
                      <span className="inline-flex items-center gap-1 tabular-nums-mono">
                        <Camera className="w-3.5 h-3.5 text-sky-400" />
                        رول دوربین: <strong className="text-ink">{rep.cameraRollsSummary}</strong>
                      </span>
                    )}
                    {rep.soundRollsSummary && (
                      <span className="inline-flex items-center gap-1 tabular-nums-mono">
                        <Disc className="w-3.5 h-3.5 text-violet-400" />
                        رول صدا: <strong className="text-ink">{rep.soundRollsSummary}</strong>
                      </span>
                    )}
                    {(rep.mealPenalties ?? 0) > 0 && (
                      <span className="text-rose-400 font-semibold tabular-nums-mono">
                        جریمه تاخیر غذا: {toPersianDigits(rep.mealPenalties ?? 0)} مورد
                      </span>
                    )}
                    {rep.safetyLog && (
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />
                        ایمنی: {rep.safetyLog}
                      </span>
                    )}
                  </div>
                )}

                <p className="text-xs text-ink-secondary leading-relaxed">{rep.sceneNotes}</p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
