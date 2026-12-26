import type {
  RoleLevel,
  TaskPriority,
  VoiceWasteStage,
  VoiceWasteStatus,
  VoiceWasteTask,
  VoiceWasteUrgency,
} from '../types/clacket';

export const VOICE_WASTE_STAGES: ReadonlyArray<VoiceWasteStage> = [
  'raw',
  'suggested',
  'approved',
  'assigned',
];

export interface VoiceWasteStageMeta {
  stage: VoiceWasteStage;
  label: string;
  shortLabel: string;
  description: string;
  isAiSuggested: boolean;
  isHumanConfirmed: boolean;
}

export const VOICE_WASTE_STAGE_META: Record<VoiceWasteStage, VoiceWasteStageMeta> = {
  raw: {
    stage: 'raw',
    label: 'خام · ثبت‌شده',
    shortLabel: 'خام',
    description: 'داده مستقیم سرصحنه که هنوز بررسی یا دسته‌بندی نشده است.',
    isAiSuggested: false,
    isHumanConfirmed: false,
  },
  suggested: {
    stage: 'suggested',
    label: 'پیشنهاد هوش مصنوعی',
    shortLabel: 'پیشنهادی',
    description: 'تحلیل‌شده توسط هوش مصنوعی؛ تا تأیید مدیر دستور قطعی محسوب نمی‌شود.',
    isAiSuggested: true,
    isHumanConfirmed: false,
  },
  approved: {
    stage: 'approved',
    label: 'تأییدشده',
    shortLabel: 'تأییدشده',
    description: 'توسط مدیر پروژه بررسی و تأیید شده؛ آماده واگذاری به جدول وظایف است.',
    isAiSuggested: false,
    isHumanConfirmed: true,
  },
  assigned: {
    stage: 'assigned',
    label: 'واگذارشده به وظایف',
    shortLabel: 'واگذارشده',
    description: 'به یک وظیفه رسمی در بخش پیگیری و وظایف تبدیل و ارجاع شده است.',
    isAiSuggested: false,
    isHumanConfirmed: true,
  },
};

export function normalizeVoiceWasteStage(status: VoiceWasteStatus | string | undefined | null): VoiceWasteStage {
  switch (status) {
    case 'raw':
    case 'open':
      return 'raw';
    case 'suggested':
      return 'suggested';
    case 'approved':
    case 'resolved':
    case 'done':
      return 'approved';
    case 'assigned':
    case 'in_progress':
      return 'assigned';
    default:
      return 'raw';
  }
}

export function isVoiceWasteUnhandled(status: VoiceWasteStatus | string | undefined | null): boolean {
  const stage = normalizeVoiceWasteStage(status);
  return stage === 'raw' || stage === 'suggested';
}

export function canManageVoiceWastePipeline(roleLevel: RoleLevel): boolean {
  return roleLevel === 'L1' || roleLevel === 'L2';
}

export function getAllowedVoiceWasteTransitions(
  currentStatus: VoiceWasteStatus,
  roleLevel: RoleLevel
): VoiceWasteStage[] {
  if (!canManageVoiceWastePipeline(roleLevel)) {
    return [];
  }
  const stage = normalizeVoiceWasteStage(currentStatus);
  switch (stage) {
    case 'raw':
      return ['suggested', 'approved'];
    case 'suggested':
      return ['approved', 'raw'];
    case 'approved':
      return ['assigned', 'raw'];
    case 'assigned':
      return ['approved'];
  }
}

export function countVoiceWasteByStage(
  tasks: ReadonlyArray<Pick<VoiceWasteTask, 'status'>>
): Record<VoiceWasteStage, number> & { all: number; unhandled: number } {
  const counts: Record<VoiceWasteStage, number> & { all: number; unhandled: number } = {
    all: tasks.length,
    raw: 0,
    suggested: 0,
    approved: 0,
    assigned: 0,
    unhandled: 0,
  };
  for (const task of tasks) {
    const stage = normalizeVoiceWasteStage(task.status);
    counts[stage] += 1;
    if (stage === 'raw' || stage === 'suggested') {
      counts.unhandled += 1;
    }
  }
  return counts;
}

export function urgencyToTaskPriority(urgency: VoiceWasteUrgency): TaskPriority {
  switch (urgency) {
    case 'immediate':
      return 'critical';
    case 'today':
      return 'high';
    case 'next_day':
      return 'medium';
  }
}
