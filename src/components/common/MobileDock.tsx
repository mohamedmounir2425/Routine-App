import React, { lazy, Suspense, useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  BarChart3,
  CalendarDays,
  CheckSquare,
  Compass,
  Home,
  LayoutGrid,
  Settings,
  ShoppingBasket,
} from 'lucide-react';
import { useTranslation } from '../../i18n';
import { BottomNavBar, type BottomNavTab } from '../ui/BottomNavBar';

const ResponsiveOverlay = lazy(() =>
  import('../ui/ResponsiveOverlay').then(m => ({ default: m.ResponsiveOverlay }))
);

const TABS = [
  { path: '/today', labelKey: 'navToday' as const, icon: Home },
  { path: '/spaces', labelKey: 'navSpaces' as const, icon: LayoutGrid },
  { path: '/progress', labelKey: 'navProgress' as const, icon: BarChart3 },
  { path: '/settings', labelKey: 'navSettings' as const, icon: Settings },
];

export const MobileDock: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { language, t } = useTranslation();
  const ar = language === 'ar';

  const currentPath = location.pathname;

  const isAzkarSessionActive = useCallback(() => {
    if (!location.pathname.startsWith('/worship/azkar')) {
      return false;
    }
    return (
      (typeof document !== 'undefined' && document.body.classList.contains('azkar-session-active')) ||
      location.search.includes('session')
    );
  }, [location.pathname, location.search]);

  const [sessionActive, setSessionActive] = useState(isAzkarSessionActive);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    if (!location.pathname.startsWith('/worship/azkar') && typeof document !== 'undefined') {
      document.body.classList.remove('azkar-session-active');
    }

    setSessionActive(isAzkarSessionActive());
    setQuickAddOpen(false);

    const handleSessionChange = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean }>).detail;
      if (!location.pathname.startsWith('/worship/azkar')) {
        setSessionActive(false);
        return;
      }
      if (detail?.active !== undefined) {
        setSessionActive(detail.active);
      } else {
        setSessionActive(isAzkarSessionActive());
      }
    };

    window.addEventListener('azkar-session-change', handleSessionChange);
    return () => {
      window.removeEventListener('azkar-session-change', handleSessionChange);
    };
  }, [location.pathname, location.search, isAzkarSessionActive]);

  const getActiveTabPath = () => {
    if (currentPath === '/' || currentPath.startsWith('/today')) {
      return '/today';
    }
    if (
      currentPath.startsWith('/spaces') ||
      currentPath.startsWith('/worship') ||
      currentPath.startsWith('/health') ||
      currentPath.startsWith('/work') ||
      currentPath.startsWith('/home') ||
      currentPath.startsWith('/plans') ||
      currentPath.startsWith('/finance') ||
      currentPath.startsWith('/marsa')
    ) {
      return '/spaces';
    }
    if (currentPath.startsWith('/stats') || currentPath.startsWith('/progress')) return '/progress';
    if (currentPath.startsWith('/settings')) return '/settings';
    return '/today';
  };

  const activeTabPath = getActiveTabPath();

  if (
    sessionActive ||
    isAzkarSessionActive() ||
    currentPath.startsWith('/home') ||
    currentPath.startsWith('/work') ||
    currentPath.startsWith('/worship') ||
    currentPath.startsWith('/health') ||
    currentPath.startsWith('/plans') ||
    currentPath.startsWith('/finance') ||
    currentPath.startsWith('/marsa')
  ) {
    return null;
  }

  const navTabs: BottomNavTab[] = TABS.map(tab => ({
    id: tab.path,
    label: t(tab.labelKey),
    icon: tab.icon,
  }));

  const handleAddAction = () => {
    if (activeTabPath === '/today') {
      window.dispatchEvent(new CustomEvent('today:open-quick-add'));
      return;
    }
    setQuickAddOpen(true);
  };

  const quickActions = [
    {
      to: '/today?new=1',
      title: ar ? 'مهمة لليوم' : 'Today task',
      subtitle: ar ? 'أضف مهمة سريعة' : 'Add a quick task',
      icon: CheckSquare,
      badgeClass: 'bg-success-soft text-success-text',
    },
    {
      to: '/home/inventory?new=1',
      title: ar ? 'صنف للخزين' : 'Inventory item',
      subtitle: ar ? 'سجل منتج في البيت' : 'Add home supply',
      icon: Archive,
      badgeClass: 'bg-info-soft text-info-text',
    },
    {
      to: '/home/shopping',
      title: ar ? 'قائمة المشتريات' : 'Shopping list',
      subtitle: ar ? 'راجع نواقص البيت' : 'Review needed items',
      icon: ShoppingBasket,
      badgeClass: 'bg-warning-soft text-warning-text',
    },
    {
      to: '/calendar',
      title: ar ? 'التقويم الشامل' : 'Calendar',
      subtitle: ar ? 'كل مهامك في مكان واحد' : 'All tasks in one calendar',
      icon: CalendarDays,
      badgeClass: 'bg-space-soft text-space-text',
    },
    {
      to: '/plans',
      title: ar ? 'الخطط والأهداف' : 'Plans & goals',
      subtitle: ar ? 'تابع أهدافك ومشاريعك' : 'Track your goals',
      icon: Compass,
      badgeClass: 'bg-space-soft text-space-text',
    },
  ];

  return (
    <>
      <BottomNavBar
        ariaLabel={ar ? 'التنقل السريع' : 'Quick navigation'}
        dir={ar ? 'rtl' : 'ltr'}
        tabs={navTabs}
        activeTab={activeTabPath}
        onTabChange={path => navigate(path)}
        onAddTask={handleAddAction}
        addButtonLabel={ar ? 'إضافة سريعة' : 'Quick add'}
      />

      {quickAddOpen && (
        <Suspense fallback={null}>
          <ResponsiveOverlay
            open={quickAddOpen}
            onOpenChange={setQuickAddOpen}
            title={ar ? 'إضافة سريعة' : 'Quick Add'}
            description={ar ? 'اختر ما تريد إضافته أو الانتقال إليه سريعًا' : 'Choose what to add or jump to quickly'}
            dir={ar ? 'rtl' : 'ltr'}
            desktopClassName="max-w-md"
          >
            <div className="grid grid-cols-2 gap-3 pb-2">
              {quickActions.map(action => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.to}
                    type="button"
                    onClick={() => {
                      setQuickAddOpen(false);
                      navigate(action.to);
                    }}
                    className="flex min-h-[104px] cursor-pointer flex-col items-start gap-2.5 rounded-2xl border border-border bg-card p-3.5 text-start transition-all duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 active:scale-[0.98]"
                  >
                    <span className={`grid size-10 place-items-center rounded-xl ${action.badgeClass}`}>
                      <Icon className="h-5 w-5" strokeWidth={2} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">{action.title}</div>
                      <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{action.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </ResponsiveOverlay>
        </Suspense>
      )}
    </>
  );
};
