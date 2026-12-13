import React, { useEffect, useMemo, useState } from 'react';
import { Popover, Tooltip } from 'antd';
import { Bell, CheckCheck, Pin, Trash2, X } from 'lucide-react';
import {
  clearActivityNotifications,
  dismissNotification,
  loadNotifications,
  markAllNotificationsRead,
  subscribeNotifications,
  togglePinNotification,
  type StoredNotification,
} from './notificationCenterStore';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'الآن';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `منذ ${min} د`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `منذ ${hrs} س`;
  const days = Math.floor(hrs / 24);
  return `منذ ${days} يوم`;
}

export const NotificationCenterPopover: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'important' | 'activity'>('important');
  const [items, setItems] = useState<StoredNotification[]>(() => loadNotifications());

  useEffect(() => {
    const refresh = () => setItems(loadNotifications());
    return subscribeNotifications(refresh);
  }, []);

  const importantItems = useMemo(
    () => items.filter(i => i.tier === 'important' || i.pinned),
    [items]
  );
  const activityItems = useMemo(
    () => items.filter(i => i.tier === 'activity' && !i.pinned),
    [items]
  );
  const unreadCount = useMemo(() => items.filter(i => !i.read).length, [items]);
  const visibleList = tab === 'important' ? importantItems : activityItems;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && unreadCount > 0) {
      markAllNotificationsRead();
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={handleOpenChange}
      trigger="click"
      placement="bottomLeft"
      arrow={false}
      zIndex={1500}
      styles={{
        container: {
          padding: 0,
          background: 'transparent',
          boxShadow: 'none',
        },
      }}
      content={
        <div
          dir="rtl"
          className="home-theme flex w-[340px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border border-home-border bg-home-panel text-home-text shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-home-border px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <Bell size={14} className="text-home-accent" />
              <span>مركز الإشعارات</span>
            </div>
            <div className="flex items-center gap-1">
              {tab === 'activity' && activityItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearActivityNotifications()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-home-muted hover:bg-home-raised hover:text-rose-500"
                >
                  <Trash2 size={12} />
                  <span>مسح النشاط</span>
                </button>
              )}
              {items.some(i => !i.read) && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-home-accent hover:bg-home-raised"
                >
                  <CheckCheck size={12} />
                  <span>قراءة الكل</span>
                </button>
              )}
            </div>
          </div>

          {/* 2-Tier Tabs */}
          <div className="grid grid-cols-2 gap-1 border-b border-home-border bg-home-raised/60 p-1.5">
            <button
              type="button"
              onClick={() => setTab('important')}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition-all ${
                tab === 'important'
                  ? 'bg-home-panel text-home-text shadow-2xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <span>المهم</span>
              <span className="rounded-full bg-home-raised px-1.5 py-0.5 text-[10px]">
                {importantItems.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('activity')}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition-all ${
                tab === 'activity'
                  ? 'bg-home-panel text-home-text shadow-2xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <span>النشاط (24 س)</span>
              <span className="rounded-full bg-home-raised px-1.5 py-0.5 text-[10px]">
                {activityItems.length}
              </span>
            </button>
          </div>

          {/* List */}
          <div className="max-h-[320px] overflow-y-auto divide-y divide-home-border">
            {visibleList.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-home-muted">
                {tab === 'important'
                  ? 'لا توجد إشعارات مهمة حالياً (المهام المشتركة، الدعوات، ونفاد الخزين تظهر هنا).'
                  : 'لا يوجد نشاط عابر خلال آخر 24 ساعة.'}
              </div>
            ) : (
              visibleList.map(item => (
                <div
                  key={item.id}
                  className="group flex items-start justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-home-raised/45"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-home-selection text-[11px] font-extrabold text-home-selection-text">
                      {item.actorName.trim().charAt(0)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold text-home-text">
                        <span className="truncate">{item.actorName}</span>
                        <span className="text-[10px] font-normal text-home-muted">
                          · {formatRelativeTime(item.at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-home-muted">{item.detail}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-75 group-hover:opacity-100">
                    <Tooltip title={item.pinned ? 'إلغاء التثبيت' : 'تثبيت في المهم'}>
                      <button
                        type="button"
                        onClick={() => togglePinNotification(item.id)}
                        className={`grid size-6 place-items-center rounded-md hover:bg-home-raised ${
                          item.pinned ? 'text-amber-500' : 'text-home-muted'
                        }`}
                        aria-label="تثبيت الإشعار"
                      >
                        <Pin size={12} />
                      </button>
                    </Tooltip>
                    <Tooltip title="إخفاء">
                      <button
                        type="button"
                        onClick={() => dismissNotification(item.id)}
                        className="grid size-6 place-items-center rounded-md text-home-muted hover:bg-home-raised hover:text-rose-500"
                        aria-label="إخفاء الإشعار"
                      >
                        <X size={12} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-home-border bg-home-raised/40 px-3.5 py-2 text-[10.5px] text-home-muted">
            الإشعارات المهمة تُحفظ 30 يوماً، والنشاط اليومي يُنظف تلقائياً بعد 24 ساعة.
          </div>
        </div>
      }
    >
      <Tooltip title="مركز إشعارات المشاركة">
        <button
          type="button"
          aria-label="مركز الإشعارات"
          className="relative grid size-7 place-items-center rounded-lg border border-home-border bg-home-raised text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
        >
          <Bell size={13} />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -left-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </Tooltip>
    </Popover>
  );
};
