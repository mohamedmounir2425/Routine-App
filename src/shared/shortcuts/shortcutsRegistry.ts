export interface GoToChordRoute {
  key: string; // Uppercase display letter (e.g. 'T')
  code: string; // Physical KeyboardEvent.code (Arabic-layout safe)
  route: string;
  spaceId?: string; // Domain space ID for enabledSpaces gating (undefined = always available)
  labelAr: string;
  labelEn: string;
  keywords: string[];
}

export const GLOBAL_GOTO_ROUTES: readonly GoToChordRoute[] = [
  { key: 'T', code: 'KeyT', route: '/today', labelAr: 'اليوم', labelEn: 'Today', keywords: ['today', 'اليوم', 'يوم', 'home', 'الرئيسية', 'dashboard'] },
  { key: 'W', code: 'KeyW', route: '/work', spaceId: 'work', labelAr: 'العمل والإنتاجية', labelEn: 'Work', keywords: ['work', 'عمل', 'شغل', 'tasks', 'مهام', 'projects', 'مشاريع', 'clickup'] },
  { key: 'P', code: 'KeyP', route: '/plans', spaceId: 'plans', labelAr: 'الخطط والأهداف', labelEn: 'Plans & Goals', keywords: ['plans', 'goals', 'خطط', 'أهداف', 'طموحات', 'مراجعة', 'مكافآت'] },
  { key: 'H', code: 'KeyH', route: '/home', spaceId: 'home', labelAr: 'المنزل والأسرة', labelEn: 'Home & Family', keywords: ['home', 'منزل', 'بيت', 'طبخ', 'مشتريات', 'خزين', 'وصفات', 'recipes'] },
  { key: 'R', code: 'KeyR', route: '/worship', spaceId: 'worship', labelAr: 'العبادات والقرآن', labelEn: 'Worship', keywords: ['worship', 'عبادة', 'عبادات', 'قرآن', 'صلاة', 'أذكار', 'تسبيح', 'quran', 'azkar'] },
  { key: 'F', code: 'KeyF', route: '/finance', spaceId: 'finance', labelAr: 'الماليات', labelEn: 'Finance', keywords: ['finance', 'money', 'مال', 'مالية', 'مصروفات', 'ميزانية', 'ادخار', 'خزائن', 'budget'] },
  { key: 'E', code: 'KeyE', route: '/health', spaceId: 'health', labelAr: 'الصحة والتمارين', labelEn: 'Health', keywords: ['health', 'fitness', 'workout', 'صحة', 'تمرين', 'تمارين', 'رياضة', 'تغذية', 'ظهر'] },
  { key: 'M', code: 'KeyM', route: '/marsa', spaceId: 'marsa', labelAr: 'مِرسى', labelEn: 'Marsa', keywords: ['marsa', 'مرسى', 'راحة', 'سكينة', 'هدوء', 'استراحة', 'rest'] },
  { key: 'C', code: 'KeyC', route: '/calendar', labelAr: 'التقويم الشامل', labelEn: 'Calendar', keywords: ['calendar', 'تقويم', 'جدول', 'مواعيد', 'schedule'] },
  { key: 'S', code: 'KeyS', route: '/settings', labelAr: 'الإعدادات', labelEn: 'Settings', keywords: ['settings', 'prefs', 'إعدادات', 'تخصيص', 'نسخة', 'backup', 'theme'] },
] as const;

export const CHORD_WINDOW_MS = 900;

export interface ShortcutCheatItem {
  keys: string[];
  labelAr: string;
  labelEn: string;
}

export interface SpaceShortcutsGroup {
  id: 'today' | 'work' | 'home' | 'calendar' | 'global';
  titleAr: string;
  titleEn: string;
  items: ShortcutCheatItem[];
}

export const GLOBAL_COMMAND_SHORTCUTS: ShortcutCheatItem[] = [
  { keys: ['Ctrl', 'K'], labelAr: 'فتح لوحة الأوامر والبحث السريع', labelEn: 'Open Global Command Palette' },
  { keys: ['Alt', 'N'], labelAr: 'فتح / إغلاق المفكرة السريعة', labelEn: 'Toggle Quick Notes' },
  { keys: ['Alt', 'Shift', '↑↓←→'], labelAr: 'تثبيت وتقسيم نافذة المفكرة السريعة', labelEn: 'Snap / resize Quick Notes window' },
  { keys: ['?'], labelAr: 'عرض نافذة اختصارات لوحة المفاتيح', labelEn: 'Show Keyboard Shortcuts Cheat-Sheet' },
  { keys: ['Esc'], labelAr: 'إغلاق النافذة أو إلغاء الاختصار', labelEn: 'Close active overlay / cancel chord' },
];

export const CONTEXTUAL_SPACE_SHORTCUTS: Record<'today' | 'work' | 'home' | 'calendar', SpaceShortcutsGroup> = {
  today: {
    id: 'today',
    titleAr: 'اختصارات صفحة اليوم',
    titleEn: 'Today Shortcuts',
    items: [
      { keys: ['Ctrl', 'K'], labelAr: 'إضافة سريعة أو تفعيل الطاقة القليلة أو فصلة راحة', labelEn: 'Quick Add, Low-Energy mode, or Rest Break' },
      { keys: ['G', 'P'], labelAr: 'الانتقال السريع لمساحة الخطط والمراجعة الأسبوعية', labelEn: 'Jump to Plans & Weekly Review' },
      { keys: ['G', 'W'], labelAr: 'الانتقال السريع لمساحة العمل', labelEn: 'Jump to Work Space' },
    ],
  },
  work: {
    id: 'work',
    titleAr: 'اختصارات مساحة العمل',
    titleEn: 'Work Space Shortcuts',
    items: [
      { keys: ['1–6', '0'], labelAr: 'التبديل بين العروض (قائمة، جدول، لوحة، تقويم، جانت، كل المهام)', labelEn: 'Switch views (List, Table, Board, Calendar, Gantt, All)' },
      { keys: ['C'], labelAr: 'إنشاء مهمة جديدة', labelEn: 'New task' },
      { keys: ['Shift', 'N'], labelAr: 'التقاط سريع (Quick Capture)', labelEn: 'Quick capture' },
      { keys: ['Q'], labelAr: 'فتح طابور التنفيذ', labelEn: 'Toggle Execution Queue' },
      { keys: ['Ctrl', '\\'], labelAr: 'إظهار / إخفاء القائمة الجانبية', labelEn: 'Toggle sidebar' },
      { keys: ['Ctrl', 'Z'], labelAr: 'تراجع عن آخر تعديل', labelEn: 'Undo last change' },
      { keys: ['/', 'S'], labelAr: 'البحث داخل مساحة العمل', labelEn: 'Search workspace' },
    ],
  },
  home: {
    id: 'home',
    titleAr: 'اختصارات مساحة المنزل',
    titleEn: 'Home Space Shortcuts',
    items: [
      { keys: ['Ctrl', 'Shift', 'K'], labelAr: 'بحث المنزل (أكلات، خزين، مشتريات)', labelEn: 'Home Spotlight (Recipes, Pantry, Shopping)' },
      { keys: ['/'], labelAr: 'تركيز خانة البحث', labelEn: 'Focus search input' },
      { keys: ['N'], labelAr: 'إضافة عنصر / وصفة جديدة', labelEn: 'Add new item / recipe' },
      { keys: ['[', ']'], labelAr: 'التنقل بين الأكلات والخزين', labelEn: 'Switch between Recipes & Inventory' },
    ],
  },
  calendar: {
    id: 'calendar',
    titleAr: 'اختصارات التقويم وجانت',
    titleEn: 'Calendar & Gantt Shortcuts',
    items: [
      { keys: ['T'], labelAr: 'الانتقال لليوم الحالي', labelEn: 'Jump to Today' },
      { keys: ['F'], labelAr: 'ملاءمة الجدول الزمني (Gantt)', labelEn: 'Auto-fit Gantt timeline' },
      { keys: ['[', ']'], labelAr: 'الشهر السابق / التالي', labelEn: 'Previous / Next month' },
      { keys: ['Space'], labelAr: 'تحريك الجدول الزمني باليد (Gantt)', labelEn: 'Hold to pan Gantt timeline' },
    ],
  },
};

export const WORK_CONTEXTUAL_SHORTCUT_GROUPS: SpaceShortcutsGroup[] = [
  {
    id: 'work',
    titleAr: 'مساحة العمل — التنقل والعروض',
    titleEn: 'Work — Navigation & Views',
    items: [
      { keys: ['1–6'], labelAr: 'التبديل بين العروض (قائمة، لوحة، جدول، تقويم، جانت، لوحة تحكم)', labelEn: 'Switch views (List, Board, Table, Calendar, Gantt, Dashboard)' },
      { keys: ['0'], labelAr: 'الانتقال إلى «كل المهام»', labelEn: 'Jump to All Tasks' },
      { keys: ['D'], labelAr: 'الانتقال إلى «قائمة اليوم»', labelEn: "Jump to Today's List" },
      { keys: ['Q'], labelAr: 'إظهار / إخفاء ترتيب التنفيذ', labelEn: 'Toggle Execution Queue' },
      { keys: ['Ctrl', '\\'], labelAr: 'إظهار / إخفاء الشريط الجانبي', labelEn: 'Toggle sidebar' },
    ],
  },
  {
    id: 'work',
    titleAr: 'مساحة العمل — الإنشاء والبحث والفلاتر',
    titleEn: 'Work — Create, Search & Filters',
    items: [
      { keys: ['C'], labelAr: 'إنشاء مهمة جديدة', labelEn: 'Create new task' },
      { keys: ['Shift', 'N'], labelAr: 'التقاط سريع — التفاصيل أولاً', labelEn: 'Quick capture (details first)' },
      { keys: ['Alt', 'T'], labelAr: 'إنشاء مهمة جديدة — متاح دائماً', labelEn: 'New task (anywhere)' },
      { keys: ['Alt', 'L'], labelAr: 'إنشاء قائمة / مشروع جديد', labelEn: 'Create new List / Project' },
      { keys: ['Alt', 'Shift', 'N'], labelAr: 'إنشاء مساحة عمل جديدة', labelEn: 'Create new Space' },
      { keys: ['/'], labelAr: 'البحث في المهام', labelEn: 'Search tasks' },
      { keys: ['S'], labelAr: 'البحث في المساحات الجانبية', labelEn: 'Search sidebar tree' },
      { keys: ['M'], labelAr: 'تبديل «مهامي فقط»', labelEn: 'Toggle Me Mode' },
      { keys: ['H'], labelAr: 'إظهار / إخفاء المهام المكتملة', labelEn: 'Toggle completed tasks' },
      { keys: ['Alt', 'X'], labelAr: 'مسح جميع الفلاتر النشطة', labelEn: 'Clear active filters' },
    ],
  },
  {
    id: 'work',
    titleAr: 'مساحة العمل — نوافذ المهام والتركيز',
    titleEn: 'Work — Task Windows & Focus',
    items: [
      { keys: ['Alt', '↑↓←→'], labelAr: 'تثبيت وتقسيم نافذة المهمة (نصف / ربع / ملء الشاشة)', labelEn: 'Snap & resize task window (half / quarter / full)' },
      { keys: ['Alt', 'D'], labelAr: 'إضافة / إزالة المهمة النشطة من «قائمة اليوم»', labelEn: "Toggle active task in Today's List" },
      { keys: ['Alt', 'Enter'], labelAr: 'إكمال / إعادة فتح المهمة النشطة', labelEn: 'Toggle active task done' },
      { keys: ['Alt', 'P'], labelAr: 'تشغيل / إيقاف مؤقت التركيز', labelEn: 'Toggle focus timer' },
      { keys: ['Alt', 'M'], labelAr: 'تصغير النافذة النشطة للشريط السفلي', labelEn: 'Minimize active window' },
      { keys: ['Alt', '['], labelAr: 'التبديل للنافذة السابقة', labelEn: 'Switch to previous window' },
      { keys: ['Alt', ']'], labelAr: 'التبديل للنافذة التالية', labelEn: 'Switch to next window' },
      { keys: ['Alt', 'Shift', 'W'], labelAr: 'إغلاق جميع نوافذ المهام المفتوحة', labelEn: 'Close all open task windows' },
    ],
  },
  {
    id: 'work',
    titleAr: 'مساحة العمل — الإجراءات والمزامنة',
    titleEn: 'Work — Actions & Sync',
    items: [
      { keys: ['Ctrl', 'Z'], labelAr: 'التراجع عن آخر تعديل', labelEn: 'Undo last change' },
      { keys: ['Alt', 'S'], labelAr: 'فتح نافذة المشاركة والصلاحيات', labelEn: 'Open Sharing & Permissions' },
      { keys: ['Alt', 'R'], labelAr: 'تشغيل المزامنة الفورية مع السحابة', labelEn: 'Trigger cloud sync now' },
      { keys: ['Alt', 'Shift', 'T'], labelAr: 'تبديل الوضع الفاتح / الداكن', labelEn: 'Toggle Light / Dark theme' },
      { keys: ['Alt', 'Shift', 'D'], labelAr: 'تبديل اتجاه المساحة RTL / LTR', labelEn: 'Toggle RTL / LTR direction' },
    ],
  },
];

export function getContextualShortcutGroups(
  space: 'today' | 'work' | 'home' | 'calendar' | null
): SpaceShortcutsGroup[] {
  if (!space) return [];
  if (space === 'work') return WORK_CONTEXTUAL_SHORTCUT_GROUPS;
  return [CONTEXTUAL_SPACE_SHORTCUTS[space]];
}

export function resolveActiveShortcutSpace(pathname: string): 'today' | 'work' | 'home' | 'calendar' | null {
  if (pathname.startsWith('/work/calendar') || pathname.startsWith('/work/gantt') || pathname.startsWith('/calendar')) {
    return 'calendar';
  }
  if (pathname.startsWith('/work')) return 'work';
  if (pathname.startsWith('/home')) return 'home';
  if (pathname.startsWith('/today') || pathname === '/') return 'today';
  return null;
}

export function isRouteEnabled(route: GoToChordRoute, enabledSpaces?: string[]): boolean {
  if (!route.spaceId) return true;
  if (!Array.isArray(enabledSpaces) || enabledSpaces.length === 0) return true;
  return enabledSpaces.includes(route.spaceId);
}
