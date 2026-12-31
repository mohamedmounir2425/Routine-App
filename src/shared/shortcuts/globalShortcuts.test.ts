import { scoreBilingualMatch } from './bilingualSearch';
import { matchGlobalShortcut } from './shortcutMatcher';
import { GLOBAL_GOTO_ROUTES, isRouteEnabled, resolveActiveShortcutSpace } from './shortcutsRegistry';

export interface ShortcutTestResult {
  name: string;
  passed: boolean;
  details: string;
}

export function runGlobalShortcutsTests(): ShortcutTestResult[] {
  const results: ShortcutTestResult[] = [];
  const check = (name: string, fn: () => void) => {
    try {
      fn();
      results.push({ name: `globalShortcuts: ${name}`, passed: true, details: 'OK' });
    } catch (err) {
      results.push({
        name: `globalShortcuts: ${name}`,
        passed: false,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  };

  check('Ctrl+K toggles palette on English and Arabic layouts even inside inputs', () => {
    const en = matchGlobalShortcut(
      { key: 'k', code: 'KeyK', ctrlKey: true },
      { isEditable: true, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: false }
    );
    const ar = matchGlobalShortcut(
      { key: 'ن', code: 'KeyK', metaKey: true },
      { isEditable: true, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: false }
    );
    if (en?.kind !== 'toggle_palette' || ar?.kind !== 'toggle_palette') {
      throw new Error(`Expected toggle_palette, got ${JSON.stringify({ en, ar })}`);
    }
  });

  check('Alt+N toggles Quick Notes on English and Arabic layouts even inside inputs', () => {
    const en = matchGlobalShortcut(
      { key: 'n', code: 'KeyN', altKey: true },
      { isEditable: true, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: false }
    );
    const ar = matchGlobalShortcut(
      { key: 'ى', code: 'KeyN', altKey: true },
      { isEditable: true, hasBlockingOverlay: true, isWorkoutActive: false, chordArmed: false }
    );
    if (en?.kind !== 'toggle_quick_notes' || ar?.kind !== 'toggle_quick_notes') {
      throw new Error(`Expected toggle_quick_notes, got ${JSON.stringify({ en, ar })}`);
    }
  });

  check('G + key chord works with physical e.code on Arabic layout and blocks disabled spaces', () => {
    const armed = matchGlobalShortcut(
      { key: 'ل', code: 'KeyG' },
      { isEditable: false, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: false }
    );
    if (armed?.kind !== 'arm_chord') throw new Error(`Expected arm_chord, got ${JSON.stringify(armed)}`);

    const gotoToday = matchGlobalShortcut(
      { key: 'ف', code: 'KeyT' },
      { isEditable: false, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: true, enabledSpaces: ['today'] }
    );
    if (gotoToday?.kind !== 'goto' || gotoToday.route.route !== '/today') {
      throw new Error(`Expected goto /today, got ${JSON.stringify(gotoToday)}`);
    }

    const disabledFinance = matchGlobalShortcut(
      { key: 'ب', code: 'KeyF' },
      { isEditable: false, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: true, enabledSpaces: ['work'] }
    );
    if (disabledFinance?.kind !== 'cancel_chord') {
      throw new Error(`Expected disabled space chord to cancel, got ${JSON.stringify(disabledFinance)}`);
    }
  });

  check('? and Shift+/ open help, blocked in inputs/overlays/workouts', () => {
    const ok = matchGlobalShortcut(
      { key: '؟', code: 'Slash', shiftKey: true },
      { isEditable: false, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: false }
    );
    if (ok?.kind !== 'toggle_help') throw new Error('Expected toggle_help');

    const blockedInput = matchGlobalShortcut(
      { key: '?', code: 'Slash', shiftKey: true },
      { isEditable: true, hasBlockingOverlay: false, isWorkoutActive: false, chordArmed: false }
    );
    const blockedWorkout = matchGlobalShortcut(
      { key: 'g', code: 'KeyG' },
      { isEditable: false, hasBlockingOverlay: false, isWorkoutActive: true, chordArmed: false }
    );
    if (blockedInput !== null || blockedWorkout !== null) {
      throw new Error('Expected single-key shortcuts to be blocked when editable or workout active');
    }
  });

  check('bilingual fuzzy search matches Arabic normalized text and English aliases', () => {
    if (scoreBilingualMatch('خطط', ['الخطط والأهداف', 'Plans']) <= 0) {
      throw new Error('Expected Arabic prefix/article strip match');
    }
    if (scoreBilingualMatch('الاعمال', ['العمل والإنتاجية', 'Work']) < 0) {
      throw new Error('Unexpected negative score');
    }
    if (scoreBilingualMatch('finance', ['الماليات', 'Finance']) <= 0) {
      throw new Error('Expected English match');
    }
    if (scoreBilingualMatch('عباده', ['العبادات والقرآن', 'Worship']) <= 0) {
      throw new Error('Expected teh marbuta normalization match');
    }
  });

  check('resolveActiveShortcutSpace and isRouteEnabled behave cleanly', () => {
    if (resolveActiveShortcutSpace('/work/calendar') !== 'calendar') throw new Error('Expected calendar');
    if (resolveActiveShortcutSpace('/work') !== 'work') throw new Error('Expected work');
    if (resolveActiveShortcutSpace('/home/recipes') !== 'home') throw new Error('Expected home');
    const plansRoute = GLOBAL_GOTO_ROUTES.find((r) => r.key === 'P')!;
    if (!isRouteEnabled(plansRoute, ['plans']) || isRouteEnabled(plansRoute, ['work'])) {
      throw new Error('Unexpected isRouteEnabled result');
    }
  });

  return results;
}
