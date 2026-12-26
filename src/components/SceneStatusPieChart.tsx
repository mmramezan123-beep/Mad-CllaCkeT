import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  computeSceneStatusBreakdown,
  SceneStatusKey,
  SceneStatusSlice,
} from '../domain/productionEngines';
import { useWorkspace } from '../context/WorkspaceContext';
import { ScheduleScene } from '../types/clacket';
import { formatScriptEighths, toPersianDigits } from '../utils/jalali';
import { cardTapMotion, STUDIO_SPRING_HOVER } from '../utils/motionPresets';

interface SceneStatusPieChartProps {
  scenes: ScheduleScene[];
  selectedStatus: SceneStatusKey | 'all';
  onSelectStatus?: (status: SceneStatusKey | 'all') => void;
}

interface TooltipPayloadItem {
  payload: SceneStatusSlice;
}

const SceneStatusTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadItem[];
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  colorMap: Record<SceneStatusKey, string>;
}> = ({ active, payload, tooltipBg, tooltipBorder, tooltipText, colorMap }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="rounded-xl px-3 py-2 text-xs shadow-lg space-y-1 min-w-[148px]"
      style={{
        backgroundColor: tooltipBg,
        border: `1px solid ${tooltipBorder}`,
        color: tooltipText,
      }}
    >
      <div className="flex items-center gap-2 font-semibold">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: colorMap[item.status] }}
        />
        <span>{item.label}</span>
      </div>
      <div className="flex items-center justify-between gap-4 opacity-90 tabular-nums-mono">
        <span>تعداد:</span>
        <span>
          {toPersianDigits(item.count)} سکانس ({toPersianDigits(item.percent)}٪)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 opacity-75 tabular-nums-mono">
        <span>حجم متن:</span>
        <span>{formatScriptEighths(item.eighths)}</span>
      </div>
    </div>
  );
};

export const SceneStatusPieChart: React.FC<SceneStatusPieChartProps> = ({
  scenes,
  selectedStatus,
  onSelectStatus,
}) => {
  const { isDark, chartTheme } = useWorkspace();

  const breakdown = useMemo(() => computeSceneStatusBreakdown(scenes), [scenes]);

  const colorMap = useMemo<Record<SceneStatusKey, string>>(
    () => ({
      wrapped: chartTheme.emeraldHex,
      in_progress: chartTheme.accentHex,
      scheduled: isDark ? '#64748b' : '#94a3b8',
      delayed: isDark ? '#ef4444' : '#dc2626',
    }),
    [chartTheme.accentHex, chartTheme.emeraldHex, isDark]
  );

  const focusedSlice =
    selectedStatus === 'all'
      ? null
      : breakdown.items.find((i) => i.status === selectedStatus) ?? null;

  const handleToggle = (status: SceneStatusKey) => {
    if (!onSelectStatus) return;
    onSelectStatus(selectedStatus === status ? 'all' : status);
  };

  if (breakdown.totalScenes === 0) {
    return (
      <div className="studio-inset rounded-xl p-5 text-center text-xs text-ink-muted">
        هنوز سکانسی در برنامه فیلم‌برداری ثبت نشده است تا نمودار پیشرفت نمایش داده شود.
      </div>
    );
  }

  return (
    <div
      data-testid="scene-status-pie-chart"
      className="studio-inset rounded-xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-[176px_1fr] items-center gap-4"
    >
      {/* Donut Chart with Centered KPI Readout */}
      <div className="relative h-[168px] w-full max-w-[176px] mx-auto" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={breakdown.activeItems}
              dataKey="count"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={74}
              paddingAngle={breakdown.activeItems.length > 1 ? 3 : 0}
              cornerRadius={5}
              stroke="none"
              isAnimationActive={true}
              animationDuration={450}
              onClick={(_data, index) => {
                const clicked = breakdown.activeItems[index];
                if (clicked) handleToggle(clicked.status);
              }}
              style={{ cursor: onSelectStatus ? 'pointer' : 'default' }}
            >
              {breakdown.activeItems.map((entry) => {
                const isDimmed =
                  selectedStatus !== 'all' && selectedStatus !== entry.status;
                return (
                  <Cell
                    key={entry.status}
                    fill={colorMap[entry.status]}
                    fillOpacity={isDimmed ? 0.3 : 1}
                    stroke={
                      selectedStatus === entry.status
                        ? chartTheme.tooltipText
                        : 'none'
                    }
                    strokeWidth={selectedStatus === entry.status ? 1.5 : 0}
                  />
                );
              })}
            </Pie>
            <Tooltip
              content={
                <SceneStatusTooltip
                  tooltipBg={chartTheme.tooltipBg}
                  tooltipBorder={chartTheme.tooltipBorder}
                  tooltipText={chartTheme.tooltipText}
                  colorMap={colorMap}
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>

        <div
          dir="rtl"
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none text-center px-2"
        >
          <span className="text-2xl font-bold text-ink tabular-nums-mono leading-none">
            {toPersianDigits(
              focusedSlice ? focusedSlice.percent : breakdown.completionPercent
            )}
            ٪
          </span>
          <span className="text-[11px] text-ink-muted mt-1 leading-tight">
            {focusedSlice ? focusedSlice.label : 'تکمیل فیلم‌برداری'}
          </span>
          <span className="text-[10px] text-ink-secondary tabular-nums-mono mt-0.5">
            {toPersianDigits(
              focusedSlice ? focusedSlice.count : breakdown.wrappedScenes
            )}{' '}
            از {toPersianDigits(breakdown.totalScenes)} سکانس
          </span>
        </div>
      </div>

      {/* Interactive Status Legend & Page Volume Breakdown */}
      <div className="space-y-1.5 min-w-0">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-line text-[11px] text-ink-muted">
          <span>تفکیک وضعیت فیلم‌برداری سکانس‌ها</span>
          {selectedStatus !== 'all' && onSelectStatus ? (
            <button
              type="button"
              onClick={() => onSelectStatus('all')}
              className="text-accent-text hover:underline cursor-pointer"
            >
              نمایش همه
            </button>
          ) : (
            <span className="tabular-nums-mono">
              کل: {formatScriptEighths(breakdown.totalEighths)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-1">
          {breakdown.items.map((item) => {
            const isSelected = selectedStatus === item.status;
            const isDimmed = selectedStatus !== 'all' && !isSelected;
            return (
              <motion.button
                key={item.status}
                type="button"
                whileHover={{ x: -3, transition: STUDIO_SPRING_HOVER }}
                whileTap={cardTapMotion}
                aria-pressed={isSelected}
                aria-label={`فیلتر سکانس‌های ${item.label}: ${toPersianDigits(item.count)} سکانس`}
                onClick={() => handleToggle(item.status)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-right ${
                  isSelected
                    ? 'bg-surface-elevated ring-1 ring-accent-border'
                    : 'hover:bg-surface-hover'
                } ${isDimmed ? 'opacity-55' : 'opacity-100'}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: colorMap[item.status] }}
                    aria-hidden="true"
                  />
                  <span className="text-ink font-medium truncate">{item.label}</span>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 tabular-nums-mono">
                  <span className="hidden sm:inline text-[11px] text-ink-muted">
                    {formatScriptEighths(item.eighths)}
                  </span>
                  <span className="text-ink font-semibold min-w-[20px] text-left">
                    {toPersianDigits(item.count)}
                  </span>
                  <span className="text-[11px] text-ink-secondary min-w-[34px] text-left">
                    ({toPersianDigits(item.percent)}٪)
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
