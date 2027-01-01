import React, { useRef, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, LayoutGrid, BarChart3, Settings, Sun, Moon, Cloud, LogOut, RefreshCw, Download, CalendarDays, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { getPwaSpaceFromPathname, getSpaceLogoUrl, type PwaSpaceId } from '../../config/pwaSpaces';
import { useTranslation } from '../../i18n';
import { useAuth, useSyncStatus } from '../../context/AuthContext';
import { LanguageToggle } from './LanguageToggle';
import { MobileDock } from './MobileDock';

export type TabType = 'today' | 'spaces' | 'progress' | 'settings';

interface NavbarProps {
  streakCount: number;
  isTvMode: boolean;
  onToggleTvMode: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  activePwaSpace?: PwaSpaceId;
  onInstallSpacePwa?: (spaceId: PwaSpaceId) => Promise<string>;
}

const TABS = [
  { path: '/today', id: 'today', labelKey: 'navToday' as const, icon: Home },
  { path: '/spaces', id: 'spaces', labelKey: 'navSpaces' as const, icon: LayoutGrid },
  { path: '/calendar', id: 'calendar', labelKey: 'navCalendar' as const, icon: CalendarDays },
  { path: '/progress', id: 'progress', labelKey: 'navProgress' as const, icon: BarChart3 },
  { path: '/settings', id: 'settings', labelKey: 'navSettings' as const, icon: Settings },
];

export const Navbar: React.FC<NavbarProps> = ({
  theme = 'dark',
  onToggleTheme,
  activePwaSpace,
  onInstallSpacePwa,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const { user, openAuthModal, signOut, triggerSync } = useAuth();
  const { syncStatus, syncError, pendingCount, lastSyncedAt } = useSyncStatus();
  const currentPath = location.pathname;
  const currentSpace = getPwaSpaceFromPathname(currentPath);
  const homeArea = currentPath.startsWith("/home");
  const workArea = currentPath.startsWith("/work");
  const plansArea = currentPath.startsWith("/plans");
  const financeArea = currentPath.startsWith("/finance");
  const marsaArea = currentPath.startsWith("/marsa");
  const worshipArea = currentPath.startsWith("/worship");
  const healthArea = currentPath.startsWith("/health");
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const desktopNavRef = useRef<HTMLElement>(null);
  const desktopTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [desktopIndicator, setDesktopIndicator] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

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
    if (currentPath.startsWith('/calendar')) return '/calendar';
    if (currentPath.startsWith('/stats') || currentPath.startsWith('/progress')) return '/progress';
    if (currentPath.startsWith('/settings')) return '/settings';
    return '/today';
  };

  const activeTabPath = getActiveTabPath();

  useEffect(() => {
    if (workArea || plansArea || (typeof window !== 'undefined' && window.innerWidth < 768)) {
      return;
    }
    const updateIndicator = () => {
      const activeBtn = desktopTabRefs.current[activeTabPath] || desktopTabRefs.current['/today'];
      const nav = desktopNavRef.current;
      if (activeBtn && nav) {
        const navRect = nav.getBoundingClientRect();
        const btnRect = activeBtn.getBoundingClientRect();
        setDesktopIndicator({
          left: btnRect.left - navRect.left,
          width: btnRect.width,
          opacity: 1,
        });
      }
    };

    const raf = requestAnimationFrame(updateIndicator);
    window.addEventListener('resize', updateIndicator);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateIndicator);
    };
  }, [currentPath, activeTabPath, workArea, plansArea]);

  return (
    <>
      <header
        className={`app-global-navbar ${workArea || plansArea ? "hidden" : homeArea ? "home-navbar home-theme hidden md:block" : financeArea || marsaArea || healthArea ? "hidden md:block" : ""} ${worshipArea ? "worship-navbar" : ""} sticky top-0 z-[var(--z-nav)] w-full rounded-none border-b border-border-default bg-bg-surface/90 text-text-primary backdrop-blur-xl transition-colors`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
          {/* Brand */}
          <div
            onClick={() => navigate('/today')}
            className="home-brand flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none group"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <img
                src={getSpaceLogoUrl(currentSpace ?? 'today')}
                alt={t('appName')}
                className="w-8 h-8 sm:w-9 sm:h-9 object-contain drop-shadow-sm"
              />
            </div>
            <div>
              <h1 className="home-brand-title text-base sm:text-lg font-black tracking-tight flex items-center gap-1.5 font-['Tajawal'] text-text-primary">
                {t('appName')} <span className="text-[10px] sm:text-xs home-brand-badge px-2 py-0.5 rounded-full font-bold bg-space-soft border border-space-border text-space-text">{t('appBadge')}</span>
              </h1>
              <p className="home-brand-slogan text-[10px] sm:text-[11px] font-medium hidden xs:block text-text-muted">{t('appSlogan')}</p>
            </div>
          </div>

          {/* Desktop Nav Items with Space-Aware Sliding Indicator */}
          <nav
            ref={desktopNavRef}
            role="navigation"
            aria-label="شريط التنقل الرئيسي"
            className="hidden md:flex items-center gap-1 px-2 py-1.5 rounded-2xl relative border border-border-default bg-bg-subtle shadow-sm transition-colors"
          >
            <div
              className="nav-active-indicator absolute top-1.5 bottom-1.5 z-0 rounded-xl bg-space-primary shadow-md pointer-events-none transition-all duration-350 ease-[cubic-bezier(0.25,1,0.5,1)]"
              style={{
                left: `${desktopIndicator.left}px`,
                width: `${desktopIndicator.width}px`,
                opacity: desktopIndicator.opacity,
              }}
            />

            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.path === activeTabPath;
              return (
                <button
                  key={tab.id}
                  type="button"
                  ref={(el) => { desktopTabRefs.current[tab.path] = el; }}
                  onClick={() => navigate(tab.path)}
                  aria-label={t(tab.labelKey)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative z-[1] flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-sm transition-colors duration-200 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-space-primary/40 ${
                    isActive
                      ? 'text-space-primary-fg font-bold'
                      : 'text-text-muted hover:text-text-primary font-medium hover:bg-bg-surface/60'
                  }`}
                >
                  <Icon className={`w-4 h-4 transition-transform duration-200 ${isActive ? 'scale-110' : ''}`} />
                  <span>{t(tab.labelKey)}</span>
                </button>
              );
            })}
          </nav>

          {/* Quick Actions (Search Ctrl+K, Install Space, Calendar on mobile, Language, Theme, Cloud Sync) */}
          <div className="home-global-actions flex items-center gap-2">
            {/* Global Command Palette Trigger (Ctrl+K) */}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('lifeos:open-command-palette'))}
              aria-label={language === 'ar' ? 'بحث سريع وأوامر (Ctrl+K)' : 'Quick search (Ctrl+K)'}
              title={language === 'ar' ? 'بحث سريع وأوامر (Ctrl+K)' : 'Quick search (Ctrl+K)'}
              className="min-w-11 min-h-11 md:min-w-0 md:px-3 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline text-xs font-medium">
                {language === 'ar' ? 'بحث' : 'Search'}
              </span>
              <kbd dir="ltr" className="hidden md:inline-flex px-1.5 py-0.5 rounded border border-border-default bg-bg-surface text-[10px] font-mono font-bold text-text-muted">
                Ctrl K
              </kbd>
            </button>

            {/* Mobile-only Global Calendar shortcut */}
            <button
              type="button"
              onClick={() => navigate('/calendar')}
              aria-label={t('navCalendar')}
              title={t('navCalendar')}
              className={`md:hidden min-w-11 min-h-11 p-2 rounded-xl border flex items-center justify-center transition-all duration-200 active:scale-95 focus:outline-none focus:ring-2 focus:ring-space-primary/40 cursor-pointer ${
                activeTabPath === '/calendar'
                  ? 'border-space-primary bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
            </button>

            {/* Compact per-space PWA install action */}
            {onInstallSpacePwa && currentSpace && activePwaSpace !== currentSpace && (
              <button
                type="button"
                onClick={() => void onInstallSpacePwa(currentSpace)}
                aria-label={language === 'ar' ? 'تثبيت هذه المساحة كتطبيق' : 'Install this space as app'}
                title={language === 'ar' ? 'تثبيت هذه المساحة كتطبيق' : 'Install this space as app'}
                className="min-w-11 min-h-11 p-2 rounded-xl border border-space-border bg-space-soft text-space-text hover:opacity-90 flex items-center justify-center transition-all duration-200 active:scale-95 focus:outline-none focus:ring-2 focus:ring-space-primary/40 cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            {/* Language Switcher */}
            <div className="home-header-extra"><LanguageToggle /></div>

            {/* Dark/Light Mode Toggle */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
                title={theme === 'dark' ? 'التبديل إلى الوضع النهاري (Light Mode)' : 'التبديل إلى الوضع الليلي (Dark Mode)'}
                className="min-w-11 min-h-11 p-2 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-all duration-300 active:scale-90 relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-space-primary/40 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun key="sun-icon" className="w-4 h-4 text-warning-text theme-icon-animate" />
                ) : (
                  <Moon key="moon-icon" className="w-4 h-4 text-space-text theme-icon-animate" />
                )}
              </button>
            )}

            {/* Cloud Sync & User Profile */}
            <div className="relative">
              {user ? (
                <Popover open={isUserMenuOpen} onOpenChange={setIsUserMenuOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title={user.email}
                      className="min-h-11 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-space-soft border border-space-border hover:opacity-90 text-text-primary transition-all cursor-pointer"
                    >
                      <div className="w-5 h-5 rounded-full bg-space-primary flex items-center justify-center text-space-primary-fg font-bold text-[10px]">
                        {(user.user_metadata?.full_name || user.email || 'U')[0].toUpperCase()}
                      </div>
                      <span className="text-xs font-bold hidden lg:inline max-w-[80px] truncate">
                        {user.user_metadata?.full_name || user.email?.split('@')[0]}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          syncStatus === 'syncing'
                            ? 'bg-warning-base animate-ping'
                            : syncStatus === 'error'
                              ? 'bg-danger-base'
                              : syncStatus === 'synced'
                                ? 'bg-success-base'
                                : 'bg-text-muted'
                        }`}
                        title={
                          syncStatus === 'syncing'
                            ? 'جاري المزامنة...'
                            : syncStatus === 'error'
                              ? syncError || 'خطأ في المزامنة'
                              : syncStatus === 'synced'
                                ? 'اكتملت آخر محاولة مزامنة'
                                : 'محفوظ على الجهاز؛ المزامنة غير مؤكدة'
                        }
                      />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    sideOffset={8}
                    dir={language === 'ar' ? 'rtl' : 'ltr'}
                    className="w-64 rounded-2xl border border-border-default bg-bg-surface-elevated text-text-primary p-3 shadow-[var(--shadow-elevated)] font-['Tajawal'] text-xs z-[130]"
                  >
                    <div className="px-2 py-1.5 border-b border-border-default mb-2">
                      <p className="font-bold truncate">
                        {user.user_metadata?.full_name || user.email?.split('@')[0] || (language === 'ar' ? 'مستخدم' : 'User')}
                      </p>
                      <p className="text-[11px] truncate text-text-muted" dir="ltr">
                        {user.email}
                      </p>
                    </div>

                    <div
                      role="status"
                      className={`px-2 py-2 text-[11px] leading-relaxed break-words rounded-xl mb-1.5 ${
                        syncError
                          ? 'bg-danger-soft text-danger-text border border-danger-border'
                          : 'bg-bg-subtle text-text-secondary border border-border-subtle'
                      }`}
                    >
                      {syncError ||
                        (pendingCount > 0
                          ? `تعديلات لم تتزامن: ${pendingCount}`
                          : syncStatus === 'synced'
                            ? 'اكتملت آخر محاولة مزامنة'
                            : 'المزامنة غير مؤكدة؛ بياناتك على الجهاز')}
                      {lastSyncedAt && (
                        <p className="mt-1 text-[10.5px] text-text-muted">
                          آخر نجاح: {lastSyncedAt.toLocaleString('ar-EG')}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={syncStatus === 'syncing'}
                      onClick={() => {
                        void triggerSync();
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full min-h-11 flex items-center gap-2 px-2.5 py-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-all text-start cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-success-text ${
                          syncStatus === 'syncing' ? 'animate-spin' : ''
                        }`}
                      />
                      <span className="font-semibold">
                        {language === 'ar' ? 'مزامنة البيانات الآن' : 'Sync now'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void signOut();
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full min-h-11 flex items-center gap-2 px-2.5 py-2 rounded-xl text-danger-text hover:bg-danger-soft transition-all text-start mt-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-danger-text" />
                      <span className="font-semibold">
                        {language === 'ar' ? 'تسجيل الخروج' : 'Sign out'}
                      </span>
                    </button>
                  </PopoverContent>
                </Popover>
              ) : (
                <button
                  onClick={() => openAuthModal('signin')}
                  title="تسجيل الدخول لمزامنة البيانات بين الأجهزة"
                  className="min-h-11 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-space-soft hover:opacity-90 border border-space-border text-space-text text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{language === 'ar' ? 'مزامنة' : 'Sync'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Dock */}
      <MobileDock />
    </>
  );
};
