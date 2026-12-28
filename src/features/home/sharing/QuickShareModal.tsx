import React, { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { App, Input, Select } from 'antd';
import {
  Archive,
  Check,
  ChefHat,
  Eye,
  FolderKanban,
  Home,
  ListChecks,
  Lock,
  Mail,
  Pencil,
  ShieldCheck,
  ShoppingBasket,
  Sliders,
  UserPlus,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import type { LifeTask } from '../../../types';
import { HomeModal } from '../components/HomeModal';
import {
  getShareScopeLabel,
  type SharePermission,
  type ShareSectionScope,
} from './shareModel';
import { createShareInvite, updateShareGrantPermission } from './shareRepository';
import { emitHomeCollabEvent } from './homeRealtimeService';
import { useSharedHome, type SharedSectionKey } from './SharedHomeContext';

type SharePresetMode = 'full' | 'kitchen' | 'custom' | 'task';
type SectionChoice = 'none' | 'view' | 'edit';

const CUSTOM_SECTIONS: Array<{ key: SharedSectionKey; label: string; icon: React.ReactNode }> = [
  { key: 'shopping', label: 'المشتريات', icon: <ShoppingBasket size={15} className="text-rose-500" /> },
  { key: 'kitchen_inventory', label: 'خزين البيت', icon: <Archive size={15} className="text-emerald-500" /> },
  { key: 'recipes', label: 'أكلات البيت', icon: <ChefHat size={15} className="text-orange-500" /> },
  { key: 'home_tasks', label: 'المهام المنزلية', icon: <ListChecks size={15} className="text-sky-500" /> },
  { key: 'home_projects', label: 'مشاريع المنزل', icon: <FolderKanban size={15} className="text-amber-500" /> },
];

export const QuickShareModal: React.FC = () => {
  const { message } = App.useApp();
  const { user, triggerSync } = useAuth();
  const {
    quickShareState,
    closeQuickShare,
    currentActorName,
  } = useSharedHome();

  const { open, preset } = quickShareState;
  const isGuest = CURRENT_WORKSPACE === 'guest';

  const [email, setEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [mode, setMode] = useState<SharePresetMode>('full');
  const [customPerms, setCustomPerms] = useState<Record<SharedSectionKey, SectionChoice>>({
    shopping: 'edit',
    kitchen_inventory: 'edit',
    recipes: 'view',
    home_tasks: 'none',
    home_projects: 'none',
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [taskPermission, setTaskPermission] = useState<SharePermission>('edit');
  const [homeTasks, setHomeTasks] = useState<LifeTask[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const sub = liveQuery(() => db.tasks.where('spaceId').equals('home').toArray()).subscribe({
      next: list => setHomeTasks(list.filter(t => !t.isCompleted)),
    });
    return () => sub.unsubscribe();
  }, [open]);

  // Apply preset whenever modal opens
  useEffect(() => {
    if (!open) return;
    setEmail(preset?.prefillEmail ?? '');
    setMemberName(preset?.prefillName ?? '');
    if (preset?.preselectedTaskId) {
      setMode('task');
      setSelectedTaskId(preset.preselectedTaskId);
      setTaskPermission('edit');
    } else if (preset?.preselectedScope && preset.preselectedScope !== 'all') {
      setMode('custom');
      setCustomPerms({
        shopping: preset.preselectedScope === 'shopping' ? 'edit' : 'none',
        kitchen_inventory: preset.preselectedScope === 'kitchen_inventory' ? 'edit' : 'none',
        recipes: preset.preselectedScope === 'recipes' ? 'edit' : 'none',
        home_tasks: preset.preselectedScope === 'home_tasks' ? 'edit' : 'none',
        home_projects: preset.preselectedScope === 'home_projects' ? 'edit' : 'none',
      });
    } else if (preset?.mode) {
      setMode(preset.mode);
    } else {
      setMode('full');
    }
  }, [open, preset]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || submitting) return;

    if (mode === 'task' && !selectedTaskId) {
      message.warning('اختر المهمة التي تريد مشاركتها أولاً.');
      return;
    }

    const targets: Array<{ scope: ShareSectionScope; permission: SharePermission }> = [];
    if (mode === 'full') {
      targets.push({ scope: 'all', permission: 'edit' });
    } else if (mode === 'kitchen') {
      targets.push({ scope: 'shopping', permission: 'edit' });
      targets.push({ scope: 'kitchen_inventory', permission: 'edit' });
      targets.push({ scope: 'recipes', permission: 'edit' });
    } else if (mode === 'custom') {
      for (const s of CUSTOM_SECTIONS) {
        const choice = customPerms[s.key];
        if (choice !== 'none') {
          targets.push({ scope: s.key, permission: choice });
        }
      }
      if (targets.length === 0) {
        message.warning('اختر قسماً واحداً على الأقل للمشاركة.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let createdCount = 0;
      let updatedCount = 0;

      if (mode === 'task') {
        const created = await createShareInvite({
          invitedEmail: normalizedEmail,
          partnerDisplayName: memberName,
          userSpaceId: null,
          taskId: selectedTaskId,
          sectionScope: 'all',
          permission: taskPermission,
        });
        createdCount++;
        const taskTitle =
          preset?.preselectedTaskTitle ||
          homeTasks.find(t => t.id === selectedTaskId)?.title ||
          'مهمة منزلية';
        if (!isGuest && user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName: currentActorName,
              kind: 'share_invited',
              title: 'دعوة لمهمة مشتركة',
              detail: `شارك معك مهمة «${taskTitle}»`,
              entityType: 'task',
              entityId: selectedTaskId,
              targetRoute: '/home/tasks',
              grantId: created.id,
              itemName: taskTitle,
              priority: 'urgent',
            },
            user.id
          );
        }
      } else {
        const existingGrants = await db.shareGrants
          .where('invitedEmail')
          .equals(normalizedEmail)
          .toArray();

        for (const t of targets) {
          const existing = existingGrants.find(
            g =>
              g.userSpaceId === 'home' &&
              g.sectionScope === t.scope &&
              (g.status === 'pending' || g.status === 'accepted')
          );
          if (existing) {
            if (existing.permission !== t.permission) {
              await updateShareGrantPermission(existing.id, t.permission);
              updatedCount++;
            }
          } else {
            await createShareInvite({
              invitedEmail: normalizedEmail,
              partnerDisplayName: memberName,
              userSpaceId: 'home',
              taskId: null,
              sectionScope: t.scope,
              permission: t.permission,
            });
            createdCount++;
          }
        }

        if (!isGuest && user?.id && (createdCount > 0 || updatedCount > 0)) {
          const summary =
            mode === 'full'
              ? 'مساحة المنزل بالكامل'
              : mode === 'kitchen'
                ? 'المشتريات وخزين البيت والأكلات'
                : targets.map(t => getShareScopeLabel(t.scope)).join('، ');
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName: currentActorName,
              kind: createdCount > 0 ? 'share_invited' : 'share_permission_changed',
              title: createdCount > 0 ? 'دعوة لمشاركة البيت' : 'تحديث صلاحيات المشاركة',
              detail:
                createdCount > 0
                  ? `شارك معك: ${summary}`
                  : `عدّل صلاحياتك في: ${summary}`,
              entityType: 'share',
              targetRoute: '/home/sharing',
              priority: 'urgent',
            },
            user.id
          );
        }
      }

      if (!isGuest) void triggerSync();

      if (createdCount === 0 && updatedCount === 0) {
        message.info('هذا الشخص لديه بالفعل نفس الصلاحيات المطلوبة.');
      } else if (updatedCount > 0 && createdCount === 0) {
        message.success('تم تحديث صلاحيات المشاركة بنجاح.');
      } else {
        message.success('تم إرسال الدعوة! ستظهر للشريك فور دخوله بنفس البريد.');
      }
      closeQuickShare();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.');
    } finally {
      setSubmitting(false);
    }
  };

  const presetCards: Array<{
    id: SharePresetMode;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'full',
      title: 'شريك بيت كامل',
      desc: 'كل أقسام البيت (تعديل)',
      icon: <Home size={16} className="text-emerald-500" />,
    },
    {
      id: 'kitchen',
      title: 'المطبخ والمشتريات',
      desc: 'المشتريات + الخزين + الأكلات',
      icon: <ShoppingBasket size={16} className="text-rose-500" />,
    },
    {
      id: 'custom',
      title: 'تخصيص الأقسام',
      desc: 'اختر صلاحية كل قسم بنفسك',
      icon: <Sliders size={16} className="text-violet-500" />,
    },
    {
      id: 'task',
      title: 'مهمة واحدة',
      desc: 'شارك مهمة محددة فقط',
      icon: <ListChecks size={16} className="text-sky-500" />,
    },
  ];

  return (
    <HomeModal
      open={open}
      onClose={closeQuickShare}
      title="دعوة ومشاركة"
      width={540}
      className="border border-home-border bg-home-panel shadow-2xl"
    >
      <header className="flex items-center justify-between border-b border-home-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-home-selection text-home-accent">
            <UserPlus size={18} />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-home-text">مشاركة مع أهل البيت</h3>
            <p className="text-[11px] text-home-muted">تصل الدعوة فوراً وتُربط تلقائياً بنفس البريد الإلكتروني</p>
          </div>
        </div>
        <button
          type="button"
          onClick={closeQuickShare}
          className="grid size-8 place-items-center rounded-lg text-home-muted hover:bg-home-raised hover:text-home-text"
          aria-label="إغلاق"
        >
          <X size={17} />
        </button>
      </header>

      <form
        id="quick-share-form"
        onSubmit={e => void handleSubmit(e)}
        className="flex min-h-0 flex-1 touch-pan-y flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:p-5 [&>*]:shrink-0"
      >
        {/* Step 1: Person */}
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
            الاسم الذي يظهر لك (اختياري)
            <Input
              value={memberName}
              onChange={e => setMemberName(e.target.value)}
              placeholder="مثلاً: سارة، ماما، أحمد…"
              maxLength={120}
              className="h-10!"
            />
          </label>
        </div>

        {/* Step 2: Preset Cards */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-home-muted">ماذا تريد أن تشارك؟</span>
          <div className="grid grid-cols-2 gap-2">
            {presetCards.map(card => {
              const active = mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setMode(card.id)}
                  className={`relative flex items-start gap-2.5 rounded-xl border p-3 text-start transition-all ${
                    active
                      ? 'border-home-accent bg-home-selection/70 shadow-2xs'
                      : 'border-home-border bg-home-raised/45 hover:border-home-border-strong'
                  }`}
                >
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-home-panel shadow-2xs">
                    {card.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-home-text">{card.title}</div>
                    <div className="mt-0.5 text-[10.5px] leading-snug text-home-muted">{card.desc}</div>
                  </div>
                  {active && (
                    <span className="absolute top-2 left-2 grid size-4.5 place-items-center rounded-full bg-home-button text-home-button-text">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Conditional Step 2B: Custom 5-Section Matrix */}
        {mode === 'custom' && (
          <div className="flex flex-col divide-y divide-home-border overflow-hidden rounded-xl border border-home-border bg-home-raised/35">
            {CUSTOM_SECTIONS.map(sec => {
              const val = customPerms[sec.key];
              return (
                <div key={sec.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-home-text">
                    {sec.icon}
                    <span>{sec.label}</span>
                  </div>
                  <div className="inline-flex items-center gap-0.5 rounded-lg bg-home-panel p-0.5 border border-home-border">
                    {(
                      [
                        { id: 'none' as const, label: 'مغلق', icon: <Lock size={11} /> },
                        { id: 'view' as const, label: 'مشاهدة', icon: <Eye size={11} /> },
                        { id: 'edit' as const, label: 'تعديل', icon: <Pencil size={11} /> },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCustomPerms(prev => ({ ...prev, [sec.key]: opt.id }))}
                        className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-bold transition-colors ${
                          val === opt.id
                            ? opt.id === 'edit'
                              ? 'bg-success-base text-on-accent'
                              : opt.id === 'view'
                                ? 'bg-info-base text-on-accent'
                                : 'bg-bg-subtle text-text-primary'
                            : 'text-home-muted hover:text-home-text'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Conditional Step 2C: Single Task Picker */}
        {mode === 'task' && (
          <div className="flex flex-col gap-3 rounded-xl border border-home-border bg-home-raised/35 p-3">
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
            <div className="grid h-9.5 grid-cols-2 gap-1 rounded-xl bg-home-panel p-1 border border-home-border">
              <button
                type="button"
                onClick={() => setTaskPermission('edit')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
                  taskPermission === 'edit' ? 'bg-success-base text-on-accent' : 'text-text-muted'
                }`}
              >
                <Pencil size={12} /> يمكنه الإنجاز والتعديل
              </button>
              <button
                type="button"
                onClick={() => setTaskPermission('view')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
                  taskPermission === 'view' ? 'bg-info-base text-on-accent' : 'text-text-muted'
                }`}
              >
                <Eye size={12} /> مشاهدة فقط
              </button>
            </div>
          </div>
        )}

        {/* Friendly Privacy Guarantee */}
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-200">
          <ShieldCheck size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>خصوصيتك محفوظة:</strong> مساحات الصحة والعبادة والماليات وخطتك اليومية تبقى لك وحدك ولا تُشارك أبداً.
          </span>
        </div>
      </form>

      <footer className="flex items-center justify-end gap-2 border-t border-home-border px-5 py-3.5">
        <button
          type="button"
          onClick={closeQuickShare}
          className="h-9.5 rounded-xl border border-home-border bg-home-raised px-4 text-xs font-bold text-home-text hover:bg-home-hover"
        >
          إلغاء
        </button>
        <button
          type="submit"
          form="quick-share-form"
          disabled={submitting || !email.trim() || (mode === 'task' && !selectedTaskId)}
          className="inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-home-button px-5 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover disabled:opacity-50"
        >
          <UserPlus size={14} />
          <span>{submitting ? 'جارٍ الإرسال…' : 'إرسال الدعوة'}</span>
        </button>
      </footer>
    </HomeModal>
  );
};
