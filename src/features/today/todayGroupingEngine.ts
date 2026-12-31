import type { TodayRhythmOptions } from '../../types';
import {
  buildRhythmWindowsMeta,
  classifyItemToWindow,
  type DayRhythmWindowId,
  type DayRhythmWindowMeta,
} from './todayRhythmEngine';
import type { TodayItem, TodaySpaceSnapshots } from './todayTypes';

export interface PrayerStripUnit {
  kind: 'prayer_strip';
  items: TodayItem[];
  completedCount: number;
  totalCount: number;
  nextPrayerNameAr?: string;
  nextPrayerTime?: string;
  nextPrayerCountdown?: string;
}

export interface WorshipRitualsGroupUnit {
  kind: 'worship_rituals';
  items: TodayItem[];
  pendingCount: number;
  completedCount: number;
  totalEstimatedMinutes: number;
}

export interface ProjectGroupUnit {
  kind: 'project_group';
  id: string;
  space: 'work' | 'home';
  projectId: string | null;
  title: string;
  items: TodayItem[];
  pendingCount: number;
  completedCount: number;
  totalPendingMinutes: number;
  hasHighPriority: boolean;
  hasNow: boolean;
}

export interface PlanGroupUnit {
  kind: 'plan_group';
  id: string;
  space: 'plans';
  planId: string | null;
  title: string;
  items: TodayItem[];
  pendingCount: number;
  completedCount: number;
  totalPendingMinutes: number;
  hasHighPriority: boolean;
  hasNow: boolean;
}

export interface SingleItemUnit {
  kind: 'single_item';
  id: string;
  item: TodayItem;
}

export type TodayTimelineUnit = ProjectGroupUnit | PlanGroupUnit | SingleItemUnit;

export interface GroupedTodayWindow {
  meta: DayRhythmWindowMeta;
  units: TodayTimelineUnit[];
  totalItems: number;
  pendingCount: number;
  completedCount: number;
}

export interface GroupedTodayTimelineModel {
  prayerStrip: PrayerStripUnit | null;
  worshipRituals: WorshipRitualsGroupUnit | null;
  overdueItems: TodayItem[];
  windows: GroupedTodayWindow[];
  totalVisibleItems: number;
}

const PRAYER_ORDER: Record<string, number> = {
  fajr: 0,
  dhuhr: 1,
  asr: 2,
  maghrib: 3,
  isha: 4,
};

function sortBySortKey(a: TodayItem, b: TodayItem): number {
  return a.sortKey - b.sortKey || a.id.localeCompare(b.id);
}

function summarizeGroupItems(items: TodayItem[]) {
  const sorted = [...items].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return sortBySortKey(a, b);
  });
  const pending = sorted.filter((i) => !i.isCompleted);
  return {
    sorted,
    pendingCount: pending.length,
    completedCount: sorted.length - pending.length,
    totalPendingMinutes: pending.reduce(
      (sum, i) => sum + (typeof i.estimatedMinutes === 'number' && i.estimatedMinutes > 0 ? i.estimatedMinutes : 0),
      0
    ),
    hasHighPriority: pending.some((i) => i.priority === 'high'),
    hasNow: pending.some((i) => i.timeTag === 'now'),
  };
}

function pickGroupWindow(
  items: TodayItem[],
  fallback: DayRhythmWindowId,
  opts: Required<TodayRhythmOptions>,
  isWeekend: boolean
): DayRhythmWindowId {
  const timedPending = items
    .filter((i) => !i.isCompleted && i.scheduledTime && /^\d{1,2}:\d{2}$/.test(i.scheduledTime))
    .sort((a, b) => (a.scheduledTime || '').localeCompare(b.scheduledTime || ''));
  if (timedPending.length > 0) {
    return classifyItemToWindow(timedPending[0], opts, isWeekend);
  }
  return fallback;
}

function unitFirstSortKey(unit: TodayTimelineUnit): number {
  if (unit.kind === 'single_item') return unit.item.sortKey;
  return unit.items[0]?.sortKey ?? 99999;
}

function isUnitAllCompleted(unit: TodayTimelineUnit): boolean {
  if (unit.kind === 'single_item') return unit.item.isCompleted;
  return unit.pendingCount === 0 && unit.completedCount > 0;
}

function unitHasNow(unit: TodayTimelineUnit): boolean {
  if (unit.kind === 'single_item') return !unit.item.isCompleted && unit.item.timeTag === 'now';
  return unit.hasNow;
}

function unitHasHighPriority(unit: TodayTimelineUnit): boolean {
  if (unit.kind === 'single_item') return !unit.item.isCompleted && unit.item.priority === 'high';
  return unit.hasHighPriority;
}

/**
 * Pure downstream grouping engine that transforms flat TodayItem[] into:
 * - A single calm PrayerStripUnit (5 prayers never pollute overdueItems or windows)
 * - A single collapsible WorshipRitualsGroupUnit (Azkar, Quran, Worship courses)
 * - Genuine non-worship overdueItems
 * - 4 cohesive rhythm windows where projects & plans are never split across windows
 */
export function buildGroupedTodayTimeline(input: {
  items: TodayItem[];
  opts: Required<TodayRhythmOptions>;
  isWeekend: boolean;
  ar?: boolean;
  worshipSnapshot?: TodaySpaceSnapshots['worship'];
}): GroupedTodayTimelineModel {
  const { items, opts, isWeekend, ar = true, worshipSnapshot } = input;

  const prayerItems: TodayItem[] = [];
  const ritualItems: TodayItem[] = [];
  const overdueItems: TodayItem[] = [];
  const remaining: TodayItem[] = [];

  for (const item of items) {
    if (item.status === 'skipped') continue;

    if (item.type === 'prayer') {
      prayerItems.push(item);
      continue;
    }

    if (item.type === 'dhikr' || item.type === 'quran' || item.type === 'worship_task') {
      ritualItems.push(item);
      continue;
    }

    if (item.timeTag === 'overdue' && !item.isCompleted) {
      overdueItems.push(item);
      continue;
    }

    remaining.push(item);
  }

  // Build Prayer Strip
  const sortedPrayers = [...prayerItems].sort(
    (a, b) => (PRAYER_ORDER[a.sourceId] ?? 99) - (PRAYER_ORDER[b.sourceId] ?? 99)
  );
  const prayerStrip: PrayerStripUnit | null =
    sortedPrayers.length > 0
      ? {
          kind: 'prayer_strip',
          items: sortedPrayers,
          completedCount: sortedPrayers.filter((p) => p.isCompleted).length,
          totalCount: sortedPrayers.length,
          nextPrayerNameAr: worshipSnapshot?.nextPrayerNameAr,
          nextPrayerTime: worshipSnapshot?.nextPrayerTime,
          nextPrayerCountdown: worshipSnapshot?.nextPrayerCountdown,
        }
      : null;

  // Build Worship Rituals Group (Azkar + Quran + Worship courses/tasks)
  const sortedRituals = [...ritualItems].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    const rank = (t: TodayItem['type']) => (t === 'dhikr' ? 0 : t === 'quran' ? 1 : 2);
    const diff = rank(a.type) - rank(b.type);
    return diff !== 0 ? diff : sortBySortKey(a, b);
  });
  const worshipRituals: WorshipRitualsGroupUnit | null =
    sortedRituals.length > 0
      ? {
          kind: 'worship_rituals',
          items: sortedRituals,
          pendingCount: sortedRituals.filter((r) => !r.isCompleted).length,
          completedCount: sortedRituals.filter((r) => r.isCompleted).length,
          totalEstimatedMinutes: sortedRituals
            .filter((r) => !r.isCompleted)
            .reduce(
              (sum, r) =>
                sum + (typeof r.estimatedMinutes === 'number' && r.estimatedMinutes > 0 ? r.estimatedMinutes : 0),
              0
            ),
        }
      : null;

  // Cohesive grouping before window assignment
  const metas = buildRhythmWindowsMeta(opts, isWeekend);
  const windowBuckets = new Map<DayRhythmWindowId, TodayTimelineUnit[]>([
    ['dawn', []],
    ['work', []],
    ['afternoon', []],
    ['evening', []],
  ]);

  const pushUnit = (winId: DayRhythmWindowId, unit: TodayTimelineUnit) => {
    windowBuckets.get(winId)!.push(unit);
  };

  // Partition remaining by space
  const workByProject = new Map<string, TodayItem[]>();
  const workStandalone: TodayItem[] = [];
  const homeByProject = new Map<string, TodayItem[]>();
  const homeStandalone: TodayItem[] = [];
  const plansByPlan = new Map<string, TodayItem[]>();
  const plansStandalone: TodayItem[] = [];
  const singles: TodayItem[] = [];

  for (const item of remaining) {
    if (item.space === 'work') {
      if (item.projectId) {
        const list = workByProject.get(item.projectId) || [];
        list.push(item);
        workByProject.set(item.projectId, list);
      } else {
        workStandalone.push(item);
      }
      continue;
    }

    if (item.space === 'home') {
      if (item.projectId) {
        const list = homeByProject.get(item.projectId) || [];
        list.push(item);
        homeByProject.set(item.projectId, list);
      } else {
        homeStandalone.push(item);
      }
      continue;
    }

    if (item.space === 'plans') {
      if (item.planId) {
        const list = plansByPlan.get(item.planId) || [];
        list.push(item);
        plansByPlan.set(item.planId, list);
      } else {
        plansStandalone.push(item);
      }
      continue;
    }

    singles.push(item);
  }

  // 1. Work named projects (ALWAYS grouped so header shows "Project · X remaining")
  const defaultWorkWin: DayRhythmWindowId = isWeekend ? 'afternoon' : 'work';
  for (const [projectId, groupItems] of workByProject.entries()) {
    const stats = summarizeGroupItems(groupItems);
    const title =
      groupItems[0].projectTitle ||
      groupItems[0].categoryLabel ||
      (ar ? 'مشروع عمل' : 'Work project');
    const unit: ProjectGroupUnit = {
      kind: 'project_group',
      id: `group_work_${projectId}`,
      space: 'work',
      projectId,
      title,
      items: stats.sorted,
      pendingCount: stats.pendingCount,
      completedCount: stats.completedCount,
      totalPendingMinutes: stats.totalPendingMinutes,
      hasHighPriority: stats.hasHighPriority,
      hasNow: stats.hasNow,
    };
    pushUnit(pickGroupWindow(groupItems, defaultWorkWin, opts, isWeekend), unit);
  }

  // Work standalone tasks (>= 2 grouped, singleton unwrapped)
  if (workStandalone.length >= 2) {
    const stats = summarizeGroupItems(workStandalone);
    const unit: ProjectGroupUnit = {
      kind: 'project_group',
      id: 'group_work_general',
      space: 'work',
      projectId: null,
      title: ar ? 'مهام عمل اليوم' : 'Today work tasks',
      items: stats.sorted,
      pendingCount: stats.pendingCount,
      completedCount: stats.completedCount,
      totalPendingMinutes: stats.totalPendingMinutes,
      hasHighPriority: stats.hasHighPriority,
      hasNow: stats.hasNow,
    };
    pushUnit(pickGroupWindow(workStandalone, defaultWorkWin, opts, isWeekend), unit);
  } else if (workStandalone.length === 1) {
    const item = workStandalone[0];
    pushUnit(classifyItemToWindow(item, opts, isWeekend), {
      kind: 'single_item',
      id: item.id,
      item,
    });
  }

  // 2. Home named projects (>= 2 grouped, singleton unwrapped)
  for (const [projectId, groupItems] of homeByProject.entries()) {
    if (groupItems.length >= 2) {
      const stats = summarizeGroupItems(groupItems);
      const title =
        groupItems[0].projectTitle ||
        groupItems[0].categoryLabel ||
        (ar ? 'مشروع منزلي' : 'Home project');
      const unit: ProjectGroupUnit = {
        kind: 'project_group',
        id: `group_home_${projectId}`,
        space: 'home',
        projectId,
        title,
        items: stats.sorted,
        pendingCount: stats.pendingCount,
        completedCount: stats.completedCount,
        totalPendingMinutes: stats.totalPendingMinutes,
        hasHighPriority: stats.hasHighPriority,
        hasNow: stats.hasNow,
      };
      pushUnit(pickGroupWindow(groupItems, 'evening', opts, isWeekend), unit);
    } else {
      const item = groupItems[0];
      pushUnit(classifyItemToWindow(item, opts, isWeekend), {
        kind: 'single_item',
        id: item.id,
        item,
      });
    }
  }

  // Home standalone tasks (>= 2 grouped, singleton unwrapped)
  if (homeStandalone.length >= 2) {
    const stats = summarizeGroupItems(homeStandalone);
    const unit: ProjectGroupUnit = {
      kind: 'project_group',
      id: 'group_home_general',
      space: 'home',
      projectId: null,
      title: ar ? 'مهام المنزل اليوم' : 'Home tasks today',
      items: stats.sorted,
      pendingCount: stats.pendingCount,
      completedCount: stats.completedCount,
      totalPendingMinutes: stats.totalPendingMinutes,
      hasHighPriority: stats.hasHighPriority,
      hasNow: stats.hasNow,
    };
    pushUnit(pickGroupWindow(homeStandalone, 'evening', opts, isWeekend), unit);
  } else if (homeStandalone.length === 1) {
    const item = homeStandalone[0];
    pushUnit(classifyItemToWindow(item, opts, isWeekend), {
      kind: 'single_item',
      id: item.id,
      item,
    });
  }

  // 3. Plans grouped by planId (>= 2 grouped, singletons combined)
  for (const [planId, groupItems] of plansByPlan.entries()) {
    if (groupItems.length >= 2) {
      const stats = summarizeGroupItems(groupItems);
      const title =
        groupItems[0].planTitle ||
        groupItems[0].categoryLabel ||
        (ar ? 'خطة نشطة' : 'Active plan');
      const unit: PlanGroupUnit = {
        kind: 'plan_group',
        id: `group_plan_${planId}`,
        space: 'plans',
        planId,
        title,
        items: stats.sorted,
        pendingCount: stats.pendingCount,
        completedCount: stats.completedCount,
        totalPendingMinutes: stats.totalPendingMinutes,
        hasHighPriority: stats.hasHighPriority,
        hasNow: stats.hasNow,
      };
      pushUnit(pickGroupWindow(groupItems, 'afternoon', opts, isWeekend), unit);
    } else {
      plansStandalone.push(groupItems[0]);
    }
  }

  if (plansStandalone.length >= 2) {
    const stats = summarizeGroupItems(plansStandalone);
    const unit: PlanGroupUnit = {
      kind: 'plan_group',
      id: 'group_plans_general',
      space: 'plans',
      planId: null,
      title: ar ? 'خطوات الخطط والتعلّم' : 'Plans & learning steps',
      items: stats.sorted,
      pendingCount: stats.pendingCount,
      completedCount: stats.completedCount,
      totalPendingMinutes: stats.totalPendingMinutes,
      hasHighPriority: stats.hasHighPriority,
      hasNow: stats.hasNow,
    };
    pushUnit(pickGroupWindow(plansStandalone, 'afternoon', opts, isWeekend), unit);
  } else if (plansStandalone.length === 1) {
    const item = plansStandalone[0];
    pushUnit(classifyItemToWindow(item, opts, isWeekend), {
      kind: 'single_item',
      id: item.id,
      item,
    });
  }

  // 4. Health & Finance & any other single items
  for (const item of singles) {
    pushUnit(classifyItemToWindow(item, opts, isWeekend), {
      kind: 'single_item',
      id: item.id,
      item,
    });
  }

  // Sort units inside each window and assemble final windows array
  const windows: GroupedTodayWindow[] = metas.map((meta) => {
    const units = [...(windowBuckets.get(meta.id) ?? [])].sort((a, b) => {
      const aDone = isUnitAllCompleted(a);
      const bDone = isUnitAllCompleted(b);
      if (aDone !== bDone) return aDone ? 1 : -1;

      const aNow = unitHasNow(a);
      const bNow = unitHasNow(b);
      if (aNow !== bNow) return aNow ? -1 : 1;

      const aHigh = unitHasHighPriority(a);
      const bHigh = unitHasHighPriority(b);
      if (aHigh !== bHigh) return aHigh ? -1 : 1;

      const keyDiff = unitFirstSortKey(a) - unitFirstSortKey(b);
      return keyDiff !== 0 ? keyDiff : a.id.localeCompare(b.id);
    });

    let totalItems = 0;
    let pendingCount = 0;
    let completedCount = 0;
    for (const u of units) {
      if (u.kind === 'single_item') {
        totalItems += 1;
        if (u.item.isCompleted) completedCount += 1;
        else pendingCount += 1;
      } else {
        totalItems += u.items.length;
        pendingCount += u.pendingCount;
        completedCount += u.completedCount;
      }
    }

    return {
      meta,
      units,
      totalItems,
      pendingCount,
      completedCount,
    };
  });

  overdueItems.sort(sortBySortKey);

  const totalVisibleItems =
    (prayerStrip ? prayerStrip.totalCount : 0) +
    (worshipRituals ? worshipRituals.items.length : 0) +
    overdueItems.length +
    windows.reduce((sum, w) => sum + w.totalItems, 0);

  return {
    prayerStrip,
    worshipRituals,
    overdueItems,
    windows,
    totalVisibleItems,
  };
}
