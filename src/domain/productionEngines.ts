import {
  AvailabilityBlock,
  BREAKDOWN_CATEGORY_META,
  BreakdownCategory,
  BreakdownElement,
  BudgetItem,
  ChannelMessage,
  ContinuityTake,
  DepartmentId,
  DepartmentPackage,
  DoodCell,
  DoodCode,
  DoodRow,
  DoodSummary,
  ExtraPerson,
  ProductionPhase,
  ProductionTask,
  RoleLevel,
  ScheduleScene,
  ScriptBreakdown,
  TaskPriority,
  TaskStatus,
  TaskVisibility,
} from '../types/clacket';

/**
 * Computes industry-standard Day Out of Days (DOOD) matrix from Stripboard scenes
 * and Script Breakdown elements (Zero double-entry).
 *
 * Rules:
 * - Single work day across schedule => 'SWF'
 * - First work day => 'S' (or 'SW' if consecutive next day, we use standard 'SW' / 'S' / 'W' / 'WF' / 'F')
 * - Gap of 1..3 days between work days => 'H' (Paid Hold Day)
 * - Gap of >= 4 days between work days => 'D' (Drop) on gap start and 'P' (Pick-up) on return work day
 */
export function computeDoodMatrix(
  scenes: ScheduleScene[],
  breakdowns: ScriptBreakdown[],
  options?: {
    categories?: BreakdownCategory[];
    defaultHoldDailyRateToman?: number;
    castDailyRatesToman?: Record<string, number>;
  }
): DoodSummary {
  const allowedCategories = new Set<BreakdownCategory>(
    options?.categories ?? ['cast']
  );
  const defaultRate = options?.defaultHoldDailyRateToman ?? 18_000_000;
  const customRates = options?.castDailyRatesToman ?? {};

  // Build sorted unique shoot days from Stripboard
  const dayMap = new Map<number, { shootDay: number; dateIso: string; sceneCount: number }>();
  for (const sc of scenes) {
    const existing = dayMap.get(sc.shootDay);
    if (!existing) {
      dayMap.set(sc.shootDay, {
        shootDay: sc.shootDay,
        dateIso: sc.shootDateIso,
        sceneCount: 1,
      });
    } else {
      existing.sceneCount += 1;
    }
  }
  const shootDays = Array.from(dayMap.values()).sort((a, b) => a.shootDay - b.shootDay);

  if (shootDays.length === 0) {
    return {
      shootDays: [],
      rows: [],
      totalWorkUnits: 0,
      totalHoldDays: 0,
      totalHoldCostToman: 0,
    };
  }

  // Index scenes by sceneId and sceneNumber for lookup
  const sceneById = new Map<string, ScheduleScene>();
  const sceneByNumber = new Map<string, ScheduleScene>();
  for (const sc of scenes) {
    sceneById.set(sc.sceneId, sc);
    sceneByNumber.set(sc.sceneNumber, sc);
  }

  // Map elementKey -> { elementName, category, dayScenes: Map<shootDay, Set<sceneNumber>> }
  const elementSchedule = new Map<
    string,
    {
      elementName: string;
      category: BreakdownCategory;
      dayScenes: Map<number, Set<string>>;
    }
  >();

  for (const bd of breakdowns) {
    const matchedScene = sceneById.get(bd.sceneId) ?? sceneByNumber.get(bd.sceneNumber);
    if (!matchedScene) continue;

    for (const el of bd.elements) {
      if (!allowedCategories.has(el.category)) continue;
      const normalizedName = el.name.trim();
      if (!normalizedName) continue;
      const key = `${el.category}::${normalizedName}`;
      let entry = elementSchedule.get(key);
      if (!entry) {
        entry = {
          elementName: normalizedName,
          category: el.category,
          dayScenes: new Map(),
        };
        elementSchedule.set(key, entry);
      }
      let set = entry.dayScenes.get(matchedScene.shootDay);
      if (!set) {
        set = new Set<string>();
        entry.dayScenes.set(matchedScene.shootDay, set);
      }
      set.add(matchedScene.sceneNumber);
    }
  }

  const rows: DoodRow[] = [];
  let totalWorkUnits = 0;
  let totalHoldDays = 0;
  let totalHoldCostToman = 0;

  const sortedEntries = Array.from(elementSchedule.values()).sort((a, b) => {
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return a.elementName.localeCompare(b.elementName, 'fa');
  });

  for (const entry of sortedEntries) {
    // Identify indices in shootDays where this element works
    const workIndices: number[] = [];
    shootDays.forEach((d, idx) => {
      if (entry.dayScenes.has(d.shootDay)) {
        workIndices.push(idx);
      }
    });

    if (workIndices.length === 0) continue;

    const firstIdx = workIndices[0];
    const lastIdx = workIndices[workIndices.length - 1];
    const workIndexSet = new Set(workIndices);

    // Precompute gaps between consecutive work days
    const holdIndexSet = new Set<number>();
    const dropIndexSet = new Set<number>();
    const pickupIndexSet = new Set<number>();

    for (let w = 0; w < workIndices.length - 1; w++) {
      const currIdx = workIndices[w];
      const nextIdx = workIndices[w + 1];
      const gapLen = nextIdx - currIdx - 1;
      if (gapLen >= 1 && gapLen <= 3) {
        for (let g = currIdx + 1; g < nextIdx; g++) {
          holdIndexSet.add(g);
        }
      } else if (gapLen >= 4) {
        dropIndexSet.add(currIdx + 1);
        pickupIndexSet.add(nextIdx);
      }
    }

    const cells: DoodCell[] = shootDays.map((d, idx) => {
      const sceneNums = Array.from(entry.dayScenes.get(d.shootDay) ?? []);
      let code: DoodCode = '';

      if (workIndexSet.has(idx)) {
        if (workIndices.length === 1) {
          code = 'SWF';
        } else if (idx === firstIdx) {
          code = 'SW';
        } else if (idx === lastIdx) {
          code = pickupIndexSet.has(idx) ? 'P' : 'WF';
        } else if (pickupIndexSet.has(idx)) {
          code = 'P';
        } else {
          code = 'W';
        }
      } else if (holdIndexSet.has(idx)) {
        code = 'H';
      } else if (dropIndexSet.has(idx)) {
        code = 'D';
      }

      return {
        shootDay: d.shootDay,
        dateIso: d.dateIso,
        code,
        sceneNumbers: sceneNums,
      };
    });

    const workDays = workIndices.length;
    const holdDays = holdIndexSet.size;
    const dropPickups = dropIndexSet.size;
    const totalSpanDays = lastIdx - firstIdx + 1;
    const rate =
      entry.category === 'cast'
        ? customRates[entry.elementName] ?? defaultRate
        : 0;
    const estimatedHoldCostToman = holdDays * rate;

    totalWorkUnits += workDays;
    totalHoldDays += holdDays;
    totalHoldCostToman += estimatedHoldCostToman;

    rows.push({
      elementName: entry.elementName,
      category: entry.category,
      cells,
      workDays,
      holdDays,
      dropPickups,
      totalSpanDays,
      estimatedHoldCostToman,
    });
  }

  return {
    shootDays,
    rows,
    totalWorkUnits,
    totalHoldDays,
    totalHoldCostToman,
  };
}

/**
 * Sanitizes and deduplicates script breakdown elements to strictly obey Firestore bounds.
 */
export function sanitizeBreakdownElements(elements: BreakdownElement[]): BreakdownElement[] {
  const seen = new Set<string>();
  const clean: BreakdownElement[] = [];

  for (const el of elements) {
    const name = (el.name ?? '').trim().slice(0, 80);
    if (!name) continue;
    const category: BreakdownCategory =
      el.category in BREAKDOWN_CATEGORY_META ? el.category : 'props';
    const dedupKey = `${category}::${name.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    clean.push({
      id: (el.id || `el_${clean.length + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48),
      category,
      name,
      quantity: Math.max(1, Math.min(500, Math.round(Number(el.quantity) || 1))),
      department: el.department || BREAKDOWN_CATEGORY_META[category].department,
      notes: el.notes ? el.notes.trim().slice(0, 160) : '',
    });

    if (clean.length >= 60) break;
  }

  return clean;
}

/**
 * Aggregates department element checklists across selected breakdowns (e.g. for Call Sheet sync).
 */
export function groupBreakdownElementsByDepartment(
  breakdowns: ScriptBreakdown[]
): Record<DepartmentId, BreakdownElement[]> {
  const grouped: Record<DepartmentId, BreakdownElement[]> = {
    management: [],
    production: [],
    cinematography: [],
    editing: [],
    art_support: [],
    crew: [],
  };

  const seenPerDept = new Map<string, BreakdownElement>();
  for (const bd of breakdowns) {
    for (const el of bd.elements) {
      const dept = el.department || BREAKDOWN_CATEGORY_META[el.category].department;
      const key = `${dept}::${el.category}::${el.name.trim().toLowerCase()}`;
      const prev = seenPerDept.get(key);
      if (!prev) {
        const copy = { ...el, department: dept };
        seenPerDept.set(key, copy);
        grouped[dept].push(copy);
      } else {
        prev.quantity = Math.max(prev.quantity, el.quantity);
      }
    }
  }
  return grouped;
}

export interface ContinuityDprAggregation {
  shootDay: number;
  totalTakes: number;
  circleTakesCount: number;
  completedSetups: number;
  shotEighths: number;
  totalRecordedSec: number;
  circleTakeRefs: string[];
  summaryNotes: string;
}

/**
 * Aggregates on-set Continuity Slate Takes into Daily Production Report (DPR) metrics.
 * Counts unique valid (non-false_start) scene+shot setups and calculates shot eighths
 * for scenes that achieved at least one Circle Take on that shoot day.
 */
export function aggregateContinuityToDpr(
  takes: ContinuityTake[],
  scenes: ScheduleScene[],
  shootDay: number
): ContinuityDprAggregation {
  const dayTakes = takes.filter((t) => t.shootDay === shootDay);
  const setupKeys = new Set<string>();
  const scenesWithCircleTake = new Set<string>();
  const circleTakeRefs: string[] = [];
  let totalRecordedSec = 0;

  for (const tk of dayTakes) {
    if (tk.status !== 'false_start') {
      setupKeys.add(`${tk.sceneNumber}::${tk.shotNumber}`);
      totalRecordedSec += Math.max(0, tk.durationSec);
    }
    if (tk.isCircleTake) {
      scenesWithCircleTake.add(tk.sceneNumber);
      circleTakeRefs.push(`S${tk.sceneNumber}/${tk.shotNumber}-T${tk.takeNumber}`);
    }
  }

  let shotEighths = 0;
  for (const sc of scenes) {
    if (scenesWithCircleTake.has(sc.sceneNumber)) {
      shotEighths += sc.eighths;
    }
  }

  const summaryNotes =
    dayTakes.length === 0
      ? `هیچ برداشتی برای روز ${shootDay} در لاگ منشی صحنه ثبت نشده است.`
      : `تجمیع خودکار منشی صحنه روز ${shootDay}: ${setupKeys.size} ستاپ، ${dayTakes.length} برداشت ثبت‌شده (${circleTakeRefs.length} برداشت منتخب Circle Take شامل ${circleTakeRefs.slice(0, 6).join('، ')}).`;

  return {
    shootDay,
    totalTakes: dayTakes.length,
    circleTakesCount: circleTakeRefs.length,
    completedSetups: setupKeys.size,
    shotEighths,
    totalRecordedSec,
    circleTakeRefs,
    summaryNotes,
  };
}

export interface BudgetHealthSummary {
  totalPlanned: number;
  totalActual: number;
  totalHotCost: number;
  totalCommitted: number;
  burnPercent: number;
  cautionItems: BudgetItem[]; // > +5%
  overrunItems: BudgetItem[]; // > +10%
}

/**
 * Pure Budget & Hot Cost variance engine (L1 financial telemetry).
 */
export function computeBudgetHealth(items: BudgetItem[]): BudgetHealthSummary {
  let totalPlanned = 0;
  let totalActual = 0;
  let totalHotCost = 0;
  const cautionItems: BudgetItem[] = [];
  const overrunItems: BudgetItem[] = [];

  for (const item of items) {
    totalPlanned += item.plannedToman;
    totalActual += item.actualToman;
    totalHotCost += item.hotCostToman;
    if (item.plannedToman > 0) {
      const ratio = (item.actualToman + item.hotCostToman) / item.plannedToman;
      if (ratio > 1.1) {
        overrunItems.push(item);
        cautionItems.push(item);
      } else if (ratio > 1.05) {
        cautionItems.push(item);
      }
    }
  }

  const totalCommitted = totalActual + totalHotCost;
  const burnPercent =
    totalPlanned > 0 ? Math.round((totalCommitted / totalPlanned) * 100) : 0;

  return {
    totalPlanned,
    totalActual,
    totalHotCost,
    totalCommitted,
    burnPercent,
    cautionItems,
    overrunItems,
  };
}

/**
 * Formats seconds into SMPTE 24fps cinema timecode (HH:MM:SS:FF).
 */
export function formatSecToTimecode(seconds: number, fps = 24): string {
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.round(safeSec * fps);
  const frames = totalFrames % fps;
  const totalWholeSec = Math.floor(totalFrames / fps);
  const secs = totalWholeSec % 60;
  const totalMins = Math.floor(totalWholeSec / 60);
  const mins = totalMins % 60;
  const hrs = Math.floor(totalMins / 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

/**
 * Parses SMPTE 24fps timecode (HH:MM:SS:FF or MM:SS) into seconds.
 */
export function parseTimecodeToSec(timecode: string, fps = 24): number {
  const parts = timecode
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;

  if (parts.length === 4) {
    const [h, m, s, f] = parts;
    return h * 3600 + m * 60 + s + f / fps;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const [m, s] = parts;
    return m * 60 + s;
  }
  return 0;
}

/**
 * Mirrors hardened Firestore RBAC channel access rules for unit testing & client guards.
 */
export function canRoleAccessChannel(
  role: RoleLevel,
  channel: ChannelMessage['channel']
): boolean {
  if (channel === 'general') return true;
  if (channel === 'management') return role === 'L1';
  return role === 'L1' || role === 'L2' || role === 'L3';
}

export type ProtectedCollection =
  | 'budgetItems'
  | 'crewPrivate'
  | 'purchaseOrders'
  | 'tasks'
  | 'documents'
  | 'automationRules'
  | 'scriptBreakdowns'
  | 'dailiesReviews'
  | 'equipmentItems'
  | 'timecards'
  | 'locations'
  | 'continuityLogs'
  | 'callSheets'
  | 'scheduleScenes';

/**
 * Mirrors hardened Firestore RBAC collection read policy (used by TDD security tests & UI guards).
 */
export function canRoleListCollection(
  role: RoleLevel,
  collectionName: ProtectedCollection
): boolean {
  switch (collectionName) {
    case 'budgetItems':
    case 'crewPrivate':
    case 'purchaseOrders':
      return role === 'L1';
    case 'automationRules':
      return role === 'L1' || role === 'L2';
    case 'documents':
    case 'scriptBreakdowns':
    case 'dailiesReviews':
    case 'equipmentItems':
    case 'timecards':
      return role === 'L1' || role === 'L2' || role === 'L3';
    case 'tasks':
    case 'locations':
    case 'continuityLogs':
    case 'callSheets':
    case 'scheduleScenes':
      return true;
  }
}

// =========================================================================
// Clacket V3 Pure Domain Engines (Turnaround, Timecards, Equipment, EDL, CSV)
// =========================================================================

/**
 * Normalizes Persian/Arabic digits to ASCII and parses HH:MM into minutes from midnight (0..1439).
 */
export function parseClockToMinutes(timeStr: string): number | null {
  const ascii = (timeStr ?? '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim();
  const match = ascii.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

export interface TurnaroundAlert {
  fromDay: number;
  toDay: number;
  prevWrapTime: string;
  nextCallTime: string;
  restHours: number;
  severity: 'critical' | 'warning';
  message: string;
}

/**
 * Detects cinema turnaround violations (< 12 hours rest between wrap of Day N and call of Day N+1).
 */
export function computeTurnaroundAlerts(
  scenes: ScheduleScene[],
  callSheets: Array<{ shootDay: number; generalCallTime: string }>
): TurnaroundAlert[] {
  const callByDay = new Map<number, string>();
  for (const cs of callSheets) {
    callByDay.set(cs.shootDay, cs.generalCallTime);
  }

  const dayMeta = new Map<number, { hasNight: boolean; explicitWrap?: string }>();
  for (const sc of scenes) {
    const prev = dayMeta.get(sc.shootDay) ?? { hasNight: false };
    if (sc.dayNight === 'NIGHT' || sc.dayNight === 'DUSK') {
      prev.hasNight = true;
    }
    if (sc.estimatedWrapTime) {
      prev.explicitWrap = sc.estimatedWrapTime;
    }
    dayMeta.set(sc.shootDay, prev);
  }

  const sortedDays = Array.from(dayMeta.keys()).sort((a, b) => a - b);
  const alerts: TurnaroundAlert[] = [];

  for (let i = 0; i < sortedDays.length - 1; i++) {
    const dayA = sortedDays[i];
    const dayB = sortedDays[i + 1];
    if (dayB - dayA !== 1) continue;

    const metaA = dayMeta.get(dayA)!;
    const metaB = dayMeta.get(dayB)!;

    const wrapStr = metaA.explicitWrap || (metaA.hasNight ? '02:30' : '19:30');
    const callStr = callByDay.get(dayB) || (metaB.hasNight ? '15:00' : '07:00');

    const wrapMin = parseClockToMinutes(wrapStr);
    const callMin = parseClockToMinutes(callStr);
    if (wrapMin === null || callMin === null) continue;

    // If wrap is early morning (< 08:00), it already crossed midnight into dayB
    let restMin: number;
    if (wrapMin < 8 * 60) {
      restMin = callMin - wrapMin;
    } else {
      restMin = 24 * 60 - wrapMin + callMin;
    }
    if (restMin < 0) restMin += 24 * 60;

    const restHours = Number((restMin / 60).toFixed(1));
    if (restHours < 12) {
      alerts.push({
        fromDay: dayA,
        toDay: dayB,
        prevWrapTime: wrapStr,
        nextCallTime: callStr,
        restHours,
        severity: restHours < 10 ? 'critical' : 'warning',
        message: `هشدار Turnaround بین روز ${dayA} (پایان ${wrapStr}) و روز ${dayB} (آفیش ${callStr}): فقط ${restHours} ساعت استراحت (کمتر از استاندارد ۱۲ ساعت).`,
      });
    }
  }

  return alerts;
}

export interface TimecardCalculation {
  totalWorkedHours: number;
  regularHours: number;
  overtimeHours: number;
  mealPenaltyCount: number;
  estimatedPayToman: number;
}

/**
 * Calculates cinema production daily hours, overtime (>10h standard day), meal penalty (>6h before meal),
 * and estimated pay in Toman (for L1 financial telemetry).
 */
export function computeTimecardMetrics(
  callIn: string,
  mealOut: string,
  mealIn: string,
  wrapOut: string,
  dailyRateToman = 0
): TimecardCalculation {
  const cIn = parseClockToMinutes(callIn) ?? 8 * 60;
  let wOut = parseClockToMinutes(wrapOut) ?? 18 * 60;
  if (wOut <= cIn) wOut += 24 * 60; // overnight wrap

  const mOutRaw = parseClockToMinutes(mealOut);
  const mInRaw = parseClockToMinutes(mealIn);

  let mealDurationMin = 0;
  let hoursBeforeMeal = 0;

  if (mOutRaw !== null && mInRaw !== null) {
    let mOut = mOutRaw < cIn ? mOutRaw + 24 * 60 : mOutRaw;
    let mIn = mInRaw < mOut ? mInRaw + 24 * 60 : mInRaw;
    mealDurationMin = Math.min(180, Math.max(0, mIn - mOut));
    hoursBeforeMeal = Math.max(0, (mOut - cIn) / 60);
  } else {
    hoursBeforeMeal = (wOut - cIn) / 60;
  }

  const workedMin = Math.max(0, wOut - cIn - mealDurationMin);
  const totalWorkedHours = Number((workedMin / 60).toFixed(2));
  const regularHours = Number(Math.min(10, totalWorkedHours).toFixed(2));
  const overtimeHours = Number(Math.max(0, totalWorkedHours - 10).toFixed(2));

  // Standard 6-hour meal penalty rule (1 penalty per half-hour beyond 6h)
  const mealPenaltyCount =
    hoursBeforeMeal > 6 ? Math.min(6, Math.ceil((hoursBeforeMeal - 6) * 2)) : 0;

  const safeRate = Math.max(0, dailyRateToman);
  const hourlyBase = safeRate / 10;
  const otPay = overtimeHours * hourlyBase * 1.5;
  const mealPenaltyPay = mealPenaltyCount * hourlyBase * 0.5;
  const estimatedPayToman = Math.round(safeRate + otPay + mealPenaltyPay);

  return {
    totalWorkedHours,
    regularHours,
    overtimeHours,
    mealPenaltyCount,
    estimatedPayToman,
  };
}

export interface EquipmentRentalSummary {
  totalItems: number;
  checkedOutCount: number;
  damagedCount: number;
  activeDailyBurnToman: number;
  totalScheduledRentalToman: number;
}

export function computeEquipmentRentalSummary(
  items: Array<{
    quantity: number;
    dailyRateToman: number;
    status: 'reserved' | 'checked_out' | 'returned' | 'damaged';
    assignedShootDays: number[];
  }>
): EquipmentRentalSummary {
  let checkedOutCount = 0;
  let damagedCount = 0;
  let activeDailyBurnToman = 0;
  let totalScheduledRentalToman = 0;

  for (const item of items) {
    const qty = Math.max(1, item.quantity);
    const rate = Math.max(0, item.dailyRateToman);
    const dayCount = Math.max(1, item.assignedShootDays?.length ?? 1);
    if (item.status === 'checked_out') {
      checkedOutCount += qty;
      activeDailyBurnToman += qty * rate;
    }
    if (item.status === 'damaged') {
      damagedCount += qty;
    }
    totalScheduledRentalToman += qty * rate * dayCount;
  }

  return {
    totalItems: items.length,
    checkedOutCount,
    damagedCount,
    activeDailyBurnToman,
    totalScheduledRentalToman,
  };
}

/**
 * Generates an industry-standard CMX 3600 EDL marker file compatible with DaVinci Resolve
 * (Timelines -> Import -> Timeline Markers from EDL) and Adobe Premiere Pro.
 */
export function generateCm3600Edl(review: {
  title: string;
  sceneNumber: string;
  fps?: number;
  comments: Array<{
    timecodeSec: number;
    authorName: string;
    body: string;
    resolved: boolean;
  }>;
}): string {
  const fps = review.fps ?? 24;
  const cleanTitle = (review.title || 'CLACKET_DAILIES')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 64);

  const lines: string[] = [
    `TITLE: ${cleanTitle} (Scene ${review.sceneNumber})`,
    'FCM: NON-DROP FRAME',
    '',
  ];

  const sorted = [...review.comments].sort((a, b) => a.timecodeSec - b.timecodeSec);
  sorted.forEach((cm, idx) => {
    const eventNum = String(idx + 1).padStart(3, '0');
    const tcStart = formatSecToTimecode(cm.timecodeSec, fps);
    const tcEnd = formatSecToTimecode(cm.timecodeSec + 1 / fps, fps);
    const markerColor = cm.resolved ? 'ResolveColorGreen' : 'ResolveColorRed';
    const noteText = `[${cm.authorName}] ${cm.body}`.replace(/[\r\n]+/g, ' ');
    lines.push(`${eventNum}  001      V     C        ${tcStart} ${tcEnd} ${tcStart} ${tcEnd}`);
    lines.push(` |C:${markerColor} |M:${noteText} |D:1`);
    lines.push('');
  });

  return lines.join('\n');
}

/**
 * Generates UTF-8 BOM RFC-4180 CSV so Persian characters open cleanly in Microsoft Excel.
 */
export function generateUtf8Csv(headers: string[], rows: Array<Array<string | number>>): string {
  const escapeCell = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = headers.map(escapeCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCell).join(','));
  return '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
}

/**
 * Strictly validates user-supplied media/map URLs to allow only safe protocols (https:, http:, blob:).
 * Blocks javascript:, data:, vbscript:, file:, etc.
 */
export function sanitizeMediaUrl(rawUrl: string | undefined | null): string | null {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('blob:')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

// =========================================================================
// Clacket V4 Merged Engines (1st AD Timing, Conflict Detection, Financial KPIs)
// =========================================================================

export interface StripDayTiming {
  shootDay: number;
  sceneCount: number;
  totalEighths: number;
  setupMinutes: number;
  shootMinutes: number;
  makeupWardrobeMinutes: number;
  cateringBreakMinutes: number;
  totalDayMinutes: number;
  overtimeRisk: boolean;
}

/**
 * Calculates realistic production day timings including Setup, Shooting (eighths),
 * Makeup/Wardrobe prep window, and Catering break.
 */
export function calculateStripDayTimings(
  dayScenes: ScheduleScene[],
  options?: { minutesPerEighth?: number; makeupPrepMinutes?: number; cateringMinutes?: number }
): StripDayTiming {
  const minutesPerEighth = options?.minutesPerEighth ?? 18;
  const makeupWardrobeMinutes = options?.makeupPrepMinutes ?? (dayScenes.length > 0 ? 60 : 0);
  const cateringBreakMinutes = options?.cateringMinutes ?? (dayScenes.length > 0 ? 45 : 0);

  const shootDay = dayScenes[0]?.shootDay ?? 0;
  const totalEighths = dayScenes.reduce((acc, s) => acc + s.eighths, 0);
  const setupMinutes = dayScenes.reduce((acc, s) => acc + (s.setupMinutes ?? 35), 0);
  const shootMinutes = totalEighths * minutesPerEighth;
  const totalDayMinutes = setupMinutes + shootMinutes + makeupWardrobeMinutes + cateringBreakMinutes;

  return {
    shootDay,
    sceneCount: dayScenes.length,
    totalEighths,
    setupMinutes,
    shootMinutes,
    makeupWardrobeMinutes,
    cateringBreakMinutes,
    totalDayMinutes,
    overtimeRisk: totalDayMinutes > 720,
  };
}

export interface ScheduleConflictAlert {
  id: string;
  severity: 'critical' | 'warning';
  shootDay: number;
  title: string;
  detail: string;
}

/**
 * Cross-checks Stripboard scenes against turnaround rules, cast/location availability blackouts,
 * unapproved permits, and extras headcount gaps.
 */
export function detectScheduleConflicts(
  scenes: ScheduleScene[],
  availabilities: AvailabilityBlock[],
  extras: ExtraPerson[]
): ScheduleConflictAlert[] {
  const alerts: ScheduleConflictAlert[] = [];
  const days = Array.from(new Set(scenes.map((s) => s.shootDay))).sort((a, b) => a - b);

  // 1. Night-to-Dawn turnaround violation
  for (let i = 0; i < days.length - 1; i++) {
    const d1 = days[i];
    const d2 = days[i + 1];
    if (d2 !== d1 + 1) continue;
    const hasNight = scenes.some((s) => s.shootDay === d1 && s.dayNight === 'NIGHT');
    const hasDawn = scenes.some((s) => s.shootDay === d2 && s.dayNight === 'DAWN');
    if (hasNight && hasDawn) {
      alerts.push({
        id: `turnaround_${d1}_${d2}`,
        severity: 'critical',
        shootDay: d2,
        title: `نقض زمان استراحت بین شب‌کاری و سپیده‌دم (روز ${d1} به ${d2})`,
        detail: `شب‌کاری روز ${d1} بلافاصله به آفیش سپیده‌دم روز ${d2} می‌رسد؛ جابه‌جایی در استریپ‌بورد الزامی است.`,
      });
    }
  }

  // 2. Availability blackouts & pending permits
  for (const block of availabilities) {
    for (const day of block.shootDaysAffected) {
      const matching = scenes.filter((s) => s.shootDay === day);
      if (matching.length === 0) continue;
      if (block.kind === 'blackout') {
        alerts.push({
          id: `blackout_${block.blockId}_${day}`,
          severity: 'critical',
          shootDay: day,
          title: `تداخل تقویم در دسترس نبودن: ${block.entityName}`,
          detail: `${block.entityName} در روز فیلم‌برداری ${day} مسدود است (${block.notes}).`,
        });
      } else if (block.kind === 'permit_pending') {
        alerts.push({
          id: `permit_${block.blockId}_${day}`,
          severity: 'warning',
          shootDay: day,
          title: `مجوز لوکیشن تایید نشده: ${block.entityName}`,
          detail: `برای روز ${day} مجوز نهایی ثبت نشده است (${block.notes}).`,
        });
      }
    }
  }

  // 3. Extras headcount shortfall
  for (const day of days) {
    const requiredExtras = scenes
      .filter((s) => s.shootDay === day)
      .reduce((acc, s) => acc + (s.extrasNeededCount ?? 0), 0);
    if (requiredExtras > 0) {
      const assignedExtras = extras.filter((e) => e.shootDay === day).length;
      if (assignedExtras < requiredExtras) {
        alerts.push({
          id: `extras_short_${day}`,
          severity: 'warning',
          shootDay: day,
          title: `کمبود هنرور ثبت‌شده در روز ${day}`,
          detail: `نیاز صحنه‌های روز ${day} برابر ${requiredExtras} نفر است اما فقط ${assignedExtras} هنرور در لیست هنروران ثبت شده‌اند.`,
        });
      }
    }
  }

  return alerts;
}

export interface FinancialKpis {
  totalPlannedToman: number;
  totalActualToman: number;
  totalHotCostToman: number;
  totalCommittedToman: number;
  packagesTotalToman: number;
  contingencyPlannedToman: number;
  contingencyUsedToman: number;
  contingencyBurnPercent: number;
  costPerEighthToman: number;
}

export function calculateFinancialKpis(
  budgetItems: BudgetItem[],
  packages: DepartmentPackage[],
  scenes: ScheduleScene[]
): FinancialKpis {
  const totalPlannedToman = budgetItems.reduce((a, b) => a + b.plannedToman, 0);
  const totalActualToman = budgetItems.reduce((a, b) => a + b.actualToman, 0);
  const totalHotCostToman = budgetItems.reduce((a, b) => a + b.hotCostToman, 0);
  const totalCommittedToman = totalActualToman + totalHotCostToman;

  const packagesTotalToman = packages.reduce((acc, pkg) => {
    const mult = pkg.billingUnit === 'flat' ? 1 : Math.max(1, pkg.quantityDays);
    return acc + pkg.unitCostToman * mult;
  }, 0);

  const contingencyItems = budgetItems.filter((b) => b.category === 'CONTINGENCY');
  const contingencyPlannedToman = contingencyItems.reduce((a, b) => a + b.plannedToman, 0);
  const contingencyUsedToman = contingencyItems.reduce(
    (a, b) => a + b.actualToman + b.hotCostToman,
    0
  );
  const contingencyBurnPercent =
    contingencyPlannedToman > 0
      ? Math.round((contingencyUsedToman / contingencyPlannedToman) * 100)
      : 0;

  const totalEighths = Math.max(1, scenes.reduce((a, s) => a + s.eighths, 0));
  const costPerEighthToman = Math.round(totalPlannedToman / totalEighths);

  return {
    totalPlannedToman,
    totalActualToman,
    totalHotCostToman,
    totalCommittedToman,
    packagesTotalToman,
    contingencyPlannedToman,
    contingencyUsedToman,
    contingencyBurnPercent,
    costPerEighthToman,
  };
}

// =========================================================================
// L1–L4 RBAC Policy Matrix & Timeline-Connected Task Management Engines
// =========================================================================

export interface RbacMatrixRow {
  collection: string;
  labelFa: string;
  isolationKey: string;
  L1: string;
  L2: string;
  L3: string;
  L4: string;
}

export const RBAC_ACCESS_MATRIX: RbacMatrixRow[] = [
  {
    collection: 'users',
    labelFa: 'حساب‌های کاربری و نقش‌ها',
    isolationKey: 'uid / roleLevel',
    L1: 'مدیریت کامل و تغییر سطح L1–L4',
    L2: 'مشاهده و ویرایش نام خود',
    L3: 'مشاهده و ویرایش نام خود',
    L4: 'مشاهده و ویرایش نام خود',
  },
  {
    collection: 'budgetItems / purchaseOrders',
    labelFa: 'بودجه، هزینه‌های داغ و سفارش خرید',
    isolationKey: 'isL1() انحصاری',
    L1: 'خواندن، ثبت، ویرایش و حذف کامل',
    L2: 'مسدود (صفر دسترسی)',
    L3: 'مسدود (صفر دسترسی)',
    L4: 'مسدود (صفر دسترسی)',
  },
  {
    collection: 'crewPrivate',
    labelFa: 'اطلاعات محرمانه و دستمزد عوامل (PII)',
    isolationKey: 'isL1() یا assignedUid',
    L1: 'مشاهده و ویرایش همه قراردادها',
    L2: 'فقط پرونده شخصی خود',
    L3: 'فقط پرونده شخصی خود',
    L4: 'فقط پرونده شخصی خود',
  },
  {
    collection: 'tasks',
    labelFa: 'تسک‌های تولید و تایم‌لاین فازها',
    isolationKey: 'visibility (l1_only | l1_l2 | l1_l3 | all_crew)',
    L1: 'همه سطوح + تایید نهایی و حذف',
    L2: 'سطوح L1–L2 تا L1–L4 + ساخت و ویرایش',
    L3: 'سطوح L1–L3 و L1–L4 + تیک مراحل',
    L4: 'فقط تسک‌های all_crew + گزارش پیشرفت',
  },
  {
    collection: 'scheduleScenes / callSheets / rsvps',
    labelFa: 'استریپ‌بورد، کال‌شیت و آفیش روزانه',
    isolationKey: 'projectId + parent exists()',
    L1: 'مدیریت کامل سکانس‌ها و انتشار',
    L2: 'جابه‌جایی روزها و انتشار کال‌شیت',
    L3: 'مشاهده + ثبت RSVP حضور خود',
    L4: 'مشاهده + ثبت RSVP حضور خود',
  },
  {
    collection: 'documents / scriptBreakdowns / dailiesReviews',
    labelFa: 'اسناد، بریک‌داون فیلم‌نامه و دیلیز',
    isolationKey: 'visibility == l1_l3',
    L1: 'مدیریت کامل و تایید نهایی',
    L2: 'آپلود، بریک‌داون و بازبینی دپارتمان',
    L3: 'فقط‌خواندنی + کامنت دیلیز / لاین‌اسکریپت',
    L4: 'مسدود (صفر دسترسی)',
  },
  {
    collection: 'automationRules',
    labelFa: 'قوانین اتومیشن دپارتمان‌ها',
    isolationKey: 'visibility == l1_l2',
    L1: 'ساخت، ویرایش، فعال‌سازی و حذف',
    L2: 'مشاهده و تغییر وضعیت فعال/غیرفعال',
    L3: 'مسدود (صفر دسترسی)',
    L4: 'مسدود (صفر دسترسی)',
  },
  {
    collection: 'messages',
    labelFa: 'پیام‌رسان و کانال‌های دپارتمان',
    isolationKey: 'channel RBAC',
    L1: 'همه کانال‌ها (شامل management)',
    L2: 'عمومی + کانال‌های تخصصی دپارتمان',
    L3: 'عمومی + کانال‌های تخصصی دپارتمان',
    L4: 'فقط کانال عمومی (general)',
  },
];

/**
 * Mirrors Firestore /tasks/{taskId} 4-tier RBAC visibility access check.
 */
export function canRoleViewTaskVisibility(
  role: RoleLevel,
  visibility: TaskVisibility
): boolean {
  if (role === 'L1') return true;
  if (role === 'L2') return visibility !== 'l1_only';
  if (role === 'L3') return visibility === 'l1_l3' || visibility === 'all_crew';
  return visibility === 'all_crew';
}

export function canRoleCreateTaskVisibility(
  role: RoleLevel,
  visibility: TaskVisibility
): boolean {
  if (role === 'L1') return true;
  if (role === 'L2') return visibility !== 'l1_only';
  return false;
}

export interface TaskFilterCriteria {
  roleLevel: RoleLevel;
  phase?: 'all' | ProductionPhase;
  department?: 'all' | DepartmentId;
  status?: 'all' | TaskStatus;
  priority?: 'all' | TaskPriority;
  visibility?: 'all' | TaskVisibility;
  sceneId?: 'all' | string;
  onlyMineMemberId?: string | null;
  searchQuery?: string;
}

/**
 * Filters production tasks strictly by RBAC role tier plus multi-dimensional UI filters.
 */
export function filterTasksByRoleAndScope(
  tasks: ProductionTask[],
  criteria: TaskFilterCriteria
): ProductionTask[] {
  const q = (criteria.searchQuery ?? '').trim().toLowerCase();
  const priorityOrder: Record<TaskPriority, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  return tasks
    .filter((task) => {
      if (!canRoleViewTaskVisibility(criteria.roleLevel, task.visibility)) return false;
      if (criteria.phase && criteria.phase !== 'all' && task.phase !== criteria.phase) return false;
      if (criteria.department && criteria.department !== 'all' && task.department !== criteria.department) {
        return false;
      }
      if (criteria.status && criteria.status !== 'all' && task.status !== criteria.status) return false;
      if (criteria.priority && criteria.priority !== 'all' && task.priority !== criteria.priority) {
        return false;
      }
      if (criteria.visibility && criteria.visibility !== 'all' && task.visibility !== criteria.visibility) {
        return false;
      }
      if (criteria.sceneId && criteria.sceneId !== 'all') {
        const matchesId = task.sceneId === criteria.sceneId;
        const matchesNum = task.sceneNumber === criteria.sceneId;
        if (!matchesId && !matchesNum) return false;
      }
      if (criteria.onlyMineMemberId && task.assigneeMemberId !== criteria.onlyMineMemberId) {
        return false;
      }
      if (q) {
        const hay = `${task.title} ${task.description} ${task.assigneeName} ${task.sceneNumber ?? ''} ${task.milestoneTag ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = (a.startDateIso || a.dueDateIso).localeCompare(b.startDateIso || b.dueDateIso);
      if (dateCmp !== 0) return dateCmp;
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
}

export interface TaskTimelineRow {
  task: ProductionTask;
  linkedScene: ScheduleScene | null;
  effectiveStartIso: string;
  effectiveEndIso: string;
  durationDays: number;
  offsetPercent: number;
  widthPercent: number;
  isOverdue: boolean;
  blockedByTitles: string[];
}

export interface TaskTimelineBundle {
  minDateIso: string;
  maxDateIso: string;
  totalSpanDays: number;
  shootDayMarkers: Array<{ shootDay: number; dateIso: string; offsetPercent: number; sceneCount: number }>;
  rows: TaskTimelineRow[];
}

function parseIsoDayMs(iso: string | undefined, fallbackMs: number): number {
  if (!iso) return fallbackMs;
  const parsed = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

function msToIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Connects ProductionTasks (Pre-Production -> Production -> Post-Production) to ScheduleScenes
 * to generate a unified visual Timeline / Gantt projection with dependency blocking checks.
 */
export function buildTaskTimelineRows(
  tasks: ProductionTask[],
  scenes: ScheduleScene[],
  todayIso?: string
): TaskTimelineBundle {
  const dayMs = 86_400_000;
  const fallbackTodayIso = todayIso ?? new Date().toISOString().slice(0, 10);
  const todayMs = parseIsoDayMs(fallbackTodayIso, Date.now());

  const sceneById = new Map<string, ScheduleScene>();
  const sceneByNumber = new Map<string, ScheduleScene>();
  for (const sc of scenes) {
    sceneById.set(sc.sceneId, sc);
    sceneByNumber.set(sc.sceneNumber, sc);
  }

  const taskById = new Map<string, ProductionTask>();
  for (const t of tasks) {
    taskById.set(t.taskId, t);
  }

  const provisional = tasks.map((task) => {
    const linkedScene =
      (task.sceneId ? sceneById.get(task.sceneId) : undefined) ??
      (task.sceneNumber ? sceneByNumber.get(task.sceneNumber) : undefined) ??
      null;

    const endMs = parseIsoDayMs(task.dueDateIso || linkedScene?.shootDateIso, todayMs);
    const defaultStartMs = linkedScene
      ? Math.min(endMs, parseIsoDayMs(linkedScene.shootDateIso, endMs) - 2 * dayMs)
      : endMs - 3 * dayMs;
    const rawStartMs = task.startDateIso
      ? parseIsoDayMs(task.startDateIso, defaultStartMs)
      : defaultStartMs;
    const startMs = Math.min(rawStartMs, endMs);

    const blockedByTitles = (task.dependsOnTaskIds ?? [])
      .map((depId) => taskById.get(depId))
      .filter((dep): dep is ProductionTask => dep !== undefined && dep.status !== 'approved')
      .map((dep) => dep.title);

    const isOverdue = task.status !== 'approved' && endMs < todayMs;

    return {
      task,
      linkedScene,
      startMs,
      endMs,
      blockedByTitles,
      isOverdue,
    };
  });

  // Compute global timeline window spanning both tasks and Stripboard shoot days
  const allTimestamps: number[] = [];
  for (const p of provisional) {
    allTimestamps.push(p.startMs, p.endMs);
  }
  const dayGroups = new Map<number, { dateIso: string; count: number; ms: number }>();
  for (const sc of scenes) {
    const ms = parseIsoDayMs(sc.shootDateIso, todayMs);
    allTimestamps.push(ms);
    const prev = dayGroups.get(sc.shootDay);
    if (!prev) {
      dayGroups.set(sc.shootDay, { dateIso: sc.shootDateIso, count: 1, ms });
    } else {
      prev.count += 1;
    }
  }

  const minMs = allTimestamps.length > 0 ? Math.min(...allTimestamps) - dayMs : todayMs - 3 * dayMs;
  const maxMs = allTimestamps.length > 0 ? Math.max(...allTimestamps) + 2 * dayMs : todayMs + 14 * dayMs;
  const totalSpanDays = Math.max(7, Math.round((maxMs - minMs) / dayMs));

  const shootDayMarkers = Array.from(dayGroups.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([shootDay, meta]) => {
      const offsetPercent = Math.max(
        0,
        Math.min(98, Number((((meta.ms - minMs) / (totalSpanDays * dayMs)) * 100).toFixed(2)))
      );
      return {
        shootDay,
        dateIso: meta.dateIso,
        offsetPercent,
        sceneCount: meta.count,
      };
    });

  const rows: TaskTimelineRow[] = provisional.map((p) => {
    const durationDays = Math.max(1, Math.round((p.endMs - p.startMs) / dayMs) + 1);
    const offsetPercent = Math.max(
      0,
      Math.min(95, Number((((p.startMs - minMs) / (totalSpanDays * dayMs)) * 100).toFixed(2)))
    );
    const rawWidth = (durationDays / totalSpanDays) * 100;
    const widthPercent = Math.max(4, Math.min(100 - offsetPercent, Number(rawWidth.toFixed(2))));

    return {
      task: p.task,
      linkedScene: p.linkedScene,
      effectiveStartIso: msToIsoDate(p.startMs),
      effectiveEndIso: msToIsoDate(p.endMs),
      durationDays,
      offsetPercent,
      widthPercent,
      isOverdue: p.isOverdue,
      blockedByTitles: p.blockedByTitles,
    };
  });

  return {
    minDateIso: msToIsoDate(minMs),
    maxDateIso: msToIsoDate(maxMs),
    totalSpanDays,
    shootDayMarkers,
    rows,
  };
}

export interface SceneMoveTaskCascadeUpdate {
  taskId: string;
  taskTitle: string;
  prevShootDay: number;
  nextShootDay: number;
  prevDueDateIso: string;
  nextDueDateIso: string;
  nextStartDateIso: string;
  dependencyConflictTitles: string[];
}

/**
 * Plans automatic cascading updates for all tasks linked to a ScheduleScene when
 * its shootDay or shootDateIso changes on the Stripboard, and flags any prerequisite
 * dependency whose due date now falls after the moved task's new due date.
 */
export function planSceneMoveTaskCascade(
  scene: Pick<ScheduleScene, 'sceneId' | 'sceneNumber' | 'shootDay' | 'shootDateIso'>,
  nextShootDay: number,
  nextShootDateIso: string,
  allTasks: ProductionTask[]
): SceneMoveTaskCascadeUpdate[] {
  const dayMs = 86_400_000;
  const oldSceneMs = parseIsoDayMs(scene.shootDateIso, Date.now());
  const newSceneMs = parseIsoDayMs(nextShootDateIso, oldSceneMs);
  const deltaDays = Math.round((newSceneMs - oldSceneMs) / dayMs);

  const taskById = new Map<string, ProductionTask>();
  for (const t of allTasks) taskById.set(t.taskId, t);

  const linkedTasks = allTasks.filter(
    (t) =>
      t.status !== 'approved' &&
      ((t.sceneId && t.sceneId === scene.sceneId) ||
        (!t.sceneId && t.sceneNumber && t.sceneNumber === scene.sceneNumber))
  );

  return linkedTasks.map((task) => {
    const prevDueMs = parseIsoDayMs(task.dueDateIso, oldSceneMs);
    const prevStartMs = parseIsoDayMs(task.startDateIso || task.dueDateIso, prevDueMs - 2 * dayMs);
    const spanMs = Math.max(0, prevDueMs - prevStartMs);

    const nextDueMs = deltaDays !== 0 ? prevDueMs + deltaDays * dayMs : newSceneMs;
    const nextStartMs = nextDueMs - spanMs;
    const nextDueDateIso = msToIsoDate(nextDueMs);
    const nextStartDateIso = msToIsoDate(nextStartMs);

    const dependencyConflictTitles = (task.dependsOnTaskIds ?? [])
      .map((depId) => taskById.get(depId))
      .filter((dep): dep is ProductionTask => {
        if (!dep || dep.status === 'approved') return false;
        const depDueMs = parseIsoDayMs(dep.dueDateIso, nextDueMs);
        return depDueMs > nextDueMs;
      })
      .map((dep) => dep.title);

    return {
      taskId: task.taskId,
      taskTitle: task.title,
      prevShootDay: task.shootDay ?? scene.shootDay,
      nextShootDay,
      prevDueDateIso: task.dueDateIso,
      nextDueDateIso,
      nextStartDateIso,
      dependencyConflictTitles,
    };
  });
}

export type SceneStatusKey = ScheduleScene['status'];

export interface SceneStatusSlice {
  status: SceneStatusKey;
  label: string;
  count: number;
  eighths: number;
  percent: number;
  eighthsPercent: number;
}

export interface SceneStatusBreakdown {
  totalScenes: number;
  totalEighths: number;
  wrappedScenes: number;
  wrappedEighths: number;
  completionPercent: number;
  eighthsCompletionPercent: number;
  items: SceneStatusSlice[];
  activeItems: SceneStatusSlice[];
}

const SCENE_STATUS_ORDER: Array<{ status: SceneStatusKey; label: string }> = [
  { status: 'wrapped', label: 'فیلم‌برداری شد' },
  { status: 'in_progress', label: 'در حال اجرا' },
  { status: 'scheduled', label: 'برنامه‌ریزی شده' },
  { status: 'delayed', label: 'دارای تاخیر' },
];

export function computeSceneStatusBreakdown(scenes: ScheduleScene[]): SceneStatusBreakdown {
  const counts: Record<SceneStatusKey, number> = {
    wrapped: 0,
    in_progress: 0,
    scheduled: 0,
    delayed: 0,
  };
  const eighthsByStatus: Record<SceneStatusKey, number> = {
    wrapped: 0,
    in_progress: 0,
    scheduled: 0,
    delayed: 0,
  };

  let totalEighths = 0;
  for (const scene of scenes) {
    const key: SceneStatusKey =
      scene.status in counts ? scene.status : 'scheduled';
    counts[key] += 1;
    const safeEighths = Number.isFinite(scene.eighths) && scene.eighths > 0 ? scene.eighths : 0;
    eighthsByStatus[key] += safeEighths;
    totalEighths += safeEighths;
  }

  const totalScenes = scenes.length;
  const wrappedScenes = counts.wrapped;
  const wrappedEighths = eighthsByStatus.wrapped;

  const items: SceneStatusSlice[] = SCENE_STATUS_ORDER.map(({ status, label }) => ({
    status,
    label,
    count: counts[status],
    eighths: eighthsByStatus[status],
    percent: totalScenes > 0 ? Math.round((counts[status] / totalScenes) * 100) : 0,
    eighthsPercent: totalEighths > 0 ? Math.round((eighthsByStatus[status] / totalEighths) * 100) : 0,
  }));

  return {
    totalScenes,
    totalEighths,
    wrappedScenes,
    wrappedEighths,
    completionPercent: totalScenes > 0 ? Math.round((wrappedScenes / totalScenes) * 100) : 0,
    eighthsCompletionPercent: totalEighths > 0 ? Math.round((wrappedEighths / totalEighths) * 100) : 0,
    items,
    activeItems: items.filter((item) => item.count > 0),
  };
}

