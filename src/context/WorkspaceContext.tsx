import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';

export type ThemeMode = 'cinema_dark' | 'oled_night' | 'daylight';
export type AccentId = 'amber' | 'cyan' | 'emerald' | 'rose' | 'indigo';
export type DensityMode = 'compact' | 'balanced' | 'comfortable';
export type FontScaleMode = 'sm' | 'md' | 'lg';
export type RolePresetId = 'custom' | 'director' | 'producer' | 'editorial' | 'onset';

export type BentoWidgetId =
  | 'live_pulse'
  | 'scenes'
  | 'tasks'
  | 'comms'
  | 'callsheet'
  | 'dpr'
  | 'budget';

export type BentoSpan = 'half' | 'wide' | 'full';

export interface BentoWidgetConfig {
  id: BentoWidgetId;
  visible: boolean;
  span: BentoSpan;
}

export type LivePulseModuleId = 'callsheet' | 'hotcost' | 'critical_tasks';
export type LivePulseLayoutMode = 'asymmetric' | 'balanced' | 'compact';

export interface LivePulseConfig {
  layoutMode: LivePulseLayoutMode;
  moduleOrder: LivePulseModuleId[];
  hiddenModules: LivePulseModuleId[];
  alertsOnly: boolean;
}

export interface WorkspacePreferences {
  themeMode: ThemeMode;
  accent: AccentId;
  density: DensityMode;
  fontScale: FontScaleMode;
  reducedMotion: boolean;
  sidebarCollapsed: boolean;
  focusMode: boolean;
  activePreset: RolePresetId;
  bentoWidgets: BentoWidgetConfig[];
  livePulseConfig: LivePulseConfig;
}

export interface RolePresetDefinition {
  id: Exclude<RolePresetId, 'custom'>;
  title: string;
  subtitle: string;
  recommendedTab: 'storyboard' | 'overview' | 'tasks' | 'callsheet' | 'messaging';
  patch: Partial<WorkspacePreferences>;
}

export const DEFAULT_LIVE_PULSE_CONFIG: LivePulseConfig = {
  layoutMode: 'asymmetric',
  moduleOrder: ['callsheet', 'hotcost', 'critical_tasks'],
  hiddenModules: [],
  alertsOnly: false,
};

export const DEFAULT_BENTO_WIDGETS: BentoWidgetConfig[] = [
  { id: 'live_pulse', visible: true, span: 'full' },
  { id: 'scenes', visible: true, span: 'wide' },
  { id: 'tasks', visible: true, span: 'half' },
  { id: 'comms', visible: true, span: 'half' },
  { id: 'callsheet', visible: true, span: 'half' },
  { id: 'dpr', visible: true, span: 'half' },
  { id: 'budget', visible: true, span: 'wide' },
];

export const ROLE_WORKSPACE_PRESETS: RolePresetDefinition[] = [
  {
    id: 'director',
    title: 'کارگردانی و دکوپاژ',
    subtitle: 'تمرکز روی دکوپاژ و دوربین، نوار جمع‌شونده و پایش تداخل سکانس‌ها',
    recommendedTab: 'storyboard',
    patch: {
      themeMode: 'cinema_dark',
      accent: 'amber',
      density: 'balanced',
      sidebarCollapsed: true,
      focusMode: false,
      bentoWidgets: [
        { id: 'live_pulse', visible: true, span: 'full' },
        { id: 'scenes', visible: true, span: 'wide' },
        { id: 'comms', visible: true, span: 'half' },
        { id: 'callsheet', visible: true, span: 'half' },
        { id: 'tasks', visible: true, span: 'half' },
        { id: 'dpr', visible: true, span: 'half' },
        { id: 'budget', visible: true, span: 'wide' },
      ],
    },
  },
  {
    id: 'producer',
    title: 'مدیریت تولید و بودجه',
    subtitle: 'چگالی بالا برای پایش هزینه‌های روز، آفیش روزانه و تخته زمان‌بندی',
    recommendedTab: 'overview',
    patch: {
      themeMode: 'cinema_dark',
      accent: 'indigo',
      density: 'compact',
      sidebarCollapsed: false,
      focusMode: false,
      bentoWidgets: [
        { id: 'live_pulse', visible: true, span: 'full' },
        { id: 'budget', visible: true, span: 'wide' },
        { id: 'callsheet', visible: true, span: 'half' },
        { id: 'scenes', visible: true, span: 'half' },
        { id: 'dpr', visible: true, span: 'half' },
        { id: 'tasks', visible: true, span: 'half' },
        { id: 'comms', visible: true, span: 'wide' },
      ],
    },
  },
  {
    id: 'editorial',
    title: 'تدوین و پس‌تولید',
    subtitle: 'پالت تاریک دقیق با تاکید فیروزه‌ای، محوریت پیگیری وظایف و بازبینی راش',
    recommendedTab: 'tasks',
    patch: {
      themeMode: 'oled_night',
      accent: 'cyan',
      density: 'balanced',
      sidebarCollapsed: false,
      focusMode: false,
      bentoWidgets: [
        { id: 'live_pulse', visible: true, span: 'full' },
        { id: 'tasks', visible: true, span: 'wide' },
        { id: 'comms', visible: true, span: 'half' },
        { id: 'dpr', visible: true, span: 'half' },
        { id: 'scenes', visible: true, span: 'wide' },
        { id: 'callsheet', visible: false, span: 'half' },
        { id: 'budget', visible: false, span: 'wide' },
      ],
    },
  },
  {
    id: 'onset',
    title: 'سر صحنه و گفت‌وگوی سریع',
    subtitle: 'خوانایی بالا زیر نور روز، دسترسی سریع به آفیش روزانه و اعلان‌ها',
    recommendedTab: 'messaging',
    patch: {
      themeMode: 'daylight',
      accent: 'emerald',
      density: 'comfortable',
      sidebarCollapsed: false,
      focusMode: false,
      bentoWidgets: [
        { id: 'live_pulse', visible: true, span: 'full' },
        { id: 'callsheet', visible: true, span: 'wide' },
        { id: 'comms', visible: true, span: 'wide' },
        { id: 'scenes', visible: true, span: 'half' },
        { id: 'dpr', visible: true, span: 'half' },
        { id: 'tasks', visible: true, span: 'wide' },
        { id: 'budget', visible: false, span: 'wide' },
      ],
    },
  },
];

export const ACCENT_HEX_MAP: Record<AccentId, { dark: string; light: string; label: string }> = {
  amber: { dark: '#F59E0B', light: '#D97706', label: 'کهربایی تنگستن' },
  cyan: { dark: '#0EA5E9', light: '#0284C7', label: 'فیروزه‌ای آنامورفیک' },
  emerald: { dark: '#10B981', light: '#059669', label: 'زمردی مانیتور' },
  rose: { dark: '#F43F5E', light: '#E11D48', label: 'مرجانی سینمایی' },
  indigo: { dark: '#6366F1', light: '#4F46E5', label: 'نیلی استودیویی' },
};

const STORAGE_KEY = 'clacket_studio_workspace_v2';

const DEFAULT_PREFS: WorkspacePreferences = {
  themeMode: 'cinema_dark',
  accent: 'amber',
  density: 'balanced',
  fontScale: 'md',
  reducedMotion: false,
  sidebarCollapsed: false,
  focusMode: false,
  activePreset: 'custom',
  bentoWidgets: DEFAULT_BENTO_WIDGETS,
  livePulseConfig: DEFAULT_LIVE_PULSE_CONFIG,
};

function loadInitialPreferences(): WorkspacePreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<WorkspacePreferences>;

    let mergedWidgets: BentoWidgetConfig[] = DEFAULT_BENTO_WIDGETS;
    if (Array.isArray(parsed.bentoWidgets) && parsed.bentoWidgets.length > 0) {
      const existingIds = new Set(parsed.bentoWidgets.map((w) => w.id));
      const missingDefaults = DEFAULT_BENTO_WIDGETS.filter((dw) => !existingIds.has(dw.id));
      // Prepend newly introduced flagship widgets like live_pulse so returning users see them immediately
      mergedWidgets = [...missingDefaults, ...parsed.bentoWidgets];
    }

    const parsedPulse = parsed.livePulseConfig;
    const validOrder: LivePulseModuleId[] =
      Array.isArray(parsedPulse?.moduleOrder) && parsedPulse.moduleOrder.length === 3
        ? parsedPulse.moduleOrder
        : DEFAULT_LIVE_PULSE_CONFIG.moduleOrder;

    return {
      ...DEFAULT_PREFS,
      ...parsed,
      bentoWidgets: mergedWidgets,
      livePulseConfig: {
        ...DEFAULT_LIVE_PULSE_CONFIG,
        ...parsedPulse,
        moduleOrder: validOrder,
        hiddenModules: Array.isArray(parsedPulse?.hiddenModules) ? parsedPulse.hiddenModules : [],
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export interface ChartThemeTokens {
  gridStroke: string;
  axisStroke: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  accentHex: string;
  mutedBarHex: string;
  emeraldHex: string;
}

interface WorkspaceContextValue {
  prefs: WorkspacePreferences;
  isDark: boolean;
  chartTheme: ChartThemeTokens;
  setThemeMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentId) => void;
  setDensity: (density: DensityMode) => void;
  setFontScale: (scale: FontScaleMode) => void;
  setReducedMotion: (val: boolean) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (val: boolean) => void;
  toggleFocusMode: () => void;
  setFocusMode: (val: boolean) => void;
  applyRolePreset: (presetId: Exclude<RolePresetId, 'custom'>) => RolePresetDefinition | null;
  toggleWidgetVisible: (id: BentoWidgetId) => void;
  toggleWidgetSpan: (id: BentoWidgetId) => void;
  moveWidget: (id: BentoWidgetId, direction: 'up' | 'down') => void;
  resetBento: () => void;
  setLivePulseLayout: (mode: LivePulseLayoutMode) => void;
  toggleLivePulseModule: (modId: LivePulseModuleId) => void;
  moveLivePulseModule: (modId: LivePulseModuleId, direction: 'prev' | 'next') => void;
  toggleLivePulseAlertsOnly: () => void;
  resetLivePulse: () => void;
  resetAll: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspacePreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => loadInitialPreferences());

  // Sync HTML attributes, Tailwind `.dark` class, and localStorage
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', prefs.themeMode);
    root.setAttribute('data-accent', prefs.accent);
    root.setAttribute('data-density', prefs.density);
    root.setAttribute('data-font-scale', prefs.fontScale);

    if (prefs.themeMode === 'daylight') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
  }, [prefs]);

  const isDark = prefs.themeMode !== 'daylight';

  const chartTheme = useMemo<ChartThemeTokens>(() => {
    const accentHex = isDark ? ACCENT_HEX_MAP[prefs.accent].dark : ACCENT_HEX_MAP[prefs.accent].light;
    if (isDark) {
      return {
        gridStroke: 'rgba(255,255,255,0.06)',
        axisStroke: '#8C9BB0',
        tooltipBg: prefs.themeMode === 'oled_night' ? '#0B0E14' : '#121620',
        tooltipBorder: 'rgba(255,255,255,0.14)',
        tooltipText: '#F1F5F9',
        accentHex,
        mutedBarHex: '#475569',
        emeraldHex: '#10B981',
      };
    }
    return {
      gridStroke: 'rgba(15,23,42,0.08)',
      axisStroke: '#64748B',
      tooltipBg: '#FFFFFF',
      tooltipBorder: 'rgba(15,23,42,0.14)',
      tooltipText: '#0F172A',
      accentHex,
      mutedBarHex: '#94A3B8',
      emeraldHex: '#059669',
    };
  }, [isDark, prefs.accent, prefs.themeMode]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      prefs,
      isDark,
      chartTheme,
      setThemeMode: (themeMode) =>
        setPrefs((p) => ({ ...p, themeMode, activePreset: 'custom' })),
      setAccent: (accent) =>
        setPrefs((p) => ({ ...p, accent, activePreset: 'custom' })),
      setDensity: (density) =>
        setPrefs((p) => ({ ...p, density, activePreset: 'custom' })),
      setFontScale: (fontScale) =>
        setPrefs((p) => ({ ...p, fontScale })),
      setReducedMotion: (reducedMotion) =>
        setPrefs((p) => ({ ...p, reducedMotion })),
      toggleSidebar: () =>
        setPrefs((p) => ({ ...p, sidebarCollapsed: !p.sidebarCollapsed })),
      setSidebarCollapsed: (sidebarCollapsed) =>
        setPrefs((p) => ({ ...p, sidebarCollapsed })),
      toggleFocusMode: () =>
        setPrefs((p) => ({ ...p, focusMode: !p.focusMode })),
      setFocusMode: (focusMode) =>
        setPrefs((p) => ({ ...p, focusMode })),
      applyRolePreset: (presetId) => {
        const found = ROLE_WORKSPACE_PRESETS.find((r) => r.id === presetId) ?? null;
        if (!found) return null;
        setPrefs((p) => ({
          ...p,
          ...found.patch,
          activePreset: presetId,
        }));
        return found;
      },
      toggleWidgetVisible: (id) =>
        setPrefs((p) => ({
          ...p,
          activePreset: 'custom',
          bentoWidgets: p.bentoWidgets.map((w) =>
            w.id === id ? { ...w, visible: !w.visible } : w
          ),
        })),
      toggleWidgetSpan: (id) =>
        setPrefs((p) => ({
          ...p,
          activePreset: 'custom',
          bentoWidgets: p.bentoWidgets.map((w) => {
            if (w.id !== id) return w;
            const nextSpan: BentoSpan =
              w.span === 'full' ? 'wide' : w.span === 'wide' ? 'half' : 'full';
            return { ...w, span: nextSpan };
          }),
        })),
      moveWidget: (id, direction) =>
        setPrefs((p) => {
          const list = [...p.bentoWidgets];
          const idx = list.findIndex((w) => w.id === id);
          if (idx === -1) return p;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= list.length) return p;
          [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
          return { ...p, activePreset: 'custom', bentoWidgets: list };
        }),
      resetBento: () =>
        setPrefs((p) => ({
          ...p,
          activePreset: 'custom',
          bentoWidgets: DEFAULT_BENTO_WIDGETS,
          livePulseConfig: DEFAULT_LIVE_PULSE_CONFIG,
        })),
      setLivePulseLayout: (layoutMode) =>
        setPrefs((p) => ({
          ...p,
          livePulseConfig: { ...p.livePulseConfig, layoutMode },
        })),
      toggleLivePulseModule: (modId) =>
        setPrefs((p) => {
          const hidden = p.livePulseConfig.hiddenModules;
          const isHidden = hidden.includes(modId);
          // Prevent hiding all 3 sub-modules simultaneously
          if (!isHidden && hidden.length >= 2) return p;
          const nextHidden = isHidden
            ? hidden.filter((m) => m !== modId)
            : [...hidden, modId];
          return {
            ...p,
            livePulseConfig: { ...p.livePulseConfig, hiddenModules: nextHidden },
          };
        }),
      moveLivePulseModule: (modId, direction) =>
        setPrefs((p) => {
          const order = [...p.livePulseConfig.moduleOrder];
          const idx = order.indexOf(modId);
          if (idx === -1) return p;
          const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= order.length) return p;
          [order[idx], order[targetIdx]] = [order[targetIdx], order[idx]];
          return {
            ...p,
            livePulseConfig: { ...p.livePulseConfig, moduleOrder: order },
          };
        }),
      toggleLivePulseAlertsOnly: () =>
        setPrefs((p) => ({
          ...p,
          livePulseConfig: {
            ...p.livePulseConfig,
            alertsOnly: !p.livePulseConfig.alertsOnly,
          },
        })),
      resetLivePulse: () =>
        setPrefs((p) => ({
          ...p,
          livePulseConfig: DEFAULT_LIVE_PULSE_CONFIG,
        })),
      resetAll: () => setPrefs(DEFAULT_PREFS),
    }),
    [prefs, isDark, chartTheme]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      <MotionConfig reducedMotion={prefs.reducedMotion ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspacePreferencesProvider');
  }
  return ctx;
}
