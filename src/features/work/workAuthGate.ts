import type { WorkspaceScope } from '../../db/workspaceScope';

export function canAccessWorkSpace(params: {
  isConfigured: boolean;
  hasUser: boolean;
  isOfflineWorkspace: boolean;
  workspaceScope: WorkspaceScope;
}): boolean {
  if (!params.isConfigured) return true;
  if (params.workspaceScope === 'guest') return false;
  return params.hasUser || params.isOfflineWorkspace;
}
