import type { LifeProject, LifeTask, WorkFolder, Workstream } from '../../../types';
import {
  DEFAULT_WORKSPACE_STATUSES,
  STATUS_TEMPLATES,
  clearTaskCustomStatus,
  deleteCustomStatusTemplate,
  getAllStatusTemplates,
  getTaskStatusOverrideMap,
  makeNodeKey,
  renameCustomStatusTemplate,
  resolveStatusesForNode,
  resolveTaskStatusKey,
  saveCustomStatusTemplate,
  saveNodeStatusConfig,
  setTaskCustomStatus,
} from './workStatusConfig';

export function runWorkStatusConfigTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  localStorage.clear();

  const workstreams: Workstream[] = [
    { id: 'ws1', name: 'Engineering', engagementType: 'full_time', color: '#2b7fff', sortOrder: 1000, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  ];
  const folders: WorkFolder[] = [
    { id: 'fld1', workstreamId: 'ws1', name: 'Content', color: '#9b51e0', sortOrder: 1000, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  ];
  const projects: LifeProject[] = [
    { id: 'p1', spaceId: 'work', workstreamId: 'ws1', folderId: 'fld1', title: 'Blog', status: 'in_progress', steps: [], createdAt: '2026-01-01' },
    { id: 'p2', spaceId: 'work', workstreamId: 'ws1', title: 'API', status: 'in_progress', steps: [], createdAt: '2026-01-01' },
  ];

  // Defaults
  const def = resolveStatusesForNode('project', 'p1', projects, folders, workstreams);
  check('workStatusConfig: defaults to 5 workspace statuses', def.statuses.length === DEFAULT_WORKSPACE_STATUSES.length && def.mode === 'inherit');

  // Space custom inherited by child List p2
  saveNodeStatusConfig(makeNodeKey('workstream', 'ws1'), {
    mode: 'custom',
    template: 'scrum',
    statuses: STATUS_TEMPLATES.scrum.statuses,
  });
  const p2Res = resolveStatusesForNode('project', 'p2', projects, folders, workstreams);
  check('workStatusConfig: List inherits custom Space statuses', p2Res.mode === 'inherit' && p2Res.statuses[0].label === 'Open' && p2Res.inheritedFrom === 'Engineering');

  // Folder overrides Space for p1
  saveNodeStatusConfig(makeNodeKey('folder', 'fld1'), {
    mode: 'custom',
    template: 'content',
    statuses: STATUS_TEMPLATES.content.statuses,
  });
  const p1Res = resolveStatusesForNode('project', 'p1', projects, folders, workstreams);
  check('workStatusConfig: Folder custom overrides Space for child List', p1Res.statuses[0].label === 'Idea' && p1Res.inheritedFrom === 'Content');

  // Custom task status override
  const task: LifeTask = {
    id: 't_custom',
    spaceId: 'work',
    projectId: 'p1',
    title: 'Write post',
    priority: 'medium',
    status: 'IN_PROGRESS',
    isCompleted: false,
    createdAt: '2026-01-01',
  };
  setTaskCustomStatus('t_custom', 'custom_editing');
  const resolvedKey = resolveTaskStatusKey(task, p1Res.statuses, getTaskStatusOverrideMap());
  clearTaskCustomStatus('t_custom');
  check('workStatusConfig: custom task status override resolves and clears', resolvedKey === 'custom_editing' && !getTaskStatusOverrideMap()['t_custom']);

  // Custom templates CRUD + template preservation
  const savedTpl = saveCustomStatusTemplate('Agency Flow', STATUS_TEMPLATES.marketing.statuses);
  const allAfterSave = getAllStatusTemplates();
  renameCustomStatusTemplate(savedTpl.id, 'Agency Pro');
  const renamedFound = getAllStatusTemplates().find((t) => t.id === savedTpl.id);
  saveNodeStatusConfig(makeNodeKey('project', 'p2'), {
    mode: 'custom',
    template: savedTpl.id,
    statuses: savedTpl.statuses,
  });
  const p2Custom = resolveStatusesForNode('project', 'p2', projects, folders, workstreams);
  deleteCustomStatusTemplate(savedTpl.id);
  const p2AfterDelete = resolveStatusesForNode('project', 'p2', projects, folders, workstreams);
  check(
    'workStatusConfig: custom templates save, rename, preserve template id, and delete cleanly',
    allAfterSave.some((t) => t.id === savedTpl.id && !t.builtIn) &&
      renamedFound?.label === 'Agency Pro' &&
      p2Custom.template === savedTpl.id &&
      !getAllStatusTemplates().some((t) => t.id === savedTpl.id) &&
      p2AfterDelete.template === 'custom'
  );

  return results;
}
