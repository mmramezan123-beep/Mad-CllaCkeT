import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Maximize2,
  Moon,
  Palette,
  PanelRightClose,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Type,
  X,
} from 'lucide-react';
import {
  ACCENT_HEX_MAP,
  AccentId,
  DensityMode,
  FontScaleMode,
  ROLE_WORKSPACE_PRESETS,
  RolePresetId,
  ThemeMode,
  useWorkspace,
} from '../context/WorkspaceContext';

interface WorkspaceCustomizerDrawerProps {
  open: boolean;
  onClose: () => void;
  onApplyPresetTab?: (tab: string) => void;
  onNotify?: (msg: string) => void;
}

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  hint: string;
  previewBg: string;
  previewCard: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'cinema_dark',
    label: 'تاریک استودیویی',
    hint: 'متعادل برای تدوین و کار طولانی',
    previewBg: '#0B0E14',
    previewCard: '#181E2C',
    icon: Moon,
  },
  {
    id: 'oled_night',
    label: 'شب‌صحنه OLED',
    hint: 'مشکی عمیق کم‌تابش سرصحنه شب',
    previewBg: '#040609',
    previewCard: '#111622',
    icon: Sparkles,
  },
  {
    id: 'daylight',
    label: 'روشن روزصحنه',
    hint: 'خوانا زیر نور آفتاب و پیام‌رسانی',
    previewBg: '#F3F5F8',
    previewCard: '#FFFFFF',
    icon: Sun,
  },
];

const DENSITY_OPTIONS: { id: DensityMode; label: string; hint: string }[] = [
  { id: 'compact', label: 'فشرده', hint: 'مناسب جداول مالی و عوامل' },
  { id: 'balanced', label: 'متعادل', hint: 'پیش‌فرض استاندارد استودیو' },
  { id: 'comfortable', label: 'راحت', hint: 'فضای باز برای پیام و تبلت' },
];

const FONT_SCALE_OPTIONS: { id: FontScaleMode; label: string }[] = [
  { id: 'sm', label: 'جمع‌وجور' },
  { id: 'md', label: 'استاندارد' },
  { id: 'lg', label: 'درشت‌تر' },
];

export const WorkspaceCustomizerDrawer: React.FC<WorkspaceCustomizerDrawerProps> = ({
  open,
  onClose,
  onApplyPresetTab,
  onNotify,
}) => {
  const {
    prefs,
    isDark,
    setThemeMode,
    setAccent,
    setDensity,
    setFontScale,
    setReducedMotion,
    toggleSidebar,
    toggleFocusMode,
    applyRolePreset,
    resetAll,
  } = useWorkspace();

  const handleSelectPreset = (id: Exclude<RolePresetId, 'custom'>) => {
    const preset = applyRolePreset(id);
    if (preset) {
      onApplyPresetTab?.(preset.recommendedTab);
      onNotify?.(`چیدمان «${preset.title}» فعال شد.`);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" dir="rtl">
          {/* Dimmed Glass Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          {/* Slide-Over Panel (Left side in RTL) */}
          <motion.aside
            initial={{ x: '-100%', opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0.6 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 mr-auto w-full max-w-md h-full bg-surface border-r border-line flex flex-col shadow-[var(--cl-shadow-overlay)]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-ink font-display">شخصی‌سازی فضای کار</h2>
                  <p className="text-[11px] text-ink-muted">تم، رنگ تاکید، چگالی و چیدمان نقش‌ها</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن پنل شخصی‌سازی"
                className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* 1. Role Workspace Presets */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">پیش‌تنظیم آماده بر اساس نقش</span>
                  {prefs.activePreset !== 'custom' && (
                    <span className="text-[11px] text-accent-text font-medium">فعال</span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {ROLE_WORKSPACE_PRESETS.map((preset) => {
                    const active = prefs.activePreset === preset.id;
                    return (
                      <motion.button
                        key={preset.id}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`text-right p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                          active
                            ? 'bg-accent-soft border-accent-border'
                            : 'bg-surface-inset border-line hover:border-line-strong'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className={`text-xs font-semibold ${active ? 'text-accent-text' : 'text-ink'}`}>
                            {preset.title}
                          </div>
                          <div className="text-[11px] text-ink-muted leading-relaxed">
                            {preset.subtitle}
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 text-accent-text shrink-0 mt-0.5" />}
                      </motion.button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Studio Lighting Theme Mode */}
              <section className="space-y-2.5 pt-5 border-t border-line">
                <span className="text-xs font-semibold text-ink block">حالت نوری محیط (Theme Mode)</span>
                <div className="grid grid-cols-3 gap-2.5">
                  {THEME_OPTIONS.map((t) => {
                    const Icon = t.icon;
                    const active = prefs.themeMode === t.id;
                    return (
                      <motion.button
                        key={t.id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setThemeMode(t.id)}
                        className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer space-y-2 ${
                          active
                            ? 'border-accent bg-accent-soft'
                            : 'border-line bg-surface-inset hover:border-line-strong'
                        }`}
                      >
                        {/* Mini Visual Preview Swatch */}
                        <div
                          className="h-10 rounded-lg border border-black/15 p-1.5 flex items-end gap-1"
                          style={{ backgroundColor: t.previewBg }}
                        >
                          <span
                            className="w-3 h-full rounded-sm"
                            style={{ backgroundColor: t.previewCard }}
                          />
                          <span
                            className="flex-1 h-4 rounded-sm"
                            style={{ backgroundColor: t.previewCard }}
                          />
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-ink">
                            <Icon className="w-3 h-3 text-accent-text shrink-0" />
                            <span className="truncate">{t.label}</span>
                          </div>
                          <p className="text-[10px] text-ink-muted leading-snug line-clamp-2">
                            {t.hint}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Cinema Accent Palette */}
              <section className="space-y-2.5 pt-5 border-t border-line">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Palette className="w-3.5 h-3.5 text-accent-text" />
                  <span>پالت رنگ تاکید سینمایی</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {(Object.keys(ACCENT_HEX_MAP) as AccentId[]).map((accKey) => {
                    const meta = ACCENT_HEX_MAP[accKey];
                    const swatchColor = isDark ? meta.dark : meta.light;
                    const active = prefs.accent === accKey;
                    return (
                      <motion.button
                        key={accKey}
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setAccent(accKey)}
                        title={meta.label}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'border-accent bg-accent-soft'
                            : 'border-line bg-surface-inset hover:border-line-strong'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center shadow-sm"
                          style={{ backgroundColor: swatchColor }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                        </span>
                        <span className="text-[10px] text-ink-secondary truncate w-full text-center">
                          {meta.label.split(' ')[0]}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </section>

              {/* 4. Interface Density & Font Scale */}
              <section className="space-y-4 pt-5 border-t border-line">
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-ink block">چگالی اطلاعات (Density)</span>
                  <div className="grid grid-cols-3 gap-2">
                    {DENSITY_OPTIONS.map((d) => {
                      const active = prefs.density === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDensity(d.id)}
                          className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                            active
                              ? 'border-accent bg-accent-soft'
                              : 'border-line bg-surface-inset hover:border-line-strong'
                          }`}
                        >
                          <div className={`text-xs font-semibold ${active ? 'text-accent-text' : 'text-ink'}`}>
                            {d.label}
                          </div>
                          <div className="text-[10px] text-ink-muted mt-0.5 leading-snug">{d.hint}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Type className="w-3.5 h-3.5 text-accent-text" />
                    <span>مقیاس خوانایی متن</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface-inset border border-line">
                    {FONT_SCALE_OPTIONS.map((fs) => {
                      const active = prefs.fontScale === fs.id;
                      return (
                        <button
                          key={fs.id}
                          type="button"
                          onClick={() => setFontScale(fs.id)}
                          className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-accent text-accent-ink font-semibold shadow-sm'
                              : 'text-ink-secondary hover:text-ink'
                          }`}
                        >
                          {fs.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 5. Workspace Ergonomics & Motion */}
              <section className="space-y-2.5 pt-5 border-t border-line">
                <span className="text-xs font-semibold text-ink block">ارگونومی پوسته و موشن</span>

                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="w-full p-3 rounded-xl bg-surface-inset border border-line hover:border-line-strong flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-xs text-ink">
                    <PanelRightClose className="w-4 h-4 text-accent-text" />
                    نوار کناری فشرده (آیکون‌محور)
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      prefs.sidebarCollapsed ? 'bg-accent justify-start' : 'bg-line-strong justify-end'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleFocusMode}
                  className="w-full p-3 rounded-xl bg-surface-inset border border-line hover:border-line-strong flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-xs text-ink">
                    <Maximize2 className="w-4 h-4 text-accent-text" />
                    حالت تمرکز تمام‌صفحه (Focus Mode)
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      prefs.focusMode ? 'bg-accent justify-start' : 'bg-line-strong justify-end'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setReducedMotion(!prefs.reducedMotion)}
                  className="w-full p-3 rounded-xl bg-surface-inset border border-line hover:border-line-strong flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-xs text-ink">
                    <Sparkles className="w-4 h-4 text-accent-text" />
                    کاهش انیمیشن‌ها (Reduced Motion)
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      prefs.reducedMotion ? 'bg-accent justify-start' : 'bg-line-strong justify-end'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
              </section>
            </div>

            {/* Footer Reset */}
            <div className="px-6 py-3.5 border-t border-line flex items-center justify-between gap-3 bg-surface-inset shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetAll();
                  onNotify?.('تنظیمات ظاهری به حالت پیش‌فرض استودیو بازنشانی شد.');
                }}
                className="text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                بازنشانی به پیش‌فرض
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold cursor-pointer transition-colors"
              >
                تایید و بستن
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
