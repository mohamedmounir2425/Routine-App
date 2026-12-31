export type WorkShortcutAction =
  | 'toggle_help'
  | 'toggle_sidebar'
  | 'new_task'
  | 'quick_capture'
  | 'new_list'
  | 'new_space'
  | 'view_list'
  | 'view_board'
  | 'view_table'
  | 'view_calendar'
  | 'view_gantt'
  | 'view_dashboard'
  | 'scope_all'
  | 'scope_daily_plan'
  | 'toggle_active_task_daily_plan'
  | 'toggle_queue'
  | 'focus_search'
  | 'focus_sidebar_search'
  | 'toggle_me_mode'
  | 'toggle_completed'
  | 'clear_filters'
  | 'open_share'
  | 'trigger_sync'
  | 'toggle_theme'
  | 'toggle_dir'
  | 'toggle_focus_timer'
  | 'toggle_active_task_done'
  | 'minimize_window'
  | 'close_top_window'
  | 'close_all_windows'
  | 'cycle_window_prev'
  | 'cycle_window_next'
  | 'snap_left'
  | 'snap_right'
  | 'snap_up'
  | 'snap_down';

export interface WorkShortcutContext {
  isEditable: boolean;
  hasActiveWindow: boolean;
  hasOpenOverlay: boolean;
  shortcutsHelpOpen: boolean;
  openWindowCount: number;
}

export interface WorkShortcutItem {
  keys: string[];
  descriptionAr: string;
  descriptionEn: string;
  keywords?: string;
}

export interface WorkShortcutGroup {
  id: string;
  titleAr: string;
  titleEn: string;
  items: WorkShortcutItem[];
}

export const WORK_SHORTCUT_GROUPS: WorkShortcutGroup[] = [
  {
    id: 'navigation',
    titleAr: 'التنقل وطرق العرض',
    titleEn: 'Navigation & Views',
    items: [
      { keys: ['1'], descriptionAr: 'عرض القائمة (List)', descriptionEn: 'Switch to List view', keywords: 'list قائمة 1' },
      { keys: ['2'], descriptionAr: 'عرض اللوحة (Board)', descriptionEn: 'Switch to Board view', keywords: 'board kanban لوحة كانبان 2' },
      { keys: ['3'], descriptionAr: 'عرض الجدول (Table)', descriptionEn: 'Switch to Table view', keywords: 'table جدول 3' },
      { keys: ['4'], descriptionAr: 'عرض التقويم (Calendar)', descriptionEn: 'Switch to Calendar view', keywords: 'calendar تقويم 4' },
      { keys: ['5'], descriptionAr: 'المخطط الزمني (Gantt)', descriptionEn: 'Switch to Gantt view', keywords: 'gantt timeline مخطط زمني 5' },
      { keys: ['6'], descriptionAr: 'لوحة التحكم (Dashboard)', descriptionEn: 'Switch to Dashboard view', keywords: 'dashboard لوحة تحكم 6' },
      { keys: ['0'], descriptionAr: 'الانتقال إلى «كل المهام»', descriptionEn: 'Jump to All Tasks', keywords: 'all tasks كل المهام 0' },
      { keys: ['D'], descriptionAr: 'الانتقال إلى «قائمة اليوم»', descriptionEn: "Jump to Today's List", keywords: 'daily today lineup قائمة اليوم يومي d' },
      { keys: ['Q'], descriptionAr: 'إظهار / إخفاء ترتيب التنفيذ', descriptionEn: 'Toggle Execution Queue', keywords: 'queue ترتيب التنفيذ q' },
      { keys: ['Ctrl', '\\'], descriptionAr: 'إظهار / إخفاء الشريط الجانبي', descriptionEn: 'Toggle sidebar', keywords: 'sidebar شريط جانبي' },
    ],
  },
  {
    id: 'create_search',
    titleAr: 'الإنشاء والبحث والفلاتر',
    titleEn: 'Create, Search & Filters',
    items: [
      { keys: ['C'], descriptionAr: 'إنشاء مهمة جديدة', descriptionEn: 'Create new task', keywords: 'task مهمة جديد c' },
      { keys: ['Shift', 'N'], descriptionAr: 'التقاط سريع (التفاصيل أولاً)', descriptionEn: 'Quick capture (details first)', keywords: 'quick capture details brain dump تفاصيل التقاط سريع n' },
      { keys: ['Alt', 'T'], descriptionAr: 'إنشاء مهمة جديدة (متاح دائماً)', descriptionEn: 'Quick create task (anywhere)', keywords: 'task مهمة t' },
      { keys: ['Alt', 'L'], descriptionAr: 'إنشاء قائمة / مشروع جديد', descriptionEn: 'Create new List / Project', keywords: 'list project قائمة مشروع l' },
      { keys: ['Alt', 'Shift', 'N'], descriptionAr: 'إنشاء مساحة عمل جديدة', descriptionEn: 'Create new Space', keywords: 'space مساحة جديدة n' },
      { keys: ['/'], descriptionAr: 'التركيز على البحث في المهام', descriptionEn: 'Focus workspace search', keywords: 'search بحث /' },
      { keys: ['S'], descriptionAr: 'البحث داخل المساحات الجانبية', descriptionEn: 'Search sidebar tree', keywords: 'sidebar search بحث مساحات s' },
      { keys: ['M'], descriptionAr: 'تبديل وضع «مهامي فقط» (Me)', descriptionEn: 'Toggle Me Mode filter', keywords: 'me مهامي m' },
      { keys: ['H'], descriptionAr: 'إظهار / إخفاء المهام المكتملة', descriptionEn: 'Toggle completed tasks', keywords: 'completed مكتملة اخفاء h' },
      { keys: ['Alt', 'X'], descriptionAr: 'مسح جميع الفلاتر النشطة', descriptionEn: 'Clear active filters', keywords: 'clear filter مسح فلتر x' },
    ],
  },
  {
    id: 'windows_focus',
    titleAr: 'نوافذ المهام والتركيز',
    titleEn: 'Task Windows & Focus',
    items: [
      { keys: ['Esc'], descriptionAr: 'إغلاق النافذة النشطة أو إلغاء التحديد', descriptionEn: 'Close active window or clear selection', keywords: 'escape close اغلاق' },
      { keys: ['Alt', 'Shift', 'W'], descriptionAr: 'إغلاق جميع نوافذ المهام المفتوحة', descriptionEn: 'Close all open task windows', keywords: 'close all اغلاق الكل w' },
      { keys: ['Alt', 'M'], descriptionAr: 'تصغير النافذة النشطة للشريط السفلي', descriptionEn: 'Minimize active window', keywords: 'minimize تصغير m' },
      { keys: ['Alt', '['], descriptionAr: 'التبديل للنافذة السابقة', descriptionEn: 'Switch to previous window', keywords: 'prev window سابقة' },
      { keys: ['Alt', ']'], descriptionAr: 'التبديل للنافذة التالية', descriptionEn: 'Switch to next window', keywords: 'next window تالية' },
      { keys: ['Alt', '→'], descriptionAr: 'تثبيت يمين الشاشة / ربع أيمن / استعادة', descriptionEn: 'Snap right / quarter right / restore', keywords: 'snap right يمين' },
      { keys: ['Alt', '←'], descriptionAr: 'تثبيت يسار الشاشة / ربع أيسر / استعادة', descriptionEn: 'Snap left / quarter left / restore', keywords: 'snap left يسار' },
      { keys: ['Alt', '↑'], descriptionAr: 'ربع علوي أو تكبير ملء الشاشة', descriptionEn: 'Top quarter or maximize', keywords: 'snap up maximize تكبير' },
      { keys: ['Alt', '↓'], descriptionAr: 'ربع سفلي أو استعادة الحجم', descriptionEn: 'Bottom quarter or restore', keywords: 'snap down restore استعادة' },
      { keys: ['Alt', 'Enter'], descriptionAr: 'إكمال / إعادة فتح المهمة النشطة', descriptionEn: 'Toggle active task done', keywords: 'done complete اكمال enter' },
      { keys: ['Alt', 'D'], descriptionAr: 'إضافة / إزالة المهمة النشطة من قائمة اليوم', descriptionEn: "Toggle active task in Today's List", keywords: 'daily today lineup قائمة اليوم d' },
      { keys: ['Alt', 'P'], descriptionAr: 'تشغيل / إيقاف مؤقت التركيز', descriptionEn: 'Toggle focus timer', keywords: 'timer focus مؤقت تركيز p' },
    ],
  },
  {
    id: 'workspace_sync',
    titleAr: 'المساحة والمزامنة',
    titleEn: 'Workspace & Sync',
    items: [
      { keys: ['Ctrl', 'Z'], descriptionAr: 'التراجع عن آخر إجراء', descriptionEn: 'Undo last action', keywords: 'undo تراجع z' },
      { keys: ['Alt', 'S'], descriptionAr: 'فتح نافذة المشاركة والصلاحيات', descriptionEn: 'Open Sharing & Permissions', keywords: 'share مشاركة s' },
      { keys: ['Alt', 'R'], descriptionAr: 'تشغيل المزامنة الفورية مع السحابة', descriptionEn: 'Trigger cloud sync now', keywords: 'sync مزامنة تحديث r' },
      { keys: ['Alt', 'Shift', 'T'], descriptionAr: 'تبديل الوضع الفاتح / الداكن', descriptionEn: 'Toggle Light / Dark theme', keywords: 'theme داكن فاتح t' },
      { keys: ['Alt', 'Shift', 'D'], descriptionAr: 'تبديل اتجاه المساحة (RTL / LTR)', descriptionEn: 'Toggle RTL / LTR direction', keywords: 'rtl ltr اتجاه d' },
      { keys: ['Shift', '/'], descriptionAr: 'فتح أو إغلاق دليل الاختصارات', descriptionEn: 'Toggle shortcuts help', keywords: 'help shortcuts اختصارات ?' },
    ],
  },
];

type KeyEventLike = Pick<
  KeyboardEvent,
  'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
>;

export function matchWorkShortcut(
  e: KeyEventLike,
  ctx: WorkShortcutContext
): WorkShortcutAction | null {
  const { key, code, ctrlKey, metaKey, altKey, shiftKey } = e;
  const mod = ctrlKey || metaKey;

  // Always allow Ctrl/Cmd + \ (sidebar toggle)
  if (mod && !altKey && !shiftKey && (code === 'Backslash' || key === '\\')) {
    return 'toggle_sidebar';
  }

  // Quick Capture (Details First): Shift + N
  if (
    !mod &&
    !altKey &&
    shiftKey &&
    code === 'KeyN' &&
    !ctx.isEditable &&
    !ctx.hasOpenOverlay &&
    !ctx.shortcutsHelpOpen
  ) {
    return 'quick_capture';
  }

  // Help guide: Shift + / (also matches '?' or Arabic '؟'), even when a task window is open
  if (
    !mod &&
    !altKey &&
    !ctx.isEditable &&
    ((shiftKey && (code === 'Slash' || key === '?' || key === '؟')) ||
      key === '?' ||
      key === '؟')
  ) {
    return 'toggle_help';
  }

  // Escape: close topmost floating task window (when not editing / inside another overlay / help open)
  if (key === 'Escape' && !mod && !altKey) {
    if (ctx.isEditable || ctx.hasOpenOverlay || ctx.shortcutsHelpOpen) return null;
    return 'close_top_window';
  }

  // Alt + Shift shortcuts (work globally outside editable fields)
  if (altKey && shiftKey && !mod) {
    if (code === 'KeyW') {
      return ctx.openWindowCount > 0 ? 'close_all_windows' : null;
    }
    if (ctx.isEditable) return null;
    if (code === 'KeyT') return 'toggle_theme';
    if (code === 'KeyD') return 'toggle_dir';
    if (code === 'KeyN') return 'new_space';
    return null;
  }

  // Alt shortcuts (no Shift, no Ctrl/Meta)
  if (altKey && !shiftKey && !mod) {
    if (code === 'BracketLeft') return ctx.openWindowCount > 1 ? 'cycle_window_prev' : null;
    if (code === 'BracketRight') return ctx.openWindowCount > 1 ? 'cycle_window_next' : null;

    if (ctx.isEditable) return null;

    if (code === 'KeyT') return 'new_task';
    if (code === 'KeyL') return 'new_list';
    if (code === 'KeyX') return 'clear_filters';
    if (code === 'KeyS') return 'open_share';
    if (code === 'KeyR') return 'trigger_sync';
    if (code === 'KeyP') return 'toggle_focus_timer';

    if (ctx.hasActiveWindow) {
      if (code === 'KeyM') return 'minimize_window';
      if (code === 'KeyD') return 'toggle_active_task_daily_plan';
      if (code === 'Enter') return 'toggle_active_task_done';
      if (code === 'ArrowLeft') return 'snap_left';
      if (code === 'ArrowRight') return 'snap_right';
      if (code === 'ArrowUp') return 'snap_up';
      if (code === 'ArrowDown') return 'snap_down';
    }
    return null;
  }

  // Single-key shortcuts (strictly blocked while typing, inside overlays, help modal, or task windows)
  if (
    mod ||
    altKey ||
    shiftKey ||
    ctx.isEditable ||
    ctx.hasActiveWindow ||
    ctx.hasOpenOverlay ||
    ctx.shortcutsHelpOpen
  ) {
    return null;
  }

  switch (code) {
    case 'Digit1':
      return 'view_list';
    case 'Digit2':
      return 'view_board';
    case 'Digit3':
      return 'view_table';
    case 'Digit4':
      return 'view_calendar';
    case 'Digit5':
      return 'view_gantt';
    case 'Digit6':
      return 'view_dashboard';
    case 'Digit0':
      return 'scope_all';
    case 'KeyD':
      return 'scope_daily_plan';
    case 'KeyC':
      return 'new_task';
    case 'KeyQ':
      return 'toggle_queue';
    case 'KeyS':
      return 'focus_sidebar_search';
    case 'KeyM':
      return 'toggle_me_mode';
    case 'KeyH':
      return 'toggle_completed';
    case 'Slash':
      return 'focus_search';
    default:
      return null;
  }
}
