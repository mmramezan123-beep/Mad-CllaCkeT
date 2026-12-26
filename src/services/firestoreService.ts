import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  PROJECT_ID,
} from '../firebase';
import {
  buildNewProjectDocs,
  sanitizeProjectPatch,
} from '../domain/projectPayload';
import {
  aggregateProjectPendingCounts,
  ProjectPendingCounts,
  readProjectSeenTimestamp,
} from '../domain/projectHubBadges';
import { buildSeedDatasets, INITIAL_50_CREW } from '../data/seedData';
import { buildSeedStoryboardShots } from '../data/storyboardCatalog';
import {
  buildDefaultMainProject,
  buildSeedContinuityTakes,
  buildSeedDailiesReviews,
  buildSeedScriptBreakdowns,
} from '../data/v2SeedData';
import {
  buildSeedEquipment,
  buildSeedLocations,
  buildSeedPurchaseOrders,
  buildSeedTimecards,
} from '../data/v3SeedData';
import {
  buildSeedAvailabilities,
  buildSeedDeptPackages,
  buildSeedExtras,
  buildSeedFestivalTargets,
  buildSeedLookbookAssets,
  buildSeedPostStages,
  buildSeedVoiceWasteTasks,
} from '../data/v4SeedData';
import {
  ActorScriptNote,
  AiScriptImportScene,
  AuditSeverity,
  AutomationRule,
  AvailabilityBlock,
  BREAKDOWN_CATEGORY_META,
  BreakdownElement,
  BudgetItem,
  CallSheet,
  ChannelMessage,
  ClacketProject,
  ContinuityTake,
  CrewMember,
  CrewTimecard,
  DailiesComment,
  DailiesReview,
  DailiesReviewStatus,
  DailyReport,
  DepartmentId,
  DepartmentPackage,
  DitBackupLog,
  EquipmentItem,
  EquipmentStatus,
  ExtraPerson,
  ExtraStatus,
  FestivalStatus,
  FestivalTarget,
  LinedCoverageLine,
  LiveNotification,
  LookbookAsset,
  PackageStatus,
  PostStage,
  PostStageStatus,
  Previz3dState,
  ProductionLocation,
  ProductionPhase,
  ProductionTask,
  ProjectDocument,
  PurchaseOrder,
  PurchaseOrderStatus,
  RoleLevel,
  ScheduleScene,
  ScriptBreakdown,
  StoryboardShot,
  TaskPriority,
  TaskStage,
  TaskStatus,
  TaskVisibility,
  TimecardStatus,
  UserAccount,
  VoiceWasteStatus,
  VoiceWasteTask,
} from '../types/clacket';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clip(value: string, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export async function ensureUserAndSeedWorkspace(
  uid: string,
  displayName: string,
  email: string | null
): Promise<UserAccount> {
  const userRef = doc(db, 'users', uid);
  const isBootAdmin = email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  let account: UserAccount | null = null;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      account = snap.data() as UserAccount;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (!account) {
    const roleLevel: RoleLevel = isBootAdmin ? 'L1' : 'L4';
    const department: DepartmentId = isBootAdmin ? 'management' : 'crew';
    const safeDisplayName = clip(displayName, 120) || 'عضو تیم فیلم‌سازی';
    const newProfile = {
      uid,
      displayName: safeDisplayName,
      roleLevel,
      department,
      crewMemberId: isBootAdmin ? 'crew_01' : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, newProfile);
      account = {
        uid,
        displayName: safeDisplayName,
        roleLevel,
        department,
        crewMemberId: newProfile.crewMemberId,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
  }

  // If L1 admin, non-destructively ensure V1 & V2 seed documents exist on clacket_main
  if (account.roleLevel === 'L1' || isBootAdmin) {
    try {
      const existingCrew = await getDocs(
        query(collection(db, 'crewMembers'), where('projectId', '==', PROJECT_ID), limit(1))
      );
      if (existingCrew.empty) {
        await seedInitialProjectData(uid, account.displayName);
      } else {
        const existingShots = await getDocs(
          query(collection(db, 'storyboardShots'), where('projectId', '==', PROJECT_ID), limit(1))
        );
        if (existingShots.empty) {
          await seedInitialStoryboardShots(uid);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'crewMembers');
    }
    await ensureDefaultProjectAndV2Seeds(uid);
    await ensureV4Seeds(uid, account.displayName);
  }

  return account;
}

export async function ensureDefaultProjectAndV2Seeds(ownerUid: string): Promise<void> {
  // 1. Default ClacketProject doc (non-destructive migration for existing clacket_main)
  const mainProjRef = doc(db, 'projects', PROJECT_ID);
  let mainProjExists = false;
  try {
    const mainProjSnap = await getDoc(mainProjRef);
    mainProjExists = mainProjSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `projects/${PROJECT_ID}`);
  }

  if (!mainProjExists) {
    try {
      const mainProject = buildDefaultMainProject(ownerUid);
      await setDoc(mainProjRef, {
        ...mainProject,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${PROJECT_ID}`);
    }
  }

  // 2. Seed V2 ScriptBreakdowns, ContinuityTakes, DailiesReviews if absent
  try {
    const [existingBd, existingCont, existingRev] = await Promise.all([
      getDocs(query(collection(db, 'scriptBreakdowns'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'continuityLogs'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'dailiesReviews'), where('projectId', '==', PROJECT_ID), limit(1))),
    ]);

    if (!existingBd.empty && !existingCont.empty && !existingRev.empty) return;

    const batch = writeBatch(db);
    if (existingBd.empty) {
      for (const bd of buildSeedScriptBreakdowns()) {
        batch.set(doc(db, 'scriptBreakdowns', bd.breakdownId), {
          ...bd,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          visibility: 'l1_l3',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingCont.empty) {
      for (const tk of buildSeedContinuityTakes()) {
        batch.set(doc(db, 'continuityLogs', tk.takeId), {
          ...tk,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingRev.empty) {
      for (const rev of buildSeedDailiesReviews()) {
        batch.set(doc(db, 'dailiesReviews', rev.reviewId), {
          ...rev,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          visibility: 'l1_l3',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'v2/seed');
  }

  // 3. Non-destructively seed V3 Locations, Equipment, Timecards & PurchaseOrders on clacket_main
  try {
    const [existingLoc, existingEq, existingTc, existingPo] = await Promise.all([
      getDocs(query(collection(db, 'locations'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'equipmentItems'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'timecards'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'purchaseOrders'), where('projectId', '==', PROJECT_ID), limit(1))),
    ]);

    if (!existingLoc.empty && !existingEq.empty && !existingTc.empty && !existingPo.empty) return;

    const v3Batch = writeBatch(db);
    if (existingLoc.empty) {
      for (const loc of buildSeedLocations()) {
        v3Batch.set(doc(db, 'locations', loc.locationId), {
          ...loc,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingEq.empty) {
      for (const eq of buildSeedEquipment()) {
        v3Batch.set(doc(db, 'equipmentItems', eq.equipmentId), {
          ...eq,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          visibility: 'l1_l3',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingTc.empty) {
      for (const tc of buildSeedTimecards()) {
        v3Batch.set(doc(db, 'timecards', tc.timecardId), {
          ...tc,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          visibility: 'l1_l3',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingPo.empty) {
      for (const po of buildSeedPurchaseOrders()) {
        v3Batch.set(doc(db, 'purchaseOrders', po.poId), {
          ...po,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await v3Batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'v3/seed');
  }
}

export async function ensureV4Seeds(ownerUid: string, ownerName: string): Promise<void> {
  try {
    const [exExtras, exLookbook, exPackages, exAvail, exWaste, exPost, exFest] = await Promise.all([
      getDocs(query(collection(db, 'extrasRegistry'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'lookbookAssets'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'deptPackages'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'availabilities'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'voiceWasteTasks'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'postStages'), where('projectId', '==', PROJECT_ID), limit(1))),
      getDocs(query(collection(db, 'festivalTargets'), where('projectId', '==', PROJECT_ID), limit(1))),
    ]);

    if (
      !exExtras.empty &&
      !exLookbook.empty &&
      !exPackages.empty &&
      !exAvail.empty &&
      !exWaste.empty &&
      !exPost.empty &&
      !exFest.empty
    ) {
      return;
    }

    const batch = writeBatch(db);
    if (exExtras.empty) {
      for (const item of buildSeedExtras()) {
        batch.set(doc(db, 'extrasRegistry', item.extraId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (exLookbook.empty) {
      for (const item of buildSeedLookbookAssets()) {
        batch.set(doc(db, 'lookbookAssets', item.assetId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (exPackages.empty) {
      for (const item of buildSeedDeptPackages()) {
        batch.set(doc(db, 'deptPackages', item.packageId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (exAvail.empty) {
      for (const item of buildSeedAvailabilities()) {
        batch.set(doc(db, 'availabilities', item.blockId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (exWaste.empty) {
      for (const item of buildSeedVoiceWasteTasks(ownerUid, ownerName || 'مدیر پروژه')) {
        batch.set(doc(db, 'voiceWasteTasks', item.wasteId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (exPost.empty) {
      for (const item of buildSeedPostStages()) {
        batch.set(doc(db, 'postStages', item.stageId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (exFest.empty) {
      for (const item of buildSeedFestivalTargets()) {
        batch.set(doc(db, 'festivalTargets', item.targetId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'v4/seed');
  }

  // Non-destructively ensure multi-tier timeline-connected sample tasks (all_crew & l1_l2) exist
  try {
    const existingAllCrewTask = await getDocs(
      query(
        collection(db, 'tasks'),
        where('projectId', '==', PROJECT_ID),
        where('visibility', '==', 'all_crew'),
        limit(1)
      )
    );
    if (existingAllCrewTask.empty) {
      const tierBatch = writeBatch(db);
      const todayIso = new Date().toISOString().slice(0, 10);
      const addDays = (delta: number) => {
        const d = new Date();
        d.setDate(d.getDate() + delta);
        return d.toISOString().slice(0, 10);
      };

      const seedTierTasks: Array<{
        taskId: string;
        visibility: TaskVisibility;
        title: string;
        description: string;
        phase: ProductionPhase;
        department: DepartmentId;
        sceneId: string;
        sceneNumber: string;
        shootDay: number;
        startDateIso: string;
        dueDateIso: string;
        milestoneTag: string;
        assigneeMemberId: string;
        assigneeName: string;
        priority: TaskPriority;
        status: TaskStatus;
        stages: TaskStage[];
        progressPercent: number;
      }> = [
        {
          taskId: 'task_crew_safety_day1',
          visibility: 'all_crew',
          title: 'چک‌لیست ایمنی باران مصنوعی، کابل‌کشی و تخلیه لوکیشن شبانه',
          description: 'تسک مشترک عوامل صحنه (L1 تا L4) پیش از شروع سکانس شبانه بارانی برای ایمنی برق، چادر تجهیزات و پارکینگ.',
          phase: 'production',
          department: 'crew',
          sceneId: 'scene_01',
          sceneNumber: '01A',
          shootDay: 1,
          startDateIso: todayIso,
          dueDateIso: addDays(1),
          milestoneTag: 'ایمنی صحنه روز ۱',
          assigneeMemberId: 'crew_18',
          assigneeName: 'بهنام شفیعی',
          priority: 'critical',
          status: 'in_progress',
          stages: [
            { id: 'st_1', title: 'عایق‌بندی کل تابلوهای برق و ژنراتور', done: true, completedBy: 'بهنام شفیعی' },
            { id: 'st_2', title: 'نصب چادر ضدآب مانیتور کارگردانی و دوربین', done: true, completedBy: 'بهنام شفیعی' },
            { id: 'st_3', title: 'تحویل بارانی و پوتین به کل عوامل صحنه (L4)', done: false },
          ],
          progressPercent: 67,
        },
        {
          taskId: 'task_crew_loadout_day2',
          visibility: 'all_crew',
          title: 'بارگیری و جابه‌جایی کاروان تجهیزات به لوکیشن روز دوم',
          description: 'هماهنگی کامل گروه حرکتی، ترابری و تدارکات جهت استقرار سر ساعت آفیش عمومی.',
          phase: 'pre_production',
          department: 'production',
          sceneId: 'scene_02',
          sceneNumber: '02',
          shootDay: 2,
          startDateIso: addDays(1),
          dueDateIso: addDays(2),
          milestoneTag: 'آفیش کاروان روز ۲',
          assigneeMemberId: 'crew_22',
          assigneeName: 'سعید کریمی',
          priority: 'high',
          status: 'queued',
          stages: [
            { id: 'st_1', title: 'تطبیق لیست بارنامه دوربین و نور با مدیر تولید', done: false },
            { id: 'st_2', title: 'تایید مسیر پارکینگ کامیون ژنراتور', done: false },
          ],
          progressPercent: 0,
        },
        {
          taskId: 'task_l1l2_post_lock',
          visibility: 'l1_l2',
          title: 'تایید بودجه و زمان‌بندی رندر نهایی تدوین و اصلاح رنگ (مدیران L1–L2)',
          description: 'هماهنگی سطح مدیران ارشد برای قفل نسخه تدوین نهایی و ارسال به استودیو صداگذاری.',
          phase: 'post_production',
          department: 'editing',
          sceneId: '',
          sceneNumber: '',
          shootDay: 0,
          startDateIso: addDays(4),
          dueDateIso: addDays(10),
          milestoneTag: 'قفل راف‌کات',
          assigneeMemberId: 'crew_06',
          assigneeName: 'مهدی صادقی',
          priority: 'high',
          status: 'queued',
          stages: [
            { id: 'st_1', title: 'جمع‌بندی دیلیزهای سکانس‌های شبانه', done: false },
            { id: 'st_2', title: 'تایید خروجی EDL و ارجاع به اصلاح رنگ', done: false },
          ],
          progressPercent: 0,
        },
      ];

      for (const item of seedTierTasks) {
        tierBatch.set(doc(db, 'tasks', item.taskId), {
          ...item,
          ownerId: ownerUid,
          projectId: PROJECT_ID,
          assigneeUid: '',
          dependsOnTaskIds: [],
          createdByUid: ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await tierBatch.commit();
    }
  } catch (err) {
    console.warn('Non-blocking multi-tier task seed notice:', err);
  }
}

export async function createProject(
  ownerUid: string,
  ownerName: string,
  payload: Omit<ClacketProject, 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  withStarterTemplate = true
): Promise<string> {
  const projectId = makeSafeId('proj');
  const crewId = makeSafeId('crew');
  const sceneId = makeSafeId('scene');
  const callSheetId = makeSafeId('cs');
  const budgetId = makeSafeId('bud');
  const messageId = makeSafeId('msg');

  // Validate and sanitize every field against firestore.rules before committing
  const docs = buildNewProjectDocs({
    ownerUid,
    ownerName,
    payload,
    withStarterTemplate,
    ids: {
      projectId,
      crewId,
      sceneId,
      callSheetId,
      budgetId,
      messageId,
    },
  });

  const errorPath = withStarterTemplate
    ? `projects/${projectId} (atomic starter batch)`
    : `projects/${projectId}`;

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'projects', projectId), {
      ...docs.project,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (docs.starterCrew) {
      batch.set(doc(db, 'crewMembers', docs.starterCrew.memberId), {
        ...docs.starterCrew,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (docs.starterScene) {
      batch.set(doc(db, 'scheduleScenes', docs.starterScene.sceneId), {
        ...docs.starterScene,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (docs.starterCallSheet) {
      batch.set(doc(db, 'callSheets', docs.starterCallSheet.callSheetId), {
        ...docs.starterCallSheet,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (docs.starterBudgetItem) {
      batch.set(doc(db, 'budgetItems', docs.starterBudgetItem.itemId), {
        ...docs.starterBudgetItem,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (docs.starterMessage) {
      batch.set(doc(db, 'messages', docs.starterMessage.messageId), {
        ...docs.starterMessage,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return projectId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, errorPath);
  }
}

export async function seedInitialStoryboardShots(ownerUid: string, projectId: string = PROJECT_ID): Promise<void> {
  try {
    const batch = writeBatch(db);
    const shots = buildSeedStoryboardShots();
    for (const shot of shots) {
      batch.set(doc(db, 'storyboardShots', shot.shotId), {
        ...shot,
        ownerId: ownerUid,
        projectId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'storyboardShots/seed');
  }
}

export async function seedInitialProjectData(ownerUid: string, ownerName: string): Promise<void> {
  const data = buildSeedDatasets(ownerUid, ownerName);

  // Batch 1: 50 public crewMembers + 50 isolated crewPrivate records (100 writes)
  try {
    const batch1 = writeBatch(db);
    for (const member of INITIAL_50_CREW) {
      const crewRef = doc(db, 'crewMembers', member.memberId);
      batch1.set(crewRef, {
        memberId: member.memberId,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        name: clip(member.name, 120),
        jobTitle: clip(member.jobTitle, 120),
        roleLevel: member.roleLevel,
        department: member.department,
        status: member.status,
        tasksCompleted: member.tasksCompleted,
        onTimeRate: member.onTimeRate,
        stagesLogged: member.stagesLogged,
        avgRsvpMinutes: member.avgRsvpMinutes,
        assignedUid: member.memberId === 'crew_01' ? ownerUid : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const privRef = doc(db, 'crewPrivate', member.memberId);
      batch1.set(privRef, {
        memberId: member.memberId,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        assignedUid: member.memberId === 'crew_01' ? ownerUid : '',
        email: clip(member.email, 160),
        phone: clip(member.phone, 40),
        emergencyContact: 'ستاد اضطراری تولید کلاکت',
        dailyRateToman: member.dailyRateToman,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'crewMembers/seed');
  }

  // Batch 2: Scenes, CallSheet, DailyReports, Tasks, Budget, Documents, Messages, Notifications, AutomationRules
  try {
    const batch2 = writeBatch(db);

    for (const scene of data.scenes) {
      batch2.set(doc(db, 'scheduleScenes', scene.sceneId), {
        ...scene,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch2.set(doc(db, 'callSheets', data.callSheet.callSheetId), {
      ...data.callSheet,
      ownerId: ownerUid,
      projectId: PROJECT_ID,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const rpt of data.dailyReports) {
      batch2.set(doc(db, 'dailyReports', rpt.reportId), {
        ...rpt,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const task of data.tasks) {
      batch2.set(doc(db, 'tasks', task.taskId), {
        ...task,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        visibility: 'l1_l3',
        createdByUid: ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of data.budgetItems) {
      batch2.set(doc(db, 'budgetItems', item.itemId), {
        ...item,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const d of data.documents) {
      batch2.set(doc(db, 'documents', d.docId), {
        ...d,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        visibility: 'l1_l3',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const msg of data.messages) {
      batch2.set(doc(db, 'messages', msg.messageId), {
        ...msg,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        createdAt: serverTimestamp(),
      });
    }

    for (const notif of data.notifications) {
      batch2.set(doc(db, 'notifications', notif.notifId), {
        ...notif,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        createdByUid: ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const rule of data.automationRules) {
      batch2.set(doc(db, 'automationRules', rule.ruleId), {
        ...rule,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        visibility: 'l1_l2',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch2.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'workspace/seed');
  }

  // Batch 3: 50 CallSheet RSVPs (must run after callSheet exists so parent exists() Master Gate passes!)
  try {
    const batch3 = writeBatch(db);
    INITIAL_50_CREW.forEach((member, idx) => {
      const confirmed = idx < 41;
      batch3.set(doc(db, 'callSheets', data.callSheet.callSheetId, 'rsvps', member.memberId), {
        memberId: member.memberId,
        callSheetId: data.callSheet.callSheetId,
        ownerId: ownerUid,
        projectId: PROJECT_ID,
        crewName: clip(member.name, 120),
        roleLevel: member.roleLevel,
        department: member.department,
        confirmed,
        confirmedByUid: confirmed ? ownerUid : '',
        note: confirmed ? 'تایید حضور سر ساعت آفیش' : '',
        updatedAt: serverTimestamp(),
      });
    });
    await batch3.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `callSheets/${data.callSheet.callSheetId}/rsvps`);
  }

  await seedInitialStoryboardShots(ownerUid, PROJECT_ID);
}

export async function createTask(
  ownerUid: string,
  creatorUid: string,
  payload: {
    title: string;
    description: string;
    phase: ProductionPhase;
    department: DepartmentId;
    visibility?: TaskVisibility;
    sceneId?: string;
    sceneNumber?: string;
    shootDay?: number;
    startDateIso?: string;
    dependsOnTaskIds?: string[];
    milestoneTag?: string;
    assigneeMemberId: string;
    assigneeName: string;
    priority: TaskPriority;
    dueDateIso: string;
    stages: TaskStage[];
  },
  projectId: string = PROJECT_ID
): Promise<string> {
  const taskId = makeSafeId('task');
  const safeStages = payload.stages.slice(0, 12);
  const doneCount = safeStages.filter((s) => s.done).length;
  const progressPercent = safeStages.length > 0 ? Math.round((doneCount / safeStages.length) * 100) : 0;
  const safeDepends = (payload.dependsOnTaskIds ?? [])
    .map((id) => clip(id, 128))
    .filter(Boolean)
    .slice(0, 10);

  try {
    await setDoc(doc(db, 'tasks', taskId), {
      taskId,
      ownerId: ownerUid,
      projectId,
      visibility: payload.visibility ?? 'l1_l3',
      title: clip(payload.title, 180),
      description: clip(payload.description, 800),
      phase: payload.phase,
      department: payload.department,
      sceneId: clip(payload.sceneId ?? '', 128),
      sceneNumber: clip(payload.sceneNumber ?? '', 24),
      shootDay: Math.max(0, Math.min(365, Math.round(Number(payload.shootDay ?? 0)))),
      startDateIso: clip(payload.startDateIso ?? payload.dueDateIso, 32),
      dependsOnTaskIds: safeDepends,
      milestoneTag: clip(payload.milestoneTag ?? '', 64),
      assigneeMemberId: clip(payload.assigneeMemberId, 128),
      assigneeName: clip(payload.assigneeName, 120),
      assigneeUid: '',
      priority: payload.priority,
      status: 'queued' as TaskStatus,
      dueDateIso: clip(payload.dueDateIso, 32),
      stages: safeStages,
      progressPercent,
      createdByUid: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tasks/${taskId}`);
  }
}

export async function updateTaskMetadata(
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    phase: ProductionPhase;
    department: DepartmentId;
    visibility: TaskVisibility;
    sceneId: string;
    sceneNumber: string;
    shootDay: number;
    startDateIso: string;
    dueDateIso: string;
    dependsOnTaskIds: string[];
    milestoneTag: string;
    assigneeMemberId: string;
    assigneeName: string;
    priority: TaskPriority;
    status: TaskStatus;
  }>
): Promise<void> {
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) clean.title = clip(patch.title, 180);
  if (patch.description !== undefined) clean.description = clip(patch.description, 800);
  if (patch.phase !== undefined) clean.phase = patch.phase;
  if (patch.department !== undefined) clean.department = patch.department;
  if (patch.visibility !== undefined) clean.visibility = patch.visibility;
  if (patch.sceneId !== undefined) clean.sceneId = clip(patch.sceneId, 128);
  if (patch.sceneNumber !== undefined) clean.sceneNumber = clip(patch.sceneNumber, 24);
  if (patch.shootDay !== undefined) {
    clean.shootDay = Math.max(0, Math.min(365, Math.round(Number(patch.shootDay) || 0)));
  }
  if (patch.startDateIso !== undefined) clean.startDateIso = clip(patch.startDateIso, 32);
  if (patch.dueDateIso !== undefined) clean.dueDateIso = clip(patch.dueDateIso, 32);
  if (patch.dependsOnTaskIds !== undefined) {
    clean.dependsOnTaskIds = patch.dependsOnTaskIds.map((id) => clip(id, 128)).filter(Boolean).slice(0, 10);
  }
  if (patch.milestoneTag !== undefined) clean.milestoneTag = clip(patch.milestoneTag, 64);
  if (patch.assigneeMemberId !== undefined) clean.assigneeMemberId = clip(patch.assigneeMemberId, 128);
  if (patch.assigneeName !== undefined) clean.assigneeName = clip(patch.assigneeName, 120);
  if (patch.priority !== undefined) clean.priority = patch.priority;
  if (patch.status !== undefined) clean.status = patch.status;

  try {
    await updateDoc(doc(db, 'tasks', taskId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateUserAccountRbac(
  uid: string,
  patch: {
    roleLevel: RoleLevel;
    department: DepartmentId;
    crewMemberId?: string;
    previousCrewMemberId?: string;
    subLeadFlag?: boolean;
  }
): Promise<void> {
  const safeCrewId = clip(patch.crewMemberId ?? '', 128);
  const prevCrewId = clip(patch.previousCrewMemberId ?? '', 128);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      roleLevel: patch.roleLevel,
      department: patch.department,
      crewMemberId: safeCrewId,
      ...(patch.subLeadFlag !== undefined ? { subLeadFlag: patch.subLeadFlag } : {}),
      updatedAt: serverTimestamp(),
    });

    if (prevCrewId && prevCrewId !== safeCrewId) {
      batch.update(doc(db, 'crewMembers', prevCrewId), {
        assignedUid: '',
        updatedAt: serverTimestamp(),
      });
    }

    if (safeCrewId) {
      batch.update(doc(db, 'crewMembers', safeCrewId), {
        assignedUid: uid,
        roleLevel: patch.roleLevel,
        department: patch.department,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateTaskStagesAndStatus(
  task: ProductionTask,
  nextStages: TaskStage[],
  nextStatus?: TaskStatus
): Promise<void> {
  const safeStages = nextStages.slice(0, 12);
  const doneCount = safeStages.filter((s) => s.done).length;
  const progressPercent = safeStages.length > 0 ? Math.round((doneCount / safeStages.length) * 100) : task.progressPercent;

  let resolvedStatus = nextStatus ?? task.status;
  if (!nextStatus) {
    if (progressPercent === 100 && task.status !== 'approved') {
      resolvedStatus = 'pending_review';
    } else if (progressPercent > 0 && task.status === 'queued') {
      resolvedStatus = 'in_progress';
    }
  }

  try {
    await updateDoc(doc(db, 'tasks', task.taskId), {
      stages: safeStages,
      progressPercent,
      status: resolvedStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tasks/${task.taskId}`);
  }
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function createScheduleScene(
  ownerUid: string,
  payload: Omit<ScheduleScene, 'sceneId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const sceneId = makeSafeId('scene');
  try {
    await setDoc(doc(db, 'scheduleScenes', sceneId), {
      sceneId,
      ownerId: ownerUid,
      projectId,
      sceneNumber: clip(payload.sceneNumber, 24),
      title: clip(payload.title, 180),
      intExt: payload.intExt,
      dayNight: payload.dayNight,
      eighths: Math.max(1, Math.min(160, Math.round(payload.eighths))),
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay))),
      shootDateIso: clip(payload.shootDateIso, 32),
      phase: payload.phase,
      location: clip(payload.location, 160),
      department: payload.department,
      status: payload.status,
      conflictNote: clip(payload.conflictNote ?? '', 300),
      ...(payload.episodeNumber ? { episodeNumber: clip(payload.episodeNumber, 24) } : {}),
      ...(payload.shootingBlock ? { shootingBlock: clip(payload.shootingBlock, 32) } : {}),
      ...(payload.locationId ? { locationId: clip(payload.locationId, 128) } : {}),
      ...(payload.estimatedWrapTime ? { estimatedWrapTime: clip(payload.estimatedWrapTime, 16) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sceneId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `scheduleScenes/${sceneId}`);
  }
}

export async function updateScheduleScene(
  sceneId: string,
  patch: Partial<
    Pick<
      ScheduleScene,
      | 'shootDay'
      | 'shootDateIso'
      | 'status'
      | 'conflictNote'
      | 'location'
      | 'episodeNumber'
      | 'shootingBlock'
      | 'estimatedWrapTime'
      | 'setupMinutes'
      | 'extrasNeededCount'
      | 'locked'
      | 'revisionColor'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'scheduleScenes', sceneId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `scheduleScenes/${sceneId}`);
  }
}

export async function syncCallSheetFromScenes(
  callSheet: CallSheet,
  sceneIds: string[],
  patch?: Partial<
    Pick<
      CallSheet,
      | 'title'
      | 'location'
      | 'locationAddress'
      | 'locationMapUrl'
      | 'nearestHospital'
      | 'parkingNotes'
      | 'generalCallTime'
      | 'deptCallTimes'
      | 'weatherSummary'
      | 'safetyNotes'
      | 'published'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'callSheets', callSheet.callSheetId), {
      sceneIds: sceneIds.slice(0, 30),
      ...(patch ?? {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `callSheets/${callSheet.callSheetId}`);
  }
}

export async function confirmCallSheetRsvp(
  callSheetId: string,
  memberId: string,
  uid: string,
  confirmed: boolean,
  note?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'callSheets', callSheetId, 'rsvps', memberId), {
      confirmed,
      confirmedByUid: uid,
      note: clip(note ?? (confirmed ? 'تایید حضور و دریافت آفیش' : ''), 240),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `callSheets/${callSheetId}/rsvps/${memberId}`);
  }
}

export async function createDailyReport(
  ownerUid: string,
  payload: Omit<DailyReport, 'reportId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const reportId = makeSafeId('dpr');
  try {
    await setDoc(doc(db, 'dailyReports', reportId), {
      reportId,
      ownerId: ownerUid,
      projectId,
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay))),
      dateIso: clip(payload.dateIso, 32),
      plannedEighths: Math.max(0, Math.min(200, Math.round(payload.plannedEighths))),
      shotEighths: Math.max(0, Math.min(200, Math.round(payload.shotEighths))),
      plannedSetups: Math.max(0, Math.min(200, Math.round(payload.plannedSetups))),
      completedSetups: Math.max(0, Math.min(200, Math.round(payload.completedSetups))),
      wrapTime: clip(payload.wrapTime, 16),
      delayMinutes: Math.max(0, Math.min(1440, Math.round(payload.delayMinutes))),
      delayReason: clip(payload.delayReason ?? '', 300),
      sceneNotes: clip(payload.sceneNotes, 1000),
      ...(payload.cameraRollsSummary ? { cameraRollsSummary: clip(payload.cameraRollsSummary, 240) } : {}),
      ...(payload.soundRollsSummary ? { soundRollsSummary: clip(payload.soundRollsSummary, 240) } : {}),
      ...(payload.mealPenalties !== undefined ? { mealPenalties: Math.max(0, Math.min(200, Math.round(payload.mealPenalties))) } : {}),
      ...(payload.safetyLog ? { safetyLog: clip(payload.safetyLog, 400) } : {}),
      authorName: clip(payload.authorName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `dailyReports/${reportId}`);
  }
}

export async function updateBudgetItemHotCost(
  itemId: string,
  actualToman: number,
  hotCostToman: number,
  notes?: string
): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      actualToman: Math.max(0, Math.round(actualToman)),
      hotCostToman: Math.max(0, Math.round(hotCostToman)),
      updatedAt: serverTimestamp(),
    };
    if (notes !== undefined) {
      patch.notes = clip(notes, 400);
    }
    await updateDoc(doc(db, 'budgetItems', itemId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `budgetItems/${itemId}`);
  }
}

export async function createBudgetItem(
  ownerUid: string,
  payload: Omit<BudgetItem, 'itemId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const itemId = makeSafeId('bud');
  try {
    await setDoc(doc(db, 'budgetItems', itemId), {
      itemId,
      ownerId: ownerUid,
      projectId,
      accountCode: clip(payload.accountCode, 24),
      category: payload.category,
      department: payload.department,
      title: clip(payload.title, 180),
      plannedToman: Math.max(0, Math.round(payload.plannedToman)),
      actualToman: Math.max(0, Math.round(payload.actualToman)),
      hotCostToman: Math.max(0, Math.round(payload.hotCostToman)),
      notes: clip(payload.notes ?? '', 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return itemId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `budgetItems/${itemId}`);
  }
}

export async function createProjectDocument(
  ownerUid: string,
  payload: Omit<ProjectDocument, 'docId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const docId = makeSafeId('doc');
  try {
    await setDoc(doc(db, 'documents', docId), {
      docId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      title: clip(payload.title, 180),
      category: payload.category,
      department: payload.department,
      version: clip(payload.version, 32),
      ...(payload.revisionColor ? { revisionColor: payload.revisionColor } : {}),
      summary: clip(payload.summary, 600),
      ...(payload.attachmentUrl ? { attachmentUrl: clip(payload.attachmentUrl, 500) } : {}),
      ...(payload.localMediaId ? { localMediaId: clip(payload.localMediaId, 128) } : {}),
      ...(payload.fileName ? { fileName: clip(payload.fileName, 180) } : {}),
      ...(payload.mimeType ? { mimeType: clip(payload.mimeType, 120) } : {}),
      uploadedByName: clip(payload.uploadedByName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `documents/${docId}`);
  }
}

export async function sendChannelMessage(
  ownerUid: string,
  payload: Omit<ChannelMessage, 'messageId' | 'ownerId' | 'projectId' | 'createdAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const messageId = makeSafeId('msg');
  try {
    await setDoc(doc(db, 'messages', messageId), {
      messageId,
      ownerId: ownerUid,
      projectId,
      channel: payload.channel,
      senderUid: payload.senderUid,
      senderName: clip(payload.senderName, 120),
      senderRole: payload.senderRole,
      body: clip(payload.body, 1000),
      linkedTaskTitle: clip(payload.linkedTaskTitle ?? '', 180),
      ...(payload.pinned !== undefined ? { pinned: Boolean(payload.pinned) } : {}),
      ...(payload.attachmentLabel ? { attachmentLabel: clip(payload.attachmentLabel, 160) } : {}),
      ...(payload.attachmentUrl ? { attachmentUrl: clip(payload.attachmentUrl, 500) } : {}),
      ...(payload.attachmentLocalMediaId ? { attachmentLocalMediaId: clip(payload.attachmentLocalMediaId, 128) } : {}),
      ...(payload.attachmentKind ? { attachmentKind: payload.attachmentKind } : {}),
      createdAt: serverTimestamp(),
    });
    return messageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `messages/${messageId}`);
  }
}

export async function dispatchNotification(
  ownerUid: string,
  creatorUid: string,
  payload: {
    targetScope: 'all' | RoleLevel;
    targetDepartment: 'all' | DepartmentId;
    title: string;
    body: string;
    kind: LiveNotification['kind'];
    severity: LiveNotification['severity'];
  },
  projectId: string = PROJECT_ID
): Promise<string> {
  const notifId = makeSafeId('notif');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      notifId,
      ownerId: ownerUid,
      projectId,
      targetScope: payload.targetScope,
      targetDepartment: payload.targetDepartment,
      title: clip(payload.title, 160),
      body: clip(payload.body, 500),
      kind: payload.kind,
      severity: payload.severity,
      readByUids: [],
      createdByUid: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return notifId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function markNotificationRead(notif: LiveNotification, uid: string): Promise<void> {
  if (notif.readByUids.includes(uid)) return;
  const next = [...notif.readByUids, uid].slice(0, 60);
  try {
    await updateDoc(doc(db, 'notifications', notif.notifId), {
      readByUids: next,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notif.notifId}`);
  }
}

export async function createAutomationRule(
  ownerUid: string,
  payload: Omit<AutomationRule, 'ruleId' | 'ownerId' | 'projectId' | 'visibility' | 'runsCount' | 'createdAt' | 'updatedAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const ruleId = makeSafeId('auto');
  try {
    await setDoc(doc(db, 'automationRules', ruleId), {
      ruleId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l2',
      name: clip(payload.name, 160),
      triggerEvent: payload.triggerEvent,
      sourceDepartment: payload.sourceDepartment,
      targetDepartment: payload.targetDepartment,
      actionSummary: clip(payload.actionSummary, 240),
      enabled: payload.enabled,
      runsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ruleId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `automationRules/${ruleId}`);
  }
}

export async function toggleAutomationRule(ruleId: string, enabled: boolean, runsCount?: number): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      enabled,
      updatedAt: serverTimestamp(),
    };
    if (runsCount !== undefined) {
      patch.runsCount = runsCount;
    }
    await updateDoc(doc(db, 'automationRules', ruleId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `automationRules/${ruleId}`);
  }
}

export async function updateCrewMemberStatusOrRole(
  memberId: string,
  patch: Partial<
    Pick<
      CrewMember,
      'roleLevel' | 'department' | 'status' | 'tasksCompleted' | 'stagesLogged' | 'jobTitle' | 'assignedUid'
    >
  >
): Promise<void> {
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.roleLevel !== undefined) clean.roleLevel = patch.roleLevel;
  if (patch.department !== undefined) clean.department = patch.department;
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.tasksCompleted !== undefined) clean.tasksCompleted = patch.tasksCompleted;
  if (patch.stagesLogged !== undefined) clean.stagesLogged = patch.stagesLogged;
  if (patch.jobTitle !== undefined && patch.jobTitle.trim()) {
    clean.jobTitle = clip(patch.jobTitle, 120);
  }
  if (patch.assignedUid !== undefined) {
    clean.assignedUid = clip(patch.assignedUid, 128);
  }
  try {
    await updateDoc(doc(db, 'crewMembers', memberId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `crewMembers/${memberId}`);
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
  }
}

export async function createStoryboardShot(
  ownerUid: string,
  payload: Omit<StoryboardShot, 'shotId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
  projectId: string = PROJECT_ID
): Promise<string> {
  const shotId = makeSafeId('shot');
  try {
    await setDoc(doc(db, 'storyboardShots', shotId), {
      shotId,
      ownerId: ownerUid,
      projectId,
      sceneId: clip(payload.sceneId, 128),
      sceneNumber: clip(payload.sceneNumber, 24),
      shotNumber: clip(payload.shotNumber, 24),
      orderIndex: Math.max(0, Math.min(500, Math.round(payload.orderIndex))),
      title: clip(payload.title, 180),
      setId: clip(payload.setId, 64),
      lightingMood: clip(payload.lightingMood, 64),
      shotSize: payload.shotSize,
      cameraAngle: payload.cameraAngle,
      cameraMovement: clip(payload.cameraMovement, 80),
      cameraBodyId: clip(payload.cameraBodyId, 64),
      lensBrandId: clip(payload.lensBrandId, 64),
      focalLengthMm: Math.max(12, Math.min(300, Math.round(payload.focalLengthMm))),
      tStop: Math.max(0.95, Math.min(22, Number(payload.tStop))),
      focusDistanceM: Math.max(0.5, Math.min(50, Number(payload.focusDistanceM))),
      aspectRatio: payload.aspectRatio,
      durationSec: Math.max(1, Math.min(600, Math.round(payload.durationSec))),
      actors: payload.actors.slice(0, 12),
      actionNotes: clip(payload.actionNotes, 800),
      dialogue: clip(payload.dialogue, 500),
      directorNotes: clip(payload.directorNotes ?? '', 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return shotId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `storyboardShots/${shotId}`);
  }
}

export async function updateStoryboardShot(
  shotId: string,
  payload: Partial<Omit<StoryboardShot, 'shotId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.sceneId !== undefined) cleanPatch.sceneId = clip(payload.sceneId, 128);
    if (payload.sceneNumber !== undefined) cleanPatch.sceneNumber = clip(payload.sceneNumber, 24);
    if (payload.shotNumber !== undefined) cleanPatch.shotNumber = clip(payload.shotNumber, 24);
    if (payload.orderIndex !== undefined) cleanPatch.orderIndex = Math.max(0, Math.min(500, Math.round(payload.orderIndex)));
    if (payload.title !== undefined) cleanPatch.title = clip(payload.title, 180);
    if (payload.setId !== undefined) cleanPatch.setId = clip(payload.setId, 64);
    if (payload.lightingMood !== undefined) cleanPatch.lightingMood = clip(payload.lightingMood, 64);
    if (payload.shotSize !== undefined) cleanPatch.shotSize = payload.shotSize;
    if (payload.cameraAngle !== undefined) cleanPatch.cameraAngle = payload.cameraAngle;
    if (payload.cameraMovement !== undefined) cleanPatch.cameraMovement = clip(payload.cameraMovement, 80);
    if (payload.cameraBodyId !== undefined) cleanPatch.cameraBodyId = clip(payload.cameraBodyId, 64);
    if (payload.lensBrandId !== undefined) cleanPatch.lensBrandId = clip(payload.lensBrandId, 64);
    if (payload.focalLengthMm !== undefined) cleanPatch.focalLengthMm = Math.max(12, Math.min(300, Math.round(payload.focalLengthMm)));
    if (payload.tStop !== undefined) cleanPatch.tStop = Math.max(0.95, Math.min(22, Number(payload.tStop)));
    if (payload.focusDistanceM !== undefined) cleanPatch.focusDistanceM = Math.max(0.5, Math.min(50, Number(payload.focusDistanceM)));
    if (payload.aspectRatio !== undefined) cleanPatch.aspectRatio = payload.aspectRatio;
    if (payload.durationSec !== undefined) cleanPatch.durationSec = Math.max(1, Math.min(600, Math.round(payload.durationSec)));
    if (payload.actors !== undefined) cleanPatch.actors = payload.actors.slice(0, 12);
    if (payload.actionNotes !== undefined) cleanPatch.actionNotes = clip(payload.actionNotes, 800);
    if (payload.dialogue !== undefined) cleanPatch.dialogue = clip(payload.dialogue, 500);
    if (payload.directorNotes !== undefined) cleanPatch.directorNotes = clip(payload.directorNotes, 500);
    if (payload.previz3dState !== undefined) {
      cleanPatch.previz3dState = {
        focalLengthMm: Math.max(12, Math.min(300, Math.round(payload.previz3dState.focalLengthMm))),
        lighting: payload.previz3dState.lighting,
        camPreset: payload.previz3dState.camPreset,
        ...(Array.isArray(payload.previz3dState.camPos)
          ? { camPos: payload.previz3dState.camPos.slice(0, 3) }
          : {}),
        ...(Array.isArray(payload.previz3dState.targetPos)
          ? { targetPos: payload.previz3dState.targetPos.slice(0, 3) }
          : {}),
      };
    }

    await updateDoc(doc(db, 'storyboardShots', shotId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `storyboardShots/${shotId}`);
  }
}

export async function deleteStoryboardShot(shotId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'storyboardShots', shotId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `storyboardShots/${shotId}`);
  }
}

// =========================================================
// Clacket V2 — Script Breakdown, Continuity & Dailies CRUD
// =========================================================

export async function upsertScriptBreakdown(
  ownerUid: string,
  projectId: string,
  payload: {
    breakdownId?: string;
    sceneId: string;
    sceneNumber: string;
    sceneTitle: string;
    scriptText: string;
    elements: BreakdownElement[];
    version: string;
    updatedByName: string;
  }
): Promise<string> {
  const breakdownId =
    payload.breakdownId || `bd_${projectId}_${payload.sceneId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const ref = doc(db, 'scriptBreakdowns', breakdownId);
  try {
    const existingSnap = await getDoc(ref);
    const safeElements = payload.elements.slice(0, 60);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        sceneTitle: clip(payload.sceneTitle, 220),
        scriptText: clip(payload.scriptText, 8000),
        elements: safeElements,
        version: clip(payload.version, 40),
        updatedByName: clip(payload.updatedByName, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        breakdownId,
        ownerId: ownerUid,
        projectId,
        visibility: 'l1_l3',
        sceneId: clip(payload.sceneId, 128),
        sceneNumber: clip(payload.sceneNumber, 24),
        sceneTitle: clip(payload.sceneTitle, 220),
        scriptText: clip(payload.scriptText, 8000),
        elements: safeElements,
        version: clip(payload.version || 'v1.0', 40),
        updatedByName: clip(payload.updatedByName, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return breakdownId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `scriptBreakdowns/${breakdownId}`);
  }
}

export async function createContinuityTake(
  ownerUid: string,
  projectId: string,
  payload: Omit<ContinuityTake, 'takeId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const takeId = makeSafeId('take');
  try {
    await setDoc(doc(db, 'continuityLogs', takeId), {
      takeId,
      ownerId: ownerUid,
      projectId,
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay))),
      sceneId: clip(payload.sceneId, 128),
      sceneNumber: clip(payload.sceneNumber, 24),
      shotNumber: clip(payload.shotNumber, 24),
      takeNumber: Math.max(1, Math.min(99, Math.round(payload.takeNumber))),
      isCircleTake: Boolean(payload.isCircleTake),
      cameraRoll: clip(payload.cameraRoll, 32),
      soundRoll: clip(payload.soundRoll, 32),
      lensSpec: clip(payload.lensSpec, 120),
      durationSec: Math.max(1, Math.min(1800, Math.round(payload.durationSec))),
      eyeline: clip(payload.eyeline, 200),
      continuityNotes: clip(payload.continuityNotes, 600),
      status: payload.status,
      loggedByName: clip(payload.loggedByName, 120),
      syncedToDpr: Boolean(payload.syncedToDpr),
      ...(payload.referencePhotoUrl ? { referencePhotoUrl: clip(payload.referencePhotoUrl, 500) } : {}),
      ...(payload.referencePhotoLocalId ? { referencePhotoLocalId: clip(payload.referencePhotoLocalId, 128) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return takeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `continuityLogs/${takeId}`);
  }
}

export async function updateContinuityTake(
  takeId: string,
  patch: Partial<
    Pick<
      ContinuityTake,
      'status' | 'isCircleTake' | 'eyeline' | 'continuityNotes' | 'durationSec' | 'lensSpec' | 'syncedToDpr'
    >
  >
): Promise<void> {
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) cleanPatch.status = patch.status;
    if (patch.isCircleTake !== undefined) cleanPatch.isCircleTake = Boolean(patch.isCircleTake);
    if (patch.eyeline !== undefined) cleanPatch.eyeline = clip(patch.eyeline, 200);
    if (patch.continuityNotes !== undefined) cleanPatch.continuityNotes = clip(patch.continuityNotes, 600);
    if (patch.durationSec !== undefined) cleanPatch.durationSec = Math.max(1, Math.min(1800, Math.round(patch.durationSec)));
    if (patch.lensSpec !== undefined) cleanPatch.lensSpec = clip(patch.lensSpec, 120);
    if (patch.syncedToDpr !== undefined) cleanPatch.syncedToDpr = Boolean(patch.syncedToDpr);

    await updateDoc(doc(db, 'continuityLogs', takeId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `continuityLogs/${takeId}`);
  }
}

export async function deleteContinuityTake(takeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'continuityLogs', takeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `continuityLogs/${takeId}`);
  }
}

export async function createDailiesReview(
  ownerUid: string,
  projectId: string,
  payload: Omit<
    DailiesReview,
    'reviewId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
  >
): Promise<string> {
  const reviewId = makeSafeId('rev');
  try {
    await setDoc(doc(db, 'dailiesReviews', reviewId), {
      reviewId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      title: clip(payload.title, 180),
      sceneNumber: clip(payload.sceneNumber, 24),
      version: clip(payload.version, 40),
      durationSec: Math.max(1, Math.min(7200, Math.round(payload.durationSec))),
      fps: payload.fps ?? 24,
      ...(payload.videoUrl ? { videoUrl: clip(payload.videoUrl, 500) } : {}),
      ...(payload.localVideoId ? { localVideoId: clip(payload.localVideoId, 128) } : {}),
      status: payload.status,
      circleTakeRef: clip(payload.circleTakeRef ?? '', 64),
      thumbnailSetId: clip(payload.thumbnailSetId, 64),
      uploaderName: clip(payload.uploaderName, 120),
      comments: payload.comments.slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reviewId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `dailiesReviews/${reviewId}`);
  }
}

export async function updateDailiesReviewComments(
  reviewId: string,
  comments: DailiesComment[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'dailiesReviews', reviewId), {
      comments: comments.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `dailiesReviews/${reviewId}`);
  }
}

export async function updateDailiesReviewStatus(
  reviewId: string,
  status: DailiesReviewStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'dailiesReviews', reviewId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `dailiesReviews/${reviewId}`);
  }
}

export async function updateDailiesReviewMedia(
  reviewId: string,
  patch: { videoUrl?: string; localVideoId?: string; durationSec?: number; fps?: 24 | 25 | 30 }
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.videoUrl !== undefined) clean.videoUrl = clip(patch.videoUrl, 500);
    if (patch.localVideoId !== undefined) clean.localVideoId = clip(patch.localVideoId, 128);
    if (patch.durationSec !== undefined) clean.durationSec = Math.max(1, Math.min(7200, Math.round(patch.durationSec)));
    if (patch.fps !== undefined) clean.fps = patch.fps;
    await updateDoc(doc(db, 'dailiesReviews', reviewId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `dailiesReviews/${reviewId}`);
  }
}

// =========================================================
// Clacket V3 — Multi-Day CallSheet, Crew Onboarding, Message Pin,
// Locations, Equipment, Timecards, PurchaseOrders, Script Import
// =========================================================

export async function createCallSheet(
  ownerUid: string,
  projectId: string,
  payload: Omit<CallSheet, 'callSheetId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
  crewList: CrewMember[]
): Promise<string> {
  const callSheetId = makeSafeId('cs');
  try {
    await setDoc(doc(db, 'callSheets', callSheetId), {
      callSheetId,
      ownerId: ownerUid,
      projectId,
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay))),
      dateIso: clip(payload.dateIso, 32),
      title: clip(payload.title, 180),
      location: clip(payload.location, 160),
      locationAddress: clip(payload.locationAddress ?? '', 240),
      ...(payload.locationMapUrl ? { locationMapUrl: clip(payload.locationMapUrl, 500) } : {}),
      ...(payload.locationId ? { locationId: clip(payload.locationId, 128) } : {}),
      ...(payload.nearestHospital ? { nearestHospital: clip(payload.nearestHospital, 200) } : {}),
      ...(payload.parkingNotes ? { parkingNotes: clip(payload.parkingNotes, 300) } : {}),
      weatherSummary: clip(payload.weatherSummary, 120),
      sunrise: clip(payload.sunrise, 16),
      sunset: clip(payload.sunset, 16),
      generalCallTime: clip(payload.generalCallTime, 16),
      deptCallTimes: payload.deptCallTimes,
      sceneIds: payload.sceneIds.slice(0, 30),
      safetyNotes: clip(payload.safetyNotes, 600),
      published: Boolean(payload.published),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (crewList.length > 0) {
      const batch = writeBatch(db);
      for (const member of crewList.slice(0, 80)) {
        batch.set(doc(db, 'callSheets', callSheetId, 'rsvps', member.memberId), {
          memberId: member.memberId,
          callSheetId,
          ownerId: ownerUid,
          projectId,
          crewName: clip(member.name, 120),
          roleLevel: member.roleLevel,
          department: member.department,
          confirmed: false,
          confirmedByUid: '',
          note: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return callSheetId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `callSheets/${callSheetId}`);
  }
}

export async function createCrewMember(
  ownerUid: string,
  projectId: string,
  payload: {
    name: string;
    jobTitle: string;
    roleLevel: RoleLevel;
    department: DepartmentId;
    status: CrewMember['status'];
    email: string;
    phone: string;
    dailyRateToman: number;
  }
): Promise<string> {
  const memberId = makeSafeId('crew');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'crewMembers', memberId), {
      memberId,
      ownerId: ownerUid,
      projectId,
      name: clip(payload.name, 120),
      jobTitle: clip(payload.jobTitle, 120),
      roleLevel: payload.roleLevel,
      department: payload.department,
      status: payload.status,
      tasksCompleted: 0,
      onTimeRate: 100,
      stagesLogged: 0,
      avgRsvpMinutes: 5,
      assignedUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'crewPrivate', memberId), {
      memberId,
      ownerId: ownerUid,
      projectId,
      assignedUid: '',
      email: clip(payload.email, 160),
      phone: clip(payload.phone, 40),
      emergencyContact: 'ستاد تولید',
      dailyRateToman: Math.max(0, Math.min(500_000_000, Math.round(payload.dailyRateToman))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return memberId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `crewMembers/${memberId}`);
  }
}

export async function toggleMessagePin(messageId: string, pinned: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'messages', messageId), { pinned: Boolean(pinned) });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `messages/${messageId}`);
  }
}

export async function createLocation(
  ownerUid: string,
  projectId: string,
  payload: Omit<ProductionLocation, 'locationId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const locationId = makeSafeId('loc');
  try {
    await setDoc(doc(db, 'locations', locationId), {
      locationId,
      ownerId: ownerUid,
      projectId,
      name: clip(payload.name, 160),
      address: clip(payload.address, 240),
      ...(payload.mapUrl ? { mapUrl: clip(payload.mapUrl, 500) } : {}),
      permitStatus: payload.permitStatus,
      dailyFeeToman: Math.max(0, Math.round(payload.dailyFeeToman)),
      powerSpecs: clip(payload.powerSpecs, 300),
      parkingNotes: clip(payload.parkingNotes, 300),
      soundNotes: clip(payload.soundNotes, 300),
      contactName: clip(payload.contactName, 120),
      ...(payload.contactPhone ? { contactPhone: clip(payload.contactPhone, 40) } : {}),
      ...(payload.photoUrl ? { photoUrl: clip(payload.photoUrl, 500) } : {}),
      ...(payload.localPhotoId ? { localPhotoId: clip(payload.localPhotoId, 128) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return locationId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `locations/${locationId}`);
  }
}

export async function updateLocation(
  locationId: string,
  patch: Partial<Omit<ProductionLocation, 'locationId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'locations', locationId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `locations/${locationId}`);
  }
}

export async function deleteLocation(locationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'locations', locationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `locations/${locationId}`);
  }
}

export async function createEquipmentItem(
  ownerUid: string,
  projectId: string,
  payload: Omit<EquipmentItem, 'equipmentId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const equipmentId = makeSafeId('eq');
  try {
    await setDoc(doc(db, 'equipmentItems', equipmentId), {
      equipmentId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      name: clip(payload.name, 180),
      category: payload.category,
      vendorName: clip(payload.vendorName, 120),
      serialNumber: clip(payload.serialNumber, 64),
      quantity: Math.max(1, Math.min(500, Math.round(payload.quantity))),
      dailyRateToman: Math.max(0, Math.round(payload.dailyRateToman)),
      status: payload.status,
      assignedShootDays: payload.assignedShootDays.slice(0, 120).map((d) => Math.max(1, Math.round(d))),
      notes: clip(payload.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return equipmentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `equipmentItems/${equipmentId}`);
  }
}

export async function updateEquipmentStatus(
  equipmentId: string,
  status: EquipmentStatus,
  notes?: string
): Promise<void> {
  try {
    const patch: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
    if (notes !== undefined) patch.notes = clip(notes, 400);
    await updateDoc(doc(db, 'equipmentItems', equipmentId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `equipmentItems/${equipmentId}`);
  }
}

export async function deleteEquipmentItem(equipmentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'equipmentItems', equipmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `equipmentItems/${equipmentId}`);
  }
}

export async function createTimecard(
  ownerUid: string,
  projectId: string,
  payload: Omit<CrewTimecard, 'timecardId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const timecardId = makeSafeId('tc');
  try {
    await setDoc(doc(db, 'timecards', timecardId), {
      timecardId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      memberId: clip(payload.memberId, 128),
      crewName: clip(payload.crewName, 120),
      department: payload.department,
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay))),
      dateIso: clip(payload.dateIso, 32),
      callIn: clip(payload.callIn, 16),
      mealOut: clip(payload.mealOut, 16),
      mealIn: clip(payload.mealIn, 16),
      wrapOut: clip(payload.wrapOut, 16),
      regularHours: Math.max(0, Math.min(24, Number(payload.regularHours))),
      overtimeHours: Math.max(0, Math.min(24, Number(payload.overtimeHours))),
      mealPenaltyCount: Math.max(0, Math.min(12, Math.round(payload.mealPenaltyCount))),
      status: payload.status,
      notes: clip(payload.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return timecardId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `timecards/${timecardId}`);
  }
}

export async function updateTimecardStatus(
  timecardId: string,
  status: TimecardStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'timecards', timecardId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `timecards/${timecardId}`);
  }
}

export async function deleteTimecard(timecardId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'timecards', timecardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `timecards/${timecardId}`);
  }
}

export async function createPurchaseOrder(
  ownerUid: string,
  projectId: string,
  payload: Omit<PurchaseOrder, 'poId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const poId = makeSafeId('po');
  try {
    await setDoc(doc(db, 'purchaseOrders', poId), {
      poId,
      ownerId: ownerUid,
      projectId,
      budgetItemId: clip(payload.budgetItemId, 128),
      accountCode: clip(payload.accountCode, 24),
      vendorName: clip(payload.vendorName, 120),
      description: clip(payload.description, 300),
      amountToman: Math.max(0, Math.round(payload.amountToman)),
      dateIso: clip(payload.dateIso, 32),
      status: payload.status,
      ...(payload.receiptUrl ? { receiptUrl: clip(payload.receiptUrl, 500) } : {}),
      ...(payload.receiptLocalMediaId ? { receiptLocalMediaId: clip(payload.receiptLocalMediaId, 128) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return poId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `purchaseOrders/${poId}`);
  }
}

export async function updatePurchaseOrderStatus(
  poId: string,
  status: PurchaseOrderStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'purchaseOrders', poId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `purchaseOrders/${poId}`);
  }
}

export async function deletePurchaseOrder(poId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'purchaseOrders', poId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `purchaseOrders/${poId}`);
  }
}

export async function batchImportScriptScenes(
  ownerUid: string,
  projectId: string,
  importerName: string,
  importedScenes: AiScriptImportScene[],
  startShootDay: number,
  startDateIso: string
): Promise<number> {
  if (importedScenes.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    const capped = importedScenes.slice(0, 20);
    capped.forEach((sc, idx) => {
      const sceneId = makeSafeId(`sc${idx}`);
      const shootDay = Math.min(365, Math.max(1, startShootDay + Math.floor(idx / 3)));
      const d = new Date(startDateIso || new Date().toISOString().slice(0, 10));
      d.setDate(d.getDate() + Math.floor(idx / 3));
      const shootDateIso = Number.isNaN(d.getTime())
        ? new Date().toISOString().slice(0, 10)
        : d.toISOString().slice(0, 10);

      batch.set(doc(db, 'scheduleScenes', sceneId), {
        sceneId,
        ownerId: ownerUid,
        projectId,
        sceneNumber: clip(sc.sceneNumber || String(idx + 1), 24),
        title: clip(sc.title || sc.synopsis || `سکانس ${idx + 1}`, 180),
        intExt: sc.intExt,
        dayNight: sc.dayNight,
        eighths: Math.max(1, Math.min(160, Math.round(sc.eighths || 8))),
        shootDay,
        shootDateIso,
        phase: 'pre_production' as ProductionPhase,
        location: clip(sc.location || 'لوکیشن تعریف‌نشده', 160),
        department: 'cinematography' as DepartmentId,
        status: 'scheduled',
        conflictNote: '',
        ...(sc.episodeNumber ? { episodeNumber: clip(sc.episodeNumber, 24) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const breakdownId = `bd_${projectId}_${sceneId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
      const elements: BreakdownElement[] = (sc.elements ?? []).slice(0, 50).map((el, eIdx) => {
        const cat = el.category in BREAKDOWN_CATEGORY_META ? el.category : 'props';
        return {
          id: `el_${eIdx + 1}`,
          category: cat,
          name: clip(el.name, 80),
          quantity: Math.max(1, Math.min(500, Math.round(el.quantity || 1))),
          department: BREAKDOWN_CATEGORY_META[cat].department,
          notes: clip(el.notes ?? '', 160),
        };
      });

      batch.set(doc(db, 'scriptBreakdowns', breakdownId), {
        breakdownId,
        ownerId: ownerUid,
        projectId,
        visibility: 'l1_l3',
        sceneId,
        sceneNumber: clip(sc.sceneNumber || String(idx + 1), 24),
        sceneTitle: clip(sc.title || sc.synopsis || `سکانس ${idx + 1}`, 220),
        scriptText: clip(sc.scriptExcerpt || sc.synopsis || '', 8000),
        elements,
        version: 'نسخه ۱.۰ (ورود هوشمند)',
        updatedByName: clip(importerName, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return capped.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'scriptImport/batch');
  }
}

// =========================================================
// Clacket V4 — Lined Script, Extras, Lookbook, Packages,
// Availabilities, Voice Waste Tasks, Post Pipeline, Festivals
// =========================================================

export async function updateScriptBreakdownLinedCoverage(
  breakdownId: string,
  linedCoverage: LinedCoverageLine[],
  updatedByName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'scriptBreakdowns', breakdownId), {
      linedCoverage: linedCoverage.slice(0, 40),
      updatedByName: clip(updatedByName, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `scriptBreakdowns/${breakdownId}`);
  }
}

export async function createExtraPerson(
  ownerUid: string,
  projectId: string,
  payload: Omit<ExtraPerson, 'extraId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const extraId = makeSafeId('ext');
  try {
    await setDoc(doc(db, 'extrasRegistry', extraId), {
      extraId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      fullName: clip(payload.fullName, 120),
      nationalIdMasked: clip(payload.nationalIdMasked, 32),
      phone: clip(payload.phone, 32),
      gender: payload.gender,
      ageGroup: payload.ageGroup,
      clothingSize: clip(payload.clothingSize, 16),
      shoeSize: clip(payload.shoeSize, 16),
      assignedScenes: payload.assignedScenes.slice(0, 20),
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay))),
      callTime: clip(payload.callTime, 16),
      status: payload.status,
      voucherSigned: Boolean(payload.voucherSigned),
      dailyFeeToman: Math.max(0, Math.min(50_000_000, Math.round(payload.dailyFeeToman))),
      wardrobeNote: clip(payload.wardrobeNote, 300),
      makeupNote: clip(payload.makeupNote, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return extraId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `extrasRegistry/${extraId}`);
  }
}

export async function updateExtraPerson(
  extraId: string,
  patch: Partial<Pick<ExtraPerson, 'status' | 'voucherSigned' | 'wardrobeNote' | 'makeupNote' | 'shootDay' | 'callTime'>>
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) clean.status = patch.status as ExtraStatus;
    if (patch.voucherSigned !== undefined) clean.voucherSigned = Boolean(patch.voucherSigned);
    if (patch.wardrobeNote !== undefined) clean.wardrobeNote = clip(patch.wardrobeNote, 300);
    if (patch.makeupNote !== undefined) clean.makeupNote = clip(patch.makeupNote, 300);
    if (patch.shootDay !== undefined) clean.shootDay = Math.max(1, Math.min(365, Math.round(patch.shootDay)));
    if (patch.callTime !== undefined) clean.callTime = clip(patch.callTime, 16);
    await updateDoc(doc(db, 'extrasRegistry', extraId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `extrasRegistry/${extraId}`);
  }
}

export async function deleteExtraPerson(extraId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'extrasRegistry', extraId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `extrasRegistry/${extraId}`);
  }
}

export async function createLookbookAsset(
  ownerUid: string,
  projectId: string,
  payload: Omit<LookbookAsset, 'assetId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const assetId = makeSafeId('look');
  try {
    await setDoc(doc(db, 'lookbookAssets', assetId), {
      assetId,
      ownerId: ownerUid,
      projectId,
      kind: payload.kind,
      title: clip(payload.title, 160),
      sceneNumbers: payload.sceneNumbers.slice(0, 30),
      characterName: clip(payload.characterName ?? '', 120),
      swatches: payload.swatches.slice(0, 10),
      materialFinish: clip(payload.materialFinish, 240),
      lightingTempK: Math.max(1800, Math.min(12000, Math.round(payload.lightingTempK))),
      revisionColor: payload.revisionColor,
      locked: Boolean(payload.locked),
      notes: clip(payload.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return assetId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `lookbookAssets/${assetId}`);
  }
}

export async function updateLookbookAsset(
  assetId: string,
  patch: Partial<Pick<LookbookAsset, 'locked' | 'notes' | 'revisionColor' | 'lightingTempK'>>
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.locked !== undefined) clean.locked = Boolean(patch.locked);
    if (patch.notes !== undefined) clean.notes = clip(patch.notes, 500);
    if (patch.revisionColor !== undefined) clean.revisionColor = patch.revisionColor;
    if (patch.lightingTempK !== undefined) {
      clean.lightingTempK = Math.max(1800, Math.min(12000, Math.round(patch.lightingTempK)));
    }
    await updateDoc(doc(db, 'lookbookAssets', assetId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `lookbookAssets/${assetId}`);
  }
}

export async function deleteLookbookAsset(assetId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lookbookAssets', assetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `lookbookAssets/${assetId}`);
  }
}

export async function createDepartmentPackage(
  ownerUid: string,
  projectId: string,
  payload: Omit<DepartmentPackage, 'packageId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const packageId = makeSafeId('pkg');
  try {
    await setDoc(doc(db, 'deptPackages', packageId), {
      packageId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      department: payload.department,
      title: clip(payload.title, 180),
      vendorName: clip(payload.vendorName, 120),
      itemsSummary: clip(payload.itemsSummary, 500),
      billingUnit: payload.billingUnit,
      unitCostToman: Math.max(0, Math.round(payload.unitCostToman)),
      quantityDays: Math.max(1, Math.min(365, Math.round(payload.quantityDays))),
      status: payload.status,
      notes: clip(payload.notes ?? '', 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return packageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `deptPackages/${packageId}`);
  }
}

export async function updateDepartmentPackage(
  packageId: string,
  patch: { status?: PackageStatus; notes?: string }
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) clean.status = patch.status;
    if (patch.notes !== undefined) clean.notes = clip(patch.notes, 400);
    await updateDoc(doc(db, 'deptPackages', packageId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deptPackages/${packageId}`);
  }
}

export async function deleteDepartmentPackage(packageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'deptPackages', packageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `deptPackages/${packageId}`);
  }
}

export async function createAvailabilityBlock(
  ownerUid: string,
  projectId: string,
  payload: Omit<AvailabilityBlock, 'blockId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const blockId = makeSafeId('avail');
  try {
    await setDoc(doc(db, 'availabilities', blockId), {
      blockId,
      ownerId: ownerUid,
      projectId,
      entityType: payload.entityType,
      entityName: clip(payload.entityName, 140),
      startDateIso: clip(payload.startDateIso, 32),
      endDateIso: clip(payload.endDateIso, 32),
      shootDaysAffected: payload.shootDaysAffected.slice(0, 60).map((d) => Math.max(1, Math.round(d))),
      kind: payload.kind,
      permitRef: clip(payload.permitRef ?? '', 64),
      notes: clip(payload.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return blockId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `availabilities/${blockId}`);
  }
}

export async function updateAvailabilityBlock(
  blockId: string,
  patch: Partial<Pick<AvailabilityBlock, 'kind' | 'permitRef' | 'notes'>>
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.kind !== undefined) clean.kind = patch.kind;
    if (patch.permitRef !== undefined) clean.permitRef = clip(patch.permitRef, 64);
    if (patch.notes !== undefined) clean.notes = clip(patch.notes, 400);
    await updateDoc(doc(db, 'availabilities', blockId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `availabilities/${blockId}`);
  }
}

export async function deleteAvailabilityBlock(blockId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'availabilities', blockId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `availabilities/${blockId}`);
  }
}

export async function createVoiceWasteTask(
  ownerUid: string,
  projectId: string,
  payload: Omit<VoiceWasteTask, 'wasteId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const wasteId = makeSafeId('waste');
  const docData: Record<string, unknown> = {
    wasteId,
    ownerId: ownerUid,
    projectId,
    title: clip(payload.title, 180),
    department: payload.department,
    sceneNumber: clip(payload.sceneNumber, 24),
    urgency: payload.urgency,
    source: payload.source,
    transcript: clip(payload.transcript, 800),
    status: payload.status,
    createdByUid: payload.createdByUid,
    createdByName: clip(payload.createdByName, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.assigneeName !== undefined && payload.assigneeName.trim()) {
    docData.assigneeName = clip(payload.assigneeName, 120);
  }
  if (payload.approvedByName !== undefined && payload.approvedByName.trim()) {
    docData.approvedByName = clip(payload.approvedByName, 120);
  }
  if (payload.linkedTaskId !== undefined && payload.linkedTaskId.trim()) {
    docData.linkedTaskId = clip(payload.linkedTaskId, 128);
  }
  try {
    await setDoc(doc(db, 'voiceWasteTasks', wasteId), docData);
    return wasteId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `voiceWasteTasks/${wasteId}`);
  }
}

export async function updateVoiceWasteTaskStatus(
  wasteId: string,
  status: VoiceWasteStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'voiceWasteTasks', wasteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `voiceWasteTasks/${wasteId}`);
  }
}

export async function updateVoiceWasteEntry(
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
): Promise<void> {
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined && patch.title.trim()) {
    clean.title = clip(patch.title, 180);
  }
  if (patch.department !== undefined) {
    clean.department = patch.department;
  }
  if (patch.sceneNumber !== undefined) {
    clean.sceneNumber = clip(patch.sceneNumber, 24);
  }
  if (patch.urgency !== undefined) {
    clean.urgency = patch.urgency;
  }
  if (patch.status !== undefined) {
    clean.status = patch.status;
  }
  if (patch.assigneeName !== undefined) {
    clean.assigneeName = clip(patch.assigneeName, 120);
  }
  if (patch.approvedByName !== undefined) {
    clean.approvedByName = clip(patch.approvedByName, 120);
  }
  if (patch.linkedTaskId !== undefined) {
    clean.linkedTaskId = clip(patch.linkedTaskId, 128);
  }
  try {
    await updateDoc(doc(db, 'voiceWasteTasks', wasteId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `voiceWasteTasks/${wasteId}`);
  }
}

export async function deleteVoiceWasteTask(wasteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'voiceWasteTasks', wasteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `voiceWasteTasks/${wasteId}`);
  }
}

export async function updatePostStage(
  stageId: string,
  patch: { status?: PostStageStatus; progressPercent?: number; notes?: string }
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) clean.status = patch.status;
    if (patch.progressPercent !== undefined) {
      clean.progressPercent = Math.max(0, Math.min(100, Math.round(patch.progressPercent)));
    }
    if (patch.notes !== undefined) clean.notes = clip(patch.notes, 400);
    await updateDoc(doc(db, 'postStages', stageId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `postStages/${stageId}`);
  }
}

export async function createFestivalTarget(
  ownerUid: string,
  projectId: string,
  payload: Omit<FestivalTarget, 'targetId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const targetId = makeSafeId('fest');
  try {
    await setDoc(doc(db, 'festivalTargets', targetId), {
      targetId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      name: clip(payload.name, 160),
      country: clip(payload.country, 80),
      tier: payload.tier,
      deadlineIso: clip(payload.deadlineIso, 32),
      status: payload.status,
      feeToman: Math.max(0, Math.round(payload.feeToman)),
      notes: clip(payload.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return targetId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `festivalTargets/${targetId}`);
  }
}

export async function updateFestivalTargetStatus(
  targetId: string,
  status: FestivalStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'festivalTargets', targetId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `festivalTargets/${targetId}`);
  }
}

export async function deleteFestivalTarget(targetId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'festivalTargets', targetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `festivalTargets/${targetId}`);
  }
}

// =========================================================================
// V5 Complete CRUD, Atomic Cascade, Immutable Audit Logs & Studio Persistence
// =========================================================================

export async function updateProject(
  projectId: string,
  patch: Partial<Pick<ClacketProject, 'title' | 'productionType' | 'status' | 'directorName' | 'startDateIso' | 'summary'>>
): Promise<void> {
  const clean: Record<string, unknown> = {
    ...sanitizeProjectPatch(patch),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'projects', projectId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  if (projectId === PROJECT_ID) {
    throw new Error('پروژه اصلی استودیو قابل حذف نیست.');
  }
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}`);
  }
}

export async function updateBudgetItem(
  itemId: string,
  patch: Partial<Pick<BudgetItem, 'accountCode' | 'category' | 'department' | 'title' | 'plannedToman' | 'actualToman' | 'hotCostToman' | 'notes'>>
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.accountCode !== undefined) clean.accountCode = clip(patch.accountCode, 24);
  if (patch.category !== undefined) clean.category = patch.category;
  if (patch.department !== undefined) clean.department = patch.department;
  if (patch.title !== undefined) clean.title = clip(patch.title, 180);
  if (patch.plannedToman !== undefined) {
    clean.plannedToman = Math.max(0, Math.min(900_000_000_000, Math.round(Number(patch.plannedToman) || 0)));
  }
  if (patch.actualToman !== undefined) {
    clean.actualToman = Math.max(0, Math.min(900_000_000_000, Math.round(Number(patch.actualToman) || 0)));
  }
  if (patch.hotCostToman !== undefined) {
    clean.hotCostToman = Math.max(0, Math.min(900_000_000_000, Math.round(Number(patch.hotCostToman) || 0)));
  }
  if (patch.notes !== undefined) clean.notes = clip(patch.notes, 400);
  try {
    await updateDoc(doc(db, 'budgetItems', itemId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `budgetItems/${itemId}`);
  }
}

export async function deleteBudgetItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'budgetItems', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `budgetItems/${itemId}`);
  }
}

export async function deleteScheduleScene(sceneId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'scheduleScenes', sceneId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `scheduleScenes/${sceneId}`);
  }
}

export async function updateDailyReport(
  reportId: string,
  patch: Partial<
    Pick<
      DailyReport,
      'shotEighths' | 'completedSetups' | 'wrapTime' | 'delayMinutes' | 'delayReason' | 'sceneNotes'
    >
  >
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.shotEighths !== undefined) clean.shotEighths = Math.max(0, Math.min(200, Math.round(patch.shotEighths)));
  if (patch.completedSetups !== undefined) {
    clean.completedSetups = Math.max(0, Math.min(200, Math.round(patch.completedSetups)));
  }
  if (patch.wrapTime !== undefined) clean.wrapTime = clip(patch.wrapTime, 16);
  if (patch.delayMinutes !== undefined) clean.delayMinutes = Math.max(0, Math.min(1440, Math.round(patch.delayMinutes)));
  if (patch.delayReason !== undefined) clean.delayReason = clip(patch.delayReason, 300);
  if (patch.sceneNotes !== undefined) clean.sceneNotes = clip(patch.sceneNotes, 1000);
  try {
    await updateDoc(doc(db, 'dailyReports', reportId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `dailyReports/${reportId}`);
  }
}

export async function deleteDailyReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'dailyReports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `dailyReports/${reportId}`);
  }
}

export async function updateProjectDocument(
  docId: string,
  patch: Partial<Pick<ProjectDocument, 'title' | 'version' | 'summary'>>
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) clean.title = clip(patch.title, 180);
  if (patch.version !== undefined) clean.version = clip(patch.version, 32);
  if (patch.summary !== undefined) clean.summary = clip(patch.summary, 600);
  try {
    await updateDoc(doc(db, 'documents', docId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `documents/${docId}`);
  }
}

export async function deleteProjectDocument(docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'documents', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `documents/${docId}`);
  }
}

export async function deleteAutomationRule(ruleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'automationRules', ruleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `automationRules/${ruleId}`);
  }
}

export async function incrementAutomationRuleRuns(ruleId: string, nextRunsCount: number): Promise<void> {
  try {
    await updateDoc(doc(db, 'automationRules', ruleId), {
      runsCount: Math.max(0, Math.min(100000, Math.round(nextRunsCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `automationRules/${ruleId}`);
  }
}

export async function deleteChannelMessage(messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `messages/${messageId}`);
  }
}

export async function deleteCrewMember(memberId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'crewMembers', memberId));
    batch.delete(doc(db, 'crewPrivate', memberId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `crewMembers/${memberId}`);
  }
}

export async function deleteCallSheet(callSheetId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'callSheets', callSheetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `callSheets/${callSheetId}`);
  }
}

export async function deleteDailiesReview(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'dailiesReviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `dailiesReviews/${reviewId}`);
  }
}

export async function cascadeUpdateTasksForScene(
  updates: Array<{
    taskId: string;
    nextShootDay: number;
    nextDueDateIso: string;
    nextStartDateIso: string;
  }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const u of updates.slice(0, 50)) {
      batch.update(doc(db, 'tasks', u.taskId), {
        shootDay: Math.max(0, Math.min(365, Math.round(u.nextShootDay))),
        dueDateIso: clip(u.nextDueDateIso, 32),
        startDateIso: clip(u.nextStartDateIso, 32),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'tasks/cascade');
  }
}

export async function writeAuditLog(
  ownerUid: string,
  projectId: string,
  actorUid: string,
  actorName: string,
  actorRole: RoleLevel,
  payload: {
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    severity?: AuditSeverity;
  }
): Promise<void> {
  if (actorRole === 'L4') return;
  const logId = makeSafeId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      ownerId: ownerUid,
      projectId,
      actorUid,
      actorName: clip(actorName || 'کاربر کلاکت', 120),
      actorRole,
      action: clip(payload.action, 64),
      entityType: clip(payload.entityType, 48),
      entityId: clip(payload.entityId, 128),
      summary: clip(payload.summary, 500),
      severity: payload.severity ?? 'info',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking audit logging so core production mutations never break
    console.warn('Audit log write skipped:', err);
  }
}

export async function saveShotPreviz3dState(
  shotId: string,
  previz3dState: Previz3dState
): Promise<void> {
  try {
    await updateDoc(doc(db, 'storyboardShots', shotId), {
      previz3dState: {
        focalLengthMm: Math.max(12, Math.min(300, Math.round(previz3dState.focalLengthMm))),
        lighting: previz3dState.lighting,
        camPreset: previz3dState.camPreset,
        ...(Array.isArray(previz3dState.camPos) ? { camPos: previz3dState.camPos.slice(0, 3) } : {}),
        ...(Array.isArray(previz3dState.targetPos) ? { targetPos: previz3dState.targetPos.slice(0, 3) } : {}),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `storyboardShots/${shotId}`);
  }
}

export async function upsertActorScriptNote(
  ownerUid: string,
  projectId: string,
  payload: Omit<ActorScriptNote, 'noteId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
  existingNoteId?: string
): Promise<string> {
  const noteId = existingNoteId || makeSafeId('actnote');
  try {
    if (existingNoteId) {
      await updateDoc(doc(db, 'actorScriptNotes', noteId), {
        beforeEmotion: clip(payload.beforeEmotion, 400),
        peakBeat: clip(payload.peakBeat, 400),
        afterEmotion: clip(payload.afterEmotion, 400),
        continuityProp: clip(payload.continuityProp, 200),
        wardrobeNote: clip(payload.wardrobeNote, 240),
        keyLine: clip(payload.keyLine, 400),
        personalNote: clip(payload.personalNote, 600),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'actorScriptNotes', noteId), {
        noteId,
        ownerId: ownerUid,
        projectId,
        sceneId: clip(payload.sceneId || 'general', 128),
        sceneNumber: clip(payload.sceneNumber || '1', 24),
        characterName: clip(payload.characterName, 120),
        actorName: clip(payload.actorName, 120),
        shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay || 1))),
        location: clip(payload.location, 160),
        beforeEmotion: clip(payload.beforeEmotion, 400),
        peakBeat: clip(payload.peakBeat, 400),
        afterEmotion: clip(payload.afterEmotion, 400),
        continuityProp: clip(payload.continuityProp, 200),
        wardrobeNote: clip(payload.wardrobeNote, 240),
        keyLine: clip(payload.keyLine, 400),
        personalNote: clip(payload.personalNote, 600),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return noteId;
  } catch (err) {
    handleFirestoreError(
      err,
      existingNoteId ? OperationType.UPDATE : OperationType.CREATE,
      `actorScriptNotes/${noteId}`
    );
  }
}

export async function deleteActorScriptNote(noteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'actorScriptNotes', noteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `actorScriptNotes/${noteId}`);
  }
}

export async function createDitBackupLog(
  ownerUid: string,
  projectId: string,
  payload: Omit<DitBackupLog, 'backupId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const backupId = makeSafeId('dit');
  try {
    await setDoc(doc(db, 'ditBackupLogs', backupId), {
      backupId,
      ownerId: ownerUid,
      projectId,
      visibility: 'l1_l3',
      shootDay: Math.max(1, Math.min(365, Math.round(payload.shootDay || 1))),
      sceneNumber: clip(payload.sceneNumber, 24),
      cardLabel: clip(payload.cardLabel, 48),
      drivePrimary: clip(payload.drivePrimary, 160),
      driveBackup: clip(payload.driveBackup, 160),
      driveOffsite: clip(payload.driveOffsite, 160),
      checksumAlgorithm: payload.checksumAlgorithm,
      checksumHash: clip(payload.checksumHash, 128),
      proxyFormat: payload.proxyFormat,
      verified321: Boolean(payload.verified321),
      notes: clip(payload.notes, 400),
      loggedByName: clip(payload.loggedByName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return backupId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ditBackupLogs/${backupId}`);
  }
}

export async function updateDitBackupLog(
  backupId: string,
  patch: Partial<Pick<DitBackupLog, 'verified321' | 'checksumHash' | 'notes'>>
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.verified321 !== undefined) clean.verified321 = Boolean(patch.verified321);
  if (patch.checksumHash !== undefined) clean.checksumHash = clip(patch.checksumHash, 128);
  if (patch.notes !== undefined) clean.notes = clip(patch.notes, 400);
  try {
    await updateDoc(doc(db, 'ditBackupLogs', backupId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ditBackupLogs/${backupId}`);
  }
}

export async function deleteDitBackupLog(backupId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ditBackupLogs', backupId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ditBackupLogs/${backupId}`);
  }
}

export async function fetchProjectPendingSummaries(
  uid: string,
  roleLevel: RoleLevel,
  projectIds: string[]
): Promise<Record<string, ProjectPendingCounts>> {
  const results: Record<string, ProjectPendingCounts> = {};
  if (!uid || projectIds.length === 0) return results;

  // Bounded one-time reads per project (strictly compliant with RBAC list rules & quota budget)
  const cappedIds = projectIds.slice(0, 20);

  await Promise.all(
    cappedIds.map(async (projectId) => {
      try {
        const taskConstraints =
          roleLevel === 'L1'
            ? [where('projectId', '==', projectId), limit(60)]
            : roleLevel === 'L2'
              ? [where('projectId', '==', projectId), where('visibility', 'in', ['l1_l2', 'l1_l3', 'all_crew']), limit(60)]
              : roleLevel === 'L3'
                ? [where('projectId', '==', projectId), where('visibility', 'in', ['l1_l3', 'all_crew']), limit(60)]
                : [where('projectId', '==', projectId), where('visibility', '==', 'all_crew'), limit(60)];

        const messageConstraints =
          roleLevel === 'L1'
            ? [where('projectId', '==', projectId), limit(50)]
            : roleLevel === 'L2' || roleLevel === 'L3'
              ? [where('projectId', '==', projectId), where('channel', 'in', ['general', 'production', 'cinematography', 'editing', 'art_support']), limit(50)]
              : [where('projectId', '==', projectId), where('channel', '==', 'general'), limit(50)];

        const [taskSnap, msgSnap, notifSnap] = await Promise.all([
          getDocs(query(collection(db, 'tasks'), ...taskConstraints)).catch(() => null),
          getDocs(query(collection(db, 'messages'), ...messageConstraints)).catch(() => null),
          getDocs(query(collection(db, 'notifications'), where('projectId', '==', projectId), limit(50))).catch(() => null),
        ]);

        const tasks = taskSnap ? taskSnap.docs.map((d) => d.data() as { status?: string }) : [];
        const messages = msgSnap
          ? msgSnap.docs.map((d) => d.data() as { senderUid?: string; createdAt?: unknown })
          : [];
        const notifications = notifSnap
          ? notifSnap.docs.map((d) => d.data() as { readByUids?: string[] })
          : [];

        results[projectId] = aggregateProjectPendingCounts({
          uid,
          lastSeenMs: readProjectSeenTimestamp(uid, projectId),
          tasks,
          messages,
          notifications,
        });
      } catch {
        // Non-blocking badge fetch so project hub always renders smoothly
        results[projectId] = {
          pendingTasks: 0,
          unseenMessages: 0,
          unreadNotifications: 0,
          total: 0,
        };
      }
    })
  );

  return results;
}
