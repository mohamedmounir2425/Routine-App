import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import type { Locale } from 'antd/es/locale';
import { StyleProvider } from '@ant-design/cssinjs';
import { createApplicationTheme } from '../theme/applicationTheme';
import { AppFeedbackBridge } from './appFeedback';
import {
  normalizeSpaceId,
  normalizeThemePreset,
  type ThemePresetId,
  type ThemeSpaceId,
} from '../theme/themeTokens';

function readRootSpace(): ThemeSpaceId | undefined {
  if (typeof document === 'undefined') return undefined;
  return normalizeSpaceId(document.documentElement.getAttribute('data-space'));
}

function readRootPreset(): ThemePresetId {
  if (typeof document === 'undefined') return 'default';
  return normalizeThemePreset(document.documentElement.getAttribute('data-theme-preset'));
}

/** Accept settings as props so shared UI never depends on application context. */
export function UIProvider({
  mode,
  language,
  space,
  preset,
  children,
}: {
  mode: 'dark' | 'light';
  language: 'ar' | 'en';
  space?: ThemeSpaceId | null;
  preset?: ThemePresetId;
  children: ReactNode;
}) {
  const [observedSpace, setObservedSpace] = useState<ThemeSpaceId | undefined>(readRootSpace);
  const [observedPreset, setObservedPreset] = useState<ThemePresetId>(readRootPreset);
  const [antdLocale, setAntdLocale] = useState<Locale | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const loader =
      language === 'ar'
        ? import('antd/locale/ar_EG').then((m) => m.default)
        : import('antd/locale/en_US').then((m) => m.default);
    void loader.then((loc) => {
      if (active) setAntdLocale(loc);
    });
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => {
      setObservedSpace(readRootSpace());
      setObservedPreset(readRootPreset());
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-space', 'data-theme-preset'],
    });
    return () => observer.disconnect();
  }, []);

  const activeSpace = space ?? observedSpace;
  const activePreset = preset ?? observedPreset;

  const theme = useMemo(
    () => createApplicationTheme(mode, activeSpace, { preset: activePreset }),
    [mode, activeSpace, activePreset]
  );

  return (
    <StyleProvider layer>
      <ConfigProvider
        theme={theme}
        direction={language === 'ar' ? 'rtl' : 'ltr'}
        locale={antdLocale}
      >
        <AntdApp
          component={false}
          message={{ top: 18, maxCount: 3 }}
          notification={{
            placement: language === 'ar' ? 'topLeft' : 'topRight',
            maxCount: 3,
          }}
        >
          <AppFeedbackBridge />
          {children}
        </AntdApp>
      </ConfigProvider>
    </StyleProvider>
  );
}
