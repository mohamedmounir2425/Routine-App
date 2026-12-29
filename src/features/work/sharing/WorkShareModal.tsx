import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Folder, Globe, Link2, List, Lock, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { Input } from '../../../components/ui/input';
import type { ShareGrant, SharePermission } from '../../../db/sharing/shareModel';
import { isSupabaseConfigured } from '../../../lib/supabase';
import { WorkCompactSelect } from '../workspace/WorkCompactSelect';
import { getContrastInkClass } from '../workspace/workStatusConfig';
import {
  getGrantsForWorkTarget,
  inviteWorkCollaborator,
  revokeAllGrantsForWorkTarget,
  revokeWorkGrant,
  updateWorkGrantPermission,
  type WorkShareTarget,
} from './workSharingService';

interface WorkShareModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  target: WorkShareTarget | null;
  currentUserId: string | null;
  outgoingGrants: ShareGrant[];
  participantNames: Record<string, string>;
  onClose: () => void;
  onChanged: () => void;
  onTogglePrivate?: (target: WorkShareTarget, isPrivate: boolean) => Promise<void>;
}

const PERMISSION_OPTIONS = [
  { value: 'edit', label: 'Edit', sublabel: 'Create and edit items' },
  { value: 'view', label: 'View only', sublabel: 'Read-only access' },
];

export const WorkShareModal: React.FC<WorkShareModalProps> = ({
  dir = 'ltr',
  isOpen,
  target,
  currentUserId,
  outgoingGrants,
  participantNames,
  onClose,
  onChanged,
  onTogglePrivate,
}) => {
  const [email, setEmail] = useState('');
  const [defaultPermission, setDefaultPermission] = useState<SharePermission>('edit');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setEmail('');
    setCopied(false);
  }, [isOpen]);

  const targetGrants = useMemo(
    () => (target ? getGrantsForWorkTarget(outgoingGrants, target) : []),
    [outgoingGrants, target]
  );

  if (!target) return null;

  const isOnlineReady = isSupabaseConfigured() && Boolean(currentUserId);
  const titleLabel =
    target.kind === 'workstream'
      ? 'Share this Space'
      : target.kind === 'folder'
      ? 'Share this Folder'
      : 'Share this List';
  const subtitlePrefix =
    target.kind === 'workstream'
      ? 'Sharing Space with all views'
      : target.kind === 'folder'
      ? 'Sharing Folder and its lists'
      : 'Sharing List with its tasks';

  const shareUrl = `${window.location.origin}/work?${
    target.kind === 'workstream' ? 'workstream' : target.kind === 'folder' ? 'folder' : 'project'
  }=${encodeURIComponent(target.id)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await inviteWorkCollaborator(target, email, defaultPermission);
      if (!res.success) {
        toast.error(res.error || 'Could not invite collaborator');
        return;
      }
      toast.success(`Invitation sent to ${email.trim()}`);
      setEmail('');
      onChanged();
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePermission = async (grantId: string, permission: SharePermission) => {
    const ok = await updateWorkGrantPermission(grantId, permission);
    if (ok) {
      toast.success('Permission updated');
      onChanged();
    } else {
      toast.error('Could not update permission');
    }
  };

  const handleRevoke = async (grantId: string) => {
    const ok = await revokeWorkGrant(grantId);
    if (ok) {
      toast.success('Access removed');
      onChanged();
    } else {
      toast.error('Could not remove access');
    }
  };

  const handleMakePrivate = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (isOnlineReady && targetGrants.length > 0) {
        const ok = await revokeAllGrantsForWorkTarget(outgoingGrants, target);
        if (!ok) {
          toast.error('Could not revoke existing share access');
          return;
        }
      }
      if (onTogglePrivate) {
        await onTogglePrivate(target, true);
      }
      toast.success('Set to private');
      onChanged();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const renderTargetBadge = () => {
    if (target.kind === 'folder') {
      return <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: target.color || 'var(--cu-accent)' }} />;
    }
    if (target.kind === 'project') {
      return <List className="w-3.5 h-3.5 shrink-0" style={{ color: target.color || 'var(--cu-accent)' }} />;
    }
    return (
      <span
        className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center shrink-0 ${getContrastInkClass(target.color || 'var(--cu-accent)')}`}
        style={{ backgroundColor: target.color || 'var(--cu-accent)' }}
      >
        {target.icon || target.name.slice(0, 1)}
      </span>
    );
  };

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      dir={dir}
      kind="form"
      title={titleLabel}
      description={
        <span className="inline-flex items-center gap-1.5 truncate">
          <span>{subtitlePrefix}</span>
          {renderTargetBadge()}
          <span dir="auto" className="font-semibold text-[var(--cu-text-secondary)] truncate">
            {target.name}
          </span>
        </span>
      }
      desktopClassName="max-w-md rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      bodyClassName="py-4"
    >
      <div className="space-y-4">
        {/* Offline / Sign-in Notice */}
        {!isOnlineReady && (
          <div className="p-2.5 rounded-lg border border-warning-border bg-warning-soft text-[11px] text-warning-text flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>Sign in with cloud sync enabled to invite collaborators by email.</span>
          </div>
        )}

        {/* Invite by email */}
        <form onSubmit={handleInvite} className="relative">
          <div className="flex items-center gap-1.5 p-1 rounded-lg border-2 border-[var(--cu-accent)]/80 focus-within:border-[var(--cu-accent)] focus-within:ring-2 focus-within:ring-[var(--cu-accent)]/20 bg-[var(--cu-bg-input)] transition-colors">
            <Input
              dir="auto"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!isOnlineReady || submitting}
              placeholder="Invite by email"
              className="min-h-10 md:min-h-8 md:h-8 border-0 shadow-none bg-transparent text-xs focus-visible:ring-0 px-2"
            />
            {email && (
              <button
                type="button"
                onClick={() => setEmail('')}
                className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                aria-label="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={!isOnlineReady || !email.trim() || submitting}
              className="min-h-9 md:min-h-7 md:h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer transition-colors shrink-0"
            >
              Invite
            </button>
          </div>
        </form>

        {/* Private link row */}
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link2 className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--cu-text-primary)]">
              Private link
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            {copied ? <Check className="w-3 h-3 text-success-text" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>

        {/* Default permission row */}
        <div className="flex items-center justify-between gap-3 py-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--cu-text-primary)]">
              Default permission
            </span>
          </div>
          <div className="w-32 shrink-0">
            <WorkCompactSelect
              dir={dir}
              value={defaultPermission}
              onChange={(val) => setDefaultPermission(val as SharePermission)}
              options={PERMISSION_OPTIONS}
              searchable={false}
              variant="bordered"
              menuWidth={210}
              align="end"
              className="min-h-11 md:min-h-8"
            />
          </div>
        </div>

        {/* Share with (People) */}
        <div className="pt-2 border-t border-[var(--cu-border)] space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-[var(--cu-text-muted)]">
            <span>Share with</span>
            <span className="tabular-nums">{targetGrants.length}</span>
          </div>

          {targetGrants.length === 0 ? (
            <p className="text-[11px] text-[var(--cu-text-muted)] py-3 text-center rounded-lg border border-dashed border-[var(--cu-border)]">
              Only you have access right now.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {targetGrants.map((grant) => {
                const display =
                  (grant.sharedWithUserId && participantNames[grant.sharedWithUserId]) ||
                  grant.partnerDisplayName ||
                  grant.invitedEmail ||
                  'Collaborator';
                const initials = display.slice(0, 2).toUpperCase();
                return (
                  <div
                    key={grant.id}
                    className="p-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-extrabold flex items-center justify-center shrink-0">
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <div dir="auto" className="text-xs font-semibold truncate">
                          {display}
                        </div>
                        <div className="text-[10px] text-[var(--cu-text-muted)] flex items-center gap-1.5 truncate">
                          {grant.invitedEmail && <span className="truncate">{grant.invitedEmail}</span>}
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0 ${
                              grant.status === 'accepted'
                                ? 'bg-success-soft text-success-text'
                                : 'bg-warning-soft text-warning-text'
                            }`}
                          >
                            {grant.status === 'accepted' ? 'Active' : 'Pending'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <div className="w-24">
                        <WorkCompactSelect
                          dir={dir}
                          value={grant.permission}
                          onChange={(val) =>
                            void handleChangePermission(grant.id, val as SharePermission)
                          }
                          options={PERMISSION_OPTIONS}
                          searchable={false}
                          variant="bordered"
                          menuWidth={180}
                          align="end"
                          className="min-h-10 md:min-h-8"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRevoke(grant.id)}
                        className="min-w-10 min-h-10 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-danger-text hover:bg-danger-soft cursor-pointer transition-colors"
                        title="Remove access"
                        aria-label="Remove access"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Make Private Footer CTA */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleMakePrivate()}
          className="w-full min-h-11 md:min-h-9 md:h-9 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Make Private</span>
        </button>
      </div>
    </ResponsiveOverlay>
  );
};
