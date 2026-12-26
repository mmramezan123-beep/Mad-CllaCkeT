import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  Car,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  AvailabilityBlock,
  DepartmentPackage,
  ExtraPerson,
  PackageStatus,
  ProductionLocation,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import { sanitizeMediaUrl } from '../domain/productionEngines';
import {
  resolveLocalMediaObjectUrl,
  saveLocalMediaFile,
} from '../services/localMediaVault';
import { downloadCsvFile } from '../utils/exportFiles';
import { formatToman, toPersianDigits } from '../utils/jalali';
import { PackagesAvailabilityView } from './PackagesAvailabilityView';

interface LocationsScoutingViewProps {
  effectiveRole: RoleLevel;
  locations: ProductionLocation[];
  scenes: ScheduleScene[];
  packages?: DepartmentPackage[];
  availabilities?: AvailabilityBlock[];
  extras?: ExtraPerson[];
  onCreateLocation: (
    payload: Omit<
      ProductionLocation,
      'locationId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onUpdateLocation: (
    locationId: string,
    patch: Partial<
      Pick<
        ProductionLocation,
        | 'name'
        | 'address'
        | 'contactName'
        | 'contactPhone'
        | 'permitStatus'
        | 'powerSpecs'
        | 'parkingNotes'
        | 'soundNotes'
        | 'mapUrl'
        | 'photoUrl'
        | 'localPhotoId'
        | 'dailyFeeToman'
      >
    >
  ) => Promise<void>;
  onDeleteLocation: (locationId: string) => Promise<void>;
  onJumpToCallSheet?: () => void;
  onCreatePackage?: (
    payload: Omit<DepartmentPackage, 'packageId' | 'ownerId' | 'projectId' | 'visibility' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdatePackage?: (
    packageId: string,
    patch: Partial<Pick<DepartmentPackage, 'status' | 'quantityDays' | 'unitCostToman' | 'notes'>>
  ) => Promise<void>;
  onDeletePackage?: (packageId: string) => Promise<void>;
  onCreateAvailability?: (
    payload: Omit<AvailabilityBlock, 'blockId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateAvailability?: (
    blockId: string,
    patch: Partial<Pick<AvailabilityBlock, 'kind' | 'permitRef' | 'notes' | 'shootDaysAffected'>>
  ) => Promise<void>;
  onDeleteAvailability?: (blockId: string) => Promise<void>;
}

const PERMIT_META: Record<
  ProductionLocation['permitStatus'],
  { label: string; cls: string }
> = {
  approved: {
    label: 'مجوز صادرشده',
    cls: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-500',
  },
  pending: {
    label: 'در حال اخذ مجوز',
    cls: 'border-amber-500/40 bg-amber-500/12 text-amber-500',
  },
  expired: {
    label: 'منقضی / نیازمند تمدید',
    cls: 'border-rose-500/40 bg-rose-500/12 text-rose-500',
  },
};

function LocationPhoto({
  photoUrl,
  localPhotoId,
  alt,
}: {
  photoUrl?: string;
  localPhotoId?: string;
  alt: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    async function resolve() {
      if (localPhotoId) {
        const obj = await resolveLocalMediaObjectUrl(localPhotoId);
        if (!cancelled && obj) {
          revoked = obj;
          setSrc(obj);
          return;
        }
      }
      const safe = sanitizeMediaUrl(photoUrl);
      if (!cancelled) setSrc(safe);
    }
    resolve();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [photoUrl, localPhotoId]);

  if (!src) {
    return (
      <div className="h-36 w-full rounded-xl bg-surface-elevated border border-line flex flex-col items-center justify-center text-ink-muted gap-1.5">
        <MapPin className="w-6 h-6 opacity-50" />
        <span className="text-[11px]">بدون عکس بازدید لوکیشن</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="h-36 w-full rounded-xl object-cover border border-line"
    />
  );
}

export const LocationsScoutingView: React.FC<LocationsScoutingViewProps> = ({
  effectiveRole,
  locations,
  scenes,
  packages = [],
  availabilities = [],
  extras = [],
  onCreateLocation,
  onUpdateLocation,
  onDeleteLocation,
  onJumpToCallSheet,
  onCreatePackage,
  onUpdatePackage,
  onDeletePackage,
  onCreateAvailability,
  onUpdateAvailability,
  onDeleteAvailability,
}) => {
  const canManage = effectiveRole === 'L1' || effectiveRole === 'L2';
  const isL1 = effectiveRole === 'L1';

  const [activeSubTab, setActiveSubTab] = useState<'locations' | 'packages'>('locations');
  const [search, setSearch] = useState('');
  const [permitFilter, setPermitFilter] = useState<'all' | ProductionLocation['permitStatus']>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [permitStatus, setPermitStatus] = useState<ProductionLocation['permitStatus']>('pending');
  const [powerNotes, setPowerNotes] = useState('برق سه‌فاز ۳۲ آمپر در دسترس');
  const [parkingNotes, setParkingNotes] = useState('پارکینگ ون تجهیزات در محوطه مجاور');
  const [soundNotes, setSoundNotes] = useState('نیاز به کنترل ترافیک هنگام برداشت صدا');
  const [mapUrl, setMapUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [dailyFeeToman, setDailyFeeToman] = useState(35_000_000);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return locations.filter((l) => {
      if (permitFilter !== 'all' && l.permitStatus !== permitFilter) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q) ||
        l.contactName.toLowerCase().includes(q)
      );
    });
  }, [locations, search, permitFilter]);

  const stats = useMemo(() => {
    const approved = locations.filter((l) => l.permitStatus === 'approved').length;
    const pending = locations.filter((l) => l.permitStatus === 'pending').length;
    const expired = locations.filter((l) => l.permitStatus === 'expired').length;
    const totalFee = locations.reduce((acc, l) => acc + (l.dailyFeeToman ?? 0), 0);
    return { approved, pending, expired, totalFee };
  }, [locations]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) return;
    setSaving(true);
    try {
      let localPhotoId: string | undefined;
      if (photoFile) {
        const saved = await saveLocalMediaFile(photoFile);
        localPhotoId = saved.id;
      }
      await onCreateLocation({
        name: name.trim(),
        address: address.trim(),
        contactName: contactName.trim() || 'مسئول لوکیشن',
        contactPhone: contactPhone.trim() || '—',
        permitStatus,
        powerSpecs: powerNotes.trim(),
        parkingNotes: parkingNotes.trim(),
        soundNotes: soundNotes.trim(),
        mapUrl: sanitizeMediaUrl(mapUrl) ?? undefined,
        photoUrl: sanitizeMediaUrl(photoUrl) ?? undefined,
        localPhotoId,
        dailyFeeToman: isL1 ? Math.max(0, Number(dailyFeeToman) || 0) : 0,
      });
      setName('');
      setAddress('');
      setContactName('');
      setContactPhone('');
      setMapUrl('');
      setPhotoUrl('');
      setPhotoFile(null);
      setModalOpen(false);
      setToast('لوکیشن جدید به بانک لوکیشن‌های پروژه اضافه شد.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      'clacket-locations-scouting.csv',
      [
        'نام لوکیشن',
        'آدرس',
        'وضعیت مجوز',
        'رابط لوکیشن',
        'تلفن',
        'برق',
        'پارکینگ',
        'صدا',
        ...(isL1 ? ['هزینه روزانه (تومان)'] : []),
      ],
      filtered.map((l) => [
        l.name,
        l.address,
        PERMIT_META[l.permitStatus].label,
        l.contactName,
        l.contactPhone ?? '',
        l.powerSpecs,
        l.parkingNotes,
        l.soundNotes,
        ...(isL1 ? [l.dailyFeeToman ?? 0] : []),
      ])
    );
    setToast('لیست لوکیشن‌ها با فرمت CSV اکسل دانلود شد.');
  };

  return (
    <div className="studio-stack">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">
            استودیو لوکیشن‌یابی، مجوزها و لجستیک صحنه
          </h1>
          <p className="text-xs text-ink-secondary mt-1">
            بانک متمرکز لوکیشن‌ها با عکس بازدید (Tech Scout)، وضعیت مجوز، برق و پارکینگ؛ همگام مستقیم با استریپ‌بورد و کال‌شیت
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-accent-border cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent-text" />
            خروجی CSV
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent hover:bg-accent-hover px-4 py-2 text-xs font-bold text-accent-ink cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ثبت لوکیشن جدید
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl studio-surface w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('locations')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'locations'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          لوکیشن‌ها و مجوزها
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('packages')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'packages'
              ? 'bg-accent text-accent-ink'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          پکیج دپارتمان‌ها و تقویم بلک‌اوت
        </button>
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

      {activeSubTab === 'packages' ? (
        <PackagesAvailabilityView
          effectiveRole={effectiveRole}
          packages={packages}
          availabilities={availabilities}
          scenes={scenes}
          extras={extras}
          onCreatePackage={onCreatePackage ?? (async () => {})}
          onUpdatePackage={onUpdatePackage ?? (async () => {})}
          onDeletePackage={onDeletePackage ?? (async () => {})}
          onCreateAvailability={onCreateAvailability ?? (async () => {})}
          onUpdateAvailability={onUpdateAvailability ?? (async () => {})}
          onDeleteAvailability={onDeleteAvailability ?? (async () => {})}
        />
      ) : (
      <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-secondary">کل لوکیشن‌های ثبت‌شده</div>
          <div className="text-xl font-bold text-ink tabular-nums-mono">
            {toPersianDigits(locations.length)} لوکیشن
          </div>
        </div>
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-secondary">مجوز تایید و صادرشده</div>
          <div className="text-xl font-bold text-emerald-500 tabular-nums-mono">
            {toPersianDigits(stats.approved)} مورد
          </div>
        </div>
        <div className="studio-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ink-secondary">در انتظار یا نیازمند تمدید</div>
          <div className="text-xl font-bold text-amber-500 tabular-nums-mono">
            {toPersianDigits(stats.pending + stats.expired)} مورد
          </div>
        </div>
        {isL1 ? (
          <div className="studio-surface rounded-2xl p-4 space-y-1">
            <div className="text-xs text-ink-secondary">مجموع نرخ روزانه لوکیشن‌ها (L1)</div>
            <div className="text-lg font-bold text-accent-text tabular-nums-mono">
              {formatToman(stats.totalFee, true)}
            </div>
          </div>
        ) : (
          <div className="studio-surface rounded-2xl p-4 space-y-1">
            <div className="text-xs text-ink-secondary">سکانس‌های متصل</div>
            <div className="text-xl font-bold text-accent-text tabular-nums-mono">
              {toPersianDigits(scenes.length)} سکانس
            </div>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام لوکیشن، آدرس یا رابط..."
            className="w-full h-9 pr-9 pl-3 rounded-xl studio-input text-xs"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(['all', 'approved', 'pending', 'expired'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setPermitFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                permitFilter === st
                  ? 'bg-accent text-accent-ink'
                  : 'studio-surface text-ink-secondary hover:text-ink'
              }`}
            >
              {st === 'all' ? 'همه' : PERMIT_META[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Location Cards Grid */}
      {filtered.length === 0 ? (
        <div className="studio-surface rounded-2xl p-10 text-center text-xs text-ink-muted">
          لوکیشنی مطابق فیلتر فعلی یافت نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((loc) => {
            const linkedScenes = scenes.filter(
              (s) => s.locationId === loc.locationId || s.location.includes(loc.name)
            );
            const safeMap = sanitizeMediaUrl(loc.mapUrl);
            const permit = PERMIT_META[loc.permitStatus];

            return (
              <div
                key={loc.locationId}
                className="studio-surface rounded-2xl p-4 flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
              >
                <div className="space-y-3">
                  <LocationPhoto
                    photoUrl={loc.photoUrl}
                    localPhotoId={loc.localPhotoId}
                    alt={loc.name}
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-sm font-bold text-ink">{loc.name}</h2>
                      <p className="text-[11px] text-ink-secondary mt-0.5 leading-relaxed">
                        {loc.address}
                      </p>
                    </div>
                    {canManage ? (
                      <select
                        aria-label={`وضعیت مجوز ${loc.name}`}
                        value={loc.permitStatus}
                        onChange={(e) =>
                          onUpdateLocation(loc.locationId, {
                            permitStatus: e.target.value as ProductionLocation['permitStatus'],
                          })
                        }
                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold focus:outline-none ${permit.cls}`}
                      >
                        <option value="approved">مجوز صادرشده</option>
                        <option value="pending">در حال اخذ</option>
                        <option value="expired">منقضی</option>
                      </select>
                    ) : (
                      <span className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold shrink-0 ${permit.cls}`}>
                        {permit.label}
                      </span>
                    )}
                  </div>

                  {/* Technical Scout Specs */}
                  <div className="space-y-1.5 text-[11px] text-ink-secondary bg-surface-elevated/40 rounded-xl p-3 border border-line">
                    <div className="flex items-start gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-ink">برق:</strong> {loc.powerSpecs}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Car className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-ink">پارکینگ:</strong> {loc.parkingNotes}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-ink">صدا:</strong> {loc.soundNotes}
                      </span>
                    </div>
                  </div>

                  {/* Contact & Linked Scenes */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-accent-text" />
                      {loc.contactName} ({loc.contactPhone})
                    </span>
                    <span className="tabular-nums-mono font-semibold text-ink">
                      {toPersianDigits(linkedScenes.length)} سکانس متصل
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-line flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    {safeMap && (
                      <a
                        href={safeMap}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent-text hover:underline font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        نقشه
                      </a>
                    )}
                    {isL1 && loc.dailyFeeToman !== undefined && (
                      <span className="tabular-nums-mono text-[11px] text-ink-secondary">
                        {formatToman(loc.dailyFeeToman, true)}/روز
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {onJumpToCallSheet && (
                      <button
                        type="button"
                        onClick={onJumpToCallSheet}
                        className="text-[11px] font-semibold text-accent-text hover:underline cursor-pointer"
                      >
                        بازکردن کال‌شیت
                      </button>
                    )}
                    {isL1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteLocation(loc.locationId)}
                        className="p-1.5 rounded-lg text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="حذف لوکیشن"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Location Modal */}
      {modalOpen && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-line studio-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-sm font-black text-ink">ثبت لوکیشن جدید (Location Scout)</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-ink-secondary mb-1">نام لوکیشن *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثلاً: عمارت باغ فردوس — تالار آینه"
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">وضعیت مجوز</label>
                  <select
                    value={permitStatus}
                    onChange={(e) =>
                      setPermitStatus(e.target.value as ProductionLocation['permitStatus'])
                    }
                    className="w-full h-9 px-2.5 rounded-xl studio-input"
                  >
                    <option value="approved">مجوز صادرشده</option>
                    <option value="pending">در حال اخذ مجوز</option>
                    <option value="expired">منقضی / نیازمند تمدید</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-ink-secondary mb-1">آدرس دقیق *</label>
                  <input
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="تهران، خیابان..."
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">نام رابط / مالک لوکیشن</label>
                  <input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">تلفن تماس</label>
                  <input
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">نکات برق و ژنراتور</label>
                  <input
                    value={powerNotes}
                    onChange={(e) => setPowerNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">پارکینگ و محل ون‌ها</label>
                  <input
                    value={parkingNotes}
                    onChange={(e) => setParkingNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-ink-secondary mb-1">شرایط آکوستیک و صدابرداری</label>
                  <input
                    value={soundNotes}
                    onChange={(e) => setSoundNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                <div>
                  <label className="block text-ink-secondary mb-1">لینک نقشه (https://)</label>
                  <input
                    dir="ltr"
                    value={mapUrl}
                    onChange={(e) => setMapUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full h-9 px-3 rounded-xl studio-input"
                  />
                </div>
                {isL1 && (
                  <div>
                    <label className="block text-ink-secondary mb-1">اجاره روزانه (تومان — فقط L1)</label>
                    <input
                      type="number"
                      min={0}
                      value={dailyFeeToman}
                      onChange={(e) => setDailyFeeToman(Number(e.target.value) || 0)}
                      className="w-full h-9 px-3 rounded-xl studio-input tabular-nums-mono"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-line bg-surface-elevated/40 p-3 space-y-2">
                <label className="flex items-center gap-1.5 font-semibold text-ink-secondary">
                  <Upload className="w-3.5 h-3.5 text-accent-text" />
                  عکس بازدید لوکیشن (آپلود محلی یا لینک تصویر)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="w-full text-[11px] text-ink-secondary file:ml-2 file:rounded-lg file:border-0 file:bg-accent-soft file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-accent-text"
                />
                <input
                  dir="ltr"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="یا لینک مستقیم عکس: https://..."
                  className="w-full h-8 px-2.5 rounded-lg studio-input text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-line text-ink-secondary cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'در حال ثبت...' : 'ذخیره لوکیشن'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
