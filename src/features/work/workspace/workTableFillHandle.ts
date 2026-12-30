import type { LifeTask, WorkCustomFieldDef, WorkCustomFieldValue } from '../../../types';
import {
  resolveTaskStatusKey,
  type WorkCustomStatus,
} from './workStatusConfig';

export const FILLABLE_BUILTIN_COLUMNS = new Set<string>([
  'status',
  'assignee',
  'dueDate',
  'startDate',
  'deadline',
  'priority',
  'tags',
  'estimate',
  'recurring',
]);

export interface WorkBatchTaskUpdate {
  taskId: string;
  patch: Partial<LifeTask>;
  customStatusId?: string | null;
}

export function isFillableColumn(colKey: string, customFields: WorkCustomFieldDef[]): boolean {
  if (FILLABLE_BUILTIN_COLUMNS.has(colKey)) return true;
  if (colKey.startsWith('cf:')) {
    const fieldId = colKey.slice(3);
    const cf = customFields.find((f) => f.id === fieldId);
    return Boolean(cf && cf.type !== 'formula');
  }
  return false;
}

export function shiftIsoDateByDays(isoDate: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d + deltaDays);
  if (Number.isNaN(dt.getTime())) return isoDate;
  const yy = String(dt.getFullYear()).padStart(4, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface BuildFillPatchesOptions {
  customFields: WorkCustomFieldDef[];
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  stepDirection: 1 | -1;
  autoIncrement: boolean;
}

export function buildFillPatches(
  sourceTask: LifeTask,
  targetTasks: LifeTask[],
  colKey: string,
  options: BuildFillPatchesOptions
): WorkBatchTaskUpdate[] {
  const updates: WorkBatchTaskUpdate[] = [];
  const { customFields, statusList, taskStatusOverrides, stepDirection, autoIncrement } = options;

  if (colKey.startsWith('cf:')) {
    const fieldId = colKey.slice(3);
    const cf = customFields.find((f) => f.id === fieldId);
    if (!cf || cf.type === 'formula') return updates;

    const rawSource = sourceTask.customFieldValues?.[fieldId];
    let stepIdx = 0;
    for (const target of targetTasks) {
      if (target.id === sourceTask.id) continue;
      stepIdx += 1;
      const stepOffset = stepDirection * stepIdx;
      let nextVal: WorkCustomFieldValue;
      if (
        autoIncrement &&
        (cf.type === 'number' || cf.type === 'money') &&
        typeof rawSource === 'number' &&
        Number.isFinite(rawSource)
      ) {
        nextVal = rawSource + stepOffset;
      } else {
        nextVal = rawSource ?? null;
      }

      const nextMap: Record<string, WorkCustomFieldValue> = {
        ...(target.customFieldValues ?? {}),
      };
      if (nextVal === null || nextVal === '') {
        delete nextMap[fieldId];
      } else {
        nextMap[fieldId] = nextVal;
      }
      updates.push({
        taskId: target.id,
        patch: {
          customFieldValues: Object.keys(nextMap).length > 0 ? nextMap : undefined,
        },
      });
    }
    return updates;
  }

  let stepIdx = 0;
  for (const target of targetTasks) {
    if (target.id === sourceTask.id) continue;
    stepIdx += 1;
    const stepOffset = stepDirection * stepIdx;

    switch (colKey) {
      case 'status': {
        if (statusList && statusList.length > 0) {
          const sourceKey = resolveTaskStatusKey(
            sourceTask,
            statusList,
            taskStatusOverrides ?? {}
          );
          const meta = statusList.find((s) => s.id === sourceKey);
          if (meta) {
            const isClosed = meta.category === 'closed';
            updates.push({
              taskId: target.id,
              customStatusId: meta.id,
              patch: {
                status: meta.coreStatus,
                isCompleted: isClosed,
                completedAt: isClosed
                  ? target.completedAt || new Date().toISOString()
                  : undefined,
              },
            });
            break;
          }
        }
        const isClosed = Boolean(sourceTask.isCompleted || sourceTask.status === 'DONE');
        updates.push({
          taskId: target.id,
          patch: {
            status: sourceTask.status,
            isCompleted: isClosed,
            completedAt: isClosed
              ? target.completedAt || new Date().toISOString()
              : undefined,
          },
        });
        break;
      }
      case 'assignee': {
        updates.push({
          taskId: target.id,
          patch: {
            assignedUserId: sourceTask.assignedUserId,
            assignees: sourceTask.assignees
              ? sourceTask.assignees.map((a) => ({ ...a }))
              : undefined,
          },
        });
        break;
      }
      case 'dueDate': {
        const nextDate =
          autoIncrement && sourceTask.dueDate
            ? shiftIsoDateByDays(sourceTask.dueDate, stepOffset)
            : sourceTask.dueDate;
        updates.push({
          taskId: target.id,
          patch: { dueDate: nextDate },
        });
        break;
      }
      case 'startDate': {
        const nextDate =
          autoIncrement && sourceTask.startDate
            ? shiftIsoDateByDays(sourceTask.startDate, stepOffset)
            : sourceTask.startDate;
        updates.push({
          taskId: target.id,
          patch: { startDate: nextDate },
        });
        break;
      }
      case 'deadline': {
        let nextDeadline = sourceTask.deadlineAt;
        if (autoIncrement && sourceTask.deadlineAt) {
          const match = /^(\d{4}-\d{2}-\d{2})(.*)$/.exec(sourceTask.deadlineAt);
          if (match) {
            nextDeadline = `${shiftIsoDateByDays(match[1], stepOffset)}${match[2]}`;
          }
        }
        updates.push({
          taskId: target.id,
          patch: { deadlineAt: nextDeadline },
        });
        break;
      }
      case 'priority': {
        updates.push({
          taskId: target.id,
          patch: { priority: sourceTask.priority },
        });
        break;
      }
      case 'tags': {
        updates.push({
          taskId: target.id,
          patch: {
            tags: sourceTask.tags ? [...sourceTask.tags] : undefined,
          },
        });
        break;
      }
      case 'estimate': {
        updates.push({
          taskId: target.id,
          patch: { estimatedMinutes: sourceTask.estimatedMinutes },
        });
        break;
      }
      case 'recurring': {
        updates.push({
          taskId: target.id,
          patch: {
            isRecurring: sourceTask.isRecurring,
            recurrenceRule: sourceTask.recurrenceRule,
          },
        });
        break;
      }
      default:
        break;
    }
  }

  return updates;
}
