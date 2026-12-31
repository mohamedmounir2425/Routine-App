import { createServer } from 'vite';
import 'fake-indexeddb/auto';

const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
  clear: () => storage.clear(),
  key: index => [...storage.keys()][index] ?? null,
  get length() { return storage.size; },
};
globalThis.window = { dispatchEvent: () => true, addEventListener() {}, removeEventListener() {} };

// Reuse Vite's installed TypeScript pipeline. Tests use only an in-memory database.
const server = await createServer({
  configFile: false,
  envFile: false,
  cacheDir: 'node_modules/.vite-tests',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  define: { 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '""' },
});
const SUITES = [
  { id: 'todayScenarios', path: '/src/features/today/todayScenarios.test.ts', run: (m) => m.runAllDeterministicScenarios(), printResults: false },
  { id: 'workdayTimeEngine', path: '/src/features/work/time/workdayTimeEngine.test.ts', run: (m) => m.runWorkdayTimeEngineTests() },
  { id: 'focusEngine', path: '/src/features/work/focus/focusEngine.test.ts', run: (m) => m.runFocusEngineTests() },
  { id: 'reliability', path: '/src/db/reliability.test.ts', run: (m) => m.runReliabilityTests() },
  { id: 'todayDecisionEngine', path: '/src/features/today/todayDecisionEngine.test.ts', run: (m) => m.runTodayDecisionTests() },
  { id: 'todayRhythmEngine', path: '/src/features/today/todayRhythmEngine.test.ts', run: (m) => m.runTodayRhythmEngineTests() },
  { id: 'todayGroupingEngine', path: '/src/features/today/todayGroupingEngine.test.ts', run: (m) => m.runTodayGroupingEngineTests() },
  { id: 'spaceTaskService', path: '/src/features/today/spaceTaskService.test.ts', run: (m) => m.runSpaceTaskTests() },
  { id: 'syncSafety', path: '/src/db/syncSafety.test.ts', run: (m) => m.runSyncSafetyTests() },
  { id: 'cloudMappers', path: '/src/db/cloudMappers.test.ts', run: (m) => m.runCloudMapperTests() },
  { id: 'workspaceIsolation', path: '/src/db/workspaceIsolation.test.ts', run: (m) => m.runWorkspaceIsolationTests() },
  { id: 'versionedSync', path: '/src/db/versionedSync.test.ts', run: (m) => m.runVersionedSyncTests() },
  { id: 'recipeModel', path: '/src/features/home/recipes/recipeModel.test.ts', run: (m) => m.runRecipeTests() },
  { id: 'inventory', path: '/src/features/home/inventory/inventory.test.ts', run: (m) => m.runInventoryTests() },
  { id: 'shopping', path: '/src/features/home/shopping/shopping.test.ts', run: (m) => m.runShoppingTests() },
  { id: 'healthRepository', path: '/src/features/health/data/healthRepository.test.ts', run: (m) => m.runHealthRepositoryTests() },
  { id: 'healthRedesign', path: '/src/features/health/data/healthRedesign.test.ts', run: (m) => m.runHealthRedesignTests() },
  { id: 'worshipV2', path: '/src/features/worship/__tests__/worshipV2.test.ts', run: (m) => m.runWorshipV2Tests() },
  { id: 'slice5KitchenAndSharing', path: '/src/features/home/slice5KitchenAndSharing.test.ts', run: (m) => m.runSlice5Tests() },
  { id: 'kitchenBackup', path: '/src/features/home/inventory/kitchenBackup.test.ts', run: (m) => m.runKitchenBackupTests() },
  { id: 'globalShortcuts', path: '/src/shared/shortcuts/globalShortcuts.test.ts', run: (m) => m.runGlobalShortcutsTests() },
  { id: 'plansAndLearningSync', path: '/src/db/plansAndLearningSync.test.ts', run: (m) => m.runPlansAndLearningSyncTests() },
  { id: 'planCockpitEngine', path: '/src/features/plans/planCockpitEngine.test.ts', run: (m) => m.runPlanCockpitEngineTests() },
  { id: 'workWorkspaceEngine', path: '/src/features/work/workspace/workWorkspaceEngine.test.ts', run: (m) => m.runWorkWorkspaceEngineTests() },
  { id: 'workDailyPlanEngine', path: '/src/features/work/workspace/workDailyPlanEngine.test.ts', run: (m) => m.runWorkDailyPlanEngineTests() },
  { id: 'workTransferService', path: '/src/features/work/sharing/workTransferService.test.ts', run: (m) => m.runWorkTransferServiceTests() },
  { id: 'calendarMath', path: '/src/shared/calendar/calendarMath.test.ts', run: (m) => m.runCalendarMathTests() },
  { id: 'calendarAdapter', path: '/src/components/calendar/calendarAdapter.test.ts', run: (m) => m.runCalendarAdapterTests() },
  { id: 'ganttMath', path: '/src/shared/gantt/ganttMath.test.ts', run: (m) => m.runGanttMathTests() },
  { id: 'executionQueue', path: '/src/shared/tasks/executionQueue.test.ts', run: (m) => m.runExecutionQueueTests() },
  { id: 'financeEngine', path: '/src/features/finance/financeEngine.test.ts', run: (m) => m.runFinanceEngineTests() },
  { id: 'marsaModel', path: '/src/features/marsa/marsaModel.test.ts', run: (m) => m.runMarsaTests() },
  { id: 'workPhase0Safety', path: '/src/db/workPhase0Safety.test.ts', run: (m) => m.runWorkPhase0SafetyTests() },
  { id: 'workSidebarPrefs', path: '/src/features/work/workspace/workSidebarPrefs.test.ts', run: (m) => m.runWorkSidebarPrefsTests() },
  { id: 'workViewPrefs', path: '/src/features/work/workspace/workViewPrefs.test.ts', run: (m) => m.runWorkViewPrefsTests() },
  { id: 'workStatusConfig', path: '/src/features/work/workspace/workStatusConfig.test.ts', run: (m) => m.runWorkStatusConfigTests() },
  { id: 'workDashboardPrefs', path: '/src/features/work/workspace/workDashboardPrefs.test.ts', run: (m) => m.runWorkDashboardPrefsTests() },
  { id: 'workRichText', path: '/src/features/work/workspace/workRichText.test.ts', run: (m) => m.runWorkRichTextTests() },
  { id: 'workDuration', path: '/src/features/work/workspace/workDuration.test.ts', run: (m) => m.runWorkDurationTests() },
  { id: 'workAiPrompt', path: '/src/features/work/workspace/workAiPrompt.test.ts', run: (m) => m.runWorkAiPromptTests() },
  { id: 'workAttachmentDownload', path: '/src/features/work/workspace/workAttachmentDownload.test.ts', run: (m) => m.runWorkAttachmentDownloadTests() },
  { id: 'workAssignees', path: '/src/features/work/workspace/workAssignees.test.ts', run: (m) => m.runWorkAssigneesTests() },
  { id: 'workWindowMath', path: '/src/features/work/workspace/workWindowMath.test.ts', run: (m) => m.runWorkWindowMathTests() },
  { id: 'workShortcuts', path: '/src/features/work/workspace/workShortcuts.test.ts', run: (m) => m.runWorkShortcutsTests() },
  { id: 'workCustomFields', path: '/src/features/work/workspace/workCustomFields.test.ts', run: (m) => m.runWorkCustomFieldsTests() },
  { id: 'workUndoStack', path: '/src/features/work/workspace/workUndoStack.test.ts', run: (m) => m.runWorkUndoStackTests() },
  { id: 'taskAttachmentStorage', path: '/src/db/taskAttachmentStorage.test.ts', run: (m) => m.runTaskAttachmentStorageTests() },
  { id: 'syncConflictDiff', path: '/src/features/settings/components/syncConflictDiff.test.ts', run: (m) => m.runSyncConflictDiffTests() },
  { id: 'quickNotes', path: '/src/components/quickNotes/quickNotes.test.ts', run: (m) => m.runQuickNotesTests() },
];

const filters = process.argv.slice(2).map((arg) => arg.trim().toLowerCase()).filter(Boolean);
const selectedSuites = filters.length > 0
  ? SUITES.filter((suite) => filters.some((f) => suite.id.toLowerCase().includes(f) || suite.path.toLowerCase().includes(f)))
  : SUITES;

try {
  if (selectedSuites.length === 0) {
    console.error(`No test suites matched filter(s): ${filters.join(', ')}`);
    console.error(`Available suites: ${SUITES.map((s) => s.id).join(', ')}`);
    process.exitCode = 1;
  } else {
    if (filters.length > 0) {
      console.log(`Running ${selectedSuites.length}/${SUITES.length} test suites matching: ${filters.join(', ')}`);
    }
    const allResults = [];
    for (const suite of selectedSuites) {
      const mod = await server.ssrLoadModule(suite.path);
      const suiteResults = await suite.run(mod);
      if (suite.printResults !== false) {
        for (const result of suiteResults) console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.name}`);
      }
      allResults.push(...suiteResults);
    }
    if (allResults.some((result) => !result.passed)) process.exitCode = 1;
    console.log(`Checked ${allResults.length} scenarios.`);
  }
} finally {
  await server.close();
}
