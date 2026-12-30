import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import { appFeedback } from '../../../shared/ui/appFeedback';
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
  resolveSpaceTreeShareTargets,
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
  const [selectedTreeKeys, setSelectedTreeKeys] = useState<Set<string>>(() => new Set());
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(() => new Set());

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

  // Populate interactive hierarchy tree checkboxes whenever effectiveTarget changes
  const spaceTreeData = useMemo(() => {
    if (!effectiveTarget || (effectiveTarget.kind !== 'workstream' && effectiveTarget.kind !== 'folder')) {
      return null;
    }
    if (effectiveTarget.kind === 'workstream') {
      const wsObj = workstreams.find((w) => w.id === effectiveTarget.id);
      if (!wsObj) return null;
      const wsFolders = folders.filter((f) => !f.isArchived && f.workstreamId === wsObj.id);
      const wsFolderIds = new Set(wsFolders.map((f) => f.id));
      const wsProjects = projects.filter(
        (p) =>
          !p.isArchived &&
          (p.workstreamId === wsObj.id || Boolean(p.folderId && wsFolderIds.has(p.folderId)))
      );
      return {
        kind: 'workstream' as const,
        ws: wsObj,
        folders: wsFolders,
        directProjects: wsProjects.filter((p) => !p.folderId),
        allProjects: wsProjects,
      };
    }
    const fldObj = folders.find((f) => f.id === effectiveTarget.id);
    if (!fldObj) return null;
    const fldProjects = projects.filter((p) => !p.isArchived && p.folderId === fldObj.id);
    return {
      kind: 'folder' as const,
      folder: fldObj,
      directProjects: fldProjects,
      allProjects: fldProjects,
    };
  }, [effectiveTarget, workstreams, folders, projects]);

  useEffect(() => {
    if (!isOpen || !spaceTreeData) return;
    const next = new Set<string>();
    if (spaceTreeData.kind === 'workstream') {
      next.add(`ws:${spaceTreeData.ws.id}`);
      if (effectiveIncludeChildren) {
        for (const f of spaceTreeData.folders) next.add(`fld:${f.id}`);
        for (const p of spaceTreeData.allProjects) next.add(`proj:${p.id}`);
      } else {
        for (const p of spaceTreeData.directProjects) next.add(`proj:${p.id}`);
      }
      setExpandedFolderIds(new Set(spaceTreeData.folders.map((f) => f.id)));
    } else {
      next.add(`fld:${spaceTreeData.folder.id}`);
      for (const p of spaceTreeData.allProjects) next.add(`proj:${p.id}`);
    }
    setSelectedTreeKeys(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, effectiveTarget?.kind, effectiveTarget?.id]);

  const treeResolution = useMemo(() => {
    if (!spaceTreeData) return null;
    if (spaceTreeData.kind === 'workstream') {
      return resolveSpaceTreeShareTargets(
        spaceTreeData.ws,
        spaceTreeData.folders,
        spaceTreeData.allProjects,
        selectedTreeKeys
      );
    }
    const allChecked =
      spaceTreeData.allProjects.every((p) => selectedTreeKeys.has(`proj:${p.id}`)) &&
      selectedTreeKeys.has(`fld:${spaceTreeData.folder.id}`);
    if (allChecked) {
      return {
        mode: 'full_space' as const,
        targets: [
          {
            kind: 'folder' as const,
            id: spaceTreeData.folder.id,
            name: spaceTreeData.folder.name,
            color: spaceTreeData.folder.color,
            icon: spaceTreeData.folder.icon,
            workstreamId: spaceTreeData.folder.workstreamId,
            includeChildren: true,
          },
        ],
      };
    }
    const picked = spaceTreeData.allProjects
      .filter((p) => selectedTreeKeys.has(`proj:${p.id}`))
      .map<WorkShareTarget>((p) => ({
        kind: 'project',
        id: p.id,
        name: p.title,
        color: p.color,
        icon: p.icon,
        workstreamId: spaceTreeData.folder.workstreamId,
        folderId: spaceTreeData.folder.id,
        includeChildren: true,
      }));
    return {
      mode: picked.length > 0 ? ('custom' as const) : ('empty' as const),
      targets: picked,
    };
  }, [spaceTreeData, selectedTreeKeys]);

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
      appFeedback.success(isRtl ? 'تم نسخ رابط المشاركة' : 'Link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      appFeedback.error(isRtl ? 'تعذر نسخ الرابط' : 'Could not copy link');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawEmail = email.trim();
    if (!rawEmail || submitting) return;
    const normalizedEmail = normalizeShareEmail(rawEmail);

    const targetsToShare: WorkShareTarget[] =
      treeResolution && spaceTreeData
        ? treeResolution.targets
        : [{ ...effectiveTarget, includeChildren: effectiveIncludeChildren }];

    if (targetsToShare.length === 0) {
      appFeedback.warning(
        isRtl
          ? 'اختر عنصراً واحداً على الأقل من الشجرة للمشاركة'
          : 'Select at least one item from the tree to share'
      );
      return;
    }

    setSubmitting(true);
    try {
      let sentCount = 0;
      let updatedCount = 0;
      let firstError: string | undefined;
      let firstWarning: string | undefined;

      for (const shareItem of targetsToShare) {
        const itemIncludeChildren =
          shareItem.kind === 'workspace'
            ? true
            : (shareItem.includeChildren ?? effectiveIncludeChildren);
        const existingForItem = getGrantsForWorkTarget(outgoingGrants, shareItem).find(
          (g) => g.invitedEmail && normalizeShareEmail(g.invitedEmail) === normalizedEmail
        );

        if (existingForItem) {
          const permChanged = existingForItem.permission !== defaultPermission;
          const canToggleChildren = shareItem.kind !== 'workspace';
          const existingIncludeChildren = existingForItem.includeChildren !== false;
          const childrenChanged =
            canToggleChildren && existingIncludeChildren !== itemIncludeChildren;
          if (!permChanged && !childrenChanged) {
            continue;
          }
          if (permChanged) {
            const ok = await updateWorkGrantPermission(existingForItem.id, defaultPermission);
            if (!ok) {
              firstError = firstError ?? (isRtl ? 'تعذر تحديث الصلاحية' : 'Could not update permission');
              continue;
            }
          }
          if (childrenChanged) {
            const res = await updateWorkGrantIncludeChildren(
              existingForItem.id,
              itemIncludeChildren
            );
            if (!res.ok) {
              firstError =
                firstError ??
                (res.error || (isRtl ? 'تعذر تحديث نطاق المشاركة' : 'Could not update scope'));
              continue;
            }
          }
          updatedCount += 1;
          continue;
        }

        const res = await inviteWorkCollaborator(shareItem, rawEmail, defaultPermission, {
          includeChildren: itemIncludeChildren,
        });
        if (!res.success) {
          firstError =
            firstError ??
            (res.error || (isRtl ? 'تعذر إرسال الدعوة' : 'Could not invite collaborator'));
          continue;
        }
        sentCount += 1;
        if (res.warning && !firstWarning) firstWarning = res.warning;
      }

      if (sentCount > 0 || updatedCount > 0) {
        const namesSummary = targetsToShare.map((t) => t.name).slice(0, 3).join('، ');
        appFeedback.notify({
          type: 'success',
          dir,
          title:
            sentCount > 0
              ? isRtl
                ? `تمت مشاركة ${sentCount} ${sentCount === 1 ? 'عنصر' : 'عناصر'} مع ${rawEmail}`
                : `Shared ${sentCount} item${sentCount > 1 ? 's' : ''} with ${rawEmail}`
              : isRtl
              ? `تم تحديث صلاحية ${rawEmail}`
              : `Updated access for ${rawEmail}`,
          description: namesSummary || undefined,
        });
        if (firstWarning) {
          appFeedback.notify({
            type: 'warning',
            dir,
            title: isRtl ? 'تنبيه الترحيل' : 'Migration notice',
            description: firstWarning,
            duration: 7,
          });
        }
        setEmail('');
        onChanged();
      } else if (firstError) {
        appFeedback.notify({
          type: 'error',
          dir,
          title: isRtl ? 'تعذر إرسال الدعوة' : 'Could not share',
          description: firstError,
        });
      } else {
        appFeedback.info(
          isRtl
            ? `${rawEmail} لديه نفس الصلاحية بالفعل على العناصر المحددة`
            : `${rawEmail} already has this access`
        );
        setEmail('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePermission = async (grantId: string, permission: SharePermission) => {
    const ok = await updateWorkGrantPermission(grantId, permission);
    if (ok) {
      appFeedback.success(isRtl ? 'تم تحديث الصلاحية' : 'Permission updated');
      onChanged();
    } else {
      appFeedback.error(isRtl ? 'تعذر تحديث الصلاحية' : 'Could not update permission');
    }
  };

  const handleToggleGrantChildren = async (grant: ShareGrant) => {
    if (grant.userSpaceId === 'work') return;
    const next = grant.includeChildren === false ? true : false;
    const res = await updateWorkGrantIncludeChildren(grant.id, next);
    if (!res.ok) {
      appFeedback.error(res.error || (isRtl ? 'تعذر تحديث نطاق المشاركة' : 'Could not update scope'));
      return;
    }
    appFeedback.success(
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
      appFeedback.success(isRtl ? 'تم إلغاء الوصول' : 'Access removed');
      onChanged();
    } else {
      appFeedback.error(isRtl ? 'تعذر إلغاء الوصول' : 'Could not remove access');
    }
  };

  const handleRevokeAllOrPrivate = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (isOnlineReady && targetGrants.length > 0) {
        const ok = await revokeAllGrantsForWorkTarget(outgoingGrants, effectiveTarget);
        if (!ok) {
          appFeedback.error(
            isRtl ? 'تعذر إلغاء الصلاحيات الحالية' : 'Could not revoke existing share access'
          );
          return;
        }
      }
      if (effectiveTarget.kind !== 'workspace' && onTogglePrivate) {
        await onTogglePrivate(effectiveTarget, true);
      }
      appFeedback.success(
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

        {/* 2) Interactive Hierarchy Tree Picker / Scope Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              {isRtl ? 'حدد العناصر التي ستظهر للمتعاون' : 'Choose what collaborators can see'}
            </span>
            {spaceTreeData && (
              <button
                type="button"
                onClick={() => {
                  const allOn = treeResolution?.mode === 'full_space';
                  const next = new Set<string>();
                  if (!allOn) {
                    if (spaceTreeData.kind === 'workstream') {
                      next.add(`ws:${spaceTreeData.ws.id}`);
                      for (const f of spaceTreeData.folders) next.add(`fld:${f.id}`);
                    } else {
                      next.add(`fld:${spaceTreeData.folder.id}`);
                    }
                    for (const p of spaceTreeData.allProjects) next.add(`proj:${p.id}`);
                  }
                  setSelectedTreeKeys(next);
                }}
                className="text-[10.5px] font-semibold text-[var(--cu-accent)] hover:underline cursor-pointer"
              >
                {treeResolution?.mode === 'full_space'
                  ? isRtl
                    ? 'إلغاء تحديد الكل'
                    : 'Clear all'
                  : isRtl
                  ? 'تحديد الكل'
                  : 'Select all'}
              </button>
            )}
          </div>

          {effectiveTarget.kind === 'workspace' ? (
            <div className="p-2.5 rounded-lg border border-[var(--cu-accent)]/35 bg-[var(--cu-accent-soft)] space-y-1.5">
              <div className="text-xs font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span>{scopeMeta.kindLabel}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {workstreams
                  .filter((w) => !w.isArchived)
                  .map((ws) => (
                    <span
                      key={ws.id}
                      className="px-2 py-0.5 rounded bg-[var(--cu-bg-elevated)] border border-[var(--cu-border)] text-[10.5px] font-semibold text-[var(--cu-text-primary)] inline-flex items-center gap-1"
                    >
                      <span
                        className="w-2 h-2 rounded-sm shrink-0"
                        style={{ backgroundColor: ws.color }}
                      />
                      <span dir="auto">{ws.name}</span>
                    </span>
                  ))}
              </div>
            </div>
          ) : spaceTreeData ? (
            <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] divide-y divide-[var(--cu-border)]/60 max-h-52 overflow-y-auto">
              {/* Helper to render a list row with task count */}
              {(() => {
                const countTasks = (projId: string) =>
                  tasks.filter((t) => t.projectId === projId && !t.isArchived).length;

                const toggleProject = (proj: LifeProject) => {
                  setSelectedTreeKeys((prev) => {
                    const next = new Set(prev);
                    const pKey = `proj:${proj.id}`;
                    if (next.has(pKey)) {
                      next.delete(pKey);
                      if (proj.folderId) next.delete(`fld:${proj.folderId}`);
                      if (spaceTreeData.kind === 'workstream') {
                        next.delete(`ws:${spaceTreeData.ws.id}`);
                      }
                    } else {
                      next.add(pKey);
                      if (proj.folderId) {
                        const siblings = spaceTreeData.allProjects.filter(
                          (p) => p.folderId === proj.folderId
                        );
                        if (siblings.every((s) => next.has(`proj:${s.id}`))) {
                          next.add(`fld:${proj.folderId}`);
                        }
                      }
                      if (
                        spaceTreeData.kind === 'workstream' &&
                        spaceTreeData.folders.every((f) => next.has(`fld:${f.id}`)) &&
                        spaceTreeData.allProjects.every((p) => next.has(`proj:${p.id}`))
                      ) {
                        next.add(`ws:${spaceTreeData.ws.id}`);
                      }
                    }
                    return next;
                  });
                };

                const toggleFolder = (fld: WorkFolder) => {
                  const fldProjects = spaceTreeData.allProjects.filter((p) => p.folderId === fld.id);
                  setSelectedTreeKeys((prev) => {
                    const next = new Set(prev);
                    const fKey = `fld:${fld.id}`;
                    const turnOn = !next.has(fKey);
                    if (turnOn) {
                      next.add(fKey);
                      for (const p of fldProjects) next.add(`proj:${p.id}`);
                      if (
                        spaceTreeData.kind === 'workstream' &&
                        spaceTreeData.folders.every((f) => next.has(`fld:${f.id}`)) &&
                        spaceTreeData.allProjects.every((p) => next.has(`proj:${p.id}`))
                      ) {
                        next.add(`ws:${spaceTreeData.ws.id}`);
                      }
                    } else {
                      next.delete(fKey);
                      for (const p of fldProjects) next.delete(`proj:${p.id}`);
                      if (spaceTreeData.kind === 'workstream') {
                        next.delete(`ws:${spaceTreeData.ws.id}`);
                      }
                    }
                    return next;
                  });
                };

                const renderCheckbox = (checked: boolean, indeterminate = false) => (
                  <span
                    className={cn(
                      'w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors',
                      checked
                        ? 'bg-[var(--cu-accent)] border-[var(--cu-accent)] text-white'
                        : indeterminate
                        ? 'bg-[var(--cu-accent-soft)] border-[var(--cu-accent)] text-[var(--cu-accent)]'
                        : 'border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)]'
                    )}
                  >
                    {checked ? (
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                    ) : indeterminate ? (
                      <span className="w-2 h-0.5 rounded-full bg-[var(--cu-accent)]" />
                    ) : null}
                  </span>
                );

                const renderListRow = (p: LifeProject, indentCls: string) => {
                  const checked = selectedTreeKeys.has(`proj:${p.id}`);
                  const tCount = countTasks(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProject(p)}
                      className={cn(
                        'w-full min-h-9 md:min-h-8 py-1 pe-2.5 flex items-center justify-between gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] cursor-pointer text-start transition-colors',
                        indentCls
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {renderCheckbox(checked)}
                        <List
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: p.color || '#3b82f6' }}
                        />
                        <span dir="auto" className="text-xs text-[var(--cu-text-primary)] truncate">
                          {p.title}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--cu-text-muted)] shrink-0">
                        {isRtl ? `${tCount} مهمة` : `${tCount} tasks`}
                      </span>
                    </button>
                  );
                };

                if (spaceTreeData.kind === 'workstream') {
                  const ws = spaceTreeData.ws;
                  const wsChecked = selectedTreeKeys.has(`ws:${ws.id}`);
                  const someChecked =
                    !wsChecked &&
                    (spaceTreeData.folders.some((f) => selectedTreeKeys.has(`fld:${f.id}`)) ||
                      spaceTreeData.allProjects.some((p) => selectedTreeKeys.has(`proj:${p.id}`)));
                  return (
                    <div className="py-1">
                      <button
                        type="button"
                        onClick={() => {
                          const next = new Set<string>();
                          if (!wsChecked) {
                            next.add(`ws:${ws.id}`);
                            for (const f of spaceTreeData.folders) next.add(`fld:${f.id}`);
                            for (const p of spaceTreeData.allProjects) next.add(`proj:${p.id}`);
                          }
                          setSelectedTreeKeys(next);
                        }}
                        className="w-full min-h-9 md:min-h-8 px-2.5 flex items-center justify-between gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] cursor-pointer text-start"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {renderCheckbox(wsChecked, someChecked)}
                          {renderTargetBadge({ kind: 'workstream', id: ws.id, name: ws.name, color: ws.color, icon: ws.icon })}
                          <span dir="auto" className="text-xs font-bold text-[var(--cu-text-primary)] truncate">
                            {ws.name}
                          </span>
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--cu-text-muted)] shrink-0">
                          {wsChecked
                            ? isRtl ? 'المساحة كاملة' : 'Full space'
                            : isRtl ? 'تحديد مخصّص' : 'Custom'}
                        </span>
                      </button>

                      {spaceTreeData.folders.map((fld) => {
                        const fldProjects = spaceTreeData.allProjects.filter(
                          (p) => p.folderId === fld.id
                        );
                        const fldExpanded = expandedFolderIds.has(fld.id);
                        const fldChecked = selectedTreeKeys.has(`fld:${fld.id}`);
                        const fldPartial =
                          !fldChecked &&
                          fldProjects.some((p) => selectedTreeKeys.has(`proj:${p.id}`));
                        return (
                          <div key={fld.id}>
                            <div className="flex items-center ps-5 pe-2.5 min-h-9 md:min-h-8 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedFolderIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(fld.id)) next.delete(fld.id);
                                    else next.add(fld.id);
                                    return next;
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center text-[var(--cu-text-muted)] cursor-pointer shrink-0"
                                aria-label={isRtl ? 'توسيع المجلد' : 'Toggle folder'}
                              >
                                {fldExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : isRtl ? (
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleFolder(fld)}
                                className="flex-1 min-w-0 flex items-center justify-between gap-2 py-1 cursor-pointer text-start"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {renderCheckbox(fldChecked, fldPartial)}
                                  <Folder
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: fld.color || ws.color }}
                                  />
                                  <span dir="auto" className="text-xs font-semibold text-[var(--cu-text-primary)] truncate">
                                    {fld.name}
                                  </span>
                                </span>
                                <span className="text-[10px] font-mono text-[var(--cu-text-muted)] shrink-0">
                                  {isRtl ? `${fldProjects.length} قوائم` : `${fldProjects.length} lists`}
                                </span>
                              </button>
                            </div>
                            {fldExpanded &&
                              fldProjects.map((p) => renderListRow(p, 'ps-12'))}
                          </div>
                        );
                      })}

                      {spaceTreeData.directProjects.map((p) => renderListRow(p, 'ps-7'))}
                    </div>
                  );
                }

                // Folder root tree
                const fld = spaceTreeData.folder;
                const fldChecked = selectedTreeKeys.has(`fld:${fld.id}`);
                const fldPartial =
                  !fldChecked &&
                  spaceTreeData.allProjects.some((p) => selectedTreeKeys.has(`proj:${p.id}`));
                return (
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => toggleFolder(fld)}
                      className="w-full min-h-9 md:min-h-8 px-2.5 flex items-center justify-between gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] cursor-pointer text-start"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {renderCheckbox(fldChecked, fldPartial)}
                        <Folder
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: fld.color || 'var(--cu-accent)' }}
                        />
                        <span dir="auto" className="text-xs font-bold text-[var(--cu-text-primary)] truncate">
                          {fld.name}
                        </span>
                      </span>
                      <span className="text-[10px] font-semibold text-[var(--cu-text-muted)] shrink-0">
                        {fldChecked
                          ? isRtl ? 'المجلد كاملاً' : 'Full folder'
                          : isRtl ? 'قوائم مختارة' : 'Selected lists'}
                      </span>
                    </button>
                    {spaceTreeData.allProjects.map((p) => renderListRow(p, 'ps-7'))}
                  </div>
                );
              })()}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIncludeChildren((prev) => !prev)}
              className={cn(
                'w-full min-h-10 p-2.5 rounded-lg border flex items-center justify-between gap-3 text-start cursor-pointer transition-colors',
                effectiveIncludeChildren
                  ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)]'
              )}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--cu-text-primary)]">
                  {isRtl ? 'تضمين المهام المرتبطة كاعتماديات (عرض فقط)' : 'Include linked dependency tasks (read-only)'}
                </div>
                <div className="text-[10.5px] text-[var(--cu-text-secondary)]">
                  {withChildrenMeta.description}
                </div>
              </div>
              <span
                className={cn(
                  'w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0',
                  effectiveIncludeChildren
                    ? 'bg-[var(--cu-accent)] border-[var(--cu-accent)] text-white'
                    : 'border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)]'
                )}
              >
                {effectiveIncludeChildren && <Check className="w-3 h-3" strokeWidth={2.5} />}
              </span>
            </button>
          )}

          {/* 3) Plain-language Live Summary */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px]">
            {treeResolution ? (
              treeResolution.mode === 'empty' ? (
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {isRtl ? 'لم تختر أي عنصر للمشاركة بعد.' : 'No items selected yet.'}
                </span>
              ) : (
                <>
                  <span className="font-semibold text-[var(--cu-text-muted)]">
                    {isRtl ? 'سيُشارك:' : 'Will share:'}
                  </span>
                  {treeResolution.targets.map((item) => (
                    <span
                      key={`${item.kind}:${item.id}`}
                      className="px-2 py-0.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] font-semibold text-[var(--cu-text-primary)] inline-flex items-center gap-1"
                    >
                      {renderTargetBadge(item)}
                      <span dir="auto">{item.name}</span>
                    </span>
                  ))}
                  {treeResolution.mode === 'direct_only' && (
                    <span className="text-[10px] text-[var(--cu-text-muted)]">
                      {isRtl ? '(القوائم المباشرة فقط بدون المجلدات)' : '(direct lists only, excluding folders)'}
                    </span>
                  )}
                </>
              )
            ) : (
              <>
                <span className="font-semibold text-[var(--cu-text-muted)]">
                  {isRtl ? 'سيشاهد المتعاون:' : 'Will include:'}
                </span>
                {impactChips.map((chip) => (
                  <span
                    key={chip.key}
                    className="px-2 py-0.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] font-semibold text-[var(--cu-text-secondary)] tabular-nums"
                  >
                    {chip.label}
                  </span>
                ))}
              </>
            )}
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
