import type { LifeProject, LifeTask, TaskPriority, TaskStatus, Workstream, WorkstreamEngagementType } from '../../../types';

export interface ClickUpStatusMeta {
  key: TaskStatus;
  labelAr: string;
  labelEn: string;
  color: string;
  softBg: string;
  borderColor: string;
}

export const CLICKUP_STATUSES: ClickUpStatusMeta[] = [
  {
    key: 'TODO',
    labelAr: 'للتنفيذ',
    labelEn: 'To Do',
    color: '#87909e',
    softBg: 'var(--cu-status-todo-soft)',
    borderColor: 'rgba(135, 144, 158, 0.35)',
  },
  {
    key: 'IN_PROGRESS',
    labelAr: 'قيد التنفيذ',
    labelEn: 'In Progress',
    color: '#3b82f6',
    softBg: 'var(--cu-status-in-progress-soft)',
    borderColor: 'rgba(59, 130, 246, 0.38)',
  },
  {
    key: 'WAITING',
    labelAr: 'في الانتظار',
    labelEn: 'Waiting',
    color: '#f59e0b',
    softBg: 'var(--cu-status-waiting-soft)',
    borderColor: 'rgba(245, 158, 11, 0.38)',
  },
  {
    key: 'IN_REVIEW',
    labelAr: 'قيد المراجعة',
    labelEn: 'In Review',
    color: '#a855f7',
    softBg: 'var(--cu-status-in-review-soft)',
    borderColor: 'rgba(168, 85, 247, 0.38)',
  },
  {
    key: 'DONE',
    labelAr: 'مكتمل',
    labelEn: 'Done',
    color: '#10b981',
    softBg: 'var(--cu-status-done-soft)',
    borderColor: 'rgba(16, 185, 129, 0.38)',
  },
];

export const CLICKUP_STATUS_MAP: Record<TaskStatus, ClickUpStatusMeta> = CLICKUP_STATUSES.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<TaskStatus, ClickUpStatusMeta>
);

export interface ClickUpPriorityMeta {
  key: TaskPriority;
  labelAr: string;
  labelEn: string;
  color: string;
  softBg: string;
}

export const CLICKUP_PRIORITIES: ClickUpPriorityMeta[] = [
  {
    key: 'high',
    labelAr: 'عالي',
    labelEn: 'High',
    color: '#e53935',
    softBg: 'rgba(229, 57, 53, 0.14)',
  },
  {
    key: 'medium',
    labelAr: 'متوسط',
    labelEn: 'Normal',
    color: '#f59e0b',
    softBg: 'rgba(245, 158, 11, 0.14)',
  },
  {
    key: 'low',
    labelAr: 'منخفض',
    labelEn: 'Low',
    color: '#38bdf8',
    softBg: 'rgba(56, 189, 248, 0.14)',
  },
];

export const CLICKUP_PRIORITY_MAP: Record<TaskPriority, ClickUpPriorityMeta> = CLICKUP_PRIORITIES.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<TaskPriority, ClickUpPriorityMeta>
);

export interface EngagementTypeMeta {
  key: WorkstreamEngagementType;
  labelAr: string;
  shortAr: string;
  defaultIcon: string;
  defaultColor: string;
}

export const ENGAGEMENT_TYPES: EngagementTypeMeta[] = [
  {
    key: 'full_time',
    labelAr: 'دوام كامل / شركة',
    shortAr: 'شركة',
    defaultIcon: 'building',
    defaultColor: '#3b82f6',
  },
  {
    key: 'part_time',
    labelAr: 'بارت تايم',
    shortAr: 'بارت تايم',
    defaultIcon: 'clock',
    defaultColor: '#7b68ee',
  },
  {
    key: 'freelance',
    labelAr: 'فريلانس / عميل',
    shortAr: 'فريلانس',
    defaultIcon: 'code',
    defaultColor: '#f59e0b',
  },
  {
    key: 'personal',
    labelAr: 'مشروع شخصي',
    shortAr: 'شخصي',
    defaultIcon: 'rocket',
    defaultColor: '#10b981',
  },
];

export const ENGAGEMENT_TYPE_MAP: Record<WorkstreamEngagementType, EngagementTypeMeta> = ENGAGEMENT_TYPES.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<WorkstreamEngagementType, EngagementTypeMeta>
);

export const WORKSTREAM_SWATCHES = [
  '#7b68ee',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#f97316',
  '#ec4899',
  '#e53935',
];

export const WORKSTREAM_ICONS = [
  'building',
  'briefcase',
  'rocket',
  'code',
  'zap',
  'clock',
  'target',
  'wrench',
  'package',
  'palette',
];

export const CURRENCY_OPTIONS = ['EGP', 'USD', 'SAR', 'AED', 'EUR'] as const;

export function formatMinutesCompact(minutes?: number): string {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return '0د';
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `${mins}د`;
  if (mins === 0) return `${hours}س`;
  return `${hours}س ${mins}د`;
}

export function formatElapsedTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

export function getEffectiveHourlyRate(
  task: LifeTask,
  projectMap: Map<string, LifeProject>,
  workstreamMap: Map<string, Workstream>
): { rate: number; currency: string } | null {
  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
  const workstreamId = task.workstreamId || project?.workstreamId;
  const workstream = workstreamId ? workstreamMap.get(workstreamId) : undefined;
  const currency = workstream?.currency || 'EGP';

  if (typeof project?.hourlyRate === 'number' && project.hourlyRate > 0) {
    return { rate: project.hourlyRate, currency };
  }
  if (typeof workstream?.hourlyRate === 'number' && workstream.hourlyRate > 0) {
    return { rate: workstream.hourlyRate, currency };
  }
  return null;
}

export function computeBillableAmount(minutes: number, hourlyRate?: number): number {
  if (!hourlyRate || !Number.isFinite(hourlyRate) || hourlyRate <= 0 || !minutes || minutes <= 0) {
    return 0;
  }
  return (minutes / 60) * hourlyRate;
}

export function formatCurrencyCompact(amount: number, currency = 'EGP'): string {
  if (!amount || amount <= 0) return `0 ${currency}`;
  const rounded = amount >= 100 ? Math.round(amount) : Math.round(amount * 10) / 10;
  return `${rounded.toLocaleString('en-US')} ${currency}`;
}

export function getTaskDueState(dueDate?: string, isDone = false): 'overdue' | 'today' | 'upcoming' | 'none' {
  if (!dueDate || isDone) return 'none';
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (dueDate < today) return 'overdue';
  if (dueDate === today) return 'today';
  return 'upcoming';
}

export function formatShortDueDate(dueDate?: string): string {
  if (!dueDate) return '';
  const parts = dueDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dueDate;
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tmrStr = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, '0')}-${String(tmr.getDate()).padStart(2, '0')}`;
  if (dueDate === today) return 'اليوم';
  if (dueDate === tmrStr) return 'غداً';
  try {
    return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  } catch {
    return dueDate;
  }
}
