import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Flame,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEPARTMENT_LABELS,
  DepartmentId,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUS_LABELS,
  EquipmentCategory,
  EquipmentItem,
  EquipmentStatus,
  RoleLevel,
} from '../types/clacket';
import { computeEquipmentRentalSummary } from '../domain/productionEngines';
import { downloadCsvFile } from '../utils/exportFiles';
import { formatToman, toPersianDigits } from '../utils/jalali';

interface EquipmentRentalViewProps {
  effectiveRole: RoleLevel;
  equipmentItems: EquipmentItem[];
  onCreateEquipment: (
    payload: Omit<
      EquipmentItem,
      'equipmentId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onUpdateStatus: (equipmentId: string, status: EquipmentStatus) => Promise<void>;
  onDeleteEquipment: (equipmentId: string) => Promise<void>;
  onSyncToHotCost?: (amountToman: number) => Promise<void>;
  onPrintEquipment?: () => void;
}

const STATUS_BADGE: Record<EquipmentStatus, string> = {
  reserved: 'border-sky-500/40 bg-sky-500/12 text-sky-400',
  checked_out: 'border-amber-500/40 bg-amber-500/12 text-amber-400',
  returned: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400',
  damaged: 'border-rose-500/40 bg-rose-500/12 text-rose-400',
};

export const EquipmentRentalView: React.FC<EquipmentRentalViewProps> = ({
  effectiveRole,
  equipmentItems,
  onCreateEquipment,
  onUpdateStatus,
  onDeleteEquipment,
  onSyncToHotCost,
  onPrintEquipment,
}) => {
  const isL1 = effectiveRole === 'L1';
  const canManage = effectiveRole === 'L1' || effectiveRole === 'L2';
  const canCheckout = effectiveRole === 'L1' || effectiveRole === 'L2' || effectiveRole === 'L3';

  const [catFilter, setCatFilter] = useState<'all' | EquipmentCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [syncingHot, setSyncingHot] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Add Form State
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('camera');
  const [quantity, setQuantity] = useState(1);
  const [vendorName, setVendorName] = useState('');
  const [serialCode, setSerialCode] = useState('');
  const [dailyRateToman, setDailyRateToman] = useState(18_000_000);
  const [assignedShootDaysText, setAssignedShootDaysText] = useState('1, 2, 3');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const summary = useMemo(
    () => computeEquipmentRentalSummary(equipmentItems),
    [equipmentItems]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipmentItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.vendorName.toLowerCase().includes(q) ||
        (item.serialNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [equipmentItems, catFilter, statusFilter, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !vendorName.trim()) return;
    setSaving(true);
    try {
      const days = assignedShootDaysText
        .split(/[,،\s]+/)
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      await onCreateEquipment({
        name: name.trim(),
        category,
        vendorName: vendorName.trim(),
        serialNumber: serialCode.trim(),
        quantity: Math.max(1, Number(quantity) || 1),
        dailyRateToman: Math.max(0, Number(dailyRateToman) || 0),
        status: 'reserved',
        assignedShootDays: days.length > 0 ? days : [1],
        notes: notes.trim(),
      });
      setName('');
      setVendorName('');
      setSerialCode('');
      setQuantity(1);
      setNotes('');
      setShowAdd(false);
      setToast('تجهیز جدید به فهرست کرایه و انبار صحنه اضافه شد.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncHotCost = async () => {
    if (!onSyncToHotCost || summary.activeDailyBurnToman <= 0) return;
    setSyncingHot(true);
    try {
      await onSyncToHotCost(summary.activeDailyBurnToman);
      setToast(
        `مبلغ ${formatToman(summary.activeDailyBurnToman, true)} به هزینه داغ ردیف تجهیزات اضافه شد.`
      );
    } finally {
      setSyncingHot(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      'clacket-equipment-rental.csv',
      [
        'نام تجهیز',
        'دسته',
        'تعداد',
        'تامین‌کننده (Rental House)',
        'کد سریال',
        'وضعیت',
        'روزهای رزرو',
        ...(isL1 ? ['اجاره روزانه (تومان)'] : []),
        'یادداشت',
      ],
      filtered.map((item) => [
        item.name,
        EQUIPMENT_CATEGORY_LABELS[item.category],
        item.quantity,
        item.vendorName,
        item.serialNumber ?? '',
        EQUIPMENT_STATUS_LABELS[item.status],
        item.assignedShootDays.join(' / '),
        ...(isL1 ? [item.dailyRateToman] : []),
        item.notes ?? '',
      ])
    );
    setToast('فهرست تجهیزات و کرایه با فرمت CSV دانلود شد.');
  };

  return (
    <div className="studio-stack">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">
            مدیریت تجهیزات فنی، کرایه (Rental House) و تحویل سرصحنه
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            کنترل تحویل، عودت، آسیب‌دیدگی و نرخ کرایه روزانه تجهیزات دوربین، نور، صدا و گریپ متصل به بودجه داغ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isL1 && onSyncToHotCost && summary.activeDailyBurnToman > 0 && (
            <button
              type="button"
              disabled={syncingHot}
              onClick={handleSyncHotCost}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent-border bg-accent-soft px-3 py-2 text-xs font-bold text-accent-text hover:bg-accent hover:text-accent-ink cursor-pointer transition disabled:opacity-60"
            >
              <Flame className="w-3.5 h-3.5" />
              {syncingHot ? 'در حال همگام‌سازی...' : 'ثبت کرایه فعال در هزینه داغ'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent-text" />
            CSV
          </button>
          {onPrintEquipment && (
            <button
              type="button"
              onClick={onPrintEquipment}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-accent-text" />
              چاپ لیست تجهیزات
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent hover:bg-accent-hover px-4 py-2 text-xs font-bold text-accent-ink cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              افزودن تجهیز جدید
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-secondary">تعداد کل پکیج‌ها و تجهیزات</div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(summary.totalItems)} قلم
          </div>
        </div>
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-secondary">تحویل‌شده سر صحنه (Checked Out)</div>
          <div className="text-xl font-bold text-amber-500 tabular-nums-mono">
            {toPersianDigits(summary.checkedOutCount)} قلم
          </div>
        </div>
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-secondary">نیازمند بررسی / آسیب‌دیده</div>
          <div
            className={`text-xl font-bold tabular-nums-mono ${
              summary.damagedCount > 0 ? 'text-rose-500' : 'text-emerald-500'
            }`}
          >
            {toPersianDigits(summary.damagedCount)} قلم
          </div>
        </div>
        {isL1 ? (
          <div className="studio-surface border-accent-border rounded-2xl p-4 space-y-1">
            <div className="text-xs text-accent-text font-medium">هزینه کرایه فعال (L1)</div>
            <div className="text-lg font-bold text-accent-text tabular-nums-mono">
              {formatToman(summary.activeDailyBurnToman, true)}
            </div>
            <div className="text-[11px] text-ink-muted">
              برآورد کل روزهای رزرو: {formatToman(summary.totalScheduledRentalToman, true)}
            </div>
          </div>
        ) : (
          <div className="studio-surface rounded-2xl p-4 space-y-1">
            <div className="text-xs text-ink-secondary">رزروشده و آماده تحویل</div>
            <div className="text-xl font-bold text-sky-400 tabular-nums-mono">
              {toPersianDigits(
                equipmentItems.filter((i) => i.status === 'reserved').length
              )}{' '}
              قلم
            </div>
          </div>
        )}
      </div>

      {/* Add Form */}
      {showAdd && canManage && (
        <form
          onSubmit={handleAdd}
          className="studio-surface border-accent-border studio-card-pad rounded-2xl grid grid-cols-1 md:grid-cols-4 gap-3 text-xs"
        >
          <div className="md:col-span-2">
            <label className="block text-ink-secondary mb-1">نام تجهیز یا پکیج *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً: دوربین ARRI Alexa Mini LF + مت‌باکس"
              className="w-full h-9 px-3 rounded-xl studio-input"
            />
          </div>
          <div>
            <label className="block text-ink-secondary mb-1">دسته فنی</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
              className="w-full h-9 px-2.5 rounded-xl studio-input"
            >
              {(Object.keys(EQUIPMENT_CATEGORY_LABELS) as EquipmentCategory[]).map((k) => (
                <option key={k} value={k}>
                  {EQUIPMENT_CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-ink-secondary mb-1">تعداد (عدد / پکیج)</label>
            <input
              type="number"
              min={1}
              max={500}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
            />
          </div>
          <div>
            <label className="block text-ink-secondary mb-1">شرکت اجاره‌دهنده (Rental House) *</label>
            <input
              required
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="مثلاً: استودیو سینماتک پارس"
              className="w-full h-9 px-3 rounded-xl studio-input"
            />
          </div>
          <div>
            <label className="block text-ink-secondary mb-1">کد سریال / بارکد</label>
            <input
              value={serialCode}
              onChange={(e) => setSerialCode(e.target.value)}
              placeholder="CAM-LF-01"
              className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
            />
          </div>
          <div>
            <label className="block text-ink-secondary mb-1">نرخ کرایه روزانه (تومان)</label>
            <input
              type="number"
              min={0}
              value={dailyRateToman}
              onChange={(e) => setDailyRateToman(Number(e.target.value) || 0)}
              className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
            />
          </div>
          <div>
            <label className="block text-ink-secondary mb-1">روزهای فیلم‌برداری (با ویرگول)</label>
            <input
              value={assignedShootDaysText}
              onChange={(e) => setAssignedShootDaysText(e.target.value)}
              placeholder="1, 2, 3"
              className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
            />
          </div>
          <div className="md:col-span-3">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="یادداشت فنی، لوازم جانبی، بیمه یا شرایط نگهداری..."
              className="w-full h-9 px-3 rounded-xl studio-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 text-ink-secondary hover:text-ink cursor-pointer"
            >
              لغو
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold cursor-pointer disabled:opacity-60"
            >
              ثبت تجهیز
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی تجهیز، سریال یا Rental House..."
            className="w-full h-9 pr-9 pl-3 rounded-xl studio-input text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="فیلتر دسته"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | EquipmentCategory)}
            className="h-9 px-3 rounded-xl studio-input text-xs"
          >
            <option value="all">همه دسته‌ها</option>
            {(Object.keys(EQUIPMENT_CATEGORY_LABELS) as EquipmentCategory[]).map((k) => (
              <option key={k} value={k}>
                {EQUIPMENT_CATEGORY_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            aria-label="فیلتر وضعیت"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | EquipmentStatus)}
            className="h-9 px-3 rounded-xl studio-input text-xs"
          >
            <option value="all">همه وضعیت‌ها</option>
            {(Object.keys(EQUIPMENT_STATUS_LABELS) as EquipmentStatus[]).map((k) => (
              <option key={k} value={k}>
                {EQUIPMENT_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Equipment Table */}
      <div className="studio-surface rounded-2xl overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="border-b border-line text-[11px] text-ink-muted">
              <th className="py-3 px-4 font-medium">نام تجهیز و سریال</th>
              <th className="py-3 px-3 font-medium">دسته / تعداد</th>
              <th className="py-3 px-3 font-medium">تامین‌کننده</th>
              <th className="py-3 px-3 font-medium">روزهای رزرو</th>
              {isL1 && <th className="py-3 px-3 font-medium">کرایه روزانه (L1)</th>}
              <th className="py-3 px-3 font-medium">وضعیت تحویل</th>
              {isL1 && <th className="py-3 px-4 font-medium text-left">حذف</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-xs">
            {filtered.map((item) => (
              <tr key={item.equipmentId} className="hover:bg-surface-hover transition-colors">
                <td className="py-3 px-4">
                  <div className="font-semibold text-ink flex items-center gap-2">
                    <Camera className="w-3.5 h-3.5 text-accent-text shrink-0" />
                    <span>{item.name}</span>
                  </div>
                  <div className="text-[11px] text-ink-muted mt-0.5 flex items-center gap-2">
                    {item.serialNumber && (
                      <span className="tabular-nums-mono font-semibold text-ink-secondary">
                        #{item.serialNumber}
                      </span>
                    )}
                    {item.notes && <span>{item.notes}</span>}
                  </div>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <div className="font-medium text-ink">
                    {EQUIPMENT_CATEGORY_LABELS[item.category]}
                  </div>
                  <div className="text-[11px] text-ink-muted tabular-nums-mono">
                    تعداد: {toPersianDigits(item.quantity)}
                  </div>
                </td>
                <td className="py-3 px-3 text-ink-secondary whitespace-nowrap">
                  {item.vendorName}
                </td>
                <td className="py-3 px-3 tabular-nums-mono text-ink-secondary">
                  روز {item.assignedShootDays.map((d) => toPersianDigits(d)).join('، ')}
                </td>
                {isL1 && (
                  <td className="py-3 px-3 tabular-nums-mono font-semibold text-accent-text whitespace-nowrap">
                    {formatToman(item.dailyRateToman, true)}
                  </td>
                )}
                <td className="py-3 px-3 whitespace-nowrap">
                  {canCheckout ? (
                    <select
                      aria-label={`وضعیت ${item.name}`}
                      value={item.status}
                      onChange={(e) =>
                        onUpdateStatus(item.equipmentId, e.target.value as EquipmentStatus)
                      }
                      className={`h-7 px-2 rounded-lg border text-[11px] font-bold focus:outline-none ${STATUS_BADGE[item.status]}`}
                    >
                      {(Object.keys(EQUIPMENT_STATUS_LABELS) as EquipmentStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {EQUIPMENT_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${STATUS_BADGE[item.status]}`}
                    >
                      {item.status === 'damaged' && <AlertTriangle className="w-3 h-3" />}
                      {EQUIPMENT_STATUS_LABELS[item.status]}
                    </span>
                  )}
                </td>
                {isL1 && (
                  <td className="py-3 px-4 text-left">
                    <button
                      type="button"
                      onClick={() => onDeleteEquipment(item.equipmentId)}
                      className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="حذف تجهیز"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
