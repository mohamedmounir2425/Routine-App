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
try {
  const today = await server.ssrLoadModule('/src/features/today/todayScenarios.test.ts');
  const results = await today.runAllDeterministicScenarios();
  const time = await server.ssrLoadModule('/src/features/work/time/workdayTimeEngine.test.ts');
  const focus = await server.ssrLoadModule('/src/features/work/focus/focusEngine.test.ts');
  const workResults = [...time.runWorkdayTimeEngineTests(), ...focus.runFocusEngineTests()];
  const reliability = await server.ssrLoadModule('/src/db/reliability.test.ts');
  const decisions = await server.ssrLoadModule('/src/features/today/todayDecisionEngine.test.ts');
  const todayRhythm = await server.ssrLoadModule('/src/features/today/todayRhythmEngine.test.ts');
  const todayGrouping = await server.ssrLoadModule('/src/features/today/todayGroupingEngine.test.ts');
  const globalShortcuts = await server.ssrLoadModule('/src/shared/shortcuts/globalShortcuts.test.ts');
  const spaces = await server.ssrLoadModule('/src/features/today/spaceTaskService.test.ts');
  const syncSafety = await server.ssrLoadModule('/src/db/syncSafety.test.ts');
  const cloudMappers = await server.ssrLoadModule('/src/db/cloudMappers.test.ts');
  const workspaceIsolation = await server.ssrLoadModule('/src/db/workspaceIsolation.test.ts');
  const versioned = await server.ssrLoadModule('/src/db/versionedSync.test.ts');
  const recipes = await server.ssrLoadModule('/src/features/home/recipes/recipeModel.test.ts');
  const inventory = await server.ssrLoadModule('/src/features/home/inventory/inventory.test.ts');
  const shopping = await server.ssrLoadModule('/src/features/home/shopping/shopping.test.ts');
  const health = await server.ssrLoadModule('/src/features/health/data/healthRepository.test.ts');
  const extraResults = [...workResults, ...await reliability.runReliabilityTests(), ...await decisions.runTodayDecisionTests(), ...await todayRhythm.runTodayRhythmEngineTests(), ...await todayGrouping.runTodayGroupingEngineTests(), ...await spaces.runSpaceTaskTests(), ...await syncSafety.runSyncSafetyTests(), ...await cloudMappers.runCloudMapperTests(), ...await workspaceIsolation.runWorkspaceIsolationTests(), ...await versioned.runVersionedSyncTests()];
  extraResults.push(...await recipes.runRecipeTests());
  extraResults.push(...await inventory.runInventoryTests());
  extraResults.push(...await shopping.runShoppingTests());
  extraResults.push(...await health.runHealthRepositoryTests());
  const redesign = await server.ssrLoadModule('/src/features/health/data/healthRedesign.test.ts');
  extraResults.push(...await redesign.runHealthRedesignTests());
  const worshipV2 = await server.ssrLoadModule('/src/features/worship/__tests__/worshipV2.test.ts');
  extraResults.push(...await worshipV2.runWorshipV2Tests());
  const slice5 = await server.ssrLoadModule('/src/features/home/slice5KitchenAndSharing.test.ts');
  extraResults.push(...await slice5.runSlice5Tests());
  const kitchenBackup = await server.ssrLoadModule('/src/features/home/inventory/kitchenBackup.test.ts');
  extraResults.push(...await kitchenBackup.runKitchenBackupTests());
  extraResults.push(...globalShortcuts.runGlobalShortcutsTests());
  const plansLearning = await server.ssrLoadModule('/src/db/plansAndLearningSync.test.ts');
  extraResults.push(...await plansLearning.runPlansAndLearningSyncTests());
  const plansCockpit = await server.ssrLoadModule('/src/features/plans/planCockpitEngine.test.ts');
  extraResults.push(...await plansCockpit.runPlanCockpitEngineTests());
  const workWorkspace = await server.ssrLoadModule('/src/features/work/workspace/workWorkspaceEngine.test.ts');
  extraResults.push(...workWorkspace.runWorkWorkspaceEngineTests());
  const workDailyPlan = await server.ssrLoadModule('/src/features/work/workspace/workDailyPlanEngine.test.ts');
  extraResults.push(...await workDailyPlan.runWorkDailyPlanEngineTests());
  const workTransfer = await server.ssrLoadModule('/src/features/work/sharing/workTransferService.test.ts');
  extraResults.push(...workTransfer.runWorkTransferServiceTests());
  const calendarMath = await server.ssrLoadModule('/src/shared/calendar/calendarMath.test.ts');
  extraResults.push(...calendarMath.runCalendarMathTests());
  const calendarAdapter = await server.ssrLoadModule('/src/components/calendar/calendarAdapter.test.ts');
  extraResults.push(...calendarAdapter.runCalendarAdapterTests());
  const ganttMath = await server.ssrLoadModule('/src/shared/gantt/ganttMath.test.ts');
  extraResults.push(...ganttMath.runGanttMathTests());
  const executionQueue = await server.ssrLoadModule('/src/shared/tasks/executionQueue.test.ts');
  extraResults.push(...executionQueue.runExecutionQueueTests());
  const financeEngine = await server.ssrLoadModule('/src/features/finance/financeEngine.test.ts');
  extraResults.push(...await financeEngine.runFinanceEngineTests());
  const marsaTests = await server.ssrLoadModule('/src/features/marsa/marsaModel.test.ts');
  extraResults.push(...await marsaTests.runMarsaTests());
  const workPhase0 = await server.ssrLoadModule('/src/db/workPhase0Safety.test.ts');
  extraResults.push(...await workPhase0.runWorkPhase0SafetyTests());
  const workSidebarPrefs = await server.ssrLoadModule('/src/features/work/workspace/workSidebarPrefs.test.ts');
  extraResults.push(...workSidebarPrefs.runWorkSidebarPrefsTests());
  const workViewPrefs = await server.ssrLoadModule('/src/features/work/workspace/workViewPrefs.test.ts');
  extraResults.push(...workViewPrefs.runWorkViewPrefsTests());
  const workStatusCfg = await server.ssrLoadModule('/src/features/work/workspace/workStatusConfig.test.ts');
  extraResults.push(...workStatusCfg.runWorkStatusConfigTests());
  const workDashPrefs = await server.ssrLoadModule('/src/features/work/workspace/workDashboardPrefs.test.ts');
  extraResults.push(...workDashPrefs.runWorkDashboardPrefsTests());
  const workRichText = await server.ssrLoadModule('/src/features/work/workspace/workRichText.test.ts');
  extraResults.push(...workRichText.runWorkRichTextTests());
  const workDuration = await server.ssrLoadModule('/src/features/work/workspace/workDuration.test.ts');
  extraResults.push(...workDuration.runWorkDurationTests());
  const workAiPrompt = await server.ssrLoadModule('/src/features/work/workspace/workAiPrompt.test.ts');
  extraResults.push(...workAiPrompt.runWorkAiPromptTests());
  const workAttDownload = await server.ssrLoadModule('/src/features/work/workspace/workAttachmentDownload.test.ts');
  extraResults.push(...workAttDownload.runWorkAttachmentDownloadTests());
  const workAssignees = await server.ssrLoadModule('/src/features/work/workspace/workAssignees.test.ts');
  extraResults.push(...workAssignees.runWorkAssigneesTests());
  const workWindowMath = await server.ssrLoadModule('/src/features/work/workspace/workWindowMath.test.ts');
  extraResults.push(...workWindowMath.runWorkWindowMathTests());
  const workShortcuts = await server.ssrLoadModule('/src/features/work/workspace/workShortcuts.test.ts');
  extraResults.push(...workShortcuts.runWorkShortcutsTests());
  const workCustomFields = await server.ssrLoadModule('/src/features/work/workspace/workCustomFields.test.ts');
  extraResults.push(...workCustomFields.runWorkCustomFieldsTests());
  const workUndo = await server.ssrLoadModule('/src/features/work/workspace/workUndoStack.test.ts');
  extraResults.push(...workUndo.runWorkUndoStackTests());
  const taskAttStorage = await server.ssrLoadModule('/src/db/taskAttachmentStorage.test.ts');
  extraResults.push(...taskAttStorage.runTaskAttachmentStorageTests());
  const syncConflictDiff = await server.ssrLoadModule('/src/features/settings/components/syncConflictDiff.test.ts');
  extraResults.push(...syncConflictDiff.runSyncConflictDiffTests());
  const quickNotes = await server.ssrLoadModule('/src/components/quickNotes/quickNotes.test.ts');
  extraResults.push(...await quickNotes.runQuickNotesTests());
  for (const result of extraResults) console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.name}`);
  if ([...results, ...extraResults].some(result => !result.passed)) process.exitCode = 1;
  console.log(`Checked ${results.length + extraResults.length} scenarios.`);
} finally {
  await server.close();
}
