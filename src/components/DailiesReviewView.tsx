import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  ClipboardPlus,
  Cpu,
  Download,
  Film,
  Link2,
  MessageSquarePlus,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  ContinuityTake,
  DailiesComment,
  DailiesReview,
  DailiesReviewStatus,
  DailiesStroke,
  DitBackupLog,
  FestivalStatus,
  FestivalTarget,
  PostStage,
  RoleLevel,
  ScheduleScene,
  StoryboardShot,
} from '../types/clacket';
import { LOCKED_SETS } from '../data/storyboardCatalog';
import {
  formatSecToTimecode,
  generateCm3600Edl,
  sanitizeMediaUrl,
} from '../domain/productionEngines';
import {
  resolveLocalMediaObjectUrl,
  saveLocalMediaFile,
} from '../services/localMediaVault';
import { downloadCsvFile, downloadTextFile } from '../utils/exportFiles';
import { toPersianDigits } from '../utils/jalali';
import { LocalBridgePanelView } from './LocalBridgePanelView';
import { PostProductionBridgeView } from './PostProductionBridgeView';

interface DailiesReviewViewProps {
  roleLevel: RoleLevel;
  userName: string;
  projectId?: string;
  projectTitle?: string;
  scenes: ScheduleScene[];
  shots?: StoryboardShot[];
  takes?: ContinuityTake[];
  reviews: DailiesReview[];
  postStages?: PostStage[];
  festivalTargets?: FestivalTarget[];
  onCreateReview: (
    payload: Omit<
      DailiesReview,
      'reviewId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onAddComment: (review: DailiesReview, comment: DailiesComment) => Promise<void>;
  onToggleCommentResolved: (review: DailiesReview, commentId: string) => Promise<void>;
  onUpdateStatus: (reviewId: string, status: DailiesReviewStatus) => Promise<void>;
  onUpdateMedia?: (
    reviewId: string,
    patch: { videoUrl?: string; localVideoId?: string; fps?: 24 | 25 | 30; durationSec?: number }
  ) => Promise<void>;
  onConvertCommentToTask: (review: DailiesReview, comment: DailiesComment) => Promise<void>;
  onShareToEditingChannel: (review: DailiesReview) => Promise<void>;
  onUpdatePostStage?: (
    stageId: string,
    patch: Partial<Pick<PostStage, 'status' | 'progressPercent' | 'notes'>>
  ) => Promise<void>;
  onCreateFestivalTarget?: (
    payload: Omit<
      FestivalTarget,
      'targetId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onUpdateFestivalStatus?: (targetId: string, status: FestivalStatus) => Promise<void>;
  onDeleteFestivalTarget?: (targetId: string) => Promise<void>;
  ditBackupLogs?: DitBackupLog[];
  onCreateDitBackupLog?: (
    payload: Omit<DitBackupLog, 'backupId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleDitBackupVerified?: (backupId: string, verified321: boolean) => Promise<void>;
  onDeleteDitBackupLog?: (backupId: string) => Promise<void>;
}

const STATUS_META: Record<DailiesReviewStatus, { label: string; cls: string }> = {
  pending_review: {
    label: 'در انتظار بازبینی',
    cls: 'border-amber-500/45 bg-amber-500/15 text-amber-300',
  },
  revision: {
    label: 'نیازمند اصلاح تدوین/رنگ',
    cls: 'border-rose-500/45 bg-rose-500/15 text-rose-300',
  },
  approved: {
    label: 'تایید نهایی (Locked)',
    cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
  },
};

const DRAW_COLORS = ['#f59e0b', '#ef4444', '#10b981', '#38bdf8'];

function renderStrokesToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: DailiesStroke[]
) {
  ctx.clearRect(0, 0, width, height);
  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const pts = stroke.points.map((p) => ({ x: p.x * width, y: p.y * height }));
    if (stroke.tool === 'pen') {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    } else if (stroke.tool === 'box' && pts.length >= 2) {
      const start = pts[0];
      const end = pts[pts.length - 1];
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    } else if (stroke.tool === 'arrow' && pts.length >= 2) {
      const start = pts[0];
      const end = pts[pts.length - 1];
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const headLen = 14;
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - headLen * Math.cos(angle - Math.PI / 6),
        end.y - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        end.x - headLen * Math.cos(angle + Math.PI / 6),
        end.y - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function DailiesReviewView({
  roleLevel,
  userName,
  projectId = 'clacket_main',
  projectTitle = 'پروژه سینمایی کلاکت',
  scenes,
  shots = [],
  takes = [],
  reviews,
  postStages = [],
  festivalTargets = [],
  onCreateReview,
  onAddComment,
  onToggleCommentResolved,
  onUpdateStatus,
  onUpdateMedia,
  onConvertCommentToTask,
  onShareToEditingChannel,
  onUpdatePostStage,
  onCreateFestivalTarget,
  onUpdateFestivalStatus,
  onDeleteFestivalTarget,
  ditBackupLogs = [],
  onCreateDitBackupLog,
  onToggleDitBackupVerified,
  onDeleteDitBackupLog,
}: DailiesReviewViewProps) {
  const canCreate = roleLevel === 'L1' || roleLevel === 'L2';
  const canChangeStatus = roleLevel === 'L1' || roleLevel === 'L2';
  const canComment = roleLevel === 'L1' || roleLevel === 'L2' || roleLevel === 'L3';

  const [activeSubTab, setActiveSubTab] = useState<'dailies' | 'post_bridge' | 'local_bridge'>(
    'dailies'
  );
  const [selectedReviewId, setSelectedReviewId] = useState<string>(reviews[0]?.reviewId ?? '');
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [fps, setFps] = useState<24 | 25 | 30>(24);
  const [commentBody, setCommentBody] = useState<string>('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Real Video Media Resolution
  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [mediaPanelOpen, setMediaPanelOpen] = useState(false);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Telestrator Drawing State
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [drawTool, setDrawTool] = useState<'pen' | 'arrow' | 'box'>('pen');
  const [drawColor, setDrawColor] = useState<string>(DRAW_COLORS[0]);
  const [draftStrokes, setDraftStrokes] = useState<DailiesStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<DailiesStroke | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // New Review Modal State
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSceneNum, setNewSceneNum] = useState(scenes[0]?.sceneNumber ?? '12A');
  const [newVersion, setNewVersion] = useState('v1.0 · Dailies');
  const [newSetId, setNewSetId] = useState(LOCKED_SETS[0]?.id ?? 'set_architect_studio');
  const [newDurationSec, setNewDurationSec] = useState(90);
  const [newCircleTakeRef, setNewCircleTakeRef] = useState('S12A/1A-T3');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newVideoFile, setNewVideoFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!selectedReviewId && reviews.length > 0) {
      setSelectedReviewId(reviews[0].reviewId);
    }
  }, [reviews, selectedReviewId]);

  const activeReview = useMemo(
    () => reviews.find((r) => r.reviewId === selectedReviewId) ?? reviews[0] ?? null,
    [reviews, selectedReviewId]
  );

  const effectiveDuration = Math.max(
    1,
    videoDuration ?? activeReview?.durationSec ?? 60
  );

  // Resolve real video source (local IndexedDB or validated direct URL)
  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;
    setVideoDuration(null);
    setDraftStrokes([]);
    setActiveStroke(null);
    setIsPlaying(false);

    async function loadVideo() {
      if (!activeReview) {
        setResolvedVideoSrc(null);
        return;
      }
      setFps(activeReview.fps ?? 24);
      setMediaUrlInput(activeReview.videoUrl ?? '');
      const firstCommentSec = activeReview.comments[0]?.timecodeSec ?? 0;
      setPlayheadSec(Math.min(firstCommentSec, activeReview.durationSec));

      if (activeReview.localVideoId) {
        const objUrl = await resolveLocalMediaObjectUrl(activeReview.localVideoId);
        if (!cancelled && objUrl) {
          revokedUrl = objUrl;
          setResolvedVideoSrc(objUrl);
          return;
        }
      }
      const safeUrl = sanitizeMediaUrl(activeReview.videoUrl);
      if (!cancelled) {
        setResolvedVideoSrc(safeUrl);
      }
    }

    loadVideo();
    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [activeReview?.reviewId, activeReview?.localVideoId, activeReview?.videoUrl]);

  // Fallback simulation timer only when no real <video> is attached
  useEffect(() => {
    if (resolvedVideoSrc || !isPlaying || !activeReview) return;
    const timer = window.setInterval(() => {
      setPlayheadSec((prev) => {
        const next = prev + 0.1;
        if (next >= effectiveDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [resolvedVideoSrc, isPlaying, activeReview?.reviewId, effectiveDuration]);

  // Sync HTML5 video play/pause
  const togglePlay = () => {
    if (resolvedVideoSrc && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    } else {
      setIsPlaying((v) => !v);
    }
  };

  const seekTo = (sec: number) => {
    const clamped = Math.max(0, Math.min(effectiveDuration, sec));
    setPlayheadSec(clamped);
    if (resolvedVideoSrc && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const stepFrame = (direction: -1 | 1) => {
    setIsPlaying(false);
    if (resolvedVideoSrc && videoRef.current) {
      videoRef.current.pause();
    }
    seekTo(playheadSec + direction * (1 / fps));
  };

  // Compute visible strokes (either user's draft strokes or comments matching current timecode)
  const visibleCommentStrokes = useMemo(() => {
    if (!activeReview) return [];
    const matching = activeReview.comments.filter(
      (c) =>
        c.annotationStrokes &&
        c.annotationStrokes.length > 0 &&
        Math.abs(c.timecodeSec - playheadSec) <= 1.2
    );
    return matching.flatMap((c) => c.annotationStrokes ?? []);
  }, [activeReview, playheadSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const allStrokes = [
      ...visibleCommentStrokes,
      ...draftStrokes,
      ...(activeStroke ? [activeStroke] : []),
    ];
    renderStrokesToCanvas(ctx, canvas.width, canvas.height, allStrokes);
  }, [visibleCommentStrokes, draftStrokes, activeStroke]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawEnabled || !canComment || isLockedForCurrentUser) return;
    if (isPlaying) {
      setIsPlaying(false);
      videoRef.current?.pause();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    setActiveStroke({
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tool: drawTool,
      color: drawColor,
      points: [pt],
    });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStroke) return;
    const pt = getNormalizedPoint(e);
    setActiveStroke((prev) =>
      prev
        ? {
            ...prev,
            points: prev.tool === 'pen' ? [...prev.points, pt] : [prev.points[0], pt],
          }
        : null
    );
  };

  const handleCanvasPointerUp = () => {
    if (!activeStroke) return;
    if (activeStroke.points.length >= 2) {
      setDraftStrokes((prev) => [...prev, activeStroke]);
    }
    setActiveStroke(null);
  };

  const activeSetVisual = useMemo(() => {
    if (!activeReview) return LOCKED_SETS[0];
    return LOCKED_SETS.find((s) => s.id === activeReview.thumbnailSetId) ?? LOCKED_SETS[0];
  }, [activeReview]);

  const isLockedForCurrentUser =
    activeReview?.status === 'approved' && roleLevel !== 'L1';

  const currentTcLabel = activeReview
    ? formatSecToTimecode(playheadSec, fps)
    : '00:00:00:00';

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReview || !commentBody.trim() || !canComment || isLockedForCurrentUser) return;
    setSubmittingComment(true);
    setIsPlaying(false);
    videoRef.current?.pause();
    try {
      const timecode = formatSecToTimecode(playheadSec, fps);
      const newComment: DailiesComment = {
        id: `cm_${Date.now()}`,
        timecode,
        timecodeSec: Number(playheadSec.toFixed(2)),
        authorName: userName,
        authorRole: roleLevel,
        body: commentBody.trim(),
        resolved: false,
        createdAtIso: new Date().toISOString().slice(0, 10),
        annotationStrokes: draftStrokes.length > 0 ? draftStrokes : undefined,
      };
      await onAddComment(activeReview, newComment);
      setCommentBody('');
      setDraftStrokes([]);
      setDrawEnabled(false);
      setToast(
        draftStrokes.length > 0
          ? `یادداشت + خط‌کشی روی تایم‌کد ${newComment.timecode} ثبت شد.`
          : `یادداشت روی تایم‌کد ${newComment.timecode} ثبت شد.`
      );
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleAttachLocalVideo = async (file: File) => {
    if (!activeReview || !onUpdateMedia) return;
    setUploadingMedia(true);
    try {
      const saved = await saveLocalMediaFile(file);
      await onUpdateMedia(activeReview.reviewId, {
        localVideoId: saved.id,
        fps,
      });
      setMediaPanelOpen(false);
      setToast(`ویدیوی محلی «${file.name}» در خزانه آفلاین متصل شد.`);
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAttachVideoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReview || !onUpdateMedia) return;
    const safe = sanitizeMediaUrl(mediaUrlInput);
    if (!safe) {
      setToast('لینک نامعتبر است. فقط آدرس‌های https:// یا http:// مجاز هستند.');
      return;
    }
    setUploadingMedia(true);
    try {
      await onUpdateMedia(activeReview.reviewId, { videoUrl: safe, fps });
      setMediaPanelOpen(false);
      setToast('لینک استریم ویدیوی راش با موفقیت متصل شد.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleExportEdl = () => {
    if (!activeReview) return;
    const edlText = generateCm3600Edl({
      title: activeReview.title,
      sceneNumber: activeReview.sceneNumber,
      fps,
      comments: activeReview.comments,
    });
    downloadTextFile(
      edlText,
      `clacket-dailies-SC${activeReview.sceneNumber}.edl`,
      'text/plain;charset=utf-8'
    );
    setToast('فایل استاندارد CMX 3600 EDL آماده ورود به DaVinci Resolve / Premiere دانلود شد.');
  };

  const handleExportCommentsCsv = () => {
    if (!activeReview) return;
    downloadCsvFile(
      `clacket-dailies-notes-SC${activeReview.sceneNumber}.csv`,
      ['Timecode', 'Seconds', 'Author', 'Role', 'Status', 'HasDrawing', 'Comment'],
      activeReview.comments.map((c) => [
        c.timecode,
        c.timecodeSec,
        c.authorName,
        c.authorRole,
        c.resolved ? 'Resolved' : 'Open',
        c.annotationStrokes?.length ? 'Yes' : 'No',
        c.body,
      ])
    );
    setToast('جدول یادداشت‌های تایم‌کد به فرمت CSV اکسل دانلود شد.');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      let localVideoId: string | undefined;
      if (newVideoFile) {
        const saved = await saveLocalMediaFile(newVideoFile);
        localVideoId = saved.id;
      }
      const safeUrl = sanitizeMediaUrl(newVideoUrl) ?? undefined;
      await onCreateReview({
        title: newTitle.trim(),
        sceneNumber: newSceneNum,
        version: newVersion.trim() || 'v1.0',
        durationSec: Math.max(5, newDurationSec),
        status: 'pending_review',
        circleTakeRef: newCircleTakeRef.trim() || undefined,
        thumbnailSetId: newSetId,
        videoUrl: safeUrl,
        localVideoId,
        fps,
        uploaderName: userName,
        comments: [],
      });
      setNewTitle('');
      setNewVideoUrl('');
      setNewVideoFile(null);
      setNewModalOpen(false);
      setToast('نسخه بازبینی جدید در استودیو راش ثبت شد.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line studio-surface p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-text">
            <Film className="h-3.5 w-3.5" />
            استودیو بازبینی راش واقعی و خط‌کشی روی فریم · SMPTE {toPersianDigits(fps)}fps
          </span>
          <h2 className="mt-2 text-lg font-black text-ink">
            پخش ویدیوی MP4/WebM، تلستریتور (Draw-Over) و خروجی EDL تدوین
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeReview && (
            <>
              <button
                type="button"
                onClick={handleExportEdl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-accent-text" />
                <span>خروجی EDL (Resolve)</span>
              </button>
              <button
                type="button"
                onClick={handleExportCommentsCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-ink-secondary" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onShareToEditingChannel(activeReview);
                  setToast('لینک و وضعیت این کات در کانال #تدوین ارسال شد.');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-bold text-ink hover:border-accent-border cursor-pointer"
              >
                <Send className="h-3.5 w-3.5 text-accent-text" />
                <span>ارسال به #تدوین</span>
              </button>
            </>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-black text-accent-ink transition hover:bg-accent-hover cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>ثبت راش / کات جدید</span>
            </button>
          )}
        </div>
      </div>

      {/* Post & Dailies Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl studio-surface w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('dailies')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'dailies'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Video className="h-3.5 w-3.5" />
          استودیو بازبینی راش
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('post_bridge')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'post_bridge'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          پل پس‌تولید و جشنواره‌ها
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('local_bridge')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'local_bridge'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Cpu className="h-3.5 w-3.5" />
          ایجنت محلی و اسکریپت‌های NLE
        </button>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {activeSubTab === 'post_bridge' ? (
        <PostProductionBridgeView
          effectiveRole={roleLevel}
          projectTitle={projectTitle}
          scenes={scenes}
          shots={shots}
          takes={takes}
          postStages={postStages}
          festivalTargets={festivalTargets}
          onUpdatePostStage={onUpdatePostStage ?? (async () => {})}
          onCreateFestivalTarget={onCreateFestivalTarget ?? (async () => {})}
          onUpdateFestivalStatus={onUpdateFestivalStatus ?? (async () => {})}
          onDeleteFestivalTarget={onDeleteFestivalTarget ?? (async () => {})}
        />
      ) : activeSubTab === 'local_bridge' ? (
        <LocalBridgePanelView
          projectId={projectId}
          projectTitle={projectTitle}
          scenes={scenes}
          takes={takes}
          backupLogs={ditBackupLogs}
          effectiveRole={roleLevel}
          userName={userName}
          onCreateBackupLog={onCreateDitBackupLog}
          onToggleVerified321={onToggleDitBackupVerified}
          onDeleteBackupLog={onDeleteDitBackupLog}
        />
      ) : (
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Playlist Sidebar */}
        <div className="space-y-2 rounded-2xl border border-line studio-surface p-3.5 xl:col-span-3">
          <div className="flex items-center justify-between border-b border-line px-1 pb-2">
            <span className="text-xs font-bold text-ink">نسخه‌های بازبینی</span>
            <span className="tabular-nums-mono text-[11px] text-ink-muted">
              {toPersianDigits(reviews.length)} کلیپ
            </span>
          </div>
          <div className="space-y-2 max-h-[560px] overflow-y-auto">
            {reviews.map((rev) => {
              const isSelected = activeReview?.reviewId === rev.reviewId;
              const unresolved = rev.comments.filter((c) => !c.resolved).length;
              const hasRealVideo = Boolean(rev.localVideoId || rev.videoUrl);
              return (
                <button
                  key={rev.reviewId}
                  type="button"
                  onClick={() => setSelectedReviewId(rev.reviewId)}
                  className={`w-full rounded-xl border p-3 text-right transition cursor-pointer ${
                    isSelected
                      ? 'border-accent-border bg-accent-soft'
                      : 'border-line bg-surface-elevated/40 hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="tabular-nums-mono text-[10px] font-bold text-accent-text">
                      SC {toPersianDigits(rev.sceneNumber)}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_META[rev.status].cls}`}
                    >
                      {STATUS_META[rev.status].label}
                    </span>
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-xs font-bold text-ink">
                    {rev.title}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-ink-muted">
                    <span className="tabular-nums-mono inline-flex items-center gap-1">
                      {hasRealVideo && <Video className="w-3 h-3 text-emerald-400" />}
                      {rev.version}
                    </span>
                    <span>{toPersianDigits(unresolved)} یادداشت باز</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cinematic SMPTE Video & Telestrator Stage */}
        <div className="space-y-4 rounded-2xl border border-line studio-surface p-4 xl:col-span-5">
          {activeReview ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-ink">{activeReview.title}</h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 tabular-nums-mono text-[11px] text-ink-muted">
                    <span>{activeReview.version}</span>
                    {activeReview.circleTakeRef && (
                      <>
                        <span>·</span>
                        <span>{activeReview.circleTakeRef}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{resolvedVideoSrc ? 'ویدیوی واقعی متصل' : 'نمای فریم مرجع'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canCreate && onUpdateMedia && (
                    <button
                      type="button"
                      onClick={() => setMediaPanelOpen((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-elevated px-2.5 py-1.5 text-[11px] font-semibold text-ink hover:border-accent-border cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-accent-text" />
                      <span>اتصال ویدیو</span>
                    </button>
                  )}
                  {canChangeStatus && (
                    <select
                      disabled={isLockedForCurrentUser}
                      value={activeReview.status}
                      onChange={(e) =>
                        onUpdateStatus(activeReview.reviewId, e.target.value as DailiesReviewStatus)
                      }
                      className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold focus:outline-none ${STATUS_META[activeReview.status].cls}`}
                    >
                      <option value="pending_review">در انتظار بازبینی</option>
                      <option value="revision">نیازمند اصلاح</option>
                      <option value="approved">تایید نهایی (Locked)</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Attach Video Panel */}
              {mediaPanelOpen && canCreate && onUpdateMedia && (
                <div className="rounded-xl border border-accent-border bg-accent-soft/40 p-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">اتصال فایل ویدیوی واقعی (MP4 / WebM)</span>
                    <button
                      type="button"
                      onClick={() => setMediaPanelOpen(false)}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink cursor-pointer hover:bg-accent-hover">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingMedia ? 'در حال ذخیره...' : 'انتخاب فایل ویدیو از دستگاه'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        disabled={uploadingMedia}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleAttachLocalVideo(file);
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-ink-secondary">
                      ذخیره آفلاین در خزانه محلی مرورگر (بدون محدودیت ۱ مگابایت سرور)
                    </span>
                  </div>
                  <form onSubmit={handleAttachVideoUrl} className="flex gap-2">
                    <div className="relative flex-1">
                      <Link2 className="w-3.5 h-3.5 text-ink-muted absolute right-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        dir="ltr"
                        value={mediaUrlInput}
                        onChange={(e) => setMediaUrlInput(e.target.value)}
                        placeholder="https://example.com/dailies-scene12.mp4"
                        className="w-full h-8 pr-8 pl-2.5 rounded-lg studio-input text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={uploadingMedia}
                      className="px-3 h-8 rounded-lg border border-line bg-surface-elevated text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
                    >
                      ثبت لینک
                    </button>
                  </form>
                </div>
              )}

              {/* 16:9 Cinema Monitor + Interactive Telestrator Canvas */}
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-line bg-black shadow-2xl select-none">
                {resolvedVideoSrc ? (
                  <video
                    ref={videoRef}
                    src={resolvedVideoSrc}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setVideoDuration(d);
                    }}
                    onTimeUpdate={(e) => setPlayheadSec(e.currentTarget.currentTime)}
                    onEnded={() => setIsPlaying(false)}
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  <>
                    <img
                      src={activeSetVisual.backdropUrl}
                      alt={activeReview.title}
                      className="h-full w-full object-cover transition-transform duration-300"
                      style={{
                        transform: `scale(${1 + (playheadSec / effectiveDuration) * 0.04})`,
                        filter: 'contrast(1.06) saturate(0.95)',
                      }}
                    />
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-[10%] bg-black/80" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[10%] bg-black/80" />
                  </>
                )}

                {/* Telestrator Canvas Overlay */}
                <canvas
                  ref={canvasRef}
                  width={960}
                  height={540}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className={`absolute inset-0 h-full w-full touch-none ${
                    drawEnabled ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
                  }`}
                />

                {/* SMPTE Overlay Header */}
                <div className="pointer-events-none absolute inset-x-3 top-2 flex items-center justify-between font-mono text-[10px] text-white/90">
                  <span className="rounded bg-black/65 px-2 py-0.5">
                    SC {activeReview.sceneNumber}
                    {activeReview.circleTakeRef ? ` · ${activeReview.circleTakeRef}` : ''} · {fps}fps
                  </span>
                  <span className="rounded bg-black/75 px-2 py-0.5 font-bold text-amber-400">
                    TC {currentTcLabel}
                  </span>
                </div>

                {/* Live Comment Subtitle Toast on Monitor */}
                {!drawEnabled &&
                  activeReview.comments
                    .filter((c) => Math.abs(c.timecodeSec - playheadSec) <= 1.2)
                    .slice(0, 1)
                    .map((activeNote) => (
                      <div
                        key={activeNote.id}
                        className="pointer-events-none absolute inset-x-4 bottom-6 rounded-xl border border-amber-400/50 bg-black/80 px-3.5 py-2 text-xs text-white backdrop-blur-md"
                      >
                        <div className="flex items-center justify-between text-[10px] text-amber-300">
                          <span className="font-bold">{activeNote.authorName}</span>
                          <span className="font-mono">{activeNote.timecode}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 leading-5">{activeNote.body}</p>
                      </div>
                    ))}
              </div>

              {/* Telestrator Draw-Over Toolbar */}
              {canComment && !isLockedForCurrentUser && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-elevated/60 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDrawEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        drawEnabled
                          ? 'bg-accent text-accent-ink'
                          : 'border border-line bg-surface text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{drawEnabled ? 'حالت خط‌کشی فعال' : 'خط‌کشی روی فریم'}</span>
                    </button>

                    {drawEnabled && (
                      <>
                        <button
                          type="button"
                          onClick={() => setDrawTool('pen')}
                          title="قلم آزاد"
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            drawTool === 'pen' ? 'bg-accent-soft text-accent-text' : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawTool('arrow')}
                          title="فلش اشاره"
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            drawTool === 'arrow' ? 'bg-accent-soft text-accent-text' : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawTool('box')}
                          title="کادر مستطیل"
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            drawTool === 'box' ? 'bg-accent-soft text-accent-text' : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          <Square className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>

                  {drawEnabled && (
                    <div className="flex items-center gap-1.5">
                      {DRAW_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDrawColor(c)}
                          style={{ backgroundColor: c }}
                          className={`h-4 w-4 rounded-full cursor-pointer transition ${
                            drawColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70'
                          }`}
                          aria-label={`رنگ ${c}`}
                        />
                      ))}
                      {draftStrokes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setDraftStrokes([])}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          پاک کردن ({toPersianDigits(draftStrokes.length)})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Scrubber with Frame Step & FPS */}
              <div className="space-y-2.5 rounded-xl border border-line studio-inset p-3.5">
                <div className="relative pt-4">
                  {activeReview.comments.map((cm) => {
                    const leftPct = Math.max(
                      1,
                      Math.min(99, (cm.timecodeSec / effectiveDuration) * 100)
                    );
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          videoRef.current?.pause();
                          seekTo(cm.timecodeSec);
                        }}
                        style={{ left: `${leftPct}%` }}
                        title={`${cm.timecode} — ${cm.authorName}`}
                        className={`absolute top-0 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-surface transition hover:scale-125 cursor-pointer ${
                          cm.resolved ? 'bg-emerald-400' : 'bg-accent'
                        }`}
                      />
                    );
                  })}

                  <input
                    dir="ltr"
                    type="range"
                    min={0}
                    max={effectiveDuration}
                    step={0.04}
                    value={playheadSec}
                    onChange={(e) => {
                      setIsPlaying(false);
                      videoRef.current?.pause();
                      seekTo(Number(e.target.value));
                    }}
                    className="w-full cursor-pointer accent-[var(--cl-accent)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepFrame(-1)}
                      title="۱ فریم به عقب"
                      className="inline-flex items-center justify-center rounded-lg border border-line bg-surface p-1.5 text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-black text-accent-ink transition hover:bg-accent-hover cursor-pointer"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>{isPlaying ? 'توقف' : 'پخش'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stepFrame(1)}
                      title="۱ فریم به جلو"
                      className="inline-flex items-center justify-center rounded-lg border border-line bg-surface p-1.5 text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                    </button>

                    <select
                      aria-label="نرخ فریم"
                      value={fps}
                      onChange={(e) => setFps(Number(e.target.value) as 24 | 25 | 30)}
                      className="h-7 rounded-lg studio-input px-1.5 font-mono text-[11px]"
                    >
                      <option value={24}>24fps</option>
                      <option value={25}>25fps</option>
                      <option value={30}>30fps</option>
                    </select>
                  </div>

                  <div dir="ltr" className="tabular-nums-mono text-xs font-bold text-ink">
                    <span className="text-accent-text">{currentTcLabel}</span>
                    <span className="mx-1.5 text-ink-muted">/</span>
                    <span className="text-ink-muted">
                      {formatSecToTimecode(effectiveDuration, fps)}
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="p-10 text-center text-xs text-ink-muted">
              هیچ نسخه راش یا کاتی برای بازبینی انتخاب نشده است.
            </div>
          )}
        </div>

        {/* Timecode-Pinned Comments Drawer */}
        <div className="space-y-4 rounded-2xl border border-line studio-surface p-4 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2 text-xs font-black text-ink">
              <MessageSquarePlus className="h-4 w-4 text-accent-text" />
              <span>
                یادداشت‌های تایم‌کددار ({toPersianDigits(activeReview?.comments.length ?? 0)})
              </span>
            </div>
            <span className="rounded-md bg-surface-elevated px-2 py-0.5 tabular-nums-mono text-[11px] font-bold text-accent-text">
              {currentTcLabel}
            </span>
          </div>

          {activeReview && canComment && !isLockedForCurrentUser && (
            <form onSubmit={handleAddComment} className="space-y-2">
              <textarea
                rows={2}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder={`یادداشت کارگردانی / اصلاح رنگ روی تایم‌کد ${currentTcLabel}...`}
                className="w-full rounded-xl studio-input p-2.5 text-xs"
              />
              {draftStrokes.length > 0 && (
                <div className="text-[11px] text-accent-text font-semibold">
                  {toPersianDigits(draftStrokes.length)} خط‌کشی روی فریم همراه این یادداشت ذخیره می‌شود.
                </div>
              )}
              <button
                type="submit"
                disabled={submittingComment || !commentBody.trim()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent-soft py-2 text-xs font-bold text-accent-text transition hover:bg-accent hover:text-accent-ink disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>ثبت یادداشت در تایم‌کد {currentTcLabel}</span>
              </button>
            </form>
          )}

          {isLockedForCurrentUser && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-400">
              این نسخه تایید نهایی (Locked) شده است. فقط مدیران L1 می‌توانند وضعیت یا یادداشت آن را تغییر دهند.
            </div>
          )}

          <div className="max-h-[430px] space-y-2.5 overflow-y-auto pl-0.5">
            {activeReview?.comments
              .slice()
              .sort((a, b) => a.timecodeSec - b.timecodeSec)
              .map((cm) => (
                <div
                  key={cm.id}
                  className={`rounded-xl border p-3 text-xs transition ${
                    cm.resolved
                      ? 'border-emerald-500/30 bg-emerald-500/[0.04] opacity-75'
                      : 'border-line bg-surface-elevated/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          videoRef.current?.pause();
                          seekTo(cm.timecodeSec);
                        }}
                        className="rounded-md bg-accent-soft px-2 py-0.5 tabular-nums-mono text-[11px] font-black text-accent-text hover:bg-accent hover:text-accent-ink cursor-pointer"
                        title="پرش به این تایم‌کد"
                      >
                        {cm.timecode}
                      </button>
                      {cm.annotationStrokes && cm.annotationStrokes.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-400">
                          <Pencil className="w-3 h-3" />
                          خط‌کشی
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-ink-muted">
                      {cm.authorName}
                    </span>
                  </div>
                  <p className="mt-2 leading-6 text-ink">{cm.body}</p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                    {!isLockedForCurrentUser && (
                      <button
                        type="button"
                        onClick={() => onToggleCommentResolved(activeReview, cm.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                          cm.resolved
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-surface text-ink-muted hover:text-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{cm.resolved ? 'حل‌شده' : 'علامت حل‌شده'}</span>
                      </button>
                    )}
                    {canCreate && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onConvertCommentToTask(activeReview, cm);
                          setToast(`یادداشت تایم‌کد ${cm.timecode} به تسک تدوین تبدیل شد.`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[10px] font-bold text-ink hover:border-accent-border cursor-pointer"
                      >
                        <ClipboardPlus className="h-3 w-3 text-accent-text" />
                        <span>تبدیل به تسک تدوین</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
      )}

      {/* Create New Dailies Review Modal */}
      {newModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-line studio-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-sm font-black text-ink">ثبت نسخه جدید راش / راف‌کات</h3>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">عنوان کات / راش *</label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثلاً: راف‌کات سکانس ۱۹ — ایستگاه مترو"
                  className="w-full rounded-xl studio-input px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-semibold text-ink-secondary">شماره سکانس</label>
                  <input
                    value={newSceneNum}
                    onChange={(e) => setNewSceneNum(e.target.value)}
                    className="w-full rounded-xl studio-input px-3 py-2 tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-ink-secondary">نسخه</label>
                  <input
                    value={newVersion}
                    onChange={(e) => setNewVersion(e.target.value)}
                    className="w-full rounded-xl studio-input px-3 py-2 tabular-nums-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-semibold text-ink-secondary">فریم مرجع لوکیشن</label>
                  <select
                    value={newSetId}
                    onChange={(e) => setNewSetId(e.target.value)}
                    className="w-full rounded-xl studio-input px-3 py-2"
                  >
                    {LOCKED_SETS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-ink-secondary">مدت (ثانیه)</label>
                  <input
                    type="number"
                    min={5}
                    max={7200}
                    value={newDurationSec}
                    onChange={(e) => setNewDurationSec(Number(e.target.value) || 60)}
                    className="w-full rounded-xl studio-input px-3 py-2 tabular-nums-mono"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">ارجاع برداشت برگزیده (Circle Take)</label>
                <input
                  value={newCircleTakeRef}
                  onChange={(e) => setNewCircleTakeRef(e.target.value)}
                  placeholder="S12A/1A-T3"
                  className="w-full rounded-xl studio-input px-3 py-2 tabular-nums-mono"
                />
              </div>
              <div className="space-y-2 rounded-xl border border-line bg-surface-elevated/40 p-3">
                <label className="block font-semibold text-ink-secondary">
                  فایل ویدیوی واقعی (MP4/WebM) یا لینک استریم (اختیاری)
                </label>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => setNewVideoFile(e.target.files?.[0] ?? null)}
                  className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-accent-text"
                />
                <input
                  dir="ltr"
                  value={newVideoUrl}
                  onChange={(e) => setNewVideoUrl(e.target.value)}
                  placeholder="یا لینک مستقیم: https://..."
                  className="w-full rounded-lg studio-input px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="rounded-xl border border-line px-4 py-2 font-semibold text-ink-secondary cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-accent px-5 py-2 font-black text-accent-ink cursor-pointer disabled:opacity-60"
                >
                  {creating ? 'در حال ثبت...' : 'ثبت در استودیو راش'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
