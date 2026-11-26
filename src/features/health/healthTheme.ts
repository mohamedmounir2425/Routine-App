import { useState, useEffect } from 'react';
import { workspaceStorage } from '../../db/workspaceScope';

export type HealthThemeColor = 'emerald' | 'blue';

export const HEALTH_THEME_STORAGE_KEY = 'health_theme_color';

export function getHealthThemeColor(): HealthThemeColor {
  if (typeof window === 'undefined') return 'emerald';
  try {
    const saved = workspaceStorage.getItem(HEALTH_THEME_STORAGE_KEY);
    if (saved === 'blue' || saved === 'emerald') return saved;
  } catch {
    // fallback
  }
  return 'emerald';
}

export function setHealthThemeColor(color: HealthThemeColor): void {
  if (typeof window === 'undefined') return;
  try {
    workspaceStorage.setItem(HEALTH_THEME_STORAGE_KEY, color);
    window.dispatchEvent(new CustomEvent('health-theme-changed', { detail: color }));
    if (color === 'blue') {
      document.documentElement.setAttribute('data-health-theme', 'blue');
    } else {
      document.documentElement.removeAttribute('data-health-theme');
    }
  } catch {
    // ignore
  }
}

export function useHealthThemeColor() {
  const [themeColor, setThemeColorState] = useState<HealthThemeColor>(() => getHealthThemeColor());

  useEffect(() => {
    // Sync DOM attribute on mount
    if (themeColor === 'blue') {
      document.documentElement.setAttribute('data-health-theme', 'blue');
    } else {
      document.documentElement.removeAttribute('data-health-theme');
    }

    const handleThemeChange = (e: Event) => {
      const custom = e as CustomEvent<HealthThemeColor>;
      if (custom.detail) {
        setThemeColorState(custom.detail);
      }
    };

    window.addEventListener('health-theme-changed', handleThemeChange);
    return () => window.removeEventListener('health-theme-changed', handleThemeChange);
  }, [themeColor]);

  const updateThemeColor = (color: HealthThemeColor) => {
    setThemeColorState(color);
    setHealthThemeColor(color);
  };

  return {
    themeColor,
    setThemeColor: updateThemeColor,
    primaryColor: themeColor === 'blue' ? '#0066FF' : '#10b981',
    isBlue: themeColor === 'blue',
  };
}
