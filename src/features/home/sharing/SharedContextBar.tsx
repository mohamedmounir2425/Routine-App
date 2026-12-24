import React, { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Tooltip } from 'antd';
import { Check, Eye, Home, Lock, Pencil, RefreshCw, Users, X } from 'lucide-react';
import { getShareScopeLabel, type ShareGrant } from './shareModel';
import { useSharedHome, type SharedSectionKey } from './SharedHomeContext';

function currentSectionKey(pathname: string): SharedSectionKey | 'overview' | 'personal_only' {
  if (pathname.startsWith('/home/shopping')) return 'shopping';
  if (pathname.startsWith('/home/inventory')) return 'kitchen_inventory';
  if (pathname.startsWith('/home/recipes')) return 'recipes';
  if (pathname.startsWith('/home/tasks') || pathname.startsWith('/home/routines') || pathname.startsWith('/home/maintenance')) {
    return 'home_tasks';
  }
  if (pathname.startsWith('/home/projects')) return 'personal_only';
  return 'overview';
}

/**
 * Slim, conditional ribbon:
 * - Renders NULL when in personal space with no pending invites (zero clutter!).
 * - Shows warm invite card(s) only when action is needed (accept/decline).
 * - Shows unmistakable context ribbon when inside another member's home.
 */
export const SharedContextBar: React.FC = () => {
  const { pathname } = useLocation();
  const {
    activeSharedOwnerId,
    setActiveSharedOwnerId,
    availableSharedHomes,
    pendingIncoming,
    participantProfiles,
    sharedData,
    loadingShared,
    sectionPermission,
    refreshSharedHome,
    respondToInvite,
  } = useSharedHome();

  const [busyId, setBusyId] = useState('');

  // Don't duplicate invite cards when the user is already on the Sharing page (it renders them prominently)
  const showInviteBanner = pendingIncoming.length > 0 && !pathname.startsWith('/home/sharing');

  const activeHomeMeta = useMemo(
    () => availableSharedHomes.find(h => h.ownerUserId === activeSharedOwnerId) ?? null,
    [availableSharedHomes, activeSharedOwnerId]
  );

  if (!showInviteBanner && !activeSharedOwnerId) {
    return null;
  }

  const sectionKey = currentSectionKey(pathname);
  const currentPerm =
    sectionKey === 'overview'
      ? null
      : sectionKey === 'personal_only'
        ? 'none'
        : sectionPermission(sectionKey);

  const ownerName = sharedData?.ownerDisplayName || activeHomeMeta?.ownerDisplayName || 'الشريك';

  const handleRespond = async (grant: ShareGrant, decision: 'accepted' | 'declined') => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      await respondToInvite(grant, decision);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="mb-4 flex flex-col gap-2" dir="rtl">
      {/* Unmistakable shared home context ribbon when inside someone else's home */}
      {activeSharedOwnerId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-home-accent/35 bg-home-selection/75 px-3.5 py-2 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="grid size-6.5 shrink-0 place-items-center rounded-lg bg-home-button text-home-button-text">
              <Users size={13} />
            </span>
            <span className="font-extrabold text-home-text">
              أنت داخل منزل {ownerName}
            </span>
            {currentPerm && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                  currentPerm === 'edit'
                    ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                    : currentPerm === 'view'
                      ? 'bg-sky-500/18 text-sky-700 dark:text-sky-300'
                      : 'bg-home-panel text-home-muted'
                }`}
              >
                {currentPerm === 'edit' ? (
                  <>
                    <Pencil size={10} /> تعديل متاح
                  </>
                ) : currentPerm === 'view' ? (
                  <>
                    <Eye size={10} /> مشاهدة فقط
                  </>
                ) : (
                  <>
                    <Lock size={10} /> غير متشارك
                  </>
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Tooltip title="تحديث البيانات المشتركة">
              <button
                type="button"
                disabled={loadingShared}
                onClick={() => void refreshSharedHome()}
                aria-label="تحديث البيانات المشتركة"
                className="grid size-7.5 place-items-center rounded-lg border border-home-border bg-home-panel text-home-muted transition-colors hover:border-home-accent hover:text-home-text"
              >
                <RefreshCw size={13} className={loadingShared ? 'animate-spin' : ''} />
              </button>
            </Tooltip>
            <button
              type="button"
              onClick={() => setActiveSharedOwnerId(null)}
              className="inline-flex h-7.5 items-center gap-1.5 rounded-lg border border-home-border bg-home-panel px-2.5 text-[11px] font-extrabold text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
            >
              <Home size={12} />
              <span>الرجوع لبيتي</span>
            </button>
          </div>
        </div>
      )}

      {/* Pending incoming invitations (only when action is needed and not on /home/sharing) */}
      {showInviteBanner &&
        pendingIncoming.map(grant => {
          const inviterName = participantProfiles[grant.invitedByUserId] || grant.partnerDisplayName || 'عضو';
          return (
            <div
              key={grant.id}
              className="home-card-shadow flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-home-accent/35 bg-home-panel px-4 py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-home-button text-xs font-extrabold text-home-button-text">
                  {inviterName.trim().charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="font-extrabold text-home-text">
                    دعوة مشاركة من {inviterName}
                  </div>
                  <div className="text-[11px] text-home-muted">
                    {grant.taskId ? 'مهمة مشتركة' : getShareScopeLabel(grant.sectionScope)} ·{' '}
                    {grant.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyId === grant.id}
                  onClick={() => void handleRespond(grant, 'accepted')}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-success-base px-3.5 text-xs font-bold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Check size={13} /> قبول
                </button>
                <button
                  type="button"
                  disabled={busyId === grant.id}
                  onClick={() => void handleRespond(grant, 'declined')}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-muted transition-colors hover:border-danger-border hover:text-danger-text disabled:opacity-50"
                >
                  <X size={13} /> رفض
                </button>
              </div>
            </div>
          );
        })}
    </div>
  );
};
