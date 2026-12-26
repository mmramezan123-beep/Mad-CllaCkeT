import { describe, expect, it } from 'vitest';
import {
  getAccessibleNavItems,
  getGroupedNav,
  getRoleAccessCounts,
  NAV_GROUPS,
  NAV_ITEMS,
  resolveEffectiveProjectRole,
} from '../../config/navigationCatalog';

describe('navigationCatalog', () => {
  it('organizes all 20 modules across 6 non-empty categories without duplicates', () => {
    expect(NAV_GROUPS).toHaveLength(6);
    expect(NAV_ITEMS).toHaveLength(20);

    const ids = new Set(NAV_ITEMS.map((item) => item.id));
    expect(ids.size).toBe(20);

    const validGroups = new Set(NAV_GROUPS.map((g) => g.id));
    for (const item of NAV_ITEMS) {
      expect(validGroups.has(item.group)).toBe(true);
      for (const role of item.allowedRoles) {
        expect(item.roleAccess[role]).toBeDefined();
      }
    }

    const l1Groups = getGroupedNav('L1');
    expect(l1Groups).toHaveLength(6);
  });

  it('computes exact accessible module counts per role level and hides restricted groups for L4', () => {
    const counts = getRoleAccessCounts();
    expect(counts).toEqual({
      L1: 20,
      L2: 19,
      L3: 17,
      L4: 12,
    });

    const l4Ids = getAccessibleNavItems('L4').map((i) => i.id);
    expect(l4Ids).not.toContain('budget');
    expect(l4Ids).not.toContain('crew');
    expect(l4Ids).not.toContain('ai');
    expect(l4Ids).not.toContain('breakdown');
    expect(l4Ids).not.toContain('dailies');

    const l4Groups = getGroupedNav('L4').map((g) => g.id);
    expect(l4Groups).not.toContain('people_finance');
  });

  it('resolves role differently per project based on assignedUid in projectCrew', () => {
    const baseInput = {
      userEmail: 'member@studio.ir',
      userUid: 'uid_sara',
      bootstrappedAdminEmail: 'admin@studio.ir',
      account: {
        roleLevel: 'L4' as const,
        department: 'crew' as const,
        crewMemberId: 'global_99',
        displayName: 'سارا',
      },
    };

    const projectA = resolveEffectiveProjectRole({
      ...baseInput,
      projectCrew: [
        {
          memberId: 'crew_a2',
          name: 'سارا',
          jobTitle: 'مدیر تولید',
          roleLevel: 'L2',
          department: 'production',
          assignedUid: 'uid_sara',
        },
      ],
    });
    expect(projectA.role).toBe('L2');
    expect(projectA.department).toBe('production');
    expect(projectA.source).toBe('project_crew');
    expect(projectA.jobTitle).toBe('مدیر تولید');

    const projectB = resolveEffectiveProjectRole({
      ...baseInput,
      projectCrew: [
        {
          memberId: 'crew_b8',
          name: 'سارا',
          jobTitle: 'دستیار صحنه',
          roleLevel: 'L3',
          department: 'art_support',
          assignedUid: 'uid_sara',
        },
      ],
    });
    expect(projectB.role).toBe('L3');
    expect(projectB.department).toBe('art_support');
    expect(projectB.source).toBe('project_crew');

    const projectC = resolveEffectiveProjectRole({
      ...baseInput,
      projectCrew: [],
    });
    expect(projectC.role).toBe('L4');
    expect(projectC.source).toBe('global_account');
  });

  it('always elevates bootstrapped admin email to L1 management', () => {
    const resolved = resolveEffectiveProjectRole({
      userEmail: 'ADMIN@studio.ir',
      userUid: 'uid_admin',
      bootstrappedAdminEmail: 'admin@studio.ir',
      account: {
        roleLevel: 'L4',
        department: 'crew',
        displayName: 'مدیر',
      },
      projectCrew: [
        {
          memberId: 'crew_x',
          name: 'مدیر',
          jobTitle: 'تهیه‌کننده اجرایی',
          roleLevel: 'L3',
          department: 'production',
          assignedUid: 'uid_admin',
        },
      ],
    });

    expect(resolved.role).toBe('L1');
    expect(resolved.department).toBe('management');
    expect(resolved.source).toBe('admin');
    expect(resolved.memberId).toBe('crew_x');
  });
});
