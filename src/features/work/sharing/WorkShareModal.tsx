import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Folder,
  Globe,
  Link2,
  List,
  Lock,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { WorkCompactSelect } from '../workspace/WorkCompactSelect';
import { Input } from '../../../components/ui/input';
import type { ShareGrant, SharePermission } from '../../../db/sharing/shareModel';
import { isSupabaseConfigured } from '../../../lib/supabase';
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
  { value: 'edit', label: 'Edit' },
  { value: 'view', label: 'View only' },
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const targetGrants = useMemo(
    () => (target ? getGrantsForWorkTarget(outgoingGrants, target) : []),
    [outgoingGrants, target]
  );

  if (!isOpen || !target || typeof document === 'undefined') return null;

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
        await revokeAllGrantsForWorkTarget(outgoingGrants, target);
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
      return <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: target.color || '#7b68ee' }} />;
    }
    if (target.kind === 'project') {
      return <List className="w-3.5 h-3.5 shrink-0" style={{ color: target.color || '#3b82f6' }} />;
    }
    return (
      <span
        className="w-4 h-4 rounded text-[9px] font-bold text-white flex items-center justify-center shrink-0"
        style={{ backgroundColor: target.color || '#7b68ee' }}
      >
        {target.icon || target.name.slice(0, 1)}
      </span>
    );
  };

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-extrabold tracking-tight">{titleLabel}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--cu-text-muted)] truncate">
              <span>{subtitlePrefix}</span>
              {renderTargetBadge()}
              <span dir="auto" className="font-semibold text-[var(--cu-text-secondary)] truncate">
                {target.name}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-5 space-y-4">
          {/* Offline / Sign-in Notice */}
          {!isOnlineReady && (
            <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-600 dark:text-amber-300 flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>Sign in with cloud sync enabled to invite collaborators by email.</span>
            </div>
          )}

          {/* Invite by email */}
          <form onSubmit={handleInvite} className="relative">
            <div className="flex items-center gap-1.5 p-1 rounded-xl border-2 border-[#7b68ee]/80 focus-within:border-[#7b68ee] bg-[var(--cu-bg-input)] transition-colors">
              <Input
                dir="auto"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!isOnlineReady || submitting}
                placeholder="Invite by email"
                className="h-8 border-0 shadow-none bg-transparent text-xs focus-visible:ring-0 px-2"
              />
              {email && (
                <button
                  type="button"
                  onClick={() => setEmail('')}
                  className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                  aria-label="Clear"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={!isOnlineReady || !email.trim() || submitting}
                className="h-7 px-3 rounded-lg bg-[#7b68ee] hover:bg-[#6c5ce7] text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer transition-colors shrink-0"
              >
                Invite
              </button>
            </div>
          </form>

          {/* Private link row */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link2 className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[var(--cu-text-primary)]">
                  Private link
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="h-7 px-2.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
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
                value={defaultPermission}
                onChange={(val) => setDefaultPermission(val as SharePermission)}
                options={PERMISSION_OPTIONS}
                searchable={false}
                variant="bordered"
                menuWidth={150}
                align="end"
              />
            </div>
          </div>

          {/* Share with (People) */}
          <div className="pt-2 border-t border-[var(--cu-border)] space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--cu-text-muted)]">
              <span>Share with</span>
              <span>{targetGrants.length}</span>
            </div>

            {targetGrants.length === 0 ? (
              <p className="text-[11px] text-[var(--cu-text-muted)] py-2 text-center rounded-lg border border-dashed border-[var(--cu-border)]">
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
                      className="p-2 rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[#7b68ee]/15 text-[#7b68ee] text-[10px] font-extrabold flex items-center justify-center shrink-0">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <div dir="auto" className="text-xs font-semibold truncate">
                            {display}
                          </div>
                          <div className="text-[10px] text-[var(--cu-text-muted)] flex items-center gap-1.5 truncate">
                            {grant.invitedEmail && <span className="truncate">{grant.invitedEmail}</span>}
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                                grant.status === 'accepted'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-amber-500/15 text-amber-500'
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
                            value={grant.permission}
                            onChange={(val) =>
                              void handleChangePermission(grant.id, val as SharePermission)
                            }
                            options={PERMISSION_OPTIONS}
                            searchable={false}
                            variant="bordered"
                            menuWidth={140}
                            align="end"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRevoke(grant.id)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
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
            className="w-full h-9 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Make Private</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
