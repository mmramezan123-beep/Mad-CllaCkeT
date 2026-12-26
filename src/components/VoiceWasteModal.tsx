import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CrewMember,
  DEPARTMENT_LABELS,
  DepartmentId,
  RoleLevel,
  VoiceWasteStage,
  VoiceWasteTask,
  VoiceWasteUrgency,
} from '../types/clacket';
import {
  VOICE_WASTE_STAGE_META,
  VOICE_WASTE_STAGES,
  canManageVoiceWastePipeline,
  countVoiceWasteByStage,
  normalizeVoiceWasteStage,
} from '../domain/voiceWastePipeline';
import { getAuthHeaders } from '../firebase';
import { enqueueOfflineVoiceTask } from '../utils/offlineQueue';
import { toPersianDigits } from '../utils/jalali';

interface VoiceWasteModalProps {
  open: boolean;
  onClose: () => void;
  effectiveRole: RoleLevel;
  userUid: string;
  userName: string;
  projectId: string;
  crewMembers: CrewMember[];
  tasks: VoiceWasteTask[];
  onCreateVoiceWaste: (
    payload: Omit<VoiceWasteTask, 'wasteId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateEntry: (
    wasteId: string,
    patch: Partial<
      Pick<
        VoiceWasteTask,
        | 'title'
        | 'department'
        | 'sceneNumber'
        | 'urgency'
        | 'status'
        | 'assigneeName'
        | 'approvedByName'
        | 'linkedTaskId'
      >
    >
  ) => Promise<void>;
  onPromoteToTask: (
    item: VoiceWasteTask,
    assigneeName: string,
    assigneeMemberId: string
  ) => Promise<string>;
  onDeleteTask: (wasteId: string) => Promise<void>;
  onOpenTasksBoard?: () => void;
  onOfflineQueued?: () => void;
  onNotify: (msg: string) => void;
}

const URGENCY_META: Record<VoiceWasteUrgency, { label: string; textCls: string }> = {
  immediate: { label: 'فوری', textCls: 'text-red-500 dark:text-red-300 font-semibold' },
  today: { label: 'امروز', textCls: 'text-amber-600 dark:text-amber-300 font-medium' },
  next_day: { label: 'آفیش بعدی', textCls: 'text-sky-600 dark:text-sky-300' },
};

const STAGE_CARD_STYLES: Record<VoiceWasteStage, string> = {
  raw: 'bg-surface-elevated border-line',
  suggested: 'bg-accent-soft/30 border-dashed border-accent-border',
  approved: 'bg-emerald-500/[0.04] border-emerald-500/40',
  assigned: 'bg-sky-500/[0.04] border-sky-500/40',
};

export const VoiceWasteModal: React.FC<VoiceWasteModalProps> = ({
  open,
  onClose,
  effectiveRole,
  userUid,
  userName,
  projectId,
  crewMembers,
  tasks,
  onCreateVoiceWaste,
  onUpdateEntry,
  onPromoteToTask,
  onDeleteTask,
  onOpenTasksBoard,
  onOfflineQueued,
  onNotify,
}) => {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | VoiceWasteStage>('all');
  const [selectedDept, setSelectedDept] = useState<DepartmentId | 'all'>('all');
  const [manualDept, setManualDept] = useState<DepartmentId>('production');
  const [manualUrgency, setManualUrgency] = useState<VoiceWasteUrgency>('today');
  const [manualScene, setManualScene] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline review edit state (for L1/L2)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDept, setEditDept] = useState<DepartmentId>('production');
  const [editScene, setEditScene] = useState('');
  const [editUrgency, setEditUrgency] = useState<VoiceWasteUrgency>('today');

  // Inline assign-to-tasks state (for L1/L2)
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignMemberId, setAssignMemberId] = useState('');
  const [assignCustomName, setAssignCustomName] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const canManage = canManageVoiceWastePipeline(effectiveRole);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const stageCounts = useMemo(() => countVoiceWasteByStage(tasks), [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (selectedDept !== 'all' && t.department !== selectedDept) return false;
      if (stageFilter !== 'all' && normalizeVoiceWasteStage(t.status) !== stageFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, selectedDept, stageFilter]);

  if (!open) return null;

  const persistWasteEntry = async (payload: {
    title: string;
    transcript: string;
    department: DepartmentId;
    urgency: VoiceWasteUrgency;
    sceneNumber: string;
    source: 'voice' | 'text' | 'quick_text';
    stage: 'raw' | 'suggested';
  }) => {
    if (!navigator.onLine) {
      await enqueueOfflineVoiceTask({
        id: `off_${Date.now()}`,
        projectId,
        title: payload.title,
        transcript: payload.transcript,
        department: payload.department,
        urgency: payload.urgency,
        sceneNumber: payload.sceneNumber,
        source: payload.source,
        createdByName: userName,
        createdByUid: userUid,
        createdAtIso: new Date().toISOString(),
      });
      onOfflineQueued?.();
      onNotify('آفلاین هستید؛ مورد به‌صورت خام در صف دستگاه ذخیره شد.');
      return;
    }

    await onCreateVoiceWaste({
      title: payload.title,
      department: payload.department,
      sceneNumber: payload.sceneNumber,
      urgency: payload.urgency,
      source: payload.source,
      transcript: payload.transcript,
      status: payload.stage,
      createdByUid: userUid,
      createdByName: userName,
    });

    if (payload.stage === 'suggested') {
      onNotify(
        `پیشنهاد هوش مصنوعی برای «${DEPARTMENT_LABELS[payload.department]}» ثبت شد — در انتظار تأیید مدیر.`
      );
      setStageFilter('suggested');
    } else {
      onNotify('یادداشت به‌صورت خام ثبت شد.');
      setStageFilter('raw');
    }
  };

  const handleAnalyzePayload = async (body: {
    textNote?: string;
    audioBase64?: string;
    mimeType?: string;
    source: 'voice' | 'text' | 'quick_text';
  }) => {
    setProcessing(true);
    setErrorMsg(null);
    try {
      if (!navigator.onLine) {
        const fallbackTitle = (body.textNote || 'یادداشت صوتی آفلاین سرصحنه').slice(0, 120);
        await persistWasteEntry({
          title: fallbackTitle,
          transcript: body.textNote || 'ضبط صوتی آفلاین',
          department: manualDept,
          urgency: manualUrgency,
          sceneNumber: manualScene.trim(),
          source: body.source,
          stage: 'raw',
        });
        setTextInput('');
        return;
      }

      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/voice-to-task', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          textNote: body.textNote,
          audioBase64: body.audioBase64,
          mimeType: body.mimeType,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error || 'خطا در تحلیل صوت یا متن');
      }

      const data = json.data as {
        transcript: string;
        title: string;
        department: DepartmentId;
        urgency: VoiceWasteUrgency;
        sceneNumber: string;
      };

      await persistWasteEntry({
        title: data.title || body.textNote?.slice(0, 90) || 'یادداشت صوتی صحنه',
        transcript: data.transcript || body.textNote || 'ضبط صوتی صحنه',
        department: data.department || manualDept,
        urgency: data.urgency || manualUrgency,
        sceneNumber: (data.sceneNumber || manualScene).trim(),
        source: body.source,
        stage: 'suggested',
      });
      setTextInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در پردازش ورودی');
    } finally {
      setProcessing(false);
    }
  };

  const handleToggleRecord = async () => {
    setErrorMsg(null);
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('مرورگر از ضبط میکروفون پشتیبانی نمی‌کند؛ می‌توانید متن را مستقیم وارد کنید.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const base64 = result.includes(',') ? result.split(',')[1] : result;
          void handleAnalyzePayload({
            audioBase64: base64,
            mimeType,
            source: 'voice',
          });
        };
        reader.readAsDataURL(blob);
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg('دسترسی به میکروفون مجاز نبود. می‌توانید یادداشت را بنویسید.');
    }
  };

  const handleSubmitAiText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    await handleAnalyzePayload({
      textNote: textInput.trim(),
      source: 'text',
    });
  };

  const handleSaveRaw = async () => {
    if (!textInput.trim()) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      await persistWasteEntry({
        title: textInput.trim().slice(0, 120),
        transcript: textInput.trim(),
        department: manualDept,
        urgency: manualUrgency,
        sceneNumber: manualScene.trim(),
        source: 'quick_text',
        stage: 'raw',
      });
      setTextInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ذخیره یادداشت خام');
    } finally {
      setProcessing(false);
    }
  };

  const openEditor = (item: VoiceWasteTask) => {
    setAssigningId(null);
    setEditingId(item.wasteId);
    setEditTitle(item.title);
    setEditDept(item.department);
    setEditScene(item.sceneNumber);
    setEditUrgency(item.urgency);
  };

  const handleApproveItem = async (item: VoiceWasteTask, withInlineEdits: boolean) => {
    setBusyId(item.wasteId);
    setErrorMsg(null);
    try {
      const patch = withInlineEdits
        ? {
            title: editTitle.trim() || item.title,
            department: editDept,
            sceneNumber: editScene.trim(),
            urgency: editUrgency,
            status: 'approved' as const,
            approvedByName: userName,
          }
        : {
            status: 'approved' as const,
            approvedByName: userName,
          };
      await onUpdateEntry(item.wasteId, patch);
      setEditingId(null);
      onNotify('مورد تأیید شد و آماده واگذاری به وظایف است.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تأیید مورد');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveReviewEdits = async (item: VoiceWasteTask) => {
    setBusyId(item.wasteId);
    setErrorMsg(null);
    try {
      await onUpdateEntry(item.wasteId, {
        title: editTitle.trim() || item.title,
        department: editDept,
        sceneNumber: editScene.trim(),
        urgency: editUrgency,
      });
      setEditingId(null);
      onNotify('اصلاحات بررسی ذخیره شد.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ذخیره اصلاحات');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveToRaw = async (item: VoiceWasteTask) => {
    setBusyId(item.wasteId);
    setErrorMsg(null);
    try {
      await onUpdateEntry(item.wasteId, { status: 'raw' });
      onNotify('مورد به مرحله خام بازگردانده شد.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تغییر مرحله');
    } finally {
      setBusyId(null);
    }
  };

  const openAssignPanel = (item: VoiceWasteTask) => {
    setEditingId(null);
    setAssigningId(item.wasteId);
    const deptMatch = crewMembers.find((m) => m.department === item.department);
    setAssignMemberId(deptMatch?.memberId ?? '');
    setAssignCustomName(item.assigneeName || deptMatch?.name || '');
  };

  const handleAssignToTasks = async (item: VoiceWasteTask) => {
    const selectedMember = crewMembers.find((m) => m.memberId === assignMemberId);
    const finalAssignee = (assignCustomName.trim() || selectedMember?.name || '').trim();
    if (!finalAssignee) {
      setErrorMsg('لطفاً مسئول انجام کار را انتخاب یا وارد کنید.');
      return;
    }

    setBusyId(item.wasteId);
    setErrorMsg(null);
    try {
      const linkedTaskId = await onPromoteToTask(
        item,
        finalAssignee,
        selectedMember?.memberId ?? ''
      );
      await onUpdateEntry(item.wasteId, {
        status: 'assigned',
        assigneeName: finalAssignee,
        linkedTaskId,
      });
      setAssigningId(null);
      onNotify(`وظیفه رسمی برای «${finalAssignee}» ایجاد و متصل شد.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در واگذاری به وظایف');
    } finally {
      setBusyId(null);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col studio-surface border border-line rounded-2xl shadow-[var(--cl-shadow-overlay)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="دیتای پرت"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line bg-surface-inset flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center shrink-0">
              <Volume2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink font-display truncate">
                دیتای پرت · ثبت و دسته‌بندی هوشمند
              </h2>
              <p className="text-xs text-ink-muted truncate">
                خام ← پیشنهاد هوش مصنوعی ← تأیید ← واگذاری به وظایف ·{' '}
                {toPersianDigits(stageCounts.unhandled)} مورد در انتظار بررسی
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Capture Console */}
        <div className="p-4 sm:p-5 border-b border-line space-y-3 shrink-0">
          {!navigator.onLine && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>حالت آفلاین: ورودی‌ها به‌صورت خام در صف محلی ذخیره می‌شوند.</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleRecord}
              disabled={processing}
              className={`h-11 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition cursor-pointer shrink-0 ${
                recording
                  ? 'bg-red-500 text-white hover:bg-red-600'
                  : 'bg-accent hover:bg-accent-hover text-accent-ink'
              } disabled:opacity-60`}
            >
              {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{recording ? 'توقف و پیشنهاد AI' : 'ضبط صوتی'}</span>
            </button>

            <form onSubmit={handleSubmitAiText} className="flex-1 flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="یادداشت سریع صحنه... مثلاً: شال آجری سکانس ۱۲ خیس شده، واحد لباس نسخه خشک بیاورد"
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl studio-input text-xs"
              />
              <button
                type="submit"
                disabled={processing || !textInput.trim()}
                title="تبدیل به پیشنهاد هوش مصنوعی (نیازمند تأیید)"
                className="h-11 px-3.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-accent-border text-accent-text text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{processing ? 'تحلیل...' : 'پیشنهاد AI'}</span>
              </button>
            </form>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <select
              value={manualDept}
              onChange={(e) => setManualDept(e.target.value as DepartmentId)}
              aria-label="دپارتمان"
              className="h-9 px-2.5 rounded-lg studio-input"
            >
              {(Object.keys(DEPARTMENT_LABELS) as DepartmentId[]).map((d) => (
                <option key={d} value={d}>
                  {DEPARTMENT_LABELS[d]}
                </option>
              ))}
            </select>
            <select
              value={manualUrgency}
              onChange={(e) => setManualUrgency(e.target.value as VoiceWasteUrgency)}
              aria-label="فوریت"
              className="h-9 px-2.5 rounded-lg studio-input"
            >
              <option value="immediate">فوری</option>
              <option value="today">امروز</option>
              <option value="next_day">آفیش بعدی</option>
            </select>
            <input
              type="text"
              value={manualScene}
              onChange={(e) => setManualScene(e.target.value)}
              placeholder="سکانس (مثلاً 12A)"
              className="h-9 px-2.5 rounded-lg studio-input"
            />
            <button
              type="button"
              disabled={processing || !textInput.trim()}
              onClick={handleSaveRaw}
              className="h-9 px-3 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-line text-ink-secondary text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3 h-3" />
              <span>ثبت خام</span>
            </button>
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-300 text-xs">
              {errorMsg}
            </div>
          )}
        </div>

        {/* 4-Stage Pipeline Tabs + Department Filter */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-line bg-surface-inset flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setStageFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition ${
                stageFilter === 'all'
                  ? 'bg-accent text-accent-ink font-semibold'
                  : 'text-ink-secondary hover:bg-surface-hover'
              }`}
            >
              همه ({toPersianDigits(stageCounts.all)})
            </button>
            {VOICE_WASTE_STAGES.map((st) => {
              const meta = VOICE_WASTE_STAGE_META[st];
              const active = stageFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  title={meta.description}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'text-ink-secondary hover:bg-surface-hover'
                  }`}
                >
                  {meta.isAiSuggested && <Sparkles className="w-3 h-3" />}
                  <span>
                    {meta.shortLabel} ({toPersianDigits(stageCounts[st])})
                  </span>
                </button>
              );
            })}
          </div>

          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value as DepartmentId | 'all')}
            aria-label="فیلتر دپارتمان"
            className="h-8 px-2.5 rounded-lg studio-input text-xs shrink-0"
          >
            <option value="all">همه دپارتمان‌ها</option>
            {(Object.keys(DEPARTMENT_LABELS) as DepartmentId[]).map((dept) => (
              <option key={dept} value={dept}>
                {DEPARTMENT_LABELS[dept]}
              </option>
            ))}
          </select>
        </div>

        {/* Queue */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {filteredTasks.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              موردی در این مرحله ثبت نشده است.
            </div>
          ) : (
            filteredTasks.map((item) => {
              const stage = normalizeVoiceWasteStage(item.status);
              const meta = VOICE_WASTE_STAGE_META[stage];
              const urg = URGENCY_META[item.urgency];
              const isBusy = busyId === item.wasteId;
              const isEditing = editingId === item.wasteId;
              const isAssigning = assigningId === item.wasteId;

              return (
                <div
                  key={item.wasteId}
                  className={`p-4 rounded-xl border transition space-y-3 ${STAGE_CARD_STYLES[stage]}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      {/* Static Metadata — plain text with middots (zero pill clutter) */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            stage === 'suggested'
                              ? 'text-accent-text'
                              : stage === 'approved'
                                ? 'text-emerald-600 dark:text-emerald-300'
                                : stage === 'assigned'
                                  ? 'text-sky-600 dark:text-sky-300'
                                  : 'text-ink-secondary'
                          }`}
                        >
                          {stage === 'suggested' && <Sparkles className="w-3 h-3" />}
                          {stage === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                          {stage === 'assigned' && <ClipboardCheck className="w-3 h-3" />}
                          {meta.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-ink-secondary">{DEPARTMENT_LABELS[item.department]}</span>
                        <span aria-hidden="true">·</span>
                        <span className={urg.textCls}>{urg.label}</span>
                        {item.sceneNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums-mono">
                              سکانس {toPersianDigits(item.sceneNumber)}
                            </span>
                          </>
                        )}
                      </div>

                      {!isEditing ? (
                        <>
                          <div className="text-sm font-bold text-ink leading-snug">{item.title}</div>
                          {item.transcript && item.transcript !== item.title && (
                            <p className="text-xs text-ink-secondary leading-relaxed">
                              {item.transcript}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                            <span>ثبت: {item.createdByName}</span>
                            {item.approvedByName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>تأیید: {item.approvedByName}</span>
                              </>
                            )}
                            {item.assigneeName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-sky-600 dark:text-sky-300 font-medium">
                                  مسئول: {item.assigneeName}
                                </span>
                              </>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg studio-input text-xs font-medium"
                            aria-label="عنوان"
                          />
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <select
                              value={editDept}
                              onChange={(e) => setEditDept(e.target.value as DepartmentId)}
                              className="h-8 px-2 rounded-lg studio-input"
                              aria-label="ویرایش دپارتمان"
                            >
                              {(Object.keys(DEPARTMENT_LABELS) as DepartmentId[]).map((d) => (
                                <option key={d} value={d}>
                                  {DEPARTMENT_LABELS[d]}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editUrgency}
                              onChange={(e) => setEditUrgency(e.target.value as VoiceWasteUrgency)}
                              className="h-8 px-2 rounded-lg studio-input"
                              aria-label="ویرایش فوریت"
                            >
                              <option value="immediate">فوری</option>
                              <option value="today">امروز</option>
                              <option value="next_day">آفیش بعدی</option>
                            </select>
                            <input
                              type="text"
                              value={editScene}
                              onChange={(e) => setEditScene(e.target.value)}
                              placeholder="سکانس"
                              className="h-8 px-2 rounded-lg studio-input"
                              aria-label="ویرایش سکانس"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveItem(item, true)}
                              className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>ذخیره و تأیید</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveReviewEdits(item)}
                              className="h-8 px-3 rounded-lg bg-surface hover:bg-surface-hover border border-line text-ink-secondary text-xs font-medium cursor-pointer disabled:opacity-50"
                            >
                              فقط ذخیره
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="h-8 px-2.5 rounded-lg text-ink-muted hover:text-ink text-xs cursor-pointer"
                            >
                              انصراف
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Role-aware Stage Controls (L1/L2 only) */}
                    {canManage && !isEditing && (
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
                        {(stage === 'raw' || stage === 'suggested') && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveItem(item, false)}
                              className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>تأیید</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditor(item)}
                              aria-label="ویرایش و بررسی"
                              title="ویرایش و بررسی"
                              className="h-8 w-8 rounded-lg bg-surface hover:bg-surface-hover border border-line text-ink-secondary flex items-center justify-center cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {stage === 'suggested' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMoveToRaw(item)}
                            title="برگشت به خام"
                            aria-label="برگشت به خام"
                            className="h-8 w-8 rounded-lg bg-surface hover:bg-surface-hover border border-line text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {stage === 'approved' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openAssignPanel(item)}
                              className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              <span>واگذاری به وظایف</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMoveToRaw(item)}
                              title="برگشت به خام"
                              aria-label="برگشت به خام"
                              className="h-8 w-8 rounded-lg bg-surface hover:bg-surface-hover border border-line text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {stage === 'assigned' && onOpenTasksBoard && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenTasksBoard();
                            }}
                            className="h-8 px-3 rounded-lg bg-surface hover:bg-surface-hover border border-line text-ink-secondary text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <span>مشاهده در وظایف</span>
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onDeleteTask(item.wasteId)}
                          aria-label="حذف"
                          className="h-8 w-8 rounded-lg bg-surface hover:bg-red-500/10 border border-line text-ink-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Inline Promote-to-Tasks Bar */}
                  {isAssigning && canManage && (
                    <div className="pt-3 border-t border-line flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <select
                        value={assignMemberId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setAssignMemberId(id);
                          const m = crewMembers.find((c) => c.memberId === id);
                          if (m) setAssignCustomName(m.name);
                        }}
                        aria-label="انتخاب عضو عوامل"
                        className="h-9 px-2.5 rounded-lg studio-input text-xs sm:w-44"
                      >
                        <option value="">انتخاب از عوامل...</option>
                        {crewMembers.map((m) => (
                          <option key={m.memberId} value={m.memberId}>
                            {m.name} ({DEPARTMENT_LABELS[m.department]})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={assignCustomName}
                        onChange={(e) => setAssignCustomName(e.target.value)}
                        placeholder="نام مسئول انجام کار"
                        className="flex-1 h-9 px-3 rounded-lg studio-input text-xs"
                        aria-label="نام مسئول"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAssignToTasks(item)}
                        className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'در حال ثبت...' : 'ایجاد وظیفه رسمی'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssigningId(null)}
                        className="h-9 px-2.5 rounded-lg text-xs text-ink-muted hover:text-ink cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
