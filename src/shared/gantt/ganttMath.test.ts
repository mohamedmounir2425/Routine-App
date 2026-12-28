import type { LifeTask } from '../../types/tasks';
import { addDaysStr } from '../calendar/calendarMath';
import {
  GANTT_ZOOM_SPECS,
  areGanttConfigsEqual,
  barRectForDates,
  buildHeaderTiers,
  computeAutoFit,
  computeAutoReschedulePatches,
  computeBaselineDeltaDays,
  computeCriticalPath,
  computeDateRangePresets,
  computeRollupBar,
  computeTimelineWindow,
  createDefaultGanttViewConfig,
  dateToColumnX,
  deltaPxToDays,
  formatRollupPct,
  formatSmartDueDateAr,
  getOffscreenIndicator,
  getTaskGanttDates,
  routeOrthogonalDependencyPath,
  stepZoomScale,
  wouldCreateCycle,
  xToDateStr,
} from './ganttMath';

function makeTask(overrides: Partial<LifeTask> & { id: string }): LifeTask {
  return {
    spaceId: 'work',
    title: overrides.id,
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    createdAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

export function runGanttMathTests(): Array<{ name: string; passed: boolean; error?: string }> {
  const results: Array<{ name: string; passed: boolean; error?: string }> = [];
  const check = (name: string, fn: () => boolean) => {
    try {
      const ok = fn();
      results.push({ name, passed: ok, error: ok ? undefined : 'Assertion returned false' });
    } catch (err) {
      results.push({
        name,
        passed: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // 1. Default config & equality
  check('areGanttConfigsEqual ignores updatedAt and detects field differences', () => {
    const a = createDefaultGanttViewConfig('work');
    const b = { ...a, updatedAt: '2099-01-01T00:00:00.000Z' };
    const c = { ...a, zoomScale: 'month' as const };
    const d = { ...a, toggles: { ...a.toggles, showCriticalPath: true } };
    const e = { ...a, visibleColumns: { ...a.visibleColumns, assignee: true } };
    return (
      a.zoomScale === 'week' &&
      a.weekStartsOn === 6 &&
      a.weekendDays.join(',') === '5,6' &&
      a.sidebarWidth === 320 &&
      a.timelineDirection === 'ltr' &&
      Array.isArray(a.baselines) &&
      a.baselines.length === 0 &&
      a.activeBaselineId === null &&
      a.toggles.showDependencies &&
      !a.toggles.showCriticalPath &&
      !a.toggles.showSlackTime &&
      a.toggles.showProgressOnBars &&
      areGanttConfigsEqual(a, b) &&
      !areGanttConfigsEqual(a, c) &&
      !areGanttConfigsEqual(a, d) &&
      !areGanttConfigsEqual(a, e)
    );
  });

  // 2. Zoom stepping
  check('stepZoomScale steps cleanly across quarter/month/week/day and clamps bounds', () => {
    return (
      stepZoomScale('quarter', -1) === 'quarter' &&
      stepZoomScale('quarter', 1) === 'month' &&
      stepZoomScale('month', 1) === 'week' &&
      stepZoomScale('week', 1) === 'day' &&
      stepZoomScale('day', 1) === 'day' &&
      stepZoomScale('day', -1) === 'week'
    );
  });

  // 3. Task date normalization
  check('getTaskGanttDates handles both, swapped, start-only, due-only, and unscheduled', () => {
    const both = getTaskGanttDates({ startDate: '2026-12-10', dueDate: '2026-12-14' });
    const swapped = getTaskGanttDates({ startDate: '2026-12-14', dueDate: '2026-12-10' });
    const startOnly = getTaskGanttDates({ startDate: '2026-12-10' });
    const dueOnly = getTaskGanttDates({ dueDate: '2026-12-14' });
    const none = getTaskGanttDates({});
    return (
      both.isScheduled && both.startDate === '2026-12-10' && both.dueDate === '2026-12-14' &&
      swapped.isScheduled && swapped.startDate === '2026-12-10' && swapped.dueDate === '2026-12-14' &&
      startOnly.isScheduled && startOnly.startDate === '2026-12-10' && startOnly.dueDate === '2026-12-10' &&
      dueOnly.isScheduled && dueOnly.startDate === '2026-12-14' && dueOnly.dueDate === '2026-12-14' &&
      !none.isScheduled && none.startDate === null && none.dueDate === null
    );
  });

  // 4. Timeline window & minDays
  check('computeTimelineWindow respects minDays and pads around task & extra dates', () => {
    const winEmpty = computeTimelineWindow([], '2026-12-15', 'week');
    const winSpread = computeTimelineWindow(
      [
        makeTask({ id: 'a', startDate: '2026-06-01', dueDate: '2026-06-05' }),
        makeTask({ id: 'b', startDate: '2027-02-01', dueDate: '2027-02-10' }),
      ],
      '2026-12-15',
      'day',
      ['2027-03-01']
    );
    return (
      winEmpty.totalDays >= GANTT_ZOOM_SPECS.week.minDays &&
      winEmpty.startDate <= '2026-12-15' &&
      winEmpty.endDate >= '2026-12-15' &&
      winSpread.startDate <= '2026-05-18' &&
      winSpread.endDate >= '2027-03-31'
    );
  });

  // 5. Auto-fit
  check('computeAutoFit picks tightest scale fitting 85% viewport and falls back to quarter', () => {
    const empty = computeAutoFit([], 1000, '2026-12-15');
    const tight = computeAutoFit(
      [makeTask({ id: 't1', startDate: '2026-12-10', dueDate: '2026-12-19' })], // 10 days * 44 = 440 <= 850
      1000,
      '2026-12-15'
    );
    const medium = computeAutoFit(
      [makeTask({ id: 't2', startDate: '2026-12-01', dueDate: '2026-12-25' })], // 25 days * 28 = 700 <= 850; * 44 = 1100 > 850
      1000,
      '2026-12-15'
    );
    const wide = computeAutoFit(
      [makeTask({ id: 't3', startDate: '2026-01-01', dueDate: '2026-12-31' })], // 365 days
      1000,
      '2026-06-15'
    );
    return (
      empty.zoomScale === 'week' && empty.focusDate === '2026-12-15' &&
      tight.zoomScale === 'day' && tight.focusDate === '2026-12-14' &&
      medium.zoomScale === 'week' && medium.focusDate === '2026-12-13' &&
      wide.zoomScale === 'quarter'
    );
  });

  // 6. RTL & LTR column coordinates & xToDateStr
  check('dateToColumnX and xToDateStr mirror accurately between RTL and LTR', () => {
    const ws = '2026-12-01';
    const totalDays = 10;
    const dw = 20;
    const totalWidth = totalDays * dw; // 200
    const rtlDay0Left = dateToColumnX('2026-12-01', ws, totalDays, dw, 'rtl');
    const rtlDay9Left = dateToColumnX('2026-12-10', ws, totalDays, dw, 'rtl');
    const ltrDay0Left = dateToColumnX('2026-12-01', ws, totalDays, dw, 'ltr');
    const ltrDay9Left = dateToColumnX('2026-12-10', ws, totalDays, dw, 'ltr');
    return (
      rtlDay0Left === totalWidth - dw &&
      rtlDay9Left === 0 &&
      ltrDay0Left === 0 &&
      ltrDay9Left === totalWidth - dw &&
      xToDateStr(rtlDay0Left + dw / 2, ws, totalDays, dw, 'rtl') === '2026-12-01' &&
      xToDateStr(rtlDay9Left + dw / 2, ws, totalDays, dw, 'rtl') === '2026-12-10' &&
      xToDateStr(ltrDay0Left + dw / 2, ws, totalDays, dw, 'ltr') === '2026-12-01' &&
      xToDateStr(ltrDay9Left + dw / 2, ws, totalDays, dw, 'ltr') === '2026-12-10' &&
      xToDateStr(-50, ws, totalDays, dw, 'rtl') === '2026-12-10' &&
      xToDateStr(999, ws, totalDays, dw, 'rtl') === '2026-12-01' &&
      xToDateStr(-50, ws, totalDays, dw, 'ltr') === '2026-12-01' &&
      xToDateStr(999, ws, totalDays, dw, 'ltr') === '2026-12-10'
    );
  });

  // 7. barRectForDates
  check('barRectForDates computes RTL/LTR bounds, startX/finishX, and vertical centering', () => {
    const rtl = barRectForDates('2026-12-02', '2026-12-04', '2026-12-01', 10, 20, 40, 38, 'rtl', 24);
    const ltr = barRectForDates('2026-12-02', '2026-12-04', '2026-12-01', 10, 20, 40, 38, 'ltr', 24);
    return (
      rtl.width === 60 &&
      rtl.right === 180 &&
      rtl.left === 120 &&
      rtl.startX === 180 &&
      rtl.finishX === 120 &&
      rtl.top === 47 &&
      rtl.centerY === 59 &&
      ltr.width === 60 &&
      ltr.left === 20 &&
      ltr.right === 80 &&
      ltr.startX === 20 &&
      ltr.finishX === 80 &&
      ltr.top === 47
    );
  });

  // 8. deltaPxToDays
  check('deltaPxToDays handles RTL/LTR sign inversion without returning -0', () => {
    const rtlZero = deltaPxToDays(1, 20, 'rtl');
    const ltrZero = deltaPxToDays(-1, 20, 'ltr');
    return (
      deltaPxToDays(-60, 20, 'rtl') === 3 &&
      deltaPxToDays(40, 20, 'rtl') === -2 &&
      deltaPxToDays(60, 20, 'ltr') === 3 &&
      deltaPxToDays(-40, 20, 'ltr') === -2 &&
      Object.is(rtlZero, 0) &&
      Object.is(ltrZero, 0)
    );
  });

  // 9. Rollup bar
  check('computeRollupBar spans scheduled tasks, extends with fallback, and computes progress %', () => {
    const tasks = [
      makeTask({ id: '1', startDate: '2026-12-05', dueDate: '2026-12-08', status: 'DONE', isCompleted: true }),
      makeTask({ id: '2', startDate: '2026-12-10', dueDate: '2026-12-15', status: 'IN_PROGRESS' }),
      makeTask({ id: '3', status: 'DONE', isCompleted: true }), // unscheduled completed
    ];
    const r1 = computeRollupBar(tasks);
    const r2 = computeRollupBar([makeTask({ id: 'u1' })], '2026-12-01', '2026-12-20');
    const r3 = computeRollupBar([makeTask({ id: 'u2' })]);
    return (
      r1 !== null &&
      r1.startDate === '2026-12-05' &&
      r1.dueDate === '2026-12-15' &&
      r1.totalCount === 3 &&
      r1.completedCount === 2 &&
      r1.progressPct === 66.67 &&
      r2 !== null &&
      r2.startDate === '2026-12-01' &&
      r2.dueDate === '2026-12-20' &&
      r2.progressPct === 0 &&
      r3 === null
    );
  });

  // 9b. Rollup bar 2-decimal precision, subtask date expansion, override & formatting
  check('computeRollupBar supports 2-decimal precision, subtask date expansion, progressPctOverride, and formatRollupPct', () => {
    const eighteenTasks = Array.from({ length: 18 }, (_, i) =>
      makeTask({
        id: `t_${i}`,
        startDate: i === 0 ? '2026-12-10' : undefined,
        dueDate: i === 0 ? '2026-12-12' : undefined,
        status: i === 0 ? 'DONE' : 'TODO',
        isCompleted: i === 0,
        subtasks:
          i === 1
            ? [
                {
                  id: 's_early',
                  title: 'Early sub',
                  isCompleted: false,
                  order: 0,
                  startDate: '2026-12-02',
                  dueDate: '2026-12-03',
                },
                {
                  id: 's_late',
                  title: 'Late sub',
                  isCompleted: false,
                  order: 1,
                  startDate: '2026-12-18',
                  dueDate: '2026-12-25',
                },
              ]
            : undefined,
      })
    );
    const precisionRollup = computeRollupBar(eighteenTasks);
    const overrideRollup = computeRollupBar(eighteenTasks, undefined, undefined, 42.349);
    const overrideClamped = computeRollupBar(eighteenTasks, undefined, undefined, 150);
    return (
      precisionRollup !== null &&
      precisionRollup.startDate === '2026-12-02' &&
      precisionRollup.dueDate === '2026-12-25' &&
      precisionRollup.totalCount === 18 &&
      precisionRollup.completedCount === 1 &&
      precisionRollup.progressPct === 5.56 &&
      overrideRollup?.progressPct === 42.35 &&
      overrideClamped?.progressPct === 100 &&
      formatRollupPct(5.56) === '5.56%' &&
      formatRollupPct(50) === '50%' &&
      formatRollupPct(0) === '0%' &&
      formatRollupPct(10) === '10%' &&
      formatRollupPct(66.5) === '66.5%'
    );
  });

  // 10. Header tiers
  check('buildHeaderTiers produces aligned RTL tiers for day, week, month, and quarter', () => {
    const day = buildHeaderTiers('2026-12-28', 10, 'day', 44, 6, [5, 6], '2026-12-28', 'rtl');
    const week = buildHeaderTiers('2026-12-28', 14, 'week', 28, 6, [5, 6], '2026-12-28', 'rtl');
    const weekCompact = buildHeaderTiers('2026-12-28', 14, 'week', 16, 6, [5, 6], '2026-12-28', 'rtl');
    const month = buildHeaderTiers('2026-11-15', 60, 'month', 12, 6, [5, 6], '2026-12-28', 'rtl');
    const quarter = buildHeaderTiers('2026-01-01', 365, 'quarter', 5, 6, [5, 6], '2026-12-28', 'rtl');
    const dayTotalWidth = day.topTier.reduce((sum, c) => sum + c.width, 0);
    const quarterTotalWidth = quarter.bottomTier.reduce((sum, c) => sum + c.width, 0);
    return (
      day.columns.length === 10 &&
      day.bottomTier.length === 10 &&
      day.topTier.length === 2 && // Dec 2026 + Jan 2027
      dayTotalWidth === 10 * 44 &&
      day.topTier[0].label.includes('ديسمبر') &&
      day.bottomTier[0].isToday === true &&
      week.bottomTier.length === 14 &&
      weekCompact.bottomTier.length < 14 &&
      month.topTier.length === 2 && // 2026 + 2027
      quarter.bottomTier.length === 4 &&
      quarter.bottomTier[0].label === 'الربع 1' &&
      quarterTotalWidth === 365 * 5
    );
  });

  // 11. Cycle detection
  check('wouldCreateCycle catches self, direct reverse, and transitive cycles', () => {
    const tasks = [
      { id: 'A', dependsOnTaskIds: [] },
      { id: 'B', dependsOnTaskIds: ['A'] }, // A -> B
      { id: 'C', dependsOnTaskIds: ['B'] }, // B -> C
      { id: 'D', dependsOnTaskIds: [] },
    ];
    return (
      wouldCreateCycle(tasks, 'A', 'A') === true &&
      wouldCreateCycle(tasks, 'B', 'A') === true && // B->A creates A->B->A
      wouldCreateCycle(tasks, 'C', 'A') === true && // C->A creates A->B->C->A
      wouldCreateCycle(tasks, 'A', 'C') === false && // A->C is safe
      wouldCreateCycle(tasks, 'C', 'D') === false && // C->D is safe
      wouldCreateCycle(tasks, 'D', 'A') === false // D->A is safe
    );
  });

  // 12. Critical path (calendar-anchored ClickUp slack)
  check('computeCriticalPath uses calendar-anchored slack, identifies critical chain, and handles legacy cycles safely', () => {
    const tasks = [
      makeTask({ id: 'A', startDate: '2026-12-01', dueDate: '2026-12-03' }),
      makeTask({ id: 'B', startDate: '2026-12-04', dueDate: '2026-12-05', dependsOnTaskIds: ['A'] }),
      makeTask({ id: 'C', startDate: '2026-12-01', dueDate: '2026-12-02' }), // independent leaf, ends 3d before projectEndDate
      makeTask({ id: 'D', startDate: '2026-12-01', dueDate: '2026-12-01', dependsOnTaskIds: ['E'] }), // legacy cycle
      makeTask({ id: 'E', startDate: '2026-12-02', dueDate: '2026-12-02', dependsOnTaskIds: ['D'] }), // legacy cycle
      makeTask({ id: 'U' }), // unscheduled
    ];
    const projectEndDate = '2026-12-05';
    const { criticalTaskIds, criticalEdgeKeys, slackDaysByTaskId } = computeCriticalPath(tasks);
    return (
      criticalTaskIds.has('A') &&
      criticalTaskIds.has('B') &&
      !criticalTaskIds.has('C') &&
      !criticalTaskIds.has('U') &&
      criticalEdgeKeys.has('A->B') &&
      !criticalEdgeKeys.has('C->B') &&
      slackDaysByTaskId.get('A') === 0 &&
      slackDaysByTaskId.get('B') === 0 &&
      slackDaysByTaskId.get('C') === 3 &&
      addDaysStr('2026-12-02', slackDaysByTaskId.get('C') ?? -1) === projectEndDate &&
      !slackDaysByTaskId.has('U')
    );
  });

  // 12a. Critical path invariants: dependent LS anchor, staggered chains, overlapping dependent
  check('computeCriticalPath anchors dependent slack to successor LS-1 and never overshoots projectEndDate', () => {
    const tasks = [
      // Critical anchor chain ending on 2026-12-20
      makeTask({ id: 'M1', startDate: '2026-12-01', dueDate: '2026-12-10' }),
      makeTask({ id: 'M2', startDate: '2026-12-11', dueDate: '2026-12-20', dependsOnTaskIds: ['M1'] }),
      // Dependent chain ending early: V ends 2026-12-15 (slack 5 -> LS = 2026-12-18)
      makeTask({ id: 'P', startDate: '2026-12-05', dueDate: '2026-12-08' }),
      makeTask({ id: 'V', startDate: '2026-12-13', dueDate: '2026-12-15', dependsOnTaskIds: ['P'] }),
      // Late-starting independent leaf (starts near project end)
      makeTask({ id: 'LATE', startDate: '2026-12-16', dueDate: '2026-12-18' }),
      // Overlapping dependent pair: O2 starts before O1 ends
      makeTask({ id: 'O1', startDate: '2026-12-12', dueDate: '2026-12-17' }),
      makeTask({ id: 'O2', startDate: '2026-12-15', dueDate: '2026-12-20', dependsOnTaskIds: ['O1'] }),
      // Unscheduled
      makeTask({ id: 'U' }),
    ];
    const projectEndDate = '2026-12-20';
    const { criticalTaskIds, criticalEdgeKeys, slackDaysByTaskId } = computeCriticalPath(tasks);

    // Every scheduled task must satisfy dueDate + slack <= projectEndDate
    const allWithinProjectEnd = tasks.every((t) => {
      if (!t.dueDate) return true;
      const slack = slackDaysByTaskId.get(t.id);
      return slack !== undefined && slack >= 0 && addDaysStr(t.dueDate, slack) <= projectEndDate;
    });

    // V (2026-12-13..2026-12-15, span 2) is a leaf -> LF = 2026-12-20, LS = 2026-12-18, slack = 5
    const vSlack = slackDaysByTaskId.get('V') ?? -1;
    const vLatestStart = addDaysStr('2026-12-13', vSlack);
    // P (2026-12-05..2026-12-08) has dependent V -> P's slack must end at V's LS - 1 (2026-12-17)
    const pSlack = slackDaysByTaskId.get('P') ?? -1;
    const lateSlack = slackDaysByTaskId.get('LATE') ?? -1;

    return (
      allWithinProjectEnd &&
      slackDaysByTaskId.get('M2') === 0 &&
      slackDaysByTaskId.get('M1') === 0 &&
      criticalTaskIds.has('M1') &&
      criticalTaskIds.has('M2') &&
      criticalEdgeKeys.has('M1->M2') &&
      vSlack === 5 &&
      addDaysStr('2026-12-15', vSlack) === projectEndDate &&
      vLatestStart === '2026-12-18' &&
      pSlack === 9 &&
      addDaysStr('2026-12-08', pSlack) === addDaysStr(vLatestStart, -1) &&
      lateSlack === 2 &&
      addDaysStr('2026-12-18', lateSlack) === projectEndDate &&
      // Overlapping dependent O2 starts 2026-12-15 <= O1.dueDate 2026-12-17 -> O1 slack clamped to 0
      slackDaysByTaskId.get('O2') === 0 &&
      slackDaysByTaskId.get('O1') === 0 &&
      criticalTaskIds.has('O1') &&
      criticalTaskIds.has('O2') &&
      criticalEdgeKeys.has('O1->O2')
    );
  });

  // 12c. Date range presets
  check('computeDateRangePresets returns 7 Arabic presets for Saturday and Sunday week starts', () => {
    // 2026-12-28 is Monday
    const satPresets = computeDateRangePresets('2026-12-28', 6);
    const sunPresets = computeDateRangePresets('2026-12-28', 0);
    // 2027-01-01 is Friday (end of Saturday-start week)
    const onEndDay = computeDateRangePresets('2027-01-01', 6);

    const satMap = new Map(satPresets.map((p) => [p.key, p]));
    const sunMap = new Map(sunPresets.map((p) => [p.key, p]));
    const endDayMap = new Map(onEndDay.map((p) => [p.key, p]));

    return (
      satPresets.length === 7 &&
      satPresets.map((p) => p.key).join(',') ===
        'today,tomorrow,this_week_end,next_week,next_week_end,two_weeks,four_weeks' &&
      satMap.get('today')?.dateStr === '2026-12-28' &&
      satMap.get('today')?.label === 'اليوم' &&
      satMap.get('today')?.shortDateAr === '28 ديسمبر' &&
      satMap.get('tomorrow')?.dateStr === '2026-12-29' &&
      satMap.get('tomorrow')?.label === 'غداً' &&
      satMap.get('this_week_end')?.dateStr === '2027-01-01' &&
      satMap.get('this_week_end')?.label === 'نهاية هذا الأسبوع' &&
      satMap.get('this_week_end')?.shortDateAr === '1 يناير' &&
      satMap.get('next_week')?.dateStr === '2027-01-02' &&
      satMap.get('next_week')?.label === 'الأسبوع القادم' &&
      satMap.get('next_week_end')?.dateStr === '2027-01-08' &&
      satMap.get('next_week_end')?.label === 'نهاية الأسبوع القادم' &&
      satMap.get('two_weeks')?.dateStr === '2027-01-11' &&
      satMap.get('two_weeks')?.label === 'بعد أسبوعين' &&
      satMap.get('four_weeks')?.dateStr === '2027-01-25' &&
      satMap.get('four_weeks')?.label === 'بعد 4 أسابيع' &&
      sunPresets.length === 7 &&
      sunMap.get('this_week_end')?.dateStr === '2027-01-02' &&
      sunMap.get('next_week')?.dateStr === '2027-01-03' &&
      sunMap.get('next_week_end')?.dateStr === '2027-01-09' &&
      endDayMap.get('this_week_end')?.dateStr === '2027-01-01' &&
      endDayMap.get('next_week')?.dateStr === '2027-01-02' &&
      endDayMap.get('next_week_end')?.dateStr === '2027-01-08'
    );
  });

  // 12b. Baseline delta days
  check('computeBaselineDeltaDays returns positive for late, negative for early, and 0 for on-time', () => {
    const late = computeBaselineDeltaDays('2026-12-13', '2026-12-10');
    const early = computeBaselineDeltaDays('2026-12-08', '2026-12-10');
    const onTime = computeBaselineDeltaDays('2026-12-10', '2026-12-10');
    return late === 3 && early === -2 && Object.is(onTime, 0);
  });

  // 13. Auto-reschedule cascade
  check('computeAutoReschedulePatches cascades forward preserving durations and skips moved/unscheduled', () => {
    const tasks = [
      makeTask({ id: 'A', startDate: '2026-12-01', dueDate: '2026-12-03' }),
      makeTask({ id: 'B', startDate: '2026-12-04', dueDate: '2026-12-06', dependsOnTaskIds: ['A'] }), // 3d (diff=2)
      makeTask({ id: 'C', startDate: '2026-12-07', dueDate: '2026-12-07', dependsOnTaskIds: ['B'] }), // 1d (diff=0)
      makeTask({ id: 'D', startDate: '2026-12-20', dueDate: '2026-12-22', dependsOnTaskIds: ['A'] }), // far enough, no shift
      makeTask({ id: 'U', dependsOnTaskIds: ['A'] }), // unscheduled
    ];
    // Move A forward by 3 days -> 2026-12-04 .. 2026-12-06
    const patches = computeAutoReschedulePatches(tasks, 'A', '2026-12-04', '2026-12-06');
    const byId = new Map(patches.map((p) => [p.taskId, p]));
    return (
      !byId.has('A') &&
      !byId.has('D') &&
      !byId.has('U') &&
      byId.get('B')?.startDate === '2026-12-07' &&
      byId.get('B')?.dueDate === '2026-12-09' &&
      byId.get('B')?.previousStartDate === '2026-12-04' &&
      byId.get('C')?.startDate === '2026-12-10' &&
      byId.get('C')?.dueDate === '2026-12-10'
    );
  });

  // 14. Orthogonal SVG dependency routing
  check('routeOrthogonalDependencyPath produces forward and backward rounded paths in RTL and LTR', () => {
    const predRtl = barRectForDates('2026-12-01', '2026-12-03', '2026-12-01', 20, 20, 0, 38, 'rtl', 24);
    const succFwdRtl = barRectForDates('2026-12-06', '2026-12-08', '2026-12-01', 20, 20, 38, 38, 'rtl', 24);
    const succBackRtl = barRectForDates('2026-12-02', '2026-12-04', '2026-12-01', 20, 20, 38, 38, 'rtl', 24);
    const fwdRtl = routeOrthogonalDependencyPath(predRtl, succFwdRtl, 'rtl');
    const backRtl = routeOrthogonalDependencyPath(predRtl, succBackRtl, 'rtl');

    const predLtr = barRectForDates('2026-12-01', '2026-12-03', '2026-12-01', 20, 20, 0, 38, 'ltr', 24);
    const succFwdLtr = barRectForDates('2026-12-06', '2026-12-08', '2026-12-01', 20, 20, 38, 38, 'ltr', 24);
    const fwdLtr = routeOrthogonalDependencyPath(predLtr, succFwdLtr, 'ltr');

    return (
      fwdRtl.pathD.startsWith(`M ${predRtl.finishX} ${predRtl.centerY}`) &&
      fwdRtl.pathD.includes('Q ') &&
      fwdRtl.arrowPoints.startsWith(`${succFwdRtl.startX},${succFwdRtl.centerY} `) &&
      backRtl.pathD.includes('Q ') &&
      (backRtl.pathD.match(/Q /g) ?? []).length === 4 &&
      fwdLtr.arrowPoints.startsWith(`${succFwdLtr.startX},${succFwdLtr.centerY} `) &&
      Number.isFinite(fwdRtl.midPoint.x) &&
      Number.isFinite(backRtl.midPoint.y)
    );
  });

  // 15. Offscreen indicators
  check('getOffscreenIndicator reports earlier/later correctly for RTL and LTR', () => {
    return (
      getOffscreenIndicator(520, 600, 100, 400, 'rtl') === 'earlier' &&
      getOffscreenIndicator(20, 90, 100, 400, 'rtl') === 'later' &&
      getOffscreenIndicator(200, 300, 100, 400, 'rtl') === null &&
      getOffscreenIndicator(20, 90, 100, 400, 'ltr') === 'earlier' &&
      getOffscreenIndicator(520, 600, 100, 400, 'ltr') === 'later' &&
      getOffscreenIndicator(200, 300, 100, 400, 'ltr') === null
    );
  });

  // 16. Smart Arabic due dates
  check('formatSmartDueDateAr formats today, tomorrow, yesterday, same-year, cross-year, and empty', () => {
    const today = formatSmartDueDateAr('2026-12-28', '2026-12-28');
    const tomorrow = formatSmartDueDateAr('2026-12-29', '2026-12-28');
    const yesterday = formatSmartDueDateAr('2026-12-27', '2026-12-28');
    const sameYr = formatSmartDueDateAr('2026-12-15', '2026-12-28');
    const nextYr = formatSmartDueDateAr('2027-01-05', '2026-12-28');
    const empty = formatSmartDueDateAr(undefined, '2026-12-28');
    return (
      today.label === 'اليوم' && today.isToday && !today.isOverdue &&
      tomorrow.label === 'غداً' && !tomorrow.isOverdue && !tomorrow.isToday &&
      yesterday.label === 'أمس' && yesterday.isOverdue && !yesterday.isToday &&
      sameYr.label === '15 ديسمبر' && sameYr.isOverdue &&
      nextYr.label === '5 يناير 2027' && !nextYr.isOverdue &&
      empty.label === '' && !empty.isOverdue && !empty.isToday
    );
  });

  return results;
}
