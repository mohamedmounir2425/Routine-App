import {
  DEFAULT_LIST_VIEW_CONFIG,
  DEFAULT_TABLE_VIEW_CONFIG,
  clampWorkColumnWidth,
  loadBoardCardFields,
  loadPinnedDescriptionProjectIds,
  loadShowExecutionQueue,
  loadViewMode,
  loadWorkViewConfig,
  loadWorkspaceDir,
  loadWorkspaceScope,
  resetWorkViewConfig,
  saveBoardCardFields,
  savePinnedDescriptionProjectIds,
  saveShowExecutionQueue,
  saveViewMode,
  saveWorkViewConfig,
  saveWorkspaceDir,
  saveWorkspaceScope,
} from './workViewPrefs';

export function runWorkViewPrefsTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  localStorage.clear();

  const defaultList = loadWorkViewConfig('list');
  const defaultTable = loadWorkViewConfig('table');
  check('workViewPrefs: list defaults match spec', defaultList.groupBy === 'status' && defaultList.subtasksMode === 'collapsed' && defaultList.visibleColumns.length === DEFAULT_LIST_VIEW_CONFIG.visibleColumns.length);
  check('workViewPrefs: table defaults match spec', defaultTable.groupBy === 'status' && !defaultTable.showEmptyStatuses && defaultTable.visibleColumns.includes('progress') && defaultTable.visibleColumns.length === DEFAULT_TABLE_VIEW_CONFIG.visibleColumns.length);

  saveWorkViewConfig('table', {
    ...defaultTable,
    groupBy: 'assignee',
    groupDirection: 'desc',
    subtasksMode: 'separate',
    visibleColumns: ['status', 'dueDate', 'progress'],
    columnWidths: { name: 410, status: 180, dueDate: 15, invalidCol: 999 } as never,
    wrapText: true,
    defaultToMeMode: true,
    autosave: false,
  });
  const reloadedTable = loadWorkViewConfig('table');
  check(
    'workViewPrefs: table config and columnWidths round-trip with clamping and key filtering',
    reloadedTable.groupBy === 'assignee' &&
      reloadedTable.groupDirection === 'desc' &&
      reloadedTable.subtasksMode === 'separate' &&
      reloadedTable.visibleColumns.join(',') === 'status,dueDate,progress' &&
      reloadedTable.columnWidths?.name === 410 &&
      reloadedTable.columnWidths?.status === 180 &&
      reloadedTable.columnWidths?.dueDate === 72 &&
      !('invalidCol' in (reloadedTable.columnWidths ?? {})) &&
      clampWorkColumnWidth('name', 900) === 640 &&
      clampWorkColumnWidth('name', 50) === 180 &&
      reloadedTable.wrapText &&
      reloadedTable.defaultToMeMode &&
      !reloadedTable.autosave
  );

  const resetTable = resetWorkViewConfig('table');
  check(
    'workViewPrefs: resetWorkViewConfig restores defaults and clears columnWidths',
    resetTable.groupBy === 'status' &&
      resetTable.groupDirection === 'asc' &&
      resetTable.autosave &&
      !resetTable.columnWidths
  );

  saveViewMode('table');
  check('workViewPrefs: viewMode table persists', loadViewMode() === 'table');

  saveWorkspaceScope({ type: 'project', projectId: 'proj_123' });
  const loadedScope = loadWorkspaceScope();
  check('workViewPrefs: scope round-trips', loadedScope.type === 'project' && loadedScope.projectId === 'proj_123');

  saveWorkspaceDir('rtl');
  check('workViewPrefs: dir persists', loadWorkspaceDir() === 'rtl');

  saveShowExecutionQueue(true);
  check('workViewPrefs: executionQueue persists', loadShowExecutionQueue() === true);

  saveBoardCardFields({
    showCover: false,
    showContext: true,
    showDates: true,
    showPriority: true,
    showTags: false,
    showSubtasks: true,
    showTime: true,
  });
  const loadedFields = loadBoardCardFields();
  check('workViewPrefs: boardCardFields round-trips', !loadedFields.showCover && !loadedFields.showTags);

  savePinnedDescriptionProjectIds(new Set(['p1', 'p2']));
  const loadedPinned = loadPinnedDescriptionProjectIds();
  check('workViewPrefs: pinned description IDs round-trip', loadedPinned.has('p1') && loadedPinned.has('p2'));

  return results;
}
