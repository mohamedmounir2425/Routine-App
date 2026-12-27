import type { KeyboardEventHandler, ReactNode } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useBackClose } from '../../hooks/useBackClose';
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

  useBackClose(open, () => onOpenChange(false));

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} dismissible={!isForm}>
        <DrawerContent
          dir={dir}
          variant={kind}
          onKeyDown={onKeyDown}
          onPointerDownOutside={isForm ? e => e.preventDefault() : undefined}
          onInteractOutside={isForm ? e => e.preventDefault() : undefined}
        >
          <DrawerHeader className="border-b border-border/70 pb-3 text-start">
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
          <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4', bodyClassName)}>
            {children}
          </div>
          {footer && (
            <DrawerFooter className="border-t border-border/70 bg-muted/20 pt-3">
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
          <SheetHeader className="border-b border-border px-6 pt-5 pb-4 pe-14">
            <div className="flex items-center gap-3">
              {icon}
              <div className="min-w-0 flex-1">
                <SheetTitle className="truncate">{title}</SheetTitle>
                {description && <SheetDescription className="mt-0.5">{description}</SheetDescription>}
              </div>
            </div>
          </SheetHeader>
          <div className={cn('min-h-0 flex-1 overflow-y-auto px-6 py-5', bodyClassName)}>
            {children}
          </div>
          {footer && (
            <div className="border-t border-border bg-muted/25 px-6 py-4">{footer}</div>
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
        <DialogHeader className="border-b border-border pe-14">
          <div className="flex items-center gap-3">
            {icon}
            <div className="min-w-0 flex-1">
              <DialogTitle>{title}</DialogTitle>
              {description && <DialogDescription className="mt-0.5">{description}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>
        <div className={cn('min-h-0 flex-1 overflow-y-auto px-6 py-5', bodyClassName)}>
          {children}
        </div>
        {footer && <DialogFooter>{footer}</DialogFooter>}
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
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Responsive confirmation dialog (bottom `Drawer` on mobile, compact `Dialog` on desktop).
 */
export function ConfirmOverlay({
  open,
  title,
  description,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  destructive = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmOverlayProps) {
  return (
    <ResponsiveOverlay
      open={open}
      kind="form"
      onOpenChange={next => {
        if (!next && !busy) onCancel();
      }}
      title={title}
      description={description}
      desktopClassName="max-w-md"
      bodyClassName="py-2"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
            className="h-11 sm:h-10"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'default'}
            disabled={busy}
            onClick={onConfirm}
            className="h-11 sm:h-10"
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="sr-only">{description ?? title}</div>
    </ResponsiveOverlay>
  );
}
