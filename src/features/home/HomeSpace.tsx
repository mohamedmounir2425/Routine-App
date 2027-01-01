import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { liveQuery } from 'dexie';
import { Drawer, Dropdown, Tooltip, type MenuProps } from 'antd';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Bell,
  Check,
  ChefHat,
  ChevronDown,
  CircleX,
  Cloud,
  FolderKanban,
  House,
  ListChecks,
  Lock,
  Moon,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShoppingBasket,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth, useSyncStatus } from '../../context/AuthContext';
import { db } from '../../db/database';
import { canAccessProtectedSpace, CURRENT_WORKSPACE } from '../../db/workspaceScope';
import { SpaceAuthGate } from '../../components/auth/SpaceAuthGate';
import { WorkspaceBootSkeleton } from '../../components/layout/WorkspaceBootSkeleton';
import { getLocalDateString } from '../../utils/dateUtils';
import { inventoryFlags, type InventoryItem } from './inventory/inventoryModel';
import { deriveShoppingState, type ShoppingItem } from './shopping/shoppingModel';
import { HomeOverview } from './HomeOverview';
const HomeTasksView = lazy(() => import('./tasks/HomeTasksView').then((m) => ({ default: m.HomeTasksView })));
const HomeProjectsView = lazy(() => import('./projects/HomeProjectsView').then((m) => ({ default: m.HomeProjectsView })));
import { HomeUIProvider, useHomePalette } from './HomeUIProvider';
const HomeCommandPalette = lazy(() =>
  import('./HomeCommandPalette').then((m) => ({ default: m.HomeCommandPalette }))
);
const HomeCustomizeSheet = lazy(() =>
  import('./components/HomeCustomizeSheet').then((m) => ({ default: m.HomeCustomizeSheet }))
);
import { useHomePreferences } from './homePreferences';
import { SharedContextBar } from './sharing/SharedContextBar';
import { SharedHomeProvider, useSharedHome, type SharedSectionKey } from './sharing/SharedHomeContext';
import { NotificationCenterPopover } from './sharing/NotificationCenterPopover';
import {
  getActionableUnreadCount,
  loadNotifications,
  subscribeNotifications,
} from './sharing/notificationCenterStore';
const QuickShareModal = lazy(() =>
  import('./sharing/QuickShareModal').then((m) => ({ default: m.QuickShareModal }))
);
const SyncConflictResolverModal = lazy(() =>
  import('../../components/sync/SyncConflictResolverModal').then((m) => ({ default: m.SyncConflictResolverModal }))
);
import { BottomNavBar, type BottomNavTab } from '../../components/ui/BottomNavBar';
import { useBackClose } from '../../hooks/useBackClose';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import './home.css';

const RecipeLibrary = lazy(() => import('./recipes/RecipeLibrary').then(m => ({ default: m.RecipeLibrary })));
const InventoryLibrary = lazy(() => import('./inventory/InventoryLibrary').then(m => ({ default: m.InventoryLibrary })));
const ShoppingView = lazy(() => import('./shopping/ShoppingView').then(m => ({ default: m.ShoppingView })));
const HomeSharingView = lazy(() => import('./sharing/HomeSharingView').then(m => ({ default: m.HomeSharingView })));

const COLLAPSE_KEY = 'home_sidebar_collapsed_v1';

const AVATAR_COLORS = [
  'bg-success-base text-on-accent',
  'bg-info-base text-on-accent',
  'bg-violet-600 text-on-accent',
  'bg-space-primary text-space-primary-fg',
];

interface NavEntry {
  to: string;
  label: string;
  short?: string;
  icon: ReactNode;
  match: (pathname: string) => boolean;
  badgeKey?: 'inventory' | 'shopping' | 'sharing';
  shareKey?: SharedSectionKey | 'personal_only';
}

const PRIMARY_NAV: NavEntry[] = [
  {
    to: '/home',
    label: 'الرئيسية',
    short: 'الرئيسية',
    icon: <House size={18} strokeWidth={2.1} />,
    match: p => p === '/home' || p === '/home/',
  },
  {
    to: '/home/recipes',
    label: 'أكلات البيت',
    short: 'الأكلات',
    icon: <ChefHat size={18} strokeWidth={2.1} />,
    match: p => p.startsWith('/home/recipes'),
    shareKey: 'recipes',
  },
  {
    to: '/home/inventory',
    label: 'خزين البيت',
    short: 'الخزين',
    icon: <Archive size={18} strokeWidth={2.1} />,
    match: p => p.startsWith('/home/inventory'),
    badgeKey: 'inventory',
    shareKey: 'kitchen_inventory',
  },
  {
    to: '/home/shopping',
    label: 'المشتريات',
    short: 'المشتريات',
    icon: <ShoppingBasket size={18} strokeWidth={2.1} />,
    match: p => p.startsWith('/home/shopping'),
    badgeKey: 'shopping',
    shareKey: 'shopping',
  },
];

const MANAGEMENT_NAV: NavEntry[] = [
  {
    to: '/home/tasks',
    label: 'مهام البيت',
    icon: <ListChecks size={17} strokeWidth={2.1} />,
    match: p => p.startsWith('/home/tasks') || p.startsWith('/home/routines') || p.startsWith('/home/maintenance'),
    shareKey: 'home_tasks',
  },
  {
    to: '/home/projects',
    label: 'مشاريع المنزل',
    icon: <FolderKanban size={17} strokeWidth={2.1} />,
    match: p => p.startsWith('/home/projects'),
    shareKey: 'home_projects',
  },
  {
    to: '/home/sharing',
    label: 'أهل البيت والمشاركة',
    icon: <Users size={17} strokeWidth={2.1} />,
    match: p => p.startsWith('/home/sharing'),
    badgeKey: 'sharing',
  },
];

function getPageMeta(pathname: string): { title: string; subtitle: string; icon: ReactNode } {
  if (pathname === '/home' || pathname === '/home/') {
    const h = new Date().getHours();
    const hi = h < 5 ? 'مساء هادئ' : h < 12 ? 'صباح الخير' : h < 17 ? 'نهارك سعيد' : 'مساء الخير';
    const dateStr = new Date().toLocaleDateString('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return { title: hi, subtitle: dateStr, icon: <House size={18} /> };
  }
  if (pathname.startsWith('/home/recipes'))
    return { title: 'أكلات البيت', subtitle: 'مكتبة الوصفات ووجبات الأسرة', icon: <ChefHat size={18} /> };
  if (pathname.startsWith('/home/inventory'))
    return { title: 'خزين البيت', subtitle: 'إدارة المخزون والصلاحيات وحد الكفاية', icon: <Archive size={18} /> };
  if (pathname.startsWith('/home/shopping'))
    return { title: 'المشتريات', subtitle: 'قائمة النواقص والاستلام المباشر للخزين', icon: <ShoppingBasket size={18} /> };
  if (pathname.startsWith('/home/tasks') || pathname.startsWith('/home/routines') || pathname.startsWith('/home/maintenance'))
    return { title: 'مهام البيت', subtitle: 'المهام اليومية، الصيانة الوقائية، والروتين المنزلي في مكان واحد', icon: <ListChecks size={18} /> };
  if (pathname.startsWith('/home/projects'))
    return { title: 'مشاريع المنزل', subtitle: 'التنظيم والتجديد بخطوات عملية واضحة', icon: <FolderKanban size={18} /> };
  if (pathname.startsWith('/home/sharing'))
    return { title: 'أهل البيت والمشاركة', subtitle: 'مشاركة البيت والمهام بسهولة وخصوصية كاملة', icon: <Users size={18} /> };
  return { title: 'المنزل والأسرة', subtitle: '', icon: <House size={18} /> };
}

function ViewFallback({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-3 py-4" aria-label={label}>
      <div className="h-12 w-full animate-pulse rounded-2xl bg-home-raised/70" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="h-32 animate-pulse rounded-2xl bg-home-raised/60" />
        <div className="h-32 animate-pulse rounded-2xl bg-home-raised/60" />
      </div>
    </div>
  );
}

function computeInventoryAlertCount(inv: InventoryItem[], today: string, expiringSoonDays = 7): number {
  return inv.filter(i => {
    const f = inventoryFlags(i, today, expiringSoonDays);
    return f.expired || f.expiring || f.out;
  }).length;
}

function computeOpenShoppingCount(shop: ShoppingItem[]): number {
  return shop.filter(i => {
    if (i.archivedAt) return false;
    const st = deriveShoppingState(i);
    return st === 'needed' || st === 'partially_bought';
  }).length;
}

interface HomeSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

function HomeSpaceShell({ theme = 'dark', onToggleTheme }: HomeSpaceProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSearchableRoute =
    pathname.startsWith('/home/inventory') ||
    pathname.startsWith('/home/recipes') ||
    pathname.startsWith('/home/shopping');
  const urlQuery = searchParams.get('q') ?? '';
  const hasFilterSheetRoute =
    pathname.startsWith('/home/inventory') ||
    pathname.startsWith('/home/shopping') ||
    pathname.startsWith('/home/recipes');
  const [navHidden, setNavHidden] = useState(false);
  const [searchPillExpanded, setSearchPillExpanded] = useState(false);
  const [pillInput, setPillInput] = useState(urlQuery);
  const [routeFilterCount, setRouteFilterCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(() =>
    getActionableUnreadCount(loadNotifications())
  );
  const lastScrollYRef = useRef(0);
  const pillInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncUnread = () => setUnreadNotifCount(getActionableUnreadCount(loadNotifications()));
    syncUnread();
    return subscribeNotifications(syncUnread);
  }, []);

  useEffect(() => {
    setPillInput(urlQuery);
  }, [urlQuery]);

  // Listen to live filter count dispatched by InventoryLibrary / ShoppingView
  useEffect(() => {
    if (!hasFilterSheetRoute) {
      setRouteFilterCount(0);
      return;
    }
    setRouteFilterCount(0);
    const onFilterCount = (event: Event) => {
      const detail = (event as CustomEvent<{ count: number }>).detail;
      if (typeof detail?.count === 'number') {
        setRouteFilterCount(detail.count);
      }
    };
    window.addEventListener('home:filter-count', onFilterCount);
    return () => window.removeEventListener('home:filter-count', onFilterCount);
  }, [hasFilterSheetRoute, pathname]);
  const isMobile = useIsMobile();
  const { isKeyboardOpen } = useVisualViewport(isMobile);
  const { palette, togglePalette } = useHomePalette();
  const prefs = useHomePreferences();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const { user, openAuthModal, triggerSync } = useAuth();
  const { syncStatus, conflictCount } = useSyncStatus();
  const {
    activeSharedOwnerId,
    setActiveSharedOwnerId,
    availableSharedHomes,
    isViewingShared,
    sharedData,
    pendingIncoming,
    activeParticipants,
    participantProfiles,
    onlineUsers,
    sectionPermission,
    getFirstAccessibleRouteForHome,
    quickShareState,
    openQuickShare,
    refreshSharedHome,
  } = useSharedHome();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [localBadges, setLocalBadges] = useState({ inventory: 0, shopping: 0 });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  // Live sidebar badges for personal home
  useEffect(() => {
    const today = getLocalDateString();
    const sub = liveQuery(async () => {
      const [inv, shop] = await Promise.all([
        db.inventoryItems.toArray(),
        db.shoppingItems.toArray(),
      ]);
      return {
        inventory: computeInventoryAlertCount(inv, today, prefs.smartDefaults.expiringSoonDays),
        shopping: computeOpenShoppingCount(shop),
      };
    }).subscribe({
      next: setLocalBadges,
    });
    return () => sub.unsubscribe();
  }, [prefs.smartDefaults.expiringSoonDays]);

  // Derive live badges from the ACTIVE home (personal vs shared)
  const badges = useMemo(() => {
    if (isViewingShared && sharedData) {
      const today = getLocalDateString();
      return {
        inventory:
          sharedData.permissions.kitchen_inventory !== 'none'
            ? computeInventoryAlertCount(sharedData.inventoryItems, today, prefs.smartDefaults.expiringSoonDays)
            : 0,
        shopping:
          sharedData.permissions.shopping !== 'none'
            ? computeOpenShoppingCount(sharedData.shoppingItems)
            : 0,
        sharing: pendingIncoming.length,
      };
    }
    return {
      ...localBadges,
      sharing: pendingIncoming.length,
    };
  }, [isViewingShared, sharedData, localBadges, pendingIncoming.length, prefs.smartDefaults.expiringSoonDays]);

  // Home-specific Command Palette: Ctrl+Shift+K or dispatched from Global Command Palette (Ctrl+K belongs to Global)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) {
        e.preventDefault();
        setCmdOpen(prev => !prev);
      }
    };
    const onOpenHomeCmd = () => setCmdOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('home:open-command-palette', onOpenHomeCmd);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('home:open-command-palette', onOpenHomeCmd);
    };
  }, []);

  // Reset mobile nav visibility on route change
  useEffect(() => {
    setNavHidden(false);
    setSearchPillExpanded(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [pathname]);

  // Scroll-aware mobile bottom nav (hide on scroll down, show immediately on scroll up)
  useEffect(() => {
    const THRESHOLD = 12;
    const onScroll = () => {
      if (hubOpen || cmdOpen || searchPillExpanded) return;
      const y = window.scrollY;
      if (y < 56) {
        setNavHidden(false);
        lastScrollYRef.current = y;
        return;
      }
      const delta = y - lastScrollYRef.current;
      if (Math.abs(delta) < THRESHOLD) return;
      if (delta > 0) {
        setNavHidden(true);
      } else {
        setNavHidden(false);
      }
      lastScrollYRef.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [hubOpen, cmdOpen, searchPillExpanded]);

  const closeSearchPill = () => {
    setSearchPillExpanded(false);
    if (typeof window !== 'undefined' && window.scrollY < 56) {
      setNavHidden(false);
    }
  };

  const scrollListToTop = () => {
    if (typeof window !== 'undefined' && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Consume mobile Back button to close Hub drawer or expanded Search bar without leaving the page
  useBackClose(hubOpen, () => setHubOpen(false));
  useBackClose(searchPillExpanded, closeSearchPill);
  useBackClose(conflictModalOpen, () => setConflictModalOpen(false));

  // Auto-focus expanded floating search pill input
  useEffect(() => {
    if (searchPillExpanded) {
      const id = requestAnimationFrame(() => pillInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [searchPillExpanded]);

  const updateUrlQuery = (value: string) => {
    setSearchParams(
      curr => {
        const next = new URLSearchParams(curr);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true }
    );
  };

  const activeHomeOption = availableSharedHomes.find(h => h.ownerUserId === activeSharedOwnerId);
  const activeHomeLabel = isViewingShared
    ? `منزل ${sharedData?.ownerDisplayName || activeHomeOption?.ownerDisplayName || 'مشترك'}`
    : 'بيتي';

  const workspaceMenu: MenuProps = {
    items: [
      {
        key: 'self',
        icon: <House size={15} className="text-home-accent" />,
        label: (
          <div className="flex items-center justify-between gap-4">
            <span className="font-bold">بيتي الشخصي</span>
            {!isViewingShared && <Check size={14} className="text-emerald-500" />}
          </div>
        ),
        onClick: () => setActiveSharedOwnerId(null),
      },
      ...(availableSharedHomes.length > 0
        ? [
            { type: 'divider' as const },
            ...availableSharedHomes.map(home => ({
              key: home.ownerUserId,
              icon: <Users size={15} className="text-emerald-500" />,
              label: (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-bold">منزل {home.ownerDisplayName}</span>
                  {activeSharedOwnerId === home.ownerUserId && (
                    <Check size={14} className="text-emerald-500" />
                  )}
                </div>
              ),
              onClick: () => {
                setActiveSharedOwnerId(home.ownerUserId);
                if (pathname.startsWith('/home/projects') && home.permissions.home_projects === 'none') {
                  navigate(getFirstAccessibleRouteForHome(home.permissions));
                }
              },
            })),
          ]
        : []),
      { type: 'divider' as const },
      {
        key: 'manage-sharing',
        icon: <Share2 size={14} className="text-home-muted" />,
        label: 'إدارة أهل البيت والمشاركة',
        onClick: () => navigate('/home/sharing'),
      },
    ],
  };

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
        label: 'مهمة للبيت',
        onClick: () => navigate('/home/tasks'),
      },
    ],
  };

  const pageMeta = getPageMeta(pathname);
  const onlineIds = new Set(onlineUsers.map(u => u.userId));

  const renderSideLink = (item: NavEntry) => {
    const active = item.match(pathname);
    const count = item.badgeKey ? badges[item.badgeKey] : 0;
    const isLocked =
      isViewingShared &&
      item.shareKey !== undefined &&
      (item.shareKey === 'personal_only' || sectionPermission(item.shareKey) === 'none');

    const content = (
      <Link
        key={item.to}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        className={`group relative flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] no-underline transition-all duration-150 ${
          collapsed ? 'justify-center px-0' : ''
        } ${
          active
            ? 'bg-home-selection font-extrabold text-home-selection-text'
            : isLocked
              ? 'font-medium text-home-muted/60 hover:bg-home-raised hover:text-home-muted'
              : 'font-semibold text-home-muted hover:bg-home-raised hover:text-home-text'
        }`}
      >
        {active && !collapsed && (
          <span
            aria-hidden="true"
            className="absolute inset-y-2 right-0 w-[3px] rounded-l-full bg-home-accent"
          />
        )}
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-lg transition-colors ${
            active
              ? 'text-home-accent'
              : 'text-home-muted group-hover:text-home-text'
          }`}
        >
          {item.icon}
        </span>
        {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
        {!collapsed && isLocked && (
          <Lock size={12} className="shrink-0 opacity-60" aria-label="غير متشارك" />
        )}
        {!isLocked && count > 0 && (
          <span
            className={`grid place-items-center rounded-full font-extrabold tabular-nums ${
              item.badgeKey === 'inventory'
                ? 'bg-warning-soft text-warning-text'
                : 'bg-danger-base text-on-accent'
            } ${
              collapsed
                ? 'absolute top-1 left-1 h-4 min-w-4 px-1 text-[9px]'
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
      className="home-space home-theme home-card-shadow min-w-0 overflow-clip rounded-[24px] border border-home-border bg-home-bg max-md:rounded-none max-md:border-0 max-md:shadow-none"
      dir="rtl"
    >
      <div
        className={`grid min-h-[78vh] transition-[grid-template-columns] duration-200 ${
          collapsed
            ? 'md:grid-cols-[74px_minmax(0,1fr)]'
            : 'md:grid-cols-[248px_minmax(0,1fr)]'
        } grid-cols-1`}
      >
        {/* ================= DESKTOP COLLAPSIBLE SIDEBAR ================= */}
        <aside
          aria-label="التنقل داخل المنزل والأسرة"
          className="hidden flex-col border-e border-home-border bg-home-panel/95 p-3.5 md:flex"
        >
          {/* Brand & Collapse toggle */}
          <div className={`mb-3 flex items-center gap-2 ${collapsed ? 'flex-col' : 'justify-between'}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <Tooltip title="العودة إلى المساحات" placement="left">
                <Link
                  to="/spaces"
                  aria-label="العودة إلى المساحات"
                  className="grid size-9 shrink-0 place-items-center rounded-xl bg-home-button text-home-button-text shadow-sm transition-transform hover:scale-[1.04]"
                >
                  <House size={18} strokeWidth={2.2} />
                </Link>
              </Tooltip>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-black tracking-tight text-home-text leading-tight">
                    المنزل والأسرة
                  </div>
                  <Link
                    to="/spaces"
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-home-muted no-underline transition-colors hover:text-home-accent"
                  >
                    <ArrowRight size={11} />
                    <span>كل المساحات</span>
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

          {/* ClickUp / Notion Style Home Switcher */}
          {!collapsed && (
            <Dropdown menu={workspaceMenu} trigger={['click']} placement="bottom">
              <button
                type="button"
                aria-label="التبديل بين البيوت"
                className={`mb-3 flex h-9.5 w-full items-center justify-between gap-2 rounded-xl border px-2.5 text-xs font-extrabold transition-all ${
                  isViewingShared
                    ? 'border-home-accent/45 bg-home-selection text-home-selection-text'
                    : 'border-home-border bg-home-raised/70 text-home-text hover:border-home-accent/50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {isViewingShared ? <Users size={14} className="shrink-0" /> : <House size={14} className="shrink-0 text-home-accent" />}
                  <span className="truncate">{activeHomeLabel}</span>
                </span>
                <ChevronDown size={14} className="shrink-0 opacity-70" />
              </button>
            </Dropdown>
          )}

          {/* Primary Quick Add Button */}
          <Dropdown menu={quickAddMenu} trigger={['click']} placement="bottomLeft">
            <button
              type="button"
              className={`mb-4 flex h-10 items-center justify-center gap-2 rounded-xl bg-home-button font-bold text-home-button-text shadow-sm transition-all hover:bg-home-button-hover active:scale-[0.98] ${
                collapsed ? 'mx-auto w-10 px-0' : 'w-full px-3.5 text-[13.5px]'
              }`}
              aria-label="إضافة سريعة"
            >
              <Plus size={18} strokeWidth={2.5} />
              {!collapsed && <span>إضافة سريعة</span>}
            </button>
          </Dropdown>

          {/* Main Navigation */}
          {!collapsed && (
            <div className="mb-1.5 px-2.5 text-[11px] font-bold tracking-wide text-home-muted/80">
              المطبخ واليوم
            </div>
          )}
          <nav className="flex flex-col gap-0.5" aria-label="الأقسام الأساسية">
            {PRIMARY_NAV.map(renderSideLink)}
          </nav>

          {/* Divider + Management Navigation */}
          <div className="my-4 border-t border-home-border" />
          {!collapsed && (
            <div className="mb-1.5 px-2.5 text-[11px] font-bold tracking-wide text-home-muted/80">
              إدارة المنزل
            </div>
          )}
          <nav className="flex flex-col gap-0.5" aria-label="أقسام إدارة المنزل">
            {MANAGEMENT_NAV.map(renderSideLink)}
          </nav>

          {/* Sidebar Footer: Customize & Palette toggles */}
          <div className="mt-auto pt-4">
            <div className="flex flex-col gap-1 border-t border-home-border pt-3">
              <Tooltip title="تخصيص المساحة" placement="left">
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(true)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-xs font-bold text-home-muted transition-colors hover:bg-home-raised hover:text-home-text cursor-pointer ${
                    collapsed ? 'justify-center px-0' : ''
                  }`}
                >
                  <SlidersHorizontal size={15} className="shrink-0 text-home-accent" />
                  {!collapsed && <span className="flex-1 truncate text-start">تخصيص المساحة</span>}
                </button>
              </Tooltip>
              <Tooltip
                title={palette === 'fresh' ? 'التبديل للثيم الدافئ' : 'التبديل للثيم العصري'}
                placement="left"
              >
                <button
                  type="button"
                  onClick={togglePalette}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-xs font-bold text-home-muted transition-colors hover:bg-home-raised hover:text-home-text ${
                    collapsed ? 'justify-center px-0' : ''
                  }`}
                >
                  <Palette size={15} className="shrink-0 text-home-accent" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate text-start">
                        {palette === 'fresh' ? 'نمط عصري' : 'نمط دافئ'}
                      </span>
                      <span className="rounded-md bg-home-raised px-1.5 py-0.5 text-[10px] font-semibold text-home-muted">
                        تبديل
                      </span>
                    </>
                  )}
                </button>
              </Tooltip>
            </div>
          </div>
        </aside>

        {/* ================= MAIN CONTENT AREA ================= */}
        <div className="flex min-w-0 flex-col bg-home-bg">
          {/* Unified Single-Row Sticky Topbar */}
          <header className="home-topbar sticky top-0 z-[var(--z-sticky)] flex items-center justify-between gap-2 border-b border-home-border bg-home-bg/92 px-3.5 py-2.5 backdrop-blur-md md:top-16 md:px-6 md:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                to="/spaces"
                aria-label="العودة إلى المساحات"
                className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-panel text-home-muted transition-colors hover:border-home-border-strong hover:text-home-text md:hidden"
              >
                <ArrowRight size={17} />
              </Link>
              <span className="hidden size-9 shrink-0 place-items-center rounded-xl bg-home-accent-soft text-home-accent sm:grid">
                {pageMeta.icon}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="truncate text-[17px] font-black tracking-tight text-home-text sm:text-xl leading-tight">
                    {pageMeta.title}
                  </h1>
                  {/* Compact mobile home switcher pill */}
                  {availableSharedHomes.length > 0 && (
                    <Dropdown menu={workspaceMenu} trigger={['click']} placement="bottomRight">
                      <button
                        type="button"
                        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[10.5px] font-bold md:hidden ${
                          isViewingShared
                            ? 'border-home-accent/45 bg-home-selection text-home-selection-text'
                            : 'border-home-border bg-home-panel text-home-muted'
                        }`}
                      >
                        <span className="max-w-[78px] truncate">{activeHomeLabel}</span>
                        <ChevronDown size={11} />
                      </button>
                    </Dropdown>
                  )}
                </div>
                {pageMeta.subtitle && (
                  <p className="mt-0.5 hidden truncate text-xs font-medium text-home-muted sm:block">
                    {pageMeta.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Spotlight Search Trigger */}
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="بحث شامل في المنزل"
                className="group flex h-9.5 items-center gap-2 rounded-xl border border-home-border bg-home-panel px-2.5 text-xs font-semibold text-home-muted transition-all hover:border-home-accent/60 hover:text-home-text lg:min-w-[190px] lg:px-3"
              >
                <Search size={15} className="shrink-0 transition-colors group-hover:text-home-accent" />
                <span className="hidden flex-1 text-start lg:inline">بحث سريع…</span>
                <kbd className="hidden rounded-md border border-home-border bg-home-raised px-1.5 py-0.5 text-[10px] font-bold text-home-muted xl:inline-block">
                  بحث المنزل
                </kbd>
              </button>

              {/* Live Online Collaborators Avatar Stack (Desktop) */}
              {activeParticipants.length > 0 && (
                <div className="hidden items-center -space-x-1.5 space-x-reverse lg:flex">
                  {activeParticipants.slice(0, 3).map((p, idx) => {
                    const isOnline = Boolean(p.userId && onlineIds.has(p.userId));
                    return (
                      <Tooltip key={p.key} title={`${p.name} · ${p.scope}${isOnline ? ' (متواجد الآن)' : ''}`}>
                        <span
                          className={`relative grid size-8 place-items-center rounded-full border-2 border-home-bg text-[11px] font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                        >
                          {p.name.trim().charAt(0)}
                          {isOnline && (
                            <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-home-bg bg-emerald-400" />
                          )}
                        </span>
                      </Tooltip>
                    );
                  })}
                  {activeParticipants.length > 3 && (
                    <span className="grid size-8 place-items-center rounded-full border-2 border-home-bg bg-home-raised text-[10px] font-bold text-home-muted">
                      +{activeParticipants.length - 3}
                    </span>
                  )}
                </div>
              )}

              {/* 1-click In-Space Sync Conflict Pill */}
              {conflictCount > 0 && (
                <button
                  type="button"
                  onClick={() => setConflictModalOpen(true)}
                  aria-label={`تعارضات المزامنة (${conflictCount})`}
                  title="حل تعارضات المزامنة الآن"
                  className="inline-flex min-h-9.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-warning-border bg-warning-soft px-2.5 text-xs font-extrabold text-warning-text tabular-nums transition-all hover:brightness-95"
                >
                  <AlertTriangle size={14} className="shrink-0" />
                  <span className="hidden sm:inline">{`تعارض (${conflictCount})`}</span>
                  <span className="sm:hidden">{conflictCount}</span>
                </button>
              )}

              {/* Permanent Smart Notification Bell */}
              <NotificationCenterPopover open={notifOpen} onOpenChange={setNotifOpen} />

              {/* ClickUp-style One-Click Share Button */}
              <Tooltip title="مشاركة البيت أو مهمة">
                <button
                  type="button"
                  onClick={() => openQuickShare()}
                  aria-label="مشاركة"
                  className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-2.5 text-xs font-extrabold text-home-text transition-colors hover:border-home-accent hover:text-home-accent sm:px-3"
                >
                  <Share2 size={14} className="text-home-accent" />
                  <span className="hidden sm:inline">مشاركة</span>
                </button>
              </Tooltip>
            </div>
          </header>

          {/* Routed Page Content */}
          <div className="flex-1 px-5 pt-5 pb-24 md:px-6 md:pt-6 md:pb-8 max-[600px]:px-3.5 max-[600px]:pt-4">
            <SharedContextBar />
            <Routes>
              <Route index element={<HomeOverview />} />
              <Route
                path="tasks"
                element={
                  <Suspense fallback={<ViewFallback label="جارٍ تحميل مهام المنزل…" />}>
                    <HomeTasksView />
                  </Suspense>
                }
              />
              <Route
                path="shopping"
                element={
                  <Suspense fallback={<ViewFallback label="جارٍ تحميل قائمة المشتريات…" />}>
                    <ShoppingView />
                  </Suspense>
                }
              />
              <Route
                path="projects"
                element={
                  <Suspense fallback={<ViewFallback label="جارٍ تحميل مشاريع المنزل…" />}>
                    <HomeProjectsView />
                  </Suspense>
                }
              />
              <Route path="routines" element={<Navigate to="/home/tasks?type=routine" replace />} />
              <Route path="maintenance" element={<Navigate to="/home/tasks?type=maintenance" replace />} />
              <Route
                path="recipes"
                element={
                  <Suspense fallback={<ViewFallback label="جارٍ تحميل أكلات البيت…" />}>
                    <RecipeLibrary />
                  </Suspense>
                }
              />
              <Route
                path="inventory"
                element={
                  <Suspense fallback={<ViewFallback label="جارٍ تحميل خزين البيت…" />}>
                    <InventoryLibrary />
                  </Suspense>
                }
              />
              <Route
                path="sharing"
                element={
                  <Suspense fallback={<ViewFallback label="جارٍ تحميل إعدادات المشاركة…" />}>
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

      {/* ================= MOBILE SCROLL-AWARE BOTTOM NAVIGATION WITH CENTER + ================= */}
      <BottomNavBar
        ariaLabel="التنقل السريع للمنزل"
        dir="rtl"
        tabs={
          [
            { id: '/home', label: 'الرئيسية', icon: House },
            { id: '/home/recipes', label: 'الأكلات', icon: ChefHat },
            {
              id: '/home/inventory',
              label: 'الخزين',
              icon: Archive,
              badge: badges.inventory,
            },
            {
              id: '/home/shopping',
              label: 'المشتريات',
              icon: ShoppingBasket,
              badge: badges.shopping,
            },
          ] satisfies BottomNavTab[]
        }
        activeTab={PRIMARY_NAV.find(item => item.match(pathname))?.to ?? ''}
        onTabChange={to => navigate(to)}
        onAddTask={() => setHubOpen(true)}
        addButtonLabel="إضافة سريعة وصفحات المنزل"
        addButtonHasDot={badges.sharing > 0 || unreadNotifCount > 0 || conflictCount > 0}
        hidden={(navHidden || searchPillExpanded || isKeyboardOpen) && !hubOpen}
        className="home-theme"
      />

      {/* ================= FLOATING THUMB-ZONE SEARCH PILL (No Backdrop Mask) ================= */}
      <AnimatePresence>
        {(navHidden || searchPillExpanded) && !hubOpen && !isKeyboardOpen && isSearchableRoute && (
          <motion.div
            key="floating-search-pill"
            initial={{ y: 24, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            dir="rtl"
            className="pointer-events-none fixed inset-x-4 bottom-[max(14px,env(safe-area-inset-bottom))] z-[var(--z-nav)] flex justify-center md:hidden"
          >
            {searchPillExpanded ? (
              <div className="pointer-events-auto flex w-full max-w-md items-center gap-2">
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    pillInputRef.current?.blur();
                    scrollListToTop();
                  }}
                  className="flex h-12 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 shadow-[var(--shadow-elevated)] backdrop-blur-xl"
                >
                  <Search className="size-4 shrink-0 text-primary" />
                  <input
                    ref={pillInputRef}
                    type="text"
                    enterKeyHint="search"
                    value={pillInput}
                    onChange={e => {
                      const next = e.target.value;
                      setPillInput(next);
                      updateUrlQuery(next);
                      if (next.length > 0) scrollListToTop();
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        closeSearchPill();
                      }
                    }}
                    placeholder="ابحث سريعًا…"
                    aria-label="بحث سريع"
                    className="input-bare min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground"
                  />
                  {pillInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setPillInput('');
                        updateUrlQuery('');
                        pillInputRef.current?.focus();
                      }}
                      aria-label="مسح نص البحث"
                      title="مسح النص"
                      className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                    >
                      <CircleX className="size-4" />
                    </button>
                  )}
                  {hasFilterSheetRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('home:open-filters'));
                      }}
                      aria-label="خيارات التصفية والترتيب"
                      title="خيارات التصفية والترتيب"
                      className={`relative grid size-8.5 shrink-0 place-items-center rounded-full border transition-colors active:scale-95 cursor-pointer ${
                        routeFilterCount > 0
                          ? 'border-primary/40 bg-primary/14 text-primary'
                          : 'border-border bg-muted/70 text-foreground'
                      }`}
                    >
                      <SlidersHorizontal className="size-4" />
                      {routeFilterCount > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1 -start-1 grid size-4 place-items-center rounded-full bg-primary text-[9px] font-black tabular-nums text-primary-foreground"
                        >
                          {routeFilterCount}
                        </span>
                      )}
                    </button>
                  )}
                </form>
                <button
                  type="button"
                  onClick={closeSearchPill}
                  aria-label="إغلاق شريط البحث"
                  title="إغلاق البحث"
                  className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-card/95 text-foreground shadow-[var(--shadow-elevated)] backdrop-blur-xl transition-transform active:scale-95 cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>
            ) : (
              <div className="pointer-events-auto inline-flex h-11 items-center gap-1 rounded-full border border-border bg-card/95 ps-4 pe-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => setSearchPillExpanded(true)}
                  aria-label="فتح البحث السريع"
                  className="inline-flex h-full items-center gap-2 pe-1.5 text-xs font-bold text-foreground transition-transform active:scale-95 cursor-pointer"
                >
                  <Search className="size-4 text-primary" />
                  <span className="max-w-[160px] truncate">
                    {urlQuery ? urlQuery : 'بحث سريع…'}
                  </span>
                  {urlQuery && (
                    <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  )}
                </button>
                {hasFilterSheetRoute && (
                  <>
                    <span aria-hidden="true" className="h-5 w-px bg-border" />
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('home:open-filters'))}
                      aria-label="خيارات التصفية والترتيب"
                      title="خيارات التصفية والترتيب"
                      className={`relative grid size-8 shrink-0 place-items-center rounded-full transition-colors active:scale-95 cursor-pointer ${
                        routeFilterCount > 0
                          ? 'bg-primary/14 text-primary'
                          : 'text-foreground hover:bg-muted/70'
                      }`}
                    >
                      <SlidersHorizontal className="size-4" />
                      {routeFilterCount > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 -start-0.5 grid size-4 place-items-center rounded-full bg-primary text-[9px] font-black tabular-nums text-primary-foreground"
                        >
                          {routeFilterCount}
                        </span>
                      )}
                    </button>
                  </>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= MOBILE HOME HUB BOTTOM SHEET (+) ================= */}
      <Drawer
        open={hubOpen}
        onClose={() => setHubOpen(false)}
        placement="bottom"
        height="auto"
        closable={false}
        zIndex={1550}
        styles={{
          body: { padding: 0, background: 'transparent' },
          wrapper: {
            left: 0,
            right: 0,
            width: '100%',
            boxShadow: '0 -14px 40px rgba(0,0,0,0.3)',
            borderRadius: '24px 24px 0 0',
            overflow: 'hidden',
          },
          section: { background: 'transparent', borderRadius: '24px 24px 0 0', overflow: 'hidden' },
        }}
      >
        <div
          dir="rtl"
          className="home-theme flex max-h-[82vh] flex-col gap-4 overflow-y-auto rounded-t-[24px] border-t border-home-border bg-home-panel px-4 pt-2.5 pb-[calc(18px+env(safe-area-inset-bottom))] text-home-text"
        >
          <div className="flex justify-center">
            <span aria-hidden="true" className="h-1 w-10 rounded-full bg-home-border-strong/70" />
          </div>

          <div className="flex items-center justify-between">
            <div className="text-sm font-black">مركز المنزل والإضافة السريعة</div>
            <button
              type="button"
              onClick={() => setHubOpen(false)}
              aria-label="إغلاق القائمة"
              className="grid size-8 place-items-center rounded-xl bg-home-raised text-home-muted hover:text-home-text"
            >
              <X size={16} />
            </button>
          </div>

          {/* 1. 2x2 Quick Add Grid */}
          <div>
            <div className="mb-2 text-[11px] font-bold text-home-muted">إضافة سريعة</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  to: '/home/shopping',
                  label: 'صنف للمشتريات',
                  icon: <ShoppingBasket size={18} className="text-rose-500" />,
                  bg: 'bg-rose-500/12',
                },
                {
                  to: '/home/recipes?new=1',
                  label: 'وصفة جديدة',
                  icon: <ChefHat size={18} className="text-orange-500" />,
                  bg: 'bg-orange-500/12',
                },
                {
                  to: '/home/inventory?new=1',
                  label: 'صنف للخزين',
                  icon: <Archive size={18} className="text-emerald-500" />,
                  bg: 'bg-emerald-500/12',
                },
                {
                  to: '/home/tasks',
                  label: 'مهمة منزلية',
                  icon: <ListChecks size={18} className="text-sky-500" />,
                  bg: 'bg-sky-500/12',
                },
              ].map(tile => (
                <button
                  key={tile.to}
                  type="button"
                  onClick={() => {
                    setHubOpen(false);
                    navigate(tile.to);
                  }}
                  className="flex items-center gap-2.5 rounded-2xl border border-home-border bg-home-raised/65 p-3 text-start transition-all active:scale-[0.98]"
                >
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tile.bg}`}>
                    {tile.icon}
                  </span>
                  <span className="truncate text-xs font-extrabold text-home-text">{tile.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Management Pages */}
          <div>
            <div className="mb-2 text-[11px] font-bold text-home-muted">إدارة المنزل</div>
            <div className="grid grid-cols-1 divide-y divide-home-border overflow-hidden rounded-2xl border border-home-border bg-home-raised/35">
              {conflictCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHubOpen(false);
                    setConflictModalOpen(true);
                  }}
                  className="flex h-12 items-center gap-3 bg-warning-soft/50 px-3.5 text-start text-warning-text transition-colors hover:bg-warning-soft cursor-pointer"
                >
                  <AlertTriangle size={18} strokeWidth={2.1} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold">
                    تعارضات المزامنة
                  </span>
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-warning-border px-1.5 text-[10.5px] font-extrabold tabular-nums text-warning-text">
                    {conflictCount}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setNotifOpen(true);
                }}
                className="flex h-12 items-center gap-3 px-3.5 text-start text-home-text transition-colors hover:bg-home-raised"
              >
                <span className="text-home-accent">
                  <Bell size={18} strokeWidth={2.1} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold">
                  مركز الإشعارات والتنبيهات
                </span>
                {unreadNotifCount > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-danger-base px-1.5 text-[10.5px] font-extrabold tabular-nums text-on-accent">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>
              {MANAGEMENT_NAV.map(item => {
                const active = item.match(pathname);
                const count = item.badgeKey ? badges[item.badgeKey] : 0;
                const isLocked =
                  isViewingShared &&
                  item.shareKey !== undefined &&
                  (item.shareKey === 'personal_only' || sectionPermission(item.shareKey) === 'none');
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      setHubOpen(false);
                      navigate(item.to);
                    }}
                    className={`flex h-12 items-center gap-3 px-3.5 text-start transition-colors ${
                      active ? 'bg-home-selection text-home-selection-text' : 'text-home-text hover:bg-home-raised'
                    }`}
                  >
                    <span className={active ? 'text-home-accent' : 'text-home-muted'}>{item.icon}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{item.label}</span>
                    {isLocked && <Lock size={13} className="shrink-0 text-home-muted opacity-65" />}
                    {!isLocked && count > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-danger-base px-1.5 text-[10.5px] font-extrabold tabular-nums text-on-accent">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setCustomizeOpen(true);
                }}
                className="flex h-12 items-center gap-3 px-3.5 text-start text-home-text transition-colors hover:bg-home-raised cursor-pointer"
              >
                <span className="text-home-accent">
                  <SlidersHorizontal size={18} strokeWidth={2.1} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold">
                  تخصيص المساحة والقوائم
                </span>
              </button>
            </div>
          </div>

          {/* 3. Space Appearance & Account Footer */}
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-home-border bg-home-raised/65 px-2 text-xs font-bold text-home-text"
              >
                {theme === 'dark' ? (
                  <Sun size={15} className="text-amber-400" />
                ) : (
                  <Moon size={15} className="text-indigo-500" />
                )}
                <span>{theme === 'dark' ? 'نهاري' : 'ليلي'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={togglePalette}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-home-border bg-home-raised/65 px-2 text-xs font-bold text-home-text"
            >
              <Palette size={15} className="text-home-accent" />
              <span>{palette === 'fresh' ? 'عصري' : 'دافئ'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHubOpen(false);
                if (user) void triggerSync();
                else openAuthModal('signin');
              }}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-home-border bg-home-raised/65 px-2 text-xs font-bold text-home-text"
            >
              {user ? (
                <>
                  <RefreshCw
                    size={14}
                    className={`text-emerald-500 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>مزامنة</span>
                </>
              ) : (
                <>
                  <Cloud size={14} className="text-emerald-500" />
                  <span>دخول</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Drawer>

      {cmdOpen && (
        <Suspense fallback={null}>
          <HomeCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
        </Suspense>
      )}
      {customizeOpen && (
        <Suspense fallback={null}>
          <HomeCustomizeSheet open={customizeOpen} onClose={() => setCustomizeOpen(false)} />
        </Suspense>
      )}
      {quickShareState.open && (
        <Suspense fallback={null}>
          <QuickShareModal />
        </Suspense>
      )}
      {conflictModalOpen && (
        <Suspense fallback={null}>
          <SyncConflictResolverModal
            open={conflictModalOpen}
            onOpenChange={setConflictModalOpen}
            dir="rtl"
            userNames={participantProfiles}
            onResolved={() => {
              if (isViewingShared) void refreshSharedHome();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export function HomeSpace({ theme, onToggleTheme }: HomeSpaceProps = {}) {
  const { user, isLoading, isConfigured, isOfflineWorkspace, isDemoMode } = useAuth();
  const canEnterHome = canAccessProtectedSpace({
    isConfigured,
    hasUser: Boolean(user),
    isOfflineWorkspace,
    workspaceScope: CURRENT_WORKSPACE,
    isDemoMode,
  });

  if (isConfigured && isLoading) {
    return <WorkspaceBootSkeleton variant="app" />;
  }

  if (isConfigured && !canEnterHome) {
    return <SpaceAuthGate space="home" />;
  }

  return (
    <HomeUIProvider>
      <SharedHomeProvider>
        <HomeSpaceShell theme={theme} onToggleTheme={onToggleTheme} />
      </SharedHomeProvider>
    </HomeUIProvider>
  );
}
