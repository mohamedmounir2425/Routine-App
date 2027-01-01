import { useState, lazy, Suspense, useEffect, useMemo } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAppController, type InstallSpaceResult } from './app/useAppController';
import { Navbar } from './components/common/Navbar';
import { SpaceContextBar } from './components/layout/SpaceContextBar';
import { WorkspaceBootSkeleton } from './components/layout/WorkspaceBootSkeleton';
import { getPwaSpaceConfig, getSpaceFaviconUrl, isPwaSpaceId, type PwaSpaceId } from './config/pwaSpaces';
import { useAuth } from './context/AuthContext';
import { CURRENT_WORKSPACE, canAccessProtectedSpace } from './db/workspaceScope';
import { DevThemeSwitcher } from './components/dev/DevThemeSwitcher';
import { DevDemoBanner } from './components/dev/DevDemoBanner';
import { Toaster } from './components/ui/sonner';
import { useHealthIntegration } from './features/health/public';
import { HealthProvider } from './features/health/ui';
import { SpaceBoundary } from './shared/ui/SpaceBoundary';
import { normalizeSpaceId, type CanonicalSpaceId } from './shared/theme/themeTokens';
import { useTranslation } from './i18n';
import type { NutritionRecipeAdapter } from './types/health';
import type { LifeSpaceId } from './types/spaces';
import { DEFAULT_TODAY_PREFERENCES, type TodayRhythmOptions } from './types/lifeOs';
import { useContextualSwipeNavigation } from './hooks/useContextualSwipeNavigation';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { ChordIndicatorPill } from './components/shortcuts/ChordIndicatorPill';
import { ConnectionSyncPill } from './components/sync/ConnectionSyncPill';
import { QuickNotesGlobalWidget } from './components/quickNotes/QuickNotesGlobalWidget';
import type { QuickNotesDockLayout } from './components/quickNotes/quickNotesWindowPrefs';

const GlobalCommandPalette = lazy(() =>
  import('./components/shortcuts/GlobalCommandPalette').then((m) => ({
    default: m.GlobalCommandPalette,
  }))
);
const GlobalShortcutsModal = lazy(() =>
  import('./components/shortcuts/GlobalShortcutsModal').then((m) => ({
    default: m.GlobalShortcutsModal,
  }))
);

const loadSpacesPage = () => import('./features/spaces');
const loadHealthSpace = () => import('./features/health');
const loadHomeSpace = () => import('./features/home');
const loadWorkSpace = () => import('./features/work');
const loadWorshipSpace = () => import('./features/worship');
const loadPlansSpace = () => import('./features/plans');
const loadFinanceSpace = () => import('./features/finance');
const loadMarsaSpace = () => import('./features/marsa');
const loadGlobalProgressSpace = () => import('./features/progress');
const loadTodayPage = () => import('./features/today');
const loadSettingsView = () => import('./features/settings');
const loadGlobalCalendarPage = () => import('./components/calendar/GlobalCalendarPage');

// Preload the active route chunk immediately alongside AuthContext/DB initialization
if (typeof window !== 'undefined') {
  const firstSeg = window.location.pathname.split('/')[1]?.toLowerCase() || 'today';
  const preloaderMap: Record<string, () => Promise<unknown>> = {
    today: loadTodayPage,
    spaces: loadSpacesPage,
    worship: loadWorshipSpace,
    health: loadHealthSpace,
    work: loadWorkSpace,
    home: loadHomeSpace,
    plans: loadPlansSpace,
    finance: loadFinanceSpace,
    marsa: loadMarsaSpace,
    progress: loadGlobalProgressSpace,
    calendar: loadGlobalCalendarPage,
    settings: loadSettingsView,
  };
  const preload = preloaderMap[firstSeg] ?? loadTodayPage;
  void preload();
}

const SpacesPage = lazy(() => loadSpacesPage().then(module => ({ default: module.SpacesPage })));
const SpacesOnboardingModal = lazy(() => loadSpacesPage().then(module => ({ default: module.SpacesOnboardingModal })));
const AuthModal = lazy(() => import('./components/auth/AuthModal').then(module => ({ default: module.AuthModal })));
const SpacePwaInstallModal = lazy(() => import('./components/common/SpacePwaInstallModal').then(module => ({ default: module.SpacePwaInstallModal })));

const HealthSpace = lazy(() => loadHealthSpace().then(module => ({ default: module.HealthSpace })));
const HomeSpace = lazy(() => loadHomeSpace().then(module => ({ default: module.HomeSpace })));
const WorkSpace = lazy(() => loadWorkSpace().then(module => ({ default: module.WorkSpace })));
const WorshipSpace = lazy(() => loadWorshipSpace().then(module => ({ default: module.WorshipSpace })));
const PlansSpace = lazy(() => loadPlansSpace().then(module => ({ default: module.PlansSpace })));
const FinanceSpace = lazy(() => loadFinanceSpace().then(module => ({ default: module.FinanceSpace })));
const MarsaSpace = lazy(() => loadMarsaSpace().then(module => ({ default: module.MarsaSpace })));
const GlobalProgressSpace = lazy(() => loadGlobalProgressSpace().then(module => ({ default: module.GlobalProgressSpace })));
const TodayPage = lazy(() => loadTodayPage().then(module => ({ default: module.TodayPage })));
const SettingsView = lazy(() => loadSettingsView().then(module => ({ default: module.SettingsView })));
const GlobalCalendarPage = lazy(() => loadGlobalCalendarPage().then(module => ({ default: module.GlobalCalendarPage })));

export function App() {
  const app = useAppController();
  const navigate = useNavigate();
  const homeEnabled = !!app.settings.enabledSpaces?.includes('home');
  const recipes = useMemo<NutritionRecipeAdapter>(()=>({
    enabled: homeEnabled,
    list: async()=> { if(!homeEnabled) throw new Error('فعّل مساحة المنزل'); return (await import('./features/home/public')).listNutritionRecipes(); },
    open: id=> { if(homeEnabled) navigate('/home/recipes?recipe='+encodeURIComponent(id)+'&returnTo=nutrition'); },
    create: ()=> { if(homeEnabled) navigate('/home/recipes?new=1&returnTo=nutrition'); },
  }),[homeEnabled,navigate]);
  const { loadError, isLoading, loadAppData } = app;
  if (loadError) {
    return <div role="alert" className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-bold">تعذر فتح بياناتك / Unable to load your data</h1>
      <p className="text-slate-400">{loadError}</p>
      <button className="rounded-xl px-5 py-3 bg-emerald-400 text-slate-950 font-bold" onClick={() => void loadAppData()}>إعادة المحاولة / Retry</button>
    </div>;
  }

  if (isLoading) {
    return <WorkspaceBootSkeleton variant="auto" />;
  }


  return <HealthProvider recipes={recipes} settings={app.settings} isTvMode={app.isTvMode}><AppContent app={app} /></HealthProvider>;
}

function AppContent({ app }: { app: ReturnType<typeof useAppController> }) {
  const location = useLocation();
  const isHomeSpace = location.pathname.startsWith('/home');
  const isWorkSpace = location.pathname.startsWith('/work');
  const { user, isConfigured, isOfflineWorkspace, isDemoMode, isAuthModalOpen } = useAuth();
  const isBlockedOnAuthGate =
    (isWorkSpace || isHomeSpace) &&
    !canAccessProtectedSpace({
      isConfigured,
      hasUser: Boolean(user),
      isOfflineWorkspace,
      workspaceScope: CURRENT_WORKSPACE,
      isDemoMode,
    });
  const isWorkClickUp =
    location.pathname.startsWith('/calendar') || isWorkSpace;
  const isPlansSpace = location.pathname.startsWith('/plans');
  const isFinanceSpace = location.pathname.startsWith('/finance');
  const isMarsaSpace = location.pathname.startsWith('/marsa');
  const isHealthSpace = location.pathname.startsWith('/health');
  const routeSpace: CanonicalSpaceId | undefined = normalizeSpaceId(location.pathname.split('/')[1]);
  const { settings, isTvMode, setIsTvMode, theme, handleToggleTheme, handleSetTheme,
    handleInstallPwa, handleInstallSpacePwa, deferredPrompt, promptSpaceId, activePwaSpace,
    handleUpdateSettings, loadAppData } = app;
  const [installGuideSpaceId, setInstallGuideSpaceId] = useState<PwaSpaceId | null>(null);
  const [quickNotesDock, setQuickNotesDock] = useState<QuickNotesDockLayout>(null);
  const triggerInstallSpacePwa = async (spaceId: PwaSpaceId): Promise<InstallSpaceResult> => {
    const result = await handleInstallSpacePwa(spaceId);
    if (result === 'ios-guide' || result === 'manual-guide') {
      setInstallGuideSpaceId(spaceId);
    }
    return result;
  };
  const { currentStreak, todayRoutine, startRoutinePlayback, isWorkoutActive } = useHealthIntegration();
  useContextualSwipeNavigation({ isWorkoutActive });
  const { paletteOpen, setPaletteOpen, shortcutsOpen, setShortcutsOpen, quickNotesOpen, setQuickNotesOpen, armedChord } =
    useGlobalShortcuts({
      enabledSpaces: settings.enabledSpaces,
      isWorkoutActive,
      isAuthBlocked: isBlockedOnAuthGate,
    });

  // Sync root `data-space` attribute with active route unless locked by DevThemeSwitcher
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.spaceDevLock === 'true') return;
    if (routeSpace) root.dataset.space = routeSpace;
    else delete root.dataset.space;
  }, [routeSpace]);

  // Dynamically sync browser tab favicon and title with active space
  const { language } = useTranslation();
  useEffect(() => {
    const activeSpaceId: PwaSpaceId = isPwaSpaceId(routeSpace) ? routeSpace : 'today';
    const spaceConfig = getPwaSpaceConfig(activeSpaceId);
    const faviconUrl = getSpaceFaviconUrl(activeSpaceId);
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      iconLink.type = 'image/png';
      document.head.appendChild(iconLink);
    }
    if (iconLink.getAttribute('href') !== faviconUrl) {
      iconLink.setAttribute('href', faviconUrl);
      iconLink.type = 'image/png';
    }
    if (routeSpace === 'finance') {
      document.title = language === 'ar' ? 'الماليات | أفق' : 'Finance | Ofoq';
    } else if (routeSpace === 'marsa') {
      document.title = language === 'ar' ? 'مِرسى | أفق' : 'Marsa | Ofoq';
    } else if (spaceConfig) {
      document.title = language === 'ar' ? spaceConfig.nameAr : spaceConfig.nameEn;
    }
  }, [routeSpace, language]);
  const handleCompleteOnboarding = (enabledSpaces: LifeSpaceId[], rhythmOptions?: TodayRhythmOptions) => {
    const basePrefs = settings.todayPreferences ?? DEFAULT_TODAY_PREFERENCES;
    void handleUpdateSettings({
      ...settings,
      enabledSpaces,
      hasCompletedOnboarding: true,
      ...(rhythmOptions
        ? {
            todayPreferences: {
              ...basePrefs,
              rhythmOptions: {
                ...basePrefs.rhythmOptions,
                ...rhythmOptions,
              },
            },
          }
        : {}),
    });
  };

  return (
    <div
      style={
        quickNotesDock
          ? quickNotesDock.side === 'right'
            ? { paddingRight: quickNotesDock.width }
            : { paddingLeft: quickNotesDock.width }
          : undefined
      }
      className={`min-h-screen bg-[#070b14] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950 font-tajawal relative overflow-x-hidden ${
        quickNotesDock?.isResizing ? '' : 'transition-[padding] duration-200'
      } ${isHomeSpace ? 'home-app' : ''} ${isTvMode ? 'tv-mode text-lg' : ''}`}
    >
      {/* Apple Liquid Glass Dynamic Ambient Fluid Mesh Background (isolated away from /marsa, /plans, and /work) */}
      {!isMarsaSpace && !isPlansSpace && !isWorkSpace && (
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div 
          className="liquid-orb-1 absolute -top-24 -right-24 w-[380px] sm:w-[520px] h-[380px] sm:h-[520px] rounded-full blur-[95px] sm:blur-[125px] transition-all duration-700 opacity-90"
          style={{
            background: theme === 'dark' 
              ? 'radial-gradient(circle, rgba(16, 185, 129, 0.25) 0%, rgba(5, 150, 105, 0.10) 60%, transparent 80%)' 
              : 'radial-gradient(circle, rgba(16, 185, 129, 0.09) 0%, rgba(167, 243, 208, 0.04) 50%, transparent 75%)',
          }}
        />
        <div 
          className="liquid-orb-2 absolute top-1/3 -left-28 w-[350px] sm:w-[480px] h-[350px] sm:h-[480px] rounded-full blur-[90px] sm:blur-[115px] transition-all duration-700 opacity-80"
          style={{
            background: theme === 'dark' 
              ? 'radial-gradient(circle, rgba(6, 182, 212, 0.20) 0%, rgba(14, 116, 144, 0.08) 60%, transparent 80%)' 
              : 'radial-gradient(circle, rgba(56, 189, 248, 0.07) 0%, rgba(224, 242, 254, 0.03) 50%, transparent 75%)',
          }}
        />
        <div 
          className="liquid-orb-3 absolute -bottom-20 right-1/4 w-[420px] sm:w-[550px] h-[420px] sm:h-[550px] rounded-full blur-[100px] sm:blur-[130px] transition-all duration-700 opacity-75"
          style={{
            background: theme === 'dark' 
              ? 'radial-gradient(circle, rgba(16, 185, 129, 0.16) 0%, rgba(99, 102, 241, 0.10) 50%, transparent 80%)' 
              : 'radial-gradient(circle, rgba(129, 140, 248, 0.07) 0%, rgba(224, 231, 255, 0.03) 50%, transparent 75%)',
          }}
        />
      </div>
      )}

      {/* Top Navbar */}
      <Navbar
        streakCount={currentStreak}
        isTvMode={isTvMode}
        onToggleTvMode={() => setIsTvMode(!isTvMode)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        activePwaSpace={activePwaSpace}
        onInstallSpacePwa={triggerInstallSpacePwa}
      />

      {/* Context Navigation Sub-Bar (Only active when inside a space) */}
      <SpaceContextBar />

      {/* Main Routed Container */}
      <main className={`flex-1 w-full mx-auto relative z-10 ${
        isMarsaSpace
          ? 'px-0 pt-0 pb-0'
          : isWorkSpace || isPlansSpace
            ? 'max-w-none px-0 pt-0 pb-16 md:pb-0'
            : isWorkClickUp
              ? 'max-w-[1800px] px-0 sm:px-3 pt-1 sm:pt-2 pb-24 md:pb-4'
              : 'max-w-7xl px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 md:pb-12'
      } ${isHomeSpace || isHealthSpace ? 'max-md:px-0 max-md:pt-0 max-md:pb-0' : ''} ${isFinanceSpace ? 'max-md:pt-0' : ''}`}>
        <SpaceBoundary
          key={location.pathname.split('/')[1]}
          onEmergencyBackup={async () => {
            const { exportCompleteBackup } = await import('./db/backup');
            const json = await exportCompleteBackup();
            const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `ofoq-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        ><Suspense fallback={<WorkspaceBootSkeleton variant={isWorkSpace ? 'work' : 'app'} compact />}><Routes>
          {/* Canonical Today Route */}
          <Route path="/" element={<Navigate to="/today" replace />} />
          <Route
            path="/today"
            element={<TodayPage onStartRoutine={(r) => startRoutinePlayback(r)} />}
          />

          {/* Spaces Master Directory */}
          <Route
            path="/spaces"
            element={
              <SpacesPage
                enabledSpaces={settings.enabledSpaces}
                streakCount={currentStreak}
                todayRoutineName={todayRoutine?.name}
                onStartRoutine={() => todayRoutine && startRoutinePlayback(todayRoutine)}
                activePwaSpace={activePwaSpace}
                onInstallSpacePwa={triggerInstallSpacePwa}
              />
            }
          />

          {/* 🕌 Worship Space */}
          <Route path="/worship/*" element={<WorshipSpace />} />

          <Route path="/health/*" element={<HealthSpace theme={theme} onToggleTheme={handleToggleTheme} />} />

          {/* 💼 Work Space */}
          <Route path="/work/*" element={<WorkSpace theme={theme} onToggleTheme={handleToggleTheme} />} />

          {/* 🏠 Home Space */}
          <Route path="/home/*" element={<HomeSpace theme={theme} onToggleTheme={handleToggleTheme} />} />

          {/* 🎯 Plans Space */}
          <Route path="/plans/*" element={<PlansSpace theme={theme} onToggleTheme={handleToggleTheme} />} />

          {/* 💰 Finance Space */}
          <Route path="/finance/*" element={<FinanceSpace theme={theme} onToggleTheme={handleToggleTheme} />} />

          {/* ⚓ Marsa Space */}
          <Route path="/marsa/*" element={<MarsaSpace theme={theme} onToggleTheme={handleToggleTheme} />} />

          {/* 📊 Global Progress */}
          <Route path="/progress/*" element={<GlobalProgressSpace />} />

          {/* 📅 Global ClickUp Calendar */}
          <Route path="/calendar" element={<GlobalCalendarPage />} />

          {/* Legacy Redirects */}
          <Route path="/exercises" element={<Navigate to="/health/exercises" replace />} />
          <Route path="/planner" element={<Navigate to="/health/plans" replace />} />
          <Route path="/stats" element={<Navigate to="/progress" replace />} />

          {/* Settings */}
          <Route
            path="/settings"
            element={
              <SettingsView
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onInstallPwa={handleInstallPwa}
                canInstallPwa={!!deferredPrompt}
                onInstallSpacePwa={triggerInstallSpacePwa}
                promptSpaceId={promptSpaceId}
                activePwaSpace={activePwaSpace}
                onRefreshData={loadAppData}
                theme={theme}
                onSetTheme={handleSetTheme}
                isTvMode={isTvMode}
                onToggleTvMode={() => setIsTvMode(!isTvMode)}
              />
            }
          />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes></Suspense></SpaceBoundary>
      </main>

      {/* Spaces First-Launch Onboarding Modal */}
      {!settings.hasCompletedOnboarding && !isBlockedOnAuthGate && (
        <Suspense fallback={null}>
          <SpacesOnboardingModal isOpen onSave={handleCompleteOnboarding} />
        </Suspense>
      )}

      {/* Per-Space PWA Install Modal & Guide */}
      {(installGuideSpaceId !== null || location.search.includes('install=1')) && (
        <Suspense fallback={null}>
          <SpacePwaInstallModal
            guideSpaceId={installGuideSpaceId}
            onCloseGuide={() => setInstallGuideSpaceId(null)}
            promptSpaceId={promptSpaceId}
            canPrompt={!!deferredPrompt}
            activePwaSpace={activePwaSpace}
            onInstallSpacePwa={triggerInstallSpacePwa}
          />
        </Suspense>
      )}

      {/* Cloud Authentication Modal */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}

      {/* Global Consumer-App Toast Notifications */}
      <Toaster />

      {/* Global Shortcuts: Command Palette (Ctrl+K), Cheat-Sheet (?), and Chord Pill */}
      {paletteOpen && (
        <Suspense fallback={null}>
          <GlobalCommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            enabledSpaces={settings.enabledSpaces}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenShortcuts={() => {
              setPaletteOpen(false);
              setShortcutsOpen(true);
            }}
          />
        </Suspense>
      )}
      {shortcutsOpen && (
        <Suspense fallback={null}>
          <GlobalShortcutsModal
            open={shortcutsOpen}
            onOpenChange={setShortcutsOpen}
            currentPathname={location.pathname}
          />
        </Suspense>
      )}
      <ChordIndicatorPill active={armedChord} enabledSpaces={settings.enabledSpaces} />

      {/* Global Offline / Pending Sync / Conflict Status Pill */}
      <ConnectionSyncPill />

      {/* Global Floating Quick Notes (Alt+N) */}
      <QuickNotesGlobalWidget
        open={quickNotesOpen}
        onOpenChange={setQuickNotesOpen}
        currentPathname={location.pathname}
        enabledSpaces={settings.enabledSpaces}
        language={language}
        userId={user?.id}
        hidden={isBlockedOnAuthGate || isWorkoutActive || isTvMode}
        onDockLayoutChange={setQuickNotesDock}
      />

      {/* DEV-only collapsible theme preview tool */}
      {import.meta.env.DEV && (
        <DevThemeSwitcher theme={theme} onSetTheme={handleSetTheme} routeSpace={routeSpace} />
      )}
      {import.meta.env.DEV && isDemoMode && <DevDemoBanner />}

    </div>
  );
}

export default App;
