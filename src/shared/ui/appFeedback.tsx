import type React from 'react';
import { toast } from 'sonner';

/**
 * Legacy bridge kept as a no-op so space-scoped UIProvider remains compatible
 * without pulling antd into the root application bundle.
 */
export const AppFeedbackBridge: React.FC = () => null;

export interface AppNotifyOptions {
  type?: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
  duration?: number;
  dir?: 'ltr' | 'rtl';
  actionLabel?: string;
  onAction?: () => void;
}

function toMs(durationSeconds: number): number {
  return Math.round(durationSeconds * 1000);
}

export const appFeedback = {
  success(content: string, duration = 2.4): void {
    if (typeof window === 'undefined') return;
    toast.success(content, { duration: toMs(duration) });
  },
  info(content: string, duration = 2.4): void {
    if (typeof window === 'undefined') return;
    toast.info(content, { duration: toMs(duration) });
  },
  warning(content: string, duration = 3.8): void {
    if (typeof window === 'undefined') return;
    toast.warning(content, { duration: toMs(duration) });
  },
  error(content: string, duration = 4.6): void {
    if (typeof window === 'undefined') return;
    toast.error(content, { duration: toMs(duration) });
  },
  notify({
    type = 'info',
    title,
    description,
    duration = 4.2,
    actionLabel,
    onAction,
  }: AppNotifyOptions): void {
    if (typeof window === 'undefined') return;
    toast[type](title, {
      description,
      duration: toMs(duration),
      ...(actionLabel && onAction
        ? {
            action: {
              label: actionLabel,
              onClick: onAction,
            },
          }
        : {}),
    });
  },
};
