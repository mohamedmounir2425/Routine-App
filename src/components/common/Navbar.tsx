import React, { useRef, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Popover } from 'antd';
import { Home, LayoutGrid, BarChart3, Settings, Sun, Moon, Cloud, LogOut, RefreshCw } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { LanguageToggle } from './LanguageToggle';
import { MobileDock } from './MobileDock';

export type TabType = 'today' | 'spaces' | 'progress' | 'settings';

interface NavbarProps {
  streakCount: number;
  isTvMode: boolean;
  onToggleTvMode: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

const TABS = [
  { path: '/today', id: 'today', labelKey: 'navToday' as const, icon: Home },
  { path: '/spaces', id: 'spaces', labelKey: 'navSpaces' as const, icon: LayoutGrid },
  { path: '/progress', id: 'progress', labelKey: 'navProgress' as const, icon: BarChart3 },
  { path: '/settings', id: 'settings', labelKey: 'navSettings' as const, icon: Settings },
];

export const Navbar: React.FC<NavbarProps> = ({
  theme = 'dark',
  onToggleTheme,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, syncStatus, syncError, pendingCount, lastSyncedAt, openAuthModal, signOut, triggerSync } = useAuth();
  const currentPath = location.pathname;
  const homeArea = currentPath.startsWith("/home");
  const worshipArea = currentPath.startsWith("/worship");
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
      currentPath.startsWith('/plans')
    ) {
      return '/spaces';
    }
    if (currentPath.startsWith('/stats') || currentPath.startsWith('/progress')) return '/progress';
    if (currentPath.startsWith('/settings')) return '/settings';
    return '/today';
  };

  const activeTabPath = getActiveTabPath();

  useEffect(() => {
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

    updateIndicator();
    const raf = requestAnimationFrame(updateIndicator);
    const timer = setTimeout(updateIndicator, 60);
    window.addEventListener('resize', updateIndicator);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', updateIndicator);
    };
  }, [currentPath, activeTabPath]);

  return (
    <>
      <header
        className={`${homeArea ? "home-navbar home-theme hidden md:block" : ""} ${worshipArea ? "worship-navbar" : ""} sticky top-0 z-[var(--z-nav)] w-full rounded-none border-b border-border-default bg-bg-surface/90 text-text-primary backdrop-blur-xl transition-colors`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
          {/* Brand */}
          <div
            onClick={() => navigate('/today')}
            className="home-brand flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none group"
          >
            <div className="home-brand-mark w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-space-primary p-0.5 shadow-lg group-hover:scale-105 transition-transform shrink-0">
              <div className="w-full h-full bg-bg-surface backdrop-blur-md rounded-[14px] flex items-center justify-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="5" fill="var(--space-primary)" />
                  <circle cx="12" cy="12" r="2.6" fill="var(--space-soft)" />
                  <path
                    d="M12 2.8v2.4M12 18.8v2.4M5.2 12H2.8M21.2 12h-2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
                    stroke="var(--space-text)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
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
              className="nav-active-indicator absolute top-1.5 bottom-1.5 rounded-xl bg-space-primary shadow-md pointer-events-none transition-all duration-350 ease-[cubic-bezier(0.25,1,0.5,1)]"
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
                  className={`relative z-[var(--z-base)] flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-sm transition-colors duration-200 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-space-primary/40 ${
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

          {/* Quick Actions (Language, Theme, Cloud Sync) */}
          <div className="home-global-actions flex items-center gap-2">
            {/* Language Switcher */}
            <div className="home-header-extra"><LanguageToggle /></div>

            {/* Dark/Light Mode Toggle */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
                title={theme === 'dark' ? 'التبديل إلى الوضع النهاري (Light Mode)' : 'التبديل إلى الوضع الليلي (Dark Mode)'}
                className="min-w-10 min-h-10 sm:min-w-11 sm:min-h-11 p-2 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-all duration-300 active:scale-90 relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-space-primary/40 cursor-pointer"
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
                <Popover
                  open={isUserMenuOpen}
                  onOpenChange={setIsUserMenuOpen}
                  trigger="click"
                  placement="bottomLeft"
                  arrow={false}
                  zIndex={130}
                  styles={{
                    container: {
                      padding: 0,
                      background: 'transparent',
                      boxShadow: 'none',
                    },
                  }}
                  content={
                    <div
                      dir="rtl"
                      className="w-64 rounded-2xl border border-border-default bg-bg-surface-elevated text-text-primary p-3 shadow-[var(--shadow-elevated)] font-['Tajawal'] text-xs"
                    >
                      <div className="px-2 py-1.5 border-b border-border-default mb-2">
                        <p className="font-bold truncate">
                          {user.user_metadata?.full_name || 'بطل الروتين'}
                        </p>
                        <p
                          className="text-[11px] truncate text-text-muted"
                          dir="ltr"
                        >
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
                        className="w-full min-h-11 flex items-center gap-2 px-2.5 py-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-all text-right cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-success-text ${
                            syncStatus === 'syncing' ? 'animate-spin' : ''
                          }`}
                        />
                        <span className="font-semibold">مزامنة البيانات الآن</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void signOut();
                          setIsUserMenuOpen(false);
                        }}
                        className="w-full min-h-11 flex items-center gap-2 px-2.5 py-2 rounded-xl text-danger-text hover:bg-danger-soft transition-all text-right mt-1 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5 text-danger-text" />
                        <span className="font-semibold">تسجيل الخروج</span>
                      </button>
                    </div>
                  }
                >
                  <button
                    type="button"
                    title={user.email}
                    className="min-h-10 sm:min-h-11 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-space-soft border border-space-border hover:opacity-90 text-text-primary transition-all cursor-pointer"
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
                </Popover>
              ) : (
                <button
                  onClick={() => openAuthModal('signin')}
                  title="تسجيل الدخول لمزامنة البيانات بين الأجهزة"
                  className="min-h-10 sm:min-h-11 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-space-soft hover:opacity-90 border border-space-border text-space-text text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">مزامنة</span>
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
