import {
  canAccessProtectedSpace,
  type WorkspaceScope,
} from '../../db/workspaceScope';

export { canAccessProtectedSpace };

export function canAccessWorkSpace(params: {
  isConfigured: boolean;
  hasUser: boolean;
  isOfflineWorkspace: boolean;
  workspaceScope: WorkspaceScope;
  isDemoMode?: boolean;
}): boolean {
  return canAccessProtectedSpace(params);
}
