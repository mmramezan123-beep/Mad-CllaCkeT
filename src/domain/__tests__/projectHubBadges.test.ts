import { describe, expect, it } from 'vitest';
import {
  aggregateProjectPendingCounts,
  formatPendingTooltip,
} from '../projectHubBadges';

describe('projectHubBadges', () => {
  it('aggregates pending tasks, unseen messages from others, and unread notifications', () => {
    const counts = aggregateProjectPendingCounts({
      uid: 'uid_me',
      lastSeenMs: 1_000,
      tasks: [
        { status: 'approved' },
        { status: 'in_progress' },
        { status: 'pending_review' },
      ],
      messages: [
        { senderUid: 'uid_me', createdAt: 2_000 },
        { senderUid: 'uid_other', createdAt: 500 },
        { senderUid: 'uid_other', createdAt: 1_500 },
      ],
      notifications: [
        { readByUids: ['uid_me'] },
        { readByUids: ['uid_someone'] },
        { readByUids: [] },
      ],
    });

    expect(counts).toEqual({
      pendingTasks: 2,
      unseenMessages: 1,
      unreadNotifications: 2,
      total: 5,
    });

    const tooltip = formatPendingTooltip(counts, (n) => String(n));
    expect(tooltip).toContain('2 اعلان');
    expect(tooltip).toContain('1 پیام');
    expect(tooltip).toContain('2 وظیفه');
  });

  it('returns zero total when everything is handled and seen', () => {
    const counts = aggregateProjectPendingCounts({
      uid: 'uid_me',
      lastSeenMs: 5_000,
      tasks: [{ status: 'approved' }],
      messages: [{ senderUid: 'uid_other', createdAt: 2_000 }],
      notifications: [{ readByUids: ['uid_me'] }],
    });

    expect(counts.total).toBe(0);
    expect(formatPendingTooltip(counts, (n) => String(n))).toBe('');
  });
});
