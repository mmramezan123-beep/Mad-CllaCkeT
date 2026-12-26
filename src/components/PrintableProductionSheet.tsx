import React, { useMemo } from 'react';
import {
  BREAKDOWN_CATEGORY_META,
  BreakdownCategory,
  BudgetItem,
  CallSheet,
  CallSheetRsvp,
  ClacketProject,
  ContinuityTake,
  DailyReport,
  DEPARTMENT_LABELS,
  DepartmentId,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUS_LABELS,
  EquipmentItem,
  PHASE_LABELS,
  ProductionTask,
  ScheduleScene,
  ScriptBreakdown,
  StoryboardShot,
  TASK_STATUS_LABELS,
  TASK_VISIBILITY_META,
} from '../types/clacket';
import { computeDoodMatrix } from '../domain/productionEngines';
import {
  formatJalaliDate,
  formatJalaliShort,
  formatScriptEighths,
  formatToman,
  toPersianDigits,
} from '../utils/jalali';

export type PrintableSheetKind =
  | 'callsheet'
  | 'dpr'
  | 'dood'
  | 'continuity'
  | 'shotlist'
  | 'equipment'
  | 'budget'
  | 'tasks'
  | 'breakdown';

interface PrintableProductionSheetProps {
  kind: PrintableSheetKind | null;
  project: ClacketProject | null;
  callSheet: CallSheet | null;
  rsvps: CallSheetRsvp[];
  scenes: ScheduleScene[];
  dailyReports: DailyReport[];
  selectedDpr?: DailyReport | null;
  breakdowns: ScriptBreakdown[];
  continuityTakes: ContinuityTake[];
  continuityDay?: number;
  storyboardShots?: StoryboardShot[];
  equipmentItems?: EquipmentItem[];
  budgetItems?: BudgetItem[];
  tasks?: ProductionTask[];
}

const ALL_CATEGORIES = Object.keys(BREAKDOWN_CATEGORY_META) as BreakdownCategory[];

export const PrintableProductionSheet: React.FC<PrintableProductionSheetProps> = ({
  kind,
  project,
  callSheet,
  rsvps,
  scenes,
  dailyReports,
  selectedDpr,
  breakdowns,
  continuityTakes,
  continuityDay,
  storyboardShots = [],
  equipmentItems = [],
  budgetItems = [],
  tasks = [],
}) => {
  const dood = useMemo(
    () =>
      computeDoodMatrix(scenes, breakdowns, {
        categories: ['cast', 'vehicles'],
      }),
    [scenes, breakdowns]
  );

  if (!kind) return null;

  const projectTitle = project?.title ?? 'سایه‌های نوفل‌لوشاتو';
  const directorName = project?.directorName ?? 'امیرحسین مرادی';
  const printDate = formatJalaliDate(new Date(), 'long');

  const syncedScenes = callSheet
    ? scenes.filter(
        (s) => callSheet.sceneIds.includes(s.sceneId) || s.shootDay === callSheet.shootDay
      )
    : [];

  const targetDay = continuityDay ?? callSheet?.shootDay ?? scenes[0]?.shootDay ?? 12;
  const dayTakes = continuityTakes.filter((t) => t.shootDay === targetDay);
  const reportsToPrint = selectedDpr ? [selectedDpr] : dailyReports;

  const sheetTitle =
    kind === 'callsheet'
      ? `کال‌شیت و آفیش روز ${toPersianDigits(callSheet?.shootDay ?? 12)}`
      : kind === 'dpr'
      ? selectedDpr
        ? `گزارش روزانه تولید (DPR) — روز ${toPersianDigits(selectedDpr.shootDay)}`
        : 'گزارش‌های روزانه تولید (Daily Production Reports)'
      : kind === 'dood'
      ? 'جدول روز-بازیگر و تجهیزات (DOOD Matrix)'
      : kind === 'shotlist'
      ? 'دکوپاژ و شات‌لیست رسمی کارگردانی (Shot List)'
      : kind === 'equipment'
      ? 'فهرست تجهیزات فنی و کرایه صحنه (Equipment Manifest)'
      : kind === 'budget'
      ? 'خلاصه بودجه ATL/BTL و هزینه داغ (Budget & Hot Cost Summary)'
      : kind === 'tasks'
      ? 'جدول زمان‌بندی وظایف تولید (Tasks & Timeline Schedule)'
      : kind === 'breakdown'
      ? 'برگه تجزیه عناصر فیلم‌نامه به تفکیک سکانس (Script Breakdown Sheet)'
      : `برگه کلاکت و تداوم منشی صحنه — روز ${toPersianDigits(targetDay)}`;

  return (
    <div dir="rtl" className="print-only-sheet p-2 text-slate-900">
      {/* Official Cinema Production Header */}
      <div className="mb-4 flex items-start justify-between border-b-2 border-slate-900 pb-3">
        <div>
          <div className="text-[10px] font-bold tracking-wide text-slate-600">
            سیستم یکپارچه مدیریت تولید فیلم و سریال «کلاکت»
          </div>
          <h1 className="mt-1 text-lg font-black text-slate-950">{projectTitle}</h1>
          <div className="mt-0.5 text-xs font-semibold text-slate-700">{sheetTitle}</div>
        </div>
        <div className="text-left text-[11px] leading-5 text-slate-700">
          <div>
            <strong>کارگردان:</strong> {directorName}
          </div>
          <div>
            <strong>تاریخ چاپ:</strong> {printDate}
          </div>
        </div>
      </div>

      {/* 1. CALL SHEET */}
      {kind === 'callsheet' && callSheet && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2 rounded border border-slate-300 p-2.5 text-[11px]">
            <div>
              <div className="text-slate-500">آفیش عمومی</div>
              <div className="font-mono text-sm font-black">{callSheet.generalCallTime}</div>
            </div>
            <div>
              <div className="text-slate-500">تاریخ فیلم‌برداری</div>
              <div className="font-bold">{formatJalaliDate(callSheet.dateIso, 'long')}</div>
            </div>
            <div>
              <div className="text-slate-500">طلوع / غروب</div>
              <div className="font-mono font-bold">
                {callSheet.sunrise} / {callSheet.sunset}
              </div>
            </div>
            <div>
              <div className="text-slate-500">وضعیت آب‌وهوا</div>
              <div className="font-bold">{callSheet.weatherSummary}</div>
            </div>
          </div>

          <div className="rounded border border-slate-300 p-2 text-[11px] space-y-1">
            <div>
              <strong>لوکیشن و آدرس:</strong> {callSheet.locationAddress || callSheet.location}
            </div>
            {callSheet.nearestHospital && (
              <div>
                <strong>نزدیک‌ترین بیمارستان:</strong> {callSheet.nearestHospital}
              </div>
            )}
            {callSheet.parkingNotes && (
              <div>
                <strong>پارکینگ و محل ون‌ها:</strong> {callSheet.parkingNotes}
              </div>
            )}
            <div>
              <strong>تذکرات ایمنی و فنی:</strong> {callSheet.safetyNotes}
            </div>
          </div>

          <div>
            <h2 className="mb-1.5 text-xs font-black">سکانس‌های برنامه‌ریزی‌شده امروز</h2>
            <table>
              <thead>
                <tr className="bg-slate-100 text-[10px]">
                  <th>شماره سکانس</th>
                  <th>عنوان سکانس</th>
                  <th>داخلی/خارجی</th>
                  <th>زمان</th>
                  <th>حجم</th>
                  <th>لوکیشن</th>
                </tr>
              </thead>
              <tbody className="text-[11px]">
                {syncedScenes.map((sc) => (
                  <tr key={sc.sceneId}>
                    <td className="font-mono font-bold">{toPersianDigits(sc.sceneNumber)}</td>
                    <td>{sc.title}</td>
                    <td>{sc.intExt}</td>
                    <td>{sc.dayNight}</td>
                    <td className="font-mono">{formatScriptEighths(sc.eighths)}</td>
                    <td>{sc.location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="mb-1.5 text-xs font-black">ساعت حضور دپارتمان‌ها</h2>
            <table>
              <thead>
                <tr className="bg-slate-100 text-[10px]">
                  <th>دپارتمان</th>
                  <th>ساعت حضور (Call Time)</th>
                </tr>
              </thead>
              <tbody className="text-[11px]">
                {Object.entries(callSheet.deptCallTimes).map(([dept, time]) => (
                  <tr key={dept}>
                    <td>{DEPARTMENT_LABELS[dept as DepartmentId] ?? dept}</td>
                    <td className="font-mono font-bold">{time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="mb-1.5 text-xs font-black">
              وضعیت تایید آفیش عوامل ({toPersianDigits(rsvps.filter((r) => r.confirmed).length)} از{' '}
              {toPersianDigits(rsvps.length)} نفر)
            </h2>
            <table>
              <thead>
                <tr className="bg-slate-100 text-[10px]">
                  <th>نام عامل</th>
                  <th>سطح</th>
                  <th>دپارتمان</th>
                  <th>تاییدیه دریافت</th>
                </tr>
              </thead>
              <tbody className="text-[10px]">
                {rsvps.map((r) => (
                  <tr key={r.memberId}>
                    <td>{r.crewName}</td>
                    <td className="font-mono">{r.roleLevel}</td>
                    <td>{DEPARTMENT_LABELS[r.department]}</td>
                    <td>{r.confirmed ? 'تایید شده' : 'در انتظار تایید'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. DAILY PRODUCTION REPORT (DPR) */}
      {kind === 'dpr' && (
        <div className="space-y-4">
          <table>
            <thead>
              <tr className="bg-slate-100 text-[10px]">
                <th>روز</th>
                <th>تاریخ</th>
                <th>برنامه</th>
                <th>ضبط‌شده</th>
                <th>پلان</th>
                <th>Wrap</th>
                <th>تاخیر</th>
                <th>رول دوربین/صدا</th>
                <th>توضیحات و ایمنی</th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {reportsToPrint.map((rep) => (
                <tr key={rep.reportId}>
                  <td className="font-mono font-bold">{toPersianDigits(rep.shootDay)}</td>
                  <td>{formatJalaliShort(rep.dateIso)}</td>
                  <td className="font-mono">{formatScriptEighths(rep.plannedEighths)}</td>
                  <td className="font-mono font-bold">{formatScriptEighths(rep.shotEighths)}</td>
                  <td className="font-mono">
                    {toPersianDigits(rep.completedSetups)}/{toPersianDigits(rep.plannedSetups)}
                  </td>
                  <td className="font-mono">{rep.wrapTime}</td>
                  <td className="font-mono">{toPersianDigits(rep.delayMinutes)}m</td>
                  <td className="font-mono">
                    {rep.cameraRollsSummary || '—'} / {rep.soundRollsSummary || '—'}
                  </td>
                  <td>
                    {rep.sceneNotes}
                    {rep.safetyLog ? ` | ایمنی: ${rep.safetyLog}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. DOOD MATRIX */}
      {kind === 'dood' && (
        <div className="space-y-3">
          <div className="text-[11px] text-slate-700">
            کل عناصر: {toPersianDigits(dood.rows.length)} · مجموع روزهای کاری:{' '}
            {toPersianDigits(dood.totalWorkUnits)} · مجموع روزهای توقف (Hold):{' '}
            {toPersianDigits(dood.totalHoldDays)}
          </div>
          <table>
            <thead>
              <tr className="bg-slate-100 text-[10px]">
                <th>نام بازیگر / عنصر</th>
                <th>دسته</th>
                {dood.shootDays.map((d) => (
                  <th key={d.shootDay} className="text-center">
                    روز {toPersianDigits(d.shootDay)}
                  </th>
                ))}
                <th className="text-center">W</th>
                <th className="text-center">H</th>
                <th className="text-center">کل</th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {dood.rows.map((row) => (
                <tr key={`${row.category}::${row.elementName}`}>
                  <td className="font-bold">{row.elementName}</td>
                  <td>
                    {ALL_CATEGORIES.includes(row.category)
                      ? BREAKDOWN_CATEGORY_META[row.category].label
                      : row.category}
                  </td>
                  {row.cells.map((c) => (
                    <td key={c.shootDay} className="text-center font-mono font-bold">
                      {c.code || '—'}
                    </td>
                  ))}
                  <td className="text-center font-mono font-bold">{toPersianDigits(row.workDays)}</td>
                  <td className="text-center font-mono font-bold">{toPersianDigits(row.holdDays)}</td>
                  <td className="text-center font-mono">{toPersianDigits(row.totalSpanDays)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. CONTINUITY & DIGITAL SLATE */}
      {kind === 'continuity' && (
        <div className="space-y-3">
          <div className="text-[11px] text-slate-700">
            مجموع برداشت‌های روز {toPersianDigits(targetDay)}: {toPersianDigits(dayTakes.length)} ·
            برداشت‌های برگزیده (Circle Takes):{' '}
            {toPersianDigits(dayTakes.filter((t) => t.isCircleTake).length)}
          </div>
          <table>
            <thead>
              <tr className="bg-slate-100 text-[10px]">
                <th>سکانس/پلان/برداشت</th>
                <th>رول دوربین/صدا</th>
                <th>لنز و دوربین</th>
                <th>مدت</th>
                <th>وضعیت</th>
                <th>خط نگاه و یادداشت تداوم</th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {dayTakes.map((tk) => (
                <tr key={tk.takeId}>
                  <td className="font-mono font-bold">
                    SC {tk.sceneNumber} / {tk.shotNumber} / T{tk.takeNumber}
                    {tk.isCircleTake ? ' ★' : ''}
                  </td>
                  <td className="font-mono">
                    {tk.cameraRoll} · {tk.soundRoll}
                  </td>
                  <td className="font-mono">{tk.lensSpec}</td>
                  <td className="font-mono">{toPersianDigits(tk.durationSec)}s</td>
                  <td>{tk.isCircleTake ? 'Circle Take' : tk.status}</td>
                  <td>
                    {tk.eyeline ? `[${tk.eyeline}] ` : ''}
                    {tk.continuityNotes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. STORYBOARD SHOTLIST */}
      {kind === 'shotlist' && (
        <div className="space-y-3">
          <div className="text-[11px] text-slate-700">
            مجموع پلان‌های دکوپاژ شده: {toPersianDigits(storyboardShots.length)} پلان
          </div>
          <table>
            <thead>
              <tr className="bg-slate-100 text-[10px]">
                <th>سکانس / پلان</th>
                <th>عنوان پلان</th>
                <th>نوع نما</th>
                <th>لنز / دیافراگم</th>
                <th>حرکت دوربین</th>
                <th>یادداشت کارگردانی</th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {storyboardShots.map((sh) => (
                <tr key={sh.shotId}>
                  <td className="font-mono font-bold">
                    SC {sh.sceneNumber} / {sh.shotNumber}
                  </td>
                  <td className="font-bold">{sh.title}</td>
                  <td>{sh.shotSize}</td>
                  <td className="font-mono">
                    {sh.focalLengthMm}mm · T{sh.tStop}
                  </td>
                  <td>{sh.cameraMovement}</td>
                  <td>{sh.directorNotes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. EQUIPMENT RENTAL MANIFEST */}
      {kind === 'equipment' && (
        <div className="space-y-3">
          <div className="text-[11px] text-slate-700">
            تعداد کل اقلام تجهیزاتی: {toPersianDigits(equipmentItems.length)} قلم
          </div>
          <table>
            <thead>
              <tr className="bg-slate-100 text-[10px]">
                <th>نام تجهیز</th>
                <th>دسته</th>
                <th>سریال</th>
                <th>تامین‌کننده</th>
                <th>تعداد</th>
                <th>روزهای رزرو</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {equipmentItems.map((item) => (
                <tr key={item.equipmentId}>
                  <td className="font-bold">{item.name}</td>
                  <td>{EQUIPMENT_CATEGORY_LABELS[item.category]}</td>
                  <td className="font-mono">{item.serialNumber || '—'}</td>
                  <td>{item.vendorName}</td>
                  <td className="font-mono">{toPersianDigits(item.quantity)}</td>
                  <td className="font-mono">{item.assignedShootDays.join(', ')}</td>
                  <td>{EQUIPMENT_STATUS_LABELS[item.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 7. BUDGET & HOT COST SUMMARY (L1) */}
      {kind === 'budget' && (
        <div className="space-y-3">
          {(() => {
            const totalPlanned = budgetItems.reduce((s, i) => s + i.plannedToman, 0);
            const totalActual = budgetItems.reduce((s, i) => s + i.actualToman, 0);
            const totalHot = budgetItems.reduce((s, i) => s + i.hotCostToman, 0);
            const totalVar = totalActual + totalHot - totalPlanned;
            return (
              <>
                <div className="grid grid-cols-4 gap-2 rounded border border-slate-300 p-2.5 text-[11px]">
                  <div>
                    <div className="text-slate-500">مصوب کل</div>
                    <div className="font-mono font-black">{formatToman(totalPlanned, true)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">پرداختی واقعی</div>
                    <div className="font-mono font-bold">{formatToman(totalActual, true)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">هزینه داغ (Hot Cost)</div>
                    <div className="font-mono font-bold">{formatToman(totalHot, true)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">انحراف پیش‌بینی‌شده</div>
                    <div className="font-mono font-black">
                      {totalVar > 0 ? '+' : ''}
                      {formatToman(totalVar, true)}
                    </div>
                  </div>
                </div>
                <table>
                  <thead>
                    <tr className="bg-slate-100 text-[10px]">
                      <th>کد حساب</th>
                      <th>شرح ردیف</th>
                      <th>دسته / دپارتمان</th>
                      <th>مصوب (تومان)</th>
                      <th>واقعی (تومان)</th>
                      <th>هزینه داغ</th>
                      <th>جمع تعهد</th>
                    </tr>
                  </thead>
                  <tbody className="text-[10px]">
                    {budgetItems.map((b) => (
                      <tr key={b.itemId}>
                        <td className="font-mono font-bold">{b.accountCode}</td>
                        <td>
                          <div className="font-bold">{b.title}</div>
                          {b.notes && <div className="text-[9px] text-slate-600">{b.notes}</div>}
                        </td>
                        <td>
                          {b.category} · {DEPARTMENT_LABELS[b.department]}
                        </td>
                        <td className="font-mono">{formatToman(b.plannedToman, true)}</td>
                        <td className="font-mono">{formatToman(b.actualToman, true)}</td>
                        <td className="font-mono">{formatToman(b.hotCostToman, true)}</td>
                        <td className="font-mono font-bold">
                          {formatToman(b.actualToman + b.hotCostToman, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            );
          })()}
        </div>
      )}

      {/* 8. TASKS & TIMELINE SCHEDULE */}
      {kind === 'tasks' && (
        <div className="space-y-3">
          <div className="text-[11px] text-slate-700">
            مجموع وظایف ثبت‌شده: {toPersianDigits(tasks.length)} تسک · تکمیل‌شده:{' '}
            {toPersianDigits(tasks.filter((t) => t.status === 'approved').length)}
          </div>
          <table>
            <thead>
              <tr className="bg-slate-100 text-[10px]">
                <th>عنوان تسک</th>
                <th>فاز / دپارتمان</th>
                <th>سکانس / روز</th>
                <th>مسئول</th>
                <th>سطح دسترسی</th>
                <th>سررسید</th>
                <th>پیشرفت</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody className="text-[10px]">
              {tasks.map((t) => (
                <tr key={t.taskId}>
                  <td className="font-bold">{t.title}</td>
                  <td>
                    {PHASE_LABELS[t.phase]} · {DEPARTMENT_LABELS[t.department]}
                  </td>
                  <td className="font-mono">
                    {t.sceneNumber ? `SC ${t.sceneNumber}` : '—'}
                    {t.shootDay ? ` / روز ${toPersianDigits(t.shootDay)}` : ''}
                  </td>
                  <td>{t.assigneeName}</td>
                  <td>{TASK_VISIBILITY_META[t.visibility]?.shortLabel ?? t.visibility}</td>
                  <td>{formatJalaliShort(t.dueDateIso)}</td>
                  <td className="font-mono font-bold">{toPersianDigits(t.progressPercent)}٪</td>
                  <td>{TASK_STATUS_LABELS[t.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 9. SCRIPT BREAKDOWN SHEET */}
      {kind === 'breakdown' && (
        <div className="space-y-4">
          <div className="text-[11px] text-slate-700">
            تعداد سکانس‌های تجزیه‌شده: {toPersianDigits(breakdowns.length)} سکانس
          </div>
          {breakdowns.map((bd) => (
            <div key={bd.breakdownId} className="rounded border border-slate-300 p-2.5 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1 text-xs font-black">
                <span>
                  سکانس {toPersianDigits(bd.sceneNumber)} — {bd.sceneTitle}
                </span>
                <span className="font-mono text-[10px] font-normal text-slate-600">
                  {bd.version} · {toPersianDigits(bd.elements.length)} عنصر
                </span>
              </div>
              <table>
                <thead>
                  <tr className="bg-slate-100 text-[10px]">
                    <th>دسته‌بندی</th>
                    <th>نام عنصر تولیدی</th>
                    <th>تعداد</th>
                    <th>دپارتمان مسئول</th>
                    <th>توضیحات</th>
                  </tr>
                </thead>
                <tbody className="text-[10px]">
                  {bd.elements.map((el) => (
                    <tr key={el.id}>
                      <td className="font-bold">
                        {BREAKDOWN_CATEGORY_META[el.category]?.label ?? el.category}
                      </td>
                      <td>{el.name}</td>
                      <td className="font-mono">{toPersianDigits(el.quantity)}</td>
                      <td>{DEPARTMENT_LABELS[el.department]}</td>
                      <td>{el.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
