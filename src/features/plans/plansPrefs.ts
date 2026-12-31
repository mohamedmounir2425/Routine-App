import { useEffect, useState } from 'react';
import { workspaceStorage } from '../../db/workspaceScope';

export type PlansThemeId =
  | 'slate-indigo'
  | 'warm-paper'
  | 'emerald-calm'
  | 'midnight-violet'
  | 'graphite-pro';

export interface PlansThemeOption {
  id: PlansThemeId;
  labelAr: string;
  swatchLight: string;
  swatchDark: string;
  accent: string;
}

export const PLANS_THEMES: readonly PlansThemeOption[] = [
  {
    id: 'slate-indigo',
    labelAr: 'كلاسيك نيلي',
    swatchLight: '#f6f7f9',
    swatchDark: '#0f1116',
    accent: '#5e6ad2',
  },
  {
    id: 'warm-paper',
    labelAr: 'ورق دافئ',
    swatchLight: '#f6f2ea',
    swatchDark: '#161310',
    accent: '#b45a3a',
  },
  {
    id: 'emerald-calm',
    labelAr: 'زمردي هادئ',
    swatchLight: '#f1f6f3',
    swatchDark: '#0e1613',
    accent: '#1d7a5f',
  },
  {
    id: 'midnight-violet',
    labelAr: 'بنفسجي ليلي',
    swatchLight: '#f5f3fa',
    swatchDark: '#12101a',
    accent: '#6d4cd6',
  },
  {
    id: 'graphite-pro',
    labelAr: 'جرافيت تنفيذي',
    swatchLight: '#f4f5f7',
    swatchDark: '#0c0d10',
    accent: '#2563eb',
  },
] as const;

export interface PlansSpacePrefs {
  theme: PlansThemeId;
  sidebarCollapsed: boolean;
  showCompanion: boolean;
  showRewardVault: boolean;
  showDemoTools: boolean;
  maxActivePlans: number;
  maxActiveLearning: number;
}

export const PLANS_PREFS_CHANGED_EVENT = 'plans:prefs-changed';
const PREFS_KEY = 'lifeos_plans_space_prefs_v2';
const LEGACY_PREFS_KEY = 'lifeos_plans_space_prefs_v1';

const DEFAULT_PLANS_PREFS: PlansSpacePrefs = {
  theme: 'slate-indigo',
  sidebarCollapsed: false,
  showCompanion: false,
  showRewardVault: true,
  showDemoTools: false,
  maxActivePlans: 3,
  maxActiveLearning: 2,
};

const VALID_THEME_IDS = new Set<string>(PLANS_THEMES.map((t) => t.id));

export function loadPlansPrefs(): PlansSpacePrefs {
  try {
    const raw = workspaceStorage.getItem(PREFS_KEY);
    if (!raw) {
      const legacyRaw = workspaceStorage.getItem(LEGACY_PREFS_KEY);
      if (!legacyRaw) return { ...DEFAULT_PLANS_PREFS };
      const legacy = JSON.parse(legacyRaw) as Partial<PlansSpacePrefs>;
      const theme =
        legacy.theme && VALID_THEME_IDS.has(legacy.theme)
          ? (legacy.theme as PlansThemeId)
          : DEFAULT_PLANS_PREFS.theme;
      return {
        theme,
        sidebarCollapsed: Boolean(legacy.sidebarCollapsed),
        showCompanion: Boolean(legacy.showCompanion),
        showRewardVault: true,
        showDemoTools: Boolean(legacy.showDemoTools),
        maxActivePlans: DEFAULT_PLANS_PREFS.maxActivePlans,
        maxActiveLearning: DEFAULT_PLANS_PREFS.maxActiveLearning,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PlansSpacePrefs>;
    const theme =
      parsed.theme && VALID_THEME_IDS.has(parsed.theme)
        ? (parsed.theme as PlansThemeId)
        : DEFAULT_PLANS_PREFS.theme;
    return {
      theme,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      showCompanion: Boolean(parsed.showCompanion),
      showRewardVault:
        typeof parsed.showRewardVault === 'boolean'
          ? parsed.showRewardVault
          : DEFAULT_PLANS_PREFS.showRewardVault,
      showDemoTools: Boolean(parsed.showDemoTools),
      maxActivePlans:
        typeof parsed.maxActivePlans === 'number' && parsed.maxActivePlans >= 1 && parsed.maxActivePlans <= 10
          ? Math.round(parsed.maxActivePlans)
          : DEFAULT_PLANS_PREFS.maxActivePlans,
      maxActiveLearning:
        typeof parsed.maxActiveLearning === 'number' && parsed.maxActiveLearning >= 1 && parsed.maxActiveLearning <= 10
          ? Math.round(parsed.maxActiveLearning)
          : DEFAULT_PLANS_PREFS.maxActiveLearning,
    };
  } catch {
    return { ...DEFAULT_PLANS_PREFS };
  }
}

export function savePlansPrefs(partial: Partial<PlansSpacePrefs>): PlansSpacePrefs {
  const next: PlansSpacePrefs = { ...loadPlansPrefs(), ...partial };
  try {
    workspaceStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(PLANS_PREFS_CHANGED_EVENT, { detail: next }));
  }
  return next;
}

export function usePlansPrefs(): [PlansSpacePrefs, (partial: Partial<PlansSpacePrefs>) => void] {
  const [prefs, setPrefs] = useState<PlansSpacePrefs>(() => loadPlansPrefs());

  useEffect(() => {
    const onChanged = () => setPrefs(loadPlansPrefs());
    window.addEventListener(PLANS_PREFS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(PLANS_PREFS_CHANGED_EVENT, onChanged);
  }, []);

  const update = (partial: Partial<PlansSpacePrefs>) => {
    setPrefs(savePlansPrefs(partial));
  };

  return [prefs, update];
}
