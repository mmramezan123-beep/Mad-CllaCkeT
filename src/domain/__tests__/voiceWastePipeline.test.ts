import { describe, expect, it } from 'vitest';
import {
  canManageVoiceWastePipeline,
  countVoiceWasteByStage,
  getAllowedVoiceWasteTransitions,
  isVoiceWasteUnhandled,
  normalizeVoiceWasteStage,
  urgencyToTaskPriority,
} from '../voiceWastePipeline';

describe('voiceWastePipeline', () => {
  it('maps both new 4-stage statuses and legacy Firestore statuses accurately', () => {
    expect(normalizeVoiceWasteStage('raw')).toBe('raw');
    expect(normalizeVoiceWasteStage('open')).toBe('raw');
    expect(normalizeVoiceWasteStage('suggested')).toBe('suggested');
    expect(normalizeVoiceWasteStage('approved')).toBe('approved');
    expect(normalizeVoiceWasteStage('resolved')).toBe('approved');
    expect(normalizeVoiceWasteStage('done')).toBe('approved');
    expect(normalizeVoiceWasteStage('assigned')).toBe('assigned');
    expect(normalizeVoiceWasteStage('in_progress')).toBe('assigned');
    expect(normalizeVoiceWasteStage('unknown_value')).toBe('raw');
  });

  it('flags raw, suggested, and legacy open entries as unhandled', () => {
    expect(isVoiceWasteUnhandled('raw')).toBe(true);
    expect(isVoiceWasteUnhandled('suggested')).toBe(true);
    expect(isVoiceWasteUnhandled('open')).toBe(true);
    expect(isVoiceWasteUnhandled('approved')).toBe(false);
    expect(isVoiceWasteUnhandled('assigned')).toBe(false);
    expect(isVoiceWasteUnhandled('done')).toBe(false);
  });

  it('restricts approval and assignment transitions strictly to L1 and L2', () => {
    expect(canManageVoiceWastePipeline('L1')).toBe(true);
    expect(canManageVoiceWastePipeline('L2')).toBe(true);
    expect(canManageVoiceWastePipeline('L3')).toBe(false);
    expect(canManageVoiceWastePipeline('L4')).toBe(false);

    expect(getAllowedVoiceWasteTransitions('suggested', 'L1')).toEqual(['approved', 'raw']);
    expect(getAllowedVoiceWasteTransitions('approved', 'L2')).toEqual(['assigned', 'raw']);
    expect(getAllowedVoiceWasteTransitions('suggested', 'L3')).toEqual([]);
    expect(getAllowedVoiceWasteTransitions('approved', 'L4')).toEqual([]);
  });

  it('aggregates counts across all 4 stages including legacy records', () => {
    const counts = countVoiceWasteByStage([
      { status: 'raw' },
      { status: 'open' },
      { status: 'suggested' },
      { status: 'approved' },
      { status: 'done' },
      { status: 'assigned' },
      { status: 'in_progress' },
    ]);

    expect(counts).toEqual({
      all: 7,
      raw: 2,
      suggested: 1,
      approved: 2,
      assigned: 2,
      unhandled: 3,
    });
  });

  it('maps voice waste urgency to matching official task priority', () => {
    expect(urgencyToTaskPriority('immediate')).toBe('critical');
    expect(urgencyToTaskPriority('today')).toBe('high');
    expect(urgencyToTaskPriority('next_day')).toBe('medium');
  });
});
