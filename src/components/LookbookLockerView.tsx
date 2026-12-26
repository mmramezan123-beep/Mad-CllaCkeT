import React, { useMemo, useState } from 'react';
import { Copy, Lock, Palette, Plus, Trash2, Unlock } from 'lucide-react';
import {
  LookbookAsset,
  LookbookAssetKind,
  RoleLevel,
  SCRIPT_REVISION_META,
  ScriptRevisionColor,
} from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

interface LookbookLockerViewProps {
  effectiveRole: RoleLevel;
  assets: LookbookAsset[];
  onCreateAsset: (
    payload: Omit<LookbookAsset, 'assetId' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateAsset: (
    assetId: string,
    patch: Partial<Pick<LookbookAsset, 'locked' | 'notes' | 'revisionColor' | 'lightingTempK'>>
  ) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const KIND_LABELS: Record<LookbookAssetKind, string> = {
  color_palette: 'پالت رنگ و نور',
  wardrobe_lock: 'قفل لباس بازیگر',
  set_material: 'متریال دکور و صحنه',
  makeup_test: 'تست گریم و بافت پوست',
};

export const LookbookLockerView: React.FC<LookbookLockerViewProps> = ({
  effectiveRole,
  assets,
  onCreateAsset,
  onUpdateAsset,
  onDeleteAsset,
  onNotify,
}) => {
  const canEdit = effectiveRole !== 'L4';
  const isL1 = effectiveRole === 'L1';

  const [kindFilter, setKindFilter] = useState<LookbookAssetKind | 'all'>('all');
  const [showForm, setShowForm] = useState(false);

  const [kind, setKind] = useState<LookbookAssetKind>('color_palette');
  const [title, setTitle] = useState('');
  const [sceneCsv, setSceneCsv] = useState('12A, 14');
  const [characterName, setCharacterName] = useState('');
  const [swatchesCsv, setSwatchesCsv] = useState('#0F172A, #F59E0B, #B45309, #64748B');
  const [materialFinish, setMaterialFinish] = useState('');
  const [lightingTempK, setLightingTempK] = useState(3200);
  const [revisionColor, setRevisionColor] = useState<ScriptRevisionColor>('white');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    if (kindFilter === 'all') return assets;
    return assets.filter((a) => a.kind === kindFilter);
  }, [assets, kindFilter]);

  const handleCopyHex = (hex: string) => {
    void navigator.clipboard?.writeText(hex);
    onNotify(`کد رنگ ${hex} کپی شد.`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const swatches = swatchesCsv
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^#[0-9A-Fa-f]{3,8}$/.test(s));
    const sceneNumbers = sceneCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    await onCreateAsset({
      kind,
      title: title.trim(),
      sceneNumbers: sceneNumbers.length ? sceneNumbers : ['12A'],
      characterName: characterName.trim() || undefined,
      swatches: swatches.length ? swatches : ['#0F172A', '#F59E0B'],
      materialFinish: materialFinish.trim() || 'متریال استاندارد صحنه',
      lightingTempK: Number(lightingTempK) || 3200,
      revisionColor,
      locked: true,
      notes: notes.trim() || 'قفل شده توسط کارگردانی و طراحی صحنه',
    });
    setTitle('');
    setMaterialFinish('');
    setNotes('');
    setShowForm(false);
  };

  return (
    <div className="space-y-5" dir="rtl">
      <div className="studio-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-ink font-display">
              لوک‌بوک دیجیتال و گاوصندوق مرجع بصری (Lookbook Locker)
            </h1>
            <p className="text-xs text-ink-muted">
              پالت‌های رنگ قفل‌شده، دمای نور کلوین، لباس شخصیت‌ها و بافت متریال صحنه‌ها
            </p>
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="h-9 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>افزودن مرجع بصری</span>
          </button>
        )}
      </div>

      {showForm && canEdit && (
        <form onSubmit={handleCreate} className="studio-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-ink font-display">ثبت کارت لوک‌بوک جدید</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as LookbookAssetKind)}
              className="h-9 px-3 rounded-lg studio-input"
            >
              {(Object.keys(KIND_LABELS) as LookbookAssetKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان مرجع (مثلاً پالت شب عمارت)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={sceneCsv}
              onChange={(e) => setSceneCsv(e.target.value)}
              placeholder="سکانس‌ها با کاما (12A, 14)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={characterName}
              onChange={(e) => setCharacterName(e.target.value)}
              placeholder="نام شخصیت (اختیاری)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={swatchesCsv}
              onChange={(e) => setSwatchesCsv(e.target.value)}
              placeholder="کد رنگ‌های Hex با کاما"
              className="h-9 px-3 rounded-lg studio-input font-mono"
            />
            <input
              type="number"
              value={lightingTempK}
              onChange={(e) => setLightingTempK(Number(e.target.value))}
              placeholder="دمای نور کلوین (۳۲۰۰)"
              className="h-9 px-3 rounded-lg studio-input"
            />
            <input
              type="text"
              value={materialFinish}
              onChange={(e) => setMaterialFinish(e.target.value)}
              placeholder="نوع بافت / پارچه / متریال"
              className="h-9 px-3 rounded-lg studio-input sm:col-span-2"
            />
            <select
              value={revisionColor}
              onChange={(e) => setRevisionColor(e.target.value as ScriptRevisionColor)}
              className="h-9 px-3 rounded-lg studio-input"
            >
              {(Object.keys(SCRIPT_REVISION_META) as ScriptRevisionColor[]).map((c) => (
                <option key={c} value={c}>
                  {SCRIPT_REVISION_META[c].label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="یادداشت هنری و فیلم‌برداری"
              className="h-9 px-3 rounded-lg studio-input sm:col-span-3"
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
              قفل و ذخیره در لوک‌بوک
            </button>
          </div>
        </form>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setKindFilter('all')}
          className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
            kindFilter === 'all'
              ? 'bg-accent text-accent-ink font-semibold'
              : 'studio-surface text-ink-secondary'
          }`}
        >
          همه ({toPersianDigits(assets.length)})
        </button>
        {(Object.keys(KIND_LABELS) as LookbookAssetKind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKindFilter(k)}
            className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
              kindFilter === k
                ? 'bg-accent text-accent-ink font-semibold'
                : 'studio-surface text-ink-secondary'
            }`}
          >
            {KIND_LABELS[k]} ({toPersianDigits(assets.filter((a) => a.kind === k).length)})
          </button>
        ))}
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((asset) => {
          const revMeta = SCRIPT_REVISION_META[asset.revisionColor] ?? SCRIPT_REVISION_META.white;
          return (
            <div key={asset.assetId} className="studio-surface rounded-2xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-accent-soft border border-accent-border text-accent-text">
                      {KIND_LABELS[asset.kind]}
                    </span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-md border ${revMeta.chipClass}`}>
                      {revMeta.label}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-inset border border-line text-ink-muted tabular-nums-mono">
                      {toPersianDigits(asset.lightingTempK)}K
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-ink">{asset.title}</h3>
                  <div className="text-[11px] text-ink-muted">
                    سکانس‌ها: {asset.sceneNumbers.join('، ')}
                    {asset.characterName ? ` · شخصیت: ${asset.characterName}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateAsset(asset.assetId, { locked: !asset.locked })
                      }
                      className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        asset.locked
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                          : 'bg-surface-elevated border-line text-ink-secondary'
                      }`}
                    >
                      {asset.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>{asset.locked ? 'قفل‌تایید' : 'آزاد'}</span>
                    </button>
                  )}
                  {isL1 && (
                    <button
                      type="button"
                      onClick={() => void onDeleteAsset(asset.assetId)}
                      aria-label={`حذف ${asset.title}`}
                      className="h-8 w-8 rounded-lg bg-surface-elevated hover:bg-red-500/10 border border-line text-ink-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Clickable Color Swatch Bar */}
              <div className="flex items-center gap-2 overflow-x-auto py-1">
                {asset.swatches.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => handleCopyHex(hex)}
                    title={`کپی ${hex}`}
                    className="group flex items-center gap-1.5 px-2 py-1 rounded-lg bg-surface-inset border border-line hover:border-line-strong cursor-pointer shrink-0"
                  >
                    <span
                      className="w-4 h-4 rounded border border-line-strong"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="text-[11px] font-mono text-ink-secondary">{hex}</span>
                    <Copy className="w-3 h-3 text-ink-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                ))}
              </div>

              <div className="text-xs text-ink-secondary space-y-1">
                <div>
                  <span className="text-ink-muted">متریال/تکسچر: </span>
                  <span className="text-ink font-medium">{asset.materialFinish}</span>
                </div>
                <p className="leading-relaxed">{asset.notes}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
