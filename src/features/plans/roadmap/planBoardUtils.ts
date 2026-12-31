import type { LifeSpaceId, LifeTask } from '../../../types';

export type BoardColumnKey = 'todo' | 'in_progress' | 'done';

export const SPACE_BADGE_MAP: Record<LifeSpaceId, { label: string; badgeClass: string }> = {
  plans: { label: 'الخطط', badgeClass: 'bg-space-soft text-space-text border-space-border' },
  work: { label: 'العمل', badgeClass: 'bg-info-soft text-info-text border-info-border' },
  worship: { label: 'العبادات', badgeClass: 'bg-success-soft text-success-text border-success-border' },
  home: { label: 'المنزل', badgeClass: 'bg-warning-soft text-warning-text border-warning-border' },
  health: { label: 'الصحة', badgeClass: 'bg-success-soft text-success-text border-success-border' },
  finance: { label: 'المالية', badgeClass: 'bg-warning-soft text-warning-text border-warning-border' },
  marsa: { label: 'مرسى', badgeClass: 'bg-bg-subtle text-text-secondary border-border-default' },
};

export const GOAL_TASK_SPACE_OPTIONS: Array<{ id: LifeSpaceId; label: string; badgeClass: string }> = [
  { id: 'plans', ...SPACE_BADGE_MAP.plans },
  { id: 'work', ...SPACE_BADGE_MAP.work },
  { id: 'worship', ...SPACE_BADGE_MAP.worship },
  { id: 'home', ...SPACE_BADGE_MAP.home },
  { id: 'health', ...SPACE_BADGE_MAP.health },
];

export function computeBoardDropTaskPatch(
  task: LifeTask,
  targetColumn: BoardColumnKey,
  nowIso: string = new Date().toISOString()
): LifeTask {
  if (targetColumn === 'done') {
    return {
      ...task,
      status: 'DONE',
      isCompleted: true,
      completedAt: task.completedAt || nowIso,
      updatedAt: nowIso,
    };
  }
  if (targetColumn === 'in_progress') {
    return {
      ...task,
      status: 'IN_PROGRESS',
      isCompleted: false,
      completedAt: undefined,
      updatedAt: nowIso,
    };
  }
  return {
    ...task,
    status: 'TODO',
    isCompleted: false,
    completedAt: undefined,
    updatedAt: nowIso,
  };
}
