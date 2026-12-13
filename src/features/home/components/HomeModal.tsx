import { useEffect, useRef, type KeyboardEventHandler, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Common focus management, RTL portal theme and responsive dialog surface. */
export function HomeModal({
  open,
  onClose,
  title,
  children,
  width = 540,
  className = '',
  onKeyDown,
  keyboard = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
  className?: string;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  keyboard?: boolean;
}) {
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const raf = requestAnimationFrame(() => {
      const field = content.current?.querySelector<HTMLElement>(
        'input:not([type="checkbox"]):not(:disabled), textarea:not(:disabled)'
      );
      (field ?? content.current?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (keyboard && event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, keyboard, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="home-theme fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px] max-[639.01px]:items-end max-[639.01px]:p-0"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={content}
        dir="rtl"
        style={{ width: `min(${width}px, calc(100vw - 24px))` }}
        className={`home-modal home-modal-content flex min-h-0 max-h-[calc(100dvh_-_48px)] flex-col rounded-2xl [&>header]:shrink-0 [&>footer]:shrink-0 [&>form]:min-h-0 max-[639.01px]:max-h-[92dvh] max-[639.01px]:!w-full max-[639.01px]:rounded-b-none ${className}`}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
