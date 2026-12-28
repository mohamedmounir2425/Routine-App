import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { db } from '../../db/database';
import {
  formatTimeMinutes,
  getDayOfWeek,
  parseLocalDateStr,
} from '../../shared/calendar/calendarMath';
import type { CalendarTimeFormat } from '../../shared/calendar/calendarTypes';
import type { WorkoutScheduleEntry } from '../../types';

export interface PrayerCoordsConfig {
  latitude: number;
  longitude: number;
  method: 'Egyptian' | 'UmmAlQura' | 'Dubai';
}

export interface CalendarPrayerMarker {
  id: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  nameAr: string;
  minutesFromMidnight: number;
  timeLabel: string;
}

export interface CalendarWorkoutOverlay {
  id: string;
  dateStr: string;
  title: string;
  startMinutes: number;
  durationMinutes: number;
}

export interface CalendarMilestoneOverlay {
  id: string;
  dateStr: string;
  title: string;
  planTitle: string;
  color: string;
  isCompleted: boolean;
}

export interface CalendarContextData {
  prayerCoords: PrayerCoordsConfig;
  workouts: WorkoutScheduleEntry[];
  routineNameMap: Map<string, string>;
  milestones: CalendarMilestoneOverlay[];
}

const DEFAULT_CAIRO_COORDS: PrayerCoordsConfig = {
  latitude: 30.0444,
  longitude: 31.2357,
  method: 'Egyptian',
};

export async function loadCalendarContextData(): Promise<CalendarContextData> {
  const [worshipSettings, workoutSchedules, routines, planMilestones, plans] = await Promise.all([
    db.worshipSettings.get('current_worship_settings').catch(() => undefined),
    db.workoutSchedules.toArray().catch(() => []),
    db.routines.toArray().catch(() => []),
    db.planMilestones.toArray().catch(() => []),
    db.plans.toArray().catch(() => []),
  ]);

  const prayerCoords: PrayerCoordsConfig =
    worshipSettings &&
    typeof worshipSettings.prayerLatitude === 'number' &&
    typeof worshipSettings.prayerLongitude === 'number'
      ? {
          latitude: worshipSettings.prayerLatitude,
          longitude: worshipSettings.prayerLongitude,
          method:
            worshipSettings.calculationMethod === 'UmmAlQura' ||
            worshipSettings.calculationMethod === 'Dubai'
              ? worshipSettings.calculationMethod
              : 'Egyptian',
        }
      : DEFAULT_CAIRO_COORDS;

  const routineNameMap = new Map<string, string>();
  for (const r of routines) {
    routineNameMap.set(r.id, r.name);
  }

  const planMap = new Map<string, { title: string; color: string }>();
  for (const p of plans) {
    planMap.set(p.id, { title: p.title, color: p.color || '#6366f1' });
  }

  const milestones: CalendarMilestoneOverlay[] = [];
  for (const m of planMilestones) {
    if (!m.targetDate) continue;
    const plan = planMap.get(m.planId);
    milestones.push({
      id: m.id,
      dateStr: m.targetDate,
      title: m.title,
      planTitle: plan?.title ?? 'خطة',
      color: plan?.color ?? '#6366f1',
      isCompleted: Boolean(m.isCompleted),
    });
  }

  return {
    prayerCoords,
    workouts: workoutSchedules.filter((w) => w.isEnabled !== false),
    routineNameMap,
    milestones,
  };
}

function roundDateToMinute(d: Date): number {
  const copy = new Date(d.getTime());
  if (copy.getSeconds() >= 30) copy.setMinutes(copy.getMinutes() + 1);
  return copy.getHours() * 60 + copy.getMinutes();
}

export function computePrayerMarkersForDate(
  dateStr: string,
  coords: PrayerCoordsConfig,
  timeFormat: CalendarTimeFormat
): CalendarPrayerMarker[] {
  try {
    const date = parseLocalDateStr(dateStr);
    const coordinates = new Coordinates(coords.latitude, coords.longitude);
    const params =
      coords.method === 'UmmAlQura'
        ? CalculationMethod.UmmAlQura()
        : coords.method === 'Dubai'
        ? CalculationMethod.Dubai()
        : CalculationMethod.Egyptian();
    params.madhab = Madhab.Shafi;

    const pt = new PrayerTimes(coordinates, date, params);
    const entries: Array<{ id: CalendarPrayerMarker['id']; nameAr: string; date: Date }> = [
      { id: 'fajr', nameAr: 'الفجر', date: pt.fajr },
      { id: 'dhuhr', nameAr: 'الظهر', date: pt.dhuhr },
      { id: 'asr', nameAr: 'العصر', date: pt.asr },
      { id: 'maghrib', nameAr: 'المغرب', date: pt.maghrib },
      { id: 'isha', nameAr: 'العشاء', date: pt.isha },
    ];

    return entries.map((e) => {
      const mins = roundDateToMinute(e.date);
      return {
        id: e.id,
        nameAr: e.nameAr,
        minutesFromMidnight: mins,
        timeLabel: formatTimeMinutes(mins, timeFormat).replace(' AM', ' ص').replace(' PM', ' م'),
      };
    });
  } catch {
    return [];
  }
}

function parseHHmm(hhmm?: string): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function getWorkoutsForDate(
  dateStr: string,
  schedules: WorkoutScheduleEntry[],
  routineNameMap: Map<string, string>
): CalendarWorkoutOverlay[] {
  const dow = getDayOfWeek(dateStr);
  const items: CalendarWorkoutOverlay[] = [];

  for (const s of schedules) {
    if (!s.isEnabled || s.dayOfWeek !== dow) continue;
    const startMinutes = parseHHmm(s.scheduledTime);
    if (startMinutes === null) continue;
    items.push({
      id: `${s.id}_${dateStr}`,
      dateStr,
      title: s.sessionLabel || routineNameMap.get(s.routineId) || 'جلسة تمرين',
      startMinutes,
      durationMinutes: Math.max(15, s.durationMinutes || 30),
    });
  }

  return items.sort((a, b) => a.startMinutes - b.startMinutes);
}

export function getMilestonesForDate(
  dateStr: string,
  milestones: CalendarMilestoneOverlay[]
): CalendarMilestoneOverlay[] {
  return milestones.filter((m) => m.dateStr === dateStr);
}
