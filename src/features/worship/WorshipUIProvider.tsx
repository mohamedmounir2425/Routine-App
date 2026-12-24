import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { App, ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import arEG from 'antd/locale/ar_EG';
import { createWorshipTheme, type WorshipPalette } from './worshipTheme';
import { normalizeThemePreset, type ThemePresetId } from '../../shared/theme/themeTokens';
import { loadWorshipSnapshot, type WorshipSnapshot } from './data/worshipRepository';

const PALETTE_KEY = 'worship_space_palette_v1';

interface WorshipDataContextValue {
  snapshot: WorshipSnapshot | null;
  loading: boolean;
  refresh: () => Promise<void>;
  lightMode: boolean;
  palette: WorshipPalette;
  togglePalette: () => void;
}

const WorshipDataContext = createContext<WorshipDataContextValue>({
  snapshot: null,
  loading: true,
  refresh: async () => {},
  lightMode: false,
  palette: 'olive',
  togglePalette: () => {},
});

export function useWorshipData() {
  return useContext(WorshipDataContext);
}

export function WorshipUIProvider({ children }: { children: ReactNode }) {
  const [lightMode, setLightMode] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('light')
  );
  const [preset, setPreset] = useState<ThemePresetId>(() =>
    typeof document !== 'undefined'
      ? normalizeThemePreset(document.documentElement.getAttribute('data-theme-preset'))
      : 'default'
  );
  const [palette, setPalette] = useState<WorshipPalette>(() => {
    try {
      return localStorage.getItem(PALETTE_KEY) === 'teal' ? 'teal' : 'olive';
    } catch {
      return 'olive';
    }
  });
  const [snapshot, setSnapshot] = useState<WorshipSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const data = await loadWorshipSnapshot();
    setSnapshot(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (palette === 'teal') {
      root.setAttribute('data-worship-palette', 'teal');
    } else {
      root.removeAttribute('data-worship-palette');
    }
    try {
      localStorage.setItem(PALETTE_KEY, palette);
    } catch {
      // ignore
    }
  }, [palette]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.add('worship-space-active');
    return () => {
      document.body.classList.remove('worship-space-active');
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setLightMode(document.documentElement.classList.contains('light'));
      setPreset(normalizeThemePreset(document.documentElement.getAttribute('data-theme-preset')));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme-preset'],
    });
    return () => observer.disconnect();
  }, []);

  const togglePalette = useCallback(() => {
    setPalette((prev) => (prev === 'olive' ? 'teal' : 'olive'));
  }, []);

  const worshipTheme = useMemo(
    () => createWorshipTheme(lightMode, palette, preset),
    [lightMode, palette, preset]
  );

  const ctxValue = useMemo(
    () => ({ snapshot, loading, refresh, lightMode, palette, togglePalette }),
    [snapshot, loading, refresh, lightMode, palette, togglePalette]
  );

  return (
    <WorshipDataContext.Provider value={ctxValue}>
      <StyleProvider layer>
        <ConfigProvider direction="rtl" locale={arEG} theme={worshipTheme}>
          <App className="worship-theme font-['Tajawal']">{children}</App>
        </ConfigProvider>
      </StyleProvider>
    </WorshipDataContext.Provider>
  );
}
