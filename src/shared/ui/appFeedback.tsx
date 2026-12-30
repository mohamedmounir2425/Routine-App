import { useEffect } from 'react';
import {
  App as AntdApp,
  Button,
  message as staticMessage,
  notification as staticNotification,
} from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import type { NotificationInstance } from 'antd/es/notification/interface';

let activeMessageApi: MessageInstance | null = null;
let activeNotificationApi: NotificationInstance | null = null;

export function registerAppFeedbackApis(
  msgApi: MessageInstance,
  notifApi: NotificationInstance
): void {
  activeMessageApi = msgApi;
  activeNotificationApi = notifApi;
}

export function clearAppFeedbackApis(): void {
  activeMessageApi = null;
  activeNotificationApi = null;
}

export const AppFeedbackBridge: React.FC = () => {
  const { message, notification } = AntdApp.useApp();
  useEffect(() => {
    registerAppFeedbackApis(message, notification);
    return () => clearAppFeedbackApis();
  }, [message, notification]);
  return null;
};

export interface AppNotifyOptions {
  type?: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
  duration?: number;
  dir?: 'ltr' | 'rtl';
  actionLabel?: string;
  onAction?: () => void;
}

function getMessageApi(): MessageInstance | null {
  if (typeof window === 'undefined') return null;
  return activeMessageApi ?? staticMessage;
}

function getNotificationApi(): NotificationInstance | null {
  if (typeof window === 'undefined') return null;
  return activeNotificationApi ?? staticNotification;
}

export const appFeedback = {
  success(content: string, duration = 2.4): void {
    const api = getMessageApi();
    if (!api) return;
    void api.success({
      content,
      duration,
      className: 'app-feedback-msg app-feedback-type-success',
    });
  },
  info(content: string, duration = 2.4): void {
    const api = getMessageApi();
    if (!api) return;
    void api.info({
      content,
      duration,
      className: 'app-feedback-msg app-feedback-type-info',
    });
  },
  warning(content: string, duration = 3.8): void {
    const api = getMessageApi();
    if (!api) return;
    void api.warning({
      content,
      duration,
      className: 'app-feedback-msg app-feedback-type-warning',
    });
  },
  error(content: string, duration = 4.6): void {
    const api = getMessageApi();
    if (!api) return;
    void api.error({
      content,
      duration,
      className: 'app-feedback-msg app-feedback-type-error',
    });
  },
  notify({
    type = 'info',
    title,
    description,
    duration = 4.2,
    dir,
    actionLabel,
    onAction,
  }: AppNotifyOptions): void {
    const api = getNotificationApi();
    if (!api) return;
    const key = `lifeos_notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const resolvedPlacement =
      dir === 'ltr' ? 'topRight' : dir === 'rtl' ? 'topLeft' : undefined;
    api[type]({
      key,
      message: title,
      description,
      duration,
      className: `app-feedback-notif app-feedback-type-${type}`,
      ...(resolvedPlacement ? { placement: resolvedPlacement } : {}),
      btn:
        actionLabel && onAction ? (
          <Button
            type="primary"
            size="small"
            className="app-feedback-action-btn"
            onClick={() => {
              api.destroy(key);
              onAction();
            }}
          >
            {actionLabel}
          </Button>
        ) : undefined,
    });
  },
};
