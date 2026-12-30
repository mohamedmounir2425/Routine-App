import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Folder,
  Globe,
  Layers,
  Link2,
  List,
  Lock,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { Input } from '../../../components/ui/input';
import { cn } from '../../../lib/utils';
import {
  normalizeShareEmail,
  type ShareGrant,
  type SharePermission,
} from '../../../db/sharing/shareModel';
import { isSupabaseConfigured } from '../../../lib/supabase';
import type { LifeProject, LifeTask, WorkFolder, Workstream } from '../../../types';
import { WorkEntityIcon } from '../design/workIconRegistry';
import { WorkCompactSelect } from '../workspace/WorkCompactSelect';
import { getContrastInkClass } from '../workspace/workStatusConfig';
import {
  computeWorkShareImpact,
  describeWorkShareScope,
  getGrantsForWorkTarget,
  inviteWorkCollaborator,
  revokeAllGrantsForWorkTarget,
  revokeWorkGrant,
  updateWorkGrantIncludeChildren,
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
  participantAvatars?: Record<string, string>;
  workstreams?: Workstream[];
  folders?: WorkFolder[];
  projects?: LifeProject[];
  tasks?: LifeTask[];
  onClose: () => void;
  onChanged: () => void;
  onTogglePrivate?: (target: WorkShareTarget, isPrivate: boolean) => Promise<void>;
}

const CollaboratorAvatar: React.FC<{
  display: string;
  avatarUrl?: string;
}> = ({ display, avatarUrl }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = display.slice(0, 2).toUpperCase();
  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={display}
        onError={() => setImgFailed(true)}
        className="w-7 h-7 rounded-full object-cover shrink-0 border border-[var(--cu-border)]"
      />
    );
  }
  return (
    <span className="w-7 h-7 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-extrabold flex items-center justify-center shrink-0">
      {initials}
    </span>
  );
};

export const WorkShareModal: React.FC<WorkShareModalProps> = ({
  dir = 'ltr',
  isOpen,
  target,
  currentUserId,
  outgoingGrants,
  participantNames,
  participantAvatars = {},
  workstreams = [],
  folders = [],
  projects = [],
  tasks = [],
  onClose,
  onChanged,
  onTogglePrivate,
}) => {
  const isRtl = dir === 'rtl';
  const [activeTarget, setActiveTarget] = useState<WorkShareTarget | null>(target);
  const [includeChildren, setIncludeChildren] = useState(true);
  const [email, setEmail] = useState('');
  const [defaultPermission, setDefaultPermission] = useState<SharePermission>('edit');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTarget(target);
    setIncludeChildren(target?.includeChildren !== false);
    setEmail('');
    setCopied(false);
  }, [isOpen, target]);

  const permissionOptions = useMemo(
    () => [
      {
        value: 'edit',
        label: isRtl ? 'تعديل' : 'Edit',
        sublabel: isRtl ? 'إضافة وتعديل العناصر' : 'Create and edit items',
      },
      {
        value: 'view',
        label: isRtl ? 'عرض فقط' : 'View only',
        sublabel: isRtl ? 'قراءة فقط بدون تعديل' : 'Read-only access',
      },
    ],
    [isRtl]
  );

  // Build clickable hierarchy switcher: Whole Workspace -> Space -> Folder -> List/Project
  const hierarchyChoices = useMemo<WorkShareTarget[]>(() => {
    if (!target) return [];
    const choices: WorkShareTarget[] = [
      {
        kind: 'workspace',
        id: 'work',
        name: isRtl ? 'مساحة العمل بالكامل' : 'Whole Workspace',
        color: '#5e6ad2',
        includeChildren: true,
      },
    ];
    if (target.kind === 'workspace') return choices;

    let wsId: string | undefined = target.workstreamId;
    let fldId: string | null | undefined = target.folderId;

    if (target.kind === 'project') {
      const p = projects.find((item) => item.id === target.id);
      if (p) {
        wsId = wsId ?? p.workstreamId;
        fldId = fldId ?? p.folderId;
      }
    }
    if (fldId && !wsId) {
      const f = folders.find((item) => item.id === fldId);
      if (f) wsId = f.workstreamId;
    }

    if (wsId) {
      const ws = workstreams.find((item) => item.id === wsId);
      if (ws) {
        choices.push({
          kind: 'workstream',
          id: ws.id,
          name: ws.name,
          color: ws.color,
          icon: ws.icon,
          isPrivate: ws.isPrivate,
        });
      }
    } else if (target.kind === 'workstream') {
      choices.push(target);
    }

    if (target.kind === 'folder') {
      choices.push(target);
    } else if (fldId) {
      const fld = folders.find((item) => item.id === fldId);
      if (fld) {
        choices.push({
          kind: 'folder',
          id: fld.id,
          name: fld.name,
          color: fld.color,
          icon: fld.icon,
          workstreamId: fld.workstreamId,
          isPrivate: fld.isPrivate,
        });
      }
    }

    if (target.kind === 'project') {
      choices.push(target);
    }

    const seen = new Set<string>();
    return choices.filter((item) => {
      const key = `${item.kind}:${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [target, workstreams, folders, projects, isRtl]);

  const effectiveTarget = activeTarget ?? target;
  const effectiveIncludeChildren =
    effectiveTarget?.kind === 'workspace' ? true : includeChildren;

  const targetGrants = useMemo(
    () => (effectiveTarget ? getGrantsForWorkTarget(outgoingGrants, effectiveTarget) : []),
    [outgoingGrants, effectiveTarget]
  );

  const scopeMeta = useMemo(
    () =>
      effectiveTarget
        ? describeWorkShareScope(effectiveTarget.kind, effectiveIncludeChildren, dir)
        : null,
    [effectiveTarget, effectiveIncludeChildren, dir]
  );

  const impact = useMemo(
    () =>
      effectiveTarget
        ? computeWorkShareImpact(effectiveTarget, effectiveIncludeChildren, {
            workstreams,
            folders,
            projects,
            tasks,
          })
        : null,
    [effectiveTarget, effectiveIncludeChildren, workstreams, folders, projects, tasks]
  );

  if (!effectiveTarget || !scopeMeta || !impact) return null;

  const isOnlineReady = isSupabaseConfigured() && Boolean(currentUserId);
  const titleLabel =
    effectiveTarget.kind === 'workspace'
      ? isRtl
        ? 'مشاركة مساحة العمل بالكامل'
        : 'Share Whole Workspace'
      : effectiveTarget.kind === 'workstream'
      ? isRtl
        ? 'مشاركة المساحة (Space)'
        : 'Share this Space'
      : effectiveTarget.kind === 'folder'
      ? isRtl
        ? 'مشاركة المجلد (Folder)'
        : 'Share this Folder'
      : isRtl
      ? 'مشاركة القائمة / المشروع'
      : 'Share this List / Project';

  const shareUrl = `${window.location.origin}/work?${
    effectiveTarget.kind === 'workspace'
      ? 'workspace=work'
      : effectiveTarget.kind === 'workstream'
      ? 'workstream'
      : effectiveTarget.kind === 'folder'
      ? 'folder'
      : 'project'
  }=${effectiveTarget.kind === 'workspace' ? 'work' : encodeURIComponent(effectiveTarget.id)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success(isRtl ? 'تم نسخ رابط المشاركة' : 'Link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(isRtl ? 'تعذر نسخ الرابط' : 'Could not copy link');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawEmail = email.trim();
    if (!rawEmail || submitting) return;
    const normalizedEmail = normalizeShareEmail(rawEmail);
    const existingGrant = targetGrants.find(
      (g) => g.invitedEmail && normalizeShareEmail(g.invitedEmail) === normalizedEmail
    );
    setSubmitting(true);
    try {
      if (existingGrant) {
        const permChanged = existingGrant.permission !== defaultPermission;
        const canToggleChildren = effectiveTarget.kind !== 'workspace';
        const existingIncludeChildren = existingGrant.includeChildren !== false;
        const childrenChanged =
          canToggleChildren && existingIncludeChildren !== effectiveIncludeChildren;

        if (!permChanged && !childrenChanged) {
          toast.info(
            isRtl
              ? `${rawEmail} لديه نفس الصلاحية بالفعل على هذا العنصر`
              : `${rawEmail} already has this access`
          );
          setEmail('');
          return;
        }

        if (permChanged) {
          const ok = await updateWorkGrantPermission(existingGrant.id, defaultPermission);
          if (!ok) {
            toast.error(isRtl ? 'تعذر تحديث الصلاحية' : 'Could not update permission');
            return;
          }
        }
        if (childrenChanged) {
          const res = await updateWorkGrantIncludeChildren(
            existingGrant.id,
            effectiveIncludeChildren
          );
          if (!res.ok) {
            toast.error(
              res.error || (isRtl ? 'تعذر تحديث نطاق المشاركة' : 'Could not update scope')
            );
            return;
          }
        }
        toast.success(
          isRtl
            ? `تم تحديث صلاحية ونطاق ${rawEmail} (مشارك بالفعل)`
            : `Updated access for ${rawEmail} (already shared)`
        );
        setEmail('');
        onChanged();
        return;
      }

      const res = await inviteWorkCollaborator(effectiveTarget, rawEmail, defaultPermission, {
        includeChildren: effectiveIncludeChildren,
      });
      if (!res.success) {
        toast.error(res.error || (isRtl ? 'تعذر إرسال الدعوة' : 'Could not invite collaborator'));
        return;
      }
      toast.success(
        isRtl ? `تم إرسال الدعوة إلى ${rawEmail}` : `Invitation sent to ${rawEmail}`
      );
      if (res.warning) {
        toast.warning(res.warning, { duration: 7000 });
      }
      setEmail('');
      onChanged();
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePermission = async (grantId: string, permission: SharePermission) => {
    const ok = await updateWorkGrantPermission(grantId, permission);
    if (ok) {
      toast.success(isRtl ? 'تم تحديث الصلاحية' : 'Permission updated');
      onChanged();
    } else {
      toast.error(isRtl ? 'تعذر تحديث الصلاحية' : 'Could not update permission');
    }
  };

  const handleToggleGrantChildren = async (grant: ShareGrant) => {
    if (grant.userSpaceId === 'work') return;
    const next = grant.includeChildren === false ? true : false;
    const res = await updateWorkGrantIncludeChildren(grant.id, next);
    if (!res.ok) {
      toast.error(res.error || (isRtl ? 'تعذر تحديث نطاق المشاركة' : 'Could not update scope'));
      return;
    }
    toast.success(
      isRtl
        ? next
          ? 'تم تضمين التوابع والاعتمادات'
          : 'تم التقييد على العنصر المباشر فقط'
        : next
        ? 'Now includes nested items & dependencies'
        : 'Now restricted to direct item only'
    );
    onChanged();
  };

  const handleRevoke = async (grantId: string) => {
    const ok = await revokeWorkGrant(grantId);
    if (ok) {
      toast.success(isRtl ? 'تم إلغاء الوصول' : 'Access removed');
      onChanged();
    } else {
      toast.error(isRtl ? 'تعذر إلغاء الوصول' : 'Could not remove access');
    }
  };

  const handleRevokeAllOrPrivate = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (isOnlineReady && targetGrants.length > 0) {
        const ok = await revokeAllGrantsForWorkTarget(outgoingGrants, effectiveTarget);
        if (!ok) {
          toast.error(
            isRtl ? 'تعذر إلغاء الصلاحيات الحالية' : 'Could not revoke existing share access'
          );
          return;
        }
      }
      if (effectiveTarget.kind !== 'workspace' && onTogglePrivate) {
        await onTogglePrivate(effectiveTarget, true);
      }
      toast.success(
        effectiveTarget.kind === 'workspace'
          ? isRtl
            ? 'تم إلغاء جميع مشاركات مساحة العمل'
            : 'All workspace shares revoked'
          : isRtl
          ? 'تم تحويل العنصر إلى خاص'
          : 'Set to private'
      );
      onChanged();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const renderTargetBadge = (item: WorkShareTarget) => {
    if (item.kind === 'workspace') {
      return <Layers className="w-3.5 h-3.5 shrink-0 text-[var(--cu-accent)]" />;
    }
    if (item.kind === 'folder') {
      return (
        <Folder
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: item.color || 'var(--cu-accent)' }}
        />
      );
    }
    if (item.kind === 'project') {
      return (
        <List
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: item.color || 'var(--cu-accent)' }}
        />
      );
    }
    return (
      <span
        className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center shrink-0 ${getContrastInkClass(
          item.color || 'var(--cu-accent)'
        )}`}
        style={{ backgroundColor: item.color || 'var(--cu-accent)' }}
      >
        <WorkEntityIcon
          icon={item.icon}
          fallbackLetter={item.name.slice(0, 1)}
          className="w-2.5 h-2.5"
        />
      </span>
    );
  };

  const withChildrenMeta = describeWorkShareScope(effectiveTarget.kind, true, dir);
  const directOnlyMeta = describeWorkShareScope(effectiveTarget.kind, false, dir);

  const impactChips: Array<{ key: string; label: string }> = [];
  if (impact.spaces > 0) {
    impactChips.push({
      key: 'spaces',
      label: isRtl ? `${impact.spaces} مساحة` : `${impact.spaces} Space${impact.spaces > 1 ? 's' : ''}`,
    });
  }
  if (impact.folders > 0) {
    impactChips.push({
      key: 'folders',
      label: isRtl
        ? `${impact.folders} مجلد`
        : `${impact.folders} Folder${impact.folders > 1 ? 's' : ''}`,
    });
  }
  if (impact.lists > 0) {
    impactChips.push({
      key: 'lists',
      label: isRtl ? `${impact.lists} قائمة` : `${impact.lists} List${impact.lists > 1 ? 's' : ''}`,
    });
  }
  impactChips.push({
    key: 'tasks',
    label: isRtl ? `${impact.tasks} مهمة` : `${impact.tasks} Task${impact.tasks === 1 ? '' : 's'}`,
  });
  if (impact.linkedDeps > 0) {
    impactChips.push({
      key: 'deps',
      label: isRtl
        ? `${impact.linkedDeps} اعتماد مرتبط`
        : `${impact.linkedDeps} Linked dep${impact.linkedDeps === 1 ? '' : 's'}`,
    });
  }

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
        <span className="inline-flex items-center gap-1.5 flex-wrap">
          {renderTargetBadge(effectiveTarget)}
          <span dir="auto" className="font-semibold text-[var(--cu-text-secondary)] truncate">
            {effectiveTarget.name}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold">
            {scopeMeta.modeBadge}
          </span>
        </span>
      }
      desktopClassName="max-w-lg rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      bodyClassName="py-4"
    >
      <div className="space-y-4">
        {/* 1) What to share — Hierarchy Switcher */}
        {hierarchyChoices.length > 1 && (
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              {isRtl ? 'اختر مستوى المشاركة' : 'What are you sharing?'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {hierarchyChoices.map((choice) => {
                const isActive =
                  choice.kind === effectiveTarget.kind && choice.id === effectiveTarget.id;
                const label =
                  choice.kind === 'workspace'
                    ? isRtl
                      ? 'كل مساحة العمل'
                      : 'Whole Workspace'
                    : choice.name;
                return (
                  <button
                    key={`${choice.kind}:${choice.id}`}
                    type="button"
                    onClick={() => {
                      setActiveTarget(choice);
                      if (choice.kind === 'workspace') setIncludeChildren(true);
                    }}
                    className={cn(
                      'min-h-10 md:min-h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors max-w-full',
                      isActive
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                    )}
                  >
                    {renderTargetBadge(choice)}
                    <span dir="auto" className="truncate max-w-[160px]">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2) Include contents / dependencies selector */}
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
            {isRtl ? 'نطاق المشاركة والتوابع' : 'Scope & dependencies'}
          </div>
          {effectiveTarget.kind === 'workspace' ? (
            <div className="p-2.5 rounded-lg border border-[var(--cu-accent)]/35 bg-[var(--cu-accent-soft)] space-y-1.5">
              <div className="text-xs font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span>{scopeMeta.kindLabel}</span>
              </div>
              <p className="text-[11px] text-[var(--cu-text-secondary)] leading-relaxed">
                {scopeMeta.description}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIncludeChildren(true)}
                className={cn(
                  'min-h-11 p-2.5 rounded-lg border text-start cursor-pointer transition-colors space-y-1',
                  effectiveIncludeChildren
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-[var(--cu-text-primary)]">
                    {withChildrenMeta.modeBadge}
                  </span>
                  {effectiveIncludeChildren && (
                    <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                  )}
                </div>
                <p className="text-[10.5px] text-[var(--cu-text-secondary)] leading-snug">
                  {withChildrenMeta.description}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setIncludeChildren(false)}
                className={cn(
                  'min-h-11 p-2.5 rounded-lg border text-start cursor-pointer transition-colors space-y-1',
                  !effectiveIncludeChildren
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-[var(--cu-text-primary)]">
                    {directOnlyMeta.modeBadge}
                  </span>
                  {!effectiveIncludeChildren && (
                    <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                  )}
                </div>
                <p className="text-[10.5px] text-[var(--cu-text-secondary)] leading-snug">
                  {directOnlyMeta.description}
                </p>
              </button>
            </div>
          )}

          {/* 3) Live Impact Breakdown */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-semibold text-[var(--cu-text-muted)]">
              {isRtl ? 'سيشاهد المتعاون:' : 'Will include:'}
            </span>
            {impactChips.map((chip) => (
              <span
                key={chip.key}
                className="px-2 py-0.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[10.5px] font-semibold text-[var(--cu-text-secondary)] tabular-nums"
              >
                {chip.label}
              </span>
            ))}
          </div>
        </div>

        {/* Offline / Sign-in Notice */}
        {!isOnlineReady && (
          <div className="p-2.5 rounded-lg border border-warning-border bg-warning-soft text-[11px] text-warning-text flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isRtl
                ? 'سجّل الدخول مع تفعيل المزامنة السحابية لدعوة متعاونين عبر البريد.'
                : 'Sign in with cloud sync enabled to invite collaborators by email.'}
            </span>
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
              placeholder={isRtl ? 'دعوة عبر البريد الإلكتروني' : 'Invite by email'}
              className="min-h-10 md:min-h-8 md:h-8 border-0 shadow-none bg-transparent text-xs focus-visible:ring-0 px-2"
            />
            {email && (
              <button
                type="button"
                onClick={() => setEmail('')}
                className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                aria-label={isRtl ? 'مسح' : 'Clear'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={!isOnlineReady || !email.trim() || submitting}
              className="min-h-9 md:min-h-7 md:h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer transition-colors shrink-0"
            >
              {isRtl ? 'دعوة' : 'Invite'}
            </button>
          </div>
        </form>

        {/* Private link row */}
        <div className="flex items-center justify-between gap-3 py-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link2 className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--cu-text-primary)]">
              {isRtl ? 'رابط خاص' : 'Private link'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            {copied ? <Check className="w-3 h-3 text-success-text" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? (isRtl ? 'تم النسخ' : 'Copied') : isRtl ? 'نسخ الرابط' : 'Copy link'}</span>
          </button>
        </div>

        {/* Default permission row */}
        <div className="flex items-center justify-between gap-3 py-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--cu-text-primary)]">
              {isRtl ? 'الصلاحية الافتراضية' : 'Default permission'}
            </span>
          </div>
          <div className="w-36 shrink-0">
            <WorkCompactSelect
              dir={dir}
              value={defaultPermission}
              onChange={(val) => setDefaultPermission(val as SharePermission)}
              options={permissionOptions}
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
            <span>{isRtl ? 'مشارك مع' : 'Share with'}</span>
            <span className="tabular-nums">{targetGrants.length}</span>
          </div>

          {targetGrants.length === 0 ? (
            <p className="text-[11px] text-[var(--cu-text-muted)] py-3 text-center rounded-lg border border-dashed border-[var(--cu-border)]">
              {isRtl ? 'أنت فقط تملك صلاحية الوصول حالياً.' : 'Only you have access right now.'}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {targetGrants.map((grant) => {
                const display =
                  (grant.sharedWithUserId && participantNames[grant.sharedWithUserId]) ||
                  grant.partnerDisplayName ||
                  grant.invitedEmail ||
                  (isRtl ? 'متعاون' : 'Collaborator');
                const avatarUrl = grant.sharedWithUserId
                  ? participantAvatars[grant.sharedWithUserId]
                  : undefined;
                const grantIncludeChildren = grant.includeChildren !== false;
                const grantScopeMeta = describeWorkShareScope(
                  effectiveTarget.kind,
                  grantIncludeChildren,
                  dir
                );
                return (
                  <div
                    key={grant.id}
                    className="p-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CollaboratorAvatar display={display} avatarUrl={avatarUrl} />
                      <div className="min-w-0 flex-1">
                        <div dir="auto" className="text-xs font-semibold truncate">
                          {display}
                        </div>
                        <div className="text-[10px] text-[var(--cu-text-muted)] flex items-center gap-1.5 flex-wrap">
                          {grant.invitedEmail && (
                            <span className="truncate max-w-[160px]">{grant.invitedEmail}</span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0 ${
                              grant.status === 'accepted'
                                ? 'bg-success-soft text-success-text'
                                : 'bg-warning-soft text-warning-text'
                            }`}
                          >
                            {grant.status === 'accepted'
                              ? isRtl
                                ? 'نشط'
                                : 'Active'
                              : isRtl
                              ? 'معلّق'
                              : 'Pending'}
                          </span>
                          {effectiveTarget.kind !== 'workspace' && (
                            <button
                              type="button"
                              onClick={() => void handleToggleGrantChildren(grant)}
                              title={grantScopeMeta.description}
                              className="px-1.5 py-0.5 rounded-md text-[9px] font-bold border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)] cursor-pointer transition-colors shrink-0"
                            >
                              {grantScopeMeta.modeBadge}
                            </button>
                          )}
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
                          options={permissionOptions}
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
                        title={isRtl ? 'إلغاء الوصول' : 'Remove access'}
                        aria-label={isRtl ? 'إلغاء الوصول' : 'Remove access'}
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

        {/* Footer CTA */}
        {(effectiveTarget.kind !== 'workspace' || targetGrants.length > 0) && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleRevokeAllOrPrivate()}
            className="w-full min-h-11 md:min-h-9 md:h-9 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {effectiveTarget.kind === 'workspace'
                ? isRtl
                  ? 'إلغاء جميع مشاركات مساحة العمل'
                  : 'Revoke all workspace shares'
                : isRtl
                ? 'تحويل إلى خاص'
                : 'Make Private'}
            </span>
          </button>
        )}
      </div>
    </ResponsiveOverlay>
  );
};
