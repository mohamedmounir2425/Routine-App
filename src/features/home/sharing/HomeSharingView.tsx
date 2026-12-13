import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate } from 'react-router-dom';
import { App, Input, Select, Tooltip } from 'antd';
import {
  ArrowLeft,
  Check,
  Eye,
  Home,
  ListChecks,
  LogIn,
  Mail,
  Pencil,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import type { LifeTask } from '../../../types';
import { HomeModal } from '../components/HomeModal';
import {
  SHARE_SECTION_SCOPES,
  getShareScopeLabel,
  getShareStatusLabel,
  type ShareGrant,
  type SharePermission,
  type ShareSectionScope,
} from './shareModel';
import {
  createShareInvite,
  respondToShareInvite,
  revokeShareGrant,
  updateShareGrantPermission,
} from './shareRepository';
import { emitHomeCollabEvent, respondToShareGrantCloud } from './homeRealtimeService';
import { useSharedHome } from './SharedHomeContext';

type SharingTab = 'members' | 'incoming' | 'shared_with_me';

const AVATAR_COLORS = [
  'bg-emerald-600 text-white',
  'bg-sky-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
];

export const HomeSharingView: React.FC = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { user, openAuthModal, triggerSync } = useAuth();
  const {
    incomingGrants,
    availableSharedHomes,
    sharedWithMeTasks,
    participantProfiles: profiles,
    setActiveSharedOwnerId,
    refreshIncomingGrants,
  } = useSharedHome();

  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest';
  const isGuest = CURRENT_WORKSPACE === 'guest';

  const [localGrants, setLocalGrants] = useState<ShareGrant[]>([]);
  const [homeTasks, setHomeTasks] = useState<LifeTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<SharingTab>('members');
  const [inviteOpen, setInviteOpen] = useState(false);

  // Invite modal state
  const [email, setEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [targetMode, setTargetMode] = useState<'space' | 'task'>('space');
  const [scope, setScope] = useState<ShareSectionScope>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [permission, setPermission] = useState<SharePermission>('edit');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const sub = liveQuery(async () => ({
      grants: await db.shareGrants.orderBy('invitedAt').reverse().toArray(),
      tasks: await db.tasks.where('spaceId').equals('home').toArray(),
    })).subscribe({
      next: data => {
        setLocalGrants(data.grants);
        setHomeTasks(data.tasks.filter(t => !t.isCompleted));
        setLoading(false);
      },
      error: () => {
        message.error('تعذر تحميل إعدادات المشاركة.');
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [message]);

  useEffect(() => {
    if (!isGuest && user) void refreshIncomingGrants();
  }, [isGuest, user, refreshIncomingGrants]);

  const grants = useMemo(() => {
    const byId = new Map<string, ShareGrant>();
    for (const g of localGrants) byId.set(g.id, g);
    for (const g of incomingGrants) byId.set(g.id, g);
    return [...byId.values()].sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
  }, [localGrants, incomingGrants]);

  const taskTitleMap = useMemo(() => new Map(homeTasks.map(t => [t.id, t.title])), [homeTasks]);

  const { outgoing, pendingIncoming } = useMemo(() => {
    const out: ShareGrant[] = [];
    const inc: ShareGrant[] = [];
    for (const g of grants) {
      if (g.invitedByUserId === currentUserId) {
        if (g.status !== 'revoked') out.push(g);
      } else if (g.status === 'pending') {
        inc.push(g);
      }
    }
    return { outgoing: out, pendingIncoming: inc };
  }, [grants, currentUserId]);

  const resolveMemberLabel = (grant: ShareGrant, isIncoming: boolean) => {
    const uid = isIncoming ? grant.invitedByUserId : grant.sharedWithUserId;
    if (uid && profiles[uid]) return profiles[uid];
    return grant.partnerDisplayName || grant.invitedEmail || 'عضو مشارك';
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || busyId) return;
    if (targetMode === 'task' && !selectedTaskId) {
      message.warning('اختر المهمة التي تريد مشاركتها أولاً.');
      return;
    }
    setBusyId('create');
    try {
      await createShareInvite({
        invitedEmail: email,
        partnerDisplayName: memberName,
        userSpaceId: targetMode === 'space' ? 'home' : null,
        taskId: targetMode === 'task' ? selectedTaskId : null,
        sectionScope: targetMode === 'space' ? scope : 'all',
        permission,
      });
      setEmail('');
      setMemberName('');
      setSelectedTaskId('');
      setInviteOpen(false);
      message.success('تم إرسال الدعوة بنجاح.');
      if (!isGuest && user?.id) {
        void triggerSync();
        emitHomeCollabEvent({
          actorUserId: user.id,
          actorName:
            (user.user_metadata?.full_name as string | undefined) ||
            user.email?.split('@')[0] ||
            'عضو',
          kind: 'share_invited',
          title: 'دعوة مشاركة جديدة',
          detail:
            targetMode === 'task'
              ? `شارك معك مهمة: ${taskTitleMap.get(selectedTaskId) ?? 'مهمة منزلية'}`
              : `شارك معك ${getShareScopeLabel(scope)}`,
        });
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  const handlePermissionAction = async (grant: ShareGrant, value: SharePermission | 'revoke') => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      if (value === 'revoke') {
        await revokeShareGrant(grant.id);
        message.success('تم سحب صلاحية الوصول.');
      } else if (value !== grant.permission) {
        await updateShareGrantPermission(grant.id, value);
        message.success(value === 'edit' ? 'تم التحديث إلى مشاهدة وتعديل' : 'تم التحديث إلى مشاهدة فقط');
      }
      if (!isGuest) void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تعديل الصلاحية.');
    } finally {
      setBusyId('');
    }
  };

  const handleRespond = async (grant: ShareGrant, decision: 'accepted' | 'declined') => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      const ok = !isGuest ? await respondToShareGrantCloud(grant.id, decision) : false;
      if (!ok) await respondToShareInvite(grant.id, decision);
      await refreshIncomingGrants();
      message.success(decision === 'accepted' ? 'تم قبول الدعوة بنجاح!' : 'تم رفض الدعوة.');
      if (!isGuest) void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تحديث الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  const sharedWithMeCount = availableSharedHomes.length + sharedWithMeTasks.length;

  return (
    <section className="flex min-w-0 flex-col gap-4 text-home-text" dir="rtl">
      {/* ================= CLICKUP / JIRA STYLE HEADER ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-home-border bg-home-panel px-4 py-3.5 shadow-2xs">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-home-text">إدارة الوصول والأعضاء</h2>
            <Tooltip title="مساحات الصحة والعبادة والماليات وبوصلة اليوم محمية 100% بـ RLS ولا تُشارك أبداً">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck size={12} />
                <span>خصوصية محمية RLS</span>
              </span>
            </Tooltip>
          </div>
          <p className="mt-0.5 text-xs text-home-muted">
            تحكم في من يمكنه مشاهدة أو تعديل مساحة المنزل أو المهام المحددة مع الأسرة والأصدقاء.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isGuest && (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 text-xs font-bold text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
            >
              <LogIn size={15} />
              <span>تسجيل الدخول</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-bold text-home-button-text shadow-xs transition-colors hover:bg-home-button-hover"
          >
            <UserPlus size={15} />
            <span>دعوة عضو</span>
          </button>
        </div>
      </div>

      {/* ================= SEGMENTED TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-xl bg-home-raised p-1">
          {(
            [
              { id: 'members', label: 'الأعضاء والصلاحيات', count: outgoing.length },
              { id: 'shared_with_me', label: 'مشترك معي', count: sharedWithMeCount },
              { id: 'incoming', label: 'الدعوات الواردة', count: pendingIncoming.length },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? 'bg-home-panel text-home-text shadow-2xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    tab.id === 'incoming'
                      ? 'bg-rose-500 text-white'
                      : 'bg-home-raised text-home-muted'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ================= TAB 1: MEMBERS & ACCESS DIRECTORY (ClickUp/Notion Table) ================= */}
      {activeTab === 'members' && (
        <div className="overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs">
          {loading ? (
            <div className="py-12 text-center text-xs text-home-muted">جارٍ تحميل الأعضاء…</div>
          ) : outgoing.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-home-selection text-home-accent">
                <Users size={22} />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-home-text">لم تضف أي أعضاء بعد</h3>
                <p className="mt-1 max-w-sm text-xs text-home-muted">
                  ادعُ أفراد الأسرة أو الأصدقاء لمشاركة خزين البيت أو المشتريات أو مهمة محددة مع صلاحية مشاهدة أو تعديل.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-bold text-home-button-text"
              >
                <UserPlus size={14} />
                <span>دعوة أول عضو</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-home-border">
              {/* Desktop table header */}
              <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_120px_170px] items-center gap-3 bg-home-raised/60 px-4 py-2.5 text-[11px] font-extrabold text-home-muted sm:grid">
                <span>العضو</span>
                <span>النطاق / المورد</span>
                <span>الحالة</span>
                <span className="text-end">مستوى الوصول</span>
              </div>

              {outgoing.map((grant, idx) => {
                const name = resolveMemberLabel(grant, false);
                const isActive = grant.status === 'accepted';
                return (
                  <div
                    key={grant.id}
                    className="grid grid-cols-1 items-center gap-3 px-4 py-3 transition-colors hover:bg-home-raised/35 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_120px_170px]"
                  >
                    {/* Member Avatar + Name + Email */}
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                      >
                        {name.trim().charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-home-text">{name}</div>
                        {grant.invitedEmail && (
                          <div className="truncate text-[11px] text-home-muted" dir="ltr">
                            {grant.invitedEmail}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Resource / Scope pill */}
                    <div className="flex items-center">
                      <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-lg border border-home-border bg-home-raised px-2.5 py-1 text-[11.5px] font-bold text-home-text">
                        {grant.taskId ? <ListChecks size={13} className="shrink-0 text-sky-500" /> : <Home size={13} className="shrink-0 text-emerald-500" />}
                        <span className="truncate">
                          {grant.taskId
                            ? taskTitleMap.get(grant.taskId) ?? 'مهمة مشتركة'
                            : getShareScopeLabel(grant.sectionScope)}
                        </span>
                      </span>
                    </div>

                    {/* Status dot */}
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span
                        className={`size-2 rounded-full ${
                          isActive
                            ? 'bg-emerald-500'
                            : grant.status === 'pending'
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                        }`}
                      />
                      <span className={isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-home-muted'}>
                        {getShareStatusLabel(grant.status)}
                      </span>
                    </div>

                    {/* Inline Permission Dropdown (ClickUp / Notion style) */}
                    <div className="flex justify-end">
                      <Select
                        size="middle"
                        disabled={busyId === grant.id}
                        value={grant.permission}
                        onChange={val => void handlePermissionAction(grant, val as SharePermission | 'revoke')}
                        className="w-full sm:w-40"
                        options={[
                          { value: 'edit', label: 'مشاهدة وتعديل' },
                          { value: 'view', label: 'مشاهدة فقط' },
                          { value: 'revoke', label: 'إزالة الوصول' },
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: SHARED WITH ME (Direct Jump Cards) ================= */}
      {activeTab === 'shared_with_me' && (
        <div className="flex flex-col gap-3">
          {sharedWithMeCount === 0 ? (
            <div className="rounded-2xl border border-home-border bg-home-panel px-6 py-12 text-center text-xs text-home-muted">
              لا توجد مساحات أو مهام مشتركة معك حالياً.
            </div>
          ) : (
            <>
              {availableSharedHomes.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs">
                  <div className="border-b border-home-border bg-home-raised/60 px-4 py-2.5 text-xs font-extrabold text-home-muted">
                    مساحات منزل مشتركة معك ({availableSharedHomes.length})
                  </div>
                  <div className="divide-y divide-home-border">
                    {availableSharedHomes.map((home, idx) => (
                      <div key={home.ownerUserId} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid size-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                          >
                            {home.ownerDisplayName.trim().charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-home-text">
                              منزل {home.ownerDisplayName}
                            </div>
                            <div className="text-[11px] text-home-muted">
                              الخزين والمشتريات والوصفات والمهام المشتركة
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSharedOwnerId(home.ownerUserId);
                            navigate('/home/inventory');
                          }}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text hover:bg-home-button-hover"
                        >
                          <span>فتح المساحة</span>
                          <ArrowLeft size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sharedWithMeTasks.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs">
                  <div className="border-b border-home-border bg-home-raised/60 px-4 py-2.5 text-xs font-extrabold text-home-muted">
                    مهام فردية مشتركة معك ({sharedWithMeTasks.length})
                  </div>
                  <div className="divide-y divide-home-border">
                    {sharedWithMeTasks.map(item => (
                      <div key={item.grantId} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-home-text">{item.task.title}</div>
                          <div className="mt-0.5 text-[11px] text-home-muted">
                            من: {item.ownerDisplayName} · {item.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/home/tasks')}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-text hover:border-home-accent"
                        >
                          <span>عرض في المهام</span>
                          <ArrowLeft size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================= TAB 3: PENDING INCOMING INVITES ================= */}
      {activeTab === 'incoming' && (
        <div className="overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs">
          {pendingIncoming.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-home-muted">
              لا توجد دعوات واردة بانتظار الرد.
            </div>
          ) : (
            <div className="divide-y divide-home-border">
              {pendingIncoming.map((grant, idx) => {
                const inviter = resolveMemberLabel(grant, true);
                return (
                  <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                      >
                        {inviter.trim().charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-home-text">دعوة من {inviter}</div>
                        <div className="mt-0.5 text-xs text-home-muted">
                          {grant.taskId ? 'مهمة مشتركة' : getShareScopeLabel(grant.sectionScope)} ·{' '}
                          {grant.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === grant.id}
                        onClick={() => void handleRespond(grant, 'accepted')}
                        className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Check size={14} /> قبول
                      </button>
                      <button
                        type="button"
                        disabled={busyId === grant.id}
                        onClick={() => void handleRespond(grant, 'declined')}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-muted hover:text-rose-500"
                      >
                        <X size={14} /> رفض
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= CLICKUP-STYLE INVITE MODAL ================= */}
      <HomeModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="دعوة عضو للمشاركة"
        width={520}
        className="border border-home-border bg-home-panel shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-home-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-home-selection text-home-accent">
              <UserPlus size={18} />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-home-text">دعوة عضو للمشاركة</h3>
              <p className="text-[11px] text-home-muted">تُربط الدعوة تلقائياً فور دخوله بنفس البريد الإلكتروني</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInviteOpen(false)}
            className="grid size-8 place-items-center rounded-lg text-home-muted hover:bg-home-raised hover:text-home-text"
            aria-label="إغلاق"
          >
            <X size={17} />
          </button>
        </header>

        <form id="share-invite-form" onSubmit={e => void handleInvite(e)} className="flex flex-col gap-3.5 p-5">
          {/* Target Mode */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-home-raised p-1">
            <button
              type="button"
              onClick={() => setTargetMode('space')}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
                targetMode === 'space' ? 'bg-home-panel text-home-text shadow-2xs' : 'text-home-muted'
              }`}
            >
              <Home size={14} />
              <span>مساحة / قسم</span>
            </button>
            <button
              type="button"
              onClick={() => setTargetMode('task')}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
                targetMode === 'task' ? 'bg-home-panel text-home-text shadow-2xs' : 'text-home-muted'
              }`}
            >
              <ListChecks size={14} />
              <span>مهمة محددة</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
              البريد الإلكتروني *
              <Input
                type="email"
                dir="ltr"
                required
                prefix={<Mail size={14} className="text-home-muted" />}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="h-10!"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
              الاسم الظاهر (اختياري)
              <Input
                value={memberName}
                onChange={e => setMemberName(e.target.value)}
                placeholder="مثلاً: سارة، أحمد…"
                maxLength={120}
                className="h-10!"
              />
            </label>
          </div>

          {targetMode === 'space' ? (
            <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
              القسم المُشارك
              <Select
                value={scope}
                onChange={setScope}
                className="h-10!"
                options={SHARE_SECTION_SCOPES.map(s => ({ value: s.id, label: s.label }))}
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
              اختر المهمة *
              <Select
                value={selectedTaskId || undefined}
                onChange={setSelectedTaskId}
                placeholder={homeTasks.length ? 'اختر مهمة منزلية…' : 'لا توجد مهام نشطة'}
                className="h-10!"
                options={homeTasks.map(t => ({ value: t.id, label: t.title }))}
              />
            </label>
          )}

          <div className="flex flex-col gap-1 text-xs font-bold text-home-muted">
            <span>مستوى الصلاحية</span>
            <div className="grid h-10 grid-cols-2 gap-1.5 rounded-xl bg-home-raised p-1">
              <button
                type="button"
                onClick={() => setPermission('edit')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
                  permission === 'edit' ? 'bg-home-panel text-home-text shadow-2xs' : 'text-home-muted'
                }`}
              >
                <Pencil size={13} /> مشاهدة وتعديل
              </button>
              <button
                type="button"
                onClick={() => setPermission('view')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
                  permission === 'view' ? 'bg-home-panel text-home-text shadow-2xs' : 'text-home-muted'
                }`}
              >
                <Eye size={13} /> مشاهدة فقط
              </button>
            </div>
          </div>
        </form>

        <footer className="flex items-center justify-end gap-2 border-t border-home-border px-5 py-3.5">
          <button
            type="button"
            onClick={() => setInviteOpen(false)}
            className="h-9 rounded-xl border border-home-border bg-home-raised px-4 text-xs font-bold text-home-text"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="share-invite-form"
            disabled={Boolean(busyId) || !email.trim() || (targetMode === 'task' && !selectedTaskId)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-bold text-home-button-text hover:bg-home-button-hover disabled:opacity-50"
          >
            <UserPlus size={14} />
            <span>{busyId === 'create' ? 'جارٍ الإرسال…' : 'إرسال الدعوة'}</span>
          </button>
        </footer>
      </HomeModal>
    </section>
  );
};
