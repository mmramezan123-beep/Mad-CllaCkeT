import { describe, expect, it } from 'vitest';
import {
  aggregateContinuityToDpr,
  canRoleAccessChannel,
  canRoleCreateTaskVisibility,
  canRoleListCollection,
  canRoleViewTaskVisibility,
  computeBudgetHealth,
  computeDoodMatrix,
  computeEquipmentRentalSummary,
  computeSceneStatusBreakdown,
  computeTimecardMetrics,
  computeTurnaroundAlerts,
  filterTasksByRoleAndScope,
  formatSecToTimecode,
  generateCm3600Edl,
  generateUtf8Csv,
  groupBreakdownElementsByDepartment,
  parseTimecodeToSec,
  planSceneMoveTaskCascade,
  sanitizeBreakdownElements,
  sanitizeMediaUrl,
} from '../productionEngines';
import {
  BudgetItem,
  ContinuityTake,
  ProductionTask,
  ScheduleScene,
  ScriptBreakdown,
  TaskVisibility,
} from '../../types/clacket';

const makeScene = (
  sceneId: string,
  sceneNumber: string,
  shootDay: number,
  eighths = 8
): ScheduleScene => ({
  sceneId,
  ownerId: 'u1',
  projectId: 'clacket_main',
  sceneNumber,
  title: `سکانس ${sceneNumber}`,
  intExt: 'INT',
  dayNight: 'NIGHT',
  eighths,
  shootDay,
  shootDateIso: `2026-05-${String(shootDay).padStart(2, '0')}`,
  phase: 'production',
  location: 'عمارت نوفل‌لوشاتو',
  department: 'production',
  status: 'scheduled',
});

const makeBreakdown = (
  sceneId: string,
  sceneNumber: string,
  castNames: string[]
): ScriptBreakdown => ({
  breakdownId: `bd_${sceneId}`,
  ownerId: 'u1',
  projectId: 'clacket_main',
  visibility: 'l1_l3',
  sceneId,
  sceneNumber,
  sceneTitle: `سکانس ${sceneNumber}`,
  scriptText: 'متن نمونه فیلم‌نامه',
  version: 'v1.0',
  updatedByName: 'ادمین',
  elements: castNames.map((name, idx) => ({
    id: `el_${idx}`,
    category: 'cast',
    name,
    quantity: 1,
    department: 'management',
  })),
});

describe('DOOD (Day Out of Days) Engine', () => {
  it('assigns SWF for a single-day actor with zero hold days', () => {
    const scenes = [makeScene('sc1', '1', 1), makeScene('sc2', '2', 2)];
    const breakdowns = [makeBreakdown('sc1', '1', ['آرش'])];

    const dood = computeDoodMatrix(scenes, breakdowns);
    expect(dood.rows).toHaveLength(1);
    expect(dood.rows[0].cells.map((c) => c.code)).toEqual(['SWF', '']);
    expect(dood.rows[0].workDays).toBe(1);
    expect(dood.rows[0].holdDays).toBe(0);
    expect(dood.rows[0].estimatedHoldCostToman).toBe(0);
  });

  it('computes Paid Hold (H) days and Hold Cost in Toman for 1..3 day gaps', () => {
    const scenes = [
      makeScene('sc1', '1', 1),
      makeScene('sc2', '2', 2),
      makeScene('sc3', '3', 3),
      makeScene('sc4', '4', 4),
    ];
    const breakdowns = [
      makeBreakdown('sc1', '1', ['سارا']),
      makeBreakdown('sc4', '4', ['سارا']),
    ];

    const dood = computeDoodMatrix(scenes, breakdowns, {
      castDailyRatesToman: { سارا: 25_000_000 },
    });
    expect(dood.rows[0].cells.map((c) => c.code)).toEqual(['SW', 'H', 'H', 'WF']);
    expect(dood.rows[0].workDays).toBe(2);
    expect(dood.rows[0].holdDays).toBe(2);
    expect(dood.rows[0].estimatedHoldCostToman).toBe(50_000_000);
    expect(dood.totalHoldCostToman).toBe(50_000_000);
  });

  it('uses Drop (D) and Pick-up (P) instead of Hold when gap is >= 4 shoot days', () => {
    const scenes = [1, 2, 3, 4, 5, 6].map((d) => makeScene(`sc${d}`, `${d}`, d));
    const breakdowns = [
      makeBreakdown('sc1', '1', ['بهرام']),
      makeBreakdown('sc6', '6', ['بهرام']),
    ];

    const dood = computeDoodMatrix(scenes, breakdowns);
    expect(dood.rows[0].cells.map((c) => c.code)).toEqual(['SW', 'D', '', '', '', 'P']);
    expect(dood.rows[0].holdDays).toBe(0);
    expect(dood.rows[0].dropPickups).toBe(1);
  });
});

describe('Script Breakdown Sanitization & Department Rollup', () => {
  it('deduplicates elements, enforces bounds, and groups cleanly by department', () => {
    const clean = sanitizeBreakdownElements([
      { id: '1', category: 'props', name: 'کلید برنجی', quantity: 2, department: 'art_support' },
      { id: '2', category: 'props', name: 'کلید برنجی', quantity: 5, department: 'art_support' },
      { id: '3', category: 'vehicles', name: 'پیکان کلاسیک', quantity: -4, department: 'production' },
      { id: '4', category: 'vfx', name: '   ', quantity: 1, department: 'editing' },
    ]);

    expect(clean).toHaveLength(2);
    expect(clean[1].quantity).toBe(1); // Clamped minimum

    const grouped = groupBreakdownElementsByDepartment([
      {
        breakdownId: 'b1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        visibility: 'l1_l3',
        sceneId: 'sc1',
        sceneNumber: '12',
        sceneTitle: 'حیاط',
        scriptText: '',
        version: 'v1',
        updatedByName: 'ادمین',
        elements: clean,
      },
    ]);
    expect(grouped.art_support).toHaveLength(1);
    expect(grouped.production).toHaveLength(1);
  });
});

describe('Continuity Slate to DPR Aggregation Engine', () => {
  it('counts unique valid setups, circle takes, and shot eighths accurately', () => {
    const scenes = [makeScene('sc12', '12', 12, 18), makeScene('sc14', '14', 12, 10)];
    const takes: ContinuityTake[] = [
      {
        takeId: 't1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        shootDay: 12,
        sceneId: 'sc12',
        sceneNumber: '12',
        shotNumber: '12A',
        takeNumber: 1,
        isCircleTake: false,
        cameraRoll: 'A004',
        soundRoll: 'S012',
        lensSpec: '35mm T2.0',
        durationSec: 12,
        eyeline: 'راست به چپ',
        continuityNotes: '',
        status: 'false_start',
        loggedByName: 'منشی صحنه',
        syncedToDpr: false,
      },
      {
        takeId: 't2',
        ownerId: 'u1',
        projectId: 'clacket_main',
        shootDay: 12,
        sceneId: 'sc12',
        sceneNumber: '12',
        shotNumber: '12A',
        takeNumber: 2,
        isCircleTake: true,
        cameraRoll: 'A004',
        soundRoll: 'S012',
        lensSpec: '35mm T2.0',
        durationSec: 48,
        eyeline: 'راست به چپ',
        continuityNotes: 'بارانی خیس روی شانه چپ',
        status: 'good',
        loggedByName: 'منشی صحنه',
        syncedToDpr: false,
      },
      {
        takeId: 't3',
        ownerId: 'u1',
        projectId: 'clacket_main',
        shootDay: 12,
        sceneId: 'sc12',
        sceneNumber: '12',
        shotNumber: '12B',
        takeNumber: 1,
        isCircleTake: true,
        cameraRoll: 'A004',
        soundRoll: 'S012',
        lensSpec: '85mm T1.4',
        durationSec: 32,
        eyeline: 'چپ به راست',
        continuityNotes: '',
        status: 'good',
        loggedByName: 'منشی صحنه',
        syncedToDpr: false,
      },
    ];

    const agg = aggregateContinuityToDpr(takes, scenes, 12);
    expect(agg.completedSetups).toBe(2); // 12A + 12B
    expect(agg.circleTakesCount).toBe(2);
    expect(agg.shotEighths).toBe(18); // Only scene 12 had circle takes
    expect(agg.totalRecordedSec).toBe(80); // Excludes false_start
  });
});

describe('Budget & Hot Cost Variance Engine', () => {
  it('flags +5% caution and +10% overrun thresholds accurately', () => {
    const items: BudgetItem[] = [
      {
        itemId: 'b1',
        ownerId: 'u1',
        projectId: 'clacket_main',
        accountCode: '2100',
        category: 'BTL',
        department: 'cinematography',
        title: 'اجاره لنز',
        plannedToman: 100_000_000,
        actualToman: 95_000_000,
        hotCostToman: 20_000_000, // 115% => overrun & caution
      },
      {
        itemId: 'b2',
        ownerId: 'u1',
        projectId: 'clacket_main',
        accountCode: '2200',
        category: 'BTL',
        department: 'art_support',
        title: 'آکسسوار',
        plannedToman: 100_000_000,
        actualToman: 100_000_000,
        hotCostToman: 7_000_000, // 107% => caution only
      },
    ];

    const health = computeBudgetHealth(items);
    expect(health.totalPlanned).toBe(200_000_000);
    expect(health.totalCommitted).toBe(222_000_000);
    expect(health.burnPercent).toBe(111);
    expect(health.cautionItems).toHaveLength(2);
    expect(health.overrunItems).toHaveLength(1);
    expect(health.overrunItems[0].itemId).toBe('b1');
  });
});

describe('SMPTE 24fps Timecode & RBAC Policy Guards', () => {
  it('round-trips seconds to SMPTE 24fps timecode cleanly', () => {
    expect(formatSecToTimecode(74.5, 24)).toBe('00:01:14:12');
    expect(parseTimecodeToSec('00:01:14:12', 24)).toBeCloseTo(74.5, 4);
  });

  it('enforces strict L1..L4 channel and collection RBAC boundaries', () => {
    // Channel isolation (Audit A-02)
    expect(canRoleAccessChannel('L1', 'management')).toBe(true);
    expect(canRoleAccessChannel('L2', 'management')).toBe(false);
    expect(canRoleAccessChannel('L4', 'management')).toBe(false);
    expect(canRoleAccessChannel('L4', 'production')).toBe(false);
    expect(canRoleAccessChannel('L4', 'general')).toBe(true);

    // Collection list-query isolation (Audit A-01, V3 & 4-tier Task RBAC)
    expect(canRoleListCollection('L4', 'tasks')).toBe(true);
    expect(canRoleListCollection('L4', 'documents')).toBe(false);
    expect(canRoleListCollection('L4', 'scriptBreakdowns')).toBe(false);
    expect(canRoleListCollection('L4', 'dailiesReviews')).toBe(false);
    expect(canRoleListCollection('L4', 'equipmentItems')).toBe(false);
    expect(canRoleListCollection('L4', 'timecards')).toBe(false);
    expect(canRoleListCollection('L3', 'automationRules')).toBe(false);
    expect(canRoleListCollection('L2', 'budgetItems')).toBe(false);
    expect(canRoleListCollection('L2', 'purchaseOrders')).toBe(false);
    expect(canRoleListCollection('L1', 'budgetItems')).toBe(true);
    expect(canRoleListCollection('L1', 'purchaseOrders')).toBe(true);
    expect(canRoleListCollection('L4', 'callSheets')).toBe(true);
    expect(canRoleListCollection('L4', 'continuityLogs')).toBe(true);
    expect(canRoleListCollection('L4', 'locations')).toBe(true);
  });
});

describe('V3 Cinema Engines: Turnaround, Timecards, Equipment, EDL, CSV & URL Guard', () => {
  it('flags critical < 10h turnaround violation between Night Shoot and early Morning Call', () => {
    const scenes = [
      { ...makeScene('sc1', '12A', 12), dayNight: 'NIGHT' as const, estimatedWrapTime: '03:00' },
      { ...makeScene('sc2', '13A', 13), dayNight: 'DAY' as const },
    ];
    const alerts = computeTurnaroundAlerts(scenes, [{ shootDay: 13, generalCallTime: '۱۰:۳۰' }]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].restHours).toBe(7.5);
    expect(alerts[0].severity).toBe('critical');
  });

  it('calculates overnight Timecard overtime (>10h), meal penalty (>6h before meal) and Toman pay', () => {
    // Call 14:00, Meal 21:00-22:00 (7h before meal => 2 meal penalties), Wrap 02:30 (11.5h worked => 1.5h OT)
    const calc = computeTimecardMetrics('14:00', '21:00', '22:00', '02:30', 10_000_000);
    expect(calc.totalWorkedHours).toBe(11.5);
    expect(calc.regularHours).toBe(10);
    expect(calc.overtimeHours).toBe(1.5);
    expect(calc.mealPenaltyCount).toBe(2);
    // Base 10M + OT (1.5 * 1M * 1.5 = 2.25M) + MealPenalty (2 * 1M * 0.5 = 1M) = 13.25M
    expect(calc.estimatedPayToman).toBe(13_250_000);
  });

  it('aggregates active daily equipment rental burn and scheduled totals', () => {
    const summary = computeEquipmentRentalSummary([
      { quantity: 1, dailyRateToman: 25_000_000, status: 'checked_out', assignedShootDays: [12, 13, 14] },
      { quantity: 2, dailyRateToman: 5_000_000, status: 'reserved', assignedShootDays: [12, 13] },
      { quantity: 1, dailyRateToman: 4_000_000, status: 'damaged', assignedShootDays: [12] },
    ]);
    expect(summary.checkedOutCount).toBe(1);
    expect(summary.damagedCount).toBe(1);
    expect(summary.activeDailyBurnToman).toBe(25_000_000);
    expect(summary.totalScheduledRentalToman).toBe(99_000_000);
  });

  it('exports valid CMX 3600 EDL for DaVinci Resolve and UTF-8 BOM CSV', () => {
    const edl = generateCm3600Edl({
      title: 'راف‌کات سکانس ۱۲',
      sceneNumber: '12A',
      fps: 24,
      comments: [
        { timecodeSec: 12.5, authorName: 'کارگردان', body: 'کاهش نور پس‌زمینه', resolved: false },
        { timecodeSec: 4.0, authorName: 'تدوینگر', body: 'برش تایید شد', resolved: true },
      ],
    });
    expect(edl).toContain('TITLE: راف‌کات سکانس ۱۲');
    expect(edl).toContain('001  001      V     C        00:00:04:00');
    expect(edl).toContain('ResolveColorGreen');
    expect(edl).toContain('002  001      V     C        00:00:12:12');
    expect(edl).toContain('ResolveColorRed');

    const csv = generateUtf8Csv(['نام', 'توضیح'], [['آرش', 'سکانس "۱۲"، شب']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"سکانس ""۱۲""، شب"');
  });

  it('strictly blocks unsafe URL protocols in sanitizeMediaUrl', () => {
    expect(sanitizeMediaUrl('https://cdn.example.com/dailies.mp4')).toBe('https://cdn.example.com/dailies.mp4');
    expect(sanitizeMediaUrl('blob:https://clacket.app/1234')).toBe('blob:https://clacket.app/1234');
    expect(sanitizeMediaUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeMediaUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeMediaUrl('   ')).toBeNull();
  });
});

const makeTask = (
  taskId: string,
  visibility: TaskVisibility,
  overrides: Partial<ProductionTask> = {}
): ProductionTask => ({
  taskId,
  ownerId: 'u1',
  projectId: 'clacket_main',
  visibility,
  title: `تسک ${taskId}`,
  description: 'توضیح آزمایشی',
  phase: 'production',
  department: 'production',
  assigneeMemberId: 'crew_04',
  assigneeName: 'کامران شریفی',
  priority: 'medium',
  status: 'in_progress',
  dueDateIso: '2026-05-12',
  startDateIso: '2026-05-10',
  stages: [],
  progressPercent: 40,
  createdByUid: 'u1',
  ...overrides,
});

describe('4-Tier L1–L4 Task RBAC & Stripboard-to-Tasks Cascade Engine', () => {
  it('enforces exact L1..L4 read & create visibility matrix', () => {
    // View matrix
    expect(canRoleViewTaskVisibility('L1', 'l1_only')).toBe(true);
    expect(canRoleViewTaskVisibility('L2', 'l1_only')).toBe(false);
    expect(canRoleViewTaskVisibility('L2', 'l1_l2')).toBe(true);
    expect(canRoleViewTaskVisibility('L3', 'l1_l2')).toBe(false);
    expect(canRoleViewTaskVisibility('L3', 'l1_l3')).toBe(true);
    expect(canRoleViewTaskVisibility('L4', 'l1_l3')).toBe(false);
    expect(canRoleViewTaskVisibility('L4', 'all_crew')).toBe(true);

    // Create matrix
    expect(canRoleCreateTaskVisibility('L1', 'l1_only')).toBe(true);
    expect(canRoleCreateTaskVisibility('L2', 'l1_only')).toBe(false);
    expect(canRoleCreateTaskVisibility('L2', 'l1_l2')).toBe(true);
    expect(canRoleCreateTaskVisibility('L3', 'all_crew')).toBe(false);
    expect(canRoleCreateTaskVisibility('L4', 'all_crew')).toBe(false);
  });

  it('filters tasks strictly by role visibility, phase, department, assignee, and search query', () => {
    const tasks: ProductionTask[] = [
      makeTask('t_l1', 'l1_only', { phase: 'pre_production', department: 'management', title: 'تایید بودجه محرمانه' }),
      makeTask('t_l2', 'l1_l2', { phase: 'production', department: 'cinematography', title: 'چیدمان نور لنز آنامورفیک' }),
      makeTask('t_l3', 'l1_l3', { phase: 'production', department: 'art_support', assigneeMemberId: 'crew_14', title: 'آماده‌سازی آکسسوار عمارت' }),
      makeTask('t_all', 'all_crew', { phase: 'production', department: 'crew', assigneeMemberId: 'crew_18', title: 'توزیع آفیش صحنه' }),
    ];

    expect(filterTasksByRoleAndScope(tasks, { roleLevel: 'L1' })).toHaveLength(4);
    expect(filterTasksByRoleAndScope(tasks, { roleLevel: 'L2' }).map((t) => t.taskId)).toEqual(['t_l2', 't_l3', 't_all']);
    expect(filterTasksByRoleAndScope(tasks, { roleLevel: 'L3' }).map((t) => t.taskId)).toEqual(['t_l3', 't_all']);
    expect(filterTasksByRoleAndScope(tasks, { roleLevel: 'L4' }).map((t) => t.taskId)).toEqual(['t_all']);

    expect(
      filterTasksByRoleAndScope(tasks, {
        roleLevel: 'L1',
        department: 'art_support',
        onlyMineMemberId: 'crew_14',
        searchQuery: 'آکسسوار',
      }).map((t) => t.taskId)
    ).toEqual(['t_l3']);
  });

  it('cascades open scene-linked tasks when a scene moves on Stripboard and detects dependency conflicts', () => {
    const scene = makeScene('sc12', '12', 12); // shootDateIso = 2026-05-12
    const prerequisiteTask = makeTask('t_pre', 'l1_l3', {
      title: 'ساخت دکور اصلی',
      dueDateIso: '2026-05-11',
      startDateIso: '2026-05-09',
      status: 'in_progress',
    });
    const linkedOpenTask = makeTask('t_linked', 'l1_l3', {
      title: 'چیدمان نور سکانس ۱۲',
      sceneId: 'sc12',
      sceneNumber: '12',
      shootDay: 12,
      startDateIso: '2026-05-10',
      dueDateIso: '2026-05-12',
      dependsOnTaskIds: ['t_pre'],
      status: 'in_progress',
    });
    const linkedApprovedTask = makeTask('t_done', 'l1_l3', {
      title: 'بازبینی لوکیشن سکانس ۱۲',
      sceneId: 'sc12',
      sceneNumber: '12',
      shootDay: 12,
      startDateIso: '2026-05-08',
      dueDateIso: '2026-05-10',
      status: 'approved',
    });

    // Move scene earlier by 3 days: Day 12 (2026-05-12) -> Day 9 (2026-05-09)
    const updates = planSceneMoveTaskCascade(
      scene,
      9,
      '2026-05-09',
      [prerequisiteTask, linkedOpenTask, linkedApprovedTask]
    );

    // Approved task must be untouched; only open linked task cascades
    expect(updates).toHaveLength(1);
    expect(updates[0].taskId).toBe('t_linked');
    expect(updates[0].nextShootDay).toBe(9);
    expect(updates[0].nextDueDateIso).toBe('2026-05-09');
    expect(updates[0].nextStartDateIso).toBe('2026-05-07');
    // Prerequisite is due 2026-05-11 > moved due 2026-05-09 => dependency conflict detected!
    expect(updates[0].dependencyConflictTitles).toEqual(['ساخت دکور اصلی']);
  });
});

describe('computeSceneStatusBreakdown', () => {
  it('handles an empty scene list without division by zero', () => {
    const res = computeSceneStatusBreakdown([]);
    expect(res.totalScenes).toBe(0);
    expect(res.totalEighths).toBe(0);
    expect(res.completionPercent).toBe(0);
    expect(res.eighthsCompletionPercent).toBe(0);
    expect(res.activeItems).toHaveLength(0);
    expect(res.items.map((i) => i.status)).toEqual([
      'wrapped',
      'in_progress',
      'scheduled',
      'delayed',
    ]);
  });

  it('aggregates counts, eighths, and percentages across all four shooting statuses', () => {
    const scenes: ScheduleScene[] = [
      { ...makeScene('s1', '04', 11, 16), status: 'wrapped' },
      { ...makeScene('s2', '12A', 12, 24), status: 'in_progress' },
      { ...makeScene('s3', '14', 12, 8), status: 'scheduled' },
      { ...makeScene('s4', '19', 13, 12), status: 'delayed' },
      { ...makeScene('s5', '23', 14, 20), status: 'scheduled' },
    ];

    const res = computeSceneStatusBreakdown(scenes);
    expect(res.totalScenes).toBe(5);
    expect(res.totalEighths).toBe(80);
    expect(res.wrappedScenes).toBe(1);
    expect(res.wrappedEighths).toBe(16);
    expect(res.completionPercent).toBe(20);
    expect(res.eighthsCompletionPercent).toBe(20);
    expect(res.activeItems).toHaveLength(4);

    const wrapped = res.items.find((i) => i.status === 'wrapped');
    const scheduled = res.items.find((i) => i.status === 'scheduled');
    const inProgress = res.items.find((i) => i.status === 'in_progress');
    const delayed = res.items.find((i) => i.status === 'delayed');

    expect(wrapped).toMatchObject({ count: 1, eighths: 16, percent: 20, eighthsPercent: 20 });
    expect(inProgress).toMatchObject({ count: 1, eighths: 24, percent: 20, eighthsPercent: 30 });
    expect(scheduled).toMatchObject({ count: 2, eighths: 28, percent: 40, eighthsPercent: 35 });
    expect(delayed).toMatchObject({ count: 1, eighths: 12, percent: 20, eighthsPercent: 15 });
  });

  it('excludes zero-count statuses from activeItems', () => {
    const scenes: ScheduleScene[] = [
      { ...makeScene('s1', '01', 1, 8), status: 'wrapped' },
      { ...makeScene('s2', '02', 2, 8), status: 'wrapped' },
    ];
    const res = computeSceneStatusBreakdown(scenes);
    expect(res.completionPercent).toBe(100);
    expect(res.activeItems).toHaveLength(1);
    expect(res.activeItems[0].status).toBe('wrapped');
  });
});



