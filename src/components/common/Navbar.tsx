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
  const healthArea = currentPath.startsWith("/health");
  const workArea = currentPath.startsWith("/work");
  const plansArea = currentPath.startsWith("/plans");
  const isLight = theme === 'light';
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const spaceAccent = homeArea
    ? 'from-emerald-500 to-teal-500 shadow-emerald-500/25'
    : worshipArea
      ? 'from-amber-500 to-orange-500 shadow-amber-500/25'
      : healthArea
        ? 'from-cyan-500 to-emerald-500 shadow-cyan-500/25'
        : workArea
          ? 'from-indigo-500 to-sky-500 shadow-indigo-500/25'
          : plansArea
            ? 'from-violet-500 to-fuchsia-500 shadow-violet-500/25'
            : 'from-emerald-500 to-teal-500 shadow-emerald-500/25';

  const brandGradient = homeArea
    ? 'from-emerald-500 via-teal-400 to-cyan-300 shadow-emerald-500/25'
    : worshipArea
      ? 'from-amber-500 via-orange-400 to-yellow-300 shadow-amber-500/25'
      : healthArea
        ? 'from-cyan-500 via-teal-400 to-emerald-300 shadow-cyan-500/25'
        : workArea
          ? 'from-indigo-500 via-blue-400 to-sky-300 shadow-indigo-500/25'
          : plansArea
            ? 'from-violet-500 via-purple-400 to-fuchsia-300 shadow-violet-500/25'
            : 'from-emerald-500 via-teal-400 to-cyan-300 shadow-emerald-500/25';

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
        className={`${homeArea ? "home-navbar home-theme hidden md:block" : ""} ${worshipArea ? "worship-navbar" : ""} sticky top-0 z-40 w-full rounded-none border-b backdrop-blur-xl transition-colors ${
          isLight
            ? 'border-slate-200/85 bg-white/85 text-slate-900'
            : 'border-white/10 bg-slate-950/80 text-white'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
          {/* Brand */}
          <div 
            onClick={() => navigate('/today')}
            className="home-brand flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none group"
          >
            <div className={`home-brand-mark w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr ${brandGradient} p-0.5 shadow-lg group-hover:scale-105 transition-transform shrink-0`}>
              <div className={`w-full h-full backdrop-blur-md rounded-[14px] flex items-center justify-center ${isLight ? 'bg-white/90' : 'bg-slate-950/85'}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="5" fill={isLight ? '#10B981' : '#34D399'} />
                  <circle cx="12" cy="12" r="2.6" fill={isLight ? '#D1FAE5' : '#CCFBF1'} />
                  <path
                    d="M12 2.8v2.4M12 18.8v2.4M5.2 12H2.8M21.2 12h-2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
                    stroke={isLight ? '#0D9488' : '#2DD4BF'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
            <div>
              <h1 className={`home-brand-title text-base sm:text-lg font-black tracking-tight flex items-center gap-1.5 font-['Tajawal'] ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {t('appName')} <span className={`text-[10px] sm:text-xs home-brand-badge px-2 py-0.5 rounded-full font-bold ${isLight ? 'bg-emerald-500/10 text-emerald-700' : 'liquid-glass-pill text-emerald-400'}`}>{t('appBadge')}</span>
              </h1>
              <p className={`home-brand-slogan text-[10px] sm:text-[11px] font-medium hidden xs:block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{t('appSlogan')}</p>
            </div>
          </div>

          {/* Desktop Nav Items with Space-Aware Sliding Indicator */}
          <nav 
            ref={desktopNavRef}
            role="navigation"
            aria-label="شريط التنقل الرئيسي"
            className={`hidden md:flex items-center gap-1 px-2 py-1.5 rounded-2xl relative border transition-colors ${
              isLight
                ? 'bg-slate-100/90 border-slate-200/80 shadow-sm'
                : 'liquid-glass-dock border-white/10 shadow-xl'
            }`}
          >
            <div
              className={`nav-active-indicator absolute top-1.5 bottom-1.5 rounded-xl bg-gradient-to-r ${spaceAccent} shadow-md pointer-events-none transition-all duration-350 ease-[cubic-bezier(0.25,1,0.5,1)]`}
              style={{
                left: `${desktopIndicator.left}px`,
                width: `${desktopIndicator.width}px`,
                opacity: desktopIndicator.opacity,
              }}
            >
              <div className="absolute inset-0 rounded-xl bg-white/15 opacity-60" />
            </div>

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
                  className={`relative z-10 flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-sm transition-colors duration-200 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                    isActive
                      ? 'text-white font-bold'
                      : isLight
                        ? 'text-slate-600 hover:text-slate-900 font-medium hover:bg-black/5'
                        : 'text-slate-400 hover:text-white font-medium hover:bg-white/5'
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
                className={`p-1.5 sm:p-2 rounded-xl border transition-all duration-300 active:scale-90 relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80'
                    : 'liquid-glass-pill border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {theme === 'dark' ? (
                  <Sun key="sun-icon" className="w-4 h-4 text-amber-300 theme-icon-animate" />
                ) : (
                  <Moon key="moon-icon" className="w-4 h-4 text-indigo-500 theme-icon-animate" />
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
                  zIndex={2000}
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
                      className={`w-64 rounded-2xl border p-3 shadow-2xl font-['Tajawal'] text-xs ${
                        theme === 'light'
                          ? 'border-slate-200 bg-white text-slate-800'
                          : 'border-slate-700/80 bg-slate-900/95 text-slate-100 backdrop-blur-xl'
                      }`}
                    >
                      <div
                        className={`px-2 py-1.5 border-b mb-2 ${
                          theme === 'light' ? 'border-slate-200' : 'border-white/10'
                        }`}
                      >
                        <p className="font-bold truncate">
                          {user.user_metadata?.full_name || 'بطل الروتين'}
                        </p>
                        <p
                          className={`text-[11px] truncate ${
                            theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                          }`}
                          dir="ltr"
                        >
                          {user.email}
                        </p>
                      </div>

                      <div
                        role="status"
                        className={`px-2 py-2 text-[11px] leading-relaxed break-words rounded-xl mb-1.5 ${
                          syncError
                            ? theme === 'light'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-rose-500/10 text-rose-300'
                            : theme === 'light'
                              ? 'bg-slate-50 text-slate-600'
                              : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        {syncError ||
                          (pendingCount > 0
                            ? `تعديلات لم تتزامن: ${pendingCount}`
                            : syncStatus === 'synced'
                              ? 'اكتملت آخر محاولة مزامنة'
                              : 'المزامنة غير مؤكدة؛ بياناتك على الجهاز')}
                        {lastSyncedAt && (
                          <p
                            className={`mt-1 text-[10.5px] ${
                              theme === 'light' ? 'text-slate-400' : 'text-slate-400'
                            }`}
                          >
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
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl transition-all text-right cursor-pointer disabled:opacity-50 ${
                          theme === 'light'
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-200 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-emerald-500 ${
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
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl transition-all text-right mt-1 cursor-pointer ${
                          theme === 'light'
                            ? 'text-rose-600 hover:bg-rose-50'
                            : 'text-rose-300 hover:text-rose-200 hover:bg-rose-500/15'
                        }`}
                      >
                        <LogOut className="w-3.5 h-3.5 text-rose-500" />
                        <span className="font-semibold">تسجيل الخروج</span>
                      </button>
                    </div>
                  }
                >
                  <button
                    type="button"
                    title={user.email}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer ${
                      isLight
                        ? 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-500/60 text-slate-800'
                        : 'liquid-glass-pill border-emerald-500/30 hover:border-emerald-500/60 text-slate-200 hover:text-white'
                    }`}
                  >
                    <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 font-bold text-[10px]">
                      {(user.user_metadata?.full_name || user.email || 'U')[0].toUpperCase()}
                    </div>
                    <span className="text-xs font-bold hidden lg:inline max-w-[80px] truncate">
                      {user.user_metadata?.full_name || user.email?.split('@')[0]}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        syncStatus === 'syncing'
                          ? 'bg-amber-400 animate-ping'
                          : syncStatus === 'error'
                            ? 'bg-rose-400'
                            : syncStatus === 'synced'
                              ? 'bg-emerald-400'
                              : 'bg-slate-400'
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
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition-all shadow-sm shadow-emerald-500/10 cursor-pointer"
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
