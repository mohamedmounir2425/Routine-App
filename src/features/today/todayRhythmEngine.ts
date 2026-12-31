import type { TodayPreferences, TodayRhythmOptions } from '../../types';
import { addDaysToLocalDate } from '../../utils/dateUtils';
import type { DayDecision, decideToday } from './todayDecisionEngine';
import type { TodayItem } from './todayTypes';

export type DayRhythmWindowId = 'dawn' | 'work' | 'afternoon' | 'evening';

export interface DayRhythmWindowMeta {
  id: DayRhythmWindowId;
  labelAr: string;
  labelEn: string;
  subtitleAr: string;
  startMinutes: number;
  endMinutes: number;
  glowClass: string;
}

export interface GroupedRhythmWindow {
  meta: DayRhythmWindowMeta;
  items: TodayItem[];
  pendingCount: number;
  completedCount: number;
}

export interface PacingGuardNotice {
  kind: 'consolidate' | 'gentle_return';
  headlineAr: string;
  messageAr: string;
}

export interface PostureBreakStatus {
  visible: boolean;
  isDue: boolean;
  minutesSince: number;
  intervalMinutes: number;
  todayCount: number;
  dailyTarget: number;
  streakDays: number;
}

const DEFAULT_RHYTHM_OPTS: Required<TodayRhythmOptions> = {
  workStart: '08:30',
  workEnd: '15:00',
  weekendDays: [5, 6],
  postureBreakEnabled: true,
  postureBreakIntervalMinutes: 50,
  restBreakMinutes: 15,
  focusAnchor: 'balanced',
};

const AFTERNOON_END_MINUTES = 19 * 60; // 19:00

function parseHHmm(value: string | undefined, fallback: number): number {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return fallback;
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallback;
  }
  return h * 60 + m;
}

export function getResolvedRhythmOptions(prefs?: TodayPreferences): Required<TodayRhythmOptions> {
  const raw = prefs?.rhythmOptions;
  const workStart = raw?.workStart && /^\d{2}:\d{2}$/.test(raw.workStart)
    ? raw.workStart
    : DEFAULT_RHYTHM_OPTS.workStart;
  const workEnd = raw?.workEnd && /^\d{2}:\d{2}$/.test(raw.workEnd)
    ? raw.workEnd
    : DEFAULT_RHYTHM_OPTS.workEnd;
  const startMin = parseHHmm(workStart, 8 * 60 + 30);
  const endMin = parseHHmm(workEnd, 15 * 60);
  const safeWorkEnd = endMin > startMin + 30 ? workEnd : DEFAULT_RHYTHM_OPTS.workEnd;
  const safeWorkStart = endMin > startMin + 30 ? workStart : DEFAULT_RHYTHM_OPTS.workStart;
  const weekendDays = Array.isArray(raw?.weekendDays)
    ? raw.weekendDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [...DEFAULT_RHYTHM_OPTS.weekendDays];
  const interval = typeof raw?.postureBreakIntervalMinutes === 'number' && Number.isFinite(raw.postureBreakIntervalMinutes)
    ? Math.max(15, Math.min(180, Math.round(raw.postureBreakIntervalMinutes)))
    : DEFAULT_RHYTHM_OPTS.postureBreakIntervalMinutes;
  const restMinutes = typeof raw?.restBreakMinutes === 'number' && Number.isFinite(raw.restBreakMinutes)
    ? Math.max(5, Math.min(45, Math.round(raw.restBreakMinutes)))
    : DEFAULT_RHYTHM_OPTS.restBreakMinutes;

  const validAnchors = new Set(['balanced', 'worship_first', 'deep_work_first', 'health_first']);
  const focusAnchor = raw?.focusAnchor && validAnchors.has(raw.focusAnchor)
    ? raw.focusAnchor
    : DEFAULT_RHYTHM_OPTS.focusAnchor;

  return {
    workStart: safeWorkStart,
    workEnd: safeWorkEnd,
    weekendDays,
    postureBreakEnabled: typeof raw?.postureBreakEnabled === 'boolean'
      ? raw.postureBreakEnabled
      : DEFAULT_RHYTHM_OPTS.postureBreakEnabled,
    postureBreakIntervalMinutes: interval,
    restBreakMinutes: restMinutes,
    focusAnchor,
  };
}

export function isWeekendDate(now: Date, weekendDays: number[]): boolean {
  return weekendDays.includes(now.getDay());
}

export function buildRhythmWindowsMeta(
  opts: Required<TodayRhythmOptions>,
  isWeekend: boolean
): DayRhythmWindowMeta[] {
  const workStartMin = parseHHmm(opts.workStart, 8 * 60 + 30);
  const workEndMin = Math.max(workStartMin + 60, parseHHmm(opts.workEnd, 15 * 60));
  const afternoonEndMin = Math.max(workEndMin + 60, AFTERNOON_END_MINUTES);

  return [
    {
      id: 'dawn',
      labelAr: 'الفجر والصباح',
      labelEn: 'Dawn & Morning',
      subtitleAr: 'بداية صافية قبل انشغال اليوم',
      startMinutes: 0,
      endMinutes: workStartMin,
      glowClass: 'bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.28),rgba(245,158,11,0.12)_45%,transparent_72%)]',
    },
    {
      id: 'work',
      labelAr: isWeekend ? 'الصباح والظهيرة' : 'العمل والظهيرة',
      labelEn: isWeekend ? 'Midday' : 'Work & Midday',
      subtitleAr: isWeekend ? 'وقت مرن للراحة وما يهمك' : 'تركيز هادئ مع فواصل حركة منتظمة',
      startMinutes: workStartMin,
      endMinutes: workEndMin,
      glowClass: 'bg-[radial-gradient(ellipse_at_top_right,rgba(59,130,246,0.25),rgba(14,165,233,0.10)_45%,transparent_72%)]',
    },
    {
      id: 'afternoon',
      labelAr: 'العصر والمغرب',
      labelEn: 'Afternoon & Maghrib',
      subtitleAr: 'استراحة وتعلّم وخطوات خفيفة',
      startMinutes: workEndMin,
      endMinutes: afternoonEndMin,
      glowClass: 'bg-[radial-gradient(ellipse_at_top_right,rgba(99,102,241,0.24),rgba(245,158,11,0.12)_45%,transparent_72%)]',
    },
    {
      id: 'evening',
      labelAr: 'المساء والراحة',
      labelEn: 'Evening & Rest',
      subtitleAr: 'إغلاق هادئ ومهام البيت والصحة',
      startMinutes: afternoonEndMin,
      endMinutes: 24 * 60,
      glowClass: 'bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.22),rgba(71,85,105,0.12)_45%,transparent_72%)]',
    },
  ];
}

export function getCurrentDayWindow(
  now: Date,
  opts: Required<TodayRhythmOptions>
): DayRhythmWindowMeta {
  const isWeekend = isWeekendDate(now, opts.weekendDays);
  const windows = buildRhythmWindowsMeta(opts, isWeekend);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return (
    windows.find((w) => nowMinutes >= w.startMinutes && nowMinutes < w.endMinutes) ??
    windows[windows.length - 1]
  );
}

export function classifyItemToWindow(
  item: TodayItem,
  opts: Required<TodayRhythmOptions>,
  isWeekend: boolean
): DayRhythmWindowId {
  const workStartMin = parseHHmm(opts.workStart, 8 * 60 + 30);
  const workEndMin = Math.max(workStartMin + 60, parseHHmm(opts.workEnd, 15 * 60));
  const afternoonEndMin = Math.max(workEndMin + 60, AFTERNOON_END_MINUTES);

  if (item.scheduledTime && /^\d{1,2}:\d{2}$/.test(item.scheduledTime)) {
    const mins = parseHHmm(item.scheduledTime, -1);
    if (mins >= 0) {
      if (mins < workStartMin) return 'dawn';
      if (mins < workEndMin) return 'work';
      if (mins < afternoonEndMin) return 'afternoon';
      return 'evening';
    }
  }

  if (item.type === 'prayer') {
    if (item.sourceId === 'fajr') return 'dawn';
    if (item.sourceId === 'dhuhr') return 'work';
    if (item.sourceId === 'asr' || item.sourceId === 'maghrib') return 'afternoon';
    return 'evening';
  }

  if (item.type === 'dhikr') {
    if (item.sourceId === 'morning' || item.actionPayload?.categoryKey === 'morning') return 'dawn';
    if (item.sourceId === 'evening' || item.actionPayload?.categoryKey === 'evening') return 'afternoon';
    return 'evening';
  }

  if (item.type === 'quran') return 'dawn';

  if (item.actionType === 'log_learning') return 'afternoon';

  if (item.type === 'work_task' || item.type === 'focus_session') {
    return isWeekend ? 'afternoon' : 'work';
  }

  if (item.type === 'workout') return 'evening';

  if (item.priority === 'high' && (item.type === 'plan_action' || item.type === 'finance_commitment')) {
    return 'afternoon';
  }

  return 'evening';
}

export function groupItemsIntoRhythmWindows(
  items: TodayItem[],
  opts: Required<TodayRhythmOptions>,
  isWeekend: boolean
): { overdueItems: TodayItem[]; windows: GroupedRhythmWindow[] } {
  const metas = buildRhythmWindowsMeta(opts, isWeekend);
  const buckets = new Map<DayRhythmWindowId, TodayItem[]>([
    ['dawn', []],
    ['work', []],
    ['afternoon', []],
    ['evening', []],
  ]);
  const overdueItems: TodayItem[] = [];

  for (const item of items) {
    if (item.status === 'skipped') continue;
    if (item.timeTag === 'overdue' && !item.isCompleted) {
      overdueItems.push(item);
      continue;
    }
    const winId = classifyItemToWindow(item, opts, isWeekend);
    buckets.get(winId)!.push(item);
  }

  const windows: GroupedRhythmWindow[] = metas.map((meta) => {
    const bucket = buckets.get(meta.id) ?? [];
    const sorted = [...bucket].sort((a, b) => a.sortKey - b.sortKey || a.id.localeCompare(b.id));
    const completedCount = sorted.filter((i) => i.isCompleted).length;
    return {
      meta,
      items: sorted,
      pendingCount: sorted.length - completedCount,
      completedCount,
    };
  });

  return { overdueItems, windows };
}

export function evaluatePacingGuard(
  week: Array<{ date: string; count: number; focusMinutes: number }>,
  todayStr: string
): PacingGuardNotice | null {
  const byDate = new Map(week.map((day) => [day.date, day]));
  const prev1 = byDate.get(addDaysToLocalDate(todayStr, -1));
  const prev2 = byDate.get(addDaysToLocalDate(todayStr, -2));
  const prev3 = byDate.get(addDaysToLocalDate(todayStr, -3));
  const today = byDate.get(todayStr);

  if (prev1 && prev2 && prev3) {
    const heavy = (d: { count: number; focusMinutes: number }) =>
      d.count >= 8 || d.focusMinutes >= 90;
    if (heavy(prev1) && heavy(prev2) && heavy(prev3)) {
      return {
        kind: 'consolidate',
        headlineAr: 'رتمك عالٍ منذ ٣ أيام متواصلة',
        messageAr: 'لحماية استمراريتك وتجنّب الفتور، يكفي اليوم خطوات تثبيت خفيفة بدون ضغط.',
      };
    }
  }

  if (prev1 && prev2) {
    const bothIdle = prev1.count === 0 && prev2.count === 0;
    if (bothIdle && (today?.count ?? 0) < 3) {
      return {
        kind: 'gentle_return',
        headlineAr: 'أهلاً بعودتك بهدوء',
        messageAr: 'لا تقلق مما فات — ابدأ اليوم بخطوة واحدة صغيرة لتستعيد إيقاعك بسلاسة.',
      };
    }
  }

  return null;
}

export function buildHeroCandidates(input: {
  decision: ReturnType<typeof decideToday>;
  items: TodayItem[];
  windowId: DayRhythmWindowId;
  isWeekend: boolean;
  lowEnergy: boolean;
  free20Min: boolean;
  opts: Required<TodayRhythmOptions>;
}): DayDecision[] {
  const { decision, windowId, isWeekend, lowEnergy, free20Min, opts } = input;
  const pending = decision.decisions.filter((d) => !d.item.isCompleted && d.item.status !== 'skipped');
  if (pending.length === 0) return [];

  const isCritical = (d: DayDecision) =>
    d.reason === 'deadline_risk' || d.reason === 'prayer_window' || d.reason === 'deadline_today';

  const critical = pending.filter(isCritical);
  const rest = pending.filter((d) => !isCritical(d) && !d.blocked);

  const inCurrentWindow = (d: DayDecision) =>
    classifyItemToWindow(d.item, opts, isWeekend) === windowId;

  const isQuickItem = (d: DayDecision, maxMins: number) => {
    if (typeof d.minutes === 'number') return d.minutes <= maxMins;
    return (
      d.item.type === 'quran' ||
      d.item.type === 'dhikr' ||
      d.item.actionType === 'log_learning' ||
      d.item.type === 'home_routine'
    );
  };

  let pool: DayDecision[];

  if (free20Min) {
    const quick = rest.filter((d) => isQuickItem(d, 25));
    const quickInWindow = quick.filter(inCurrentWindow);
    const quickOther = quick.filter((d) => !inCurrentWindow(d));
    pool = [...critical, ...quickInWindow, ...quickOther];
    if (pool.length === 0) pool = [...rest.slice(0, 3)];
  } else if (lowEnergy) {
    const mustEssentials = rest.filter((d) => d.essential);
    const quickWins = rest.filter((d) => !d.essential && isQuickItem(d, 15)).slice(0, 2);
    pool = [...critical, ...mustEssentials, ...quickWins];
    if (pool.length === 0) pool = rest.slice(0, 2);
  } else {
    const sorted = [...rest].sort((a, b) => {
      if (isWeekend) {
        const aWork = a.item.space === 'work' ? 1 : 0;
        const bWork = b.item.space === 'work' ? 1 : 0;
        if (aWork !== bWork) return aWork - bWork;
      }
      const aWin = inCurrentWindow(a) ? 0 : 1;
      const bWin = inCurrentWindow(b) ? 0 : 1;
      if (Math.abs(a.score - b.score) <= 1500 && aWin !== bWin) return aWin - bWin;
      const anchor = opts.focusAnchor;
      if (anchor && anchor !== 'balanced' && Math.abs(a.score - b.score) <= 1500) {
        const matchSpace = (d: DayDecision) =>
          anchor === 'worship_first'
            ? d.item.space === 'worship'
            : anchor === 'deep_work_first'
              ? d.item.space === 'work'
              : d.item.space === 'health';
        const aHit = matchSpace(a) ? 0 : 1;
        const bHit = matchSpace(b) ? 0 : 1;
        if (aHit !== bHit) return aHit - bHit;
      }
      return b.score - a.score || a.item.sortKey - b.item.sortKey;
    });
    pool = [...critical, ...sorted];
  }

  // Ensure decision.recommendation is honored as top fallback if blocked essential
  if (decision.recommendation?.blocked && decision.recommendation.essential) {
    pool = [decision.recommendation, ...pool];
  }

  const seen = new Set<string>();
  const unique: DayDecision[] = [];
  for (const entry of pool) {
    if (seen.has(entry.item.id)) continue;
    seen.add(entry.item.id);
    unique.push(entry);
    if (unique.length >= 6) break;
  }

  return unique;
}

export function computePostureBreakStatus(input: {
  now: Date;
  opts: Required<TodayRhythmOptions>;
  lastBreakAtMs: number | null;
  isWeekend: boolean;
  todayCount?: number;
  streakDays?: number;
}): PostureBreakStatus {
  const { now, opts, lastBreakAtMs, isWeekend, todayCount = 0, streakDays = 0 } = input;
  const intervalMinutes = opts.postureBreakIntervalMinutes;
  const workStartMin = parseHHmm(opts.workStart, 8 * 60 + 30);
  const workEndMin = parseHHmm(opts.workEnd, 15 * 60);
  const dailyTarget = Math.max(1, Math.floor(Math.max(intervalMinutes, workEndMin - workStartMin) / intervalMinutes));

  if (!opts.postureBreakEnabled || isWeekend) {
    return { visible: false, isDue: false, minutesSince: 0, intervalMinutes, todayCount, dailyTarget, streakDays };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  if (nowMinutes < workStartMin || nowMinutes >= workEndMin) {
    return { visible: false, isDue: false, minutesSince: 0, intervalMinutes, todayCount, dailyTarget, streakDays };
  }

  const workStartToday = new Date(now);
  workStartToday.setHours(Math.floor(workStartMin / 60), workStartMin % 60, 0, 0);
  const baselineMs =
    lastBreakAtMs && lastBreakAtMs >= workStartToday.getTime()
      ? lastBreakAtMs
      : workStartToday.getTime();
  const minutesSince = Math.max(0, Math.floor((now.getTime() - baselineMs) / 60_000));

  return {
    visible: true,
    isDue: minutesSince >= intervalMinutes,
    minutesSince,
    intervalMinutes,
    todayCount,
    dailyTarget,
    streakDays,
  };
}
