import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { MarsaMood } from '../marsaModel';

/**
 * Chosen above Navbar (--z-nav: 40), MobileDock/BottomNavBar (z-40),
 * Navbar user Popover (130), and DevThemeSwitcher (--z-toast: 200),
 * while remaining below Sonner Toaster (9999).
 */
export const MARSA_OVERLAY_Z_INDEX = 250;

// Reference-counted scroll lock so chained overlays (e.g. Rest -> Return Bridge)
// keep body scrolling locked until the last Marsa overlay closes.
let activeModalLocks = 0;
let savedBodyOverflow: string | null = null;

export interface MarsaModalPortalProps {
  open: boolean;
  mood?: MarsaMood;
  ariaLabel: string;
  onClose: () => void;
  backdropStyle?: CSSProperties;
  children: ReactNode;
}

/**
 * Shared portal wrapper for all Marsa overlays/modals.
 * Escapes `<main className="relative z-10">` stacking context and MarsaSpace's
 * Auto-Dim opacity wrapper while carrying `data-space="marsa"` and
 * `data-marsa-mood` so CSS custom properties and themes work seamlessly.
 */
export function MarsaModalPortal({
  open,
  mood = 'heavy_pressure',
  ariaLabel,
  onClose,
  backdropStyle,
  children,
}: MarsaModalPortalProps) {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    if (activeModalLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeModalLocks += 1;

    return () => {
      activeModalLocks = Math.max(0, activeModalLocks - 1);
      if (activeModalLocks === 0) {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-space="marsa"
      data-marsa-mood={mood}
      dir="rtl"
      className="fixed inset-0 flex items-start justify-center p-4 sm:p-6 overflow-y-auto font-['Tajawal']"
      style={{
        zIndex: MARSA_OVERLAY_Z_INDEX,
        ...backdropStyle,
      }}
    >
      {children}
    </div>,
    document.body
  );
}
