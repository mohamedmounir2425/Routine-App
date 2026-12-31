import { db } from './database';
import { addDaysToLocalDate, getLocalDateString, parseLocalDate } from '../utils/dateUtils';
import type {
  GoalCheckin,
  GoalHealthStatus,
  GoalPlan,
  GoalTarget,
  LearningItem,
  LearningLog,
  LifeProject,
  LifeTask,
  PlanMilestone,
} from '../types';
import type { FinanceVault } from '../features/finance/public';

export type PlanSpaceFilterKey = 'all' | 'work' | 'home' | 'worship' | 'health' | 'finance' | 'plans';
export type PlanSpaceKey = Exclude<PlanSpaceFilterKey, 'all'>;

export interface PlanActivityStatus {
  lastActivityDate: string | null;
  idleDays: number;
  isIdle: boolean;
  label: string;
}

export interface PlanSpacesResolution {
  primarySpace: PlanSpaceKey;
  linkedSpaces: PlanSpaceKey[];
}

export interface TargetLiveProgress {
  current: number;
  target: number;
  percent: number;
  subtitle?: string;
}

export interface LinkableCrossSpaceEntities {
  workProjects: LifeProject[];
  homeProjects: LifeProject[];
  financeVaults: FinanceVault[];
  learningItems: LearningItem[];
}

export interface PlanWeeklyRhythmSummary {
  loggedMinutes: number;
  targetMinutes: number;
  percent: number;
  hasTarget: boolean;
}

const FARD_PRAYER_CODES = new Set(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);

function toLocalDateKey(raw?: string | null): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  return Number.isFinite(parsed.getTime()) ? getLocalDateString(parsed) : raw.slice(0, 10);
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function getRatioPct(current: number, start: number, target: number): number {
  const denom = target - start;
  if (denom <= 0) {
    return target > 0 ? clampPct((current / target) * 100) : 0;
  }
  return clampPct(((current - start) / denom) * 100);
}

/**
 * Resolves live progress for any GoalTarget across spaces (strictly in src/db/).
 */
export async function resolveTargetLiveProgress(
  target: GoalTarget,
  todayStr: string = getLocalDateString()
): Promise<TargetLiveProgress> {
  if (target.kind === 'number') {
    const safeTarget = Math.max(0, Number(target.targetValue || 0));
    const safeCurrent = Math.max(0, Number(target.currentValue || 0));
    const safeStart = Number(target.startValue || 0);
    return {
      current: safeCurrent,
      target: safeTarget,
      percent: getRatioPct(safeCurrent, safeStart, safeTarget),
      subtitle: target.unit ? `${safeCurrent} / ${safeTarget} ${target.unit}` : undefined,
    };
  }

  if (target.kind === 'currency') {
    if (target.linkedVaultId) {
      const vault = await db.financeVaults.get(target.linkedVaultId);
      if (vault) {
        const cur = Number(vault.currentAmount || 0);
        const tgt = Math.max(0, Number(vault.targetAmount || 0));
        return {
          current: cur,
          target: tgt,
          percent: tgt > 0 ? clampPct((cur / tgt) * 100) : 0,
          subtitle: vault.title,
        };
      }
    }
    const cur = Math.max(0, Number(target.currentValue || 0));
    const tgt = Math.max(0, Number(target.targetValue || 0));
    return {
      current: cur,
      target: tgt,
      percent: tgt > 0 ? clampPct((cur / tgt) * 100) : 0,
      subtitle: target.currency ? `${cur.toLocaleString('en-US')} / ${tgt.toLocaleString('en-US')} ${target.currency}` : undefined,
    };
  }

  if (target.kind === 'linked_project') {
    if (!target.linkedProjectId) {
      return { current: 0, target: 1, percent: 0 };
    }
    const [project, tasks] = await Promise.all([
      db.projects.get(target.linkedProjectId),
      db.tasks.where('projectId').equals(target.linkedProjectId).toArray(),
    ]);
    if (!project) {
      return { current: 0, target: 1, percent: 0 };
    }
    const activeTasks = tasks.filter((t) => !t.isRecurring);
    if (activeTasks.length > 0) {
      const done = activeTasks.filter((t) => t.isCompleted).length;
      return {
        current: done,
        target: activeTasks.length,
        percent: clampPct((done / activeTasks.length) * 100),
        subtitle: project.title,
      };
    }
    const steps = Array.isArray(project.steps) ? project.steps : [];
    if (steps.length > 0) {
      const done = steps.filter((s) => s.isCompleted).length;
      return {
        current: done,
        target: steps.length,
        percent: clampPct((done / steps.length) * 100),
        subtitle: project.title,
      };
    }
    const fallbackDone = project.status === 'completed' ? 1 : 0;
    return {
      current: fallbackDone,
      target: 1,
      percent: fallbackDone * 100,
      subtitle: project.title,
    };
  }

  if (target.kind === 'linked_learning') {
    if (!target.linkedLearningId) {
      return { current: 0, target: 1, percent: 0 };
    }
    const item = await db.learningItems.get(target.linkedLearningId);
    if (!item) {
      return { current: 0, target: 1, percent: 0 };
    }
    const total = Math.max(1, Number(item.totalUnits || 1));
    const done = Math.min(total, Math.max(0, Number(item.completedUnits || 0)));
    return {
      current: done,
      target: total,
      percent: clampPct((done / total) * 100),
      subtitle: item.title,
    };
  }

  // habit_signal (read-only signal over habitWindowDays ending todayStr)
  const windowDays = Math.max(1, Math.min(365, Math.round(target.habitWindowDays ?? 7)));
  const startDate = addDaysToLocalDate(todayStr, -(windowDays - 1));
  const goalCount = Math.max(1, Number(target.targetValue || windowDays));
  let current = 0;

  switch (target.habitSignalSource) {
    case 'worship_prayers': {
      const logs = await db.prayerDailyLogs.toArray();
      current = logs.filter(
        (l) =>
          l.logDate >= startDate &&
          l.logDate <= todayStr &&
          l.status !== 'missed' &&
          FARD_PRAYER_CODES.has(l.prayerCode)
      ).length;
      break;
    }
    case 'worship_quran': {
      const logs = await db.quranLogs.toArray();
      const filtered = logs.filter((l) => l.logDate >= startDate && l.logDate <= todayStr);
      const uniqueDays = new Set(filtered.map((l) => l.logDate)).size;
      current = uniqueDays;
      break;
    }
    case 'worship_wird': {
      const logs = await db.wirdLogs.toArray();
      current = logs.filter((l) => l.logDate >= startDate && l.logDate <= todayStr).length;
      break;
    }
    case 'health_workouts': {
      const [workouts, healthRecs] = await Promise.all([
        db.workoutLogs.toArray(),
        db.healthRecords.toArray(),
      ]);
      const workoutDates = new Set<string>();
      for (const w of workouts) {
        const d = toLocalDateKey(w.completedAt);
        if (d && d >= startDate && d <= todayStr) workoutDates.add(d);
      }
      for (const r of healthRecs) {
        if (r.kind !== 'occurrence') continue;
        if (
          r.data.date >= startDate &&
          r.data.date <= todayStr &&
          (r.data.status === 'completed' || r.data.status === 'partial')
        ) {
          workoutDates.add(r.data.date);
        }
      }
      current = workoutDates.size;
      break;
    }
    case 'focus_minutes': {
      const [tasks, checkins] = await Promise.all([
        db.tasks.where('planId').equals(target.planId).toArray(),
        db.goalCheckins.where('planId').equals(target.planId).toArray(),
      ]);
      let mins = 0;
      for (const task of tasks) {
        if (!Array.isArray(task.focusSessions)) continue;
        for (const s of task.focusSessions) {
          const d = toLocalDateKey(s.endedAt || s.startedAt);
          if (d >= startDate && d <= todayStr) mins += Number(s.durationMinutes || 0);
        }
      }
      for (const c of checkins) {
        if (c.kind === 'focus' && c.logDate >= startDate && c.logDate <= todayStr) {
          mins += Number(c.durationMinutes || 0);
        }
      }
      current = Math.round(mins);
      break;
    }
    default:
      current = Math.max(0, Number(target.currentValue || 0));
      break;
  }

  return {
    current,
    target: goalCount,
    percent: clampPct((current / goalCount) * 100),
    subtitle: `آخر ${windowDays} أيام`,
  };
}

/**
 * Lists cross-space projects, finance vaults, and learning items linkable to a GoalTarget.
 */
export async function listLinkableCrossSpaceEntities(): Promise<LinkableCrossSpaceEntities> {
  const [projects, financeVaults, learningItems] = await Promise.all([
    db.projects.toArray(),
    db.financeVaults.toArray(),
    db.learningItems.toArray(),
  ]);

  const activeProjects = projects.filter((p) => !p.isArchived);
  return {
    workProjects: activeProjects
      .filter((p) => p.spaceId === 'work')
      .sort((a, b) => a.title.localeCompare(b.title, 'ar')),
    homeProjects: activeProjects
      .filter((p) => !p.spaceId || p.spaceId === 'home')
      .sort((a, b) => a.title.localeCompare(b.title, 'ar')),
    financeVaults: financeVaults
      .filter((v) => !v.isArchived)
      .sort((a, b) => a.title.localeCompare(b.title, 'ar')),
    learningItems: learningItems
      .filter((item) => item.status !== 'archived')
      .sort((a, b) => a.title.localeCompare(b.title, 'ar')),
  };
}

/**
 * Computes the last-7-days time commitment ("Weekly Rhythm") for a GoalPlan.
 */
export function computePlanWeeklyRhythm(input: {
  plan: GoalPlan;
  tasks: LifeTask[];
  checkins: GoalCheckin[];
  linkedLearningIds?: string[];
  learningLogs?: LearningLog[];
  todayStr: string;
}): PlanWeeklyRhythmSummary {
  const { plan, tasks, checkins, linkedLearningIds = [], learningLogs = [], todayStr } = input;
  const startStr = addDaysToLocalDate(todayStr, -6);
  const focusMinutesByDate = new Map<string, number>();

  const addMins = (dateStr: string, mins: number) => {
    if (!dateStr || dateStr < startStr || dateStr > todayStr || mins <= 0) return;
    focusMinutesByDate.set(dateStr, (focusMinutesByDate.get(dateStr) ?? 0) + mins);
  };

  for (const task of tasks) {
    if (task.planId !== plan.id || !Array.isArray(task.focusSessions)) continue;
    for (const s of task.focusSessions) {
      const d = toLocalDateKey(s.endedAt || s.startedAt);
      addMins(d, Number(s.durationMinutes || 0));
    }
  }

  for (const checkin of checkins) {
    if (checkin.planId !== plan.id || checkin.kind !== 'focus') continue;
    addMins(checkin.logDate, Number(checkin.durationMinutes || 0));
  }

  if (linkedLearningIds.length > 0 && learningLogs.length > 0) {
    const courseSet = new Set(linkedLearningIds);
    const learningMinutesByDate = new Map<string, number>();
    for (const log of learningLogs) {
      if (!courseSet.has(log.learningItemId)) continue;
      if (log.logDate < startStr || log.logDate > todayStr) continue;
      const units = Math.max(0, Number(log.unitsCompleted || 0));
      if (units <= 0) continue;
      learningMinutesByDate.set(
        log.logDate,
        (learningMinutesByDate.get(log.logDate) ?? 0) + units * 15
      );
    }
    // Only add learningLogs fallback minutes on dates without explicit focus minutes
    for (const [dateStr, fallbackMins] of learningMinutesByDate) {
      if ((focusMinutesByDate.get(dateStr) ?? 0) === 0) {
        addMins(dateStr, fallbackMins);
      }
    }
  }

  const loggedMinutes = Math.round(
    Array.from(focusMinutesByDate.values()).reduce((sum, v) => sum + v, 0)
  );
  const targetMinutes =
    typeof plan.weeklyTargetMinutes === 'number' && plan.weeklyTargetMinutes > 0
      ? Math.round(plan.weeklyTargetMinutes)
      : 0;

  return {
    loggedMinutes,
    targetMinutes,
    percent: targetMinutes > 0 ? clampPct((loggedMinutes / targetMinutes) * 100) : 0,
    hasTarget: targetMinutes > 0,
  };
}

/**
 * Computes automatic Linear-style goal health by comparing progress % against elapsed time %.
 */
export function computePlanHealthStatus(
  plan: GoalPlan,
  progressPercent: number,
  todayStr: string
): GoalHealthStatus | null {
  if (plan.status === 'completed') return 'on_track';
  if (!plan.targetDate) return null;

  const progress = clampPct(progressPercent);
  const todayMs = parseLocalDate(todayStr).getTime();
  const targetMs = parseLocalDate(plan.targetDate).getTime();

  if (todayMs > targetMs) {
    return progress >= 100 ? 'on_track' : 'off_track';
  }

  const startStr = plan.startDate || plan.createdAt?.slice(0, 10) || todayStr;
  const startMs = parseLocalDate(startStr).getTime();
  const totalDuration = targetMs - startMs;

  if (totalDuration <= 0) {
    return progress >= 100 ? 'on_track' : 'at_risk';
  }

  const elapsedRatio = Math.min(1, Math.max(0, (todayMs - startMs) / totalDuration));
  const expectedPct = elapsedRatio * 100;

  if (progress >= expectedPct - 10) return 'on_track';
  if (progress >= expectedPct - 25) return 'at_risk';
  return 'off_track';
}

function formatIdleLabelAr(idleDays: number): string {
  if (idleDays <= 0) return 'نشط اليوم';
  if (idleDays === 1) return 'نشط أمس';
  if (idleDays === 2) return 'نشط منذ يومين';
  if (idleDays >= 11) return `متوقف منذ ${idleDays} يوماً`;
  return `متوقف منذ ${idleDays} أيام`;
}

/**
 * Computes how many days since the plan had any real activity (milestone, task, focus session, checkin, or linked learning log).
 */
export function computePlanActivityStatus(input: {
  plan: GoalPlan;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  checkins: GoalCheckin[];
  linkedLearningIds?: string[];
  learningLogs?: LearningLog[];
  todayStr: string;
}): PlanActivityStatus {
  const { plan, milestones, tasks, checkins, linkedLearningIds = [], learningLogs = [], todayStr } = input;
  let latest: string | null = null;
  const recordDate = (raw?: string | null) => {
    if (!raw) return;
    const d = toLocalDateKey(raw);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > todayStr) return;
    if (!latest || d > latest) latest = d;
  };

  for (const m of milestones) {
    if (m.planId === plan.id && m.isCompleted) recordDate(m.completedAt);
  }
  for (const t of tasks) {
    if (t.planId !== plan.id) continue;
    if (t.isCompleted) recordDate(t.completedAt);
    if (Array.isArray(t.focusSessions)) {
      for (const s of t.focusSessions) {
        recordDate(s.endedAt || s.startedAt);
      }
    }
  }
  for (const c of checkins) {
    if (c.planId === plan.id) recordDate(c.logDate);
  }
  if (linkedLearningIds.length > 0 && learningLogs.length > 0) {
    const set = new Set(linkedLearningIds);
    for (const log of learningLogs) {
      if (set.has(log.learningItemId)) recordDate(log.logDate);
    }
  }

  const effectiveDate = latest || plan.startDate || toLocalDateKey(plan.createdAt) || todayStr;
  const todayMs = parseLocalDate(todayStr).getTime();
  const lastMs = parseLocalDate(effectiveDate).getTime();
  const idleDays =
    Number.isFinite(todayMs) && Number.isFinite(lastMs)
      ? Math.max(0, Math.round((todayMs - lastMs) / 86_400_000))
      : 0;

  return {
    lastActivityDate: effectiveDate,
    idleDays,
    isIdle: idleDays >= 3,
    label: formatIdleLabelAr(idleDays),
  };
}

/**
 * Resolves the primary space and all cross-space links associated with a GoalPlan.
 */
export function resolvePlanSpaces(input: {
  plan: GoalPlan;
  targets: GoalTarget[];
  tasks: LifeTask[];
  projectsById: Map<string, LifeProject>;
}): PlanSpacesResolution {
  const { plan, targets, tasks, projectsById } = input;
  const primarySpace: PlanSpaceKey =
    plan.category === 'career'
      ? 'work'
      : plan.category === 'faith'
        ? 'worship'
        : plan.category === 'health'
          ? 'health'
          : plan.category === 'finance'
            ? 'finance'
            : 'plans';

  const set = new Set<PlanSpaceKey>([primarySpace]);

  for (const t of targets) {
    if (t.planId !== plan.id) continue;
    if (t.kind === 'linked_project' && t.linkedProjectId) {
      const proj = projectsById.get(t.linkedProjectId);
      if (proj) set.add(proj.spaceId === 'work' ? 'work' : 'home');
    } else if (t.kind === 'currency') {
      set.add('finance');
    } else if (t.kind === 'habit_signal') {
      if (
        t.habitSignalSource === 'worship_prayers' ||
        t.habitSignalSource === 'worship_quran' ||
        t.habitSignalSource === 'worship_wird'
      ) {
        set.add('worship');
      } else if (t.habitSignalSource === 'health_workouts') {
        set.add('health');
      }
    }
  }

  for (const task of tasks) {
    if (task.planId !== plan.id) continue;
    if (
      task.spaceId === 'work' ||
      task.spaceId === 'home' ||
      task.spaceId === 'worship' ||
      task.spaceId === 'health' ||
      task.spaceId === 'finance'
    ) {
      set.add(task.spaceId);
    }
  }

  return {
    primarySpace,
    linkedSpaces: Array.from(set),
  };
}
