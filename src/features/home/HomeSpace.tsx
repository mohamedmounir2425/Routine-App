import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { Dropdown, Tooltip, type MenuProps } from 'antd';
import {
  Archive,
  ArrowRight,
  ChefHat,
  FolderKanban,
  House,
  ListChecks,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Repeat,
  Search,
  ShoppingBasket,
  Users,
  Wrench,
} from 'lucide-react';
import { db } from '../../db/database';
import { getLocalDateString } from '../../utils/dateUtils';
import { inventoryFlags } from './inventory/inventoryModel';
import { deriveShoppingState } from './shopping/shoppingModel';
import { HomeOverview } from './HomeOverview';
import { HomeTasksView } from './tasks/HomeTasksView';
import { HomeProjectsView } from './projects/HomeProjectsView';
import { HomeRoutinesView } from './routines/HomeRoutinesView';
import { HomeMaintenanceView } from './maintenance/HomeMaintenanceView';
import { HomeUIProvider, useHomePalette } from './HomeUIProvider';
import { HomeCommandPalette } from './HomeCommandPalette';
import { SharedContextBar } from './sharing/SharedContextBar';
import { SharedHomeProvider } from './sharing/SharedHomeContext';
import './home.css';

const RecipeLibrary = lazy(() => import('./recipes/RecipeLibrary').then(m => ({ default: m.RecipeLibrary })));
const InventoryLibrary = lazy(() => import('./inventory/InventoryLibrary').then(m => ({ default: m.InventoryLibrary })));
const ShoppingView = lazy(() => import('./shopping/ShoppingView').then(m => ({ default: m.ShoppingView })));
const HomeSharingView = lazy(() => import('./sharing/HomeSharingView').then(m => ({ default: m.HomeSharingView })));

const COLLAPSE_KEY = 'home_sidebar_collapsed_v1';

interface NavEntry {
  to: string;
  label: string;
  short?: string;
  icon: ReactNode;
  accent: string;
  match: (pathname: string) => boolean;
  badgeKey?: 'inventory' | 'shopping';
}

const PRIMARY_NAV: NavEntry[] = [
  {
    to: '/home',
    label: 'الرئيسية',
    short: 'الرئيسية',
    icon: <House size={18} />,
    accent: 'bg-teal-500/12 text-teal-600 dark:text-teal-300',
    match: p => p === '/home' || p === '/home/',
  },
  {
    to: '/home/recipes',
    label: 'أكلات البيت',
    short: 'الأكلات',
    icon: <ChefHat size={18} />,
    accent: 'bg-orange-500/12 text-orange-600 dark:text-orange-300',
    match: p => p.startsWith('/home/recipes'),
  },
  {
    to: '/home/inventory',
    label: 'خزين البيت',
    short: 'الخزين',
    icon: <Archive size={18} />,
    accent: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
    match: p => p.startsWith('/home/inventory'),
    badgeKey: 'inventory',
  },
  {
    to: '/home/shopping',
    label: 'المشتريات',
    short: 'المشتريات',
    icon: <ShoppingBasket size={18} />,
    accent: 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
    match: p => p.startsWith('/home/shopping'),
    badgeKey: 'shopping',
  },
];

const MANAGEMENT_NAV: NavEntry[] = [
  {
    to: '/home/tasks',
    label: 'المهام',
    icon: <ListChecks size={17} />,
    accent: 'bg-sky-500/12 text-sky-600 dark:text-sky-300',
    match: p => p.startsWith('/home/tasks'),
  },
  {
    to: '/home/routines',
    label: 'الروتين المنزلي',
    icon: <Repeat size={17} />,
    accent: 'bg-violet-500/12 text-violet-600 dark:text-violet-300',
    match: p => p.startsWith('/home/routines'),
  },
  {
    to: '/home/maintenance',
    label: 'الصيانة',
    icon: <Wrench size={17} />,
    accent: 'bg-amber-500/12 text-amber-600 dark:text-amber-300',
    match: p => p.startsWith('/home/maintenance'),
  },
  {
    to: '/home/projects',
    label: 'مشاريع المنزل',
    icon: <FolderKanban size={17} />,
    accent: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300',
    match: p => p.startsWith('/home/projects'),
  },
  {
    to: '/home/sharing',
    label: 'المشاركة والصلاحيات',
    icon: <Users size={17} />,
    accent: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
    match: p => p.startsWith('/home/sharing'),
  },
];

function getPageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname === '/home' || pathname === '/home/') {
    const h = new Date().getHours();
    const hi = h < 5 ? 'مساء هادئ' : h < 12 ? 'صباح الخير' : h < 17 ? 'نهارك سعيد' : 'مساء الخير';
    const dateStr = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
    return { title: hi, subtitle: dateStr };
  }
  if (pathname.startsWith('/home/recipes')) return { title: 'أكلات البيت', subtitle: 'مكتبة الوصفات ووجبات الأسرة' };
  if (pathname.startsWith('/home/inventory')) return { title: 'خزين البيت', subtitle: 'إدارة المخزون والصلاحيات والجرد' };
  if (pathname.startsWith('/home/shopping')) return { title: 'المشتريات', subtitle: 'قائمة النواقص والاستلام للخزين' };
  if (pathname.startsWith('/home/tasks')) return { title: 'المهام المنزلية', subtitle: 'الأعمال اليومية والطلبات' };
  if (pathname.startsWith('/home/routines')) return { title: 'الروتين المنزلي', subtitle: 'العادات والأعمال الدورية للبيت' };
  if (pathname.startsWith('/home/maintenance')) return { title: 'الصيانة', subtitle: 'متابعة صيانة الأجهزة والمنزل' };
  if (pathname.startsWith('/home/projects')) return { title: 'مشاريع المنزل', subtitle: 'تنظيم وتطوير البيت' };
  if (pathname.startsWith('/home/sharing')) return { title: 'المشاركة والصلاحيات', subtitle: 'مشاركة المنزل والمهام مع الأسرة والأصدقاء بحماية RLS' };
  return { title: 'المنزل والأسرة', subtitle: '' };
}

function HomeSpaceShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { palette, togglePalette } = useHomePalette();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [badges, setBadges] = useState({ inventory: 0, shopping: 0 });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  // Live sidebar badges (urgent inventory alerts + open shopping items)
  useEffect(() => {
    const today = getLocalDateString();
    const sub = liveQuery(async () => {
      const [inv, shop] = await Promise.all([
        db.inventoryItems.toArray(),
        db.shoppingItems.toArray(),
      ]);
      const invAlerts = inv.filter(i => {
        const f = inventoryFlags(i, today);
        return f.expired || f.expiring || f.out;
      }).length;
      const openShop = shop.filter(i => {
        if (i.archivedAt) return false;
        const st = deriveShoppingState(i);
        return st === 'needed' || st === 'partially_bought';
      }).length;
      return { inventory: invAlerts, shopping: openShop };
    }).subscribe({
      next: setBadges,
    });
    return () => sub.unsubscribe();
  }, []);

  // Global Ctrl+K shortcut inside Home space
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) {
        e.preventDefault();
        setCmdOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const quickAddMenu: MenuProps = {
    items: [
      {
        key: 'shop',
        icon: <ShoppingBasket size={16} className="text-rose-500" />,
        label: 'صنف للمشتريات',
        onClick: () => navigate('/home/shopping'),
      },
      {
        key: 'recipe',
        icon: <ChefHat size={16} className="text-orange-500" />,
        label: 'وصفة جديدة',
        onClick: () => navigate('/home/recipes?new=1'),
      },
      {
        key: 'inv',
        icon: <Archive size={16} className="text-emerald-500" />,
        label: 'صنف للخزين',
        onClick: () => navigate('/home/inventory?new=1'),
      },
      { type: 'divider' },
      {
        key: 'task',
        icon: <ListChecks size={16} className="text-sky-500" />,
        label: 'مهمة منزلية',
        onClick: () => navigate('/home/tasks'),
      },
    ],
  };

  const managementMenu: MenuProps = {
    items: MANAGEMENT_NAV.map(item => ({
      key: item.to,
      icon: item.icon,
      label: item.label,
      onClick: () => navigate(item.to),
    })),
  };

  const isManagement = MANAGEMENT_NAV.some(i => i.match(pathname));
  const pageMeta = getPageMeta(pathname);

  const renderSideLink = (item: NavEntry) => {
    const active = item.match(pathname);
    const count = item.badgeKey ? badges[item.badgeKey] : 0;
    const content = (
      <Link
        key={item.to}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        className={`group relative flex h-10 items-center gap-2.5 rounded-xl px-2 text-sm font-semibold no-underline transition-all ${
          collapsed ? 'justify-center px-0' : ''
        } ${
          active
            ? 'bg-home-selection text-home-selection-text'
            : 'text-home-muted hover:bg-home-raised hover:text-home-text'
        }`}
      >
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-lg transition-transform group-hover:scale-105 ${
            active ? 'bg-home-accent/15 text-home-accent' : item.accent
          }`}
        >
          {item.icon}
        </span>
        {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
        {count > 0 && (
          <span
            className={`grid place-items-center rounded-full bg-rose-500 font-bold text-white ${
              collapsed
                ? 'absolute top-1 left-1.5 h-4 min-w-4 px-1 text-[9px]'
                : 'h-5 min-w-5 px-1.5 text-[11px]'
            }`}
          >
            {count}
          </span>
        )}
      </Link>
    );
    return collapsed ? (
      <Tooltip key={item.to} title={item.label} placement="left">
        {content}
      </Tooltip>
    ) : (
      content
    );
  };

  return (
    <div
      className="home-space home-theme min-w-0 overflow-clip rounded-[24px] border border-home-border bg-home-bg shadow-xs max-[600px]:rounded-[18px]"
      dir="rtl"
    >
      <div
        className={`grid min-h-[78vh] transition-[grid-template-columns] duration-200 ${
          collapsed
            ? 'md:grid-cols-[72px_minmax(0,1fr)]'
            : 'md:grid-cols-[232px_minmax(0,1fr)]'
        } grid-cols-1`}
      >
        {/* ================= DESKTOP COLLAPSIBLE SIDEBAR ================= */}
        <aside
          aria-label="التنقل داخل المنزل والأسرة"
          className="hidden flex-col border-e border-home-border bg-home-panel p-3 md:flex"
        >
          {/* Brand & Collapse toggle */}
          <div className={`mb-3 flex items-center gap-2 ${collapsed ? 'flex-col' : 'justify-between'}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <Tooltip title="العودة إلى المساحات" placement="left">
                <Link
                  to="/spaces"
                  aria-label="العودة إلى المساحات"
                  className="grid size-9 shrink-0 place-items-center rounded-xl bg-home-button text-home-button-text shadow-xs transition-transform hover:scale-105"
                >
                  <House size={18} />
                </Link>
              </Tooltip>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-extrabold text-home-text leading-tight">
                    المنزل والأسرة
                  </div>
                  <Link
                    to="/spaces"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-home-muted no-underline hover:text-home-accent"
                  >
                    <ArrowRight size={11} /> كل المساحات
                  </Link>
                </div>
              )}
            </div>
            <Tooltip title={collapsed ? 'توسيع القائمة' : 'طي القائمة'} placement="left">
              <button
                type="button"
                onClick={() => setCollapsed(v => !v)}
                aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-home-muted transition-colors hover:bg-home-raised hover:text-home-text"
              >
                {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
              </button>
            </Tooltip>
          </div>

          {/* Primary Quick Add Button */}
          <Dropdown menu={quickAddMenu} trigger={['click']} placement="bottomLeft">
            <button
              type="button"
              className={`mb-4 flex h-10 items-center justify-center gap-2 rounded-xl bg-home-button font-bold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover ${
                collapsed ? 'mx-auto w-10 px-0' : 'w-full px-3 text-sm'
              }`}
              aria-label="إضافة سريعة"
            >
              <Plus size={18} />
              {!collapsed && <span>إضافة سريعة</span>}
            </button>
          </Dropdown>

          {/* Main Navigation */}
          <nav className="flex flex-col gap-1" aria-label="الأقسام الأساسية">
            {PRIMARY_NAV.map(renderSideLink)}
          </nav>

          {/* Divider + Management Navigation */}
          <div className="my-3 border-t border-home-border" />
          {!collapsed && (
            <div className="mb-1.5 px-2 text-[11px] font-bold text-home-muted">إدارة المنزل</div>
          )}
          <nav className="flex flex-col gap-1" aria-label="أقسام إدارة المنزل">
            {MANAGEMENT_NAV.map(renderSideLink)}
          </nav>

          {/* Sidebar Footer: Palette toggle */}
          <div className="mt-auto border-t border-home-border pt-3">
            <Tooltip
              title={palette === 'fresh' ? 'التبديل للثيم الدافئ (الاحتياطي)' : 'التبديل للثيم العصري'}
              placement="left"
            >
              <button
                type="button"
                onClick={togglePalette}
                className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2 text-xs font-semibold text-home-muted transition-colors hover:bg-home-raised hover:text-home-text ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
              >
                <Palette size={16} className="shrink-0 text-home-accent" />
                {!collapsed && (
                  <span className="truncate">
                    {palette === 'fresh' ? 'الألوان: عصري' : 'الألوان: دافئ'}
                  </span>
                )}
              </button>
            </Tooltip>
          </div>
        </aside>

        {/* ================= MAIN CONTENT AREA ================= */}
        <div className="flex min-w-0 flex-col bg-home-bg">
          {/* Clean Top Bar */}
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-home-border/80 bg-home-bg/90 px-5 py-3 backdrop-blur-md max-[600px]:px-3 max-[600px]:py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                to="/spaces"
                aria-label="العودة إلى المساحات"
                className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-panel text-home-muted hover:text-home-text md:hidden"
              >
                <ArrowRight size={17} />
              </Link>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold text-home-text sm:text-xl">
                  {pageMeta.title}
                </h1>
                {pageMeta.subtitle && (
                  <p className="truncate text-xs text-home-muted">{pageMeta.subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Unified Command Search Trigger */}
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="بحث شامل في المنزل"
                className="flex h-9 items-center gap-2 rounded-xl border border-home-border bg-home-panel px-2.5 text-xs font-medium text-home-muted transition-colors hover:border-home-accent hover:text-home-text sm:min-w-[210px] sm:px-3"
              >
                <Search size={15} className="shrink-0" />
                <span className="hidden flex-1 text-start sm:inline">بحث سريع في البيت…</span>
                <kbd className="hidden rounded border border-home-border bg-home-raised px-1.5 py-0.5 text-[10px] font-semibold sm:inline-block">
                  Ctrl K
                </kbd>
              </button>

              {/* Mobile: Management Dropdown & Palette toggle */}
              <div className="flex items-center gap-1.5 md:hidden">
                <Dropdown menu={managementMenu} trigger={['click']} placement="bottomLeft">
                  <button
                    type="button"
                    aria-label="إدارة المنزل"
                    className={`grid size-9 place-items-center rounded-xl border transition-colors ${
                      isManagement
                        ? 'border-home-accent bg-home-selection text-home-selection-text'
                        : 'border-home-border bg-home-panel text-home-muted'
                    }`}
                  >
                    <ListChecks size={17} />
                  </button>
                </Dropdown>
                <button
                  type="button"
                  onClick={togglePalette}
                  aria-label="تبديل نظام الألوان"
                  className="grid size-9 place-items-center rounded-xl border border-home-border bg-home-panel text-home-accent"
                >
                  <Palette size={16} />
                </button>
              </div>
            </div>
          </header>

          {/* Sub-nav chips on Mobile when inside Management pages */}
          {isManagement && (
            <nav
              aria-label="أقسام إدارة المنزل"
              className="flex gap-1.5 overflow-x-auto border-b border-home-border bg-home-panel/60 px-3 py-2 [scrollbar-width:none] md:hidden"
            >
              {MANAGEMENT_NAV.map(item => {
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold no-underline ${
                      active
                        ? 'border-home-accent bg-home-selection text-home-selection-text'
                        : 'border-home-border bg-home-panel text-home-muted'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          {/* Routed Page Content */}
          <div className="flex-1 px-5 pt-5 pb-24 md:px-6 md:pb-8 max-[600px]:px-3 max-[600px]:pt-4">
            <SharedContextBar />
            <Routes>
              <Route index element={<HomeOverview />} />
              <Route path="tasks" element={<HomeTasksView />} />
              <Route
                path="shopping"
                element={
                  <Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل قائمة المشتريات…</p>}>
                    <ShoppingView />
                  </Suspense>
                }
              />
              <Route path="projects" element={<HomeProjectsView />} />
              <Route path="routines" element={<HomeRoutinesView />} />
              <Route path="maintenance" element={<HomeMaintenanceView />} />
              <Route
                path="recipes"
                element={
                  <Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل أكلات البيت…</p>}>
                    <RecipeLibrary />
                  </Suspense>
                }
              />
              <Route
                path="inventory"
                element={
                  <Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل خزين البيت…</p>}>
                    <InventoryLibrary />
                  </Suspense>
                }
              />
              <Route
                path="sharing"
                element={
                  <Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل إعدادات المشاركة…</p>}>
                    <HomeSharingView />
                  </Suspense>
                }
              />
              <Route path="kitchen" element={<Navigate to="/home/recipes" replace />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </div>
        </div>
      </div>

      {/* ================= MOBILE BOTTOM NAVIGATION WITH CENTER + ================= */}
      <nav
        aria-label="التنقل السريع للمنزل"
        className="home-theme fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center border-t border-home-border bg-home-panel/95 px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur-md md:hidden"
      >
        {PRIMARY_NAV.slice(0, 2).map(item => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-bold no-underline ${
                active ? 'text-home-accent' : 'text-home-muted'
              }`}
            >
              <span className={`grid h-7 w-11 place-items-center rounded-full ${active ? 'bg-home-selection' : ''}`}>
                {item.icon}
              </span>
              <span>{item.short}</span>
            </Link>
          );
        })}

        <div className="flex justify-center">
          <Dropdown menu={quickAddMenu} trigger={['click']} placement="top">
            <button
              type="button"
              aria-label="إضافة سريعة"
              className="grid size-12 -translate-y-2 place-items-center rounded-2xl bg-home-button text-home-button-text shadow-md transition-transform active:scale-95"
            >
              <Plus size={22} />
            </button>
          </Dropdown>
        </div>

        {PRIMARY_NAV.slice(2, 4).map(item => {
          const active = item.match(pathname);
          const count = item.badgeKey ? badges[item.badgeKey] : 0;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-bold no-underline ${
                active ? 'text-home-accent' : 'text-home-muted'
              }`}
            >
              <span className={`grid h-7 w-11 place-items-center rounded-full ${active ? 'bg-home-selection' : ''}`}>
                {item.icon}
              </span>
              <span>{item.short}</span>
              {count > 0 && (
                <span className="absolute top-0.5 left-3 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <HomeCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}

export function HomeSpace() {
  return (
    <HomeUIProvider>
      <SharedHomeProvider>
        <HomeSpaceShell />
      </SharedHomeProvider>
    </HomeUIProvider>
  );
}
