import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  Coins,
  Filter,
  Info,
  Printer,
  Users,
  X,
} from 'lucide-react';
import {
  BREAKDOWN_CATEGORY_META,
  BreakdownCategory,
  DoodCell,
  DoodCode,
  RoleLevel,
  ScheduleScene,
  ScriptBreakdown,
} from '../types/clacket';
import { computeDoodMatrix } from '../domain/productionEngines';
import { formatJalaliShort, formatToman, toPersianDigits } from '../utils/jalali';

interface DoodMatrixViewProps {
  roleLevel: RoleLevel;
  scenes: ScheduleScene[];
  breakdowns: ScriptBreakdown[];
  onPrintDood: () => void;
}

const ALL_BREAKDOWN_CATEGORIES = Object.keys(BREAKDOWN_CATEGORY_META) as BreakdownCategory[];

const CODE_STYLES: Record<DoodCode, { bg: string; text: string; label: string }> = {
  '': { bg: 'bg-transparent', text: 'text-studio-muted/30', label: 'آزاد' },
  S: { bg: 'bg-emerald-500/20 border-emerald-500/40', text: 'text-emerald-300', label: 'شروع (Start)' },
  W: { bg: 'bg-sky-500/20 border-sky-500/40', text: 'text-sky-300', label: 'کار (Work)' },
  H: { bg: 'bg-amber-500/20 border-amber-500/45', text: 'text-amber-300', label: 'توقف با هزینه (Hold)' },
  D: { bg: 'bg-slate-500/20 border-slate-500/40', text: 'text-slate-300', label: 'ترخیص موقت (Drop)' },
  P: { bg: 'bg-teal-500/20 border-teal-500/40', text: 'text-teal-300', label: 'بازگشت (Pick-up)' },
  F: { bg: 'bg-rose-500/20 border-rose-500/40', text: 'text-rose-300', label: 'پایان (Finish)' },
  SW: { bg: 'bg-emerald-500/25 border-emerald-500/50', text: 'text-emerald-200', label: 'شروع + کار (SW)' },
  WF: { bg: 'bg-indigo-500/25 border-indigo-500/50', text: 'text-indigo-200', label: 'کار + پایان (WF)' },
  SWF: { bg: 'bg-violet-500/25 border-violet-500/50', text: 'text-violet-200', label: 'تک‌روزه (SWF)' },
};

export function DoodMatrixView({
  roleLevel,
  scenes,
  breakdowns,
  onPrintDood,
}: DoodMatrixViewProps) {
  const isL1 = roleLevel === 'L1';
  const [categoryFilter, setCategoryFilter] = useState<BreakdownCategory | 'all'>('cast');
  const [holdRateToman, setHoldRateToman] = useState<number>(18_000_000);
  const [selectedCell, setSelectedCell] = useState<{
    elementName: string;
    cell: DoodCell;
  } | null>(null);

  const dood = useMemo(
    () =>
      computeDoodMatrix(scenes, breakdowns, {
        categories: categoryFilter === 'all' ? ALL_BREAKDOWN_CATEGORIES : [categoryFilter],
        defaultHoldDailyRateToman: holdRateToman,
      }),
    [scenes, breakdowns, categoryFilter, holdRateToman]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-studio-border bg-studio-surface/90 p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]">
            <CalendarRange className="h-3.5 w-3.5" />
            جدول روز-بازیگر · DOOD (Day Out of Days)
          </span>
          <h2 className="mt-2 text-lg font-black text-studio-text">
            ماتریس زنده حضور بازیگران، خودروها و محاسبه روزهای توقف (Hold Days)
          </h2>
          <p className="mt-1 text-xs text-studio-muted">
            به‌صورت لحظه‌ای از ترکیب تگ‌های تجزیه فیلم‌نامه و روزهای فیلم‌برداری Stripboard ساخته می‌شود.
          </p>
        </div>

        <button
          type="button"
          onClick={onPrintDood}
          className="inline-flex items-center gap-2 rounded-xl border border-studio-border bg-studio-elevated px-4 py-2 text-xs font-bold text-studio-text transition hover:border-[var(--accent)]/60"
        >
          <Printer className="h-4 w-4 text-[var(--accent)]" />
          <span>چاپ / خروجی PDF جدول DOOD</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-studio-border bg-studio-surface/90 p-4">
          <div className="flex items-center justify-between text-xs text-studio-muted">
            <span>تعداد عناصر ردیابی‌شده</span>
            <Users className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="mt-2 text-2xl font-black text-studio-text">
            {toPersianDigits(dood.rows.length)}
          </div>
          <div className="mt-1 text-[11px] text-studio-muted">
            در بازه {toPersianDigits(dood.shootDays.length)} روز فیلم‌برداری
          </div>
        </div>

        <div className="rounded-2xl border border-studio-border bg-studio-surface/90 p-4">
          <div className="text-xs text-studio-muted">مجموع روزهای کاری (Work)</div>
          <div className="mt-2 text-2xl font-black text-sky-400">
            {toPersianDigits(dood.totalWorkUnits)} روز
          </div>
          <div className="mt-1 text-[11px] text-studio-muted">حضور فعال سرصحنه</div>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="text-xs text-amber-400">مجموع روزهای توقف (Hold Days)</div>
          <div className="mt-2 text-2xl font-black text-amber-400">
            {toPersianDigits(dood.totalHoldDays)} روز
          </div>
          <div className="mt-1 text-[11px] text-studio-muted">
            فاصله خالی ۱ تا ۳ روزه بین روز شروع تا پایان هر بازیگر
          </div>
        </div>

        {isL1 ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
            <div className="flex items-center justify-between text-xs text-rose-400">
              <span>برآورد هزینه روزهای توقف (L1)</span>
              <Coins className="h-4 w-4 text-rose-400" />
            </div>
            <div className="mt-2 text-lg font-black text-rose-400">
              {formatToman(dood.totalHoldCostToman)}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-studio-muted">
              <span>نرخ روز توقف:</span>
              <input
                type="number"
                step={500_000}
                min={0}
                value={holdRateToman}
                onChange={(e) => setHoldRateToman(Math.max(0, Number(e.target.value) || 0))}
                className="w-28 rounded-md border border-studio-border bg-studio-bg px-1.5 py-0.5 font-mono text-[10px] text-studio-text"
              />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-studio-border bg-studio-surface/90 p-4">
            <div className="text-xs text-studio-muted">وضعیت همگام‌سازی</div>
            <div className="mt-2 text-base font-black text-emerald-400">متصل به Stripboard</div>
            <div className="mt-1 text-[11px] text-studio-muted">
              ارقام مالی توقف فقط برای مدیران L1 نمایش داده می‌شود
            </div>
          </div>
        )}
      </div>

      {/* Filters & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-studio-border bg-studio-surface/90 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-semibold text-studio-muted">
            <Filter className="h-3.5 w-3.5" />
            فیلتر دسته:
          </span>
          {(
            [
              { id: 'cast', label: 'بازیگران اصلی' },
              { id: 'vehicles', label: 'خودرو و نقلیه' },
              { id: 'stunts', label: 'بدلکاری و ایمنی' },
              { id: 'vfx', label: 'جلوه‌های ویژه' },
              { id: 'all', label: 'همه عناصر' },
            ] as Array<{ id: BreakdownCategory | 'all'; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategoryFilter(item.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                categoryFilter === item.id
                  ? 'bg-[var(--accent)] text-[var(--cl-accent-ink)]'
                  : 'border border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          {(['SW', 'W', 'H', 'D', 'P', 'WF', 'SWF'] as DoodCode[]).map((code) => (
            <span
              key={code}
              className={`rounded-md border px-2 py-0.5 font-mono font-bold ${CODE_STYLES[code].bg} ${CODE_STYLES[code].text}`}
            >
              {code}: {CODE_STYLES[code].label}
            </span>
          ))}
        </div>
      </div>

      {/* Sticky DOOD Matrix Table */}
      <div className="overflow-hidden rounded-2xl border border-studio-border bg-studio-surface/90">
        {dood.rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-studio-muted">
            برای این فیلتر عنصری در تجزیه فیلم‌نامه یافت نشد. در بخش «تجزیه فیلم‌نامه» عناصر سکانس‌ها را برچسب بزنید.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-studio-border bg-studio-elevated/70">
                  <th className="sticky right-0 z-10 min-w-[200px] border-l border-studio-border bg-studio-elevated px-4 py-3 font-black text-studio-text">
                    نام بازیگر / عنصر
                  </th>
                  {dood.shootDays.map((dayInfo) => (
                    <th
                      key={dayInfo.shootDay}
                      className="min-w-[74px] border-l border-studio-border/50 px-2 py-2.5 text-center"
                    >
                      <div className="font-mono font-black text-studio-text">
                        روز {toPersianDigits(dayInfo.shootDay)}
                      </div>
                      {dayInfo.dateIso && (
                        <div className="mt-0.5 text-[10px] font-normal text-studio-muted">
                          {formatJalaliShort(dayInfo.dateIso)}
                        </div>
                      )}
                    </th>
                  ))}
                  <th className="border-l border-studio-border bg-studio-elevated/90 px-3 py-2.5 text-center font-bold text-sky-400">
                    کار (W)
                  </th>
                  <th className="border-l border-studio-border bg-studio-elevated/90 px-3 py-2.5 text-center font-bold text-amber-400">
                    توقف (H)
                  </th>
                  <th className="bg-studio-elevated/90 px-3 py-2.5 text-center font-bold text-studio-muted">
                    بازه کل
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-studio-border/60">
                {dood.rows.map((row) => {
                  const catMeta = BREAKDOWN_CATEGORY_META[row.category];
                  return (
                    <tr
                      key={`${row.category}::${row.elementName}`}
                      className="hover:bg-studio-elevated/30"
                    >
                      <td className="sticky right-0 z-10 border-l border-studio-border bg-studio-surface px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: catMeta.dotColor }}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-bold text-studio-text">
                              {row.elementName}
                            </div>
                            <div className="text-[10px] text-studio-muted">{catMeta.label}</div>
                          </div>
                        </div>
                      </td>

                      {row.cells.map((cell) => {
                        const st = CODE_STYLES[cell.code];
                        return (
                          <td
                            key={cell.shootDay}
                            className="border-l border-studio-border/40 p-1.5 text-center"
                          >
                            {cell.code ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedCell({ elementName: row.elementName, cell })
                                }
                                className={`w-full rounded-lg border py-1.5 font-mono text-[11px] font-black transition hover:scale-105 ${st.bg} ${st.text}`}
                                title={
                                  cell.sceneNumbers.length > 0
                                    ? `سکانس‌ها: ${cell.sceneNumbers.join('، ')}`
                                    : st.label
                                }
                              >
                                {cell.code}
                              </button>
                            ) : (
                              <span className="text-studio-muted/25">—</span>
                            )}
                          </td>
                        );
                      })}

                      <td className="border-l border-studio-border/50 px-3 py-2.5 text-center font-mono font-black text-sky-400">
                        {toPersianDigits(row.workDays)}
                      </td>
                      <td className="border-l border-studio-border/50 px-3 py-2.5 text-center font-mono font-black text-amber-400">
                        {toPersianDigits(row.holdDays)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-studio-muted">
                        {toPersianDigits(row.totalSpanDays)} روز
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cell Inspector Drawer */}
      {selectedCell && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <div className="font-black text-studio-text">
                {selectedCell.elementName} — روز {toPersianDigits(selectedCell.cell.shootDay)} ({CODE_STYLES[selectedCell.cell.code].label})
              </div>
              <div className="mt-1 text-studio-muted">
                {selectedCell.cell.sceneNumbers.length > 0
                  ? `سکانس‌های برنامه‌ریزی‌شده در این روز: سکانس ${selectedCell.cell.sceneNumbers.map(toPersianDigits).join('، سکانس ')}`
                  : 'در این روز فیلم‌برداری برای این عنصر ثبت نشده اما میان روز شروع و پایان او قرار دارد. جابه‌جایی سکانس در Stripboard می‌تواند هزینه توقف (Hold) را حذف کند.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedCell(null)}
            className="rounded-lg p-1.5 text-studio-muted hover:bg-studio-surface hover:text-studio-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
