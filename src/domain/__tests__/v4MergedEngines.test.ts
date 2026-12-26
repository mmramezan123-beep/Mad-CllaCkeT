import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildTaskTimelineRows,
  calculateFinancialKpis,
  calculateStripDayTimings,
  canRoleCreateTaskVisibility,
  canRoleViewTaskVisibility,
  detectScheduleConflicts,
  filterTasksByRoleAndScope,
  RBAC_ACCESS_MATRIX,
} from '../productionEngines';
import {
  buildAutoIngestTree,
  generateCmx3600Edl,
  generateDaVinciAle,
  generatePremiereFcp7Xml,
  generateResolvePythonScript,
} from '../../utils/nleExporters';
import {
  enqueueOfflineVoiceTask,
  listOfflineVoiceQueue,
  OfflineVoiceQueueItem,
  removeOfflineVoiceQueueItem,
} from '../../utils/offlineQueue';
import {
  AvailabilityBlock,
  BudgetItem,
  ContinuityTake,
  DepartmentPackage,
  ExtraPerson,
  ProductionTask,
  ScheduleScene,
  StoryboardShot,
} from '../../types/clacket';

const makeScene = (
  sceneId: string,
  sceneNumber: string,
  shootDay: number,
  overrides: Partial<ScheduleScene> = {}
): ScheduleScene => ({
  sceneId,
  ownerId: 'u1',
  projectId: 'clacket_main',
  sceneNumber,
  title: `سکانس ${sceneNumber}`,
  intExt: 'INT',
  dayNight: 'DAY',
  eighths: 8,
  shootDay,
  shootDateIso: `2026-05-${String(shootDay).padStart(2, '0')}`,
  phase: 'production',
  location: 'عمارت نوفل‌لوشاتو',
  department: 'production',
  status: 'scheduled',
  ...overrides,
});

const makeTake = (
  takeId: string,
  sceneNumber: string,
  shotNumber: string,
  takeNumber: number,
  isCircleTake: boolean
): ContinuityTake => ({
  takeId,
  ownerId: 'u1',
  projectId: 'clacket_main',
  shootDay: 1,
  sceneId: `sc_${sceneNumber}`,
  sceneNumber,
  shotNumber,
  takeNumber,
  isCircleTake,
  cameraRoll: 'A001',
  soundRoll: 'S001',
  lensSpec: '35mm T2.0',
  durationSec: 45,
  eyeline: 'راست به چپ',
  continuityNotes: 'نور کلیدی گرم از پنجره',
  status: 'good',
  loggedByName: 'منشی صحنه',
  syncedToDpr: false,
});

describe('V4 1st AD Stripboard Timing Engine', () => {
  it('computes standard day timings without overtime risk when total <= 720 min', () => {
    const dayScenes = [
      makeScene('sc1', '1', 1, { eighths: 8, setupMinutes: 40 }),
      makeScene('sc2', '2', 1, { eighths: 6, setupMinutes: 30 }),
    ];
    const timing = calculateStripDayTimings(dayScenes);
    expect(timing.shootDay).toBe(1);
    expect(timing.sceneCount).toBe(2);
    expect(timing.totalEighths).toBe(14);
    expect(timing.setupMinutes).toBe(70);
    expect(timing.shootMinutes).toBe(14 * 18); // 252
    expect(timing.makeupWardrobeMinutes).toBe(60);
    expect(timing.cateringBreakMinutes).toBe(45);
    expect(timing.totalDayMinutes).toBe(427);
    expect(timing.overtimeRisk).toBe(false);
  });

  it('flags overtimeRisk when combined setup, shoot, prep, and catering exceed 720 minutes', () => {
    const heavyDay = [
      makeScene('sc1', '10', 3, { eighths: 24, setupMinutes: 90 }),
      makeScene('sc2', '11', 3, { eighths: 16, setupMinutes: 80 }),
    ];
    const timing = calculateStripDayTimings(heavyDay);
    expect(timing.totalDayMinutes).toBeGreaterThan(720);
    expect(timing.overtimeRisk).toBe(true);
  });
});

describe('V4 Schedule Conflict Detection Engine', () => {
  it('detects Night->Dawn turnaround, blackout, pending permits, and extras shortfall', () => {
    const scenes = [
      makeScene('sc1', '1A', 1, { dayNight: 'NIGHT' }),
      makeScene('sc2', '2A', 2, { dayNight: 'DAWN', extrasNeededCount: 5 }),
      makeScene('sc3', '3A', 4, { dayNight: 'DAY' }),
    ];

    const availabilities: AvailabilityBlock[] = [
      {
        blockId: 'blk_1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        entityType: 'cast',
        entityName: 'شهاب حسینی',
        startDateIso: '2026-05-02',
        endDateIso: '2026-05-02',
        shootDaysAffected: [2],
        kind: 'blackout',
        notes: 'تداخل پروژه دیگر',
      },
      {
        blockId: 'blk_2',
        ownerId: 'u1',
        projectId: 'clacket_main',
        entityType: 'location',
        entityName: 'ایستگاه راه‌آهن',
        startDateIso: '2026-05-04',
        endDateIso: '2026-05-04',
        shootDaysAffected: [4],
        kind: 'permit_pending',
        notes: 'در انتظار امضای حراست',
      },
    ];

    const extras: ExtraPerson[] = [
      {
        extraId: 'ex_1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        visibility: 'l1_l3',
        fullName: 'مهدی کریمی',
        nationalIdMasked: '***-4821',
        phone: '09120000000',
        gender: 'male',
        ageGroup: 'adult',
        clothingSize: 'L',
        shoeSize: '43',
        assignedScenes: ['2A'],
        shootDay: 2,
        callTime: '05:00',
        status: 'waiting',
        voucherSigned: false,
        dailyFeeToman: 1_500_000,
        wardrobeNote: '',
        makeupNote: '',
      },
    ];

    const alerts = detectScheduleConflicts(scenes, availabilities, extras);
    expect(alerts.some((a) => a.id === 'turnaround_1_2' && a.severity === 'critical')).toBe(true);
    expect(alerts.some((a) => a.id === 'blackout_blk_1_2' && a.severity === 'critical')).toBe(true);
    expect(alerts.some((a) => a.id === 'permit_blk_2_4' && a.severity === 'warning')).toBe(true);
    expect(alerts.some((a) => a.id === 'extras_short_2' && a.severity === 'warning')).toBe(true);
  });
});

describe('V4 Financial KPIs Engine', () => {
  it('calculates daily/weekly/flat package totals, contingency burn %, and cost per eighth', () => {
    const budgetItems: BudgetItem[] = [
      {
        itemId: 'b1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        accountCode: '2100',
        category: 'BTL',
        department: 'cinematography',
        title: 'تجهیزات دوربین',
        plannedToman: 400_000_000,
        actualToman: 200_000_000,
        hotCostToman: 50_000_000,
      },
      {
        itemId: 'b2',
        ownerId: 'u1',
        projectId: 'clacket_main',
        accountCode: '9000',
        category: 'CONTINGENCY',
        department: 'management',
        title: 'ذخیره احتیاط',
        plannedToman: 100_000_000,
        actualToman: 25_000_000,
        hotCostToman: 15_000_000,
      },
    ];

    const packages: DepartmentPackage[] = [
      {
        packageId: 'pkg1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        visibility: 'l1_l3',
        department: 'cinematography',
        title: 'پکیج الکسا مینی',
        vendorName: 'نور فیلم',
        itemsSummary: 'دوربین + ست لنز',
        billingUnit: 'daily',
        unitCostToman: 20_000_000,
        quantityDays: 5,
        status: 'confirmed',
      },
      {
        packageId: 'pkg2',
        ownerId: 'u1',
        projectId: 'clacket_main',
        visibility: 'l1_l3',
        department: 'art_support',
        title: 'پکیج هفتگی لباس',
        vendorName: 'خانه مد',
        itemsSummary: 'دست کامل لباس',
        billingUnit: 'weekly',
        unitCostToman: 30_000_000,
        quantityDays: 2,
        status: 'reserved',
      },
      {
        packageId: 'pkg3',
        ownerId: 'u1',
        projectId: 'clacket_main',
        visibility: 'l1_l3',
        department: 'production',
        title: 'پکیج مقطوع ژنراتور',
        vendorName: 'برق صحنه',
        itemsSummary: 'ژنراتور سایلنت',
        billingUnit: 'flat',
        unitCostToman: 45_000_000,
        quantityDays: 99,
        status: 'on_set',
      },
    ];

    const scenes = [
      makeScene('sc1', '1', 1, { eighths: 10 }),
      makeScene('sc2', '2', 2, { eighths: 15 }),
    ];

    const kpis = calculateFinancialKpis(budgetItems, packages, scenes);
    expect(kpis.totalPlannedToman).toBe(500_000_000);
    expect(kpis.totalCommittedToman).toBe(290_000_000);
    // 20M*5 + 30M*2 + 45M*1 = 205M
    expect(kpis.packagesTotalToman).toBe(205_000_000);
    // Contingency used = 25M + 15M = 40M out of 100M = 40%
    expect(kpis.contingencyBurnPercent).toBe(40);
    // 500M / 25 eighths = 20M
    expect(kpis.costPerEighthToman).toBe(20_000_000);
  });
});

describe('V4 NLE Exporters & Auto-Ingest Builders', () => {
  it('generates Premiere FCP7 XML, DaVinci ALE, CMX 3600 EDL, Auto-Ingest tree, and Resolve Python script', () => {
    const takes = [
      makeTake('t1', '12', '12A', 1, false),
      makeTake('t2', '12', '12A', 2, true),
    ];

    const xml = generatePremiereFcp7Xml(takes, 'Shab_Dar_Tehran', 24);
    expect(xml).toContain('<!DOCTYPE xmeml>');
    expect(xml).toContain('<xmeml version="4">');
    expect(xml).toContain('CIRCLE TAKE');
    expect(xml).toContain('ALT TAKE');
    expect(xml).toContain('<color>Green</color>');
    expect(xml).toContain('<color>Red</color>');

    const ale = generateDaVinciAle(takes, 'Shab_Dar_Tehran', 24);
    expect(ale).toContain('FIELD_DELIM\tTABS');
    expect(ale).toContain('SC12_SH12A_T2\tA001');
    expect(ale).toContain('\tYES\tS001\t');

    const edl = generateCmx3600Edl(takes, 'Shab_Dar_Tehran', 24);
    expect(edl).toContain('TITLE: SHAB_DAR_TEHRAN');
    expect(edl).toContain('001  A001     V     C');
    expect(edl).toContain('[CIRCLE TAKE]');

    const scenes = [makeScene('sc_12', '12', 3)];
    const shots: StoryboardShot[] = [
      {
        shotId: 'sh_1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        sceneId: 'sc_12',
        sceneNumber: '12',
        shotNumber: '12A',
        orderIndex: 1,
        title: 'نمای معرف',
        setId: 'main',
        lightingMood: 'شب',
        shotSize: 'WS',
        cameraAngle: 'eye_level',
        cameraMovement: 'Static',
        cameraBodyId: 'alexa_mini',
        lensBrandId: 'cooke_s4',
        focalLengthMm: 35,
        tStop: 2,
        focusDistanceM: 3,
        aspectRatio: '2.39:1',
        durationSec: 45,
        actors: [],
        actionNotes: '',
        dialogue: '',
      },
    ];

    const tree = buildAutoIngestTree(scenes, shots, takes);
    expect(tree).toHaveLength(1);
    expect(tree[0].dayLabel).toBe('Day_03');
    expect(tree[0].shots[0].folderName).toBe('Shot_12A_WS');
    expect(tree[0].shots[0].circleCount).toBe(1);
    expect(tree[0].shots[0].totalTakes).toBe(2);

    const py = generateResolvePythonScript('proj_42');
    expect(py).toContain('import DaVinciResolveScript as dvr');
    expect(py).toContain('proj_42');
  });
});

describe('V4 Offline Voice Queue (localStorage fallback)', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, String(val));
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => {
          store.clear();
        },
      },
    });
  });

  it('enqueues, lists, and removes offline voice tasks cleanly via fallback storage', async () => {
    const item1: OfflineVoiceQueueItem = {
      id: 'vw_1',
      projectId: 'clacket_main',
      title: 'کمبود ژل CTO',
      transcript: 'دستیار نور لطفا یک رول ژل CTO بیارد',
      department: 'cinematography',
      urgency: 'immediate',
      sceneNumber: '12',
      source: 'voice',
      createdByName: 'مدیر فیلم‌برداری',
      createdByUid: 'u1',
      createdAtIso: '2026-05-01T10:00:00.000Z',
    };
    const item2: OfflineVoiceQueueItem = {
      ...item1,
      id: 'vw_2',
      title: 'تغییر لباس صحنه ۱۴',
    };

    await enqueueOfflineVoiceTask(item1);
    await enqueueOfflineVoiceTask(item2);

    const listed = await listOfflineVoiceQueue();
    expect(listed).toHaveLength(2);
    expect(listed.map((i) => i.id)).toEqual(['vw_1', 'vw_2']);

    await removeOfflineVoiceQueueItem('vw_1');
    const remaining = await listOfflineVoiceQueue();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('vw_2');
  });
});

describe('L1–L4 RBAC & Timeline-Connected Task Management Engines', () => {
  const sampleTasks: ProductionTask[] = [
    {
      taskId: 't_l1',
      ownerId: 'u1',
      projectId: 'clacket_main',
      visibility: 'l1_only',
      title: 'تایید قرارداد نهایی سرمایه‌گذار',
      description: 'محرمانه مالی',
      phase: 'pre_production',
      department: 'management',
      assigneeMemberId: 'crew_01',
      assigneeName: 'ادمین',
      priority: 'critical',
      status: 'in_progress',
      startDateIso: '2026-05-01',
      dueDateIso: '2026-05-02',
      stages: [{ id: 's1', title: 'بررسی', done: false }],
      progressPercent: 0,
      createdByUid: 'u1',
    },
    {
      taskId: 't_l2',
      ownerId: 'u1',
      projectId: 'clacket_main',
      visibility: 'l1_l2',
      title: 'هماهنگی رندر پس‌تولید',
      description: 'مدیران دپارتمان',
      phase: 'post_production',
      department: 'editing',
      assigneeMemberId: 'crew_06',
      assigneeName: 'مهدی صادقی',
      priority: 'high',
      status: 'queued',
      startDateIso: '2026-05-06',
      dueDateIso: '2026-05-10',
      dependsOnTaskIds: ['t_l3'],
      stages: [{ id: 's1', title: 'قفل کات', done: false }],
      progressPercent: 0,
      createdByUid: 'u1',
    },
    {
      taskId: 't_l3',
      ownerId: 'u1',
      projectId: 'clacket_main',
      visibility: 'l1_l3',
      title: 'تست لنز و فیلتر شبانه',
      description: 'دپارتمان فیلم‌برداری',
      phase: 'production',
      department: 'cinematography',
      sceneId: 'sc1',
      sceneNumber: '01A',
      shootDay: 1,
      assigneeMemberId: 'crew_05',
      assigneeName: 'فرهاد نوری',
      priority: 'high',
      status: 'in_progress',
      startDateIso: '2026-05-01',
      dueDateIso: '2026-05-03',
      stages: [{ id: 's1', title: 'تست', done: true }],
      progressPercent: 50,
      createdByUid: 'u1',
    },
    {
      taskId: 't_l4',
      ownerId: 'u1',
      projectId: 'clacket_main',
      visibility: 'all_crew',
      title: 'ایمنی کابل‌کشی باران مصنوعی',
      description: 'مشترک کل عوامل صحنه',
      phase: 'production',
      department: 'crew',
      sceneId: 'sc1',
      sceneNumber: '01A',
      shootDay: 1,
      assigneeMemberId: 'crew_18',
      assigneeName: 'بهنام شفیعی',
      priority: 'critical',
      status: 'in_progress',
      startDateIso: '2026-05-01',
      dueDateIso: '2026-05-02',
      stages: [{ id: 's1', title: 'عایق‌بندی', done: false }],
      progressPercent: 0,
      createdByUid: 'u1',
    },
  ];

  it('enforces 4-tier L1–L4 view and create task visibility rules cleanly', () => {
    expect(RBAC_ACCESS_MATRIX.length).toBeGreaterThanOrEqual(8);

    // View permissions
    expect(canRoleViewTaskVisibility('L1', 'l1_only')).toBe(true);
    expect(canRoleViewTaskVisibility('L2', 'l1_only')).toBe(false);
    expect(canRoleViewTaskVisibility('L2', 'l1_l2')).toBe(true);
    expect(canRoleViewTaskVisibility('L3', 'l1_l2')).toBe(false);
    expect(canRoleViewTaskVisibility('L3', 'l1_l3')).toBe(true);
    expect(canRoleViewTaskVisibility('L4', 'l1_l3')).toBe(false);
    expect(canRoleViewTaskVisibility('L4', 'all_crew')).toBe(true);

    // Create permissions
    expect(canRoleCreateTaskVisibility('L1', 'l1_only')).toBe(true);
    expect(canRoleCreateTaskVisibility('L2', 'l1_only')).toBe(false);
    expect(canRoleCreateTaskVisibility('L2', 'all_crew')).toBe(true);
    expect(canRoleCreateTaskVisibility('L3', 'all_crew')).toBe(false);
    expect(canRoleCreateTaskVisibility('L4', 'all_crew')).toBe(false);
  });

  it('filters tasks by role scope, phase, and assignee accurately', () => {
    expect(filterTasksByRoleAndScope(sampleTasks, { roleLevel: 'L1' })).toHaveLength(4);
    expect(filterTasksByRoleAndScope(sampleTasks, { roleLevel: 'L2' })).toHaveLength(3);
    expect(filterTasksByRoleAndScope(sampleTasks, { roleLevel: 'L3' })).toHaveLength(2);
    expect(filterTasksByRoleAndScope(sampleTasks, { roleLevel: 'L4' }).map((t) => t.taskId)).toEqual(['t_l4']);

    const postOnly = filterTasksByRoleAndScope(sampleTasks, {
      roleLevel: 'L2',
      phase: 'post_production',
    });
    expect(postOnly.map((t) => t.taskId)).toEqual(['t_l2']);

    const mineOnly = filterTasksByRoleAndScope(sampleTasks, {
      roleLevel: 'L1',
      onlyMineMemberId: 'crew_18',
    });
    expect(mineOnly.map((t) => t.taskId)).toEqual(['t_l4']);
  });

  it('connects tasks to Stripboard scenes, detects overdue items, and computes dependency blockers', () => {
    const scenes = [
      makeScene('sc1', '01A', 1, { shootDateIso: '2026-05-03' }),
      makeScene('sc2', '02', 2, { shootDateIso: '2026-05-05' }),
    ];

    const timeline = buildTaskTimelineRows(sampleTasks, scenes, '2026-05-04');
    expect(timeline.shootDayMarkers).toHaveLength(2);
    expect(timeline.rows).toHaveLength(4);

    const rowL4 = timeline.rows.find((r) => r.task.taskId === 't_l4')!;
    expect(rowL4.linkedScene?.sceneId).toBe('sc1');
    expect(rowL4.isOverdue).toBe(true);
    expect(rowL4.durationDays).toBe(2);

    const rowL2 = timeline.rows.find((r) => r.task.taskId === 't_l2')!;
    expect(rowL2.isOverdue).toBe(false);
    expect(rowL2.blockedByTitles).toEqual(['تست لنز و فیلتر شبانه']);
  });
});

