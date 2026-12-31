import { liveQuery } from 'dexie';
import { db } from '../../db/database';
import { addDaysToLocalDate, getLocalDateString } from '../../utils/dateUtils';
import { aggregateTodayFeed } from './todayAggregator';
import { loadTodayInsights } from './todayInsights';
import { getSavedTodayPreferences, normalizeTodayPreferences } from './todayPreferencesService';
import { decideToday } from './todayDecisionEngine';
import { rollOverOverdueTasks } from './todayPlanningService';
import {
  buildHeroCandidates,
  classifyItemToWindow,
  computePostureBreakStatus,
  evaluatePacingGuard,
  getCurrentDayWindow,
  getResolvedRhythmOptions,
  groupItemsIntoRhythmWindows,
  isWeekendDate,
} from './todayRhythmEngine';
import type { TodayItem } from './todayTypes';
import type { LifeTask } from '../../types';

interface TestResult {
  name: string;
  passed: boolean;
}

function makeItem(overrides: Partial<TodayItem>): TodayItem {
  return {
    id: overrides.id ?? 'item_1',
    sourceId: overrides.sourceId ?? 'src_1',
    type: overrides.type ?? 'work_task',
    space: overrides.space ?? 'work',
    title: overrides.title ?? 'مهمة تجريبية',
    timeTag: overrides.timeTag ?? 'flexible',
    status: overrides.status ?? 'pending',
    isCompleted: overrides.isCompleted ?? false,
    actionType: overrides.actionType ?? 'toggle_task',
    sortKey: overrides.sortKey ?? 50000,
    ...overrides,
  };
}

export async function runTodayRhythmEngineTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const check = async (name: string, fn: () => void | Promise<void>) => {
    try {
      await fn();
      results.push({ name: `todayRhythm: ${name}`, passed: true });
    } catch (err) {
      console.error(`FAIL todayRhythm: ${name}`, err);
      results.push({ name: `todayRhythm: ${name}`, passed: false });
    }
  };

  await check('getCurrentDayWindow & classifyItemToWindow honor custom workStart/workEnd and weekend days', () => {
    const opts = getResolvedRhythmOptions({
      showWorship: true,
      showHealth: true,
      showWork: true,
      showHome: true,
      showPlans: true,
      rhythmOptions: {
        workStart: '09:00',
        workEnd: '17:00',
        weekendDays: [5, 6],
        postureBreakEnabled: true,
        postureBreakIntervalMinutes: 45,
        restBreakMinutes: 20,
      },
    });

    const dawn = new Date(2026, 11, 30, 6, 30); // Wed 06:30
    const work = new Date(2026, 11, 30, 11, 0); // Wed 11:00
    const afternoon = new Date(2026, 11, 30, 17, 30); // Wed 17:30
    const evening = new Date(2026, 11, 30, 20, 0); // Wed 20:00
    const friday = new Date(2026, 11, 25, 11, 0); // Fri

    if (getCurrentDayWindow(dawn, opts).id !== 'dawn') throw new Error('Expected dawn');
    if (getCurrentDayWindow(work, opts).id !== 'work') throw new Error('Expected work');
    if (getCurrentDayWindow(afternoon, opts).id !== 'afternoon') throw new Error('Expected afternoon');
    if (getCurrentDayWindow(evening, opts).id !== 'evening') throw new Error('Expected evening');
    if (!isWeekendDate(friday, opts.weekendDays)) throw new Error('Expected Friday weekend');
    if (isWeekendDate(work, opts.weekendDays)) throw new Error('Expected Wednesday weekday');

    if (classifyItemToWindow(makeItem({ type: 'quran', space: 'worship' }), opts, false) !== 'dawn') {
      throw new Error('Expected Quran in dawn');
    }
    if (classifyItemToWindow(makeItem({ type: 'work_task', space: 'work' }), opts, false) !== 'work') {
      throw new Error('Expected work task in work window on weekday');
    }
    if (classifyItemToWindow(makeItem({ type: 'work_task', space: 'work' }), opts, true) !== 'afternoon') {
      throw new Error('Expected unscheduled work task pushed to afternoon on weekend');
    }
    if (classifyItemToWindow(makeItem({ scheduledTime: '18:00', type: 'work_task' }), opts, false) !== 'afternoon') {
      throw new Error('Expected scheduledTime 18:00 in afternoon');
    }
  });

  await check('computePostureBreakStatus is strictly hidden outside work hours and weekends, due after interval', () => {
    const opts = getResolvedRhythmOptions({
      showWorship: true,
      showHealth: true,
      showWork: true,
      showHome: true,
      showPlans: true,
      rhythmOptions: {
        workStart: '08:30',
        workEnd: '15:00',
        weekendDays: [5, 6],
        postureBreakEnabled: true,
        postureBreakIntervalMinutes: 50,
      },
    });
    const atNight = new Date(2026, 11, 30, 21, 0);
    if (computePostureBreakStatus({ now: atNight, opts, lastBreakAtMs: null, isWeekend: false }).visible) {
      throw new Error('Posture break must be hidden at night');
    }
    const onWeekend = new Date(2026, 11, 25, 11, 0);
    if (computePostureBreakStatus({ now: onWeekend, opts, lastBreakAtMs: null, isWeekend: true }).visible) {
      throw new Error('Posture break must be hidden on weekend');
    }
    const inWork = new Date(2026, 11, 30, 11, 0);
    const fresh = computePostureBreakStatus({
      now: inWork,
      opts,
      lastBreakAtMs: inWork.getTime() - 20 * 60_000,
      isWeekend: false,
    });
    if (!fresh.visible || fresh.isDue || fresh.minutesSince !== 20) {
      throw new Error(`Unexpected fresh break status: ${JSON.stringify(fresh)}`);
    }
    const due = computePostureBreakStatus({
      now: inWork,
      opts,
      lastBreakAtMs: inWork.getTime() - 55 * 60_000,
      isWeekend: false,
    });
    if (!due.visible || !due.isDue) {
      throw new Error(`Expected posture break due: ${JSON.stringify(due)}`);
    }
  });

  await check('evaluatePacingGuard triggers consolidate after 3 heavy days and gentle_return after 2 idle days', () => {
    const todayStr = '2026-12-30';
    const heavyWeek = [
      { date: '2026-12-27', count: 9, focusMinutes: 60 },
      { date: '2026-12-28', count: 5, focusMinutes: 100 },
      { date: '2026-12-29', count: 8, focusMinutes: 40 },
      { date: '2026-12-30', count: 0, focusMinutes: 0 },
    ];
    if (evaluatePacingGuard(heavyWeek, todayStr)?.kind !== 'consolidate') {
      throw new Error('Expected consolidate notice');
    }

    const idleWeek = [
      { date: '2026-12-27', count: 4, focusMinutes: 20 },
      { date: '2026-12-28', count: 0, focusMinutes: 0 },
      { date: '2026-12-29', count: 0, focusMinutes: 0 },
      { date: '2026-12-30', count: 1, focusMinutes: 0 },
    ];
    if (evaluatePacingGuard(idleWeek, todayStr)?.kind !== 'gentle_return') {
      throw new Error('Expected gentle_return notice');
    }

    const balancedWeek = [
      { date: '2026-12-27', count: 4, focusMinutes: 30 },
      { date: '2026-12-28', count: 5, focusMinutes: 40 },
      { date: '2026-12-29', count: 3, focusMinutes: 25 },
      { date: '2026-12-30', count: 2, focusMinutes: 10 },
    ];
    if (evaluatePacingGuard(balancedWeek, todayStr) !== null) {
      throw new Error('Expected null for balanced week');
    }
  });

  await check('buildHeroCandidates protects critical deadlines under lowEnergy and free20Min', () => {
    const now = new Date(2026, 11, 30, 10, 0);
    const todayStr = getLocalDateString(now);
    const opts = getResolvedRhythmOptions();
    const deadlineIso = new Date(2026, 11, 30, 10, 45).toISOString();
    const tasks: LifeTask[] = [
      {
        id: 't_crit',
        spaceId: 'work',
        title: 'تسليم عاجل',
        priority: 'high',
        isCompleted: false,
        estimatedMinutes: 60,
        deadlineAt: deadlineIso,
        createdAt: todayStr,
      },
      {
        id: 't_quick',
        spaceId: 'home',
        title: 'مهمة سريعة',
        priority: 'low',
        isCompleted: false,
        estimatedMinutes: 10,
        createdAt: todayStr,
      },
    ];
    const items = [
      makeItem({ id: 'i_crit', sourceId: 't_crit', title: 'تسليم عاجل', estimatedMinutes: 60 }),
      makeItem({ id: 'i_quick', sourceId: 't_quick', space: 'home', type: 'home_task', title: 'مهمة سريعة', estimatedMinutes: 10 }),
    ];
    const decision = decideToday(items, tasks, undefined, now, 25);
    const candidatesLow = buildHeroCandidates({
      decision,
      items,
      windowId: 'work',
      isWeekend: false,
      lowEnergy: true,
      free20Min: false,
      opts,
    });
    const candidatesFree = buildHeroCandidates({
      decision,
      items,
      windowId: 'work',
      isWeekend: false,
      lowEnergy: false,
      free20Min: true,
      opts,
    });
    if (candidatesLow[0]?.item.sourceId !== 't_crit') {
      throw new Error('Expected deadline_risk preserved at index 0 in lowEnergy');
    }
    if (candidatesFree[0]?.item.sourceId !== 't_crit') {
      throw new Error('Expected deadline_risk preserved at index 0 in free20Min');
    }
    if (!candidatesFree.some((c) => c.item.sourceId === 't_quick')) {
      throw new Error('Expected quick task available in free20Min');
    }
  });

  await check('groupItemsIntoRhythmWindows isolates overdue items and skips skipped status', () => {
    const opts = getResolvedRhythmOptions();
    const { overdueItems, windows } = groupItemsIntoRhythmWindows(
      [
        makeItem({ id: 'od1', timeTag: 'overdue', isCompleted: false }),
        makeItem({ id: 'sk1', status: 'skipped', isCompleted: false }),
        makeItem({ id: 'ok1', type: 'quran', space: 'worship', isCompleted: true }),
      ],
      opts,
      false
    );
    if (overdueItems.length !== 1 || overdueItems[0].id !== 'od1') {
      throw new Error(`Expected 1 overdue item, got ${overdueItems.length}`);
    }
    const dawn = windows.find((w) => w.meta.id === 'dawn');
    if (!dawn || dawn.completedCount !== 1 || dawn.pendingCount !== 0) {
      throw new Error(`Unexpected dawn window: ${JSON.stringify(dawn)}`);
    }
  });

  await check('rollOverOverdueTasks persists flexible tasks and preserves fixed deadlines', async () => {
    const now = new Date();
    const todayStr = getLocalDateString(now);
    const yesterdayStr = addDaysToLocalDate(todayStr, -1);
    const tomorrowStr = addDaysToLocalDate(todayStr, 1);
    const flexId = 't_rollover_flex_test';
    const hardId = 't_rollover_hard_test';

    await db.tasks.bulkPut([
      {
        id: flexId,
        spaceId: 'home',
        title: 'مهمة مرنة متأخرة',
        priority: 'medium',
        isCompleted: false,
        dueDate: yesterdayStr,
        createdAt: now.toISOString(),
      },
      {
        id: hardId,
        spaceId: 'work',
        title: 'موعد ثابت',
        priority: 'high',
        isCompleted: false,
        dueDate: yesterdayStr,
        deadlineAt: `${todayStr}T18:00:00.000Z`,
        createdAt: now.toISOString(),
      },
    ]);

    try {
      const moved = await rollOverOverdueTasks([flexId, hardId], 'tomorrow', now);
      if (moved !== 1) throw new Error(`Expected 1 moved task, got ${moved}`);
      const flexAfter = await db.tasks.get(flexId);
      const hardAfter = await db.tasks.get(hardId);
      if (flexAfter?.dueDate !== tomorrowStr) {
        throw new Error(`Expected flex dueDate=${tomorrowStr}, got ${flexAfter?.dueDate}`);
      }
      if (hardAfter?.dueDate !== yesterdayStr) {
        throw new Error(`Expected hard deadline task untouched, got ${hardAfter?.dueDate}`);
      }
    } finally {
      await db.tasks.bulkDelete([flexId, hardId]);
    }
  });

  await check('normalizeTodayPreferences deep-merges partial legacy preferences safely', () => {
    const merged = normalizeTodayPreferences({
      showWorship: false,
      rhythmOptions: { workStart: '10:00' },
    });
    if (merged.showWorship !== false) throw new Error('Expected showWorship=false');
    if (merged.rhythmOptions?.workStart !== '10:00') throw new Error('Expected workStart=10:00');
    if (merged.rhythmOptions?.workEnd !== '15:00') throw new Error('Expected default workEnd=15:00');
    if (merged.worshipOptions?.prayers !== true) throw new Error('Expected default worshipOptions.prayers=true');
  });

  await check('Today liveQuery resolves cleanly without ReadOnlyError when routines/schedules exist', async () => {
    const routineId = 'routine_lq_test';
    await db.routines.put({
      id: routineId,
      name: 'تمارين اختبارية',
      description: 'اختبار liveQuery',
      exerciseIds: [],
      totalEstimatedMinutes: 15,
      level: 'gentle',
      tag: 'test',
      isCustom: true,
    });
    try {
      const prefs = getSavedTodayPreferences();
      const [feed] = await new Promise<[Awaited<ReturnType<typeof aggregateTodayFeed>>, Awaited<ReturnType<typeof loadTodayInsights>>]>((resolve, reject) => {
        const sub = liveQuery(() =>
          Promise.all([aggregateTodayFeed({ preferences: prefs }), loadTodayInsights()])
        ).subscribe({
          next: (val) => {
            sub.unsubscribe();
            resolve(val);
          },
          error: (err) => {
            sub.unsubscribe();
            reject(err);
          },
        });
      });
      if (!feed || !Array.isArray(feed.items)) {
        throw new Error('Expected valid TodayAggregationResult inside liveQuery');
      }
    } finally {
      await db.routines.delete(routineId);
      await db.healthRecords.delete(`training-${routineId}`);
    }
  });

  return results;
}
