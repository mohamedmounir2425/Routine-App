import { useCallback, useEffect, useState } from 'react';

const HAPTICS_STORAGE_KEY = 'app_haptics_enabled_v1';
const HAPTICS_EVENT = 'app:haptics-changed';

export function isHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(HAPTICS_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent<boolean>(HAPTICS_EVENT, { detail: enabled }));
}

export function useHapticsEnabled(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => isHapticsEnabled());

  useEffect(() => {
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      setEnabled(typeof detail === 'boolean' ? detail : isHapticsEnabled());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === HAPTICS_STORAGE_KEY) {
        setEnabled(event.newValue !== 'false');
      }
    };

    window.addEventListener(HAPTICS_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(HAPTICS_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((next: boolean) => {
    setHapticsEnabled(next);
    setEnabled(next);
  }, []);

  return [enabled, update];
}

export function triggerHaptic(pattern: number | number[]): void {
  if (!isHapticsEnabled()) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore vibration errors on unsupported browsers
  }
}
