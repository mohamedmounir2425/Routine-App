import { matchWorkShortcut } from './workShortcuts';

const baseEvent = {
  key: '',
  code: '',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
};

const idleCtx = {
  isEditable: false,
  hasActiveWindow: false,
  hasOpenOverlay: false,
  shortcutsHelpOpen: false,
  openWindowCount: 0,
};

export function runWorkShortcutsTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Shift + / works on English '?', Arabic '؟', and Slash code, even with open task window
  check(
    'workShortcuts: Shift+/ opens and toggles help even with an active task window',
    matchWorkShortcut({ ...baseEvent, shiftKey: true, code: 'Slash', key: '?' }, { ...idleCtx, hasActiveWindow: true }) === 'toggle_help' &&
      matchWorkShortcut({ ...baseEvent, shiftKey: true, code: 'Slash', key: '؟' }, { ...idleCtx, shortcutsHelpOpen: true }) === 'toggle_help' &&
      matchWorkShortcut({ ...baseEvent, shiftKey: true, code: 'Slash', key: '?' }, { ...idleCtx, isEditable: true }) === null
  );

  // Navigation & view switches (1-6, 0, Q)
  check(
    'workShortcuts: single-key navigation switches views, All Tasks, and Execution Queue',
    matchWorkShortcut({ ...baseEvent, code: 'Digit1' }, idleCtx) === 'view_list' &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit2' }, idleCtx) === 'view_board' &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit3' }, idleCtx) === 'view_table' &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit4' }, idleCtx) === 'view_calendar' &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit5' }, idleCtx) === 'view_gantt' &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit6' }, idleCtx) === 'view_dashboard' &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit0' }, idleCtx) === 'scope_all' &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyD' }, idleCtx) === 'scope_daily_plan' &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyQ' }, idleCtx) === 'toggle_queue'
  );

  // Create, search & filter single keys work via e.code and pause when typing or window open
  check(
    'workShortcuts: single-key create/search/filter shortcuts pause when typing or window is open',
    matchWorkShortcut({ ...baseEvent, code: 'KeyC' }, idleCtx) === 'new_task' &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyS' }, idleCtx) === 'focus_sidebar_search' &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyM' }, idleCtx) === 'toggle_me_mode' &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyH' }, idleCtx) === 'toggle_completed' &&
      matchWorkShortcut({ ...baseEvent, code: 'Slash' }, idleCtx) === 'focus_search' &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyC' }, { ...idleCtx, isEditable: true }) === null &&
      matchWorkShortcut({ ...baseEvent, code: 'Digit2' }, { ...idleCtx, hasActiveWindow: true }) === null &&
      matchWorkShortcut({ ...baseEvent, code: 'KeyM' }, { ...idleCtx, hasOpenOverlay: true }) === null
  );

  // Alt & Alt+Shift shortcuts work across workspace and active floating windows
  check(
    'workShortcuts: Alt and Alt+Shift shortcuts trigger creation, sync, theme, dir, focus, and window snap',
    matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyT' }, idleCtx) === 'new_task' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyL' }, idleCtx) === 'new_list' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, shiftKey: true, code: 'KeyN' }, idleCtx) === 'new_space' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyX' }, idleCtx) === 'clear_filters' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyS' }, idleCtx) === 'open_share' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyR' }, idleCtx) === 'trigger_sync' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyP' }, idleCtx) === 'toggle_focus_timer' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, shiftKey: true, code: 'KeyT' }, idleCtx) === 'toggle_theme' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, shiftKey: true, code: 'KeyD' }, idleCtx) === 'toggle_dir' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyM' }, { ...idleCtx, hasActiveWindow: true }) === 'minimize_window' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'Enter' }, { ...idleCtx, hasActiveWindow: true }) === 'toggle_active_task_done' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'KeyD' }, { ...idleCtx, hasActiveWindow: true }) === 'toggle_active_task_daily_plan' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'ArrowRight' }, { ...idleCtx, hasActiveWindow: true }) === 'snap_right' &&
      matchWorkShortcut({ ...baseEvent, altKey: true, code: 'ArrowLeft' }, idleCtx) === null
  );

  return results;
}
