import 'fake-indexeddb/auto';
import { liveQuery } from 'dexie';
import { db } from '../../db/database';
import { workspaceStorage } from '../../db/workspaceScope';
import { createPlan, saveMilestone } from '../../db/goalPlanQueries';
import { createWorkProject } from '../../db/projectQueries';
import { snoozePlanNudge } from '../../db/planMetaStore';
import { saveGoalTarget } from '../../db/goalTargetsQueries';
import { aggregateTodayFeed } from './todayAggregator';
import { executeCompleteAzkar, executeTogglePrayer, executeUndoAzkar } from './todayActions';
import { isAzkarCategoryCompletedToday } from '../../db/worshipQueries';
import { buildRhythmWindowsMeta, getResolvedRhythmOptions } from './todayRhythmEngine';
import { buildGroupedTodayTimeline } from './todayGroupingEngine';
import { buildTodayExecutiveBrief } from './todayBriefEngine';
import type { TodayItem } from './todayTypes';
import { DEFAULT_TODAY_PREFERENCES, type LifeTask } from '../../types';

function makeItem(overrides: Partial<TodayItem> & { id: string; sourceId: string; type: TodayItem['type']; space: TodayItem['space']; title: string }): TodayItem {
  return {
    timeTag: 'flexible',
    status: 'pending',
    isCompleted: false,
    actionType: 'toggle_task',
    sortKey: 50000,
    ...overrides,
  };
}

export async function runTodayGroupingEngineTests(): Promise<Array<{ name: string; passed: boolean }>> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const opts = getResolvedRhythmOptions(DEFAULT_TODAY_PREFERENCES);
  const windowsMeta = buildRhythmWindowsMeta(opts, false);
  const eveningWindow = windowsMeta.find((w) => w.id === 'evening')!;
  const workWindow = windowsMeta.find((w) => w.id === 'work')!;

  // 1. 5 prayers extracted into prayerStrip (ordered fajr..isha) and never in overdueItems or windows
  {
    const items: TodayItem[] = [
      makeItem({ id: 'p_isha', sourceId: 'isha', type: 'prayer', space: 'worship', title: 'صلاة العشاء', actionType: 'log_prayer', timeTag: 'scheduled' }),
      makeItem({ id: 'p_fajr', sourceId: 'fajr', type: 'prayer', space: 'worship', title: 'صلاة الفجر', actionType: 'log_prayer', timeTag: 'overdue' }),
      makeItem({ id: 'p_dhuhr', sourceId: 'dhuhr', type: 'prayer', space: 'worship', title: 'صلاة الظهر', actionType: 'log_prayer', timeTag: 'now' }),
      makeItem({ id: 'p_asr', sourceId: 'asr', type: 'prayer', space: 'worship', title: 'صلاة العصر', actionType: 'log_prayer', isCompleted: true, timeTag: 'completed' }),
      makeItem({ id: 'p_maghrib', sourceId: 'maghrib', type: 'prayer', space: 'worship', title: 'صلاة المغرب', actionType: 'log_prayer', timeTag: 'scheduled' }),
    ];
    const model = buildGroupedTodayTimeline({ items, opts, isWeekend: false, ar: true });
    const order = model.prayerStrip?.items.map((p) => p.sourceId).join(',');
    const anyInWindows = model.windows.some((w) => w.totalItems > 0);
    check(
      'Grouping: 5 prayers extracted in order & excluded from overdue/windows',
      order === 'fajr,dhuhr,asr,maghrib,isha' &&
        model.prayerStrip?.completedCount === 1 &&
        model.prayerStrip?.totalCount === 5 &&
        model.overdueItems.length === 0 &&
        !anyInWindows
    );
  }

  // 2. Worship rituals (dhikr, quran, worship_task) extracted into worshipRituals and excluded from overdueItems
  {
    const items: TodayItem[] = [
      makeItem({ id: 'a1', sourceId: 'morning', type: 'dhikr', space: 'worship', title: 'أذكار الصباح', actionType: 'open_azkar', timeTag: 'overdue' }),
      makeItem({ id: 'q1', sourceId: 'daily_wird', type: 'quran', space: 'worship', title: 'ورد القرآن', actionType: 'open_quran', timeTag: 'flexible' }),
      makeItem({ id: 'wc1', sourceId: 'c1', type: 'worship_task', space: 'worship', title: 'درس فقه', actionType: 'log_learning', isCompleted: true }),
    ];
    const model = buildGroupedTodayTimeline({ items, opts, isWeekend: false, ar: true });
    check(
      'Grouping: worship rituals grouped cleanly & excluded from overdueItems',
      model.worshipRituals !== null &&
        model.worshipRituals.items.length === 3 &&
        model.worshipRituals.pendingCount === 2 &&
        model.worshipRituals.completedCount === 1 &&
        model.overdueItems.length === 0
    );
  }

  // 3. Work project grouping & singleton unwrapping + cohesion across different scheduledTimes
  {
    const items: TodayItem[] = [
      makeItem({ id: 'w1', sourceId: 't1', type: 'work_task', space: 'work', title: 'API Auth', projectId: 'p_dash', projectTitle: 'لوحة التحكم', scheduledTime: '09:00', estimatedMinutes: 30 }),
      makeItem({ id: 'w2', sourceId: 't2', type: 'work_task', space: 'work', title: 'UI Table', projectId: 'p_dash', projectTitle: 'لوحة التحكم', scheduledTime: '17:00', estimatedMinutes: 25 }),
      makeItem({ id: 'w_single_named', sourceId: 't3', type: 'work_task', space: 'work', title: 'Fix Bug', projectId: 'p_api', projectTitle: 'تطبيق API' }),
      makeItem({ id: 'w_alone', sourceId: 't4', type: 'work_task', space: 'work', title: 'إيميل سريع' }),
    ];
    const model = buildGroupedTodayTimeline({ items, opts, isWeekend: false, ar: true });
    const allUnits = model.windows.flatMap((w) => w.units);
    const dashUnits = allUnits.filter((u) => u.kind === 'project_group' && u.projectId === 'p_dash');
    const apiUnits = allUnits.filter((u) => u.kind === 'project_group' && u.projectId === 'p_api');
    const aloneUnits = allUnits.filter((u) => u.kind === 'single_item' && u.item.id === 'w_alone');
    check(
      'Grouping: work projects stay cohesive in 1 window & single standalone unwraps',
      dashUnits.length === 1 &&
        dashUnits[0].kind === 'project_group' &&
        dashUnits[0].items.length === 2 &&
        dashUnits[0].totalPendingMinutes === 55 &&
        apiUnits.length === 1 &&
        aloneUnits.length === 1
    );
  }

  // 4. Home & Plans grouping (>= 2 grouped, singleton unwrapped)
  {
    const items: TodayItem[] = [
      makeItem({ id: 'h1', sourceId: 'ht1', type: 'home_task', space: 'home', title: 'مهمة بيت 1' }),
      makeItem({ id: 'h2', sourceId: 'ht2', type: 'home_task', space: 'home', title: 'مهمة بيت 2' }),
      makeItem({ id: 'pl1', sourceId: 'pt1', type: 'plan_action', space: 'plans', title: 'خطوة 1', planId: 'plan_a', planTitle: 'تعلم .NET' }),
      makeItem({ id: 'pl2', sourceId: 'pt2', type: 'plan_action', space: 'plans', title: 'خطوة 2', planId: 'plan_a', planTitle: 'تعلم .NET' }),
      makeItem({ id: 'fin1', sourceId: 'fc1', type: 'finance_commitment', space: 'finance', title: 'إيجار', actionType: 'toggle_finance_commitment' }),
    ];
    const model = buildGroupedTodayTimeline({ items, opts, isWeekend: false, ar: true });
    const allUnits = model.windows.flatMap((w) => w.units);
    const hasHomeGroup = allUnits.some((u) => u.kind === 'project_group' && u.id === 'group_home_general');
    const hasPlanGroup = allUnits.some((u) => u.kind === 'plan_group' && u.planId === 'plan_a');
    const hasFinSingle = allUnits.some((u) => u.kind === 'single_item' && u.item.id === 'fin1');
    check(
      'Grouping: Home >=2 grouped, Plans by planId grouped, Finance single',
      hasHomeGroup && hasPlanGroup && hasFinSingle
    );
  }

  // 5. buildTodayExecutiveBrief Q1/Q2/Q3 + no estimatedMinutes mutation + snooze exclusion
  {
    const recurringTask: LifeTask = {
      id: 't_rec',
      title: 'روتين متكرر',
      spaceId: 'home',
      priority: 'medium',
      isRecurring: true,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };
    const flexTask: LifeTask = {
      id: 't_flex',
      title: 'مهمة مرنة متأخرة',
      spaceId: 'work',
      priority: 'high',
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };
    const overdueRec = makeItem({ id: 'ov_rec', sourceId: 't_rec', type: 'home_routine', space: 'home', title: 'روتين متكرر', timeTag: 'overdue' });
    const overdueFlex = makeItem({ id: 'ov_flex', sourceId: 't_flex', type: 'work_task', space: 'work', title: 'مهمة مرنة متأخرة', timeTag: 'overdue' });
    const overduePrayer = makeItem({ id: 'p_fajr', sourceId: 'fajr', type: 'prayer', space: 'worship', title: 'صلاة الفجر', actionType: 'log_prayer', timeTag: 'overdue' });
    const quranItem = makeItem({ id: 'q_daily', sourceId: 'daily_wird', type: 'quran', space: 'worship', title: 'ورد القرآن', actionType: 'open_quran', actionPayload: { pagesRead: 0, targetPages: 10 } });

    const brief = buildTodayExecutiveBrief({
      items: [overdueRec, overdueFlex, overduePrayer, quranItem],
      overdueItems: [overdueRec, overdueFlex],
      snapshots: {
        plans: {
          activeCount: 2,
          avgProgress: 40,
          idlePlans: [
            { id: 'plan_idle_1', title: 'خطة الاحتياطي', idleDays: 5 },
            { id: 'plan_snoozed', title: 'خطة مؤجلة', idleDays: 6 },
          ],
        },
        finance: {
          dueCommitments: [
            { id: 'c1', title: 'فاتورة نت', amount: 250, cycleKey: '2026-12', isPaid: false, daysUntilDue: 0, currency: 'ج.م' },
          ],
        },
      },
      currentWindow: eveningWindow,
      isWeekend: false,
      lowEnergy: false,
      free20Min: false,
      topCandidate: null,
      tasksById: new Map([
        [recurringTask.id, recurringTask],
        [flexTask.id, flexTask],
      ]),
      snoozedPlanIds: new Set(['plan_snoozed']),
    });

    const recEntry = brief.attention.items.find((i) => i.id === 'att_overdue_ov_rec');
    const flexEntry = brief.attention.items.find((i) => i.id === 'att_overdue_ov_flex');
    const hasSnoozed = brief.attention.items.some((i) => i.planId === 'plan_snoozed');
    const hasIdle = brief.attention.items.some((i) => i.planId === 'plan_idle_1');
    const hasFinance = brief.attention.items.some((i) => i.category === 'finance_due');
    const hasQuran = brief.attention.items.some((i) => i.id === 'att_quran_unstarted');

    check(
      'Brief: Q1 counts & fallback mins without mutating TodayItem',
      brief.remaining.pendingCount === 4 &&
        brief.remaining.estimatedMinutes === 10 + 25 + 5 + 15 &&
        overdueFlex.estimatedMinutes === undefined
    );
    check(
      'Brief: Q2 guardrails defer, excludes snoozed plan, surfaces finance/idle/quran',
      Boolean(recEntry && !recEntry.quickActions.some((a) => a.kind === 'defer_tomorrow')) &&
        Boolean(flexEntry && flexEntry.quickActions.some((a) => a.kind === 'defer_tomorrow')) &&
        !hasSnoozed &&
        hasIdle &&
        hasFinance &&
        hasQuran
    );

    const calmBrief = buildTodayExecutiveBrief({
      items: [makeItem({ id: 'done1', sourceId: 'x', type: 'work_task', space: 'work', title: 'تم', isCompleted: true, timeTag: 'completed' })],
      overdueItems: [],
      currentWindow: workWindow,
      isWeekend: false,
      lowEnergy: false,
      free20Min: false,
      topCandidate: null,
    });
    check(
      'Brief: zero-guilt calm empty attention & all-done nowSummary',
      calmBrief.attention.count === 0 &&
        calmBrief.remaining.pendingCount === 0 &&
        calmBrief.nowSummary.answerAr.includes('لا مهام متبقية')
    );
  }

  // 6. aggregateTodayFeed additive fields + liveQuery ReadOnly safety + snooze filter
  {
    await db.tasks.clear();
    await db.projects.clear();
    await db.plans.clear();
    await db.planMilestones.clear();
    await db.goalTargets.clear();
    await db.azkarLogs.clear();
    await db.prayerDailyLogs.clear();
    workspaceStorage.clear();

    const testDate = '2026-12-31';
    const workProj = await createWorkProject({
      id: 'proj_test_dash',
      title: 'لوحة التحكم التجريبية',
      status: 'in_progress',
      steps: [],
    });
    await db.tasks.put({
      id: 't_proj_1',
      title: 'بناء جدول البيانات',
      spaceId: 'work',
      projectId: workProj.id,
      priority: 'high',
      dueDate: testDate,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    });

    const oldDate = '2026-12-01T00:00:00.000Z';
    const activePlan = await createPlan({
      id: 'plan_test_idle',
      title: 'خطة تجريبية',
      category: 'personal',
      status: 'active',
      color: '#6366f1',
      icon: 'Target',
    });
    await db.plans.update(activePlan.id, { updatedAt: oldDate, createdAt: oldDate });
    await saveMilestone({ id: 'ms_test_1', planId: activePlan.id, title: 'أول محطة', order: 1, isCompleted: false });
    await saveGoalTarget({
      id: 'gt_test_num',
      planId: activePlan.id,
      title: 'عدد الصفحات',
      kind: 'number',
      startValue: 0,
      currentValue: 5,
      targetValue: 20,
      unit: 'صفحة',
    });

    let liveQueryError: unknown = null;
    const feed = await new Promise<Awaited<ReturnType<typeof aggregateTodayFeed>>>((resolve, reject) => {
      const sub = liveQuery(() =>
        aggregateTodayFeed({
          customDateStr: testDate,
          preferences: { ...DEFAULT_TODAY_PREFERENCES, showWorship: false, showHealth: false, showHome: false, showFinance: false },
        })
      ).subscribe({
        next: (val) => {
          sub.unsubscribe();
          resolve(val);
        },
        error: (err) => {
          liveQueryError = err;
          sub.unsubscribe();
          reject(err);
        },
      });
    });

    const taskItem = feed.items.find((i) => i.sourceId === 't_proj_1');
    const card = feed.spaceSnapshots?.plans?.activeCards?.find((c) => c.id === activePlan.id);
    check(
      'Aggregator: additive projectId/projectTitle, plans activeCards & zero liveQuery ReadOnlyError',
      liveQueryError === null &&
        taskItem?.projectId === workProj.id &&
        taskItem?.projectTitle === 'لوحة التحكم التجريبية' &&
        card?.nextMilestone?.id === 'ms_test_1' &&
        card?.manualTarget?.id === 'gt_test_num'
    );

    // Snoozing hides the plan from idlePlans
    snoozePlanNudge(activePlan.id, 2);
    const feedAfterSnooze = await aggregateTodayFeed({
      customDateStr: testDate,
      preferences: { ...DEFAULT_TODAY_PREFERENCES, showWorship: false, showHealth: false, showHome: false, showFinance: false },
    });
    const stillIdle = (feedAfterSnooze.spaceSnapshots?.plans?.idlePlans ?? []).some((p) => p.id === activePlan.id);
    check('Aggregator: snoozed plan excluded from idlePlans', !stillIdle);
  }

  // 7. executeTogglePrayer bidirectional untoggle (when done only in Dexie) & Azkar Undo round-trip
  {
    const testDate = '2026-12-31';
    await db.prayerDailyLogs.clear();
    workspaceStorage.removeItem(`routine_prayers_${testDate}`);

    await db.prayerDailyLogs.put({
      id: `prayer_${testDate}_fajr`,
      prayerCode: 'fajr',
      logDate: testDate,
      status: 'on_time',
      completedAt: new Date().toISOString(),
    });

    // Pass currentDoneOverride = true (as UI does when reading merged state)
    const toggled = await executeTogglePrayer('fajr', testDate, true);
    const afterLog = await db.prayerDailyLogs.get(`prayer_${testDate}_fajr`);
    const untoggledCleanly = toggled.fard === false && (!afterLog || afterLog.status === 'missed');
    check('Actions: executeTogglePrayer untoggles Dexie-only prayer without snap-back', untoggledCleanly);

    // Azkar complete + undo round-trip
    await executeCompleteAzkar('morning', testDate);
    const afterComplete = await isAzkarCategoryCompletedToday('morning', testDate);
    await executeUndoAzkar('morning', testDate);
    const afterUndo = await isAzkarCategoryCompletedToday('morning', testDate);
    check('Actions: executeCompleteAzkar & executeUndoAzkar round-trip', afterComplete && !afterUndo);
  }

  return results;
}
