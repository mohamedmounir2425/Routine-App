import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { CheckCircle, Clock, HandsClapping, Target, Users } from '@phosphor-icons/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Edit3,
  GanttChartSquare,
  LayoutGrid,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { ClickUpGantt } from '../../../components/gantt/ClickUpGantt';
import type { GoalPlan, PlanCategory, PlanMilestone } from '../../../types';
import {
  calculatePlanProgress,
  deletePlan,
  getPlanNextStep,
  updatePlan,
  type PlanNextStep,
} from '../../../db/goalPlanQueries';
import {
  PLAN_META_CHANGED_EVENT,
  getPlanFinancialMeta,
  isWipBannerSnoozed,
  snoozeWipBanner,
} from '../../../db/planMetaStore';
import { getUnitLabelAr } from '../../../db/learningPacingStore';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { QuickShareModal } from '../../../components/sharing/QuickShareModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { CATEGORY_LABELS_AR } from '../planCockpitEngine';
import { PLAN_CATEGORY_THEME } from '../planCategoryTheme';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';
import { MilestoneModal } from '../goals/MilestoneModal';
import { usePlansSharing } from '../sharing/PlansSharingContext';
import { CHEER_PRESETS } from '../sharing/plansSharingService';
import { PlanModal } from './PlanModal';

const PLANS_VIEW_MODE_KEY = 'routine_plans_list_view_mode_v1';

const FILTER_OPTIONS: Array<{ key: 'all' | PlanCategory; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'faith', label: 'إيماني' },
  { key: 'career', label: 'مهني' },
  { key: 'finance', label: 'مالي' },
  { key: 'health', label: 'صحي' },
  { key: 'personal', label: 'شخصي' },
];

function getNextStepPreview(nextStep: PlanNextStep): string {
  if (!nextStep) return 'لا توجد خطوات متبقية';
  if (nextStep.kind === 'milestone') return nextStep.milestone.title;
  if (nextStep.kind === 'task') return nextStep.task.title;
  if (nextStep.kind === 'learning') {
    return `${nextStep.item.title} (${getUnitLabelAr(nextStep.item.unitLabel)} #${nextStep.item.completedUnits + 1})`;
  }
  return `${nextStep.meta.currentAmount.toLocaleString('en-US')} / ${nextStep.meta.targetAmount.toLocaleString('en-US')} ${nextStep.meta.currency}`;
}

export const PlansListView: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = (searchParams.get('q') ?? '').trim();
  const rawCat = searchParams.get('cat');
  const categoryFilter: 'all' | PlanCategory =
    rawCat === 'faith' ||
    rawCat === 'career' ||
    rawCat === 'finance' ||
    rawCat === 'health' ||
    rawCat === 'personal'
      ? rawCat
      : 'all';

  const setCategoryFilter = useCallback(
    (nextCat: 'all' | PlanCategory) => {
      setSearchParams(
        (curr) => {
          const next = new URLSearchParams(curr);
          if (nextCat !== 'all') next.set('cat', nextCat);
          else next.delete('cat');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const {
    pendingIncomingInvites,
    acceptedPartnerPlans,
    participantProfiles,
    respondToInvite,
    sendCheer,
    refresh: refreshSharing,
  } = usePlansSharing();

  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [nextStepMap, setNextStepMap] = useState<Record<string, PlanNextStep>>({});
  const [partnerInitialsMap, setPartnerInitialsMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [wipSnoozed, setWipSnoozed] = useState<boolean>(() => isWipBannerSnoozed('plans'));
  const [metaVersion, setMetaVersion] = useState(0);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<GoalPlan | null>(null);
  const [sharePlanTarget, setSharePlanTarget] = useState<GoalPlan | null>(null);
  const [deletePlanTarget, setDeletePlanTarget] = useState<GoalPlan | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'gantt'>(() => {
    try {
      return localStorage.getItem(PLANS_VIEW_MODE_KEY) === 'gantt'
        ? 'gantt'
        : 'cards';
    } catch {
      return 'cards';
    }
  });
  const [editingMilestone, setEditingMilestone] = useState<{
    plan: GoalPlan;
    milestone: PlanMilestone;
  } | null>(null);

  const handleSetViewMode = (mode: 'cards' | 'gantt') => {
    setViewMode(mode);
    try {
      localStorage.setItem(PLANS_VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  // Open new plan modal when navigated with ?new=1
  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    setEditingPlan(null);
    setPlanModalOpen(true);
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        next.delete('new');
        return next;
      },
      { replace: true }
    );
  }, [searchParams, setSearchParams]);

  // Wire floating search pill filter button & active filter badge count
  useEffect(() => {
    const onOpenFilters = () => setFilterSheetOpen(true);
    window.addEventListener('plans:open-filters', onOpenFilters);
    return () => window.removeEventListener('plans:open-filters', onOpenFilters);
  }, []);

  useEffect(() => {
    const count = (categoryFilter !== 'all' ? 1 : 0) + (showCompleted ? 1 : 0);
    window.dispatchEvent(new CustomEvent('plans:filter-count', { detail: { count } }));
  }, [categoryFilter, showCompleted]);

  const loadAll = useCallback(async () => {
    const [allPlans, allGrants] = await Promise.all([
      db.plans.toArray(),
      db.shareGrants.toArray(),
    ]);
    allPlans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const pMap: Record<string, number> = {};
    const nMap: Record<string, PlanNextStep> = {};
    const sMap: Record<string, string[]> = {};

    for (const grant of allGrants) {
      if (
        grant.goalPlanId &&
        (grant.status === 'accepted' || grant.status === 'pending')
      ) {
        const label = (grant.partnerDisplayName || grant.invitedEmail || '').trim();
        const initial = label ? label[0].toUpperCase() : 'ش';
        if (!sMap[grant.goalPlanId]) sMap[grant.goalPlanId] = [];
        sMap[grant.goalPlanId].push(initial);
      }
    }

    await Promise.all(
      allPlans.map(async (p) => {
        const [prog, next] = await Promise.all([
          calculatePlanProgress(p.id),
          getPlanNextStep(p.id),
        ]);
        pMap[p.id] = prog;
        nMap[p.id] = next;
      })
    );

    return { allPlans, pMap, nMap, sMap };
  }, []);

  useEffect(() => {
    const sub = liveQuery(() => loadAll()).subscribe({
      next: ({ allPlans, pMap, nMap, sMap }) => {
        setPlans(allPlans);
        setProgressMap(pMap);
        setNextStepMap(nMap);
        setPartnerInitialsMap(sMap);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load plans list:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadAll, metaVersion]);

  useEffect(() => {
    const onMeta = () => {
      setWipSnoozed(isWipBannerSnoozed('plans'));
      setMetaVersion((v) => v + 1);
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
  }, []);

  const filteredPlans = useMemo(() => {
    const q = urlQuery.toLocaleLowerCase('ar');
    return plans.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = `${p.title} ${p.description ?? ''}`.toLocaleLowerCase('ar');
      return haystack.includes(q);
    });
  }, [plans, categoryFilter, urlQuery]);

  const activePlans = useMemo(
    () => filteredPlans.filter((p) => p.status === 'active'),
    [filteredPlans]
  );
  const queuedPlans = useMemo(
    () => filteredPlans.filter((p) => p.status === 'paused'),
    [filteredPlans]
  );
  const completedPlans = useMemo(
    () => filteredPlans.filter((p) => p.status === 'completed'),
    [filteredPlans]
  );
  const totalActiveCount = useMemo(
    () => plans.filter((p) => p.status === 'active').length,
    [plans]
  );

  const handleMoveStatus = async (plan: GoalPlan, nextStatus: 'active' | 'paused' | 'completed') => {
    const prevStatus = plan.status;
    await updatePlan(plan.id, { status: nextStatus });
    if (nextStatus === 'paused') {
      toast(`تم نقل «${plan.title}» لقائمة الانتظار لحماية تركيزك`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void updatePlan(plan.id, { status: prevStatus });
          },
        },
      });
    } else if (nextStatus === 'active') {
      toast.success(`تم تفعيل «${plan.title}» في لوحة التركيز`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void updatePlan(plan.id, { status: prevStatus });
          },
        },
      });
    } else {
      celebrateCalmly('goal');
      toast.success(`مبارك الإنجاز! أتممت خطة «${plan.title}»`);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deletePlanTarget) return;
    await deletePlan(deletePlanTarget.id);
    setDeletePlanTarget(null);
    toast.success('تم حذف الخطة');
  };

  const renderPlanCard = (plan: GoalPlan) => {
    const catTheme = PLAN_CATEGORY_THEME[plan.category];
    const progress = progressMap[plan.id] ?? 0;
    const nextStep = nextStepMap[plan.id] ?? null;
    const partnerInitials = partnerInitialsMap[plan.id] ?? [];
    const finMeta = getPlanFinancialMeta(plan.id);
    const isActive = plan.status === 'active';
    const isCompleted = plan.status === 'completed';

    return (
      <motion.article
        key={plan.id}
        layout="position"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98 }}
        onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
        className={cn(
          'rounded-2xl border border-border-default bg-bg-surface overflow-hidden hover:border-space-border transition-colors cursor-pointer flex flex-col justify-between shadow-[var(--shadow-card)] min-w-0',
          plan.status === 'paused' && 'opacity-90 hover:opacity-100'
        )}
      >
        {/* Top thin category stripe */}
        <div className={cn('h-1 w-full', catTheme.topBar)} />

        <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 flex-1">
          {/* Header: Icon + Title + ⋯ Menu */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={cn(
                  'size-9 rounded-xl flex items-center justify-center shrink-0',
                  catTheme.iconBg
                )}
              >
                <PlanCategoryIcon category={plan.category} className="size-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-[15px] font-bold text-text-primary truncate">
                  {plan.title}
                </h3>
                <span className={cn('text-[11px] font-semibold', catTheme.pillText)}>
                  {CATEGORY_LABELS_AR[plan.category]}
                </span>
              </div>
            </div>

            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5 shrink-0">
              {partnerInitials.length > 0 && (
                <div className="flex -space-x-1.5 space-x-reverse">
                  {partnerInitials.slice(0, 2).map((initial, idx) => (
                    <span
                      key={`${plan.id}-p-${idx}`}
                      className="size-6 rounded-full ring-2 ring-bg-surface bg-bg-subtle text-text-secondary text-[10px] font-bold flex items-center justify-center"
                    >
                      {initial}
                    </span>
                  ))}
                  {partnerInitials.length > 2 && (
                    <span className="size-6 rounded-full ring-2 ring-bg-surface bg-bg-subtle text-text-muted text-[10px] font-mono tabular-nums font-bold flex items-center justify-center">
                      +{partnerInitials.length - 2}
                    </span>
                  )}
                </div>
              )}

              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`خيارات خطة ${plan.title}`}
                    className="size-9 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <MoreHorizontal className="size-4" strokeWidth={1.75} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      setEditingPlan(plan);
                      setPlanModalOpen(true);
                    }}
                  >
                    <Edit3 strokeWidth={1.75} />
                    <span>تعديل</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSharePlanTarget(plan)}>
                    <Share2 strokeWidth={1.75} />
                    <span>مشاركة الخطة</span>
                  </DropdownMenuItem>
                  {isActive ? (
                    <DropdownMenuItem onSelect={() => void handleMoveStatus(plan, 'paused')}>
                      <PauseCircle strokeWidth={1.75} />
                      <span>نقل للانتظار</span>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => void handleMoveStatus(plan, 'active')}>
                      <PlayCircle strokeWidth={1.75} />
                      <span>تفعيل الآن</span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    destructive
                    onSelect={() => setDeletePlanTarget(plan)}
                  >
                    <Trash2 strokeWidth={1.75} />
                    <span>حذف</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Slim Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="flex-1 h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                <motion.div
                  className={cn(
                    'h-full rounded-full',
                    isCompleted ? 'bg-success-base' : catTheme.progressFill
                  )}
                  initial={false}
                  animate={{ width: `${progress}%` }}
                  transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                />
              </div>
              <NumberFlow
                value={progress}
                suffix="%"
                locales="en-US"
                className="font-mono tabular-nums text-xs font-bold text-text-primary shrink-0"
              />
            </div>
          </div>

          {/* Footer: Next Step + Open Roadmap */}
          <div className="border-t border-border-subtle pt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-text-muted truncate flex-1">
              {finMeta ? getNextStepPreview({ kind: 'financial', meta: finMeta }) : getNextStepPreview(nextStep)}
            </span>
            <span className="text-xs font-bold text-space-text inline-flex items-center gap-1 shrink-0">
              <span>فتح الخريطة</span>
              <ArrowLeft className="size-3.5" strokeWidth={1.75} />
            </span>
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <SpaceShell
      backTo="/spaces"
      icon={
        <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center">
          <Target className="size-5" weight="duotone" />
        </div>
      }
      title="الخطط والأهداف"
      subtitle="ركّز على 3 خطط كحد أقصى — افتح أي خطة لعرض خريطتها ومراحلها"
      actions={
        <button
          type="button"
          onClick={() => {
            setEditingPlan(null);
            setPlanModalOpen(true);
          }}
          className="min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="size-4" strokeWidth={1.75} />
          <span>خطة جديدة</span>
        </button>
      }
    >
      <div className="space-y-6 pb-32 md:pb-20 text-right font-['Tajawal']">
        {urlQuery && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-space-border bg-space-soft/60 px-3.5 py-2 text-xs font-bold text-space-text">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Search className="size-3.5 shrink-0" />
              <span className="truncate">نتائج البحث: «{urlQuery}»</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setSearchParams(
                  (curr) => {
                    const next = new URLSearchParams(curr);
                    next.delete('q');
                    return next;
                  },
                  { replace: true }
                )
              }
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] hover:bg-space-soft cursor-pointer shrink-0"
            >
              <X className="size-3.5" />
              <span>مسح</span>
            </button>
          </div>
        )}

        {/* Top Control Row: Mobile active filter chip / Desktop category filter strip + Cards/Gantt Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Mobile Active Filter Chip (shown only when filtered) */}
          <div className="flex md:hidden items-center gap-2 min-w-0">
            {(categoryFilter !== 'all' || showCompleted) && (
              <div className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-space-border bg-space-soft ps-3 pe-1.5 text-xs font-bold text-space-text">
                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(true)}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="size-3.5 shrink-0" />
                  <span>
                    {FILTER_OPTIONS.find((o) => o.key === categoryFilter)?.label ?? 'الكل'}
                    {showCompleted ? ' · شامل المكتملة' : ''}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="مسح التصفية"
                  onClick={() => {
                    setCategoryFilter('all');
                    setShowCompleted(false);
                  }}
                  className="grid size-6 place-items-center rounded-full hover:bg-bg-surface/60 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Clean Category Filter Strip (Desktop only — mobile uses filter sheet) */}
          <div className="hidden md:flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 min-w-0">
            {FILTER_OPTIONS.map((opt) => {
              const active = categoryFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCategoryFilter(opt.key)}
                  className={cn(
                    'snap-start shrink-0 min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                    active
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-surface border-border-default text-text-muted hover:text-text-primary'
                  )}
                >
                  {opt.key !== 'all' && (
                    <PlanCategoryIcon category={opt.key} className="size-3.5 shrink-0" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div
            role="tablist"
            aria-label="طريقة عرض الخطط"
            className="inline-flex items-center p-1 rounded-xl border border-border-default bg-bg-surface shrink-0 ms-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'cards'}
              onClick={() => handleSetViewMode('cards')}
              className={cn(
                'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                viewMode === 'cards'
                  ? 'bg-space-soft text-space-text border border-space-border'
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              )}
            >
              <LayoutGrid className="size-3.5" strokeWidth={2} />
              <span>البطاقات</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'gantt'}
              onClick={() => handleSetViewMode('gantt')}
              className={cn(
                'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                viewMode === 'gantt'
                  ? 'bg-space-soft text-space-text border border-space-border'
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              )}
            >
              <GanttChartSquare className="size-3.5" strokeWidth={2} />
              <span>الجدول الزمني</span>
            </button>
          </div>
        </div>

        {viewMode === 'gantt' ? (
          <ClickUpGantt
            scopeKey="plans:portfolio"
            spaceId="plans"
            dataSource="plans-portfolio"
            planCategoryFilter={categoryFilter}
            refreshKey={metaVersion}
            onOpenGroup={(grp) => navigate(`/plans/roadmap/${grp.key}`)}
            onOpenMilestone={(planId, ms) => {
              const p = plans.find((x) => x.id === planId);
              if (p) setEditingMilestone({ plan: p, milestone: ms });
            }}
            className="h-[calc(100vh-220px)] min-h-[540px]"
          />
        ) : (
          <>
            {/* Quiet WIP Banner */}
            <AnimatePresence>
              {totalActiveCount > 3 && !wipSnoozed && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="rounded-2xl border border-border-default bg-bg-surface px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <span className="text-xs text-text-secondary">
                    لديك{' '}
                    <span className="font-mono tabular-nums font-bold text-text-primary">
                      {totalActiveCount}
                    </span>{' '}
                    خطط نشطة. يفضّل نقل الزيادة لقائمة الانتظار للتركيز الهادئ.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      snoozeWipBanner('plans', 48);
                      setWipSnoozed(true);
                    }}
                    className="min-h-9 px-3 rounded-xl text-[11px] font-bold text-text-muted hover:text-text-primary shrink-0 cursor-pointer"
                  >
                    تجاهل مؤقتاً
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-36 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
                <div className="h-36 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
              </div>
            ) : (
              <>
                {/* 1. ACTIVE FOCUS GROUP (2-column grid) */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Target className="size-4.5 text-space-text" weight="duotone" />
                    <h2 className="text-sm sm:text-base font-black text-text-primary">نشط الآن</h2>
                    <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
                      ({activePlans.length}/3)
                    </span>
                  </div>

                  {activePlans.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-6 text-center text-xs text-text-muted">
                      لا توجد خطط نشطة حالياً — فعّل خطة من قائمة الانتظار أو أضف خطة جديدة.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <AnimatePresence initial={false}>
                        {activePlans.map(renderPlanCard)}
                      </AnimatePresence>
                    </div>
                  )}
                </section>

                {/* 2. QUEUE GROUP (2-column grid) */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock className="size-4.5 text-text-muted" weight="duotone" />
                    <h2 className="text-sm sm:text-base font-black text-text-secondary">
                      في الانتظار
                    </h2>
                    <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
                      ({queuedPlans.length})
                    </span>
                  </div>

                  {queuedPlans.length === 0 ? (
                    <div className="rounded-2xl border border-border-default bg-bg-surface p-5 text-center text-xs text-text-muted">
                      قائمة الانتظار فارغة.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <AnimatePresence initial={false}>
                        {queuedPlans.map(renderPlanCard)}
                      </AnimatePresence>
                    </div>
                  )}
                </section>

                {/* 3. SHARED WITH ME GROUP */}
                {(pendingIncomingInvites.length > 0 || acceptedPartnerPlans.length > 0) && (
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Users className="size-4.5 text-space-text" weight="duotone" />
                      <h2 className="text-sm sm:text-base font-black text-text-primary">مشتركة معي</h2>
                      <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
                        ({acceptedPartnerPlans.length})
                      </span>
                    </div>

                    {pendingIncomingInvites.map((grant) => {
                      const inviterName =
                        participantProfiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك';
                      return (
                        <div
                          key={grant.id}
                          className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-space-border bg-space-soft/45 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-text-primary">
                              دعوة مشاركة هدف من {inviterName}
                            </div>
                            <div className="text-[11px] text-text-muted">
                              {grant.permission === 'edit' ? 'هدف مشترك (تعديل ومتابعة)' : 'شريك التزام (متابعة وتشجيع)'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void respondToInvite(grant, 'accepted')}
                              className="min-h-9 px-3 rounded-xl bg-success-base text-xs font-bold text-on-accent inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="size-3.5" />
                              <span>قبول</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void respondToInvite(grant, 'declined')}
                              className="min-h-9 px-3 rounded-xl border border-border-default bg-bg-surface text-xs font-bold text-text-muted hover:text-danger-text inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="size-3.5" />
                              <span>رفض</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {acceptedPartnerPlans.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {acceptedPartnerPlans.map((item) => (
                          <article
                            key={item.plan.id}
                            onClick={() => navigate(`/plans/roadmap/${item.plan.id}`)}
                            className="rounded-2xl border border-space-border/70 bg-bg-surface p-4 sm:p-5 flex flex-col justify-between gap-3.5 cursor-pointer hover:border-space-primary transition-colors shadow-[var(--shadow-card)]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-space-soft text-xs font-black text-space-text">
                                  {item.ownerName.trim().charAt(0)}
                                </span>
                                <div className="min-w-0">
                                  <h3 className="text-sm font-bold text-text-primary truncate">
                                    {item.plan.title}
                                  </h3>
                                  <span className="text-[11px] text-text-muted">
                                    {item.ownerName} ·{' '}
                                    {item.grant.permission === 'edit' ? 'هدف مشترك' : 'شريك التزام'}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sendCheer({
                                    ownerUserId: item.grant.invitedByUserId,
                                    goalPlanId: item.plan.id,
                                    planTitle: item.plan.title,
                                    message: CHEER_PRESETS[0].message,
                                  });
                                }}
                                className="min-h-8.5 px-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-[11px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <HandsClapping className="size-3.5" weight="duotone" />
                                <span>تشجيع</span>
                              </button>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-space-primary transition-all"
                                  style={{ width: `${item.progress}%` }}
                                />
                              </div>
                              <NumberFlow
                                value={item.progress}
                                suffix="%"
                                locales="en-US"
                                className="font-mono tabular-nums text-xs font-bold text-text-primary shrink-0"
                              />
                            </div>

                            <div className="border-t border-border-subtle pt-2.5 flex items-center justify-between gap-2 text-xs">
                              <span className="text-text-muted truncate">
                                {item.latestCompletedMilestone
                                  ? `آخر إنجاز: «${item.latestCompletedMilestone.title}»`
                                  : 'في انتظار أول خطوة'}
                              </span>
                              <span className="font-bold text-space-text inline-flex items-center gap-1 shrink-0">
                                <span>الخريطة</span>
                                <ArrowLeft className="size-3.5" />
                              </span>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* 4. COMPLETED GROUP */}
                {completedPlans.length > 0 && (
                  <section className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowCompleted((v) => !v)}
                      className="min-h-10 inline-flex items-center gap-2 text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      <CheckCircle className="size-4 text-success-text" weight="duotone" />
                      <span>المكتملة ({completedPlans.length})</span>
                      <ChevronDown
                        className={cn('size-3.5 transition-transform', showCompleted && 'rotate-180')}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {showCompleted && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                            {completedPlans.map(renderPlanCard)}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                )}
              </>
            )}
          </>
        )}

        <PlanModal
          isOpen={planModalOpen}
          onClose={() => setPlanModalOpen(false)}
          onPlanSaved={() => setMetaVersion((v) => v + 1)}
          initialPlan={editingPlan}
        />

        <MilestoneModal
          isOpen={Boolean(editingMilestone)}
          onClose={() => setEditingMilestone(null)}
          onMilestoneSaved={() => setMetaVersion((v) => v + 1)}
          plans={plans}
          defaultPlanId={editingMilestone?.plan.id}
          initialMilestone={editingMilestone?.milestone ?? null}
        />

        {sharePlanTarget && (
          <QuickShareModal
            open={Boolean(sharePlanTarget)}
            onOpenChange={(open) => {
              if (!open) setSharePlanTarget(null);
            }}
            goalPlanId={sharePlanTarget.id}
            goalPlanTitle={sharePlanTarget.title}
            onChanged={() => {
              setMetaVersion((v) => v + 1);
              void refreshSharing();
            }}
          />
        )}

        <ResponsiveOverlay
          open={filterSheetOpen}
          onOpenChange={setFilterSheetOpen}
          kind="details"
          title="تصفية الخطط"
          icon={
            <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
              <SlidersHorizontal className="size-4" />
            </div>
          }
          desktopClassName="max-w-md"
          footer={
            <div className="flex items-center justify-between gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setShowCompleted(false);
                  setFilterSheetOpen(false);
                }}
                className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
              >
                إعادة ضبط
              </button>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          }
        >
          <div className="space-y-4 font-['Tajawal']">
            <div className="space-y-2">
              <span className="text-xs font-bold text-text-secondary block">المجال</span>
              <div className="flex flex-wrap gap-1.5">
                {FILTER_OPTIONS.map((opt) => {
                  const active = categoryFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(opt.key);
                        setFilterSheetOpen(false);
                      }}
                      className={cn(
                        'min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                        active
                          ? 'bg-space-soft border-space-border text-space-text'
                          : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                      )}
                    >
                      {opt.key !== 'all' && (
                        <PlanCategoryIcon category={opt.key} className="size-3.5 shrink-0" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              aria-pressed={showCompleted}
              onClick={() => setShowCompleted((v) => !v)}
              className={cn(
                'flex min-h-11 w-full items-center justify-between rounded-2xl border px-4 text-xs font-bold cursor-pointer transition-colors',
                showCompleted
                  ? 'border-success-border bg-success-soft text-success-text'
                  : 'border-border-default bg-bg-subtle text-text-secondary'
              )}
            >
              <span>إظهار الخطط المكتملة ({completedPlans.length})</span>
              <CheckCircle
                className="size-4 shrink-0"
                weight={showCompleted ? 'duotone' : 'regular'}
              />
            </button>
          </div>
        </ResponsiveOverlay>

        <ConfirmOverlay
          open={Boolean(deletePlanTarget)}
          tone="danger"
          title={`حذف خطة «${deletePlanTarget?.title ?? ''}»؟`}
          description="سيتم حذف الخطة ومراحلها (لن تُحذف الدورات المرتبطة بها)."
          confirmLabel="حذف"
          cancelLabel="تراجع"
          onConfirm={() => void handleDeleteConfirmed()}
          onCancel={() => setDeletePlanTarget(null)}
        />
      </div>
    </SpaceShell>
  );
};
