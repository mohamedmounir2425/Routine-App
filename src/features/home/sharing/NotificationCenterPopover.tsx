import React, { useEffect, useMemo, useState } from 'react';
import { App, Drawer, Popover, Tooltip } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  ListChecks,
  Pin,
  Plus,
  ShoppingBasket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import { emptyShoppingDraft } from '../shopping/shoppingModel';
import { saveShoppingItem } from '../shopping/shoppingRepository';
import { markCloudNotificationsRead } from './homeRealtimeService';
import {
  clearActivityNotifications,
  dismissNotification,
  getActionableUnreadCount,
  isNotificationQuietMode,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  setNotificationQuietMode,
  subscribeNotifications,
  togglePinNotification,
  type StoredNotification,
} from './notificationCenterStore';
import { useSharedHome } from './SharedHomeContext';
import { useBackClose } from '../../../hooks/useBackClose';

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

function renderEventIcon(item: StoredNotification) {
  if (item.isOutOfStock || item.detail.includes('نفاد')) {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-rose-500/15 text-rose-500">
        <AlertTriangle size={14} />
      </span>
    );
  }
  switch (item.kind) {
    case 'share_invited':
    case 'share_responded':
    case 'share_permission_changed':
    case 'share_revoked':
      return (
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-500">
          <Users size={14} />
        </span>
      );
    case 'shopping_bought':
    case 'shopping_stocked':
      return (
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-500">
          <CheckCircle2 size={14} />
        </span>
      );
    case 'shopping_added':
    case 'shopping_deleted':
      return (
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-rose-500/12 text-rose-500">
          <ShoppingBasket size={14} />
        </span>
      );
    case 'task_toggled':
    case 'task_assigned':
      return (
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-500">
          <ListChecks size={14} />
        </span>
      );
    case 'inventory_added':
    case 'inventory_updated':
    default:
      return (
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <Archive size={14} />
        </span>
      );
  }
}

function useIsMobile(breakpointPx = 639): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(`(max-width: ${breakpointPx}px)`).matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${breakpointPx}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    if (mq.addEventListener) mq.addEventListener('change', update);
    else mq.addListener(update);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', update);
      else mq.removeListener(update);
    };
  }, [breakpointPx]);
  return isMobile;
}

export interface NotificationCenterPopoverProps {
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
}

export const NotificationCenterPopover: React.FC<NotificationCenterPopoverProps> = ({
  open: controlledOpen,
  onOpenChange,
}) => {
  const isMobile = useIsMobile(767);
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    pendingIncoming,
    availableSharedHomes,
    setActiveSharedOwnerId,
    respondToInvite,
    mutateSharedRow,
    sharedData,
  } = useSharedHome();

  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  useBackClose(isMobile && open, () => setOpen(false));
  const [tab, setTab] = useState<'important' | 'ambient'>('important');
  const [items, setItems] = useState<StoredNotification[]>(() => loadNotifications());
  const [quietMode, setQuietMode] = useState<boolean>(() => isNotificationQuietMode());
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const refresh = () => {
      setItems(loadNotifications());
      setQuietMode(isNotificationQuietMode());
    };
    return subscribeNotifications(refresh);
  }, []);

  const importantItems = useMemo(
    () => items.filter(i => i.tier !== 'ambient' || i.pinned),
    [items]
  );
  const ambientItems = useMemo(
    () => items.filter(i => i.tier === 'ambient' && !i.pinned),
    [items]
  );

  // Badge counts ONLY unread urgent/milestone items (plus pending invites not yet inside notifications)
  const unreadActionableCount = useMemo(
    () => getActionableUnreadCount(items),
    [items]
  );

  const visibleList = tab === 'important' ? importantItems : ambientItems;
  const hasUnreadInCurrentTab = visibleList.some(i => !i.read);

  const handleToggleQuiet = () => {
    const next = !quietMode;
    setNotificationQuietMode(next);
    setQuietMode(next);
    message.info(next ? 'تم تفعيل وضع الهدوء (كتم المنبثقات)' : 'تم تفعيل التنبيهات الفورية');
  };

  const handleMarkAllRead = () => {
    const targetIds = visibleList.filter(i => !i.read).map(i => i.id);
    markAllNotificationsRead(tab);
    if (user) void markCloudNotificationsRead(targetIds);
  };

  const handleItemClick = (item: StoredNotification) => {
    if (!item.read) {
      markNotificationRead(item.id);
      if (user) void markCloudNotificationsRead([item.id]);
    }
    if (item.roomOwnerId && currentUserId) {
      if (item.roomOwnerId === currentUserId) setActiveSharedOwnerId(null);
      else if (availableSharedHomes.some(h => h.ownerUserId === item.roomOwnerId)) {
        setActiveSharedOwnerId(item.roomOwnerId);
      }
    }
    if (item.targetRoute) {
      setOpen(false);
      navigate(item.targetRoute);
    }
  };

  const handleQuickAddOutOfStockToShopping = async (item: StoredNotification) => {
    const name = item.itemName?.trim();
    if (!name || busyId) return;
    setBusyId(item.id);
    try {
      const targetIsShared =
        Boolean(item.roomOwnerId && currentUserId && item.roomOwnerId !== currentUserId) &&
        sharedData?.ownerUserId === item.roomOwnerId &&
        sharedData?.permissions.shopping === 'edit';

      if (targetIsShared) {
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        await mutateSharedRow('shopping_items', id, 'upsert', {
          ...emptyShoppingDraft(),
          id,
          title: name,
          priority: 'high',
          storeContext: 'supermarket',
          sourceType: 'manual',
          quantityStocked: 0,
          boughtAt: null,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await saveShoppingItem({
          ...emptyShoppingDraft(),
          title: name,
          priority: 'high',
          storeContext: 'supermarket',
          sourceType: 'manual',
        });
      }
      markNotificationRead(item.id);
      message.success(`أُضيف «${name}» لقائمة المشتريات`);
    } catch {
      message.error('تعذر إضافة الصنف للمشتريات.');
    } finally {
      setBusyId('');
    }
  };

  const bellTrigger = (
    <button
      type="button"
      aria-label="الإشعارات"
      onClick={isMobile ? () => setOpen(true) : undefined}
      className="relative grid size-9.5 shrink-0 place-items-center rounded-xl border border-home-border bg-home-panel text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
    >
      {quietMode ? <BellOff size={16} className="text-home-muted" /> : <Bell size={16} />}
      {unreadActionableCount > 0 && (
        <span className="absolute -top-1 -left-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-danger-base px-1 text-[10px] font-extrabold tabular-nums text-on-accent shadow-xs">
          {unreadActionableCount > 9 ? '9+' : unreadActionableCount}
        </span>
      )}
    </button>
  );

  const panelBody = (
    <div
      dir="rtl"
      className={`home-theme flex flex-col overflow-hidden bg-home-panel text-home-text ${
        isMobile
          ? 'h-full w-full rounded-t-[24px] border-t border-home-border'
          : 'w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border border-home-border shadow-2xl'
      }`}
    >
      {isMobile && (
        <div className="flex justify-center pt-2.5 pb-1">
          <span aria-hidden="true" className="h-1 w-10 rounded-full bg-home-border-strong/70" />
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-home-border px-3.5 py-2.5">
        <div className="flex items-center gap-1.5 text-xs font-extrabold">
          <Bell size={14} className="text-home-accent" />
          <span>الإشعارات</span>
          {quietMode && (
            <span className="rounded-full bg-home-raised px-2 py-0.5 text-[10px] font-bold text-home-muted">
              وضع الهدوء
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Tooltip title={isMobile ? '' : quietMode ? 'تشغيل التنبيهات المنبثقة' : 'كتم المنبثقات (وضع الهدوء)'}>
            <button
              type="button"
              onClick={handleToggleQuiet}
              aria-label="تبديل وضع الهدوء"
              className={`grid size-7 place-items-center rounded-lg transition-colors ${
                quietMode
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'text-home-muted hover:bg-home-raised hover:text-home-text'
              }`}
            >
              {quietMode ? <BellOff size={13} /> : <Bell size={13} />}
            </button>
          </Tooltip>
          {tab === 'ambient' && ambientItems.length > 0 && (
            <button
              type="button"
              onClick={() => clearActivityNotifications()}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-home-muted hover:bg-home-raised hover:text-rose-500"
            >
              <Trash2 size={12} />
              <span>مسح</span>
            </button>
          )}
          {hasUnreadInCurrentTab && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-home-accent hover:bg-home-raised"
            >
              <CheckCheck size={12} />
              <span>قراءة الكل</span>
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="إغلاق الإشعارات"
              className="grid size-7 place-items-center rounded-lg bg-home-raised text-home-muted hover:text-home-text"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* 2 Clean Tabs: Important vs Ambient */}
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
          {importantItems.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                unreadActionableCount > 0
                  ? 'bg-danger-base text-on-accent'
                  : 'bg-bg-subtle text-text-muted'
              }`}
            >
              {importantItems.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('ambient')}
          className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition-all ${
            tab === 'ambient'
              ? 'bg-home-panel text-home-text shadow-2xs'
              : 'text-home-muted hover:text-home-text'
          }`}
        >
          <span>نشاط البيت (24 س)</span>
          {ambientItems.length > 0 && (
            <span className="rounded-full bg-home-raised px-1.5 py-0.5 text-[10px] tabular-nums text-home-muted">
              {ambientItems.length}
            </span>
          )}
        </button>
      </div>

      {/* Notification Items List */}
      <div className={`${isMobile ? 'flex-1' : 'max-h-[360px]'} divide-y divide-home-border overflow-y-auto`}>
        {visibleList.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs leading-relaxed text-home-muted">
            {tab === 'important'
              ? 'لا توجد تنبيهات مهمة حالياً. الدعوات، نفاد الخزين، والمشتريات العاجلة والإنجازات تظهر هنا.'
              : 'لا يوجد نشاط روتيني عابر خلال آخر 24 ساعة.'}
          </div>
        ) : (
          visibleList.map(item => {
            const homeBadge =
              availableSharedHomes.length > 0 && item.roomOwnerId
                ? item.roomOwnerId === currentUserId
                  ? 'بيتي'
                  : item.roomOwnerName
                    ? `منزل ${item.roomOwnerName}`
                    : availableSharedHomes.find(h => h.ownerUserId === item.roomOwnerId)
                        ? `منزل ${availableSharedHomes.find(h => h.ownerUserId === item.roomOwnerId)!.ownerDisplayName}`
                        : null
                : null;

            return (
              <div
                key={item.id}
                className={`group relative flex items-start gap-2.5 px-3.5 py-3 transition-colors ${
                  !item.read
                    ? 'bg-home-selection/35 hover:bg-home-selection/55'
                    : 'hover:bg-home-raised/45'
                }`}
              >
                {/* Unread indicator dot */}
                {!item.read && (
                  <span
                    aria-hidden="true"
                    className={`mt-3 size-2 shrink-0 rounded-full ${
                      item.tier === 'urgent' ? 'bg-rose-500' : 'bg-home-accent'
                    }`}
                  />
                )}

                <button
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className="flex min-w-0 flex-1 items-start gap-2.5 text-start"
                >
                  {renderEventIcon(item)}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-extrabold text-home-text">
                      <span className="truncate">{item.actorName}</span>
                      <span className="text-[10px] font-normal text-home-muted">
                        · {formatRelativeTime(item.at)}
                      </span>
                      {homeBadge && (
                        <span className="rounded bg-home-raised px-1.5 py-0.5 text-[9.5px] font-bold text-home-muted">
                          {homeBadge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-home-text/85">
                      {item.detail}
                    </p>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    title={item.pinned ? 'إلغاء التثبيت' : 'تثبيت'}
                    onClick={e => {
                      e.stopPropagation();
                      togglePinNotification(item.id);
                    }}
                    className={`grid size-6 place-items-center rounded-md hover:bg-home-raised ${
                      item.pinned ? 'text-amber-500' : 'text-home-muted'
                    }`}
                    aria-label="تثبيت الإشعار"
                  >
                    <Pin size={12} />
                  </button>
                  <button
                    type="button"
                    title="إخفاء"
                    onClick={e => {
                      e.stopPropagation();
                      dismissNotification(item.id);
                    }}
                    className="grid size-6 place-items-center rounded-md text-home-muted hover:bg-home-raised hover:text-rose-500"
                    aria-label="إخفاء الإشعار"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pending Invite / Out-of-stock inline quick action footer strip when applicable */}
      {tab === 'important' &&
        (pendingIncoming.length > 0 ||
          importantItems.some(
            i =>
              !i.read &&
              i.kind === 'inventory_updated' &&
              (i.isOutOfStock || i.detail.includes('نفاد')) &&
              i.itemName
          )) && (
          <div className="flex flex-col gap-1.5 border-t border-home-border bg-home-raised/35 px-3 py-2">
            {pendingIncoming.slice(0, 1).map(grant => (
              <div key={grant.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-bold text-home-text">
                  دعوة معلقة من {grant.partnerDisplayName || 'عضو'}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={busyId === grant.id}
                    onClick={async () => {
                      setBusyId(grant.id);
                      await respondToInvite(grant, 'accepted');
                      setBusyId('');
                      setOpen(false);
                    }}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-success-base px-2.5 text-[11px] font-bold text-on-accent transition-opacity hover:opacity-90"
                  >
                    <Check size={11} /> قبول
                  </button>
                  <button
                    type="button"
                    disabled={busyId === grant.id}
                    onClick={async () => {
                      setBusyId(grant.id);
                      await respondToInvite(grant, 'declined');
                      setBusyId('');
                    }}
                    className="inline-flex h-6.5 items-center rounded-lg border border-home-border bg-home-panel px-2 text-[10.5px] font-bold text-home-muted"
                  >
                    رفض
                  </button>
                </div>
              </div>
            ))}
            {importantItems
              .filter(
                i =>
                  !i.read &&
                  i.kind === 'inventory_updated' &&
                  (i.isOutOfStock || i.detail.includes('نفاد')) &&
                  i.itemName
              )
              .slice(0, 1)
              .map(outItem => (
                <div key={outItem.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-bold text-rose-600 dark:text-rose-300">
                    نفد «{outItem.itemName}»
                  </span>
                  <button
                    type="button"
                    disabled={busyId === outItem.id}
                    onClick={() => void handleQuickAddOutOfStockToShopping(outItem)}
                    className="inline-flex h-6.5 shrink-0 items-center gap-1 rounded-lg bg-home-button px-2.5 text-[10.5px] font-bold text-home-button-text"
                  >
                    <Plus size={11} /> للمشتريات
                  </button>
                </div>
              ))}
          </div>
        )}

      <div className="border-t border-home-border bg-home-raised/40 px-3.5 py-2 pb-[calc(8px+env(safe-area-inset-bottom))] text-[10.5px] text-home-muted">
        المهم يُحفظ تلقائياً ويصلك حتى لو كنت غير متصل · النشاط الروتيني يُنظّف بعد 24 ساعة.
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {bellTrigger}
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          placement="bottom"
          height="78vh"
          closable={false}
          zIndex={1600}
          styles={{
            body: { padding: 0, background: 'transparent', overflow: 'hidden' },
            wrapper: {
              left: 14,
              right: 14,
              width: 'auto',
              boxShadow: '0 -12px 40px rgba(0,0,0,0.28)',
              borderRadius: '24px 24px 0 0',
              overflow: 'hidden',
            },
            section: { background: 'transparent', borderRadius: '24px 24px 0 0', overflow: 'hidden' },
          }}
        >
          {panelBody}
        </Drawer>
      </>
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomLeft"
      arrow={false}
      autoAdjustOverflow
      zIndex={1500}
      styles={{
        container: {
          padding: 0,
          background: 'transparent',
          boxShadow: 'none',
        },
      }}
      content={panelBody}
    >
      <Tooltip title={open ? '' : unreadActionableCount > 0 ? `${unreadActionableCount} إشعار مهم جديد` : 'الإشعارات'}>
        {bellTrigger}
      </Tooltip>
    </Popover>
  );
};
