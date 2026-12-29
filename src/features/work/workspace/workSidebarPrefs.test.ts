import {
  loadCollapsedIds,
  loadFavoritePinPlacement,
  loadHiddenWorkstreamIds,
  loadShowAllSpaces,
  loadShowArchived,
  loadSidebarOpen,
  saveCollapsedIds,
  saveFavoritePinPlacement,
  saveHiddenWorkstreamIds,
  saveShowAllSpaces,
  saveShowArchived,
  saveSidebarOpen,
  WORK_LOCAL_TEMPLATES,
} from './workSidebarPrefs';
import { workspaceStorage } from '../../../db/workspaceScope';

export interface Phase1PrefTestResult {
  name: string;
  passed: boolean;
  details?: string;
}

export function runWorkSidebarPrefsTests(): Phase1PrefTestResult[] {
  const results: Phase1PrefTestResult[] = [];
  const check = (name: string, passed: boolean, details?: string) => {
    results.push({ name, passed, details });
  };

  workspaceStorage.clear();

  // 1. Defaults
  check('sidebarOpen defaults to true', loadSidebarOpen() === true);
  check('showAllSpaces defaults to false', loadShowAllSpaces() === false);
  check('showArchived defaults to false', loadShowArchived() === false);
  check('favoritePinPlacement defaults to sidebar', loadFavoritePinPlacement() === 'sidebar');
  check('hiddenWorkstreamIds defaults empty', loadHiddenWorkstreamIds().size === 0);
  check('collapsedIds defaults empty', loadCollapsedIds().size === 0);

  // 2. Round-trips in workspaceStorage
  saveSidebarOpen(false);
  saveShowAllSpaces(true);
  saveShowArchived(true);
  saveFavoritePinPlacement('top');
  saveHiddenWorkstreamIds(new Set(['ws_1', 'ws_2']));
  saveCollapsedIds(new Set(['ws_1', 'fld:f_1']));

  check('sidebarOpen persists false', loadSidebarOpen() === false);
  check('showAllSpaces persists true', loadShowAllSpaces() === true);
  check('showArchived persists true', loadShowArchived() === true);
  check('favoritePinPlacement persists top', loadFavoritePinPlacement() === 'top');
  check(
    'hiddenWorkstreamIds round-trips',
    loadHiddenWorkstreamIds().has('ws_1') && loadHiddenWorkstreamIds().has('ws_2')
  );
  check(
    'collapsedIds round-trips',
    loadCollapsedIds().has('ws_1') && loadCollapsedIds().has('fld:f_1')
  );

  // 3. Local templates sanity
  check(
    'WORK_LOCAL_TEMPLATES provides space & list presets',
    WORK_LOCAL_TEMPLATES.some((t) => t.kind === 'space') &&
      WORK_LOCAL_TEMPLATES.some((t) => t.kind === 'list')
  );

  workspaceStorage.clear();
  return results;
}
