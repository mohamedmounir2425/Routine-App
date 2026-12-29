import {
  autoFitDashboardCards,
  buildDashboardTemplate,
  loadWorkDashboardPrefs,
  saveWorkDashboardPrefs,
  snapColSpan,
  type DashboardCardConfig,
} from './workDashboardPrefs';

export function runWorkDashboardPrefsTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const cards: DashboardCardConfig[] = [
    { id: 'a', kind: 'kpi_unassigned', colSpan: 4, rowSpan: 1 },
    { id: 'b', kind: 'kpi_in_progress', colSpan: 4, rowSpan: 1 },
    { id: 'c', kind: 'chart_workload_status', colSpan: 6, rowSpan: 1 },
  ];
  const fitted = autoFitDashboardCards(cards);
  check(
    'workDashboardPrefs: autoFit stretches 4+4 row to 6+6',
    fitted[0].colSpan === 6 && fitted[1].colSpan === 6
  );
  check(
    'workDashboardPrefs: autoFit stretches lone 6 card to 12',
    fitted[2].colSpan === 12
  );

  const pm = buildDashboardTemplate('project_management');
  check(
    'workDashboardPrefs: project_management template includes rich cards',
    pm.cards.length >= 8
  );
  const simple = buildDashboardTemplate('simple');
  check('workDashboardPrefs: simple template has 5 cards', simple.cards.length === 5);

  check('workDashboardPrefs: snapColSpan rounds 5.2 to 6', snapColSpan(5.2) === 6);
  check('workDashboardPrefs: snapColSpan rounds 10.5 to 12', snapColSpan(10.5) === 12);
  check('workDashboardPrefs: snapColSpan floors to 3', snapColSpan(2.1) === 3);

  saveWorkDashboardPrefs('test_scope', simple);
  const loaded = loadWorkDashboardPrefs('test_scope');
  check(
    'workDashboardPrefs: prefs round-trip cleanly',
    loaded.templateId === 'simple' && loaded.cards.length === 5
  );

  return results;
}
