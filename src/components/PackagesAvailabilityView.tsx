import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarX,
  CheckCircle2,
  PackageCheck,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AvailabilityBlock,
  AvailabilityKind,
  DEPARTMENT_LABELS,
  DepartmentId,
  DepartmentPackage,
  ExtraPerson,
  PackageBillingUnit,
  PackageStatus,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import { detectScheduleConflicts } from '../domain/productionEngines';
import { formatToman, toPersianDigits } from '../utils/jalali';

interface PackagesAvailabilityViewProps {
  effectiveRole: RoleLevel;
  packages: DepartmentPackage[];
  availabilities: AvailabilityBlock[];
  scenes: ScheduleScene[];
  extras: ExtraPerson[];
  onCreatePackage: (
    payload: Omit<DepartmentPackage, 'packageId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdatePackage: (packageId: string, patch: { status?: PackageStatus; notes?: string }) => Promise<void>;
  onDeletePackage: (packageId: string) => Promise<void>;
  onCreateAvailability: (
    payload: Omit<AvailabilityBlock, 'blockId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateAvailability: (
    blockId: string,
    patch: Partial<Pick<AvailabilityBlock, 'kind' | 'permitRef' | 'notes'>>
  ) => Promise<void>;
  onDeleteAvailability: (blockId: string) => Promise<void>;
}

const PKG_STATUS_ORDER: PackageStatus[] = ['quoted', 'reserved', 'confirmed', 'on_set', 'returned'];
const PKG_STATUS_LABELS: Record<PackageStatus, string> = {
  quoted: 'پیش‌فاکتور',
  reserved: 'رزرو شده',
  confirmed: 'تایید نهایی',
  on_set: 'تحویل صحنه',
  returned: 'عودت به اجاره‌دهنده',
};

const AVAIL_LABELS: Record<AvailabilityKind, { label: string; cls: string }> = {
  blackout: { label: 'بلک‌اوت (عدم دسترسی)', cls: 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-300' },
  permit_pending: { label: 'در انتظار مجوز', cls: 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300' },
  permit_approved: { label: 'مجوز تایید شده', cls: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300' },
  hold: { label: 'رزرو موقت (Hold)', cls: 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-300' },
};

export const PackagesAvailabilityView: React.FC<PackagesAvailabilityViewProps> = ({
  effectiveRole,
  packages,
  availabilities,
  scenes,
  extras,
  onCreatePackage,
  onUpdatePackage,
  onDeletePackage,
  onCreateAvailability,
  onUpdateAvailability,
  onDeleteAvailability,
}) => {
  const [subTab, setSubTab] = useState<'packages' | 'availability'>('packages');
  const canEditAvail = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canEditPkg = effectiveRole !== 'L4';
  const isL1 = effectiveRole === 'L1';

  // Package form
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgDept, setPkgDept] = useState<DepartmentId>('cinematography');
  const [pkgVendor, setPkgVendor] = useState('');
  const [pkgSummary, setPkgSummary] = useState('');
  const [pkgUnit, setPkgUnit] = useState<PackageBillingUnit>('daily');
  const [pkgCost, setPkgCost] = useState(40_000_000);
  const [pkgDays, setPkgDays] = useState(6);

  // Availability form
  const [avType, setAvType] = useState<'cast' | 'location' | 'equipment'>('location');
  const [avName, setAvName] = useState('');
  const [avKind, setAvKind] = useState<AvailabilityKind>('permit_pending');
  const [avDaysCsv, setAvDaysCsv] = useState('12, 13');
  const [avPermitRef, setAvPermitRef] = useState('');
  const [avNotes, setAvNotes] = useState('');

  const totalPkgCommitment = useMemo(
    () =>
      packages.reduce((acc, p) => {
        const mult = p.billingUnit === 'flat' ? 1 : Math.max(1, p.quantityDays);
        return acc + p.unitCostToman * mult;
      }, 0),
    [packages]
  );

  const conflicts = useMemo(
    () => detectScheduleConflicts(scenes, availabilities, extras),
    [scenes, availabilities, extras]
  );

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgTitle.trim()) return;
    await onCreatePackage({
      department: pkgDept,
      title: pkgTitle.trim(),
      vendorName: pkgVendor.trim() || 'تامین‌کننده اصلی',
      itemsSummary: pkgSummary.trim() || 'پکیج کامل تجهیزات فنی',
      billingUnit: pkgUnit,
      unitCostToman: Number(pkgCost) || 0,
      quantityDays: Math.max(1, Number(pkgDays) || 1),
      status: 'reserved',
    });
    setPkgTitle('');
    setPkgVendor('');
    setPkgSummary('');
  };

  const handleAddAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avName.trim()) return;
    const shootDaysAffected = avDaysCsv
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const todayIso = new Date().toISOString().slice(0, 10);
    await onCreateAvailability({
      entityType: avType,
      entityName: avName.trim(),
      startDateIso: todayIso,
      endDateIso: todayIso,
      shootDaysAffected: shootDaysAffected.length ? shootDaysAffected : [12],
      kind: avKind,
      permitRef: avPermitRef.trim() || undefined,
      notes: avNotes.trim() || 'ثبت در تقویم محدودیت‌های تولید',
    });
    setAvName('');
    setAvPermitRef('');
    setAvNotes('');
  };

  return (
    <div className="space-y-5" dir="rtl">
      <div className="studio-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 p-1 rounded-xl bg-surface-inset border border-line">
          {effectiveRole !== 'L4' && (
            <button
              type="button"
              onClick={() => setSubTab('packages')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'packages' ? 'bg-accent text-accent-ink' : 'text-ink-secondary'
              }`}
            >
              <PackageCheck className="w-4 h-4" />
              <span>پکیج‌های تجهیزات دپارتمان ({toPersianDigits(packages.length)})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('availability')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'availability' || effectiveRole === 'L4'
                ? 'bg-accent text-accent-ink'
                : 'text-ink-secondary'
            }`}
          >
            <CalendarX className="w-4 h-4" />
            <span>تقویم بلک‌اوت و مجوزها ({toPersianDigits(availabilities.length)})</span>
          </button>
        </div>

        {isL1 && (
          <div className="text-xs font-bold text-accent-text tabular-nums-mono">
            تعهد کل پکیج‌ها: {formatToman(totalPkgCommitment)}
          </div>
        )}
      </div>

      {subTab === 'packages' && effectiveRole !== 'L4' ? (
        <div className="space-y-4">
          {canEditPkg && (
            <form onSubmit={handleAddPackage} className="studio-surface rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-ink font-display">ثبت پکیج اجاره جدید</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <input
                  type="text"
                  required
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder="عنوان پکیج"
                  className="h-9 px-2.5 rounded-lg studio-input sm:col-span-2"
                />
                <select
                  value={pkgDept}
                  onChange={(e) => setPkgDept(e.target.value as DepartmentId)}
                  className="h-9 px-2.5 rounded-lg studio-input"
                >
                  {(Object.keys(DEPARTMENT_LABELS) as DepartmentId[]).map((d) => (
                    <option key={d} value={d}>
                      {DEPARTMENT_LABELS[d]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={pkgVendor}
                  onChange={(e) => setPkgVendor(e.target.value)}
                  placeholder="نام رنتال‌هوس / شرکت"
                  className="h-9 px-2.5 rounded-lg studio-input"
                />
                <input
                  type="number"
                  value={pkgCost}
                  onChange={(e) => setPkgCost(Number(e.target.value))}
                  placeholder="نرخ واحد (تومان)"
                  className="h-9 px-2.5 rounded-lg studio-input"
                />
                <input
                  type="number"
                  value={pkgDays}
                  onChange={(e) => setPkgDays(Number(e.target.value))}
                  placeholder="تعداد روز/بسته"
                  className="h-9 px-2.5 rounded-lg studio-input"
                />
                <input
                  type="text"
                  value={pkgSummary}
                  onChange={(e) => setPkgSummary(e.target.value)}
                  placeholder="اقلام پکیج (مثلاً دوربین + ست لنز + سه پایه)"
                  className="h-9 px-2.5 rounded-lg studio-input sm:col-span-4"
                />
                <select
                  value={pkgUnit}
                  onChange={(e) => setPkgUnit(e.target.value as PackageBillingUnit)}
                  className="h-9 px-2.5 rounded-lg studio-input"
                >
                  <option value="daily">روزانه</option>
                  <option value="weekly">هفتگی</option>
                  <option value="flat">توافقی یکجا</option>
                </select>
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-accent text-accent-ink font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {packages.map((pkg) => {
              const total =
                pkg.unitCostToman *
                (pkg.billingUnit === 'flat' ? 1 : Math.max(1, pkg.quantityDays));
              const idx = PKG_STATUS_ORDER.indexOf(pkg.status);
              const nextStatus =
                PKG_STATUS_ORDER[(idx + 1) % PKG_STATUS_ORDER.length];
              return (
                <div key={pkg.packageId} className="studio-surface rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-accent-soft border border-accent-border text-accent-text font-semibold">
                        {DEPARTMENT_LABELS[pkg.department]}
                      </span>
                      <h3 className="text-sm font-bold text-ink">{pkg.title}</h3>
                      <div className="text-xs text-ink-muted">{pkg.vendorName}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canEditPkg && (
                        <button
                          type="button"
                          onClick={() => void onUpdatePackage(pkg.packageId, { status: nextStatus })}
                          className="h-8 px-2.5 rounded-lg bg-surface-elevated border border-line text-xs text-ink font-semibold cursor-pointer"
                        >
                          {PKG_STATUS_LABELS[pkg.status]}
                        </button>
                      )}
                      {isL1 && (
                        <button
                          type="button"
                          onClick={() => void onDeletePackage(pkg.packageId)}
                          className="h-8 w-8 rounded-lg bg-surface-elevated hover:bg-red-500/10 border border-line text-ink-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-ink-secondary">{pkg.itemsSummary}</p>
                  <div className="pt-2 border-t border-line flex items-center justify-between text-xs tabular-nums-mono">
                    <span className="text-ink-muted">
                      {toPersianDigits(pkg.quantityDays)} دوره ({pkg.billingUnit})
                    </span>
                    <span className="font-bold text-ink">{formatToman(total)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {conflicts.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-700 dark:text-amber-300 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                تداخل مستقیم با برنامه Stripboard شناسایی شد:
              </div>
              {conflicts.map((c) => (
                <div key={c.id}>• {c.title}: {c.detail}</div>
              ))}
            </div>
          )}

          {canEditAvail && (
            <form onSubmit={handleAddAvailability} className="studio-surface rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-ink font-display">ثبت محدودیت زمانی / مجوز جدید</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <select
                  value={avType}
                  onChange={(e) => setAvType(e.target.value as 'cast' | 'location' | 'equipment')}
                  className="h-9 px-2.5 rounded-lg studio-input"
                >
                  <option value="location">لوکیشن</option>
                  <option value="cast">بازیگر</option>
                  <option value="equipment">تجهیزات ویژه</option>
                </select>
                <input
                  type="text"
                  required
                  value={avName}
                  onChange={(e) => setAvName(e.target.value)}
                  placeholder="نام بازیگر یا لوکیشن"
                  className="h-9 px-2.5 rounded-lg studio-input"
                />
                <select
                  value={avKind}
                  onChange={(e) => setAvKind(e.target.value as AvailabilityKind)}
                  className="h-9 px-2.5 rounded-lg studio-input"
                >
                  <option value="permit_pending">در انتظار مجوز</option>
                  <option value="permit_approved">مجوز تایید شده</option>
                  <option value="blackout">بلک‌اوت کامل</option>
                  <option value="hold">رزرو موقت</option>
                </select>
                <input
                  type="text"
                  value={avDaysCsv}
                  onChange={(e) => setAvDaysCsv(e.target.value)}
                  placeholder="روزهای درگیر (12, 13)"
                  className="h-9 px-2.5 rounded-lg studio-input"
                />
                <input
                  type="text"
                  value={avPermitRef}
                  onChange={(e) => setAvPermitRef(e.target.value)}
                  placeholder="شماره نامه مجوز (اختیاری)"
                  className="h-9 px-2.5 rounded-lg studio-input"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-accent text-accent-ink font-bold cursor-pointer"
                >
                  ثبت محدودیت
                </button>
                <input
                  type="text"
                  value={avNotes}
                  onChange={(e) => setAvNotes(e.target.value)}
                  placeholder="توضیحات محدودیت"
                  className="h-9 px-2.5 rounded-lg studio-input sm:col-span-6"
                />
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {availabilities.map((b) => {
              const meta = AVAIL_LABELS[b.kind];
              return (
                <div
                  key={b.blockId}
                  className="studio-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink">{b.entityName}</span>
                      <span className={`text-[11px] px-2 py-0.5 rounded-md border ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-ink-muted tabular-nums-mono">
                        روزهای درگیر: {b.shootDaysAffected.map((d) => toPersianDigits(d)).join('، ')}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary">{b.notes}</p>
                  </div>

                  {canEditAvail && (
                    <div className="flex items-center gap-2">
                      {b.kind === 'permit_pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateAvailability(b.blockId, { kind: 'permit_approved' })
                          }
                          className="h-8 px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>تایید مجوز</span>
                        </button>
                      )}
                      {b.kind === 'permit_approved' && (
                        <span className="text-xs text-emerald-500 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          آزاد برای فیلم‌برداری
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteAvailability(b.blockId)}
                        className="h-8 w-8 rounded-lg bg-surface-elevated hover:bg-red-500/10 border border-line text-ink-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
