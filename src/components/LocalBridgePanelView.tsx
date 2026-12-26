import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FileCode,
  HardDrive,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  BridgeJobManifest,
  ContinuityTake,
  DitBackupLog,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import {
  generatePremiereExtendScript,
  generateResolvePythonScript,
  triggerTextDownload,
} from '../utils/nleExporters';
import { formatJalaliDate, toPersianDigits } from '../utils/jalali';

interface LocalBridgePanelViewProps {
  projectId: string;
  projectTitle: string;
  scenes: ScheduleScene[];
  takes: ContinuityTake[];
  backupLogs?: DitBackupLog[];
  effectiveRole?: RoleLevel;
  userName?: string;
  onCreateBackupLog?: (
    payload: Omit<DitBackupLog, 'backupId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleVerified321?: (backupId: string, verified321: boolean) => Promise<void>;
  onDeleteBackupLog?: (backupId: string) => Promise<void>;
}

export const LocalBridgePanelView: React.FC<LocalBridgePanelViewProps> = ({
  projectId,
  projectTitle,
  scenes,
  takes,
  backupLogs = [],
  effectiveRole = 'L3',
  userName = 'اپراتور DIT',
  onCreateBackupLog,
  onToggleVerified321,
  onDeleteBackupLog,
}) => {
  const [agentStatus, setAgentStatus] = useState<'unknown' | 'online' | 'offline'>('unknown');
  const [targetApp, setTargetApp] = useState<'premiere' | 'resolve' | 'auto_ingest'>('resolve');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  // DIT 3-2-1 Backup Log form state
  const [showAddLog, setShowAddLog] = useState(false);
  const [shootDay, setShootDay] = useState<number>(scenes[0]?.shootDay ?? 12);
  const [sceneNumber, setSceneNumber] = useState<string>(scenes[0]?.sceneNumber ?? '12A');
  const [cardLabel, setCardLabel] = useState<string>(takes[0]?.cameraRoll ?? 'A016');
  const [proxyFormat, setProxyFormat] = useState<'ProRes422Proxy_1080p' | 'H264_1080p'>(
    'ProRes422Proxy_1080p'
  );
  const [drivePrimary, setDrivePrimary] = useState('/Volumes/CLACKET_RAID_MAIN');
  const [driveBackup, setDriveBackup] = useState('/Volumes/CLACKET_SHUTTLE_B');
  const [driveOffsite, setDriveOffsite] = useState('/Volumes/CLACKET_CLOUD_ARCHIVE');
  const [checksumAlgorithm, setChecksumAlgorithm] = useState<'xxHash64' | 'SHA-256'>('xxHash64');
  const [checksumHash, setChecksumHash] = useState('');
  const [verified321, setVerified321] = useState(true);
  const [logNotes, setLogNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canLogBackup = effectiveRole === 'L1' || effectiveRole === 'L2' || effectiveRole === 'L3';
  const canDeleteBackup = effectiveRole === 'L1';

  const manifest = useMemo(() => {
    const job: BridgeJobManifest = {
      jobId: `job_${projectId}`,
      projectTitle,
      shootDay: scenes[0]?.shootDay ?? 12,
      sceneNumber: scenes[0]?.sceneNumber ?? '12A',
      cardLabel: takes[0]?.cameraRoll ?? 'A015',
      drivePrimary: '/Volumes/CLACKET_RAID_MAIN',
      driveBackup: '/Volumes/CLACKET_SHUTTLE_B',
      driveOffsite: '/Volumes/CLACKET_CLOUD_ARCHIVE',
      checksumAlgorithm: 'SHA-256',
      proxyFormat: 'ProRes422Proxy_1080p',
      createXmlTimeline: true,
      createdAtIso: new Date().toISOString(),
    };
    return {
      bridgeVersion: '4.1.0',
      projectId,
      targetApp,
      job,
      takes: takes.map((t) => ({
        takeId: t.takeId,
        sceneNumber: t.sceneNumber,
        shotNumber: t.shotNumber,
        takeNumber: t.takeNumber,
        cameraRoll: t.cameraRoll,
        soundRoll: t.soundRoll,
        lensSpec: t.lensSpec,
        durationSec: t.durationSec,
        isCircleTake: t.isCircleTake,
        continuityNotes: t.continuityNotes,
      })),
    };
  }, [projectId, projectTitle, scenes, takes, targetApp]);

  const probeLocalAgent = async () => {
    setProbing(true);
    setStatusMessage(null);
    try {
      const res = await fetch('http://127.0.0.1:47820/health');
      if (res.ok) {
        setAgentStatus('online');
        setStatusMessage('ایجنت محلی تدوین روی پورت ۴۷۸۲۰ آماده دریافت دستور است.');
      } else {
        setAgentStatus('offline');
        setStatusMessage('ایجنت پاسخ نداد؛ از فایل مانیفست و اسکریپت مستقیم زیر استفاده کنید.');
      }
    } catch {
      setAgentStatus('offline');
      setStatusMessage(
        'ایجنت محلی فعال نیست (در محیط وب عادی است؛ اسکریپت‌های آماده را دانلود و داخل نرم‌افزار تدوین اجرا کنید).'
      );
    } finally {
      setProbing(false);
    }
  };

  const pushToLocalAgent = async () => {
    setProbing(true);
    setStatusMessage(null);
    try {
      const res = await fetch('http://127.0.0.1:47820/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(manifest),
      });
      if (!res.ok) throw new Error('Agent rejected');
      setAgentStatus('online');
      setStatusMessage('بسته همگام‌سازی کلاکت با موفقیت به ایجنت محلی ارسال شد.');
    } catch {
      setAgentStatus('offline');
      setStatusMessage(
        'ارسال مستقیم به ایجنت ممکن نشد؛ لطفاً فایل .json و اسکریپت .py/.jsx را دانلود کنید.'
      );
    } finally {
      setProbing(false);
    }
  };

  const handleSaveBackupLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateBackupLog || !cardLabel.trim()) return;
    setSavingLog(true);
    try {
      await onCreateBackupLog({
        shootDay: Math.max(1, Number(shootDay) || 1),
        sceneNumber: sceneNumber.trim() || '1',
        cardLabel: cardLabel.trim(),
        drivePrimary: drivePrimary.trim() || 'RAID_MAIN',
        driveBackup: driveBackup.trim() || 'SHUTTLE_B',
        driveOffsite: driveOffsite.trim(),
        checksumAlgorithm,
        checksumHash: checksumHash.trim(),
        proxyFormat,
        verified321,
        loggedByName: userName,
        notes: logNotes.trim(),
      });
      setChecksumHash('');
      setLogNotes('');
      setShowAddLog(false);
      setStatusMessage(`گزارش بکاپ کارت ${cardLabel.trim()} با موفقیت در Firestore ثبت شد.`);
    } finally {
      setSavingLog(false);
    }
  };

  const verifiedCount = useMemo(
    () => backupLogs.filter((l) => l.verified321).length,
    [backupLogs]
  );

  return (
    <div className="space-y-5" dir="rtl">
      <div className="studio-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink font-display">
                پل اتصال محلی به سیستم تدوین و DIT (Local Bridge Agent)
              </h2>
              <p className="text-xs text-ink-muted">
                ساخت خودکار Binهای سکانس و نشانه‌گذاری Circle Take در Adobe Premiere و DaVinci Resolve
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="نرم‌افزار هدف"
              value={targetApp}
              onChange={(e) => setTargetApp(e.target.value as 'premiere' | 'resolve' | 'auto_ingest')}
              className="h-9 px-3 rounded-xl studio-input text-xs"
            >
              <option value="resolve">DaVinci Resolve Studio (.py)</option>
              <option value="premiere">Adobe Premiere Pro (.jsx)</option>
              <option value="auto_ingest">DIT Auto-Ingest Manifest</option>
            </select>

            <button
              type="button"
              disabled={probing}
              onClick={() => void probeLocalAgent()}
              className="h-9 px-3.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
              <span>بررسی پورت ۴۷۸۲۰</span>
            </button>

            <button
              type="button"
              disabled={probing}
              onClick={() => void pushToLocalAgent()}
              className="h-9 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PlugZap className="w-3.5 h-3.5" />
              <span>ارسال به ایجنت</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
              agentStatus === 'online'
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                : 'bg-surface-inset border-line text-ink-secondary'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <button
            type="button"
            onClick={() =>
              triggerTextDownload(
                `Clacket_Bridge_Manifest_${projectId}.json`,
                JSON.stringify(manifest, null, 2),
                'application/json;charset=utf-8'
              )
            }
            className="p-4 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-right space-y-1.5 cursor-pointer transition"
          >
            <div className="flex items-center justify-between font-bold text-ink">
              <span>مانیفست JSON پروژه</span>
              <Download className="w-4 h-4 text-accent-text" />
            </div>
            <p className="text-[11px] text-ink-muted">
              شامل {toPersianDigits(takes.length)} برداشت و {toPersianDigits(scenes.length)} سکانس برای اسکریپت‌های NLE
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerTextDownload(
                `clacket_premiere_sync_${projectId}.jsx`,
                generatePremiereExtendScript(takes, projectId)
              )
            }
            className="p-4 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-right space-y-1.5 cursor-pointer transition"
          >
            <div className="flex items-center justify-between font-bold text-ink">
              <span>اسکریپت ExtendScript (.jsx)</span>
              <FileCode className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-[11px] text-ink-muted">
              اجرای مستقیم در Adobe Premiere Pro برای ساخت خودکار Binهای هر سکانس
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerTextDownload(
                `resolve_clacket_import_${projectId}.py`,
                generateResolvePythonScript(projectId)
              )
            }
            className="p-4 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-right space-y-1.5 cursor-pointer transition"
          >
            <div className="flex items-center justify-between font-bold text-ink">
              <span>اسکریپت Resolve Python (.py)</span>
              <FileCode className="w-4 h-4 text-sky-500" />
            </div>
            <p className="text-[11px] text-ink-muted">
              ایجاد ساختار پوشه‌ها داخل Media Pool نرم‌افزار DaVinci Resolve
            </p>
          </button>
        </div>

        <pre
          dir="ltr"
          className="h-44 overflow-auto p-3 rounded-xl bg-surface-inset border border-line text-[11px] font-mono text-ink-secondary leading-relaxed"
        >
          {JSON.stringify(manifest, null, 2)}
        </pre>
      </div>

      {/* Persistent Cloud DIT 3-2-1 Backup Log */}
      <div className="studio-surface rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-accent-text" />
            <div>
              <h3 className="font-display text-sm font-bold text-ink">
                دفتر ثبت و تایید بکاپ ۳-۲-۱ (DIT Cloud Backup Log)
              </h3>
              <p className="text-[11px] text-ink-secondary mt-0.5 tabular-nums-mono">
                {toPersianDigits(backupLogs.length)} کارت ثبت‌شده · {toPersianDigits(verifiedCount)} تایید ۳-۲-۱
              </p>
            </div>
          </div>

          {canLogBackup && onCreateBackupLog && (
            <button
              type="button"
              onClick={() => setShowAddLog((v) => !v)}
              className="h-8 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              ثبت بکاپ کارت جدید
            </button>
          )}
        </div>

        {showAddLog && onCreateBackupLog && (
          <form
            onSubmit={handleSaveBackupLog}
            className="p-4 border-b border-line bg-surface-elevated/40 space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] text-ink-secondary mb-1">روز فیلم‌برداری</label>
                <input
                  type="number"
                  min={1}
                  value={shootDay}
                  onChange={(e) => setShootDay(Number(e.target.value) || 1)}
                  className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-secondary mb-1">سکانس</label>
                <input
                  value={sceneNumber}
                  onChange={(e) => setSceneNumber(e.target.value)}
                  placeholder="12A"
                  className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-secondary mb-1">کد رول / کارت *</label>
                <input
                  required
                  value={cardLabel}
                  onChange={(e) => setCardLabel(e.target.value)}
                  placeholder="A016"
                  className="w-full h-9 px-2.5 rounded-xl studio-input tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-secondary mb-1">فرمت پروکسی</label>
                <select
                  value={proxyFormat}
                  onChange={(e) =>
                    setProxyFormat(e.target.value as 'ProRes422Proxy_1080p' | 'H264_1080p')
                  }
                  className="w-full h-9 px-2.5 rounded-xl studio-input"
                >
                  <option value="ProRes422Proxy_1080p">ProRes 422 Proxy 1080p</option>
                  <option value="H264_1080p">H.264 1080p</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-ink-secondary mb-1">الگوریتم Checksum</label>
                <select
                  value={checksumAlgorithm}
                  onChange={(e) => setChecksumAlgorithm(e.target.value as 'xxHash64' | 'SHA-256')}
                  className="w-full h-9 px-2.5 rounded-xl studio-input"
                >
                  <option value="xxHash64">xxHash64 (Silverstack / ShotPut)</option>
                  <option value="SHA-256">SHA-256</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={drivePrimary}
                onChange={(e) => setDrivePrimary(e.target.value)}
                placeholder="درایو اصلی (Primary RAID)"
                dir="ltr"
                className="h-9 px-3 rounded-xl studio-input font-mono text-[11px]"
              />
              <input
                value={driveBackup}
                onChange={(e) => setDriveBackup(e.target.value)}
                placeholder="درایو پشتیبان (Shuttle B)"
                dir="ltr"
                className="h-9 px-3 rounded-xl studio-input font-mono text-[11px]"
              />
              <input
                value={driveOffsite}
                onChange={(e) => setDriveOffsite(e.target.value)}
                placeholder="آرشیو خارج از صحنه / LTO (اختیاری)"
                dir="ltr"
                className="h-9 px-3 rounded-xl studio-input font-mono text-[11px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <input
                value={checksumHash}
                onChange={(e) => setChecksumHash(e.target.value)}
                placeholder="کد Checksum / Hash تاییدشده..."
                dir="ltr"
                className="h-9 px-3 rounded-xl studio-input font-mono text-[11px]"
              />
              <input
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="یادداشت DIT (مثلاً بدون فریم خراب)..."
                className="h-9 px-3 rounded-xl studio-input"
              />
              <label className="flex items-center gap-2 cursor-pointer text-ink">
                <input
                  type="checkbox"
                  checked={verified321}
                  onChange={(e) => setVerified321(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span className="font-semibold">تایید کامل قاعده بکاپ ۳-۲-۱</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddLog(false)}
                className="px-3 py-1.5 text-ink-secondary hover:text-ink cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingLog}
                className="px-4 py-1.5 rounded-xl bg-accent text-accent-ink font-bold cursor-pointer disabled:opacity-60"
              >
                {savingLog ? 'در حال ثبت...' : 'ذخیره در دفتر DIT'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-line text-[11px] text-ink-muted">
                <th className="py-3 px-4 font-medium">روز / رول دوربین</th>
                <th className="py-3 px-3 font-medium">سکانس / پروکسی</th>
                <th className="py-3 px-3 font-medium">درایوهای مقصد</th>
                <th className="py-3 px-3 font-medium">Checksum</th>
                <th className="py-3 px-3 font-medium">اپراتور / تاریخ</th>
                <th className="py-3 px-4 font-medium text-left">وضعیت ۳-۲-۱</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-xs">
              {backupLogs.map((log) => (
                <tr key={log.backupId} className="hover:bg-surface-hover transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-bold text-ink tabular-nums-mono">{log.cardLabel}</div>
                    <div className="text-[10px] text-ink-muted tabular-nums-mono">
                      روز {toPersianDigits(log.shootDay)}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="font-semibold text-ink tabular-nums-mono">
                      سکانس {toPersianDigits(log.sceneNumber || '—')}
                    </div>
                    <div className="text-[10px] font-mono text-ink-muted">{log.proxyFormat}</div>
                  </td>
                  <td className="py-3 px-3 text-[11px] font-mono text-ink-secondary">
                    <div>1: {log.drivePrimary}</div>
                    <div>2: {log.driveBackup}</div>
                    {log.driveOffsite && <div>3: {log.driveOffsite}</div>}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-ink-secondary">
                    <div className="font-bold text-ink">{log.checksumAlgorithm}</div>
                    <div className="truncate max-w-[140px]">{log.checksumHash || '—'}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="text-ink">{log.loggedByName}</div>
                    <div className="text-[10px] text-ink-muted">
                      {log.createdAt ? formatJalaliDate(log.createdAt.toDate(), 'short') : 'به‌روز'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-left whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {canLogBackup && onToggleVerified321 ? (
                        <button
                          type="button"
                          onClick={() => void onToggleVerified321(log.backupId, !log.verified321)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            log.verified321
                              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400'
                              : 'border-amber-500/40 bg-amber-500/12 text-amber-400'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {log.verified321 ? 'تایید ۳-۲-۱' : 'ناقص'}
                        </button>
                      ) : (
                        <span className={log.verified321 ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                          {log.verified321 ? 'تایید ۳-۲-۱' : 'ناقص'}
                        </span>
                      )}
                      {canDeleteBackup && onDeleteBackupLog && (
                        confirmDeleteId === log.backupId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteBackupLog(log.backupId);
                            }}
                            onBlur={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 rounded-lg bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                          >
                            تایید حذف
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(log.backupId)}
                            title="حذف رکورد بکاپ"
                            className="p-1 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {backupLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-ink-muted">
                    هنوز بکاپ کارتی برای این پروژه ثبت نشده است. با دکمه «ثبت بکاپ کارت جدید» وضعیت بکاپ ۳-۲-۱ را ثبت کنید.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
