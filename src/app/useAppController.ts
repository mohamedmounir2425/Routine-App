import { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { db, updateUserSettings } from '../db/database';
import { DEFAULT_USER_SETTINGS } from '../db/seeds/tipsAndDefaults';
import {
  getLoadedDocumentManifestSpace,
  isIosBrowser,
  readAndPersistActivePwaSpace,
  type PwaSpaceId,
} from '../config/pwaSpaces';
import type { UserSettings } from '../types';
import { useAppTheme } from './useAppTheme';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallSpaceResult = 'prompted' | 'navigated' | 'ios-guide' | 'manual-guide';

/** Application lifecycle only. Space data and failures must not gate the shell. */
export function useAppController() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isTvMode, setIsTvMode] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<InstallPrompt | null>(null);
  const [promptSpaceId, setPromptSpaceId] = useState<PwaSpaceId | undefined>(undefined);
  const [activePwaSpace, setActivePwaSpace] = useState<PwaSpaceId | undefined>(() => readAndPersistActivePwaSpace());
  const { theme, setTheme, handleToggleTheme, handleSetTheme } = useAppTheme(settings, setSettings);

  const loadAppData = useCallback(async () => {
    setLoadError(null);
    try {
      // AuthProvider has already opened and initialized this account's database.
      const current = await db.settings.get('current_settings');
      if (current) {
        setSettings(current);
        if (current.theme) setTheme(current.theme);
      }
    } catch (error) {
      console.error('Application settings could not be loaded:', error);
      setLoadError('تعذر تحميل إعدادات التطبيق. تأكد من السماح بالتخزين المحلي ثم أعد المحاولة.');
    } finally {
      setIsLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    void loadAppData();
    const subscription = liveQuery(() => db.settings.get('current_settings')).subscribe({
      next: current => {
        if (current) {
          setSettings(current);
          if (current.theme) setTheme(current.theme);
        }
      },
      error: error => console.error('Settings subscription failed:', error),
    });
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as InstallPrompt);
      setPromptSpaceId(getLoadedDocumentManifestSpace() ?? 'today');
    };
    const handleAppInstalled = () => {
      const installed = getLoadedDocumentManifestSpace();
      setDeferredPrompt(null);
      setPromptSpaceId(undefined);
      if (installed) setActivePwaSpace(installed);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [loadAppData, setTheme]);

  const handleInstallSpacePwa = useCallback(async (spaceId: PwaSpaceId): Promise<InstallSpaceResult> => {
    const loadedManifestSpace = getLoadedDocumentManifestSpace();
    if (loadedManifestSpace !== spaceId) {
      window.location.assign(`/${spaceId}?install=1`);
      return 'navigated';
    }
    if (deferredPrompt && (!promptSpaceId || promptSpaceId === spaceId)) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
        setPromptSpaceId(undefined);
      }
      return 'prompted';
    }
    if (isIosBrowser()) {
      return 'ios-guide';
    }
    return 'manual-guide';
  }, [deferredPrompt, promptSpaceId]);

  const handleInstallPwa = useCallback(async () => {
    await handleInstallSpacePwa(getLoadedDocumentManifestSpace() ?? 'today');
  }, [handleInstallSpacePwa]);

  const handleUpdateSettings = async (next: UserSettings) => {
    const saved = await updateUserSettings(next);
    setSettings(saved);
  };

  return {
    isLoading, loadError, settings, isTvMode, setIsTvMode,
    deferredPrompt, promptSpaceId, activePwaSpace,
    theme, handleToggleTheme, handleSetTheme,
    handleInstallPwa, handleInstallSpacePwa,
    handleUpdateSettings, loadAppData,
  };
}
