import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, Lock, Shield, X } from 'lucide-react';
import {
  ACCESS_MODE_LABELS,
  AccessMode,
  getRoleAccessCounts,
  NAV_GROUPS,
  NAV_ITEMS,
  NavGroupId,
  ROLE_OVERVIEW_META,
} from '../config/navigationCatalog';
import { DEPARTMENT_LABELS, DepartmentId, ROLE_LABELS, RoleLevel } from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

interface RoleAccessMatrixModalProps {
  open: boolean;
  onClose: () => void;
  projectTitle: string;
  effectiveRole: RoleLevel;
  effectiveDept: DepartmentId;
  effectiveJobTitle: string;
  roleSourceLabel: string;
  canSimulate: boolean;
  isSimulating: boolean;
  onSelectPreviewRole?: (role: RoleLevel) => void;
}

const LEVELS: RoleLevel[] = ['L1', 'L2', 'L3', 'L4'];

const MODE_TEXT_CLASS: Record<AccessMode, string> = {
  full: 'text-accent-text font-semibold',
  edit: 'text-emerald-600 dark:text-emerald-400 font-medium',
  view: 'text-ink-secondary',
  personal: 'text-sky-600 dark:text-sky-400 font-medium',
};

export const RoleAccessMatrixModal: React.FC<RoleAccessMatrixModalProps> = ({
  open,
  onClose,
  projectTitle,
  effectiveRole,
  effectiveDept,
  effectiveJobTitle,
  roleSourceLabel,
  canSimulate,
  isSimulating,
  onSelectPreviewRole,
}) => {
  const [groupFilter, setGroupFilter] = useState<NavGroupId | 'all'>('all');

  const roleCounts = useMemo(() => getRoleAccessCounts(), []);
  const totalCount = NAV_ITEMS.length;

  const visibleGroups = useMemo(() => {
    const groups = groupFilter === 'all' ? NAV_GROUPS : NAV_GROUPS.filter((g) => g.id === groupFilter);
    return groups.map((group) => ({
      ...group,
      items: NAV_ITEMS.filter((item) => item.group === group.id),
    }));
  }, [groupFilter]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-xs"
          dir="rtl"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[88vh] studio-surface border border-line rounded-2xl shadow-[var(--cl-shadow-overlay)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                  <Shield className="w-3.5 h-3.5 text-accent-text shrink-0" />
                  <span className="font-semibold text-accent-text">{effectiveRole}</span>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <span className="truncate">{effectiveJobTitle}</span>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <span className="truncate">{DEPARTMENT_LABELS[effectiveDept]}</span>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <span className="text-ink-muted">{roleSourceLabel}</span>
                </div>
                <h2 className="text-lg font-bold text-ink font-display">
                  نقشه دسترسی سطوح در پروژه «{projectTitle}»
                </h2>
                <p className="text-xs text-ink-secondary">
                  مقایسه دقیق بخش‌ها و سطح اختیار هر نقش (L1 تا L4). دسترسی هر عضو می‌تواند در هر پروژه متفاوت باشد.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن نقشه دسترسی"
                className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 4 Role Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {LEVELS.map((level) => {
                  const active = level === effectiveRole;
                  const meta = ROLE_OVERVIEW_META[level];
                  const count = roleCounts[level];
                  const ratio = Math.round((count / totalCount) * 100);

                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={!canSimulate}
                      onClick={() => {
                        if (canSimulate && onSelectPreviewRole) {
                          onSelectPreviewRole(level);
                        }
                      }}
                      className={`text-right rounded-xl p-3.5 border transition-colors space-y-2 ${
                        canSimulate ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        active
                          ? 'bg-accent-soft border-accent-border'
                          : 'bg-surface-inset border-line hover:border-line-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-bold tabular-nums-mono ${active ? 'text-accent-text' : 'text-ink'}`}>
                          {level} · {ROLE_LABELS[level].title}
                        </span>
                        {active && (
                          <span className="text-[11px] font-medium text-accent-text shrink-0">
                            {isSimulating ? 'پیش‌نمایش' : 'فعال'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-secondary leading-relaxed line-clamp-2">
                        {meta.focusSummary}
                      </p>
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[11px] tabular-nums-mono">
                          <span className="text-ink-muted">بخش‌های در دسترس</span>
                          <span className="font-semibold text-ink">
                            {toPersianDigits(count)} از {toPersianDigits(totalCount)}
                          </span>
                        </div>
                        <div className="h-1 bg-surface rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${active ? 'bg-accent' : 'bg-line-strong'}`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {canSimulate && (
                <div className="flex items-center gap-2 text-xs text-ink-secondary bg-surface-inset border border-line rounded-xl px-3.5 py-2.5">
                  <Eye className="w-3.5 h-3.5 text-accent-text shrink-0" />
                  <span>
                    به عنوان مدیر کل (L1)، با کلیک روی هر کارت سطح می‌توانید نمای واقعی برنامه را برای آن سطح در همین پروژه شبیه‌سازی کنید.
                  </span>
                </div>
              )}

              {/* Category Filter Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGroupFilter('all')}
                    className={`h-8 px-3 rounded-lg text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                      groupFilter === 'all'
                        ? 'bg-accent text-accent-ink border-accent font-semibold'
                        : 'bg-surface-inset border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    همه دسته‌ها ({toPersianDigits(totalCount)})
                  </button>
                  {NAV_GROUPS.map((group) => {
                    const count = NAV_ITEMS.filter((i) => i.group === group.id).length;
                    const active = groupFilter === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => setGroupFilter(group.id)}
                        className={`h-8 px-3 rounded-lg text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-accent text-accent-ink border-accent font-semibold'
                            : 'bg-surface-inset border-line text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {group.shortLabel} ({toPersianDigits(count)})
                      </button>
                    );
                  })}
                </div>

                {/* Quiet Legend */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
                  <span className="text-accent-text font-medium">{ACCESS_MODE_LABELS.full}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{ACCESS_MODE_LABELS.edit}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-sky-600 dark:text-sky-400 font-medium">{ACCESS_MODE_LABELS.personal}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-ink-secondary">{ACCESS_MODE_LABELS.view}</span>
                </div>
              </div>

              {/* Comparison Table */}
              <div className="border border-line rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse min-w-[720px]">
                    <thead>
                      <tr className="bg-surface-inset border-b border-line text-[11px] text-ink-muted">
                        <th className="py-2.5 px-4 font-semibold w-[32%]">بخش و کاربرد</th>
                        {LEVELS.map((level) => (
                          <th
                            key={level}
                            className={`py-2.5 px-3 font-semibold w-[17%] border-r border-line ${
                              level === effectiveRole ? 'text-accent-text bg-accent-soft/50' : ''
                            }`}
                          >
                            {level} · {ROLE_LABELS[level].title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleGroups.map((group) => (
                        <React.Fragment key={group.id}>
                          <tr className="bg-surface-elevated/60 border-b border-line">
                            <td colSpan={5} className="py-2 px-4 text-xs font-bold text-ink">
                              {group.label}
                              <span className="font-normal text-ink-muted mr-2">
                                · {group.description}
                              </span>
                            </td>
                          </tr>
                          {group.items.map((item) => (
                            <tr
                              key={item.id}
                              className="border-b border-line last:border-b-0 hover:bg-surface-hover/50 transition-colors"
                            >
                              <td className="py-2.5 px-4 align-top">
                                <div className="text-xs font-semibold text-ink">{item.label}</div>
                                <div className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                                  {item.shortDesc}
                                </div>
                              </td>
                              {LEVELS.map((level) => {
                                const detail = item.roleAccess[level];
                                const isActiveCol = level === effectiveRole;
                                return (
                                  <td
                                    key={level}
                                    className={`py-2.5 px-3 align-top border-r border-line text-[11px] ${
                                      isActiveCol ? 'bg-accent-soft/25' : ''
                                    }`}
                                  >
                                    {detail ? (
                                      <div className="space-y-0.5">
                                        <div className={MODE_TEXT_CLASS[detail.mode]}>
                                          {detail.label}
                                        </div>
                                        <div className="text-ink-muted leading-snug">
                                          {detail.note}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1 text-ink-muted/60">
                                        <Lock className="w-3 h-3 shrink-0" />
                                        <span>محدود</span>
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-line bg-surface-inset flex items-center justify-between gap-3 shrink-0 text-xs">
              <span className="text-ink-muted">
                برای تغییر سطح دسترسی اعضای این پروژه، از بخش «اعضای تیم و ساعت‌کار» استفاده کنید.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                بستن
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
