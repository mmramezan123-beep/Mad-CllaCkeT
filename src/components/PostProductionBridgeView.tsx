import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileCode2,
  FolderTree,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ContinuityTake,
  FestivalStatus,
  FestivalTarget,
  FestivalTier,
  PostStage,
  PostStageStatus,
  RoleLevel,
  ScheduleScene,
  StoryboardShot,
} from '../types/clacket';
import {
  buildAutoIngestTree,
  generateAutoIngestShellScript,
  generateCmx3600Edl,
  generateDaVinciAle,
  generatePremiereFcp7Xml,
  triggerTextDownload,
} from '../utils/nleExporters';
import { toPersianDigits } from '../utils/jalali';

interface PostProductionBridgeViewProps {
  effectiveRole: RoleLevel;
  projectTitle: string;
  scenes: ScheduleScene[];
  shots: StoryboardShot[];
  takes: ContinuityTake[];
  postStages: PostStage[];
  festivalTargets: FestivalTarget[];
  onUpdatePostStage: (
    stageId: string,
    patch: Partial<Pick<PostStage, 'status' | 'progressPercent' | 'notes'>>
  ) => Promise<void>;
  onCreateFestivalTarget: (
    payload: Omit<FestivalTarget, 'targetId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateFestivalStatus: (targetId: string, status: FestivalStatus) => Promise<void>;
  onDeleteFestivalTarget: (targetId: string) => Promise<void>;
}

const POST_STATUS_LABELS: Record<PostStageStatus, string> = {
  pending: 'در صف',
  in_progress: 'در حال اجرا',
  review: 'آماده بازبینی',
  approved: 'تایید نهایی',
};

const FEST_STATUS_ORDER: FestivalStatus[] = [
  'research',
  'epk_prep',
  'submitted',
  'selected',
];
const FEST_STATUS_LABELS: Record<FestivalStatus, string> = {
  research: 'برنامه‌ریزی و بررسی',
  epk_prep: 'آماده‌سازی EPK',
  submitted: 'ارسال شده',
  selected: 'منتخب رسمی',
};

export const PostProductionBridgeView: React.FC<PostProductionBridgeViewProps> = ({
  effectiveRole,
  projectTitle,
  scenes,
  shots,
  takes,
  postStages,
  festivalTargets,
  onUpdatePostStage,
  onCreateFestivalTarget,
  onUpdateFestivalStatus,
  onDeleteFestivalTarget,
}) => {
  const canEditPost = effectiveRole !== 'L4';
  const isL1 = effectiveRole === 'L1';

  const [exportFormat, setExportFormat] = useState<'xml' | 'ale' | 'edl'>('xml');
  const [festName, setFestName] = useState('');
  const [festTier, setFestTier] = useState<FestivalTier>('A-List');
  const [festCountry, setFestCountry] = useState('');
  const [festDeadline, setFestDeadline] = useState('2026-10-15');
  const [epkState, setEpkState] = useState({
    poster: true,
    trailer: true,
    dcp: false,
    subtitlesEn: true,
    synopsisPress: true,
  });

  const exportPreview = useMemo(() => {
    if (exportFormat === 'xml') return generatePremiereFcp7Xml(takes, projectTitle, 24);
    if (exportFormat === 'ale') return generateDaVinciAle(takes, projectTitle, 24);
    return generateCmx3600Edl(takes, projectTitle, 24);
  }, [exportFormat, takes, projectTitle]);

  const ingestTree = useMemo(
    () => buildAutoIngestTree(scenes, shots, takes),
    [scenes, shots, takes]
  );

  const sortedStages = useMemo(
    () => [...postStages].sort((a, b) => a.orderIndex - b.orderIndex),
    [postStages]
  );

  const handleDownloadExport = () => {
    if (exportFormat === 'xml') {
      triggerTextDownload(`${projectTitle}_Premiere_FCP7.xml`, exportPreview, 'application/xml;charset=utf-8');
    } else if (exportFormat === 'ale') {
      triggerTextDownload(`${projectTitle}_DaVinci.ale`, exportPreview);
    } else {
      triggerTextDownload(`${projectTitle}_CMX3600.edl`, exportPreview);
    }
  };

  const handleDownloadIngestSh = () => {
    const sh = generateAutoIngestShellScript(ingestTree, projectTitle);
    triggerTextDownload('clacket_auto_ingest.sh', sh);
  };

  const handleAddFestival = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!festName.trim()) return;
    await onCreateFestivalTarget({
      name: festName.trim(),
      tier: festTier,
      country: festCountry.trim() || 'بین‌المللی',
      deadlineIso: festDeadline,
      status: 'research',
      feeToman: 0,
      notes: 'پیشنهاد ارسال نسخه نهایی پس از اصلاح رنگ و میکس صدا (DCP 4K + EPK)',
    });
    setFestName('');
    setFestCountry('');
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* NLE Export + Auto-Ingest */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 studio-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink font-display flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-accent-text" />
              خروجی مستقیم تایم‌لاین تدوین (Premiere XML / Resolve ALE / CMX3600)
            </h2>

            <div className="flex items-center gap-1.5">
              {(['xml', 'ale', 'edl'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono uppercase cursor-pointer ${
                    exportFormat === fmt
                      ? 'bg-accent text-accent-ink font-bold'
                      : 'bg-surface-inset border border-line text-ink-secondary'
                  }`}
                >
                  {fmt}
                </button>
              ))}
              <button
                type="button"
                onClick={handleDownloadExport}
                className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود</span>
              </button>
            </div>
          </div>

          <pre
            dir="ltr"
            className="h-56 overflow-auto p-3 rounded-xl bg-surface-inset border border-line text-[11px] font-mono text-ink-secondary leading-relaxed"
          >
            {exportPreview}
          </pre>
        </div>

        <div className="xl:col-span-5 studio-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink font-display flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-accent-text" />
              ساختار پوشه Auto-Ingest سر صحنه
            </h2>
            <button
              type="button"
              onClick={handleDownloadIngestSh}
              className="h-8 px-3 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-accent-text" />
              <span>اسکریپت .sh</span>
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto space-y-2 text-xs">
            {ingestTree.map((node) => (
              <div
                key={`${node.dayLabel}_${node.sceneNumber}`}
                className="p-2.5 rounded-xl bg-surface-inset border border-line space-y-1"
              >
                <div className="font-mono font-bold text-ink">
                  {node.dayLabel} / Scene_{node.sceneNumber} — {node.sceneTitle}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {node.shots.map((sh) => (
                    <span
                      key={sh.folderName}
                      className="text-[11px] px-2 py-0.5 rounded bg-surface-elevated border border-line text-ink-secondary font-mono"
                    >
                      {sh.folderName} ({toPersianDigits(sh.circleCount)}★/{toPersianDigits(sh.totalTakes)})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6-Stage Parallel/Linear Post Pipeline */}
      <div className="studio-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink font-display flex items-center gap-2">
            <Layers className="w-4 h-4 text-accent-text" />
            خط تولید پس‌تولید (تدوین، اصلاح رنگ و صداگذاری موازی)
          </h2>
          <span className="text-xs text-ink-muted">
            {toPersianDigits(sortedStages.length)} مرحله استاندارد تا تحویل DCP
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {sortedStages.map((st) => (
            <div key={st.stageId} className="p-4 rounded-xl bg-surface-elevated border border-line space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-surface-inset border border-line text-ink-muted">
                    {st.track !== 'linear' ? 'اجرای موازی رنگ و صدا' : 'خط اصلی'}
                  </span>
                  <h3 className="text-xs font-bold text-ink mt-1">{st.title}</h3>
                  <div className="text-[11px] text-ink-muted">مسئول: {st.ownerName}</div>
                </div>
                <span className="text-xs font-bold text-accent-text tabular-nums-mono">
                  {toPersianDigits(st.progressPercent)}٪
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-surface-inset overflow-hidden">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${st.progressPercent}%` }}
                />
              </div>

              {canEditPost && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <select
                    aria-label={`وضعیت ${st.title}`}
                    value={st.status}
                    onChange={(e) => {
                      const next = e.target.value as PostStageStatus;
                      if (next === 'approved' && effectiveRole === 'L3') return;
                      const pct =
                        next === 'approved' ? 100 : next === 'review' ? 90 : next === 'in_progress' ? 50 : 0;
                      void onUpdatePostStage(st.stageId, { status: next, progressPercent: pct });
                    }}
                    className="h-8 px-2 rounded-lg studio-input text-[11px]"
                  >
                    {(Object.keys(POST_STATUS_LABELS) as PostStageStatus[]).map((sKey) => (
                      <option
                        key={sKey}
                        value={sKey}
                        disabled={sKey === 'approved' && effectiveRole === 'L3'}
                      >
                        {POST_STATUS_LABELS[sKey]}
                      </option>
                    ))}
                  </select>

                  <span className="text-[11px] text-ink-muted truncate">{st.notes}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Festival Strategy & EPK Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 studio-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink font-display flex items-center gap-2">
              <Award className="w-4 h-4 text-accent-text" />
              تقویم جشنواره‌ها و پخش بین‌الملل ({toPersianDigits(festivalTargets.length)})
            </h2>
          </div>

          {(effectiveRole === 'L1' || effectiveRole === 'L2') && (
            <form onSubmit={handleAddFestival} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
              <input
                type="text"
                required
                value={festName}
                onChange={(e) => setFestName(e.target.value)}
                placeholder="نام جشنواره"
                className="h-9 px-2.5 rounded-lg studio-input sm:col-span-2"
              />
              <select
                value={festTier}
                onChange={(e) => setFestTier(e.target.value as FestivalTier)}
                className="h-9 px-2.5 rounded-lg studio-input"
              >
                <option value="A-List">درجه A بین‌المللی</option>
                <option value="National">ملی (فجر / خانه سینما)</option>
                <option value="Regional">منطقه‌ای / ژانر</option>
              </select>
              <input
                type="text"
                value={festCountry}
                onChange={(e) => setFestCountry(e.target.value)}
                placeholder="کشور / شهر"
                className="h-9 px-2.5 rounded-lg studio-input"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-accent text-accent-ink font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت هدف</span>
              </button>
              <input
                type="date"
                value={festDeadline}
                onChange={(e) => setFestDeadline(e.target.value)}
                className="h-9 px-2.5 rounded-lg studio-input sm:col-span-2"
              />
            </form>
          )}

          <div className="space-y-2">
            {festivalTargets.map((ft) => {
              const idx = FEST_STATUS_ORDER.indexOf(ft.status);
              const next = FEST_STATUS_ORDER[(idx + 1) % FEST_STATUS_ORDER.length];
              return (
                <div
                  key={ft.targetId}
                  className="p-3 rounded-xl bg-surface-elevated border border-line flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-ink">{ft.name}</div>
                    <div className="text-[11px] text-ink-muted">
                      {ft.country} · {ft.tier} · ددلاین: {ft.deadlineIso}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(effectiveRole === 'L1' || effectiveRole === 'L2') ? (
                      <button
                        type="button"
                        onClick={() => void onUpdateFestivalStatus(ft.targetId, next)}
                        className="h-8 px-2.5 rounded-lg bg-accent-soft border border-accent-border text-accent-text font-semibold cursor-pointer"
                      >
                        {FEST_STATUS_LABELS[ft.status]}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-surface-inset border border-line text-ink-secondary">
                        {FEST_STATUS_LABELS[ft.status]}
                      </span>
                    )}
                    {isL1 && (
                      <button
                        type="button"
                        onClick={() => void onDeleteFestivalTarget(ft.targetId)}
                        className="h-8 w-8 rounded-lg bg-surface hover:bg-red-500/10 border border-line text-ink-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 studio-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-ink font-display">چک‌لیست پکیج مطبوعاتی (EPK)</h3>
          <div className="space-y-2 text-xs">
            {[
              { key: 'poster' as const, label: 'پوستر رسمی سایز بین‌المللی + لوگو تایپ' },
              { key: 'trailer' as const, label: 'تیزر و تریلر ۲ دقیقه‌ای بدون دیالوگ' },
              { key: 'dcp' as const, label: 'مستر DCP 4K غیررمزنگاری‌شده و KDM تست' },
              { key: 'subtitlesEn' as const, label: 'زیرنویس انگلیسی زمان‌بندی‌شده (.SRT)' },
              { key: 'synopsisPress' as const, label: 'بیانیه کارگردان، بیوگرافی و خلاصه داستان' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setEpkState((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 text-right cursor-pointer ${
                  epkState[item.key]
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-ink'
                    : 'bg-surface-inset border-line text-ink-secondary'
                }`}
              >
                <span>{item.label}</span>
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    epkState[item.key] ? 'text-emerald-500' : 'text-ink-muted'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
