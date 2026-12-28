import type { LifeTask } from '../../types/tasks';
import {
  addDaysStr,
  areCalendarConfigsEqual,
  buildAllDayDatePatch,
  buildTimedSlotPatch,
  buildWeekSpanLanes,
  createDefaultCalendarViewConfig,
  diffDaysStr,
  expandRecurringTasksForRange,
  formatTimeMinutes,
  getContinuousMonthWeeks,
  getIsoWeekNumber,
  getLocalGmtLabel,
  getMonthGridWeeks,
  getRangeDates,
  getTaskDateRange,
  getWeekStartDateStr,
  isTaskAllDay,
  isTaskInPast,
  isWeekendDate,
  layoutTimedEventsForDay,
  navigateAnchorDate,
  resizeAllDayTaskEnd,
  resizeTimedTaskEnd,
  shiftTaskByDays,
} from './calendarMath';
import { getSmartEstimateSuggestions } from './smartEstimate';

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

export function runCalendarMathTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => {
    results.push({ name, passed });
  };

  // 1. Saturday vs Sunday week starts
  const satWeeks = getMonthGridWeeks('2026-12-15', 6, true, [5, 6], '2026-12-15');
  const sunWeeks = getMonthGridWeeks('2026-12-15', 0, true, [0, 6], '2026-12-15');
  check(
    'Saturday week start begins grid on Saturday and ends on Friday',
    satWeeks.length >= 5 &&
      satWeeks[0].days.length === 7 &&
      satWeeks[0].days[0].dayOfWeek === 6 &&
      satWeeks[0].days[6].dayOfWeek === 5 &&
      satWeeks[0].days[0].dateStr === '2026-11-28'
  );
  check(
    'Sunday week start begins grid on Sunday and ends on Saturday',
    sunWeeks.length >= 5 &&
      sunWeeks[0].days.length === 7 &&
      sunWeeks[0].days[0].dayOfWeek === 0 &&
      sunWeeks[0].days[6].dayOfWeek === 6 &&
      sunWeeks[0].days[0].dateStr === '2026-11-29'
  );

  // 2. Fri/Sat vs Sat/Sun weekends & hidden weekends
  const friSatNoWeekends = getMonthGridWeeks('2026-12-15', 6, false, [5, 6], '2026-12-15');
  const satSunNoWeekends = getMonthGridWeeks('2026-12-15', 0, false, [0, 6], '2026-12-15');
  check(
    'Hidden Fri/Sat weekends produce 5-day Sun-Thu weeks',
    isWeekendDate('2026-12-04', [5, 6]) &&
      isWeekendDate('2026-12-05', [5, 6]) &&
      !isWeekendDate('2026-12-06', [5, 6]) &&
      friSatNoWeekends.every(
        (w) => w.days.length === 5 && w.days.every((d) => !d.isWeekend && d.dayOfWeek !== 5 && d.dayOfWeek !== 6)
      )
  );
  check(
    'Hidden Sat/Sun weekends produce 5-day Mon-Fri weeks',
    isWeekendDate('2026-12-05', [0, 6]) &&
      isWeekendDate('2026-12-06', [0, 6]) &&
      satSunNoWeekends.every(
        (w) => w.days.length === 5 && w.days.every((d) => !d.isWeekend && d.dayOfWeek !== 0 && d.dayOfWeek !== 6)
      )
  );

  // 3. getRangeDates and navigateAnchorDate
  const weekRange = getRangeDates('2026-12-16', 'week', 6, true, [5, 6]);
  const fourDaysNoWknd = getRangeDates('2026-12-10', '4days', 6, false, [5, 6]); // Thu Dec 10 -> Thu, Sun, Mon, Tue
  const dayRange = getRangeDates('2026-12-16', 'day', 6, true, [5, 6]);
  check(
    'getRangeDates handles week, 4days with hidden weekends, and day modes',
    weekRange.length === 7 &&
      weekRange[0] === '2026-12-12' &&
      weekRange[6] === '2026-12-18' &&
      fourDaysNoWknd.length === 4 &&
      fourDaysNoWknd.join(',') === '2026-12-10,2026-12-13,2026-12-14,2026-12-15' &&
      dayRange.length === 1 &&
      dayRange[0] === '2026-12-16'
  );
  check(
    'navigateAnchorDate clamps month end dates and shifts week/4days/day/schedule cleanly',
    navigateAnchorDate('2027-01-31', 'month', 1) === '2027-02-28' &&
      navigateAnchorDate('2026-12-15', 'week', 1) === '2026-12-22' &&
      navigateAnchorDate('2026-12-15', '4days', -1) === '2026-12-11' &&
      navigateAnchorDate('2026-12-15', 'day', 1) === '2026-12-16' &&
      navigateAnchorDate('2026-12-15', 'schedule', 1) === '2026-12-29' &&
      navigateAnchorDate('2026-12-15', 'schedule', -1) === '2026-12-01'
  );

  // 4. Multi-day task crossing week boundary
  const crossWeekTask = makeTask({
    id: 'cross-week',
    startDate: '2026-12-09',
    dueDate: '2026-12-15',
  });
  const week1 = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'];
  const week2 = ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];
  const seg1 = buildWeekSpanLanes(week1, [crossWeekTask], '2026-12-10')[0];
  const seg2 = buildWeekSpanLanes(week2, [crossWeekTask], '2026-12-10')[0];
  check(
    'Multi-day task crossing week boundary splits with accurate continuesBefore/continuesAfter flags',
    !!seg1 &&
      seg1.startCol === 4 &&
      seg1.spanCols === 3 &&
      !seg1.continuesBefore &&
      seg1.continuesAfter &&
      !!seg2 &&
      seg2.startCol === 0 &&
      seg2.spanCols === 4 &&
      seg2.continuesBefore &&
      !seg2.continuesAfter
  );

  // 5. Multi-day task crossing month/year boundary (Dec 29 – Jan 3)
  const crossMonthTask = makeTask({
    id: 'cross-month',
    startDate: '2026-12-29',
    dueDate: '2027-01-03',
  });
  const decJanWeek = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'];
  const janNextWeek = ['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];
  const decSeg = buildWeekSpanLanes(decJanWeek, [crossMonthTask], '2026-12-30')[0];
  const janSeg = buildWeekSpanLanes(janNextWeek, [crossMonthTask], '2026-12-30')[0];
  check(
    'Multi-day task crossing Dec 29 - Jan 3 spans year boundary cleanly',
    diffDaysStr('2026-12-29', '2027-01-03') === 5 &&
      decSeg.startCol === 3 &&
      decSeg.spanCols === 4 &&
      decSeg.continuesAfter &&
      janSeg.startCol === 0 &&
      janSeg.spanCols === 2 &&
      janSeg.continuesBefore &&
      !janSeg.continuesAfter &&
      getIsoWeekNumber('2026-12-31') === 53
  );

  // 6. 3 overlapping multi-day lanes + hidden weekends mapping
  const spanLong = makeTask({ id: 'span-long', startDate: '2026-12-06', dueDate: '2026-12-10', createdAt: '2026-12-01T01:00:00Z' });
  const spanMed = makeTask({ id: 'span-med', startDate: '2026-12-07', dueDate: '2026-12-09', createdAt: '2026-12-01T02:00:00Z' });
  const spanShort = makeTask({ id: 'span-short', startDate: '2026-12-07', dueDate: '2026-12-08', createdAt: '2026-12-01T03:00:00Z' });
  const spanDisjoint = makeTask({ id: 'span-disjoint', startDate: '2026-12-09', dueDate: '2026-12-10', createdAt: '2026-12-01T04:00:00Z' });
  const sunThuDays = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
  const lanes = buildWeekSpanLanes(sunThuDays, [spanShort, spanMed, spanLong, spanDisjoint], '2026-12-06');
  const laneById = new Map(lanes.map((s) => [s.task.id, s]));
  check(
    '3 overlapping multi-day tasks pack longer-first into lanes 0, 1, 2 and reuse lane 2 for disjoint task',
    laneById.get('span-long')?.lane === 0 &&
      laneById.get('span-med')?.lane === 1 &&
      laneById.get('span-short')?.lane === 2 &&
      laneById.get('span-disjoint')?.lane === 2 &&
      laneById.get('span-long')?.spanCols === 5
  );

  // 7. Weekend-only task disappears cleanly when weekends are hidden; crossing task clips cleanly
  const wkndOnly = makeTask({ id: 'wknd-only', startDate: '2026-12-04', dueDate: '2026-12-05' });
  const crossWknd = makeTask({ id: 'cross-wknd', startDate: '2026-12-05', dueDate: '2026-12-07' });
  const clippedLanes = buildWeekSpanLanes(sunThuDays, [wkndOnly, crossWknd], '2026-12-06');
  check(
    'Hidden weekend columns omit weekend-only tasks and mark clipped crossing bars continuesBefore',
    clippedLanes.length === 1 &&
      clippedLanes[0].task.id === 'cross-wknd' &&
      clippedLanes[0].startCol === 0 &&
      clippedLanes[0].spanCols === 2 &&
      clippedLanes[0].continuesBefore
  );

  // 8. Timed event overlap clusters: 2-way, 3-way, and separate cluster
  const t1 = makeTask({ id: 't1', ...buildTimedSlotPatch('2026-12-15', 9 * 60, 10 * 60) });
  const t2 = makeTask({ id: 't2', ...buildTimedSlotPatch('2026-12-15', 9 * 60 + 30, 10 * 60 + 30) });
  const t3 = makeTask({ id: 't3', ...buildTimedSlotPatch('2026-12-15', 9 * 60 + 45, 11 * 60) });
  const t4 = makeTask({ id: 't4', ...buildTimedSlotPatch('2026-12-15', 14 * 60, 15 * 60) });
  const t5 = makeTask({ id: 't5', ...buildTimedSlotPatch('2026-12-15', 14 * 60 + 30, 14 * 60 + 40) }); // clamped to min 20m
  const tSolo = makeTask({ id: 't-solo', ...buildTimedSlotPatch('2026-12-15', 18 * 60, 19 * 60) });
  const timedLayouts = layoutTimedEventsForDay('2026-12-15', [t1, t2, t3, t4, t5, tSolo], '2026-12-15');
  const layoutById = new Map(timedLayouts.map((l) => [l.task.id, l]));
  check(
    'Timed event layout computes 3-way overlap, 2-way overlap with 20m floor, and separate 1-col cluster',
    layoutById.get('t1')?.totalCols === 3 &&
      layoutById.get('t2')?.totalCols === 3 &&
      layoutById.get('t3')?.totalCols === 3 &&
      new Set([layoutById.get('t1')?.colIndex, layoutById.get('t2')?.colIndex, layoutById.get('t3')?.colIndex]).size === 3 &&
      layoutById.get('t4')?.totalCols === 2 &&
      layoutById.get('t5')?.totalCols === 2 &&
      (layoutById.get('t5')!.endMinutes - layoutById.get('t5')!.startMinutes) === 20 &&
      layoutById.get('t-solo')?.totalCols === 1 &&
      layoutById.get('t-solo')?.colIndex === 0 &&
      Math.abs(layoutById.get('t-solo')!.topPct - 75) < 0.01
  );

  // 9. UTC timed slot patch vs all-day timezone safety
  const allDayTask = makeTask({ id: 'ad', startDate: '2026-12-15', dueDate: '2026-12-16' });
  const falseAllDayWithoutTime = makeTask({ id: 'no-time', isAllDay: false, dueDate: '2026-12-15' });
  const timedPatch = buildTimedSlotPatch('2026-12-15', 10 * 60 + 30, 12 * 60);
  const timedTask = makeTask({ id: 'timed', ...timedPatch });
  const allDayPatch = buildAllDayDatePatch('2026-12-20', '2026-12-18'); // end < start clamped
  check(
    'isTaskAllDay safely keeps date-only tasks all-day while timed slot patch emits UTC ISO + mirrors',
    isTaskAllDay(allDayTask) &&
      isTaskAllDay(falseAllDayWithoutTime) &&
      !isTaskAllDay(timedTask) &&
      typeof timedPatch.startAt === 'string' &&
      timedPatch.startAt.endsWith('Z') &&
      timedPatch.scheduledTime === '10:30' &&
      timedPatch.estimatedMinutes === 90 &&
      getTaskDateRange(timedTask)?.startDate === '2026-12-15' &&
      allDayPatch.isAllDay === true &&
      allDayPatch.startDate === '2026-12-20' &&
      allDayPatch.dueDate === '2026-12-20'
  );

  // 10. shiftTaskByDays preserves duration for both all-day and timed tasks
  const shiftedAllDay = shiftTaskByDays(allDayTask, 3);
  const shiftedTimed = shiftTaskByDays(timedTask, -2);
  const originalDurationMs = new Date(timedTask.endAt!).getTime() - new Date(timedTask.startAt!).getTime();
  const shiftedDurationMs = new Date(shiftedTimed.endAt!).getTime() - new Date(shiftedTimed.startAt!).getTime();
  check(
    'shiftTaskByDays shifts all-day and timed tasks while preserving duration and isAllDay',
    shiftedAllDay.startDate === '2026-12-18' &&
      shiftedAllDay.dueDate === '2026-12-19' &&
      shiftedAllDay.isAllDay === true &&
      shiftedTimed.startDate === '2026-12-13' &&
      shiftedTimed.dueDate === '2026-12-13' &&
      shiftedTimed.isAllDay === false &&
      shiftedTimed.scheduledTime === '10:30' &&
      Math.abs(shiftedDurationMs - originalDurationMs) < 3_600_001 // allows DST hour shift if crossing DST
  );

  // 11. resizeAllDayTaskEnd and resizeTimedTaskEnd clamping
  const resizedValid = resizeAllDayTaskEnd(allDayTask, '2026-12-20');
  const resizedClamped = resizeAllDayTaskEnd(allDayTask, '2026-12-10');
  const resizedTimedMin = resizeTimedTaskEnd(timedTask, 10 * 60 + 35); // clamped to +15m
  const resizedTimedMax = resizeTimedTaskEnd(timedTask, 1600); // clamped to 1440
  check(
    'resizeAllDayTaskEnd clamps >= startDate and resizeTimedTaskEnd clamps [start+15, 1440]',
    resizedValid.dueDate === '2026-12-20' &&
      resizedClamped.dueDate === '2026-12-15' &&
      resizedTimedMin.estimatedMinutes === 15 &&
      resizedTimedMax.estimatedMinutes === 1440 - (10 * 60 + 30)
  );

  // 12. isTaskInPast, formatting helpers, and default configs
  const pastTask = makeTask({ id: 'past', startDate: '2026-12-01', dueDate: '2026-12-09' });
  const todayTask = makeTask({ id: 'today', startDate: '2026-12-05', dueDate: '2026-12-10' });
  const futureTask = makeTask({ id: 'future', dueDate: '2026-12-11' });
  check(
    'isTaskInPast distinguishes past, ongoing/today, future, and undated tasks',
    isTaskInPast(pastTask, '2026-12-10') &&
      !isTaskInPast(todayTask, '2026-12-10') &&
      !isTaskInPast(futureTask, '2026-12-10') &&
      !isTaskInPast(makeTask({ id: 'undated' }), '2026-12-10')
  );
  check(
    'formatTimeMinutes and getLocalGmtLabel format 12h/24h and GMT offset cleanly',
    formatTimeMinutes(0, '12h') === '12:00 AM' &&
      formatTimeMinutes(14 * 60 + 5, '12h') === '2:05 PM' &&
      formatTimeMinutes(14 * 60 + 5, '24h') === '14:05' &&
      /^GMT([+-]\d+(:\d{2})?)$/.test(getLocalGmtLabel())
  );

  // 13. areCalendarConfigsEqual ignores updatedAt and detects real diffs
  const cfgSpace = createDefaultCalendarViewConfig('work', 'space');
  const cfgSpaceCopy = { ...cfgSpace, updatedAt: '2099-01-01T00:00:00.000Z' };
  const cfgModified = { ...cfgSpace, viewMode: 'week' as const };
  const cfgGlobal = createDefaultCalendarViewConfig('global', 'global');
  const cfgRestDiff = { ...cfgSpace, restDays: ['2026-12-30'] };
  const cfgLayerDiff = {
    ...cfgSpace,
    contextLayers: { ...cfgSpace.contextLayers, prayers: true },
  };
  check(
    'areCalendarConfigsEqual ignores updatedAt, defaults space vs global colorBy & contextLayers, and detects edits',
    cfgSpace.weekStartsOn === 6 &&
      cfgSpace.weekendDays.join(',') === '5,6' &&
      cfgSpace.colorBy === 'status' &&
      cfgGlobal.colorBy === 'space' &&
      cfgGlobal.contextLayers.prayers &&
      !cfgSpace.contextLayers.prayers &&
      Array.isArray(cfgSpace.restDays) &&
      areCalendarConfigsEqual(cfgSpace, cfgSpaceCopy) &&
      !areCalendarConfigsEqual(cfgSpace, cfgModified) &&
      !areCalendarConfigsEqual(cfgSpace, cfgRestDiff) &&
      !areCalendarConfigsEqual(cfgSpace, cfgLayerDiff)
  );

  // 14. addDaysStr crosses leap day accurately
  check(
    'addDaysStr handles leap year boundary accurately',
    addDaysStr('2028-02-28', 1) === '2028-02-29' &&
      addDaysStr('2028-02-29', 1) === '2028-03-01'
  );

  // 15. Continuous month weeks generate contiguous, non-overlapping weeks across boundaries
  const contSat = getContinuousMonthWeeks('2026-12-28', 10, 6, true, [5, 6], '2026-12-28');
  const allContDates = contSat.flatMap((w) => w.days.map((d) => d.dateStr));
  const contNoWeekends = getContinuousMonthWeeks('2026-12-28', 4, 0, false, [0, 6], '2026-12-28');
  check(
    'getContinuousMonthWeeks produces contiguous weeks without gaps/duplicates and respects weekStartsOn/weekends',
    contSat.length === 10 &&
      getWeekStartDateStr('2026-12-28', 6) === '2026-12-26' &&
      allContDates.length === 70 &&
      new Set(allContDates).size === 70 &&
      allContDates.includes('2027-01-01') &&
      allContDates.every((d, i) => i === 0 || diffDaysStr(allContDates[i - 1], d) === 1) &&
      contNoWeekends.every((w) => w.days.length === 5 && w.days.every((d) => !d.isWeekend))
  );

  // 16. Smart time estimate natural-language parsing (EN & AR)
  const bare23 = getSmartEstimateSuggestions('23');
  const explicit23m = getSmartEstimateSuggestions('23m');
  const decimal25h = getSmartEstimateSuggestions('2.5h');
  const combined = getSmartEstimateSuggestions('1h 30m');
  const colonFmt = getSmartEstimateSuggestions('1:45');
  const arHours = getSmartEstimateSuggestions('3س');
  const arMins = getSmartEstimateSuggestions('45د');
  check(
    'getSmartEstimateSuggestions handles bare numbers, units, combined, colon, and Arabic input',
    bare23[0]?.minutes === 1380 &&
      bare23[1]?.minutes === 23 &&
      explicit23m.length === 1 &&
      explicit23m[0].minutes === 23 &&
      decimal25h[0]?.minutes === 150 &&
      combined[0]?.minutes === 90 &&
      colonFmt[0]?.minutes === 105 &&
      arHours[0]?.minutes === 180 &&
      arMins[0]?.minutes === 45
  );

  // 17. expandRecurringTasksForRange projects undated/recurring tasks cleanly
  const weekDays = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']; // Sat..Fri
  const undatedDaily = makeTask({
    id: 'r_daily',
    spaceId: 'home',
    isRecurring: true,
    recurrenceRule: 'daily',
  });
  const undatedWeekdaysTimed = makeTask({
    id: 'r_wd',
    spaceId: 'home',
    isRecurring: true,
    recurrenceRule: 'weekdays',
    scheduledTime: '08:30',
    estimatedMinutes: 30,
  });
  const datedWeeklyMon = makeTask({
    id: 'r_wk',
    spaceId: 'home',
    isRecurring: true,
    recurrenceRule: 'weekly',
    startDate: '2026-12-28', // Monday
    dueDate: '2026-12-28',
  });
  const monthProj = expandRecurringTasksForRange(
    [undatedDaily, datedWeeklyMon],
    weekDays,
    '2026-12-28',
    [5, 6],
    'month'
  );
  const wdProj = expandRecurringTasksForRange(
    [undatedWeekdaysTimed],
    weekDays,
    '2026-12-28',
    [5, 6],
    'timegrid'
  );
  const wkProj = expandRecurringTasksForRange(
    [datedWeeklyMon],
    [...weekDays, '2027-01-04'], // includes next Monday
    '2026-12-28',
    [5, 6],
    'timegrid'
  );
  check(
    'expandRecurringTasksForRange projects undated routines on today in month and matching days in timegrid',
    monthProj.length === 2 &&
      monthProj[0].startDate === '2026-12-28' &&
      monthProj[1].startDate === '2026-12-28' &&
      wdProj.length === 5 &&
      wdProj.every((t) => t.isAllDay === false && t.scheduledTime === '08:30') &&
      wkProj.length === 2 &&
      wkProj[0].startDate === '2026-12-28' &&
      wkProj[1].startDate === '2027-01-04'
  );

  return results;
}
