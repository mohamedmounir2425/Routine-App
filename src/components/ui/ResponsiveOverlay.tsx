import { useEffect, useRef, type KeyboardEventHandler, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, Trash2 } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useBackClose } from '../../hooks/useBackClose';
import { scrollFocusedFieldIntoView, useVisualViewport } from '../../hooks/useVisualViewport';
import { cn } from '../../lib/utils';
import { Button } from './button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from './drawer';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './sheet';

export interface ResponsiveOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * `modal`: Centered Dialog on desktop (`>= 768px`), bottom `Drawer` sheet on mobile (`< 768px`).
   * `side`: Left side `Sheet` on desktop (`>= 768px`), bottom `Drawer` sheet on mobile (`< 768px`).
   */
  /**
   * `details`: preview/detail/filter overlay — exposes clickable side margins on mobile and allows backdrop dismiss.
   * `form`: data-entry or destructive confirmation overlay — full width on mobile and protected from accidental outside taps.
   */
  kind?: 'details' | 'form';
  desktopVariant?: 'modal' | 'side';
  desktopClassName?: string;
  bodyClassName?: string;
  dir?: 'rtl' | 'ltr';
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}

/**
 * Automatically switches between native-feeling bottom `Drawer` sheets on mobile (`< 768px`)
 * and crisp `Dialog` / `Sheet` overlays on desktop (`>= 768px`).
 */
export function ResponsiveOverlay({
  open,
  onOpenChange,
  title,
  description,
  icon,
  children,
  footer,
  kind = 'details',
  desktopVariant = 'modal',
  desktopClassName,
  bodyClassName,
  dir = 'rtl',
  onKeyDown,
}: ResponsiveOverlayProps) {
  const isMobile = useIsMobile();
  const isForm = kind === 'form';
  const mobileBodyRef = useRef<HTMLDivElement>(null);
  const { viewportHeight, isKeyboardOpen } = useVisualViewport(open && isMobile);

  useBackClose(open, () => onOpenChange(false));

  useEffect(() => {
    if (!open || !isMobile || viewportHeight === null) return;
    const timer = window.setTimeout(() => scrollFocusedFieldIntoView(mobileBodyRef.current, 'auto'), 120);
    return () => window.clearTimeout(timer);
  }, [open, isMobile, viewportHeight]);

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} dismissible={!isForm} repositionInputs={false}>
        <DrawerContent
          dir={dir}
          variant={kind}
          onKeyDown={onKeyDown}
          onPointerDownOutside={isForm ? e => e.preventDefault() : undefined}
          onInteractOutside={isForm ? e => e.preventDefault() : undefined}
        >
          <DrawerHeader className="shrink-0 border-b border-border/70 pb-3 text-start">
            <div className="flex items-center gap-3">
              {icon}
              <div className="min-w-0 flex-1">
                <DrawerTitle className="truncate">{title}</DrawerTitle>
                {description && (
                  <DrawerDescription className="mt-0.5 line-clamp-2">
                    {description}
                  </DrawerDescription>
                )}
              </div>
            </div>
          </DrawerHeader>
          <div
            ref={mobileBodyRef}
            data-vaul-no-drag={isForm ? '' : undefined}
            onFocusCapture={() => {
              if (!isMobile || !isKeyboardOpen) return;
              window.requestAnimationFrame(() =>
                scrollFocusedFieldIntoView(mobileBodyRef.current, 'smooth')
              );
            }}
            className={cn(
              'min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 py-4 sm:px-5',
              bodyClassName
            )}
          >
            {children}
          </div>
          {footer && (
            <DrawerFooter className="shrink-0 border-t border-border/70 bg-muted/20 pt-3">
              {footer}
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  if (desktopVariant === 'side') {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="left"
          dir={dir}
          onKeyDown={onKeyDown}
          onPointerDownOutside={isForm ? e => e.preventDefault() : undefined}
          onInteractOutside={isForm ? e => e.preventDefault() : undefined}
          className={cn('flex w-full flex-col gap-0 p-0 sm:max-w-md', desktopClassName)}
        >
          <SheetHeader className="shrink-0 border-b border-border px-6 pt-5 pb-4 pe-14">
            <div className="flex items-center gap-3">
              {icon}
              <div className="min-w-0 flex-1">
                <SheetTitle className="truncate">{title}</SheetTitle>
                {description && <SheetDescription className="mt-0.5">{description}</SheetDescription>}
              </div>
            </div>
          </SheetHeader>
          <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5', bodyClassName)}>
            {children}
          </div>
          {footer && (
            <div className="shrink-0 border-t border-border bg-muted/25 px-6 py-4">{footer}</div>
          )}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={dir}
        onKeyDown={onKeyDown}
        onPointerDownOutside={isForm ? e => e.preventDefault() : undefined}
        onInteractOutside={isForm ? e => e.preventDefault() : undefined}
        className={cn('max-w-lg', desktopClassName)}
      >
        <DialogHeader className="shrink-0 border-b border-border pe-14">
          <div className="flex items-center gap-3">
            {icon}
            <div className="min-w-0 flex-1">
              <DialogTitle>{title}</DialogTitle>
              {description && <DialogDescription className="mt-0.5">{description}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>
        <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5', bodyClassName)}>
          {children}
        </div>
        {footer && <DialogFooter className="shrink-0">{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

export interface ConfirmOverlayProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  tone?: 'danger' | 'warning' | 'primary';
  icon?: ReactNode;
  busy?: boolean;
  dir?: 'rtl' | 'ltr';
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIRM_TONE_STYLES = {
  danger: {
    halo: 'bg-danger-soft text-danger-text border-danger-border ring-danger-soft/55',
    confirmBtn:
      'bg-danger-base text-text-on-accent hover:bg-danger-base/90 border border-transparent shadow-sm',
  },
  warning: {
    halo: 'bg-warning-soft text-warning-text border-warning-border ring-warning-soft/55',
    confirmBtn:
      'bg-danger-base text-text-on-accent hover:bg-danger-base/90 border border-transparent shadow-sm',
  },
  primary: {
    halo: 'bg-space-soft text-space-text border-space-border ring-space-soft/55',
    confirmBtn:
      'bg-space-primary text-space-primary-fg hover:bg-space-primary-hover border border-transparent shadow-sm',
  },
} as const;

/**
 * Sleek responsive confirmation overlay (full-width bottom `Drawer` on mobile,
 * compact centered `Dialog` on desktop) aligned with the app's design philosophy.
 */
export function ConfirmOverlay({
  open,
  title,
  description,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  destructive = true,
  tone,
  icon,
  busy = false,
  dir = 'rtl',
  onConfirm,
  onCancel,
}: ConfirmOverlayProps) {
  const isMobile = useIsMobile();
  const resolvedTone = tone ?? (destructive ? 'danger' : 'primary');
  const styles = CONFIRM_TONE_STYLES[resolvedTone];

  useBackClose(open, () => {
    if (!busy) onCancel();
  });

  const defaultIcon =
    resolvedTone === 'danger' ? (
      <Trash2 className="size-6" strokeWidth={2.1} />
    ) : resolvedTone === 'warning' ? (
      <AlertTriangle className="size-6" strokeWidth={2.1} />
    ) : (
      <AlertCircle className="size-6" strokeWidth={2.1} />
    );

  const heroContent = (
    <div className="flex flex-col items-center px-5 pt-6 pb-4 text-center">
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        className={cn(
          'mb-3.5 grid size-14 shrink-0 place-items-center rounded-2xl border ring-8',
          styles.halo
        )}
      >
        {icon ?? defaultIcon}
      </motion.div>
    </div>
  );

  const actionsFooter = (
    <div className="grid w-full grid-cols-2 gap-2.5 px-5 pt-2 pb-5">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={onCancel}
        className="h-11 rounded-xl border-border-default bg-bg-surface text-[13px] font-bold text-text-primary hover:bg-bg-subtle"
      >
        {cancelLabel}
      </Button>
      <Button
        type="button"
        disabled={busy}
        onClick={onConfirm}
        className={cn('h-11 rounded-xl text-[13px] font-bold', styles.confirmBtn)}
      >
        {confirmLabel}
      </Button>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={next => {
          if (!next && !busy) onCancel();
        }}
        dismissible={false}
      >
        <DrawerContent
          dir={dir}
          variant="form"
          onPointerDownOutside={e => e.preventDefault()}
          onInteractOutside={e => e.preventDefault()}
          className="gap-0 bg-bg-surface-elevated p-0"
        >
          {heroContent}
          <DrawerHeader className="shrink-0 gap-1.5 px-5 pt-0 pb-3 text-center">
            <DrawerTitle className="text-center text-base font-extrabold leading-snug text-text-primary">
              {title}
            </DrawerTitle>
            {description && (
              <DrawerDescription className="mx-auto max-w-xs text-center text-xs leading-relaxed text-text-secondary">
                {description}
              </DrawerDescription>
            )}
          </DrawerHeader>
          <div className="shrink-0">{actionsFooter}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next && !busy) onCancel();
      }}
    >
      <DialogContent
        dir={dir}
        hideCloseButton
        onPointerDownOutside={e => e.preventDefault()}
        onInteractOutside={e => e.preventDefault()}
        className="max-w-sm gap-0 overflow-hidden rounded-3xl border border-border-default bg-bg-surface-elevated p-0 shadow-[var(--shadow-elevated)]"
      >
        {heroContent}
        <DialogHeader className="shrink-0 gap-1.5 px-6 pt-0 pb-3 text-center">
          <DialogTitle className="text-center text-[17px] font-extrabold leading-snug text-text-primary">
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className="mx-auto max-w-xs text-center text-[13px] leading-relaxed text-text-secondary">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="shrink-0">{actionsFooter}</div>
      </DialogContent>
    </Dialog>
  );
}
