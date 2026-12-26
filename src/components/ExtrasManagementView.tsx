import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSignature,
  Plus,
  Trash2,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  EXTRA_STATUS_LABELS,
  ExtraPerson,
  ExtraStatus,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import { formatToman, toPersianDigits } from '../utils/jalali';

interface ExtrasManagementViewProps {
  effectiveRole: RoleLevel;
  crewCount: number;
  extras: ExtraPerson[];
  scenes: ScheduleScene[];
  onCreateExtra: (
    payload: Omit<ExtraPerson, 'extraId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateExtra: (
    extraId: string,
    patch: Partial<Pick<ExtraPerson, 'status' | 'voucherSigned' | 'wardrobeNote' | 'makeupNote'>>
  ) => Promise<void>;
  onDeleteExtra: (extraId: string) => Promise<void>;
}

const PIPELINE_ORDER: ExtraStatus[] = ['waiting', 'makeup', 'wardrobe', 'on_set', 'settled'];

export const ExtrasManagementView: React.FC<ExtrasManagementViewProps> = ({
  effectiveRole,
  crewCount,
  extras,
  scenes,
  onCreateExtra,
  onUpdateExtra,
  onDeleteExtra,
}) => {
  const canCreateOrDelete = effectiveRole === 'L1' || effectiveRole === 'L2';
  const isL1 = effectiveRole === 'L1';

  const days = useMemo(() => {
    const set = new Set<number>([
      ...scenes.map((s) => s.shootDay),
      ...extras.map((e) => e.shootDay),
    ]);
    return Array.from(set).sort((a, b) => a - b);
  }, [scenes, extras]);

  const [selectedDay, setSelectedDay] = useState<number>(days[0] ?? 12);
  const [statusFilter, setStatusFilter] = useState<ExtraStatus | 'all'>('all');
  const [showForm, setShowForm] = useState(false);

  const [fullName, setFullName] = useState('');
  const [nationalIdMasked, setNationalIdMasked] = useState('001-***-0000');
  const [phone, setPhone] = useState('0912-000-0000');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [ageGroup, setAgeGroup] = useState<'child' | 'young' | 'adult' | 'senior'>('adult');
  const [clothingSize, setClothingSize] = useState('L');
  const [shoeSize, setShoeSize] = useState('42');
  const [assignedScene, setAssignedScene] = useState(scenes[0]?.sceneNumber ?? '12A');
  const [callTime, setCallTime] = useState('13:30');
  const [dailyFeeToman, setDailyFeeToman] = useState(2_800_000);
  const [wardrobeNote, setWardrobeNote] = useState('');
  const [makeupNote, setMakeupNote] = useState('');

  const dayExtras = useMemo(
    () => extras.filter((e) => e.shootDay === selectedDay),
    [extras, selectedDay]
  );

  const visibleExtras = useMemo(() => {
    if (statusFilter === 'all') return dayExtras;
    return dayExtras.filter((e) => e.status === statusFilter);
  }, [dayExtras, statusFilter]);

  const signedVoucherCount = useMemo(
    () => dayExtras.filter((e) => e.voucherSigned).length,
    [dayExtras]
  );

  const totalDayPayout = useMemo(
    () => dayExtras.reduce((acc, e) => acc + e.dailyFeeToman, 0),
    [dayExtras]
  );

  const cateringTotal = crewCount + dayExtras.length;

  const sizeBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of dayExtras) {
      map.set(ex.clothingSize, (map.get(ex.clothingSize) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [dayExtras]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    await onCreateExtra({
      fullName: fullName.trim(),
      nationalIdMasked: nationalIdMasked.trim() || '001-***-0000',
      phone: phone.trim() || '0912-000-0000',
      gender,
      ageGroup,
      clothingSize,
      shoeSize,
      assignedScenes: [assignedScene],
      shootDay: selectedDay,
      callTime,
      status: 'waiting',
      voucherSigned: false,
      dailyFeeToman: Number(dailyFeeToman) || 0,
      wardrobeNote: wardrobeNote.trim() || 'لباس هماهنگ با پالت صحنه',
      makeupNote: makeupNote.trim() || 'گریم عادی',
    });
    setFullName('');
    setWardrobeNote('');
    setMakeupNote('');
    setShowForm(false);
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header */}
      <div className="studio-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-ink font-display">
              مدیریت هنروران، تدارکات کترینگ و واچر دستمزد (Extras Wrangler)
            </h1>
            <p className="text-xs text-ink-muted">
              رهگیری ۵ مرحله پذیرش تا تسویه، آمار دقیق سایز لباس و سرجمع غذای سر صحنه
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="انتخاب روز فیلم‌برداری هنروران"
            value={selectedDay}
            onChange={(e) => setSelectedDay(Number(e.target.value))}
            className="h-9 px-3 rounded-xl studio-input text-xs"
          >
            {days.map((d) => (
              <option key={d} value={d}>
                روز فیلم‌برداری {toPersianDigits(d)}
              </option>
            ))}
          </select>

          {canCreateOrDelete && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="h-9 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>ثبت هنرور جدید</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-muted flex items-center justify-between">
            <span>هنروران روز {toPersianDigits(selectedDay)}</span>
            <Users className="w-4 h-4 text-accent-text" />
          </div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(dayExtras.length)} نفر
          </div>
          <p className="text-[11px] text-ink-muted">
            مستقر در صحنه: {toPersianDigits(dayExtras.filter((e) => e.status === 'on_set').length)} نفر
          </p>
        </div>

        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-muted flex items-center justify-between">
            <span>آمار کترینگ (عوامل + هنروران)</span>
            <Utensils className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(cateringTotal)} پرس
          </div>
          <p className="text-[11px] text-ink-muted">
            {toPersianDigits(crewCount)} عامل اصلی + {toPersianDigits(dayExtras.length)} هنرور
          </p>
        </div>

        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-muted flex items-center justify-between">
            <span>واچرهای امضاشده</span>
            <FileSignature className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(signedVoucherCount)} از {toPersianDigits(dayExtras.length)}
          </div>
          <p className="text-[11px] text-ink-muted">
            تفکیک سایز:{' '}
            {sizeBreakdown.length
              ? sizeBreakdown.map(([sz, cnt]) => `${sz}(${toPersianDigits(cnt)})`).join(' · ')
              : '—'}
          </p>
        </div>

        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-muted flex items-center justify-between">
            <span>{isL1 ? 'برآورد تسویه روز (L1)' : 'دسترسی مالی'}</span>
            <Wallet className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">
            {isL1 ? formatToman(totalDayPayout) : 'محرمانه (ویژه L1)'}
          </div>
          <p className="text-[11px] text-ink-muted">
            {isL1 ? 'مجموع دستمزد روزانه هنروران روز انتخابی' : 'مبالغ تسویه فقط برای تهیه‌کننده قابل مشاهده است'}
          </p>
        </div>
      </div>

      {/* Add Form */}
      {showForm && canCreateOrDelete && (
        <form onSubmit={handleSubmit} className="studio-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-ink font-display">ثبت هنرور جدید برای روز {toPersianDigits(selectedDay)}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="شماره تماس"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'male' | 'female')}
              className="h-9 px-3 rounded-lg studio-input"
            >
              <option value="male">آقا</option>
              <option value="female">خانم</option>
            </select>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value as 'child' | 'young' | 'adult' | 'senior')}
              className="h-9 px-3 rounded-lg studio-input"
            >
              <option value="child">کودک</option>
              <option value="young">جوان</option>
              <option value="adult">میانسال</option>
              <option value="senior">سالمند</option>
            </select>
            <input
              type="text"
              value={clothingSize}
              onChange={(e) => setClothingSize(e.target.value)}
              placeholder="سایز لباس (S/M/L/XL)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={shoeSize}
              onChange={(e) => setShoeSize(e.target.value)}
              placeholder="سایز کفش"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={assignedScene}
              onChange={(e) => setAssignedScene(e.target.value)}
              placeholder="شماره سکانس (مثلاً 12A)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={callTime}
              onChange={(e) => setCallTime(e.target.value)}
              placeholder="ساعت حضور (۱۳:۳۰)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="number"
              value={dailyFeeToman}
              onChange={(e) => setDailyFeeToman(Number(e.target.value))}
              placeholder="دستمزد روزانه (تومان)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={wardrobeNote}
              onChange={(e) => setWardrobeNote(e.target.value)}
              placeholder="یادداشت لباس"
              className="h-9 px-3 rounded-lg studio-input sm:col-span-2"
            />
            <input
              type="text"
              value={makeupNote}
              onChange={(e) => setMakeupNote(e.target.value)}
              placeholder="یادداشت گریم"
              className="h-9 px-3 rounded-lg studio-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-9 px-4 rounded-xl bg-surface-elevated border border-line text-xs text-ink-secondary cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-accent text-accent-ink text-xs font-bold cursor-pointer"
            >
              ذخیره در لیست هنروران
            </button>
          </div>
        </form>
      )}

      {/* Status Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-accent text-accent-ink font-semibold'
              : 'studio-surface text-ink-secondary hover:text-ink'
          }`}
        >
          همه ({toPersianDigits(dayExtras.length)})
        </button>
        {PIPELINE_ORDER.map((st) => {
          const count = dayExtras.filter((e) => e.status === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                statusFilter === st
                  ? 'bg-accent text-accent-ink font-semibold'
                  : 'studio-surface text-ink-secondary hover:text-ink'
              }`}
            >
              {EXTRA_STATUS_LABELS[st].label} ({toPersianDigits(count)})
            </button>
          );
        })}
      </div>

      {/* Extras List */}
      <div className="space-y-2.5">
        {visibleExtras.length === 0 ? (
          <div className="studio-surface rounded-2xl p-10 text-center text-xs text-ink-muted">
            هنروری با این فیلتر برای روز {toPersianDigits(selectedDay)} ثبت نشده است.
          </div>
        ) : (
          visibleExtras.map((ex) => {
            const stMeta = EXTRA_STATUS_LABELS[ex.status];
            const currentIdx = PIPELINE_ORDER.indexOf(ex.status);
            const nextStatus =
              currentIdx >= 0 && currentIdx + 1 < PIPELINE_ORDER.length
                ? PIPELINE_ORDER[currentIdx + 1]
                : PIPELINE_ORDER[0];
            return (
              <div
                key={ex.extraId}
                className="studio-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ink">{ex.fullName}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-md border ${stMeta.colorClass}`}>
                      {stMeta.label}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-inset border border-line text-ink-muted tabular-nums-mono">
                      سکانس {ex.assignedScenes.join('، ')} · حضور {ex.callTime}
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums-mono">
                      سایز {ex.clothingSize} / کفش {ex.shoeSize}
                    </span>
                  </div>
                  <div className="text-xs text-ink-secondary flex flex-wrap gap-3">
                    <span>لباس: {ex.wardrobeNote}</span>
                    <span>· گریم: {ex.makeupNote}</span>
                    {isL1 && (
                      <span className="text-accent-text font-semibold tabular-nums-mono">
                        · دستمزد: {formatToman(ex.dailyFeeToman)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onUpdateExtra(ex.extraId, { status: nextStatus })}
                    className="h-9 px-3 rounded-xl bg-accent-soft hover:bg-accent hover:text-accent-ink border border-accent-border text-accent-text text-xs font-bold cursor-pointer transition"
                  >
                    انتقال به: {EXTRA_STATUS_LABELS[nextStatus].label}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateExtra(ex.extraId, { voucherSigned: !ex.voucherSigned })
                    }
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      ex.voucherSigned
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                        : 'bg-surface-elevated border-line text-ink-secondary'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{ex.voucherSigned ? 'واچر امضا شد' : 'تایید واچر'}</span>
                  </button>

                  {canCreateOrDelete && (
                    <button
                      type="button"
                      onClick={() => void onDeleteExtra(ex.extraId)}
                      aria-label={`حذف ${ex.fullName}`}
                      className="h-9 w-9 rounded-xl bg-surface-elevated hover:bg-red-500/10 border border-line text-ink-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
