import React, { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface WorshipBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Thumb-friendly mobile Bottom Sheet (and centered card on desktop)
 * with a blurred backdrop mask that dismisses smoothly on outside tap or Escape.
 */
export const WorshipBottomSheet: React.FC<WorshipBottomSheetProps> = ({
  open,
  onClose,
  title,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      dir="rtl"
    >
      {/* Blur Mask — tapping anywhere outside closes the sheet */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[var(--bg-overlay)] backdrop-blur-md cursor-pointer"
        aria-hidden="true"
      />

      {/* Sheet Container */}
      <div
        className="relative z-10 w-full sm:max-w-md rounded-t-[28px] sm:rounded-[26px] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-6 duration-200"
        style={{
          background: 'var(--w-sheet-bg)',
          border: '1px solid var(--w-border-strong)',
          color: 'var(--w-text)',
        }}
      >
        {/* Mobile Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <span
            className="w-10 h-1 rounded-full"
            style={{ background: 'var(--w-border-strong)' }}
            aria-hidden="true"
          />
        </div>

        {/* Header */}
        {title && (
          <div
            className="flex items-center justify-between gap-2 px-5 py-3.5"
            style={{ borderBottom: '1px solid var(--w-border)' }}
          >
            <div className="text-sm sm:text-base font-black flex items-center gap-2" style={{ color: 'var(--w-text)' }}>
              {title}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="min-w-11 min-h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                background: 'var(--w-surface-inset)',
                color: 'var(--w-text-muted)',
              }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="px-5 py-4 max-h-[75vh] overflow-y-auto">{children}</div>

        {/* Footer */}
        {footer && (
          <div
            className="px-5 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] sm:pb-4 flex items-center justify-end gap-2"
            style={{ borderTop: '1px solid var(--w-border)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
