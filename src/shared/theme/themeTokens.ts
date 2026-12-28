import type { LifeSpaceId } from '../../types/spaces';

export type ThemeMode = 'light' | 'dark';
export type CanonicalSpaceId = LifeSpaceId;
export type ThemeSpaceId = LifeSpaceId | 'goals';
export type ThemePresetId = 'default' | 'warm' | 'obsidian';

export interface NeutralTokens {
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceElevated: string;
  bgSubtle: string;
  bgOverlay: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;
  borderDefault: string;
  borderSubtle: string;
  borderStrong: string;
  /** Solid equivalents for Ant Design border tokens (TinyColor compatible). */
  antdBorderDefault: string;
  antdBorderSubtle: string;
}

export interface StatusScale {
  base: string;
  soft: string;
  border: string;
  text: string;
}

export interface StatusTokens {
  success: StatusScale;
  warning: StatusScale;
  danger: StatusScale;
  info: StatusScale;
}

export interface SpaceAccentTokens {
  primary: string;
  primaryHover: string;
  primaryFg: string;
  soft: string;
  border: string;
  text: string;
}

export const Z_INDEX = {
  base: 0,
  sticky: 20,
  nav: 40,
  overlay: 100,
  modal: 110,
  popover: 130,
  toast: 200,
} as const;

export const NEUTRAL_TOKENS: Record<ThemeMode, NeutralTokens> = {
  light: {
    bgCanvas: '#f8fafc',
    bgSurface: '#ffffff',
    bgSurfaceElevated: '#ffffff',
    bgSubtle: '#f1f5f9',
    bgOverlay: 'rgba(15, 23, 42, 0.45)',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    textOnAccent: '#ffffff',
    borderDefault: '#e2e8f0',
    borderSubtle: '#f1f5f9',
    borderStrong: '#cbd5e1',
    antdBorderDefault: '#e2e8f0',
    antdBorderSubtle: '#f1f5f9',
  },
  dark: {
    bgCanvas: '#070b14',
    bgSurface: '#0f172a',
    bgSurfaceElevated: '#162033',
    bgSubtle: '#131c2e',
    bgOverlay: 'rgba(2, 6, 23, 0.72)',
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    textOnAccent: '#ffffff',
    borderDefault: 'rgba(148, 163, 184, 0.16)',
    borderSubtle: 'rgba(148, 163, 184, 0.09)',
    borderStrong: 'rgba(148, 163, 184, 0.26)',
    antdBorderDefault: '#233044',
    antdBorderSubtle: '#182334',
  },
};

export const PRESET_NEUTRAL_OVERRIDES: Record<
  Exclude<ThemePresetId, 'default'>,
  Record<ThemeMode, Partial<NeutralTokens>>
> = {
  warm: {
    light: {
      bgCanvas: '#f7f4ef',
      bgSurface: '#fffdf9',
      bgSurfaceElevated: '#ffffff',
      bgSubtle: '#efeae2',
      textPrimary: '#1c1917',
      textSecondary: '#44403c',
      textMuted: '#78716c',
      borderDefault: '#e7e2d9',
      borderSubtle: '#f2ede5',
      borderStrong: '#d6cfc2',
      antdBorderDefault: '#e7e2d9',
      antdBorderSubtle: '#f2ede5',
    },
    dark: {
      bgCanvas: '#0e0d0b',
      bgSurface: '#181613',
      bgSurfaceElevated: '#211e1a',
      bgSubtle: '#1c1916',
      textPrimary: '#f5f2eb',
      textSecondary: '#d6d0c4',
      textMuted: '#a19a8c',
      borderDefault: 'rgba(214, 208, 196, 0.15)',
      borderSubtle: 'rgba(214, 208, 196, 0.08)',
      borderStrong: 'rgba(214, 208, 196, 0.25)',
      antdBorderDefault: '#2e2a24',
      antdBorderSubtle: '#221f1a',
    },
  },
  obsidian: {
    light: {
      bgCanvas: '#f1f5f9',
      bgSurface: '#ffffff',
      bgSurfaceElevated: '#ffffff',
      bgSubtle: '#e2e8f0',
      textPrimary: '#020617',
      textSecondary: '#1e293b',
      textMuted: '#475569',
      borderDefault: '#cbd5e1',
      borderSubtle: '#e2e8f0',
      borderStrong: '#94a3b8',
      antdBorderDefault: '#cbd5e1',
      antdBorderSubtle: '#e2e8f0',
    },
    dark: {
      bgCanvas: '#02040a',
      bgSurface: '#090d16',
      bgSurfaceElevated: '#111827',
      bgSubtle: '#0d1321',
      textPrimary: '#ffffff',
      textSecondary: '#e2e8f0',
      textMuted: '#94a3b8',
      borderDefault: 'rgba(148, 163, 184, 0.22)',
      borderSubtle: 'rgba(148, 163, 184, 0.12)',
      borderStrong: 'rgba(148, 163, 184, 0.34)',
      antdBorderDefault: '#273549',
      antdBorderSubtle: '#1b2638',
    },
  },
};

export const STATUS_TOKENS: Record<ThemeMode, StatusTokens> = {
  light: {
    success: {
      base: '#059669',
      soft: '#ecfdf5',
      border: '#a7f3d0',
      text: '#047857',
    },
    warning: {
      base: '#d97706',
      soft: '#fffbeb',
      border: '#fde68a',
      text: '#b45309',
    },
    danger: {
      base: '#e11d48',
      soft: '#fff1f2',
      border: '#fecdd3',
      text: '#be123c',
    },
    info: {
      base: '#0284c7',
      soft: '#f0f9ff',
      border: '#bae6fd',
      text: '#0369a1',
    },
  },
  dark: {
    success: {
      base: '#10b981',
      soft: 'rgba(16, 185, 129, 0.14)',
      border: 'rgba(16, 185, 129, 0.32)',
      text: '#34d399',
    },
    warning: {
      base: '#f59e0b',
      soft: 'rgba(245, 158, 11, 0.14)',
      border: 'rgba(245, 158, 11, 0.32)',
      text: '#fbbf24',
    },
    danger: {
      base: '#f43f5e',
      soft: 'rgba(244, 63, 94, 0.14)',
      border: 'rgba(244, 63, 94, 0.34)',
      text: '#fb7185',
    },
    info: {
      base: '#38bdf8',
      soft: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.32)',
      text: '#7dd3fc',
    },
  },
};

export const SPACE_ACCENT_TOKENS: Record<
  CanonicalSpaceId | 'default',
  Record<ThemeMode, SpaceAccentTokens>
> = {
  default: {
    light: {
      primary: '#4f46e5',
      primaryHover: '#4338ca',
      primaryFg: '#ffffff',
      soft: 'rgba(79, 70, 229, 0.10)',
      border: 'rgba(79, 70, 229, 0.28)',
      text: '#4338ca',
    },
    dark: {
      primary: '#818cf8',
      primaryHover: '#a5b4fc',
      primaryFg: '#0f172a',
      soft: 'rgba(129, 140, 248, 0.15)',
      border: 'rgba(129, 140, 248, 0.34)',
      text: '#a5b4fc',
    },
  },
  worship: {
    light: {
      primary: '#0f766e',
      primaryHover: '#115e59',
      primaryFg: '#ffffff',
      soft: 'rgba(15, 118, 110, 0.10)',
      border: 'rgba(15, 118, 110, 0.28)',
      text: '#0f766e',
    },
    dark: {
      primary: '#14b8a6',
      primaryHover: '#2dd4bf',
      primaryFg: '#042f2e',
      soft: 'rgba(20, 184, 166, 0.15)',
      border: 'rgba(20, 184, 166, 0.34)',
      text: '#5eead4',
    },
  },
  health: {
    light: {
      primary: '#0e7490',
      primaryHover: '#155e75',
      primaryFg: '#ffffff',
      soft: 'rgba(14, 116, 144, 0.10)',
      border: 'rgba(14, 116, 144, 0.28)',
      text: '#0e7490',
    },
    dark: {
      primary: '#22d3ee',
      primaryHover: '#67e8f9',
      primaryFg: '#083344',
      soft: 'rgba(34, 211, 238, 0.15)',
      border: 'rgba(34, 211, 238, 0.34)',
      text: '#67e8f9',
    },
  },
  home: {
    light: {
      primary: '#b45309',
      primaryHover: '#92400e',
      primaryFg: '#ffffff',
      soft: 'rgba(180, 83, 9, 0.10)',
      border: 'rgba(180, 83, 9, 0.28)',
      text: '#92400e',
    },
    dark: {
      primary: '#f59e0b',
      primaryHover: '#fbbf24',
      primaryFg: '#0f172a',
      soft: 'rgba(245, 158, 11, 0.15)',
      border: 'rgba(245, 158, 11, 0.34)',
      text: '#fcd34d',
    },
  },
  work: {
    light: {
      primary: '#2563eb',
      primaryHover: '#1d4ed8',
      primaryFg: '#ffffff',
      soft: 'rgba(37, 99, 235, 0.10)',
      border: 'rgba(37, 99, 235, 0.28)',
      text: '#1d4ed8',
    },
    dark: {
      primary: '#60a5fa',
      primaryHover: '#93c5fd',
      primaryFg: '#0f172a',
      soft: 'rgba(96, 165, 250, 0.15)',
      border: 'rgba(96, 165, 250, 0.34)',
      text: '#93c5fd',
    },
  },
  plans: {
    light: {
      primary: '#7c3aed',
      primaryHover: '#6d28d9',
      primaryFg: '#ffffff',
      soft: 'rgba(124, 58, 237, 0.10)',
      border: 'rgba(124, 58, 237, 0.28)',
      text: '#6d28d9',
    },
    dark: {
      primary: '#a78bfa',
      primaryHover: '#c4b5fd',
      primaryFg: '#0f172a',
      soft: 'rgba(167, 139, 250, 0.15)',
      border: 'rgba(167, 139, 250, 0.34)',
      text: '#c4b5fd',
    },
  },
  finance: {
    light: {
      primary: '#047857',
      primaryHover: '#065f46',
      primaryFg: '#ffffff',
      soft: 'rgba(4, 120, 87, 0.08)',
      border: 'rgba(4, 120, 87, 0.22)',
      text: '#047857',
    },
    dark: {
      primary: '#10b981',
      primaryHover: '#34d399',
      primaryFg: '#022c22',
      soft: 'rgba(16, 185, 129, 0.12)',
      border: 'rgba(16, 185, 129, 0.26)',
      text: '#34d399',
    },
  },
  marsa: {
    light: {
      primary: '#1e5b7a',
      primaryHover: '#174861',
      primaryFg: '#ffffff',
      soft: 'rgba(30, 91, 122, 0.10)',
      border: 'rgba(30, 91, 122, 0.25)',
      text: '#1e5b7a',
    },
    dark: {
      primary: '#67a9cf',
      primaryHover: '#8cc2e0',
      primaryFg: '#0c1522',
      soft: 'rgba(103, 169, 207, 0.14)',
      border: 'rgba(103, 169, 207, 0.30)',
      text: '#9ad0ec',
    },
  },
};

const VALID_SPACES = new Set<CanonicalSpaceId>(['worship', 'health', 'home', 'work', 'plans', 'finance', 'marsa']);

export function normalizeSpaceId(space?: string | null): CanonicalSpaceId | undefined {
  if (!space) return undefined;
  if (space === 'goals') return 'plans';
  if (VALID_SPACES.has(space as CanonicalSpaceId)) return space as CanonicalSpaceId;
  return undefined;
}

export function normalizeThemePreset(preset?: string | null): ThemePresetId {
  if (preset === 'warm' || preset === 'obsidian') return preset;
  return 'default';
}

export function resolveThemeTokens(
  mode: ThemeMode,
  space?: ThemeSpaceId | null,
  preset: ThemePresetId = 'default'
) {
  const canonicalSpace = normalizeSpaceId(space);
  const baseNeutrals = NEUTRAL_TOKENS[mode];
  const neutrals: NeutralTokens =
    preset === 'default'
      ? baseNeutrals
      : { ...baseNeutrals, ...PRESET_NEUTRAL_OVERRIDES[preset][mode] };

  return {
    neutrals,
    statuses: STATUS_TOKENS[mode],
    accent: SPACE_ACCENT_TOKENS[canonicalSpace ?? 'default'][mode],
    zIndex: Z_INDEX,
  };
}
