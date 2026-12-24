import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { App, ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import arEG from 'antd/locale/ar_EG';
import { createHomeTheme } from './homeTheme';
import { normalizeThemePreset, type ThemePresetId } from '../../shared/theme/themeTokens';

export type HomePalette = 'fresh' | 'warm';

const PALETTE_KEY = 'home_space_palette_v1';

interface HomePaletteContextValue {
  palette: HomePalette;
  setPalette: (next: HomePalette) => void;
  togglePalette: () => void;
}

const HomePaletteContext = createContext<HomePaletteContextValue>({
  palette: 'fresh',
  setPalette: () => {},
  togglePalette: () => {},
});

export function useHomePalette() {
  return useContext(HomePaletteContext);
}

export function HomeUIProvider({ children }: { children: ReactNode }) {
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'));
  const [preset, setPreset] = useState<ThemePresetId>(() =>
    normalizeThemePreset(document.documentElement.getAttribute('data-theme-preset'))
  );
  const [palette, setPaletteState] = useState<HomePalette>(() => {
    try {
      return localStorage.getItem(PALETTE_KEY) === 'warm' ? 'warm' : 'fresh';
    } catch {
      return 'fresh';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (palette === 'warm') {
      root.setAttribute('data-home-palette', 'warm');
    } else {
      root.removeAttribute('data-home-palette');
    }
    try {
      localStorage.setItem(PALETTE_KEY, palette);
    } catch {
      /* ignore storage errors */
    }
  }, [palette]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setLight(document.documentElement.classList.contains('light'));
      setPreset(normalizeThemePreset(document.documentElement.getAttribute('data-theme-preset')));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme-preset'],
    });
    return () => observer.disconnect();
  }, []);

  const setPalette = (next: HomePalette) => setPaletteState(next);
  const togglePalette = () => setPaletteState(prev => (prev === 'fresh' ? 'warm' : 'fresh'));

  // Recompute Ant Design tokens whenever light/dark, preset, or palette changes
  const homeTheme = useMemo(() => {
    const root = document.documentElement;
    if (palette === 'warm') root.setAttribute('data-home-palette', 'warm');
    else root.removeAttribute('data-home-palette');
    return createHomeTheme(light, preset);
  }, [light, palette, preset]);

  const ctx = useMemo(
    () => ({ palette, setPalette, togglePalette }),
    [palette]
  );

  return (
    <HomePaletteContext.Provider value={ctx}>
      <StyleProvider layer>
        <ConfigProvider direction="rtl" locale={arEG} theme={homeTheme}>
          <App className="home-theme font-home text-home-text">{children}</App>
        </ConfigProvider>
      </StyleProvider>
    </HomePaletteContext.Provider>
  );
}
