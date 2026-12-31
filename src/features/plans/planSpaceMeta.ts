import type { PlanSpaceFilterKey, PlanSpaceKey } from '../../db/goalCrossSpaceBridge';
import type { GoalCheckin } from '../../types';
import type { PlanProofLog } from '../../db/planMetaStore';

export const PLAN_SPACE_META: Record<
  PlanSpaceKey,
  { label: string; dotClass: string; badgeClass: string }
> = {
  work: {
    label: 'العمل',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-info-soft text-info-text border-info-border',
  },
  home: {
    label: 'المنزل',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-warning-soft text-warning-text border-warning-border',
  },
  worship: {
    label: 'العبادات',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-success-soft text-success-text border-success-border',
  },
  health: {
    label: 'الصحة',
    dotClass: 'bg-cyan-500',
    badgeClass: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
  },
  finance: {
    label: 'الماليات',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  plans: {
    label: 'خطط خاصة',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-space-soft text-space-text border-space-border',
  },
};

export const PLAN_SPACE_FILTER_CHIPS: Array<{
  key: PlanSpaceFilterKey;
  label: string;
  dotClass?: string;
}> = [
  { key: 'all', label: 'الكل' },
  { key: 'work', label: 'العمل', dotClass: 'bg-blue-500' },
  { key: 'home', label: 'المنزل', dotClass: 'bg-amber-500' },
  { key: 'worship', label: 'العبادات', dotClass: 'bg-emerald-500' },
  { key: 'health', label: 'الصحة', dotClass: 'bg-cyan-500' },
  { key: 'finance', label: 'الماليات', dotClass: 'bg-orange-500' },
  { key: 'plans', label: 'خطط خاصة', dotClass: 'bg-violet-500' },
];

export function mergeCheckinsIntoProofLogs(
  checkins: GoalCheckin[],
  legacy: PlanProofLog[]
): PlanProofLog[] {
  const byKey = new Map<string, PlanProofLog>();
  for (const l of legacy) {
    byKey.set(`legacy_${l.id}`, l);
  }
  for (const c of checkins) {
    const rawId = c.id.startsWith('gc_legacy_') ? c.id.slice('gc_legacy_'.length) : null;
    if (rawId && byKey.has(`legacy_${rawId}`)) continue;
    byKey.set(`gc_${c.id}`, {
      id: c.id,
      planId: c.planId,
      stepTitle: c.stepTitle || (c.kind === 'checkin' ? 'مراجعة أسبوعية' : 'جلسة تركيز'),
      logDate: c.logDate,
      note: c.note,
      durationMinutes: c.durationMinutes,
      pointsAwarded: c.pointsAwarded ?? (c.durationMinutes ? Math.round(c.durationMinutes) : 10),
      createdAt: c.createdAt,
    });
  }
  return Array.from(byKey.values());
}
