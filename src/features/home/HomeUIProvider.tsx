import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { App, ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import arEG from 'antd/locale/ar_EG';
import { createHomeTheme } from './homeTheme';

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
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const setPalette = (next: HomePalette) => setPaletteState(next);
  const togglePalette = () => setPaletteState(prev => (prev === 'fresh' ? 'warm' : 'fresh'));

  // Recompute Ant Design tokens whenever light/dark or palette changes
  const homeTheme = useMemo(() => {
    const root = document.documentElement;
    if (palette === 'warm') root.setAttribute('data-home-palette', 'warm');
    else root.removeAttribute('data-home-palette');
    return createHomeTheme(light);
  }, [light, palette]);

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
