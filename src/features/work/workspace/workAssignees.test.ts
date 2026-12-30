import type { LifeTask } from '../../../types';
import {
  addExternalAssignee,
  buildTaskAssigneePatch,
  loadExternalAssignees,
  removeExternalAssignee,
  resolveTaskAssignees,
  taskMatchesAssigneeIds,
} from './workAssignees';

export function runWorkAssigneesTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  localStorage.clear();

  // External add/dedupe/remove
  const p1 = addExternalAssignee('Ahmed Hassan');
  const p2 = addExternalAssignee('ahmed hassan');
  check('workAssignees: external people deduplicate case-insensitively', p1.id === p2.id && p1.isExternal === true);
  check('workAssignees: loadExternalAssignees persists created person', loadExternalAssignees().length === 1);

  // buildTaskAssigneePatch keeps first registered user in assignedUserId
  const patchExtOnly = buildTaskAssigneePatch([p1]);
  check('workAssignees: external-only patch leaves assignedUserId undefined', patchExtOnly.assignedUserId === undefined && patchExtOnly.assignees?.length === 1);

  const patchMixed = buildTaskAssigneePatch([p1, { id: 'u-123', name: 'Sara', avatarUrl: 'https://img/s.png' }]);
  check('workAssignees: mixed patch sets assignedUserId to first registered user', patchMixed.assignedUserId === 'u-123' && patchMixed.assignees?.length === 2);

  // resolveTaskAssignees merges legacy assignedUserId
  const legacyTask: Pick<LifeTask, 'assignedUserId' | 'assignees'> = { assignedUserId: 'u-999' };
  const resolvedLegacy = resolveTaskAssignees(legacyTask);
  check('workAssignees: resolves legacy assignedUserId', resolvedLegacy.length === 1 && resolvedLegacy[0].id === 'u-999');

  // taskMatchesAssigneeIds
  check('workAssignees: matches any multi-selected assignee', taskMatchesAssigneeIds(patchMixed, ['u-123']) && taskMatchesAssigneeIds(patchMixed, [p1.id]));
  check('workAssignees: matches __unassigned__ when empty', taskMatchesAssigneeIds({}, ['__unassigned__']));

  removeExternalAssignee(p1.id);
  check('workAssignees: removeExternalAssignee deletes entry', loadExternalAssignees().length === 0);

  return results;
}
