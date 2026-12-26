import { describe, expect, it } from 'vitest';
import {
  buildNewProjectDocs,
  isValidFirestoreId,
  parseProjectMutationError,
  sanitizeProjectPatch,
} from '../projectPayload';

const BASE_IDS = {
  projectId: 'proj_1795000000_abc123',
  crewId: 'crew_1795000000_def456',
  sceneId: 'scene_1795000000_ghi789',
  callSheetId: 'cs_1795000000_jkl012',
  budgetId: 'bud_1795000000_mno345',
  messageId: 'msg_1795000000_pqr678',
};

describe('projectPayload', () => {
  it('builds rule-compliant project and starter template docs even with whitespace ownerName and short date', () => {
    const docs = buildNewProjectDocs({
      ownerUid: 'uid_owner_01',
      ownerName: '   ',
      withStarterTemplate: true,
      fallbackDateIso: '2026-12-25',
      ids: BASE_IDS,
      payload: {
        title: `  ${'شب‌های تهران '.repeat(25)}  `,
        productionType: 'feature',
        status: 'pre_production',
        directorName: 'مریم کاظمی',
        startDateIso: '2026',
        summary: 'خلاصه'.repeat(200),
      },
    });

    expect(isValidFirestoreId(docs.project.projectId)).toBe(true);
    expect(isValidFirestoreId(docs.project.ownerId)).toBe(true);
    expect(docs.project.title.length).toBeGreaterThanOrEqual(1);
    expect(docs.project.title.length).toBeLessThanOrEqual(160);
    expect(docs.project.directorName).toBe('مریم کاظمی');
    expect(docs.project.startDateIso).toBe('2026-12-25');
    expect(docs.project.summary.length).toBeLessThanOrEqual(600);

    // Exact firestore.rules field sets for starter docs
    expect(docs.starterCrew).not.toBeNull();
    expect(docs.starterCrew!.name).toBe('مریم کاظمی');
    expect(Object.keys(docs.starterCrew!).sort()).toEqual([
      'assignedUid',
      'avgRsvpMinutes',
      'department',
      'jobTitle',
      'memberId',
      'name',
      'onTimeRate',
      'ownerId',
      'projectId',
      'roleLevel',
      'stagesLogged',
      'status',
      'tasksCompleted',
    ]);

    expect(docs.starterScene).not.toBeNull();
    expect(docs.starterScene!.title.length).toBeLessThanOrEqual(180);
    expect(docs.starterScene!.shootDateIso).toBe('2026-12-25');

    expect(docs.starterCallSheet).not.toBeNull();
    expect(docs.starterCallSheet!.title.length).toBeLessThanOrEqual(180);
    expect(docs.starterCallSheet!.sceneIds).toEqual([BASE_IDS.sceneId]);
    expect(docs.starterCallSheet!.dateIso).toBe('2026-12-25');

    expect(docs.starterBudgetItem).not.toBeNull();
    expect(docs.starterBudgetItem!.plannedToman).toBeGreaterThanOrEqual(0);

    expect(docs.starterMessage).not.toBeNull();
    expect(docs.starterMessage!.senderName).toBe('مریم کاظمی');
    expect(docs.starterMessage!.body.length).toBeGreaterThanOrEqual(1);
    expect(docs.starterMessage!.body.length).toBeLessThanOrEqual(1000);
  });

  it('omits starter docs when withStarterTemplate is false', () => {
    const docs = buildNewProjectDocs({
      ownerUid: 'uid_owner_01',
      ownerName: 'علی رضایی',
      withStarterTemplate: false,
      ids: BASE_IDS,
      payload: {
        title: 'مستند کوتاه',
        productionType: 'documentary',
        status: 'shooting',
        directorName: 'سارا محمدی',
        startDateIso: '2026-12-25',
        summary: '',
      },
    });

    expect(docs.project.summary).toBe('');
    expect(docs.starterCrew).toBeNull();
    expect(docs.starterScene).toBeNull();
    expect(docs.starterCallSheet).toBeNull();
    expect(docs.starterBudgetItem).toBeNull();
    expect(docs.starterMessage).toBeNull();
  });

  it('rejects empty title, empty director, or invalid owner uid before calling Firestore', () => {
    expect(() =>
      buildNewProjectDocs({
        ownerUid: 'bad uid with space',
        ownerName: 'Test',
        withStarterTemplate: false,
        ids: BASE_IDS,
        payload: {
          title: 'تست',
          productionType: 'feature',
          status: 'pre_production',
          directorName: 'کارگردان',
          startDateIso: '2026-12-25',
          summary: '',
        },
      })
    ).toThrow();

    expect(() =>
      sanitizeProjectPatch({ directorName: '   ' })
    ).toThrow();

    const sanitized = sanitizeProjectPatch({
      title: '  پروژه ویرایش‌شده  ',
      startDateIso: '',
    });
    expect(sanitized.title).toBe('پروژه ویرایش‌شده');
    expect(String(sanitized.startDateIso).length).toBeGreaterThanOrEqual(8);
  });

  it('parses structured FirestoreErrorInfo into clear Persian diagnostics', () => {
    const permErr = new Error(
      JSON.stringify({
        error: 'Missing or insufficient permissions.',
        operationType: 'create',
        path: 'projects/proj_123',
        authInfo: { emailVerified: true },
      })
    );
    const parsedPerm = parseProjectMutationError(permErr);
    expect(parsedPerm.title).toContain('عدم دسترسی');
    expect(parsedPerm.detail).toContain('projects/proj_123');

    const unverifiedErr = new Error(
      JSON.stringify({
        error: 'Missing or insufficient permissions.',
        operationType: 'create',
        path: 'projects/proj_123',
        authInfo: { emailVerified: false },
      })
    );
    const parsedUnverified = parseProjectMutationError(unverifiedErr);
    expect(parsedUnverified.title).toContain('تأیید نشده');
  });

  it('preserves all expanded production types cleanly without falling back', () => {
    const types = [
      'feature',
      'series',
      'commercial',
      'documentary',
      'short_film',
      'music_video',
      'animation',
      'telefilm',
      'web_show',
      'corporate',
      'educational',
      'stage_event',
    ] as const;

    for (const productionType of types) {
      const docs = buildNewProjectDocs({
        ownerUid: 'uid_owner_01',
        ownerName: 'مدیر تولید',
        withStarterTemplate: false,
        ids: BASE_IDS,
        payload: {
          title: `پروژه ${productionType}`,
          productionType,
          status: 'pre_production',
          directorName: 'کارگردان نمونه',
          startDateIso: '2026-12-25',
          summary: '',
        },
      });
      expect(docs.project.productionType).toBe(productionType);
    }
  });
});
