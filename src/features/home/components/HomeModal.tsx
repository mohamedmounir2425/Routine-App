import { useEffect, useRef, type KeyboardEventHandler, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { useBackClose } from '../../../hooks/useBackClose';

/** Common focus management, RTL portal theme, unified z-index & responsive bottom-drawer surface. */
export function HomeModal({
  open,
  onClose,
  title,
  children,
  width = 540,
  className = '',
  onKeyDown,
  keyboard = true,
  kind = 'form',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
  className?: string;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  keyboard?: boolean;
  /** `form` protects entered data from accidental backdrop taps; `details` exposes side margins and allows tap-outside dismiss. */
  kind?: 'details' | 'form';
}) {
  const content = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isDetails = kind === 'details';

  useBackClose(open, () => onCloseRef.current());

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      if (content.current?.contains(document.activeElement)) return;
      const field = content.current?.querySelector<HTMLElement>(
        'input:not([type="checkbox"]):not(:disabled), textarea:not(:disabled)'
      );
      (field ?? content.current?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (keyboard && event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, keyboard]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      onClick={(event) => {
        if (isDetails && event.target === event.currentTarget) onClose();
      }}
      className={`home-theme fixed inset-0 z-[var(--z-overlay)] flex items-center justify-center bg-[var(--bg-overlay)] p-4 backdrop-blur-[3px] max-md:items-end max-md:pb-0 ${isDetails ? 'max-md:px-3.5' : 'max-md:px-0'}`}
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <motion.div
        ref={content}
        dir="rtl"
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: `min(${width}px, calc(100vw - 24px))` }}
        className={`home-modal home-modal-content relative z-[var(--z-modal)] flex min-h-0 max-h-[calc(100dvh_-_48px)] flex-col overflow-hidden rounded-2xl border border-border-default bg-bg-surface-elevated shadow-[var(--shadow-elevated)] [&>header]:shrink-0 [&>footer]:shrink-0 [&>form]:min-h-0 max-md:max-h-[92dvh] max-md:rounded-t-3xl max-md:rounded-b-none max-md:pb-[env(safe-area-inset-bottom)] ${isDetails ? 'max-md:!w-full max-md:max-w-[calc(100vw-28px)]' : 'max-md:!w-full'} ${className}`}
        onKeyDown={onKeyDown}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 mb-1 h-1.5 w-11 shrink-0 rounded-full bg-border-strong md:hidden"
        />
        {children}
      </motion.div>
    </motion.div>,
    document.body
  );
}
