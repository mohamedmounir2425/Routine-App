import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Sliders, LayoutGrid, Calendar, BarChart2, Palette, Bell, PlaySquare, ShieldCheck, Settings } from 'lucide-react';
import { UserSettings, TodayPreferences } from '../../types';
import type { PwaSpaceId } from '../../config/pwaSpaces';
import { DEFAULT_USER_SETTINGS } from '../../db/seeds/tipsAndDefaults';
import { SpacesSettings } from './components/SpacesSettings';
const TodayPreferencesSettings = lazy(() =>
  import('./components/TodayPreferencesSettings').then((m) => ({ default: m.TodayPreferencesSettings }))
);
const ProgressPreferencesSettings = lazy(() =>
  import('./components/ProgressPreferencesSettings').then((m) => ({ default: m.ProgressPreferencesSettings }))
);
const WorkoutVideoSettings = lazy(() =>
  import('./components/WorkoutVideoSettings').then((m) => ({ default: m.WorkoutVideoSettings }))
);
const AudioVoiceSettings = lazy(() =>
  import('./components/AudioVoiceSettings').then((m) => ({ default: m.AudioVoiceSettings }))
);
const DailyRemindersSettings = lazy(() =>
  import('./components/DailyRemindersSettings').then((m) => ({ default: m.DailyRemindersSettings }))
);
const AppearanceLanguageSettings = lazy(() =>
  import('./components/AppearanceLanguageSettings').then((m) => ({ default: m.AppearanceLanguageSettings }))
);
const BackupDataSettings = lazy(() =>
  import('./components/BackupDataSettings').then((m) => ({ default: m.BackupDataSettings }))
);
const SyncConflictsSettings = lazy(() =>
  import('./components/SyncConflictsSettings').then((m) => ({ default: m.SyncConflictsSettings }))
);
import { 
  getNotificationPermission, 
  requestNotificationPermission, 
  sendTestNotification 
} from '../../utils/reminderService';

interface Props {
  settings: UserSettings;
  onUpdateSettings: (newSettings: UserSettings) => void;
  onInstallPwa?: () => void;
  canInstallPwa?: boolean;
  onInstallSpacePwa?: (spaceId: PwaSpaceId) => Promise<string>;
  promptSpaceId?: PwaSpaceId;
  activePwaSpace?: PwaSpaceId;
  onRefreshData?: () => void;
  theme?: 'dark' | 'light';
  onSetTheme?: (theme: 'dark' | 'light') => void;
  isTvMode?: boolean;
  onToggleTvMode?: () => void;
}

type SettingsSection = 'all' | 'spaces' | 'today' | 'progress' | 'appearance' | 'notifications' | 'player' | 'data';

export const SettingsView: React.FC<Props> = ({
  settings,
  onUpdateSettings,
  onInstallPwa,
  canInstallPwa = false,
  onInstallSpacePwa,
  promptSpaceId,
  activePwaSpace,
  onRefreshData,
  theme = 'dark',
  onSetTheme,
  isTvMode = false,
  onToggleTvMode,
}) => {
  const [searchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState<SettingsSection>(() =>
    searchParams.get('tab') === 'data' ? 'data' : 'all'
  );
  const [notificationStatus, setNotificationStatus] = useState<string>(
    getNotificationPermission()
  );
  const [savedAlert, setSavedAlert] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    const focus = searchParams.get('focus');
    if (tab === 'data') {
      setActiveSection('data');
    }
    if (focus === 'conflicts') {
      let rafId = 0;
      let attempts = 0;
      const tryScroll = () => {
        const el = document.getElementById('sync-conflicts-section');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        attempts += 1;
        if (attempts < 10) {
          timer = window.setTimeout(() => {
            rafId = requestAnimationFrame(tryScroll);
          }, 120);
        }
      };
      let timer = window.setTimeout(() => {
        rafId = requestAnimationFrame(tryScroll);
      }, 120);
      return () => {
        window.clearTimeout(timer);
        if (rafId) cancelAnimationFrame(rafId);
      };
    }
  }, [searchParams]);

  const handleRequestNotification = async () => {
    const permission = await requestNotificationPermission();
    setNotificationStatus(permission);
    if (permission === 'granted') {
      await sendTestNotification();
    }
  };

  const handleSendTestNotification = async () => {
    if (notificationStatus === 'granted') {
      await sendTestNotification();
    } else {
      await handleRequestNotification();
    }
  };

  const handleToggle = (key: keyof UserSettings, val: unknown) => {
    const updated = { ...settings, [key]: val } as UserSettings;
    onUpdateSettings(updated);
    showSavedNotification();
  };

  const handleUpdateTodayPreferences = (todayPreferences: TodayPreferences) => {
    const updated = { ...settings, todayPreferences };
    onUpdateSettings(updated);
    showSavedNotification();
  };

  const handleResetDefaults = () => {
    onUpdateSettings({
      ...DEFAULT_USER_SETTINGS,
      theme,
    });
    showSavedNotification();
    if (onRefreshData) onRefreshData();
  };

  const showSavedNotification = () => {
    setSavedAlert(true);
    setTimeout(() => setSavedAlert(false), 2000);
  };

  const SECTIONS = [
    { id: 'all' as SettingsSection, label: 'الكل', icon: Sliders },
    { id: 'spaces' as SettingsSection, label: 'المساحات', icon: LayoutGrid },
    { id: 'today' as SettingsSection, label: 'اليوم', icon: Calendar },
    { id: 'progress' as SettingsSection, label: 'التقدم', icon: BarChart2 },
    { id: 'appearance' as SettingsSection, label: 'المظهر واللغة', icon: Palette },
    { id: 'notifications' as SettingsSection, label: 'التنبيهات', icon: Bell },
    { id: 'player' as SettingsSection, label: 'مشغل التمارين و PWA', icon: PlaySquare },
    { id: 'data' as SettingsSection, label: 'البيانات والنسخ', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 pb-20 w-full animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-text-primary font-tajawal tracking-tight flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-space-text shrink-0" />
            <span>الإعدادات والتخصيص</span>
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mt-1 font-tajawal">
            مركز التحكم الرئيسي: المساحات، تفضيلات اليوم، المظهر، الإشعارات، وتخصيص الحياة.
          </p>
        </div>

        {savedAlert && (
          <div className="px-4 py-2 bg-success-soft border border-success-border text-success-text rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in shrink-0">
            <Check className="w-4 h-4" />
            <span>تم حفظ الإعدادات بنجاح!</span>
          </div>
        )}
      </div>

      {/* Section Quick Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-border-default">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer select-none ${
                isActive
                  ? 'bg-space-soft border border-space-border text-space-text shadow-sm'
                  : 'text-text-muted hover:text-text-primary hover:bg-bg-subtle border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* Settings Grid */}
      <Suspense fallback={<div className="min-h-[30vh]" />}>
        <div className="space-y-6">
          {(activeSection === 'all' || activeSection === 'data') && <SyncConflictsSettings />}
          {/* 1. Spaces Configuration */}
          {(activeSection === 'all' || activeSection === 'spaces') && (
            <SpacesSettings
              settings={settings}
              onToggle={handleToggle}
            />
          )}

          {/* 2. Today Preferences */}
          {(activeSection === 'all' || activeSection === 'today') && (
            <TodayPreferencesSettings
              settings={settings}
              onUpdatePreferences={handleUpdateTodayPreferences}
            />
          )}

          {/* 3. Progress Architecture & Weights */}
          {(activeSection === 'all' || activeSection === 'progress') && (
            <ProgressPreferencesSettings
              settings={settings}
            />
          )}

          {/* 4. Appearance & Language */}
          {(activeSection === 'all' || activeSection === 'appearance') && (
            <AppearanceLanguageSettings
              theme={theme}
              onSetTheme={onSetTheme}
              isTvMode={isTvMode}
              onToggleTvMode={onToggleTvMode}
              canInstallPwa={canInstallPwa}
              onInstallPwa={onInstallPwa}
              enabledSpaces={settings.enabledSpaces}
              onInstallSpacePwa={onInstallSpacePwa}
              promptSpaceId={promptSpaceId}
              activePwaSpace={activePwaSpace}
            />
          )}

          {/* 5. Notifications & Reminders */}
          {(activeSection === 'all' || activeSection === 'notifications') && (
            <DailyRemindersSettings
              settings={settings}
              onToggle={handleToggle}
              notificationStatus={notificationStatus}
              onRequestNotification={handleRequestNotification}
              onSendTestNotification={handleSendTestNotification}
            />
          )}

          {/* 6. Exercise Player & Voice */}
          {(activeSection === 'all' || activeSection === 'player') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <WorkoutVideoSettings
                settings={settings}
                onToggle={handleToggle}
              />
              <AudioVoiceSettings
                settings={settings}
                onToggle={handleToggle}
              />
            </div>
          )}

          {/* 7. Data, Backup & Reset */}
          {(activeSection === 'all' || activeSection === 'data') && (
            <BackupDataSettings
              onRefreshData={onRefreshData}
              onResetDefaults={handleResetDefaults}
            />
          )}
        </div>
      </Suspense>
    </div>
  );
};
