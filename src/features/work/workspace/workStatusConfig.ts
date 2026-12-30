import { workspaceStorage } from '../../../db/workspaceScope';
import type { LifeProject, LifeTask, TaskStatus, WorkFolder, Workstream } from '../../../types';
import { normalizeTaskStatus } from '../focus/focusEngine';
import type { WorkScope } from './workWorkspaceEngine';

export type WorkStatusCategory = 'not_started' | 'active' | 'closed';

export interface WorkCustomStatus {
  id: string;
  label: string;
  color: string;
  category: WorkStatusCategory;
  coreStatus: TaskStatus;
}

export interface WorkNodeStatusConfig {
  mode: 'inherit' | 'custom';
  template?: string;
  statuses: WorkCustomStatus[];
}

export interface WorkStatusTemplate {
  id: string;
  label: string;
  statuses: WorkCustomStatus[];
  builtIn?: boolean;
}

export interface WorkStatusConfigStore {
  nodes: Record<string, WorkNodeStatusConfig>;
  taskOverrides: Record<string, string>;
  customTemplates?: WorkStatusTemplate[];
}

const STORAGE_KEY = 'work_clickup_status_config_v1';
export const WORKSPACE_STATUS_NODE_KEY = 'workspace:default';

export const STATUS_COLOR_PALETTE = [
  '#5f6368',
  '#8c92a4',
  '#7b68ee',
  '#2b7fff',
  '#00aaff',
  '#00b87c',
  '#f5b800',
  '#f97316',
  '#e53935',
  '#ec4899',
  '#9b51e0',
  '#8d6e63',
];

export const DEFAULT_WORKSPACE_STATUSES: WorkCustomStatus[] = [
  { id: 'TODO', label: 'To Do', color: '#8c92a4', category: 'not_started', coreStatus: 'TODO' },
  { id: 'IN_PROGRESS', label: 'In Progress', color: '#2b7fff', category: 'active', coreStatus: 'IN_PROGRESS' },
  { id: 'WAITING', label: 'Waiting', color: '#f5b800', category: 'active', coreStatus: 'WAITING' },
  { id: 'IN_REVIEW', label: 'In Review', color: '#9b51e0', category: 'active', coreStatus: 'IN_REVIEW' },
  { id: 'DONE', label: 'Done', color: '#00b87c', category: 'closed', coreStatus: 'DONE' },
];

export const STATUS_TEMPLATES: Record<string, { label: string; statuses: WorkCustomStatus[] }> = {
  default: {
    label: 'Default (5 statuses)',
    statuses: DEFAULT_WORKSPACE_STATUSES,
  },
  simple: {
    label: 'Simple',
    statuses: [
      { id: 'TODO', label: 'To Do', color: '#8c92a4', category: 'not_started', coreStatus: 'TODO' },
      { id: 'DONE', label: 'Complete', color: '#00b87c', category: 'closed', coreStatus: 'DONE' },
    ],
  },
  kanban: {
    label: 'Kanban',
    statuses: [
      { id: 'TODO', label: 'Backlog', color: '#8c92a4', category: 'not_started', coreStatus: 'TODO' },
      { id: 'IN_PROGRESS', label: 'In Progress', color: '#2b7fff', category: 'active', coreStatus: 'IN_PROGRESS' },
      { id: 'IN_REVIEW', label: 'Review', color: '#9b51e0', category: 'active', coreStatus: 'IN_REVIEW' },
      { id: 'DONE', label: 'Done', color: '#00b87c', category: 'closed', coreStatus: 'DONE' },
    ],
  },
  content: {
    label: 'Content',
    statuses: [
      { id: 'TODO', label: 'Idea', color: '#8c92a4', category: 'not_started', coreStatus: 'TODO' },
      { id: 'custom_writing', label: 'Writing', color: '#2b7fff', category: 'active', coreStatus: 'IN_PROGRESS' },
      { id: 'custom_editing', label: 'Editing', color: '#f5b800', category: 'active', coreStatus: 'IN_REVIEW' },
      { id: 'DONE', label: 'Published', color: '#00b87c', category: 'closed', coreStatus: 'DONE' },
    ],
  },
  marketing: {
    label: 'Marketing',
    statuses: [
      { id: 'TODO', label: 'Requested', color: '#8c92a4', category: 'not_started', coreStatus: 'TODO' },
      { id: 'IN_PROGRESS', label: 'Production', color: '#2b7fff', category: 'active', coreStatus: 'IN_PROGRESS' },
      { id: 'WAITING', label: 'Approval', color: '#f5b800', category: 'active', coreStatus: 'WAITING' },
      { id: 'DONE', label: 'Launched', color: '#00b87c', category: 'closed', coreStatus: 'DONE' },
    ],
  },
  scrum: {
    label: 'Scrum',
    statuses: [
      { id: 'TODO', label: 'Open', color: '#8c92a4', category: 'not_started', coreStatus: 'TODO' },
      { id: 'IN_PROGRESS', label: 'In Progress', color: '#2b7fff', category: 'active', coreStatus: 'IN_PROGRESS' },
      { id: 'IN_REVIEW', label: 'QA / Review', color: '#9b51e0', category: 'active', coreStatus: 'IN_REVIEW' },
      { id: 'WAITING', label: 'Blocked', color: '#e53935', category: 'active', coreStatus: 'WAITING' },
      { id: 'DONE', label: 'Shipped', color: '#00b87c', category: 'closed', coreStatus: 'DONE' },
    ],
  },
};

export function cloneStatuses(list: WorkCustomStatus[]): WorkCustomStatus[] {
  return list.map((s) => ({ ...s }));
}

export function categoryToCoreStatus(category: WorkStatusCategory): TaskStatus {
  if (category === 'not_started') return 'TODO';
  if (category === 'closed') return 'DONE';
  return 'IN_PROGRESS';
}

export function makeNodeKey(kind: 'workstream' | 'folder' | 'project', id: string): string {
  const prefix = kind === 'workstream' ? 'ws' : kind === 'folder' ? 'fld' : 'proj';
  return `${prefix}:${id}`;
}

export function loadStatusConfigStore(): WorkStatusConfigStore {
  try {
    const raw = workspaceStorage.getItem(STORAGE_KEY);
    if (!raw) return { nodes: {}, taskOverrides: {}, customTemplates: [] };
    const parsed = JSON.parse(raw) as Partial<WorkStatusConfigStore>;
    return {
      nodes: parsed && typeof parsed.nodes === 'object' && parsed.nodes ? parsed.nodes : {},
      taskOverrides:
        parsed && typeof parsed.taskOverrides === 'object' && parsed.taskOverrides
          ? parsed.taskOverrides
          : {},
      customTemplates: Array.isArray(parsed?.customTemplates)
        ? parsed.customTemplates.filter(
            (t): t is WorkStatusTemplate =>
              Boolean(t && typeof t.id === 'string' && typeof t.label === 'string' && Array.isArray(t.statuses))
          )
        : [],
    };
  } catch {
    return { nodes: {}, taskOverrides: {}, customTemplates: [] };
  }
}

export function getAllStatusTemplates(storeOverride?: WorkStatusConfigStore): WorkStatusTemplate[] {
  const store = storeOverride ?? loadStatusConfigStore();
  const builtIns: WorkStatusTemplate[] = Object.entries(STATUS_TEMPLATES).map(([id, tpl]) => ({
    id,
    label: tpl.label,
    statuses: cloneStatuses(tpl.statuses),
    builtIn: true,
  }));
  const customs: WorkStatusTemplate[] = (store.customTemplates ?? []).map((tpl) => ({
    id: tpl.id,
    label: tpl.label,
    statuses: cloneStatuses(tpl.statuses),
    builtIn: false,
  }));
  return [...builtIns, ...customs];
}

export function saveCustomStatusTemplate(
  name: string,
  statuses: WorkCustomStatus[],
  existingId?: string
): WorkStatusTemplate {
  const store = loadStatusConfigStore();
  const list = [...(store.customTemplates ?? [])];
  const trimmed = name.trim() || 'Custom template';
  const id = existingId || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const entry: WorkStatusTemplate = {
    id,
    label: trimmed,
    statuses: cloneStatuses(statuses),
    builtIn: false,
  };
  const idx = list.findIndex((t) => t.id === id);
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  store.customTemplates = list;
  saveStore(store);
  return entry;
}

export function renameCustomStatusTemplate(id: string, nextName: string): void {
  const trimmed = nextName.trim();
  if (!trimmed) return;
  const store = loadStatusConfigStore();
  const list = [...(store.customTemplates ?? [])];
  const idx = list.findIndex((t) => t.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], label: trimmed };
  store.customTemplates = list;
  saveStore(store);
}

export function deleteCustomStatusTemplate(id: string): void {
  const store = loadStatusConfigStore();
  const next = (store.customTemplates ?? []).filter((t) => t.id !== id);
  store.customTemplates = next;
  for (const [nodeKey, cfg] of Object.entries(store.nodes)) {
    if (cfg.template === id) {
      store.nodes[nodeKey] = { ...cfg, template: 'custom' };
    }
  }
  saveStore(store);
}

export function inferStatusCategory(
  statusKey: string,
  statusList?: WorkCustomStatus[]
): WorkStatusCategory {
  if (statusList && statusList.length > 0) {
    const found = statusList.find((s) => s.id === statusKey);
    if (found) return found.category;
  }
  if (statusKey === 'TODO') return 'not_started';
  if (statusKey === 'DONE') return 'closed';
  return 'active';
}

function saveStore(store: WorkStatusConfigStore): void {
  try {
    workspaceStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function getNodeStatusConfig(nodeKey: string): WorkNodeStatusConfig | null {
  const store = loadStatusConfigStore();
  return store.nodes[nodeKey] ?? null;
}

export function saveNodeStatusConfig(nodeKey: string, cfg: WorkNodeStatusConfig): void {
  const store = loadStatusConfigStore();
  if (cfg.mode === 'inherit') {
    delete store.nodes[nodeKey];
  } else {
    store.nodes[nodeKey] = {
      mode: 'custom',
      template: cfg.template,
      statuses: cloneStatuses(cfg.statuses),
    };
  }
  saveStore(store);
}

/**
 * Append a single custom status to a Space/Folder/List or Workspace node.
 * Inserts non-closed statuses right before the first closed status so workflow order stays intuitive.
 */
export function appendCustomStatusToNode(
  nodeKey: string,
  baseStatuses: WorkCustomStatus[],
  input: { label: string; color: string; category: WorkStatusCategory }
): WorkCustomStatus {
  const nextStatus: WorkCustomStatus = {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label: input.label.trim(),
    color: input.color,
    category: input.category,
    coreStatus: categoryToCoreStatus(input.category),
  };
  const nextList = cloneStatuses(baseStatuses);
  if (input.category === 'closed') {
    nextList.push(nextStatus);
  } else {
    const firstClosedIdx = nextList.findIndex((s) => s.category === 'closed');
    if (firstClosedIdx >= 0) nextList.splice(firstClosedIdx, 0, nextStatus);
    else nextList.push(nextStatus);
  }
  saveNodeStatusConfig(nodeKey, {
    mode: 'custom',
    template: 'custom',
    statuses: nextList,
  });
  return nextStatus;
}

/** Return true for bright hex colors (e.g. yellow) where dark ink has better contrast than white. */
export function isLightStatusColor(hex: string): boolean {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.66;
}

export function getContrastInkClass(hex?: string): string {
  return hex && isLightStatusColor(hex) ? 'text-[#1a1f28]' : 'text-white';
}

export function getTaskStatusOverrideMap(): Record<string, string> {
  return loadStatusConfigStore().taskOverrides;
}

export function setTaskCustomStatus(taskId: string, statusId: string): void {
  const store = loadStatusConfigStore();
  if (
    statusId === 'TODO' ||
    statusId === 'IN_PROGRESS' ||
    statusId === 'WAITING' ||
    statusId === 'IN_REVIEW' ||
    statusId === 'DONE'
  ) {
    delete store.taskOverrides[taskId];
  } else {
    store.taskOverrides[taskId] = statusId;
  }
  saveStore(store);
}

export function clearTaskCustomStatus(taskId: string): void {
  const store = loadStatusConfigStore();
  if (taskId in store.taskOverrides) {
    delete store.taskOverrides[taskId];
    saveStore(store);
  }
}

export interface ResolvedNodeStatuses {
  statuses: WorkCustomStatus[];
  mode: 'inherit' | 'custom';
  template?: string;
  inheritedFrom: string;
}

export function resolveStatusesForNode(
  kind: 'workstream' | 'folder' | 'project',
  id: string,
  projects: LifeProject[],
  folders: WorkFolder[],
  workstreams?: Workstream[],
  storeOverride?: WorkStatusConfigStore
): ResolvedNodeStatuses {
  const store = storeOverride ?? loadStatusConfigStore();
  const findWsName = (wsId?: string) =>
    wsId ? workstreams?.find((w) => w.id === wsId)?.name || 'Space' : 'Space';
  const findFldName = (fldId?: string | null) =>
    fldId ? folders.find((f) => f.id === fldId)?.name || 'Folder' : 'Folder';

  const getWorkspaceFallback = (): WorkCustomStatus[] => {
    const wsDefault = store.nodes[WORKSPACE_STATUS_NODE_KEY];
    if (wsDefault?.mode === 'custom' && wsDefault.statuses.length > 0) {
      return cloneStatuses(wsDefault.statuses);
    }
    return cloneStatuses(DEFAULT_WORKSPACE_STATUSES);
  };

  if (kind === 'project') {
    const projCfg = store.nodes[makeNodeKey('project', id)];
    if (projCfg?.mode === 'custom' && projCfg.statuses.length > 0) {
      return {
        statuses: cloneStatuses(projCfg.statuses),
        mode: 'custom',
        template: projCfg.template,
        inheritedFrom: 'List',
      };
    }
    const proj = projects.find((p) => p.id === id);
    if (proj?.folderId) {
      const fldCfg = store.nodes[makeNodeKey('folder', proj.folderId)];
      if (fldCfg?.mode === 'custom' && fldCfg.statuses.length > 0) {
        return {
          statuses: cloneStatuses(fldCfg.statuses),
          mode: 'inherit',
          inheritedFrom: findFldName(proj.folderId),
        };
      }
      const fld = folders.find((f) => f.id === proj.folderId);
      const wsId = fld?.workstreamId ?? proj.workstreamId;
      if (wsId) {
        const wsCfg = store.nodes[makeNodeKey('workstream', wsId)];
        if (wsCfg?.mode === 'custom' && wsCfg.statuses.length > 0) {
          return {
            statuses: cloneStatuses(wsCfg.statuses),
            mode: 'inherit',
            inheritedFrom: findWsName(wsId),
          };
        }
      }
    } else if (proj?.workstreamId) {
      const wsCfg = store.nodes[makeNodeKey('workstream', proj.workstreamId)];
      if (wsCfg?.mode === 'custom' && wsCfg.statuses.length > 0) {
        return {
          statuses: cloneStatuses(wsCfg.statuses),
          mode: 'inherit',
          inheritedFrom: findWsName(proj.workstreamId),
        };
      }
    }
    return {
      statuses: getWorkspaceFallback(),
      mode: 'inherit',
      inheritedFrom: 'Workspace defaults',
    };
  }

  if (kind === 'folder') {
    const fldCfg = store.nodes[makeNodeKey('folder', id)];
    if (fldCfg?.mode === 'custom' && fldCfg.statuses.length > 0) {
      return {
        statuses: cloneStatuses(fldCfg.statuses),
        mode: 'custom',
        template: fldCfg.template,
        inheritedFrom: 'Folder',
      };
    }
    const fld = folders.find((f) => f.id === id);
    if (fld?.workstreamId) {
      const wsCfg = store.nodes[makeNodeKey('workstream', fld.workstreamId)];
      if (wsCfg?.mode === 'custom' && wsCfg.statuses.length > 0) {
        return {
          statuses: cloneStatuses(wsCfg.statuses),
          mode: 'inherit',
          inheritedFrom: findWsName(fld.workstreamId),
        };
      }
    }
    return {
      statuses: getWorkspaceFallback(),
      mode: 'inherit',
      inheritedFrom: 'Workspace defaults',
    };
  }

  // workstream
  const wsCfg = store.nodes[makeNodeKey('workstream', id)];
  if (wsCfg?.mode === 'custom' && wsCfg.statuses.length > 0) {
    return {
      statuses: cloneStatuses(wsCfg.statuses),
      mode: 'custom',
      template: wsCfg.template,
      inheritedFrom: 'Space',
    };
  }
  return {
    statuses: getWorkspaceFallback(),
    mode: 'inherit',
    inheritedFrom: 'Workspace defaults',
  };
}

export function resolveStatusesForScope(
  scope: WorkScope,
  projects: LifeProject[],
  folders: WorkFolder[],
  workstreams?: Workstream[],
  storeOverride?: WorkStatusConfigStore
): WorkCustomStatus[] {
  if (scope.type === 'project') {
    return resolveStatusesForNode('project', scope.projectId, projects, folders, workstreams, storeOverride).statuses;
  }
  if (scope.type === 'folder') {
    return resolveStatusesForNode('folder', scope.folderId, projects, folders, workstreams, storeOverride).statuses;
  }
  if (scope.type === 'workstream') {
    return resolveStatusesForNode('workstream', scope.workstreamId, projects, folders, workstreams, storeOverride).statuses;
  }
  const store = storeOverride ?? loadStatusConfigStore();
  const wsDefault = store.nodes[WORKSPACE_STATUS_NODE_KEY];
  if (wsDefault?.mode === 'custom' && wsDefault.statuses.length > 0) {
    return cloneStatuses(wsDefault.statuses);
  }
  return cloneStatuses(DEFAULT_WORKSPACE_STATUSES);
}

export function resolveStatusesForTask(
  task: LifeTask,
  projects: LifeProject[],
  folders: WorkFolder[],
  workstreams?: Workstream[],
  storeOverride?: WorkStatusConfigStore
): WorkCustomStatus[] {
  if (task.projectId) {
    return resolveStatusesForNode('project', task.projectId, projects, folders, workstreams, storeOverride).statuses;
  }
  if (task.workstreamId) {
    return resolveStatusesForNode('workstream', task.workstreamId, projects, folders, workstreams, storeOverride).statuses;
  }
  return cloneStatuses(DEFAULT_WORKSPACE_STATUSES);
}

export function resolveTaskStatusKey(
  task: LifeTask,
  statuses: WorkCustomStatus[],
  overrideMap: Record<string, string>
): string {
  const overrideId = overrideMap[task.id];
  if (overrideId && statuses.some((s) => s.id === overrideId)) {
    return overrideId;
  }
  const core = normalizeTaskStatus(task);
  const direct = statuses.find((s) => s.id === core);
  if (direct) return direct.id;
  const byCore = statuses.find((s) => s.coreStatus === core);
  if (byCore) return byCore.id;
  if (core === 'DONE') {
    return statuses.find((s) => s.category === 'closed')?.id ?? statuses[statuses.length - 1]?.id ?? 'DONE';
  }
  return statuses[0]?.id ?? core;
}

export function statusColorToSoftBg(color: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return `${color}22`;
  }
  return 'rgba(95, 85, 238, 0.12)';
}

export function statusColorToColumnTint(color: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return `${color}12`;
  }
  return 'var(--cu-bg-column)';
}
