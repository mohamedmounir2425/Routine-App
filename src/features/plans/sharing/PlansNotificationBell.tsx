import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, HandsClapping, Users } from '@phosphor-icons/react';
import { Bell, BellOff, Check, CheckCheck, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { usePlansSharing } from './PlansSharingContext';
import type { PlanCollabNotification } from './plansSharingService';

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

function renderPlanNotifIcon(item: PlanCollabNotification) {
  if (item.kind === 'plan_encouragement') {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <HandsClapping className="size-4" weight="duotone" />
      </span>
    );
  }
  if (item.kind === 'plan_milestone_completed') {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
        <CheckCircle className="size-4" weight="duotone" />
      </span>
    );
  }
  if (item.kind === 'plan_checkin_added') {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
        <CheckCircle className="size-4" weight="duotone" />
      </span>
    );
  }
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
      <Users className="size-4" weight="duotone" />
    </span>
  );
}

export const PlansNotificationBell: React.FC<{ className?: string }> = ({ className }) => {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const {
    pendingIncomingInvites,
    participantProfiles,
    notifications,
    unreadCount,
    quietMode,
    notifOpen,
    setNotifOpen,
    respondToInvite,
    markNotificationRead,
    markAllRead,
    toggleQuietMode,
  } = usePlansSharing();

  const [tab, setTab] = useState<'important' | 'all'>('important');
  const [busyId, setBusyId] = useState<string | null>(null);

  const badgeCount = unreadCount + pendingIncomingInvites.length;

  const visibleList = useMemo(() => {
    if (tab === 'all') return notifications;
    return notifications.filter((n) => n.tier !== 'ambient' || !n.read);
  }, [notifications, tab]);

  const handleItemClick = (item: PlanCollabNotification) => {
    if (!item.read) markNotificationRead(item.id);
    if (item.targetRoute) {
      setNotifOpen(false);
      navigate(item.targetRoute);
    }
  };

  const handleRespond = async (grantId: string, decision: 'accepted' | 'declined') => {
    const grant = pendingIncomingInvites.find((g) => g.id === grantId);
    if (!grant || busyId) return;
    setBusyId(grantId);
    try {
      await respondToInvite(grant, decision);
    } finally {
      setBusyId(null);
    }
  };

  const panelContent = (
    <div dir="rtl" className="flex flex-col gap-3 font-['Tajawal'] text-text-primary">
      {/* Header controls */}
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
        <div className="flex items-center gap-1.5 text-xs font-extrabold">
          <Bell className="size-3.5 text-space-text" />
          <span>إشعارات الخطط</span>
          {quietMode && (
            <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[10px] font-bold text-text-muted">
              هدوء
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleQuietMode}
            aria-label={quietMode ? 'تشغيل التنبيهات' : 'كتم التنبيهات'}
            title={quietMode ? 'تشغيل التنبيهات' : 'وضع الهدوء'}
            className={cn(
              'grid size-8 place-items-center rounded-lg transition-colors cursor-pointer',
              quietMode
                ? 'bg-warning-soft text-warning-text'
                : 'text-text-muted hover:bg-bg-subtle hover:text-text-primary'
            )}
          >
            {quietMode ? <BellOff className="size-3.5" /> : <Bell className="size-3.5" />}
          </button>
          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-space-text hover:bg-space-soft cursor-pointer transition-colors"
            >
              <CheckCheck className="size-3.5" />
              <span>قراءة الكل</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-bg-subtle p-1">
        <button
          type="button"
          onClick={() => setTab('important')}
          className={cn(
            'min-h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer',
            tab === 'important' ? 'bg-bg-surface text-text-primary shadow-xs' : 'text-text-muted'
          )}
        >
          المهم ({notifications.filter((n) => n.tier !== 'ambient' || !n.read).length + pendingIncomingInvites.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('all')}
          className={cn(
            'min-h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer',
            tab === 'all' ? 'bg-bg-surface text-text-primary shadow-xs' : 'text-text-muted'
          )}
        >
          النشاط ({notifications.length})
        </button>
      </div>

      {/* Pending incoming invites */}
      {pendingIncomingInvites.length > 0 && (
        <div className="space-y-2">
          {pendingIncomingInvites.map((grant) => {
            const inviterName =
              participantProfiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك';
            return (
              <div
                key={grant.id}
                className="rounded-2xl border border-space-border bg-space-soft/50 p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-space-primary text-xs font-black text-space-primary-fg">
                    {inviterName.trim().charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-text-primary truncate">
                      دعوة مشاركة هدف من {inviterName}
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {grant.permission === 'edit' ? 'هدف مشترك (تعديل ومتابعة)' : 'شريك التزام (متابعة وتشجيع)'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === grant.id}
                    onClick={() => void handleRespond(grant.id, 'accepted')}
                    className="min-h-9 rounded-xl bg-success-base text-xs font-bold text-on-accent inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="size-3.5" />
                    <span>قبول</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === grant.id}
                    onClick={() => void handleRespond(grant.id, 'declined')}
                    className="min-h-9 rounded-xl border border-border-default bg-bg-surface text-xs font-bold text-text-muted hover:text-danger-text inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <X className="size-3.5" />
                    <span>رفض</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Notifications List */}
      {visibleList.length === 0 ? (
        <div className="py-8 text-center text-xs text-text-muted">
          لا توجد إشعارات جديدة في الخطط حالياً.
        </div>
      ) : (
        <div className="max-h-[55dvh] md:max-h-[340px] space-y-1.5 overflow-y-auto overscroll-contain pe-0.5">
          {visibleList.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleItemClick(item)}
              className={cn(
                'flex w-full items-start gap-2.5 rounded-2xl border p-2.5 text-start transition-colors cursor-pointer',
                item.read
                  ? 'border-transparent bg-transparent hover:bg-bg-subtle/60'
                  : 'border-space-border/60 bg-space-soft/35 hover:bg-space-soft/55'
              )}
            >
              {renderPlanNotifIcon(item)}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-extrabold text-text-primary">
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[10px] font-medium text-text-muted">
                    {formatRelativeTime(item.at)}
                  </span>
                </div>
                <p className="m-0 line-clamp-2 text-[11px] leading-relaxed text-text-secondary">
                  {item.detail}
                </p>
              </div>
              {!item.read && (
                <span
                  aria-hidden="true"
                  className="mt-1.5 size-2 shrink-0 rounded-full bg-space-primary"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const triggerButton = (
    <button
      type="button"
      aria-label="إشعارات الخطط"
      onClick={isMobile ? () => setNotifOpen(true) : undefined}
      className={cn(
        'relative grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:border-space-border hover:text-text-primary transition-colors cursor-pointer',
        className
      )}
    >
      {quietMode ? <BellOff className="size-4.5 text-text-muted" /> : <Bell className="size-4.5" />}
      {badgeCount > 0 && (
        <span className="absolute -top-1 -start-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-danger-base px-1 text-[10px] font-extrabold tabular-nums text-on-accent shadow-xs">
          {badgeCount > 9 ? '9+' : badgeCount}
        </span>
      )}
    </button>
  );

  if (isMobile) {
    return (
      <>
        {triggerButton}
        <ResponsiveOverlay
          open={notifOpen}
          onOpenChange={setNotifOpen}
          kind="details"
          title="إشعارات الخطط والشراكة"
          dir="rtl"
        >
          {panelContent}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={notifOpen} onOpenChange={setNotifOpen}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-3.5">
        {panelContent}
      </PopoverContent>
    </Popover>
  );
};
