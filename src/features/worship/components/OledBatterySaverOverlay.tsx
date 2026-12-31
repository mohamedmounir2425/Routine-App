import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Sun } from 'lucide-react';

interface OledBatterySaverOverlayProps {
  open: boolean;
  dhikrText: string;
  subtitleLabel?: string; // e.g., "أذكار الصباح · 4 / 24" or "الجولة 1"
  currentCount: number;
  targetCount: number; // 0 means infinity (سبحة حرة مفتوحة)
  onTap: (e: React.MouseEvent<HTMLDivElement>) => void;
  onExit: () => void;
}

/**
 * Pure #000000 AMOLED/OLED Battery Saver & Eyes-Free Blind-Tap Mode.
 * - Turns off ~95% of OLED pixels (#000000 background, zero bright chrome).
 * - 100% of the screen counts taps safely with zero risk of hitting Reset/Back by mistake.
 * - Auto-dims further after 3.5s of continuous blind tapping, and brightens gently whenever a new dhikr appears.
 * - Acquires Screen Wake Lock while open so the phone doesn't sleep mid-dhikr.
 * - Protected Double-Tap Exit button prevents accidental exits when tapping eyes-free.
 */
export const OledBatterySaverOverlay: React.FC<OledBatterySaverOverlayProps> = ({
  open,
  dhikrText,
  subtitleLabel,
  currentCount,
  targetCount,
  onTap,
  onExit,
}) => {
  const [exitArmed, setExitArmed] = useState(false);
  const [deepDim, setDeepDim] = useState(false);
  const [tapFlash, setTapFlash] = useState(false);
  const exitTimerRef = useRef<number | null>(null);
  const dimTimerRef = useRef<number | null>(null);

  // Acquire Screen Wake Lock so phone screen stays responsive during eyes-free dhikr
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };

    const requestLock = async () => {
      try {
        if (nav.wakeLock) {
          const lock = await nav.wakeLock.request('screen');
          if (cancelled) {
            void lock.release().catch(() => {});
          } else {
            wakeLock = lock;
          }
        }
      } catch {
        // WakeLock may fail on low battery or unsupported browser — safe to ignore
      }
    };
    void requestLock();

    return () => {
      cancelled = true;
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
    };
  }, [open]);

  // Gently brighten to readable dim level whenever dhikrText changes (new dhikr started!), then settle into deep dim
  useEffect(() => {
    if (!open) return;
    setDeepDim(false);
    if (dimTimerRef.current) window.clearTimeout(dimTimerRef.current);
    dimTimerRef.current = window.setTimeout(() => {
      setDeepDim(true);
    }, 4200);

    return () => {
      if (dimTimerRef.current) window.clearTimeout(dimTimerRef.current);
    };
  }, [open, dhikrText]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      if (dimTimerRef.current) window.clearTimeout(dimTimerRef.current);
    };
  }, []);

  if (!open || typeof document === 'undefined') return null;

  const handleExitButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (exitArmed) {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      setExitArmed(false);
      onExit();
      return;
    }
    setExitArmed(true);
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => {
      setExitArmed(false);
    }, 2200);
  };

  const handleSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    setTapFlash(true);
    window.setTimeout(() => setTapFlash(false), 110);

    // After first few taps on the same dhikr, keep deep battery-saving dimness
    if (!deepDim) {
      if (dimTimerRef.current) window.clearTimeout(dimTimerRef.current);
      dimTimerRef.current = window.setTimeout(() => setDeepDim(true), 2500);
    }

    onTap(e);
  };

  const contentOpacity = deepDim ? 0.26 : 0.46;

  return createPortal(
    <div
      dir="rtl"
      onClick={handleSurfaceTap}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onTap(e as unknown as React.MouseEvent<HTMLDivElement>);
        } else if (e.key === 'Escape') {
          onExit();
        }
      }}
      aria-label="وضع توفير البطارية — المس أي مكان في الشاشة للتسبيح"
      className="fixed inset-0 z-[3200] h-[100dvh] w-screen flex flex-col justify-between select-none cursor-pointer overflow-hidden font-['Tajawal']"
      style={{
        backgroundColor: '#000000',
        color: '#e6d8b5',
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingBottom: 'max(18px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Top Protected Exit Bar */}
      <div className="px-4 flex items-center justify-between">
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-bold transition-opacity duration-500"
          style={{ opacity: contentOpacity }}
        >
          <Moon size={13} strokeWidth={1.75} />
          <span>{subtitleLabel || 'وضع السكون وتوفير البطارية'}</span>
        </span>

        <button
          type="button"
          onClick={handleExitButtonClick}
          className="h-8 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
          style={{
            backgroundColor: exitArmed ? 'rgba(212, 173, 84, 0.16)' : 'rgba(255, 255, 255, 0.04)',
            border: `1px solid ${exitArmed ? 'rgba(212, 173, 84, 0.42)' : 'rgba(255, 255, 255, 0.1)'}`,
            color: exitArmed ? '#ecd086' : 'rgba(230, 216, 181, 0.5)',
          }}
        >
          <Sun size={13} strokeWidth={1.75} />
          <span>{exitArmed ? 'اضغط مرة أخرى للخروج' : 'خروج'}</span>
        </button>
      </div>

      {/* Center Minimal Dim Dhikr + Counter */}
      <div
        className="px-6 flex flex-col items-center justify-center text-center gap-6 my-auto transition-opacity duration-700 pointer-events-none"
        style={{ opacity: contentOpacity }}
      >
        {dhikrText && (
          <p
            onClick={(e) => {
              // Tapping anywhere still counts, while temporarily waking text brightness if user wants to read
              e.stopPropagation();
              setDeepDim(false);
              handleSurfaceTap(e as unknown as React.MouseEvent<HTMLDivElement>);
            }}
            className="dhikr-text max-w-lg text-lg sm:text-2xl font-bold leading-relaxed line-clamp-5 m-0 pointer-events-auto"
            style={{ color: '#e6d8b5' }}
          >
            {dhikrText}
          </p>
        )}

        {/* Crisp Dim Counter */}
        <div
          className={`font-mono text-6xl sm:text-7xl font-black tracking-wider transition-transform duration-100 ${
            tapFlash ? 'scale-105' : 'scale-100'
          }`}
          style={{ color: '#ecd086' }}
        >
          {currentCount}
          {targetCount > 0 && (
            <span className="text-2xl sm:text-3xl font-bold opacity-55"> / {targetCount}</span>
          )}
        </div>
      </div>

      {/* Bottom Whisper Hint */}
      <div
        className="px-6 text-center text-[11px] font-semibold pointer-events-none transition-opacity duration-700"
        style={{ opacity: deepDim ? 0.16 : 0.3 }}
      >
        الشاشة بالكامل مساحة نقر · الأزرار مقفولة ضد اللمس الخاطئ
      </div>
    </div>,
    document.body
  );
};
