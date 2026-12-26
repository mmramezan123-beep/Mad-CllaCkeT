import { describe, expect, it } from 'vitest';
import {
  KEY_CREW_ROLE_TEMPLATES,
  evaluateProjectReadiness,
  getMissingKeyRoles,
  getRoleHomeProfile,
} from '../projectSetup';

describe('projectSetup', () => {
  it('evaluates project readiness and flags incomplete setup accurately', () => {
    const fresh = evaluateProjectReadiness({
      project: {
        title: 'فیلم تازه',
        directorName: 'کارگردان',
        startDateIso: '2026-12-25',
        summary: '',
      },
      crew: [{ memberId: 'crew_1' }],
      scenes: [],
      locations: [],
      callSheets: [],
      budgetItems: [],
    });

    expect(fresh.completedCount).toBe(1);
    expect(fresh.totalCount).toBe(6);
    expect(fresh.needsSetupBanner).toBe(true);

    const ready = evaluateProjectReadiness({
      project: {
        title: 'فیلم آماده',
        directorName: 'کارگردان',
        startDateIso: '2026-12-25',
        summary: 'خلاصه',
      },
      crew: [{ memberId: 'crew_1' }, { memberId: 'crew_2' }],
      scenes: [{ sceneId: 'sc_1' }],
      locations: [{ locationId: 'loc_1' }],
      callSheets: [{ callSheetId: 'cs_1' }],
      budgetItems: [{ itemId: 'b_1' }],
    });

    expect(ready.completedCount).toBe(6);
    expect(ready.percent).toBe(100);
    expect(ready.needsSetupBanner).toBe(false);
  });

  it('suggests only missing key cinema roles based on existing crew job titles', () => {
    const missing = getMissingKeyRoles([
      { jobTitle: 'کارگردان' },
      { jobTitle: 'مدیر تولید' },
    ]);

    expect(missing.length).toBe(KEY_CREW_ROLE_TEMPLATES.length - 2);
    expect(missing.some((r) => r.jobTitle === 'کارگردان')).toBe(false);
    expect(missing.some((r) => r.jobTitle === 'مدیر تولید')).toBe(false);
    expect(missing.some((r) => r.jobTitle === 'مدیر فیلم‌برداری')).toBe(true);
  });

  it('produces distinct role-native home profiles for L1, L2, L3, and L4', () => {
    const l1 = getRoleHomeProfile('L1', 'management', 'تهیه‌کننده');
    const l2 = getRoleHomeProfile('L2', 'cinematography', 'مدیر فیلم‌برداری');
    const l3 = getRoleHomeProfile('L3', 'art_support', 'طراح صحنه');
    const l4 = getRoleHomeProfile('L4', 'crew');

    expect(l1.heading).not.toBe(l2.heading);
    expect(l2.heading).toContain('مدیر فیلم‌برداری');
    expect(l3.heading).toBe('برنامه اجرا و صحنه');
    expect(l4.heading).toBe('برنامه امروز من');
  });
});
