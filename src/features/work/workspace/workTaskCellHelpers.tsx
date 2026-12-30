import { Flag } from 'lucide-react';
import type { TaskPriority } from '../../../types';
import { CLICKUP_PRIORITIES, CLICKUP_STATUSES } from '../design/clickupTokens';
import type { WorkCompactSelectOption } from './WorkCompactSelect';
import { WorkStatusIcon } from './WorkStatusIcon';
import { inferStatusCategory } from './workStatusConfig';
import type { WorkColumnId } from './workViewPrefs';

export function buildStatusOptions(dir: 'ltr' | 'rtl'): WorkCompactSelectOption[] {
  const isRtl = dir === 'rtl';
  return CLICKUP_STATUSES.map((s) => {
    const category = inferStatusCategory(s.key);
    return {
      value: s.key,
      label: isRtl ? s.labelAr : s.labelEn,
      group:
        category === 'not_started'
          ? isRtl
            ? 'لم تبدأ'
            : 'Not started'
          : category === 'closed'
          ? isRtl
            ? 'مكتملة'
            : 'Closed'
          : isRtl
          ? 'نشطة'
          : 'Active',
      color: s.color,
      icon: <WorkStatusIcon category={category} color={s.color} size="sm" />,
    };
  });
}

export function buildPriorityOptions(dir: 'ltr' | 'rtl'): WorkCompactSelectOption[] {
  const isRtl = dir === 'rtl';
  const shortcuts: Record<TaskPriority, string> = {
    high: 'Ctrl2',
    medium: 'Ctrl3',
    low: 'Ctrl4',
  };
  return CLICKUP_PRIORITIES.map((p) => ({
    value: p.key,
    label: isRtl ? p.labelAr : p.labelEn,
    shortcut: shortcuts[p.key],
    icon: <Flag className="w-3.5 h-3.5 shrink-0" style={{ color: p.color, fill: p.color }} />,
  }));
}

export function getColumnWidthClass(colId: WorkColumnId): string {
  switch (colId) {
    case 'status':
      return 'w-32';
    case 'assignee':
      return 'w-32';
    case 'dueDate':
    case 'startDate':
    case 'deadline':
      return 'w-32';
    case 'priority':
      return 'w-24';
    case 'tags':
      return 'w-36';
    case 'estimate':
    case 'tracked':
      return 'w-24';
    case 'progress':
      return 'w-28';
    case 'subtasksCount':
    case 'dependencies':
    case 'attachmentsCount':
    case 'recurring':
      return 'w-20';
    case 'project':
      return 'w-32';
    default:
      return 'w-24';
  }
}
