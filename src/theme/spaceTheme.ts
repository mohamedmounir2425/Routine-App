/**
 * Space Theme Design Tokens — Single Source of Truth
 * Maps each space to its visual identity tokens.
 */

export type SpaceId = 'worship' | 'health' | 'work' | 'home' | 'plans' | 'finance' | 'marsa';

export interface SpaceThemeTokens {
  color: string;
  icon: string;
  label: string;
  textClass: string;
  badgeBgClass: string;
  badgeBorderClass: string;
  cardPillClass: string;
  cardBorderHoverClass: string;
  activeNavBgClass: string;
  activeNavTextClass: string;
  activeNavBorderClass: string;
  activeNavShadowClass: string;
  activeNavIconClass: string;
  focusRingClass: string;
}

const SPACE_THEMES: Record<SpaceId, SpaceThemeTokens> = {
  worship: {
    color: 'teal',
    icon: '🕌',
    label: 'عبادة',
    textClass: 'text-teal-400',
    badgeBgClass: 'bg-teal-500/10',
    badgeBorderClass: 'border-teal-500/20',
    cardPillClass: 'text-teal-400 bg-teal-500/10 border-teal-500/20',
    cardBorderHoverClass: 'hover:border-teal-500/50',
    activeNavBgClass: 'from-teal-500/25 to-emerald-500/25',
    activeNavTextClass: 'text-teal-300',
    activeNavBorderClass: 'border-teal-500/40',
    activeNavShadowClass: 'shadow-teal-500/10',
    activeNavIconClass: 'text-teal-400',
    focusRingClass: 'focus:ring-teal-500/50',
  },
  health: {
    color: 'cyan',
    icon: '🏋️',
    label: 'صحة',
    textClass: 'text-cyan-400',
    badgeBgClass: 'bg-cyan-500/10',
    badgeBorderClass: 'border-cyan-500/20',
    cardPillClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    cardBorderHoverClass: 'hover:border-cyan-500/50',
    activeNavBgClass: 'from-cyan-500/25 to-teal-500/25',
    activeNavTextClass: 'text-cyan-300',
    activeNavBorderClass: 'border-cyan-500/40',
    activeNavShadowClass: 'shadow-cyan-500/10',
    activeNavIconClass: 'text-cyan-400',
    focusRingClass: 'focus:ring-cyan-500/50',
  },
  work: {
    color: 'blue',
    icon: '💼',
    label: 'عمل',
    textClass: 'text-blue-400',
    badgeBgClass: 'bg-blue-500/10',
    badgeBorderClass: 'border-blue-500/20',
    cardPillClass: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    cardBorderHoverClass: 'hover:border-blue-500/50',
    activeNavBgClass: 'from-blue-500/25 to-indigo-500/25',
    activeNavTextClass: 'text-blue-300',
    activeNavBorderClass: 'border-blue-500/40',
    activeNavShadowClass: 'shadow-blue-500/10',
    activeNavIconClass: 'text-blue-400',
    focusRingClass: 'focus:ring-blue-500/50',
  },
  home: {
    color: 'amber',
    icon: '🏠',
    label: 'منزل',
    textClass: 'text-amber-400',
    badgeBgClass: 'bg-amber-500/10',
    badgeBorderClass: 'border-amber-500/20',
    cardPillClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    cardBorderHoverClass: 'hover:border-amber-500/50',
    activeNavBgClass: 'from-amber-500/25 to-orange-500/25',
    activeNavTextClass: 'text-amber-300',
    activeNavBorderClass: 'border-amber-500/40',
    activeNavShadowClass: 'shadow-amber-500/10',
    activeNavIconClass: 'text-amber-400',
    focusRingClass: 'focus:ring-amber-500/50',
  },
  plans: {
    color: 'violet',
    icon: '🎯',
    label: 'خطة',
    textClass: 'text-violet-400',
    badgeBgClass: 'bg-violet-500/10',
    badgeBorderClass: 'border-violet-500/20',
    cardPillClass: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    cardBorderHoverClass: 'hover:border-violet-500/50',
    activeNavBgClass: 'from-violet-500/25 to-purple-500/25',
    activeNavTextClass: 'text-violet-300',
    activeNavBorderClass: 'border-violet-500/40',
    activeNavShadowClass: 'shadow-violet-500/10',
    activeNavIconClass: 'text-violet-400',
    focusRingClass: 'focus:ring-violet-500/50',
  },
  finance: {
    color: 'emerald',
    icon: '💰',
    label: 'ماليات',
    textClass: 'text-emerald-500 dark:text-emerald-400',
    badgeBgClass: 'bg-emerald-500/10',
    badgeBorderClass: 'border-emerald-500/20',
    cardPillClass: 'text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    cardBorderHoverClass: 'hover:border-emerald-500/50',
    activeNavBgClass: 'from-emerald-500/25 to-green-500/25',
    activeNavTextClass: 'text-emerald-300',
    activeNavBorderClass: 'border-emerald-500/40',
    activeNavShadowClass: 'shadow-emerald-500/10',
    activeNavIconClass: 'text-emerald-400',
    focusRingClass: 'focus:ring-emerald-500/50',
  },
  marsa: {
    color: 'sky',
    icon: '⚓',
    label: 'مِرسى',
    textClass: 'text-sky-700 dark:text-sky-300',
    badgeBgClass: 'bg-sky-500/10',
    badgeBorderClass: 'border-sky-500/20',
    cardPillClass: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/20',
    cardBorderHoverClass: 'hover:border-sky-500/40',
    activeNavBgClass: 'from-sky-500/20 to-slate-500/20',
    activeNavTextClass: 'text-sky-200',
    activeNavBorderClass: 'border-sky-400/35',
    activeNavShadowClass: 'shadow-sky-500/10',
    activeNavIconClass: 'text-sky-300',
    focusRingClass: 'focus:ring-sky-500/40',
  },
};

export function getSpaceTheme(spaceId: SpaceId | string): SpaceThemeTokens {
  const normalized = spaceId === 'goals' ? 'plans' : spaceId;
  return SPACE_THEMES[normalized as SpaceId] || SPACE_THEMES.work;
}

export { SPACE_THEMES };
