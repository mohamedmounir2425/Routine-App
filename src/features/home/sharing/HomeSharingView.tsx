import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate } from 'react-router-dom';
import { App, Dropdown, Tooltip, type MenuProps } from 'antd';
import {
  Archive,
  ArrowLeft,
  Check,
  ChefHat,
  Eye,
  FolderKanban,
  Home,
  ListChecks,
  Lock,
  LogIn,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  ShoppingBasket,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import type { LifeTask } from '../../../types';
import {
  getShareScopeLabel,
  getShareStatusLabel,
  type ShareGrant,
} from './shareModel';
import {
  createShareInvite,
  revokeShareGrant,
  updateShareGrantPermission,
} from './shareRepository';
import { emitHomeCollabEvent } from './homeRealtimeService';
import {
  useSharedHome,
  type SharedSectionKey,
  type SharedSectionPermission,
} from './SharedHomeContext';

type SharingTab = 'my_family' | 'shared_with_me';

const AVATAR_COLORS = [
  'bg-success-base text-on-accent',
  'bg-info-base text-on-accent',
  'bg-violet-600 text-on-accent',
  'bg-space-primary text-space-primary-fg',
  'bg-danger-base text-on-accent',
];

const SECTION_LIST: Array<{ key: SharedSectionKey; label: string; icon: React.ReactNode }> = [
  { key: 'shopping', label: 'المشتريات', icon: <ShoppingBasket size={13} /> },
  { key: 'kitchen_inventory', label: 'الخزين', icon: <Archive size={13} /> },
  { key: 'recipes', label: 'الأكلات', icon: <ChefHat size={13} /> },
  { key: 'home_tasks', label: 'المهام', icon: <ListChecks size={13} /> },
  { key: 'home_projects', label: 'المشاريع', icon: <FolderKanban size={13} /> },
];

interface MemberGroup {
  key: string;
  userId: string | null;
  email: string | null;
  displayName: string;
  grants: ShareGrant[];
  spaceGrants: ShareGrant[];
  taskGrants: ShareGrant[];
  hasAccepted: boolean;
  sectionPerms: Record<SharedSectionKey, { level: SharedSectionPermission; grant?: ShareGrant; viaAll?: boolean }>;
}

const PERM_RANK: Record<SharedSectionPermission, number> = { none: 0, view: 1, edit: 2 };

export const HomeSharingView: React.FC = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { user, openAuthModal, triggerSync } = useAuth();
  const {
    localGrants,
    pendingIncoming,
    availableSharedHomes,
    sharedWithMeTasks,
    participantProfiles: profiles,
    onlineUsers,
    currentActorName,
    setActiveSharedOwnerId,
    getFirstAccessibleRouteForHome,
    refreshIncomingGrants,
    respondToInvite,
    toggleSharedTask,
    openQuickShare,
  } = useSharedHome();

  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest';
  const isGuest = CURRENT_WORKSPACE === 'guest';

  const [homeTasks, setHomeTasks] = useState<LifeTask[]>([]);
  const [activeTab, setActiveTab] = useState<SharingTab>('my_family');
  const [busyKey, setBusyKey] = useState('');

  useEffect(() => {
    const sub = liveQuery(() => db.tasks.where('spaceId').equals('home').toArray()).subscribe({
      next: list => setHomeTasks(list),
    });
    return () => sub.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isGuest && user) void refreshIncomingGrants();
  }, [isGuest, user, refreshIncomingGrants]);

  const taskTitleMap = useMemo(() => new Map(homeTasks.map(t => [t.id, t.title])), [homeTasks]);
  const onlineIds = useMemo(() => new Set(onlineUsers.map(u => u.userId)), [onlineUsers]);

  // Group all outgoing active/pending grants by PERSON (zero duplicate rows!)
  const memberGroups = useMemo<MemberGroup[]>(() => {
    const outgoing = localGrants.filter(
      g => g.invitedByUserId === currentUserId && g.status !== 'revoked' && g.status !== 'declined'
    );
    const map = new Map<string, MemberGroup>();

    for (const g of outgoing) {
      const key = (g.sharedWithUserId || g.invitedEmail || g.id).toLowerCase();
      let group = map.get(key);
      if (!group) {
        const displayName =
          (g.sharedWithUserId ? profiles[g.sharedWithUserId] : undefined) ||
          g.partnerDisplayName ||
          g.invitedEmail ||
          'عضو مشارك';
        group = {
          key,
          userId: g.sharedWithUserId,
          email: g.invitedEmail,
          displayName,
          grants: [],
          spaceGrants: [],
          taskGrants: [],
          hasAccepted: false,
          sectionPerms: {
            shopping: { level: 'none' },
            kitchen_inventory: { level: 'none' },
            recipes: { level: 'none' },
            home_tasks: { level: 'none' },
            home_projects: { level: 'none' },
          },
        };
        map.set(key, group);
      }

      group.grants.push(g);
      if (g.status === 'accepted') group.hasAccepted = true;
      if (g.taskId) {
        group.taskGrants.push(g);
      } else if (g.userSpaceId === 'home') {
        group.spaceGrants.push(g);
        const level: SharedSectionPermission = g.permission === 'edit' ? 'edit' : 'view';
        if (g.sectionScope === 'all') {
          for (const sec of SECTION_LIST) {
            if (PERM_RANK[level] >= PERM_RANK[group.sectionPerms[sec.key].level]) {
              group.sectionPerms[sec.key] = { level, grant: g, viaAll: true };
            }
          }
        } else if (g.sectionScope in group.sectionPerms) {
          const sk = g.sectionScope as SharedSectionKey;
          if (PERM_RANK[level] >= PERM_RANK[group.sectionPerms[sk].level]) {
            group.sectionPerms[sk] = { level, grant: g, viaAll: false };
          }
        }
      }
    }

    return [...map.values()].sort((a, b) => Number(b.hasAccepted) - Number(a.hasAccepted));
  }, [localGrants, currentUserId, profiles]);

  // Group pending incoming invites by inviter for clarity
  const groupedIncoming = useMemo(() => {
    const map = new Map<string, { inviterId: string; inviterName: string; grants: ShareGrant[] }>();
    for (const g of pendingIncoming) {
      let bucket = map.get(g.invitedByUserId);
      if (!bucket) {
        bucket = {
          inviterId: g.invitedByUserId,
          inviterName: profiles[g.invitedByUserId] || g.partnerDisplayName || 'عضو مشارك',
          grants: [],
        };
        map.set(g.invitedByUserId, bucket);
      }
      bucket.grants.push(g);
    }
    return [...map.values()];
  }, [pendingIncoming, profiles]);

  const handleSetSectionPerm = async (
    member: MemberGroup,
    section: SharedSectionKey,
    targetLevel: SharedSectionPermission
  ) => {
    const opKey = `${member.key}:${section}`;
    if (busyKey) return;
    setBusyKey(opKey);
    try {
      const currentInfo = member.sectionPerms[section];
      const existingAll = member.spaceGrants.find(g => g.sectionScope === 'all');

      if (existingAll && targetLevel !== currentInfo.level) {
        // Split 'all' grant into explicit per-section grants so changing one section works cleanly
        const email = member.email || existingAll.invitedEmail;
        if (!email) {
          message.warning('لا يمكن تعديل قسم مفرد لهذه الدعوة بدون بريد إلكتروني.');
          return;
        }
        await revokeShareGrant(existingAll.id);
        for (const sec of SECTION_LIST) {
          const desired = sec.key === section ? targetLevel : member.sectionPerms[sec.key].level;
          if (desired !== 'none') {
            await createShareInvite({
              invitedEmail: email,
              partnerDisplayName: member.displayName,
              userSpaceId: 'home',
              sectionScope: sec.key,
              permission: desired,
            });
          }
        }
      } else if (currentInfo.grant && !currentInfo.viaAll) {
        if (targetLevel === 'none') {
          await revokeShareGrant(currentInfo.grant.id);
        } else {
          await updateShareGrantPermission(currentInfo.grant.id, targetLevel);
        }
      } else if (targetLevel !== 'none') {
        const email = member.email;
        if (!email) {
          message.warning('أعد دعوة العضو بالبريد الإلكتروني لتحديد قسم جديد.');
          return;
        }
        await createShareInvite({
          invitedEmail: email,
          partnerDisplayName: member.displayName,
          userSpaceId: 'home',
          sectionScope: section,
          permission: targetLevel,
        });
      }

      if (!isGuest && user?.id) {
        void triggerSync();
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: targetLevel === 'none' ? 'share_revoked' : 'share_permission_changed',
            title: 'تحديث الصلاحيات',
            detail:
              targetLevel === 'none'
                ? `أغلق مشاركة ${getShareScopeLabel(section)}`
                : `حدّث صلاحية ${getShareScopeLabel(section)} إلى ${targetLevel === 'edit' ? 'تعديل' : 'مشاهدة فقط'}`,
            entityType: 'share',
            targetRoute: '/home/sharing',
            priority: 'urgent',
          },
          user.id
        );
      }
      message.success('تم تحديث الصلاحية بنجاح.');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تعديل الصلاحية.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRevokeMember = async (member: MemberGroup) => {
    if (busyKey) return;
    setBusyKey(member.key);
    try {
      for (const g of member.grants) {
        await revokeShareGrant(g.id);
      }
      if (!isGuest && user?.id) {
        void triggerSync();
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'share_revoked',
            title: 'إيقاف المشاركة',
            detail: 'أوقف مشاركة مساحة المنزل',
            entityType: 'share',
            targetRoute: '/home/sharing',
            priority: 'urgent',
          },
          user.id
        );
      }
      message.success(`تمت إزالة وصول ${member.displayName}.`);
    } catch {
      message.error('تعذر إزالة الوصول.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRevokeGrant = async (grant: ShareGrant) => {
    if (busyKey) return;
    setBusyKey(grant.id);
    try {
      await revokeShareGrant(grant.id);
      if (!isGuest) void triggerSync();
      message.success('تم إلغاء مشاركة المهمة.');
    } catch {
      message.error('تعذر الإلغاء.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRespondGroup = async (grants: ShareGrant[], decision: 'accepted' | 'declined') => {
    if (busyKey) return;
    setBusyKey(grants[0]?.id || 'resp');
    try {
      for (const g of grants) {
        await respondToInvite(g, decision);
      }
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleSingleSharedTask = async (
    ownerUserId: string,
    taskId: string,
    title: string,
    nextCompleted: boolean
  ) => {
    if (busyKey) return;
    setBusyKey(taskId);
    try {
      await toggleSharedTask(ownerUserId, taskId, nextCompleted);
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'task_toggled',
            title: 'مهمة مشتركة',
            detail: nextCompleted ? `أنجز المهمة «${title}» ✓` : `أعاد فتح المهمة «${title}»`,
            entityType: 'task',
            entityId: taskId,
            targetRoute: '/home/tasks',
            itemName: title,
          },
          ownerUserId
        );
      }
    } catch {
      message.error('تعذر تحديث المهمة.');
    } finally {
      setBusyKey('');
    }
  };

  const sharedWithMeCount = availableSharedHomes.length + sharedWithMeTasks.length;

  return (
    <section className="flex min-w-0 flex-col gap-5 text-home-text" dir="rtl">
      {/* ================= 1. WARM FAMILY HEADER ================= */}
      <div className="home-card-shadow flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-home-border bg-home-panel px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-black text-home-text">أهل البيت والمشاركة</h2>
            <Tooltip title="مساحات الصحة والعبادة والماليات وخطتك اليومية تبقى خاصة بك 100% ولا تُشارك أبداً.">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck size={12} />
                <span>خصوصيتك محفوظة</span>
              </span>
            </Tooltip>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-home-muted">
            شارك قائمة المشتريات أو خزين البيت أو مهام محددة مع أفراد أسرتك — كل شخص يرى ما تشاركه معه فقط.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isGuest && (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-500/15 dark:text-amber-200"
            >
              <LogIn size={15} />
              <span>تسجيل الدخول</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openQuickShare()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98]"
          >
            <UserPlus size={15} />
            <span>دعوة فرد جديد</span>
          </button>
        </div>
      </div>

      {/* ================= 2. PRIORITY PENDING INCOMING INVITES ================= */}
      {groupedIncoming.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {groupedIncoming.map((bucket, idx) => (
            <div
              key={bucket.inviterId}
              className="home-card-shadow flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-home-accent/40 bg-home-selection/55 px-4.5 py-3.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                >
                  {bucket.inviterName.trim().charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-black text-home-text">
                    دعوة مشاركة من {bucket.inviterName}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {bucket.grants.map(g => (
                      <span
                        key={g.id}
                        className="inline-flex items-center gap-1 rounded-full border border-home-border bg-home-panel px-2.5 py-0.5 text-[11px] font-bold text-home-text"
                      >
                        {g.taskId ? 'مهمة مشتركة' : getShareScopeLabel(g.sectionScope)}
                        <span className="text-home-muted">
                          ({g.permission === 'edit' ? 'تعديل' : 'مشاهدة'})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => void handleRespondGroup(bucket.grants, 'accepted')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-success-base px-4 text-xs font-extrabold text-on-accent shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Check size={14} /> قبول
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => void handleRespondGroup(bucket.grants, 'declined')}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-border-default bg-bg-surface px-3.5 text-xs font-bold text-text-muted transition-colors hover:border-danger-border hover:text-danger-text disabled:opacity-50"
                >
                  <X size={14} /> رفض
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= 3. CLEAN 2-TAB SWITCHER ================= */}
      <div className="inline-flex w-fit items-center gap-1 rounded-xl bg-home-raised p-1">
        <button
          type="button"
          onClick={() => setActiveTab('my_family')}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-all ${
            activeTab === 'my_family'
              ? 'bg-home-panel text-home-text shadow-2xs'
              : 'text-home-muted hover:text-home-text'
          }`}
        >
          <span>أهل بيتي</span>
          {memberGroups.length > 0 && (
            <span className="rounded-full bg-home-raised px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
              {memberGroups.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('shared_with_me')}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-all ${
            activeTab === 'shared_with_me'
              ? 'bg-home-panel text-home-text shadow-2xs'
              : 'text-home-muted hover:text-home-text'
          }`}
        >
          <span>بيوت ومهام معايا</span>
          {sharedWithMeCount > 0 && (
            <span className="rounded-full bg-home-raised px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
              {sharedWithMeCount}
            </span>
          )}
        </button>
      </div>

      {/* ================= TAB 1: PERSON-CENTRIC MEMBER CARDS ================= */}
      {activeTab === 'my_family' && (
        <>
          {memberGroups.length === 0 ? (
            <div className="home-card-shadow flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-home-selection text-home-accent">
                <Users size={26} />
              </span>
              <div className="max-w-sm">
                <h3 className="text-base font-black text-home-text">ابدأ مشاركة بيتك في ثوانٍ</h3>
                <p className="mt-1 text-xs leading-relaxed text-home-muted">
                  ادعُ شريك حياتك أو أحد أفراد أسرتك لتتزامن المشتريات والخزين والأكلات والمهام لحظياً بينكم.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openQuickShare({ mode: 'full' })}
                className="mt-1 inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-5 text-xs font-extrabold text-home-button-text shadow-xs hover:bg-home-button-hover"
              >
                <UserPlus size={15} />
                <span>دعوة أول فرد</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {memberGroups.map((member, idx) => {
                const isOnline = Boolean(member.userId && onlineIds.has(member.userId));
                const menu: MenuProps = {
                  items: [
                    {
                      key: 'add-more',
                      icon: <UserPlus size={14} />,
                      label: 'تعديل أو إضافة مشاركة',
                      onClick: () =>
                        openQuickShare({
                          prefillEmail: member.email ?? '',
                          prefillName: member.displayName,
                        }),
                    },
                    { type: 'divider' },
                    {
                      key: 'revoke-all',
                      danger: true,
                      icon: <Trash2 size={14} />,
                      label: 'إيقاف مشاركة هذا العضو',
                      onClick: () => void handleRevokeMember(member),
                    },
                  ],
                };

                return (
                  <article
                    key={member.key}
                    className="home-card-shadow flex flex-col gap-3.5 rounded-2xl border border-home-border bg-home-panel p-4.5 transition-colors hover:border-home-border-strong"
                  >
                    {/* Card Header: Avatar + Identity + Status + More */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`relative grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                        >
                          {member.displayName.trim().charAt(0)}
                          {isOnline && (
                            <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-home-panel bg-emerald-400" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-black text-home-text">{member.displayName}</h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                member.hasAccepted
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  member.hasAccepted ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              {getShareStatusLabel(member.hasAccepted ? 'accepted' : 'pending')}
                            </span>
                          </div>
                          {member.email && (
                            <div className="mt-0.5 truncate text-[11px] text-home-muted" dir="ltr">
                              {member.email}
                            </div>
                          )}
                        </div>
                      </div>

                      <Dropdown menu={menu} trigger={['click']} placement="bottomLeft">
                        <button
                          type="button"
                          aria-label="خيارات العضو"
                          className="grid size-8 place-items-center rounded-xl text-home-muted hover:bg-home-raised hover:text-home-text"
                        >
                          <MoreHorizontal size={17} />
                        </button>
                      </Dropdown>
                    </div>

                    {/* 5-Section Interactive Permission Matrix */}
                    <div className="grid grid-cols-2 gap-2">
                      {SECTION_LIST.map(sec => {
                        const info = member.sectionPerms[sec.key];
                        const permMenu: MenuProps = {
                          items: [
                            {
                              key: 'edit',
                              icon: <Pencil size={13} className="text-emerald-500" />,
                              label: 'مشاهدة وتعديل',
                              onClick: () => void handleSetSectionPerm(member, sec.key, 'edit'),
                            },
                            {
                              key: 'view',
                              icon: <Eye size={13} className="text-sky-500" />,
                              label: 'مشاهدة فقط',
                              onClick: () => void handleSetSectionPerm(member, sec.key, 'view'),
                            },
                            { type: 'divider' },
                            {
                              key: 'none',
                              icon: <Lock size={13} className="text-home-muted" />,
                              label: 'مغلق (غير متشارك)',
                              onClick: () => void handleSetSectionPerm(member, sec.key, 'none'),
                            },
                          ],
                        };

                        return (
                          <Dropdown key={sec.key} menu={permMenu} trigger={['click']}>
                            <button
                              type="button"
                              disabled={busyKey === `${member.key}:${sec.key}`}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start transition-all ${
                                info.level === 'edit'
                                  ? 'border-emerald-500/30 bg-emerald-500/8 hover:border-emerald-500/60'
                                  : info.level === 'view'
                                    ? 'border-sky-500/30 bg-sky-500/8 hover:border-sky-500/60'
                                    : 'border-home-border bg-home-raised/45 opacity-75 hover:opacity-100'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-home-text">
                                <span
                                  className={
                                    info.level === 'edit'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : info.level === 'view'
                                        ? 'text-sky-600 dark:text-sky-400'
                                        : 'text-home-muted'
                                  }
                                >
                                  {sec.icon}
                                </span>
                                <span className="truncate">{sec.label}</span>
                              </span>
                              <span
                                className={`shrink-0 text-[10.5px] font-extrabold ${
                                  info.level === 'edit'
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : info.level === 'view'
                                      ? 'text-sky-700 dark:text-sky-300'
                                      : 'text-home-muted'
                                }`}
                              >
                                {info.level === 'edit' ? 'تعديل' : info.level === 'view' ? 'مشاهدة' : 'مغلق'}
                              </span>
                            </button>
                          </Dropdown>
                        );
                      })}
                    </div>

                    {/* Individual Shared Tasks inside this member's card */}
                    {member.taskGrants.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-home-border pt-3">
                        <span className="w-full text-[10.5px] font-bold text-home-muted">
                          مهام فردية مشتركة معه:
                        </span>
                        {member.taskGrants.map(tg => (
                          <span
                            key={tg.id}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-home-border bg-home-raised px-2.5 py-1 text-[11px] font-bold text-home-text"
                          >
                            <ListChecks size={12} className="shrink-0 text-sky-500" />
                            <span className="truncate">
                              {tg.taskId ? taskTitleMap.get(tg.taskId) ?? 'مهمة مشتركة' : 'مهمة'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRevokeGrant(tg)}
                              aria-label="إلغاء مشاركة المهمة"
                              className="text-home-muted hover:text-rose-500"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ================= TAB 2: SHARED WITH ME ================= */}
      {activeTab === 'shared_with_me' && (
        <div className="flex flex-col gap-4">
          {sharedWithMeCount === 0 ? (
            <div className="home-card-shadow flex flex-col items-center gap-2 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-home-raised text-home-muted">
                <Home size={22} />
              </span>
              <h3 className="text-sm font-black text-home-text">لا توجد بيوت أو مهام مشتركة معك حالياً</h3>
              <p className="max-w-sm text-xs text-home-muted">
                عندما يشاركك أحد أفراد أسرتك بيته أو مهمة معينة ستظهر لك هنا مباشرة.
              </p>
            </div>
          ) : (
            <>
              {availableSharedHomes.length > 0 && (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {availableSharedHomes.map((home, idx) => (
                    <article
                      key={home.ownerUserId}
                      className="home-card-shadow flex flex-col gap-3.5 rounded-2xl border border-home-border bg-home-panel p-4.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                          >
                            {home.ownerDisplayName.trim().charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-black text-home-text">
                              منزل {home.ownerDisplayName}
                            </h3>
                            <p className="text-[11px] text-home-muted">اضغط للدخول إلى الأقسام المتاحة</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSharedOwnerId(home.ownerUserId);
                            navigate(getFirstAccessibleRouteForHome(home.permissions));
                          }}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-extrabold text-home-button-text hover:bg-home-button-hover"
                        >
                          <span>ادخل البيت</span>
                          <ArrowLeft size={14} />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 border-t border-home-border pt-3">
                        {SECTION_LIST.map(sec => {
                          const perm = home.permissions[sec.key];
                          if (perm === 'none') return null;
                          return (
                            <span
                              key={sec.key}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                perm === 'edit'
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                              }`}
                            >
                              {sec.icon}
                              <span>{sec.label}</span>
                              <span className="opacity-75">· {perm === 'edit' ? 'تعديل' : 'مشاهدة'}</span>
                            </span>
                          );
                        })}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {sharedWithMeTasks.length > 0 && (
                <div className="home-card-shadow overflow-hidden rounded-2xl border border-home-border bg-home-panel">
                  <div className="flex items-center justify-between border-b border-home-border bg-home-raised/60 px-4 py-2.5 text-xs font-extrabold text-home-muted">
                    <span>مهام فردية مشتركة معك ({sharedWithMeTasks.length})</span>
                    <button
                      type="button"
                      onClick={() => navigate('/home/tasks')}
                      className="text-home-accent hover:underline"
                    >
                      عرض الكل في المهام
                    </button>
                  </div>
                  <div className="divide-y divide-home-border">
                    {sharedWithMeTasks.map(item => {
                      const done = Boolean(item.task.isCompleted);
                      const canEdit = item.permission === 'edit';
                      return (
                        <div key={item.grantId} className="flex items-center gap-3 px-4 py-3">
                          <button
                            type="button"
                            disabled={!canEdit || busyKey === item.task.id}
                            onClick={() =>
                              void handleToggleSingleSharedTask(
                                item.ownerUserId,
                                item.task.id,
                                item.task.title,
                                !done
                              )
                            }
                            aria-label={item.task.title}
                            className={`grid size-5.5 shrink-0 place-items-center rounded-full border-2 transition-all ${
                              done
                                ? 'border-success-base bg-success-base text-on-accent'
                                : canEdit
                                  ? 'border-border-strong text-transparent hover:border-success-base'
                                  : 'cursor-not-allowed border-border-subtle text-transparent opacity-60'
                            }`}
                          >
                            <Check size={12} strokeWidth={3} />
                          </button>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`truncate text-sm font-bold ${
                                done ? 'text-home-muted line-through' : 'text-home-text'
                              }`}
                            >
                              {item.task.title}
                            </div>
                            <div className="mt-0.5 text-[11px] text-home-muted">
                              من {item.ownerDisplayName} · {canEdit ? 'يمكنك الإنجاز' : 'مشاهدة فقط'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
