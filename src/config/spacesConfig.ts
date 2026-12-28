import { LifeSpaceConfig } from '../types/spaces';

export const LIFE_SPACES_CONFIG: LifeSpaceConfig[] = [
  {
    id: 'worship',
    titleKey: 'spaceWorshipTitle',
    descriptionKey: 'spaceWorshipDesc',
    icon: '🕌',
    accentColor: 'emerald',
    route: '/worship',
    defaultEnabled: true,
    navigation: [
      { id: 'worship-overview', path: '/worship', labelKey: 'spaceNavOverview', iconName: 'Compass' },
      { id: 'worship-tasks', path: '/worship/tasks', labelKey: 'spaceNavTasks', iconName: 'CheckSquare' },
      { id: 'worship-prayers', path: '/worship/prayers', labelKey: 'spaceNavPrayers', iconName: 'Clock' },
      { id: 'worship-azkar', path: '/worship/azkar', labelKey: 'spaceNavAzkar', iconName: 'BookOpen' },
      { id: 'worship-quran', path: '/worship/quran', labelKey: 'spaceNavQuran', iconName: 'BookMarked' },
      { id: 'worship-tasbeeh', path: '/worship/tasbeeh', labelKey: 'spaceNavTasbeeh', iconName: 'CircleDot' },
      { id: 'worship-progress', path: '/worship/progress', labelKey: 'spaceNavProgress', iconName: 'BarChart2' },
    ],
  },
  {
    id: 'health',
    titleKey: 'spaceHealthTitle',
    descriptionKey: 'spaceHealthDesc',
    icon: '🏋️',
    accentColor: 'teal',
    route: '/health',
    defaultEnabled: true,
    navigation: [
      { id: 'health-overview', path: '/health', labelKey: 'navToday', iconName: 'Compass' },
      { id: 'health-plans', path: '/health/plans', labelKey: 'spaceNavMyPlans', iconName: 'Calendar' },
      { id: 'health-exercises', path: '/health/exercises', labelKey: 'spaceNavExercises', iconName: 'Dumbbell' },
      { id: 'health-nutrition', path: '/health/nutrition', labelKey: 'spaceNavNutrition', iconName: 'BookOpen' },
    ],
  },
  {
    id: 'work',
    titleKey: 'spaceWorkTitle',
    descriptionKey: 'spaceWorkDesc',
    icon: '💼',
    accentColor: 'sky',
    route: '/work',
    defaultEnabled: true,
    navigation: [
      { id: 'work-workspace', path: '/work', labelKey: 'spaceNavWorkspace', iconName: 'Layers' },
      { id: 'work-overview', path: '/work/overview', labelKey: 'spaceNavOverview', iconName: 'Compass' },
      { id: 'work-projects', path: '/work/projects', labelKey: 'spaceNavProjects', iconName: 'FolderKanban' },
      { id: 'work-focus', path: '/work/focus', labelKey: 'spaceNavFocus', iconName: 'Timer' },
      { id: 'work-progress', path: '/work/progress', labelKey: 'spaceNavProgress', iconName: 'BarChart2' },
    ],
  },
  {
    id: 'home',
    titleKey: 'spaceHomeTitle',
    descriptionKey: 'spaceHomeDesc',
    icon: '🏠',
    accentColor: 'amber',
    route: '/home',
    defaultEnabled: true,
    navigation: [
      { id: 'home-overview', path: '/home', labelKey: 'spaceNavHome', iconName: 'Compass' },
      { id: 'home-kitchen', path: '/home/recipes', labelKey: 'spaceNavKitchen', iconName: 'BookOpen' },
      { id: 'home-shopping', path: '/home/shopping', labelKey: 'spaceNavShopping', iconName: 'CheckSquare' },
      { id: 'home-management', path: '/home/tasks', labelKey: 'spaceNavHomeManagement', iconName: 'ListChecks' },
    ],
  },
  {
    id: 'plans',
    titleKey: 'spacePlansTitle',
    descriptionKey: 'spacePlansDesc',
    icon: '🎯',
    accentColor: 'indigo',
    route: '/plans',
    defaultEnabled: true,
    navigation: [
      { id: 'plans-overview', path: '/plans', labelKey: 'spaceNavFocusBoard', iconName: 'Compass' },
      { id: 'plans-list', path: '/plans/list', labelKey: 'spaceNavPlansList', iconName: 'Target' },
      { id: 'plans-learning', path: '/plans/learning', labelKey: 'spaceNavLearning', iconName: 'GraduationCap' },
      { id: 'plans-tasks', path: '/plans/tasks', labelKey: 'spaceNavAllTasks', iconName: 'CheckSquare' },
    ],
  },
  {
    id: 'finance',
    titleKey: 'spaceFinanceTitle',
    descriptionKey: 'spaceFinanceDesc',
    icon: '💰',
    accentColor: 'emerald',
    route: '/finance',
    defaultEnabled: true,
    navigation: [
      { id: 'finance-overview', path: '/finance', labelKey: 'spaceNavFinanceOverview', iconName: 'Wallet' },
      { id: 'finance-commitments', path: '/finance/commitments', labelKey: 'spaceNavFinanceCommitments', iconName: 'CalendarCheck' },
      { id: 'finance-wishlist', path: '/finance/wishlist', labelKey: 'spaceNavFinanceWishlist', iconName: 'PiggyBank' },
      { id: 'finance-insights', path: '/finance/insights', labelKey: 'spaceNavFinanceInsights', iconName: 'PieChart' },
    ],
  },
  {
    id: 'marsa',
    titleKey: 'spaceMarsaTitle',
    descriptionKey: 'spaceMarsaDesc',
    icon: '⚓',
    accentColor: 'sky',
    route: '/marsa',
    defaultEnabled: true,
    navigation: [
      { id: 'marsa-overview', path: '/marsa', labelKey: 'spaceNavMarsaHome', iconName: 'Anchor' },
    ],
  },
];

export function getEnabledSpaceConfigs(enabledSpaces?: string[]): LifeSpaceConfig[] {
  if (Array.isArray(enabledSpaces) && enabledSpaces.length > 0) {
    const configs = LIFE_SPACES_CONFIG.filter((space) => enabledSpaces.includes(space.id));
    return configs.length > 0 ? configs : LIFE_SPACES_CONFIG.filter((s) => s.defaultEnabled);
  }
  return LIFE_SPACES_CONFIG.filter((s) => s.defaultEnabled);
}
