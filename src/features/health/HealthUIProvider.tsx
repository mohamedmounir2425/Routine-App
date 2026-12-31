import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import './health.tokens.css';

export type HealthPalette = 'vitality' | 'calm';

const HEALTH_PALETTE_KEY = 'health_palette_v1';

interface HealthUIContextValue {
  palette: HealthPalette;
  setPalette: (palette: HealthPalette) => void;
  togglePalette: () => void;
}

const HealthUIContext = createContext<HealthUIContextValue>({
  palette: 'vitality',
  setPalette: () => {},
  togglePalette: () => {},
});

export function HealthUIProvider({ children }: { children: ReactNode }) {
  const [palette, setPaletteState] = useState<HealthPalette>(() => {
    try {
      return localStorage.getItem(HEALTH_PALETTE_KEY) === 'calm' ? 'calm' : 'vitality';
    } catch {
      return 'vitality';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HEALTH_PALETTE_KEY, palette);
    } catch {
      // ignore storage errors
    }
    const root = document.documentElement;
    if (palette === 'calm') {
      root.dataset.healthPalette = 'calm';
    } else {
      delete root.dataset.healthPalette;
    }
    return () => {
      delete root.dataset.healthPalette;
    };
  }, [palette]);

  const setPalette = (next: HealthPalette) => setPaletteState(next);
  const togglePalette = () => setPaletteState((p) => (p === 'vitality' ? 'calm' : 'vitality'));

  return (
    <HealthUIContext.Provider value={{ palette, setPalette, togglePalette }}>
      {children}
    </HealthUIContext.Provider>
  );
}

export function useHealthPalette() {
  return useContext(HealthUIContext);
}
