import {
  Anchor,
  Briefcase,
  HeartPulse,
  Home,
  MoonStar,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { LifeSpaceId } from '../../types';

export interface TodaySpaceMeta {
  id: LifeSpaceId;
  labelAr: string;
  labelEn: string;
  route: string;
  icon: LucideIcon;
  iconBgClass: string;
  badgeClass: string;
  dotClass: string;
  borderActiveClass: string;
}

export const TODAY_SPACE_META: Record<LifeSpaceId, TodaySpaceMeta> = {
  worship: {
    id: 'worship',
    labelAr: 'العبادة',
    labelEn: 'Worship',
    route: '/worship',
    icon: MoonStar,
    iconBgClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
    borderActiveClass: 'border-emerald-500/45 bg-emerald-500/[0.06]',
  },
  work: {
    id: 'work',
    labelAr: 'العمل',
    labelEn: 'Work',
    route: '/work',
    icon: Briefcase,
    iconBgClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
    badgeClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/30',
    dotClass: 'bg-blue-500',
    borderActiveClass: 'border-blue-500/45 bg-blue-500/[0.06]',
  },
  health: {
    id: 'health',
    labelAr: 'الصحة',
    labelEn: 'Health',
    route: '/health',
    icon: HeartPulse,
    iconBgClass: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
    badgeClass: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
    dotClass: 'bg-cyan-500',
    borderActiveClass: 'border-cyan-500/45 bg-cyan-500/[0.06]',
  },
  home: {
    id: 'home',
    labelAr: 'المنزل',
    labelEn: 'Home',
    route: '/home',
    icon: Home,
    iconBgClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-500',
    borderActiveClass: 'border-amber-500/45 bg-amber-500/[0.06]',
  },
  plans: {
    id: 'plans',
    labelAr: 'الخطط',
    labelEn: 'Plans',
    route: '/plans',
    icon: Target,
    iconBgClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    badgeClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    dotClass: 'bg-indigo-500',
    borderActiveClass: 'border-indigo-500/45 bg-indigo-500/[0.06]',
  },
  finance: {
    id: 'finance',
    labelAr: 'الماليات',
    labelEn: 'Finance',
    route: '/finance',
    icon: Wallet,
    iconBgClass: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
    badgeClass: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/30',
    dotClass: 'bg-teal-500',
    borderActiveClass: 'border-teal-500/45 bg-teal-500/[0.06]',
  },
  marsa: {
    id: 'marsa',
    labelAr: 'مِرسى',
    labelEn: 'Marsa',
    route: '/marsa',
    icon: Anchor,
    iconBgClass: 'bg-slate-500/12 text-slate-700 dark:text-slate-300',
    badgeClass: 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/30',
    dotClass: 'bg-slate-500',
    borderActiveClass: 'border-slate-500/45 bg-slate-500/[0.06]',
  },
};

export const WEEKDAY_CHIPS_AR: ReadonlyArray<{ day: number; short: string; full: string }> = [
  { day: 0, short: 'أحد', full: 'الأحد' },
  { day: 1, short: 'إثنين', full: 'الإثنين' },
  { day: 2, short: 'ثلاثاء', full: 'الثلاثاء' },
  { day: 3, short: 'أربعاء', full: 'الأربعاء' },
  { day: 4, short: 'خميس', full: 'الخميس' },
  { day: 5, short: 'جمعة', full: 'الجمعة' },
  { day: 6, short: 'سبت', full: 'السبت' },
];
