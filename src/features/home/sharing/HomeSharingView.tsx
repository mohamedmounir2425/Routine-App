import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { App, Input, Popconfirm, Select } from 'antd';
import {
  Check,
  Eye,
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
import {
  fetchIncomingShareGrants,
  fetchShareParticipantProfiles,
  respondToShareGrantCloud,
} from './homeRealtimeService';

const statusBadgeStyle = (status: ShareGrant['status']) => {
  switch (status) {
    case 'accepted':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'pending':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'declined':
      return 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25';
    case 'revoked':
      return 'bg-home-raised text-home-muted border-home-border';
  }
};

export const HomeSharingView: React.FC = () => {
  const { message } = App.useApp();
  const { user, openAuthModal, triggerSync } = useAuth();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest';
  const isGuest = CURRENT_WORKSPACE === 'guest';

  const [localGrants, setLocalGrants] = useState<ShareGrant[]>([]);
  const [incomingCloudGrants, setIncomingCloudGrants] = useState<ShareGrant[]>([]);
  const [homeTasks, setHomeTasks] = useState<LifeTask[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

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

  const refreshCloud = useMemo(
    () => async () => {
      if (isGuest || !user) return;
      const [incoming, map] = await Promise.all([
        fetchIncomingShareGrants(currentUserId),
        fetchShareParticipantProfiles(),
      ]);
      setIncomingCloudGrants(incoming);
      setProfiles(map);
    },
    [isGuest, user, currentUserId]
  );

  useEffect(() => {
    if (isGuest || !user) {
      setIncomingCloudGrants([]);
      return;
    }
    void refreshCloud();
  }, [isGuest, user, localGrants.length, refreshCloud]);

  const grants = useMemo(() => {
    const byId = new Map<string, ShareGrant>();
    for (const g of localGrants) byId.set(g.id, g);
    for (const g of incomingCloudGrants) byId.set(g.id, g);
    return [...byId.values()].sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
  }, [localGrants, incomingCloudGrants]);

  const taskTitleMap = useMemo(
    () => new Map(homeTasks.map(t => [t.id, t.title])),
    [homeTasks]
  );

  const { outgoing, incoming } = useMemo(() => {
    const out: ShareGrant[] = [];
    const inc: ShareGrant[] = [];
    for (const g of grants) {
      if (g.invitedByUserId === currentUserId) out.push(g);
      else inc.push(g);
    }
    return { outgoing: out, incoming: inc };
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
      if (targetMode === 'task') setSelectedTaskId('');
      message.success('تم إنشاء دعوة المشاركة وحفظها للمزامنة.');
      if (!isGuest) void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  const handleTogglePermission = async (grant: ShareGrant) => {
    if (busyId) return;
    const next: SharePermission = grant.permission === 'edit' ? 'view' : 'edit';
    setBusyId(grant.id);
    try {
      await updateShareGrantPermission(grant.id, next);
      message.success(next === 'edit' ? 'تم ترقية الصلاحية إلى مشاهدة وتعديل' : 'تم تغيير الصلاحية إلى مشاهدة فقط');
      if (!isGuest) void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تعديل الصلاحية.');
    } finally {
      setBusyId('');
    }
  };

  const handleRevoke = async (grant: ShareGrant) => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      await revokeShareGrant(grant.id);
      message.success('تم إلغاء المشاركة فوراً.');
      if (!isGuest) void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر إلغاء المشاركة.');
    } finally {
      setBusyId('');
    }
  };

  const handleRespond = async (grant: ShareGrant, decision: 'accepted' | 'declined') => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      const ok = !isGuest ? await respondToShareGrantCloud(grant.id, decision) : false;
      if (!ok) {
        await respondToShareInvite(grant.id, decision);
      }
      await refreshCloud();
      message.success(decision === 'accepted' ? 'تم قبول المشاركة بنجاح.' : 'تم رفض الدعوة.');
      if (!isGuest) void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تحديث حالة الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-4 text-home-text" dir="rtl">
      {/* ================= PRIVACY GUARD BANNER ================= */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
          <ShieldCheck size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-extrabold text-home-text">حارس الخصوصية وحماية البيانات مُفعّل (RLS)</h2>
          <p className="mt-1 text-xs leading-relaxed text-home-muted">
            المشاركة هنا تقتصر فقط على <strong>مساحة المنزل أو المهمة التي تحددها</strong> مع الأسرة أو الأصدقاء، ولا تمسح بيانات أي طرف.
            مساحات <strong>الصحة، العبادة، الماليات، وبوصلة اليوم</strong> تظل شخصية 100% ولا يمكن مشاركتها أبداً.
          </p>
        </div>
      </div>

      {/* ================= GUEST MODE SIGN-IN CTA ================= */}
      {isGuest && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-amber-900 dark:text-amber-200">
              لتفعيل المشاركة الحية مع الآخرين، سجّل الدخول أولاً
            </div>
            <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/80">
              بيانات الجرد الحالية محفوظة ولن تُمسح — بمجرد تسجيل الدخول (بحساب Google أو البريد) تُرفع للسحابة وتبدأ المشاركة فوراً.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-bold text-home-button-text hover:bg-home-button-hover"
          >
            <LogIn size={15} />
            <span>تسجيل الدخول الآن</span>
          </button>
        </div>
      )}

      {/* ================= INVITE FORM ================= */}
      <form
        onSubmit={e => void handleInvite(e)}
        className="flex flex-col gap-3 rounded-2xl border border-home-border bg-home-panel p-4 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <UserPlus size={18} className="text-home-accent" />
          <h3 className="text-sm font-extrabold text-home-text">دعوة شخص للمشاركة (الأسرة أو الأصدقاء)</h3>
        </div>
        <p className="text-xs text-home-muted">
          يمكنك الدعوة بالبريد الإلكتروني حتى قبل إنشاء الحساب — تُربط الدعوة تلقائياً بمجرد دخوله بحساب Google أو بعد توثيق البريد.
        </p>

        {/* Share Target Switcher: Space/Section vs Specific Task */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-home-raised p-1">
          <button
            type="button"
            onClick={() => setTargetMode('space')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
              targetMode === 'space'
                ? 'bg-home-panel text-home-text shadow-2xs'
                : 'text-home-muted hover:text-home-text'
            }`}
          >
            <Users size={14} />
            <span>قائمة / قسم في المنزل</span>
          </button>
          <button
            type="button"
            onClick={() => setTargetMode('task')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
              targetMode === 'task'
                ? 'bg-home-panel text-home-text shadow-2xs'
                : 'text-home-muted hover:text-home-text'
            }`}
          >
            <ListChecks size={14} />
            <span>مهمة محددة فقط</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
            البريد الإلكتروني للشخص المدعو *
            <Input
              type="email"
              dir="ltr"
              required
              prefix={<Mail size={14} className="text-home-muted" />}
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="h-11!"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
            الاسم الظاهر (اختياري)
            <Input
              value={memberName}
              onChange={e => setMemberName(e.target.value)}
              placeholder="مثلاً: سارة، أحمد، أمي…"
              maxLength={120}
              className="h-11!"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {targetMode === 'space' ? (
            <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
              القسم المُشارك
              <Select
                value={scope}
                onChange={setScope}
                className="h-11!"
                options={SHARE_SECTION_SCOPES.map(s => ({
                  value: s.id,
                  label: s.label,
                }))}
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
              اختر المهمة المنزلية *
              <Select
                value={selectedTaskId || undefined}
                onChange={setSelectedTaskId}
                placeholder={homeTasks.length ? 'اختر مهمة…' : 'لا توجد مهام منزلية نشطة'}
                className="h-11!"
                options={homeTasks.map(t => ({
                  value: t.id,
                  label: t.title,
                }))}
              />
            </label>
          )}

          <div className="flex flex-col gap-1 text-xs font-bold text-home-muted">
            <span>مستوى الصلاحية</span>
            <div className="grid h-11 grid-cols-2 gap-1.5 rounded-xl bg-home-raised p-1">
              <button
                type="button"
                onClick={() => setPermission('edit')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
                  permission === 'edit'
                    ? 'bg-home-panel text-home-text shadow-2xs'
                    : 'text-home-muted hover:text-home-text'
                }`}
              >
                <Pencil size={13} />
                <span>مشاهدة وتعديل</span>
              </button>
              <button
                type="button"
                onClick={() => setPermission('view')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
                  permission === 'view'
                    ? 'bg-home-panel text-home-text shadow-2xs'
                    : 'text-home-muted hover:text-home-text'
                }`}
              >
                <Eye size={13} />
                <span>مشاهدة فقط</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={Boolean(busyId) || !email.trim() || (targetMode === 'task' && !selectedTaskId)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-home-button px-5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover disabled:opacity-50"
          >
            <UserPlus size={15} />
            <span>{busyId === 'create' ? 'جارٍ الإرسال…' : 'إرسال دعوة المشاركة'}</span>
          </button>
        </div>
      </form>

      {/* ================= INCOMING INVITES ================= */}
      {incoming.length > 0 && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-home-border bg-home-panel p-4 shadow-2xs">
          <h3 className="text-sm font-extrabold text-home-text">دعوات مشاركة واردة ({incoming.length})</h3>
          <div className="divide-y divide-home-border">
            {incoming.map(grant => (
              <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-home-text">
                      {resolveMemberLabel(grant, true)}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeStyle(grant.status)}`}>
                      {getShareStatusLabel(grant.status)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-home-muted">
                    {grant.taskId ? `مهمة: ${taskTitleMap.get(grant.taskId) ?? 'مهمة مشتركة'}` : getShareScopeLabel(grant.sectionScope)} ·{' '}
                    {grant.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}
                  </div>
                </div>
                {grant.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === grant.id}
                      onClick={() => void handleRespond(grant, 'accepted')}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Check size={14} /> قبول
                    </button>
                    <button
                      type="button"
                      disabled={busyId === grant.id}
                      onClick={() => void handleRespond(grant, 'declined')}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-muted hover:text-rose-500"
                    >
                      <X size={14} /> رفض
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= OUTGOING GRANTS ================= */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-home-border bg-home-panel p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-home-text">
            <Users size={16} className="text-home-accent" />
            <span>الأشخاص المشاركون والدعوات المرسلة ({outgoing.length})</span>
          </h3>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-home-muted">جارٍ تحميل قائمة المشاركة…</p>
        ) : outgoing.length === 0 ? (
          <p className="py-6 text-center text-xs text-home-muted">
            لم تُرسل أي دعوات مشاركة بعد. أضف البريد الإلكتروني أعلاه لمشاركة المطبخ أو المشتريات أو مهمة معينة.
          </p>
        ) : (
          <div className="divide-y divide-home-border">
            {outgoing.map(grant => {
              const active = grant.status === 'pending' || grant.status === 'accepted';
              return (
                <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-home-text">
                        {resolveMemberLabel(grant, false)}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeStyle(grant.status)}`}>
                        {getShareStatusLabel(grant.status)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-home-muted">
                      {grant.invitedEmail && <span dir="ltr">{grant.invitedEmail}</span>}
                      <span>
                        · {grant.taskId ? `مهمة: ${taskTitleMap.get(grant.taskId) ?? 'مهمة مشتركة'}` : getShareScopeLabel(grant.sectionScope)}
                      </span>
                      <span>· {grant.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}</span>
                    </div>
                  </div>

                  {active && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === grant.id}
                        onClick={() => void handleTogglePermission(grant)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-text hover:border-home-accent"
                      >
                        {grant.permission === 'edit' ? <Eye size={13} /> : <Pencil size={13} />}
                        <span>{grant.permission === 'edit' ? 'تحويل لمشاهدة فقط' : 'السماح بالتعديل'}</span>
                      </button>
                      <Popconfirm
                        title="إلغاء صلاحية المشاركة لهذا العضو؟"
                        okText="إلغاء المشاركة"
                        cancelText="تراجع"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => void handleRevoke(grant)}
                      >
                        <button
                          type="button"
                          disabled={busyId === grant.id}
                          className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                        >
                          <X size={14} />
                          <span>سحب</span>
                        </button>
                      </Popconfirm>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
