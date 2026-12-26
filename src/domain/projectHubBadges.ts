export interface ProjectPendingCounts {
  pendingTasks: number;
  unseenMessages: number;
  unreadNotifications: number;
  total: number;
}

export function getProjectSeenStorageKey(uid: string, projectId: string): string {
  return `clacket_proj_seen_${uid}_${projectId}`;
}

export function readProjectSeenTimestamp(uid: string, projectId: string): number {
  if (typeof window === 'undefined' || !uid || !projectId) return 0;
  try {
    const raw = window.localStorage.getItem(getProjectSeenStorageKey(uid, projectId));
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeProjectSeenTimestamp(uid: string, projectId: string, ms = Date.now()): void {
  if (typeof window === 'undefined' || !uid || !projectId) return;
  try {
    window.localStorage.setItem(getProjectSeenStorageKey(uid, projectId), String(ms));
  } catch {
    // Ignore storage quota errors
  }
}

export function toMillisSafe(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export function aggregateProjectPendingCounts(params: {
  uid: string;
  lastSeenMs: number;
  tasks: Array<{ status?: string }>;
  messages: Array<{ senderUid?: string; createdAt?: unknown }>;
  notifications: Array<{ readByUids?: string[] }>;
}): ProjectPendingCounts {
  const { uid, lastSeenMs, tasks, messages, notifications } = params;

  const pendingTasks = tasks.filter((t) => t.status !== 'approved').length;

  const unseenMessages = messages.filter((m) => {
    if (m.senderUid && m.senderUid === uid) return false;
    const createdMs = toMillisSafe(m.createdAt);
    if (lastSeenMs <= 0) return true;
    return createdMs > lastSeenMs;
  }).length;

  const unreadNotifications = notifications.filter(
    (n) => !Array.isArray(n.readByUids) || !n.readByUids.includes(uid)
  ).length;

  return {
    pendingTasks,
    unseenMessages,
    unreadNotifications,
    total: pendingTasks + unseenMessages + unreadNotifications,
  };
}

export function formatPendingTooltip(
  counts: ProjectPendingCounts,
  formatNum: (n: number) => string
): string {
  const parts: string[] = [];
  if (counts.unreadNotifications > 0) {
    parts.push(`${formatNum(counts.unreadNotifications)} اعلان`);
  }
  if (counts.unseenMessages > 0) {
    parts.push(`${formatNum(counts.unseenMessages)} پیام`);
  }
  if (counts.pendingTasks > 0) {
    parts.push(`${formatNum(counts.pendingTasks)} وظیفه`);
  }
  return parts.length > 0 ? `${parts.join(' · ')} رسیدگی‌نشده` : '';
}
