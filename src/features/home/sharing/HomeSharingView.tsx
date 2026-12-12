import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { App, Input, Popconfirm, Select } from 'antd';
import {
  Check,
  Eye,
  Lock,
  Mail,
  Pencil,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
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
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest';
  const isGuest = CURRENT_WORKSPACE === 'guest';

  const [grants, setGrants] = useState<ShareGrant[]>([]);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [scope, setScope] = useState<ShareSectionScope>('all');
  const [permission, setPermission] = useState<SharePermission>('edit');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const sub = liveQuery(() => db.shareGrants.orderBy('invitedAt').reverse().toArray()).subscribe({
      next: rows => {
        setGrants(rows);
        setLoading(false);
      },
      error: () => {
        message.error('تعذر تحميل إعدادات المشاركة.');
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [message]);

  const { outgoing, incoming } = useMemo(() => {
    const out: ShareGrant[] = [];
    const inc: ShareGrant[] = [];
    for (const g of grants) {
      if (g.invitedByUserId === currentUserId) out.push(g);
      else inc.push(g);
    }
    return { outgoing: out, incoming: inc };
  }, [grants, currentUserId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || busyId) return;
    setBusyId('create');
    try {
      await createShareInvite({
        invitedEmail: email,
        partnerDisplayName: partnerName,
        userSpaceId: 'home',
        sectionScope: scope,
        permission,
      });
      setEmail('');
      setPartnerName('');
      message.success('تم إنشاء دعوة المشاركة وحفظها للمزامنة.');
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
      await respondToShareInvite(grant.id, decision);
      message.success(decision === 'accepted' ? 'تم قبول المشاركة بنجاح.' : 'تم رفض الدعوة.');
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
          <h2 className="text-sm font-extrabold text-home-text">حارس الخصوصية مُفعّل على مستوى قاعدة البيانات (RLS)</h2>
          <p className="mt-1 text-xs leading-relaxed text-home-muted">
            المشاركة هنا تقتصر فقط على <strong>مساحة المنزل والمطبخ</strong> حسب القسم الذي تحدده.
            مساحات <strong>الصحة، العبادة، الماليات، وبوصلة اليوم (Today)</strong> تظل شخصية 100% ولا يمكن مشاركتها أو الاطلاع عليها أبداً.
          </p>
        </div>
      </div>

      {isGuest && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
          <Lock size={15} className="shrink-0" />
          <span>أنت حالياً في وضع الضيف — يمكنك تجهيز الدعوات محلياً وستُزامن تلقائياً بعد تسجيل الدخول.</span>
        </div>
      )}

      {/* ================= INVITE FORM ================= */}
      <form
        onSubmit={e => void handleInvite(e)}
        className="flex flex-col gap-3 rounded-2xl border border-home-border bg-home-panel p-4 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <UserPlus size={18} className="text-home-accent" />
          <h3 className="text-sm font-extrabold text-home-text">دعوة شريك الحياة لمساحة المنزل</h3>
        </div>
        <p className="text-xs text-home-muted">
          يمكنك الدعوة بالبريد الإلكتروني حتى قبل إنشاء الحساب — تُربط الدعوة تلقائياً بعد توثيق البريد الإلكتروني.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
            البريد الإلكتروني للشريك *
            <Input
              type="email"
              dir="ltr"
              required
              prefix={<Mail size={14} className="text-home-muted" />}
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="partner@example.com"
              className="h-11!"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-home-muted">
            الاسم الظاهر (اختياري)
            <Input
              value={partnerName}
              onChange={e => setPartnerName(e.target.value)}
              placeholder="مثلاً: زوجتي / زوجي"
              maxLength={120}
              className="h-11!"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            disabled={Boolean(busyId) || !email.trim()}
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
                      {grant.partnerDisplayName || grant.invitedEmail || 'مستخدم مشارك'}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeStyle(grant.status)}`}>
                      {getShareStatusLabel(grant.status)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-home-muted">
                    {getShareScopeLabel(grant.sectionScope)} · {grant.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}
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
            <span>الصلاحيات والدعوات المرسلة ({outgoing.length})</span>
          </h3>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-home-muted">جارٍ تحميل قائمة المشاركة…</p>
        ) : outgoing.length === 0 ? (
          <p className="py-6 text-center text-xs text-home-muted">
            لم تُرسل أي دعوات مشاركة بعد. أضف البريد الإلكتروني أعلاه لمشاركة المطبخ أو المشتريات.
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
                        {grant.partnerDisplayName || grant.invitedEmail || grant.sharedWithUserId}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeStyle(grant.status)}`}>
                        {getShareStatusLabel(grant.status)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-home-muted">
                      {grant.partnerDisplayName && grant.invitedEmail && <span dir="ltr">{grant.invitedEmail}</span>}
                      <span>· {getShareScopeLabel(grant.sectionScope)}</span>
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
                        title="إلغاء صلاحية المشاركة لهذا الشريك؟"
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
