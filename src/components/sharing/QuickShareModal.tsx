import React, { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { Eye, Pencil, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/database';
import { CURRENT_WORKSPACE } from '../../db/workspaceScope';
import { useAuth } from '../../context/AuthContext';
import {
  getShareStatusLabel,
  type ShareGrant,
  type SharePermission,
} from '../../db/sharing/shareModel';
import {
  createShareInvite,
  listPlanShareGrants,
  revokeShareGrant,
  updateShareGrantPermission,
} from '../../db/sharing/shareRepository';
import { emitCloudCollabNotification } from '../../db/sharing/collabNotificationService';
import { ConfirmOverlay, ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import { FormSegmentedControl } from '../ui/form-primitives';
import { blurActiveElement } from '../../hooks/useVisualViewport';
import { cn } from '../../lib/utils';

export interface QuickShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goalPlanId: string;
  goalPlanTitle: string;
  onChanged?: () => void;
}

const PERMISSION_OPTIONS: Array<{
  value: SharePermission;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    value: 'view',
    label: 'شريك التزام / متابع',
    icon: <Eye strokeWidth={1.75} />,
  },
  {
    value: 'edit',
    label: 'هدف مشترك',
    icon: <Pencil strokeWidth={1.75} />,
  },
];

export const QuickShareModal: React.FC<QuickShareModalProps> = ({
  open,
  onOpenChange,
  goalPlanId,
  goalPlanTitle,
  onChanged,
}) => {
  const { user, triggerSync } = useAuth();
  const isGuest = CURRENT_WORKSPACE === 'guest';

  const [email, setEmail] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [permission, setPermission] = useState<SharePermission>('view');
  const [submitting, setSubmitting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [grants, setGrants] = useState<ShareGrant[]>([]);
  const [busyGrantId, setBusyGrantId] = useState<string | null>(null);

  const isDirty = Boolean(email.trim() || partnerName.trim());

  const loadGrants = useCallback(async () => {
    const rows = await listPlanShareGrants(goalPlanId, db);
    return rows.filter((g) => g.status === 'pending' || g.status === 'accepted');
  }, [goalPlanId]);

  useEffect(() => {
    if (!open || !goalPlanId) return;
    const sub = liveQuery(() => loadGrants()).subscribe({
      next: (rows) => setGrants(rows),
      error: (err) => console.error('Failed to load plan share grants:', err),
    });
    return () => sub.unsubscribe();
  }, [open, goalPlanId, loadGrants]);

  const resetAndClose = () => {
    blurActiveElement();
    setEmail('');
    setPartnerName('');
    setPermission('view');
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (isDirty && !submitting) {
      setDiscardOpen(true);
      return;
    }
    resetAndClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || submitting) return;

    setSubmitting(true);
    try {
      const created = await createShareInvite({
        invitedEmail: cleanEmail,
        partnerDisplayName: partnerName.trim() || null,
        userSpaceId: null,
        taskId: null,
        projectId: null,
        goalPlanId,
        sectionScope: 'all',
        permission,
      });

      if (!isGuest && user?.id) {
        const actorName =
          user.user_metadata?.user_name ||
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          'صاحب الهدف';
        emitCloudCollabNotification(
          {
            actorUserId: user.id,
            actorName: String(actorName),
            roomOwnerId: user.id,
            kind: 'plan_share_invited',
            title: 'دعوة لمشاركة هدف',
            detail:
              permission === 'edit'
                ? `دعاك للمشاركة في تعديل وإنجاز هدف «${goalPlanTitle}»`
                : `دعاك كشريك التزام لمتابعة هدف «${goalPlanTitle}»`,
            entityType: 'plan',
            entityId: goalPlanId,
            goalPlanId,
            targetRoute: `/plans/roadmap/${goalPlanId}`,
            grantId: created.id,
            itemName: goalPlanTitle,
            priority: 'urgent',
          },
          user.id
        );
        void triggerSync();
      }

      toast.success('تم إرسال الدعوة لهذا الهدف');
      setEmail('');
      setPartnerName('');
      setPermission('view');
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePermission = async (grant: ShareGrant) => {
    const nextPerm: SharePermission = grant.permission === 'edit' ? 'view' : 'edit';
    setBusyGrantId(grant.id);
    try {
      await updateShareGrantPermission(grant.id, nextPerm);
      if (!isGuest) void triggerSync();
      toast.success(
        nextPerm === 'edit' ? 'تم منح صلاحية الهدف المشترك' : 'تم التحويل إلى متابع فقط'
      );
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحديث الصلاحية.');
    } finally {
      setBusyGrantId(null);
    }
  };

  const handleRevoke = async (grant: ShareGrant) => {
    setBusyGrantId(grant.id);
    try {
      await revokeShareGrant(grant.id);
      if (!isGuest) void triggerSync();
      toast.success('تم إلغاء المشاركة');
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إلغاء المشاركة.');
    } finally {
      setBusyGrantId(null);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        kind="form"
        title="مشاركة الهدف"
        description={goalPlanTitle}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="submit"
              form="plan-quick-share-form"
              disabled={submitting || !email.trim()}
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="size-4" strokeWidth={1.75} />
              <span>{submitting ? 'جارٍ الإرسال…' : 'إرسال الدعوة'}</span>
            </button>
          </div>
        }
      >
        <form
          id="plan-quick-share-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4 [&>*]:shrink-0 text-right font-['Tajawal']"
        >
          <div className="space-y-1.5">
            <label htmlFor="plan-share-email" className="block text-xs font-bold text-text-secondary">
              البريد الإلكتروني للشريك
            </label>
            <input
              id="plan-share-email"
              type="email"
              dir="ltr"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm text-left focus:outline-none focus:border-space-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="plan-share-name" className="block text-xs font-bold text-text-secondary">
              الاسم الظاهر لك (اختياري)
            </label>
            <input
              id="plan-share-name"
              type="text"
              maxLength={120}
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="مثال: أحمد، سارة"
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-text-secondary">دور الشريك</span>
            <FormSegmentedControl
              columns={2}
              value={permission}
              onChange={setPermission}
              options={PERMISSION_OPTIONS}
            />
            <p className="text-[11px] text-text-muted leading-relaxed">
              {permission === 'edit'
                ? 'يمكنه إضافة وتعديل المحطات والمهام المرتبطة بهذا الهدف فقط.'
                : 'يمكنه متابعة التقدم وإرسال رسائل تشجيع دون تعديل الخطوات.'}
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-success-border/60 bg-success-soft/50 px-3 py-2.5 text-[11px] leading-relaxed text-success-text">
            <ShieldCheck className="size-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <span>
              المشاركة مقصورة على هذا الهدف فقط. باقي خططك ومساحاتك الشخصية تبقى خاصة تماماً.
            </span>
          </div>

          {grants.length > 0 && (
            <div className="pt-2 space-y-2">
              <span className="block text-xs font-bold text-text-secondary">
                الشركاء الحاليون ({grants.length})
              </span>
              <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                {grants.map((grant) => {
                  const display = grant.partnerDisplayName?.trim() || grant.invitedEmail || 'شريك';
                  const initial = (grant.partnerDisplayName?.trim() || grant.invitedEmail?.trim() || 'ش')[0].toUpperCase();
                  const busy = busyGrantId === grant.id;
                  return (
                    <li
                      key={grant.id}
                      className="flex items-center justify-between gap-2.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="size-8 rounded-full bg-bg-subtle border border-border-default text-text-primary text-xs font-bold flex items-center justify-center shrink-0">
                          {initial}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text-primary truncate m-0">
                            {display}
                          </p>
                          <p className="text-[11px] text-text-muted m-0 truncate">
                            {getShareStatusLabel(grant.status)} ·{' '}
                            {grant.permission === 'edit' ? 'هدف مشترك' : 'متابع'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePermission(grant)}
                          className={cn(
                            'min-h-9 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50',
                            grant.permission === 'edit'
                              ? 'border-space-border bg-space-soft text-space-text'
                              : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
                          )}
                        >
                          {grant.permission === 'edit' ? 'تعديل' : 'متابع'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`إلغاء مشاركة ${display}`}
                          onClick={() => void handleRevoke(grant)}
                          className="size-9 rounded-lg text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="size-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل الدعوة؟"
        description="لديك بيانات دعوة لم يتم إرسالها بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={resetAndClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
