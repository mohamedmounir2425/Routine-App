import type { LifeSpaceId, PlanCategory } from '../../types';

export interface PlanCategoryTheme {
  topBar: string;
  progressFill: string;
  iconBg: string;
  pillText: string;
  softBg: string;
  borderTint: string;
  accentHex: string;
}

export const PLAN_CATEGORY_THEME: Record<PlanCategory, PlanCategoryTheme> = {
  faith: {
    topBar: 'bg-emerald-500/80 dark:bg-emerald-400/75',
    progressFill: 'bg-emerald-500 dark:bg-emerald-400',
    iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    pillText: 'text-emerald-700 dark:text-emerald-300',
    softBg: 'bg-emerald-500/10',
    borderTint: 'border-emerald-500/30',
    accentHex: '#10b981',
  },
  career: {
    topBar: 'bg-blue-500/80 dark:bg-blue-400/75',
    progressFill: 'bg-blue-500 dark:bg-blue-400',
    iconBg: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
    pillText: 'text-blue-700 dark:text-blue-300',
    softBg: 'bg-blue-500/10',
    borderTint: 'border-blue-500/30',
    accentHex: '#3b82f6',
  },
  finance: {
    topBar: 'bg-amber-500/80 dark:bg-amber-400/75',
    progressFill: 'bg-amber-500 dark:bg-amber-400',
    iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    pillText: 'text-amber-700 dark:text-amber-300',
    softBg: 'bg-amber-500/10',
    borderTint: 'border-amber-500/30',
    accentHex: '#f59e0b',
  },
  health: {
    topBar: 'bg-cyan-500/80 dark:bg-cyan-400/75',
    progressFill: 'bg-cyan-500 dark:bg-cyan-400',
    iconBg: 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-400',
    pillText: 'text-cyan-700 dark:text-cyan-300',
    softBg: 'bg-cyan-500/10',
    borderTint: 'border-cyan-500/30',
    accentHex: '#06b6d4',
  },
  personal: {
    topBar: 'bg-violet-500/80 dark:bg-violet-400/75',
    progressFill: 'bg-violet-500 dark:bg-violet-400',
    iconBg: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    pillText: 'text-violet-700 dark:text-violet-300',
    softBg: 'bg-violet-500/10',
    borderTint: 'border-violet-500/30',
    accentHex: '#8b5cf6',
  },
};

export function planCategoryToSpaceId(category: PlanCategory): LifeSpaceId {
  switch (category) {
    case 'faith':
      return 'worship';
    case 'health':
      return 'health';
    case 'career':
      return 'work';
    case 'finance':
    case 'personal':
    default:
      return 'plans';
  }
}
