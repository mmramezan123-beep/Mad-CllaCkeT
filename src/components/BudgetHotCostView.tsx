import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Flame,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BudgetItem,
  CrewPrivate,
  CrewTimecard,
  DEPARTMENT_LABELS,
  DepartmentId,
  DepartmentPackage,
  EquipmentItem,
  PurchaseOrder,
  ScheduleScene,
} from '../types/clacket';
import {
  calculateFinancialKpis,
  computeEquipmentRentalSummary,
  computeTimecardMetrics,
  sanitizeMediaUrl,
} from '../domain/productionEngines';
import {
  resolveLocalMediaObjectUrl,
  saveLocalMediaFile,
} from '../services/localMediaVault';
import { downloadCsvFile } from '../utils/exportFiles';
import { formatToman, toPersianDigits } from '../utils/jalali';
import { useWorkspace } from '../context/WorkspaceContext';

interface BudgetHotCostProps {
  budgetItems: BudgetItem[];
  purchaseOrders?: PurchaseOrder[];
  equipmentItems?: EquipmentItem[];
  timecards?: CrewTimecard[];
  crewPrivateMap?: Record<string, CrewPrivate>;
  deptPackages?: DepartmentPackage[];
  scenes?: ScheduleScene[];
  onUpdateHotCost: (item: BudgetItem, actualToman: number, hotCostToman: number) => Promise<void>;
  onUpdateBudgetItem?: (
    itemId: string,
    patch: Partial<
      Pick<
        BudgetItem,
        'accountCode' | 'category' | 'department' | 'title' | 'plannedToman' | 'actualToman' | 'hotCostToman' | 'notes'
      >
    >
  ) => Promise<void>;
  onDeleteBudgetItem?: (itemId: string) => Promise<void>;
  onPrintBudget?: () => void;
  onCreateBudgetItem: (
    payload: Omit<BudgetItem, 'itemId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onCreatePurchaseOrder?: (
    payload: Omit<PurchaseOrder, 'poId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdatePurchaseOrderStatus?: (poId: string, status: PurchaseOrder['status']) => Promise<void>;
  onDeletePurchaseOrder?: (poId: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<BudgetItem['category'], string> = {
  ATL: 'بالای خط (ATL)',
  BTL: 'زیر خط تولید (BTL)',
  POST: 'پست‌پروداکشن',
  CONTINGENCY: 'ذخیره احتیاطی',
};

const PO_STATUS_META: Record<PurchaseOrder['status'], { label: string; cls: string }> = {
  pending: {
    label: 'در انتظار تایید',
    cls: 'border-amber-500/40 bg-amber-500/12 text-amber-400',
  },
  approved: {
    label: 'تاییدشده',
    cls: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400',
  },
  paid: {
    label: 'پرداخت‌شده',
    cls: 'border-sky-500/40 bg-sky-500/12 text-sky-400',
  },
};

export const BudgetHotCostView: React.FC<BudgetHotCostProps> = ({
  budgetItems,
  purchaseOrders = [],
  equipmentItems = [],
  timecards = [],
  crewPrivateMap = {},
  deptPackages = [],
  scenes = [],
  onUpdateHotCost,
  onUpdateBudgetItem,
  onDeleteBudgetItem,
  onPrintBudget,
  onCreateBudgetItem,
  onCreatePurchaseOrder,
  onUpdatePurchaseOrderStatus,
  onDeletePurchaseOrder,
}) => {
  const { chartTheme } = useWorkspace();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftPlanned, setDraftPlanned] = useState<number>(0);
  const [draftActual, setDraftActual] = useState<number>(0);
  const [draftHot, setDraftHot] = useState<number>(0);
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showAddPo, setShowAddPo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Add Budget line item state
  const [accountCode, setAccountCode] = useState('2500');
  const [category, setCategory] = useState<BudgetItem['category']>('BTL');
  const [department, setDepartment] = useState<DepartmentId>('production');
  const [title, setTitle] = useState('');
  const [plannedToman, setPlannedToman] = useState(250_000_000);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Add PO state
  const [poNumber, setPoNumber] = useState(`PO-${toPersianDigits(100 + purchaseOrders.length + 1)}`);
  const [poVendor, setPoVendor] = useState('');
  const [poTitle, setPoTitle] = useState('');
  const [poBudgetItemId, setPoBudgetItemId] = useState(budgetItems[0]?.itemId ?? '');
  const [poDepartment, setPoDepartment] = useState<DepartmentId>('production');
  const [poAmount, setPoAmount] = useState(12_000_000);
  const [poShootDay, setPoShootDay] = useState(1);
  const [poReceiptUrl, setPoReceiptUrl] = useState('');
  const [poReceiptFile, setPoReceiptFile] = useState<File | null>(null);
  const [savingPo, setSavingPo] = useState(false);

  // Receipt Preview Modal
  const [receiptPreviewSrc, setReceiptPreviewSrc] = useState<string | null>(null);

  const totals = useMemo(() => {
    const planned = budgetItems.reduce((s, i) => s + i.plannedToman, 0);
    const actual = budgetItems.reduce((s, i) => s + i.actualToman, 0);
    const hot = budgetItems.reduce((s, i) => s + i.hotCostToman, 0);
    const projected = actual + hot;
    const variance = projected - planned;
    const variancePct = planned > 0 ? Math.round((variance / planned) * 100) : 0;
    return { planned, actual, hot, projected, variance, variancePct };
  }, [budgetItems]);

  const financialKpis = useMemo(
    () => calculateFinancialKpis(budgetItems, deptPackages, scenes),
    [budgetItems, deptPackages, scenes]
  );

  // Live Cross-Module Hot Cost Suggestion (Equipment Burn + Timecard OT + Unpaid POs)
  const liveHotSuggestion = useMemo(() => {
    const eqBurn = computeEquipmentRentalSummary(equipmentItems).activeDailyBurnToman;
    const tcOtBurn = timecards
      .filter((tc) => tc.status !== 'approved')
      .reduce((acc, tc) => {
        const priv = crewPrivateMap[tc.memberId];
        if (!priv) return acc;
        const m = computeTimecardMetrics(
          tc.callIn,
          tc.mealOut,
          tc.mealIn,
          tc.wrapOut,
          priv.dailyRateToman
        );
        return acc + m.estimatedPayToman;
      }, 0);
    const openPoBurn = purchaseOrders
      .filter((p) => p.status !== 'paid')
      .reduce((acc, p) => acc + p.amountToman, 0);

    return {
      eqBurn,
      tcOtBurn,
      openPoBurn,
      totalSuggested: eqBurn + tcOtBurn + openPoBurn,
    };
  }, [equipmentItems, timecards, crewPrivateMap, purchaseOrders]);

  const chartData = useMemo(() => {
    return budgetItems.map((item) => ({
      name: item.accountCode,
      title: item.title,
      مصوب: Math.round(item.plannedToman / 1_000_000),
      واقعی: Math.round(item.actualToman / 1_000_000),
      هزینه_داغ: Math.round(item.hotCostToman / 1_000_000),
    }));
  }, [budgetItems]);

  const startEdit = (item: BudgetItem) => {
    setEditingId(item.itemId);
    setDraftTitle(item.title);
    setDraftPlanned(item.plannedToman);
    setDraftActual(item.actualToman);
    setDraftHot(item.hotCostToman);
    setDraftNotes(item.notes ?? '');
    setConfirmDeleteItemId(null);
  };

  const commitEdit = async (item: BudgetItem) => {
    setSaving(true);
    try {
      if (onUpdateBudgetItem) {
        await onUpdateBudgetItem(item.itemId, {
          title: draftTitle.trim() || item.title,
          plannedToman: Math.max(0, Number(draftPlanned) || 0),
          actualToman: Math.max(0, Number(draftActual) || 0),
          hotCostToman: Math.max(0, Number(draftHot) || 0),
          notes: draftNotes.trim(),
        });
      } else {
        await onUpdateHotCost(item, draftActual, draftHot);
      }
      setEditingId(null);
      setToast(`ردیف «${draftTitle.trim() || item.title}» به‌روزرسانی شد.`);
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateBudgetItem({
        accountCode: accountCode.trim() || '2900',
        category,
        department,
        title: title.trim(),
        plannedToman: Number(plannedToman) || 0,
        actualToman: 0,
        hotCostToman: 0,
        notes: notes.trim(),
      });
      setTitle('');
      setNotes('');
      setShowAdd(false);
      setToast('ردیف بودجه جدید ثبت شد.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreatePurchaseOrder || !poTitle.trim() || !poVendor.trim()) return;
    setSavingPo(true);
    try {
      let receiptLocalMediaId: string | undefined;
      if (poReceiptFile) {
        const saved = await saveLocalMediaFile(poReceiptFile);
        receiptLocalMediaId = saved.id;
      }
      const targetBudget =
        budgetItems.find((b) => b.itemId === poBudgetItemId) ?? budgetItems[0];
      await onCreatePurchaseOrder({
        budgetItemId: targetBudget?.itemId || 'general',
        accountCode: targetBudget?.accountCode || poNumber.trim() || '2100',
        vendorName: poVendor.trim(),
        description: poTitle.trim(),
        amountToman: Math.max(0, Number(poAmount) || 0),
        dateIso: new Date().toISOString().slice(0, 10),
        status: 'pending',
        receiptUrl: sanitizeMediaUrl(poReceiptUrl) ?? undefined,
        receiptLocalMediaId,
      });
      setPoVendor('');
      setPoTitle('');
      setPoReceiptUrl('');
      setPoReceiptFile(null);
      setShowAddPo(false);
      setToast('سند خرید (PO) جدید در دفتر تنخواه L1 ثبت شد.');
    } finally {
      setSavingPo(false);
    }
  };

  const handleOpenReceipt = async (po: PurchaseOrder) => {
    if (po.receiptLocalMediaId) {
      const url = await resolveLocalMediaObjectUrl(po.receiptLocalMediaId);
      if (url) {
        setReceiptPreviewSrc(url);
        return;
      }
    }
    const safe = sanitizeMediaUrl(po.receiptUrl);
    if (safe) {
      setReceiptPreviewSrc(safe);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      'clacket-budget-hotcost.csv',
      ['کد حساب', 'دسته', 'دپارتمان', 'شرح ردیف', 'مصوب (تومان)', 'واقعی (تومان)', 'هزینه داغ (تومان)', 'یادداشت'],
      budgetItems.map((i) => [
        i.accountCode,
        CATEGORY_LABELS[i.category],
        DEPARTMENT_LABELS[i.department],
        i.title,
        i.plannedToman,
        i.actualToman,
        i.hotCostToman,
        i.notes ?? '',
      ])
    );
    setToast('جدول بودجه و هزینه داغ با فرمت CSV اکسل دانلود شد.');
  };

  return (
    <div className="studio-stack">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-accent-text font-medium mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>بخش محرمانه مالی — دسترسی انحصاری سطح L1</span>
          </div>
          <h1 className="font-display text-xl font-bold text-ink">
            بودجه‌بندی ATL/BTL، هزینه داغ (Hot Cost) و دفتر اسناد خرید (PO)
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            کنترل لحظه‌ای هزینه‌های واقعی، کرایه تجهیزات، اضافه‌کاری تایم‌کارت‌ها و فاکتورهای خرید به تومان
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onPrintBudget && (
            <button
              type="button"
              onClick={onPrintBudget}
              className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-ink hover:border-accent-border inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-accent-text" />
              چاپ بودجه
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-ink hover:border-accent-border inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent-text" />
            خروجی اکسل CSV
          </button>
          {onCreatePurchaseOrder && (
            <button
              type="button"
              onClick={() => setShowAddPo((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-accent-border bg-accent-soft text-accent-text text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-accent hover:text-accent-ink transition"
            >
              <Receipt className="w-3.5 h-3.5" />
              ثبت سند خرید (PO)
            </button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => setShowAdd((v) => !v)}
            className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            افزودن ردیف بودجه
          </motion.button>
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

      {/* Top Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="studio-surface rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-ink-secondary">بودجه مصوب کل</div>
          <div className="text-lg font-bold text-ink tabular-nums-mono">
            {formatToman(totals.planned, true)}
          </div>
          <div className="text-[11px] text-ink-muted tabular-nums-mono">
            {formatToman(totals.planned)}
          </div>
        </div>

        <div className="studio-surface rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-ink-secondary">پرداختی واقعی تا امروز</div>
          <div className="text-lg font-bold text-emerald-500 tabular-nums-mono">
            {formatToman(totals.actual, true)}
          </div>
          <div className="text-[11px] text-ink-muted tabular-nums-mono">
            {toPersianDigits(Math.round((totals.actual / Math.max(1, totals.planned)) * 100))}٪ از کل بودجه
          </div>
        </div>

        <div className="studio-surface border-accent-border rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-accent-text inline-flex items-center gap-1 font-medium">
            <Flame className="w-3.5 h-3.5" /> هزینه داغ روزانه (Hot Cost)
          </div>
          <div className="text-lg font-bold text-accent-text tabular-nums-mono">
            {formatToman(totals.hot, true)}
          </div>
          <div className="text-[11px] text-ink-secondary">
            تعهدات و اضافه‌کاری‌های ثبت‌شده سر صحنه
          </div>
        </div>

        <div className="studio-surface rounded-2xl p-5 space-y-1.5">
          <div className="text-xs text-ink-secondary">مانده / انحراف پیش‌بینی‌شده</div>
          <div
            className={`text-lg font-bold tabular-nums-mono ${
              totals.variance > 0 ? 'text-rose-500' : 'text-emerald-500'
            }`}
          >
            {totals.variance > 0 ? '+' : ''}
            {formatToman(totals.variance, true)}
          </div>
          <div className="text-[11px] text-ink-muted tabular-nums-mono">
            جمع واقعی + داغ: {formatToman(totals.projected, true)} ({toPersianDigits(totals.variancePct)}٪)
          </div>
        </div>
      </div>

      {/* V4 Unit Economics & Package Commitment Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="studio-surface rounded-2xl px-5 py-3.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-ink-secondary">تعهد پکیج‌های تجهیزات دپارتمان‌ها</div>
            <div className="text-base font-bold text-ink tabular-nums-mono mt-0.5">
              {formatToman(financialKpis.packagesTotalToman, true)}
            </div>
          </div>
          <span className="text-[10px] font-semibold text-sky-400 bg-sky-500/10 border border-sky-500/30 rounded-lg px-2 py-1 tabular-nums-mono">
            {toPersianDigits(deptPackages.length)} پکیج
          </span>
        </div>

        <div className="studio-surface rounded-2xl px-5 py-3.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-ink-secondary">مصرف ذخیره احتیاطی (Contingency)</div>
            <div className="text-base font-bold text-amber-400 tabular-nums-mono mt-0.5">
              {toPersianDigits(financialKpis.contingencyBurnPercent)}٪
            </div>
          </div>
          <span className="text-[11px] text-ink-muted tabular-nums-mono">
            {formatToman(financialKpis.contingencyUsedToman, true)} / {formatToman(financialKpis.contingencyPlannedToman, true)}
          </span>
        </div>

        <div className="studio-surface rounded-2xl px-5 py-3.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-ink-secondary">بهای برآوردی هر هشتم صفحه فیلم‌نامه</div>
            <div className="text-base font-bold text-emerald-400 tabular-nums-mono mt-0.5">
              {formatToman(financialKpis.costPerEighthToman, true)}
            </div>
          </div>
          <span className="text-[10px] text-ink-muted">شاخص بهای سکانس</span>
        </div>
      </div>

      {/* Live Cross-Module Hot Cost Pulse Banner */}
      {liveHotSuggestion.totalSuggested > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Flame className="w-4 h-4" />
              پایش خودکار تعهدات زنده از ماژول‌های تجهیزات، تایم‌کارت و PO:
            </div>
            <div className="flex flex-wrap items-center gap-3 text-ink-secondary tabular-nums-mono">
              <span>کرایه تجهیزات فعال: {formatToman(liveHotSuggestion.eqBurn, true)}</span>
              <span>·</span>
              <span>تایم‌کارت‌های باز: {formatToman(liveHotSuggestion.tcOtBurn, true)}</span>
              <span>·</span>
              <span>اسناد خرید (PO) تسویه‌نشده: {formatToman(liveHotSuggestion.openPoBurn, true)}</span>
            </div>
          </div>
          <div className="text-left shrink-0 tabular-nums-mono">
            <div className="text-[11px] text-ink-muted">جمع تعهدات زنده صحنه</div>
            <div className="text-sm font-black text-amber-300">
              {formatToman(liveHotSuggestion.totalSuggested, true)}
            </div>
          </div>
        </div>
      )}

      {/* Add Budget Form */}
      <AnimatePresence>
        {showAdd && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={handleAdd}
            className="studio-surface border-accent-border studio-card-pad rounded-2xl grid grid-cols-1 md:grid-cols-6 gap-3"
          >
            <div>
              <label className="block text-xs text-ink-secondary mb-1">کد حساب</label>
              <input
                value={accountCode}
                onChange={(e) => setAccountCode(e.target.value)}
                className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">دسته‌بندی</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BudgetItem['category'])}
                className="w-full h-9 px-2 rounded-xl studio-input text-xs"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">دپارتمان</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as DepartmentId)}
                className="w-full h-9 px-2 rounded-xl studio-input text-xs"
              >
                {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-ink-secondary mb-1">شرح ردیف هزینه</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً جلوه‌های ویژه میدانی و بدلکاری"
                className="w-full h-9 px-3 rounded-xl studio-input text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">بودجه مصوب (تومان)</label>
              <input
                type="number"
                value={plannedToman}
                onChange={(e) => setPlannedToman(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl studio-input text-xs tabular-nums-mono"
              />
            </div>
            <div className="md:col-span-4">
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="یادداشت مالی (اختیاری)"
                className="w-full h-9 px-3 rounded-xl studio-input text-xs"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 text-xs text-ink-secondary hover:text-ink cursor-pointer"
              >
                انصراف
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                disabled={saving}
                className="px-4 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                ثبت ردیف
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Add PO Form */}
      <AnimatePresence>
        {showAddPo && onCreatePurchaseOrder && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={handleAddPo}
            className="studio-surface border-accent-border studio-card-pad rounded-2xl space-y-3 text-xs"
          >
            <div className="font-display font-bold text-ink">ثبت سند خرید / فاکتور تنخواه جدید (PO)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-ink-secondary mb-1">شماره سند (PO#)</label>
                <input
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-ink-secondary mb-1">فروشنده / تامین‌کننده *</label>
                <input
                  required
                  value={poVendor}
                  onChange={(e) => setPoVendor(e.target.value)}
                  placeholder="مثلاً: کیترینگ صحنه پارس"
                  className="w-full h-9 px-3 rounded-xl studio-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-ink-secondary mb-1">شرح خرید / هزینه *</label>
                <input
                  required
                  value={poTitle}
                  onChange={(e) => setPoTitle(e.target.value)}
                  placeholder="مثلاً: پذیرایی شب‌کاری + خرید باتری V-Mount"
                  className="w-full h-9 px-3 rounded-xl studio-input"
                />
              </div>
              <div>
                <label className="block text-ink-secondary mb-1">ردیف بودجه مرتبط</label>
                <select
                  value={poBudgetItemId}
                  onChange={(e) => setPoBudgetItemId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl studio-input"
                >
                  {budgetItems.map((b) => (
                    <option key={b.itemId} value={b.itemId}>
                      {b.accountCode} — {b.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-ink-secondary mb-1">دپارتمان</label>
                <select
                  value={poDepartment}
                  onChange={(e) => setPoDepartment(e.target.value as DepartmentId)}
                  className="w-full h-9 px-2.5 rounded-xl studio-input"
                >
                  {Object.entries(DEPARTMENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-ink-secondary mb-1">مبلغ فاکتور (تومان)</label>
                <input
                  type="number"
                  min={0}
                  value={poAmount}
                  onChange={(e) => setPoAmount(Number(e.target.value) || 0)}
                  className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                />
              </div>
              <div>
                <label className="block text-ink-secondary mb-1">روز فیلم‌برداری</label>
                <input
                  type="number"
                  min={1}
                  value={poShootDay}
                  onChange={(e) => setPoShootDay(Number(e.target.value) || 1)}
                  className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-line bg-surface-elevated/40 p-3">
              <div>
                <label className="flex items-center gap-1 text-[11px] text-ink-secondary mb-1">
                  <Upload className="w-3.5 h-3.5 text-accent-text" />
                  تصویر رسید / فاکتور (آپلود محلی)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setPoReceiptFile(e.target.files?.[0] ?? null)}
                  className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-accent-text"
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-secondary mb-1">
                  یا لینک مستقیم فاکتور (https://)
                </label>
                <input
                  dir="ltr"
                  value={poReceiptUrl}
                  onChange={(e) => setPoReceiptUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-8 px-2.5 rounded-lg studio-input text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddPo(false)}
                className="px-3 py-1.5 text-ink-secondary hover:text-ink cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingPo}
                className="px-4 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold cursor-pointer disabled:opacity-60"
              >
                {savingPo ? 'در حال ثبت...' : 'ثبت سند PO'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Recharts Comparison Chart */}
      <div className="studio-surface studio-card-pad rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-ink">
            مقایسه مصوب در برابر واقعی و هزینه داغ (میلیون تومان)
          </h2>
          <span className="text-xs text-ink-muted">کد حساب‌های ATL / BTL / POST</span>
        </div>
        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} />
              <XAxis dataKey="name" stroke={chartTheme.axisStroke} fontSize={12} />
              <YAxis stroke={chartTheme.axisStroke} fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: chartTheme.tooltipBg,
                  border: `1px solid ${chartTheme.tooltipBorder}`,
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: chartTheme.tooltipText,
                }}
              />
              <Bar dataKey="مصوب" fill={chartTheme.mutedBarHex} radius={[5, 5, 0, 0]} />
              <Bar dataKey="واقعی" fill={chartTheme.emeraldHex} stackId="spend" />
              <Bar
                dataKey="هزینه_داغ"
                fill={chartTheme.accentHex}
                stackId="spend"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Inline Editable Budget & Hot Cost Table */}
      <div className="studio-surface rounded-2xl overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="border-b border-line text-[11px] text-ink-muted">
              <th className="py-3 px-4 font-medium">حساب و شرح ردیف</th>
              <th className="py-3 px-3 font-medium">دسته</th>
              <th className="py-3 px-3 font-medium">مصوب (تومان)</th>
              <th className="py-3 px-3 font-medium">واقعی (تومان)</th>
              <th className="py-3 px-3 font-medium">هزینه داغ (Hot Cost)</th>
              <th className="py-3 px-3 font-medium">وضعیت انحراف</th>
              <th className="py-3 px-4 font-medium text-left">ویرایش سریع</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-xs">
            {budgetItems.map((item) => {
              const committed = item.actualToman + item.hotCostToman;
              const ratio = item.plannedToman > 0 ? committed / item.plannedToman : 0;
              const variancePct = Math.round((ratio - 1) * 100);
              const isOverrun = ratio > 1.05;
              const isWarning = ratio >= 0.9 && !isOverrun;
              const isEditing = editingId === item.itemId;

              return (
                <tr
                  key={item.itemId}
                  className={`transition-colors ${
                    isOverrun
                      ? 'bg-rose-500/8'
                      : isWarning
                      ? 'bg-amber-500/8'
                      : 'hover:bg-surface-hover'
                  }`}
                >
                  <td className="py-3 px-4">
                    {isEditing && onUpdateBudgetItem ? (
                      <div className="space-y-1.5">
                        <input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          className="w-full min-w-[160px] h-8 px-2 rounded-lg studio-input text-xs"
                        />
                        <input
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder="یادداشت..."
                          className="w-full min-w-[160px] h-7 px-2 rounded-lg studio-input text-[11px]"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="font-medium text-ink">
                          <span className="tabular-nums-mono text-accent-text ml-2 font-semibold">
                            {item.accountCode}
                          </span>
                          {item.title}
                        </div>
                        {item.notes && (
                          <div className="text-[11px] text-ink-muted mt-0.5">{item.notes}</div>
                        )}
                      </>
                    )}
                  </td>
                  <td className="py-3 px-3 text-ink-secondary whitespace-nowrap">
                    {CATEGORY_LABELS[item.category]}
                  </td>
                  <td className="py-3 px-3 tabular-nums-mono text-ink-secondary whitespace-nowrap">
                    {isEditing && onUpdateBudgetItem ? (
                      <input
                        type="number"
                        value={draftPlanned}
                        onChange={(e) => setDraftPlanned(Number(e.target.value))}
                        className="w-32 h-8 px-2 rounded-lg studio-input text-xs tabular-nums-mono"
                      />
                    ) : (
                      formatToman(item.plannedToman, true)
                    )}
                  </td>
                  <td className="py-3 px-3 tabular-nums-mono text-ink whitespace-nowrap">
                    {isEditing ? (
                      <input
                        type="number"
                        value={draftActual}
                        onChange={(e) => setDraftActual(Number(e.target.value))}
                        className="w-32 h-8 px-2 rounded-lg studio-input text-xs tabular-nums-mono"
                      />
                    ) : (
                      formatToman(item.actualToman, true)
                    )}
                  </td>
                  <td className="py-3 px-3 tabular-nums-mono text-accent-text font-medium whitespace-nowrap">
                    {isEditing ? (
                      <input
                        type="number"
                        value={draftHot}
                        onChange={(e) => setDraftHot(Number(e.target.value))}
                        className="w-32 h-8 px-2 rounded-lg studio-input border-accent-border text-xs tabular-nums-mono"
                      />
                    ) : (
                      formatToman(item.hotCostToman, true)
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {isOverrun ? (
                      <span className="text-rose-500 inline-flex items-center gap-1 font-medium tabular-nums-mono">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        +{toPersianDigits(variancePct)}٪ سرریز بودجه
                      </span>
                    ) : isWarning ? (
                      <span className="text-amber-500 tabular-nums-mono font-medium">
                        {toPersianDigits(Math.round(ratio * 100))}٪ مصرف (آستانه هشدار)
                      </span>
                    ) : (
                      <span className="text-emerald-500 tabular-nums-mono font-medium">
                        {toPersianDigits(Math.round(ratio * 100))}٪ کنترل‌شده
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-left whitespace-nowrap">
                    {isEditing ? (
                      <div className="inline-flex items-center gap-2">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          disabled={saving}
                          onClick={() => commitEdit(item)}
                          className="px-2.5 py-1 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Save className="w-3 h-3" /> ذخیره
                        </motion.button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-ink-secondary hover:text-ink cursor-pointer"
                        >
                          لغو
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="text-accent-text hover:underline underline-offset-4 cursor-pointer font-medium inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          ویرایش
                        </button>
                        {onDeleteBudgetItem && (
                          confirmDeleteItemId === item.itemId ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteBudgetItem(item.itemId);
                                setConfirmDeleteItemId(null);
                                setToast(`ردیف «${item.title}» حذف شد.`);
                              }}
                              className="rounded-lg bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                            >
                              تایید حذف
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItemId(item.itemId)}
                              title="حذف ردیف بودجه"
                              className="p-1 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Purchase Orders (PO) & Petty Cash Ledger (L1 Only) */}
      <div className="studio-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-accent-text" />
            <h2 className="font-display text-sm font-bold text-ink">
              دفتر اسناد خرید و تنخواه (Purchase Orders — {toPersianDigits(purchaseOrders.length)} سند)
            </h2>
          </div>
          <span className="text-xs text-ink-muted tabular-nums-mono">
            جمع کل POها:{' '}
            {formatToman(
              purchaseOrders.reduce((s, p) => s + p.amountToman, 0),
              true
            )}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-line text-[11px] text-ink-muted">
                <th className="py-3 px-4 font-medium">شماره و شرح خرید</th>
                <th className="py-3 px-3 font-medium">فروشنده</th>
                <th className="py-3 px-3 font-medium">دپارتمان / روز</th>
                <th className="py-3 px-3 font-medium">مبلغ (تومان)</th>
                <th className="py-3 px-3 font-medium">وضعیت</th>
                <th className="py-3 px-4 font-medium text-left">رسید / حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-xs">
              {purchaseOrders.map((po) => {
                const hasReceipt = Boolean(po.receiptLocalMediaId || sanitizeMediaUrl(po.receiptUrl));
                return (
                  <tr key={po.poId} className="hover:bg-surface-hover transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink">
                        <span className="tabular-nums-mono text-accent-text ml-2">
                          #{po.accountCode}
                        </span>
                        {po.description}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-ink-secondary">{po.vendorName}</td>
                    <td className="py-3 px-3 text-ink-secondary whitespace-nowrap tabular-nums-mono">
                      {po.dateIso}
                    </td>
                    <td className="py-3 px-3 tabular-nums-mono font-semibold text-ink whitespace-nowrap">
                      {formatToman(po.amountToman, true)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {onUpdatePurchaseOrderStatus ? (
                        <select
                          aria-label={`وضعیت ${po.description}`}
                          value={po.status}
                          onChange={(e) =>
                            onUpdatePurchaseOrderStatus(
                              po.poId,
                              e.target.value as PurchaseOrder['status']
                            )
                          }
                          className={`h-7 px-2 rounded-lg border text-[11px] font-bold focus:outline-none ${PO_STATUS_META[po.status].cls}`}
                        >
                          <option value="pending">در انتظار تایید</option>
                          <option value="approved">تاییدشده</option>
                          <option value="paid">پرداخت‌شده</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${PO_STATUS_META[po.status].cls}`}
                        >
                          {PO_STATUS_META[po.status].label}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-left whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {hasReceipt && (
                          <button
                            type="button"
                            onClick={() => handleOpenReceipt(po)}
                            className="inline-flex items-center gap-1 text-accent-text hover:underline cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            رسید
                          </button>
                        )}
                        {onDeletePurchaseOrder && (
                          <button
                            type="button"
                            onClick={() => onDeletePurchaseOrder(po.poId)}
                            className="p-1 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receipt Preview Modal */}
      {receiptPreviewSrc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-line studio-surface p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <span className="text-sm font-bold text-ink">تصویر فاکتور / رسید خرید</span>
              <button
                type="button"
                onClick={() => setReceiptPreviewSrc(null)}
                className="p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={receiptPreviewSrc}
              alt="رسید خرید"
              className="mx-auto max-h-[70vh] rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
