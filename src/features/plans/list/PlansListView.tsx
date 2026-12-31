import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { CheckCircle, Clock, HandsClapping, Target, Users } from '@phosphor-icons/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock as ClockIcon,
  Edit3,
  GanttChartSquare,
  LayoutGrid,
  List,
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
const ClickUpGantt = lazy(() =>
  import('../../../components/gantt/ClickUpGantt').then((m) => ({ default: m.ClickUpGantt }))
);
import type {
  GoalHealthStatus,
  GoalPlan,
  GoalTarget,
  LifeProject,
  PlanCategory,
  PlanHorizon,
  PlanMilestone,
} from '../../../types';
import {
  calculatePlanProgress,
  deletePlan,
  getPlanNextStep,
  toggleMilestoneCompletion,
  updatePlan,
  type PlanNextStep,
} from '../../../db/goalPlanQueries';
import {
  computePlanActivityStatus,
  computePlanHealthStatus,
  computePlanWeeklyRhythm,
  resolvePlanSpaces,
  resolveTargetLiveProgress,
  type PlanActivityStatus,
  type PlanSpaceFilterKey,
  type PlanSpaceKey,
  type PlanWeeklyRhythmSummary,
  type TargetLiveProgress,
} from '../../../db/goalCrossSpaceBridge';
import { PLAN_SPACE_FILTER_CHIPS, PLAN_SPACE_META } from '../planSpaceMeta';
import {
  PLAN_META_CHANGED_EVENT,
  getPlanFinancialMeta,
  isWipBannerSnoozed,
  snoozeWipBanner,
} from '../../../db/planMetaStore';
import { getUnitLabelAr } from '../../../db/learningPacingStore';
import { celebrateCalmly } from '../../../utils/celebrate';
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { QuickShareModal } from '../../../components/sharing/QuickShareModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { PLAN_CATEGORY_THEME } from '../planCategoryTheme';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';
import { GoalHealthBadge } from '../components/GoalHealthBadge';
import { GoalTargetRow } from '../components/GoalTargetRow';
import { GoalTargetModal } from '../components/GoalTargetModal';
import { MilestoneModal } from '../goals/MilestoneModal';
import { usePlansSharing } from '../sharing/PlansSharingContext';
import { CHEER_PRESETS } from '../sharing/plansSharingService';
import { PlanModal } from './PlanModal';

const PLANS_VIEW_MODE_KEY = 'routine_plans_list_view_mode_v2';

type PortfolioViewMode = 'cards' | 'list' | 'gantt';

const FILTER_OPTIONS: Array<{ key: 'all' | PlanCategory; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'faith', label: 'إيماني' },
  { key: 'career', label: 'مهني' },
  { key: 'finance', label: 'مالي' },
  { key: 'health', label: 'صحي' },
  { key: 'personal', label: 'شخصي' },
];

function formatHoursShort(minutes: number): string {
  const hrs = minutes / 60;
  if (hrs === 0) return '0';
  return Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(1);
}

function getNextStepPreview(nextStep: PlanNextStep): string {
  if (!nextStep) return 'لا توجد خطوات متبقية';
  if (nextStep.kind === 'milestone') return nextStep.milestone.title;
  if (nextStep.kind === 'task') return nextStep.task.title;
  if (nextStep.kind === 'learning') {
    return `${nextStep.item.title} (${getUnitLabelAr(nextStep.item.unitLabel)} #${nextStep.item.completedUnits + 1})`;
  }
  return `${Math.round(nextStep.meta.currentAmount).toLocaleString('en-US')} / ${Math.round(nextStep.meta.targetAmount).toLocaleString('en-US')} ${nextStep.meta.currency}`;
}

export interface PlansListViewProps {
  initialHorizon?: PlanHorizon;
}

export const PlansListView: React.FC<PlansListViewProps> = ({ initialHorizon }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const urlQuery = (searchParams.get('q') ?? '').trim();
  const urlHorizon = searchParams.get('horizon') as PlanHorizon | null;
  const horizonFilter: 'all' | PlanHorizon =
    initialHorizon ??
    (urlHorizon === 'quarter' || urlHorizon === 'year' || urlHorizon === 'ambition'
      ? urlHorizon
      : 'all');
  const sharedOnly = searchParams.get('scope') === 'shared';
  const rawSpace = searchParams.get('space');
  const spaceFilter: PlanSpaceFilterKey =
    rawSpace === 'work' ||
    rawSpace === 'home' ||
    rawSpace === 'worship' ||
    rawSpace === 'health' ||
    rawSpace === 'finance' ||
    rawSpace === 'plans'
      ? rawSpace
      : 'all';

  const setSpaceFilter = useCallback(
    (nextSpace: PlanSpaceFilterKey) => {
      setSearchParams(
        (curr) => {
          const next = new URLSearchParams(curr);
          if (nextSpace !== 'all') next.set('space', nextSpace);
          else next.delete('space');
          next.delete('cat');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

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
    setPartnersSheetOpen,
  } = usePlansSharing();

  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [nextStepMap, setNextStepMap] = useState<Record<string, PlanNextStep>>({});
  const [healthMap, setHealthMap] = useState<Record<string, GoalHealthStatus | null>>({});
  const [rhythmMap, setRhythmMap] = useState<Record<string, PlanWeeklyRhythmSummary>>({});
  const [targetsMap, setTargetsMap] = useState<Record<string, Array<{ target: GoalTarget; resolved: TargetLiveProgress }>>>({});
  const [milestonesMap, setMilestonesMap] = useState<Record<string, PlanMilestone[]>>({});
  const [activityMap, setActivityMap] = useState<Record<string, PlanActivityStatus>>({});
  const [spacesMap, setSpacesMap] = useState<Record<string, { primarySpace: PlanSpaceKey; linkedSpaces: PlanSpaceKey[] }>>({});
  const [partnerInitialsMap, setPartnerInitialsMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [wipSnoozed, setWipSnoozed] = useState<boolean>(() => isWipBannerSnoozed('plans'));
  const [metaVersion, setMetaVersion] = useState(0);
  const [expandedPlanIds, setExpandedPlanIds] = useState<Set<string>>(() => new Set());

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<GoalPlan | null>(null);
  const [targetModalState, setTargetModalState] = useState<{
    plan: GoalPlan;
    target: GoalTarget | null;
  } | null>(null);
  const [sharePlanTarget, setSharePlanTarget] = useState<GoalPlan | null>(null);
  const [deletePlanTarget, setDeletePlanTarget] = useState<GoalPlan | null>(null);
  const [viewMode, setViewMode] = useState<PortfolioViewMode>(() => {
    try {
      const saved = localStorage.getItem(PLANS_VIEW_MODE_KEY);
      if (saved === 'gantt' || saved === 'list' || saved === 'cards') return saved;
      return 'cards';
    } catch {
      return 'cards';
    }
  });
  const [editingMilestone, setEditingMilestone] = useState<{
    plan: GoalPlan;
    milestone: PlanMilestone;
  } | null>(null);

  const handleSetViewMode = (mode: PortfolioViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(PLANS_VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const toggleExpandPlan = (planId: string) => {
    setExpandedPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) next.delete(planId);
      else next.add(planId);
      return next;
    });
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
    const count =
      (spaceFilter !== 'all' ? 1 : 0) +
      (categoryFilter !== 'all' ? 1 : 0) +
      (showCompleted ? 1 : 0);
    window.dispatchEvent(new CustomEvent('plans:filter-count', { detail: { count } }));
  }, [spaceFilter, categoryFilter, showCompleted]);

  const loadAll = useCallback(async () => {
    const [
      allPlans,
      allTargets,
      allCheckins,
      allMilestones,
      allTasks,
      allLearning,
      allLearningLogs,
      allProjects,
      _financeVaults,
      allGrants,
    ] = await Promise.all([
      db.plans.toArray(),
      db.goalTargets.toArray(),
      db.goalCheckins.toArray(),
      db.planMilestones.toArray(),
      db.tasks.toArray(),
      db.learningItems.toArray(),
      db.learningLogs.toArray(),
      db.projects.toArray(),
      db.financeVaults.toArray(),
      db.shareGrants.toArray(),
    ]);
    void _financeVaults;

    const projectsById = new Map<string, LifeProject>(allProjects.map((p) => [p.id, p]));
    allPlans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const pMap: Record<string, number> = {};
    const nMap: Record<string, PlanNextStep> = {};
    const hMap: Record<string, GoalHealthStatus | null> = {};
    const rMap: Record<string, PlanWeeklyRhythmSummary> = {};
    const tMap: Record<string, Array<{ target: GoalTarget; resolved: TargetLiveProgress }>> = {};
    const mMap: Record<string, PlanMilestone[]> = {};
    const aMap: Record<string, PlanActivityStatus> = {};
    const spMap: Record<string, { primarySpace: PlanSpaceKey; linkedSpaces: PlanSpaceKey[] }> = {};
    const sMap: Record<string, string[]> = {};

    for (const grant of allGrants) {
      if (grant.goalPlanId && (grant.status === 'accepted' || grant.status === 'pending')) {
        const label = (grant.partnerDisplayName || grant.invitedEmail || '').trim();
        const initial = label ? label[0].toUpperCase() : 'ش';
        if (!sMap[grant.goalPlanId]) sMap[grant.goalPlanId] = [];
        sMap[grant.goalPlanId].push(initial);
      }
    }

    for (const ms of allMilestones) {
      if (!mMap[ms.planId]) mMap[ms.planId] = [];
      mMap[ms.planId].push(ms);
    }
    for (const planId of Object.keys(mMap)) {
      mMap[planId].sort((a, b) => a.order - b.order);
    }

    const resolvedTargetById: Record<string, TargetLiveProgress> = {};
    await Promise.all(
      allTargets.map(async (target) => {
        resolvedTargetById[target.id] = await resolveTargetLiveProgress(target, todayStr);
      })
    );

    await Promise.all(
      allPlans.map(async (p) => {
        const [prog, next] = await Promise.all([
          calculatePlanProgress(p.id),
          getPlanNextStep(p.id),
        ]);
        const planTargets = allTargets
          .filter((t) => t.planId === p.id)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const planTasks = allTasks.filter((t) => t.planId === p.id);
        const planCheckins = allCheckins.filter((c) => c.planId === p.id);
        const linkedLearningIds = Array.from(
          new Set([
            ...allLearning.filter((l) => l.goalPlanId === p.id).map((l) => l.id),
            ...planTargets
              .filter((t) => t.kind === 'linked_learning' && Boolean(t.linkedLearningId))
              .map((t) => t.linkedLearningId as string),
          ])
        );

        pMap[p.id] = prog;
        nMap[p.id] = next;
        hMap[p.id] = computePlanHealthStatus(p, prog, todayStr);
        rMap[p.id] = computePlanWeeklyRhythm({
          plan: p,
          tasks: planTasks,
          checkins: planCheckins,
          linkedLearningIds,
          learningLogs: allLearningLogs,
          todayStr,
        });
        tMap[p.id] = planTargets.map((target) => ({
          target,
          resolved: resolvedTargetById[target.id] ?? { current: 0, target: 1, percent: 0 },
        }));
        aMap[p.id] = computePlanActivityStatus({
          plan: p,
          milestones: mMap[p.id] ?? [],
          tasks: planTasks,
          checkins: planCheckins,
          linkedLearningIds,
          learningLogs: allLearningLogs,
          todayStr,
        });
        spMap[p.id] = resolvePlanSpaces({
          plan: p,
          targets: planTargets,
          tasks: planTasks,
          projectsById,
        });
      })
    );

    return { allPlans, pMap, nMap, hMap, rMap, tMap, mMap, aMap, spMap, sMap };
  }, [todayStr]);

  useEffect(() => {
    const sub = liveQuery(() => loadAll()).subscribe({
      next: ({ allPlans, pMap, nMap, hMap, rMap, tMap, mMap, aMap, spMap, sMap }) => {
        setPlans(allPlans);
        setProgressMap(pMap);
        setNextStepMap(nMap);
        setHealthMap(hMap);
        setRhythmMap(rMap);
        setTargetsMap(tMap);
        setMilestonesMap(mMap);
        setActivityMap(aMap);
        setSpacesMap(spMap);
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
      if (p.isArchived) return false;
      if (spaceFilter !== 'all') {
        const sp = spacesMap[p.id];
        if (!sp || !sp.linkedSpaces.includes(spaceFilter)) return false;
      }
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (horizonFilter === 'ambition') {
        if (!(p.horizon === 'ambition' || (p.status === 'paused' && !p.horizon))) return false;
      } else if (horizonFilter === 'year') {
        if (p.horizon !== 'year') return false;
      } else if (horizonFilter === 'quarter') {
        if (p.horizon === 'ambition' || p.horizon === 'year') return false;
      }
      if (!q) return true;
      const haystack = `${p.title} ${p.whyStatement ?? ''} ${p.description ?? ''}`.toLocaleLowerCase('ar');
      return haystack.includes(q);
    });
  }, [plans, spaceFilter, spacesMap, categoryFilter, horizonFilter, urlQuery]);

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
    () => plans.filter((p) => p.status === 'active' && !p.isArchived && p.horizon !== 'year' && p.horizon !== 'ambition').length,
    [plans]
  );

  const handleMoveStatus = async (plan: GoalPlan, nextStatus: 'active' | 'paused' | 'completed') => {
    const prevStatus = plan.status;
    const prevHorizon = plan.horizon;
    const nextHorizon =
      nextStatus === 'paused'
        ? 'ambition'
        : nextStatus === 'active' && prevHorizon === 'ambition'
          ? 'quarter'
          : prevHorizon;
    await updatePlan(plan.id, { status: nextStatus, horizon: nextHorizon });
    if (nextStatus === 'paused') {
      toast(`تم نقل «${plan.title}» إلى بنك الطموحات`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void updatePlan(plan.id, { status: prevStatus, horizon: prevHorizon });
          },
        },
      });
    } else if (nextStatus === 'active') {
      toast.success(`تم تفعيل «${plan.title}» في الدورة الحالية`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void updatePlan(plan.id, { status: prevStatus, horizon: prevHorizon });
          },
        },
      });
    } else {
      celebrateCalmly('goal');
      toast.success(`مبارك الإنجاز! أتممت هدف «${plan.title}»`);
    }
  };

  const handleToggleMilestone = async (ms: PlanMilestone) => {
    await toggleMilestoneCompletion(ms.id);
    if (!ms.isCompleted) {
      toast.success(`أتممت محطة «${ms.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void toggleMilestoneCompletion(ms.id);
          },
        },
      });
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deletePlanTarget) return;
    await deletePlan(deletePlanTarget.id);
    setDeletePlanTarget(null);
    toast.success('تم حذف الهدف مع الإبقاء على مهام المساحات الأخرى');
  };

  const renderActionsMenu = (plan: GoalPlan) => {
    const isActive = plan.status === 'active';
    return (
      <DropdownMenu dir="rtl">
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`خيارات هدف ${plan.title}`}
            className="size-8.5 rounded-xl text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] flex items-center justify-center cursor-pointer transition-colors"
          >
            <MoreHorizontal className="size-4" strokeWidth={1.75} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="font-['Tajawal']">
          <DropdownMenuItem onSelect={() => setTargetModalState({ plan, target: null })}>
            <Plus strokeWidth={1.75} />
            <span>إضافة مقياس</span>
          </DropdownMenuItem>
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
            <span>مشاركة الهدف</span>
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
          <DropdownMenuItem destructive onSelect={() => setDeletePlanTarget(plan)}>
            <Trash2 strokeWidth={1.75} />
            <span>حذف</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderPlanCard = (plan: GoalPlan) => {
    const catTheme = PLAN_CATEGORY_THEME[plan.category];
    const progress = progressMap[plan.id] ?? 0;
    const nextStep = nextStepMap[plan.id] ?? null;
    const health = healthMap[plan.id] ?? null;
    const rhythm = rhythmMap[plan.id];
    const planTargets = targetsMap[plan.id] ?? [];
    const partnerInitials = partnerInitialsMap[plan.id] ?? [];
    const finMeta = planTargets.length === 0 ? getPlanFinancialMeta(plan.id) : null;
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
          'rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] overflow-hidden hover:border-[var(--pl-accent-border)] transition-colors cursor-pointer flex flex-col justify-between shadow-[var(--pl-shadow-card)] min-w-0',
          plan.status === 'paused' && 'opacity-92 hover:opacity-100'
        )}
      >
        <div className={cn('h-1 w-full', catTheme.topBar)} />

        <div className="p-4 sm:p-5 flex flex-col justify-between gap-3.5 flex-1">
          {/* Header */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', catTheme.iconBg)}>
                <PlanCategoryIcon category={plan.category} className="size-4.5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm sm:text-[15px] font-bold text-[var(--pl-text-primary)] truncate m-0">
                  {plan.title}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {spacesMap[plan.id] && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                        PLAN_SPACE_META[spacesMap[plan.id].primarySpace].badgeClass
                      )}
                    >
                      <span className={cn('size-1.5 rounded-full', PLAN_SPACE_META[spacesMap[plan.id].primarySpace].dotClass)} />
                      {PLAN_SPACE_META[spacesMap[plan.id].primarySpace].label}
                    </span>
                  )}
                  {!isCompleted && activityMap[plan.id] && (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-bold',
                        activityMap[plan.id].isIdle
                          ? 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
                          : 'bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)]'
                      )}
                    >
                      {activityMap[plan.id].label}
                    </span>
                  )}
                  {!isCompleted && <GoalHealthBadge status={health} compact />}
                </div>
              </div>
            </div>

            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 shrink-0">
              {partnerInitials.length > 0 && (
                <div className="flex -space-x-1.5 space-x-reverse">
                  {partnerInitials.slice(0, 2).map((initial, idx) => (
                    <span
                      key={`${plan.id}-p-${idx}`}
                      className="size-6 rounded-full ring-2 ring-[var(--pl-bg-surface)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] text-[10px] font-bold flex items-center justify-center"
                    >
                      {initial}
                    </span>
                  ))}
                </div>
              )}
              {renderActionsMenu(plan)}
            </div>
          </div>

          {/* Slim Progress Bar + Rhythm/Targets Meta */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex-1 h-1.5 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
                <motion.div
                  className={cn('h-full rounded-full', isCompleted ? 'bg-[var(--pl-on-track)]' : catTheme.progressFill)}
                  initial={false}
                  animate={{ width: `${progress}%` }}
                  transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                />
              </div>
              <NumberFlow
                value={progress}
                suffix="%"
                locales="en-US"
                className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-primary)] shrink-0"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--pl-text-muted)]">
              {planTargets.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 font-bold">
                  <Target className="size-3" />
                  <span className="font-mono tabular-nums">{planTargets.length}</span>
                  <span>مقاييس</span>
                </span>
              )}
              {rhythm && (rhythm.hasTarget || rhythm.loggedMinutes > 0) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 font-bold font-mono tabular-nums">
                  <ClockIcon className="size-3" />
                  <span>
                    {formatHoursShort(rhythm.loggedMinutes)}
                    {rhythm.hasTarget ? `/${formatHoursShort(rhythm.targetMinutes)}` : ''} س
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-[var(--pl-border)] pt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--pl-text-muted)] truncate flex-1">
              {finMeta
                ? getNextStepPreview({ kind: 'financial', meta: finMeta })
                : planTargets[0]
                  ? `${planTargets[0].target.title} (${planTargets[0].resolved.percent}%)`
                  : getNextStepPreview(nextStep)}
            </span>
            <span className="text-xs font-bold text-[var(--pl-accent)] inline-flex items-center gap-1 shrink-0">
              <span>فتح الهدف</span>
              <ArrowLeft className="size-3.5" strokeWidth={1.75} />
            </span>
          </div>
        </div>
      </motion.article>
    );
  };

  const renderExpandableListRow = (plan: GoalPlan) => {
    const catTheme = PLAN_CATEGORY_THEME[plan.category];
    const progress = progressMap[plan.id] ?? 0;
    const health = healthMap[plan.id] ?? null;
    const rhythm = rhythmMap[plan.id];
    const planTargets = targetsMap[plan.id] ?? [];
    const planMilestones = milestonesMap[plan.id] ?? [];
    const isExpanded = expandedPlanIds.has(plan.id);
    const isCompleted = plan.status === 'completed';

    return (
      <div
        key={plan.id}
        className="border-b border-[var(--pl-border)] last:border-b-0"
      >
        <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 hover:bg-[var(--pl-bg-surface-hover)]/60 transition-colors">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? `طي تفاصيل ${plan.title}` : `عرض مقاييس ومحطات ${plan.title}`}
            onClick={() => toggleExpandPlan(plan.id)}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] cursor-pointer transition-colors"
          >
            <ChevronDown className={cn('size-4 transition-transform', isExpanded && 'rotate-180')} />
          </button>

          <button
            type="button"
            onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
          >
            <span className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', catTheme.iconBg)}>
              <PlanCategoryIcon category={plan.category} className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-[var(--pl-text-primary)] truncate">
                  {plan.title}
                </span>
                {spacesMap[plan.id] && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold shrink-0',
                      PLAN_SPACE_META[spacesMap[plan.id].primarySpace].badgeClass
                    )}
                  >
                    <span className={cn('size-1.5 rounded-full', PLAN_SPACE_META[spacesMap[plan.id].primarySpace].dotClass)} />
                    {PLAN_SPACE_META[spacesMap[plan.id].primarySpace].label}
                  </span>
                )}
                {!isCompleted && activityMap[plan.id] && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0',
                      activityMap[plan.id].isIdle
                        ? 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
                        : 'bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)]'
                    )}
                  >
                    {activityMap[plan.id].label}
                  </span>
                )}
              </div>
              {plan.whyStatement && (
                <div className="hidden sm:block text-[11px] text-[var(--pl-text-muted)] truncate">
                  {plan.whyStatement}
                </div>
              )}
            </div>
          </button>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            {!isCompleted && <GoalHealthBadge status={health} compact />}
            {rhythm && (rhythm.hasTarget || rhythm.loggedMinutes > 0) && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 text-[10.5px] font-bold font-mono tabular-nums text-[var(--pl-text-secondary)]">
                <ClockIcon className="size-3" />
                {formatHoursShort(rhythm.loggedMinutes)}
                {rhythm.hasTarget ? `/${formatHoursShort(rhythm.targetMinutes)}` : ''} س
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 text-[10.5px] font-bold font-mono tabular-nums text-[var(--pl-text-muted)]">
              {planTargets.length} مقاييس
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-24 sm:w-32">
            <div className="flex-1 h-1.5 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-300', isCompleted ? 'bg-[var(--pl-on-track)]' : catTheme.progressFill)}
                style={{ width: `${progress}%` }}
              />
            </div>
            <NumberFlow
              value={progress}
              suffix="%"
              locales="en-US"
              className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-primary)] w-9 text-left shrink-0"
            />
          </div>

          <div className="shrink-0">{renderActionsMenu(plan)}</div>
        </div>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden bg-[var(--pl-bg-subtle)]/40 border-t border-[var(--pl-border)]"
            >
              <div className="px-4 sm:px-6 py-4 space-y-4">
                {/* Inline Live Targets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-[var(--pl-text-secondary)]">
                      المقاييس الحية ({planTargets.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setTargetModalState({ plan, target: null })}
                      className="text-[11px] font-bold text-[var(--pl-accent)] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      <span>إضافة مقياس</span>
                    </button>
                  </div>

                  {planTargets.length === 0 ? (
                    <p className="text-[11px] text-[var(--pl-text-muted)] m-0">
                      لا توجد مقاييس بعد — أضف مقياساً رقمياً أو مالياً أو مرتبطاً بمشروع أو عادة.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                      {planTargets.map((item) => (
                        <GoalTargetRow
                          key={item.target.id}
                          target={item.target}
                          resolved={item.resolved}
                          onEdit={(t) => setTargetModalState({ plan, target: t })}
                          onUpdated={() => setMetaVersion((v) => v + 1)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Inline Milestones */}
                <div className="space-y-2 border-t border-[var(--pl-border)] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-[var(--pl-text-secondary)]">
                      المحطات الرئيسية ({planMilestones.filter((m) => m.isCompleted).length}/{planMilestones.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
                      className="text-[11px] font-bold text-[var(--pl-accent)] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>فتح الخريطة الكاملة</span>
                      <ArrowLeft className="size-3" />
                    </button>
                  </div>

                  {planMilestones.length === 0 ? (
                    <p className="text-[11px] text-[var(--pl-text-muted)] m-0">
                      لا توجد محطات رئيسية مضافة بعد.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {planMilestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--pl-bg-surface)] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => void handleToggleMilestone(ms)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
                          >
                            <span
                              className={cn(
                                'size-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                                ms.isCompleted
                                  ? 'bg-[var(--pl-on-track)] border-[var(--pl-on-track)] text-white'
                                  : 'border-[var(--pl-border-strong)] bg-[var(--pl-bg-surface)]'
                              )}
                            >
                              {ms.isCompleted && <Check className="size-3 stroke-[3]" />}
                            </span>
                            <span
                              className={cn(
                                'text-xs truncate',
                                ms.isCompleted
                                  ? 'line-through text-[var(--pl-text-muted)]'
                                  : 'font-bold text-[var(--pl-text-primary)]'
                              )}
                            >
                              {ms.title}
                            </span>
                          </button>
                          {ms.targetDate && (
                            <span className="text-[10.5px] font-mono tabular-nums text-[var(--pl-text-muted)] shrink-0">
                              {ms.targetDate}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const renderGroupContent = (groupPlans: GoalPlan[]) => {
    if (viewMode === 'list') {
      return (
        <div className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] shadow-[var(--pl-shadow-card)] overflow-hidden">
          {groupPlans.map(renderExpandableListRow)}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AnimatePresence initial={false}>
          {groupPlans.map(renderPlanCard)}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-20 text-right font-['Tajawal']">
      {!sharedOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--pl-text-muted)]">
            {horizonFilter === 'ambition' && <span>احفظ طموحاتك هنا بهدوء وفعّل ما يناسب وقتك</span>}
            {horizonFilter === 'quarter' && <span>ركّز على 3 أهداف كحد أقصى في الدورة الحالية</span>}
            {horizonFilter === 'year' && <span>أهدافك الاستراتيجية للعام الحالي</span>}
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingPlan(null);
              setPlanModalOpen(true);
            }}
            className="min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="size-4" strokeWidth={2} />
            <span>هدف جديد</span>
          </button>
        </div>
      )}

      {urlQuery && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] px-3.5 py-2 text-xs font-bold text-[var(--pl-accent)]">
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
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] hover:bg-bg-surface/40 cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
            <span>مسح</span>
          </button>
        </div>
      )}

      {/* Top Control Row: Category Filter + Cards / Expandable List / Gantt Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex md:hidden items-center gap-2 min-w-0">
          {(spaceFilter !== 'all' || categoryFilter !== 'all' || showCompleted) && (
            <div className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] ps-3 pe-1.5 text-xs font-bold text-[var(--pl-accent)]">
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                className="inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="size-3.5 shrink-0" />
                <span>
                  {spaceFilter !== 'all'
                    ? (PLAN_SPACE_META[spaceFilter]?.label ?? spaceFilter)
                    : (FILTER_OPTIONS.find((o) => o.key === categoryFilter)?.label ?? 'الكل')}
                  {showCompleted ? ' · شامل المكتملة' : ''}
                </span>
              </button>
              <button
                type="button"
                aria-label="مسح التصفية"
                onClick={() => {
                  setSpaceFilter('all');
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

        <div className="hidden md:flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 min-w-0">
          {PLAN_SPACE_FILTER_CHIPS.map((opt) => {
            const active = spaceFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSpaceFilter(opt.key)}
                className={cn(
                  'snap-start shrink-0 min-h-9.5 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  active
                    ? 'bg-[var(--pl-accent-soft)] border-[var(--pl-accent-border)] text-[var(--pl-accent)]'
                    : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
                )}
              >
                {opt.dotClass && <span className={cn('size-2 rounded-full shrink-0', opt.dotClass)} />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="طريقة عرض الأهداف"
          className="inline-flex items-center p-1 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] shrink-0 ms-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'cards'}
            onClick={() => handleSetViewMode('cards')}
            className={cn(
              'h-8 px-2.5 sm:px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              viewMode === 'cards'
                ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
            )}
          >
            <LayoutGrid className="size-3.5" strokeWidth={2} />
            <span>البطاقات</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list'}
            onClick={() => handleSetViewMode('list')}
            className={cn(
              'h-8 px-2.5 sm:px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              viewMode === 'list'
                ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
            )}
          >
            <List className="size-3.5" strokeWidth={2} />
            <span>القائمة</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'gantt'}
            onClick={() => handleSetViewMode('gantt')}
            className={cn(
              'h-8 px-2.5 sm:px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              viewMode === 'gantt'
                ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
            )}
          >
            <GanttChartSquare className="size-3.5" strokeWidth={2} />
            <span>الجدول الزمني</span>
          </button>
        </div>
      </div>

      {viewMode === 'gantt' ? (
        <Suspense fallback={<div className="p-8 text-center text-sm text-text-muted">جارٍ تحميل المخطط الزمني…</div>}>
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
        </Suspense>
      ) : (
        <>
          {!sharedOnly && (
            <AnimatePresence>
              {totalActiveCount > 3 && !wipSnoozed && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <span className="text-xs text-[var(--pl-text-secondary)]">
                    لديك{' '}
                    <span className="font-mono tabular-nums font-bold text-[var(--pl-text-primary)]">
                      {totalActiveCount}
                    </span>{' '}
                    أهداف نشطة. يفضّل نقل الزيادة إلى بنك الطموحات للتركيز الهادئ.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      snoozeWipBanner('plans', 48);
                      setWipSnoozed(true);
                    }}
                    className="min-h-9 px-3 rounded-xl text-[11px] font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] shrink-0 cursor-pointer"
                  >
                    تجاهل مؤقتاً
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-36 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
              <div className="h-36 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
            </div>
          ) : (
            <>
              {/* 1. ACTIVE FOCUS GROUP */}
              {!sharedOnly && (horizonFilter !== 'ambition' || activePlans.length > 0) && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Target className="size-4.5 text-[var(--pl-accent)]" weight="duotone" />
                    <h2 className="text-sm sm:text-base font-black text-[var(--pl-text-primary)] m-0">نشط الآن</h2>
                    <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                      ({activePlans.length})
                    </span>
                  </div>

                  {activePlans.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-surface)] p-6 text-center text-xs text-[var(--pl-text-muted)]">
                      لا توجد أهداف نشطة حالياً — فعّل هدفاً من بنك الطموحات أو أضف هدفاً جديداً.
                    </div>
                  ) : (
                    renderGroupContent(activePlans)
                  )}
                </section>
              )}

              {/* 2. QUEUE / PAUSED GROUP */}
              {!sharedOnly && (queuedPlans.length > 0 || horizonFilter === 'ambition') && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="size-4.5 text-[var(--pl-text-muted)]" weight="duotone" />
                      <h2 className="text-sm sm:text-base font-black text-[var(--pl-text-secondary)] m-0">
                        في الانتظار / الطموحات
                      </h2>
                      <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                        ({queuedPlans.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/plans/ambitions')}
                      className="text-[11px] font-bold text-[var(--pl-accent)] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>فتح بنك الطموحات</span>
                      <ArrowLeft className="size-3" />
                    </button>
                  </div>

                  {queuedPlans.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-5 text-center text-xs text-[var(--pl-text-muted)]">
                      بنك الطموحات فارغ حالياً.
                    </div>
                  ) : (
                    renderGroupContent(queuedPlans)
                  )}
                </section>
              )}

              {/* 3. SHARED WITH ME */}
              {(sharedOnly || pendingIncomingInvites.length > 0 || acceptedPartnerPlans.length > 0) && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Users className="size-4.5 text-[var(--pl-accent)]" weight="duotone" />
                    <h2 className="text-sm sm:text-base font-black text-[var(--pl-text-primary)] m-0">مشتركة معي</h2>
                    <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                      ({acceptedPartnerPlans.length})
                    </span>
                  </div>

                  {sharedOnly && pendingIncomingInvites.length === 0 && acceptedPartnerPlans.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-surface)] p-8 text-center space-y-3">
                      <div className="mx-auto grid size-11 place-items-center rounded-2xl bg-[var(--pl-accent-soft)] text-[var(--pl-accent)]">
                        <Users className="size-5" weight="duotone" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-black text-[var(--pl-text-primary)] m-0">
                          لا توجد أهداف مشتركة حالياً
                        </p>
                        <p className="text-xs text-[var(--pl-text-muted)] m-0">
                          يمكنك مشاركة هدف معين مع صديق أو شريك التزام لمتابعة التقدم والتشجيع دون كشف باقي خططك.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPartnersSheetOpen(true)}
                        className="min-h-10 px-4 rounded-xl bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="size-3.5" strokeWidth={2} />
                        <span>إدارة الشركاء والمشاركة</span>
                      </button>
                    </div>
                  )}

                  {pendingIncomingInvites.map((grant) => {
                    const inviterName =
                      participantProfiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك';
                    return (
                      <div
                        key={grant.id}
                        className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[var(--pl-text-primary)]">
                            دعوة مشاركة هدف من {inviterName}
                          </div>
                          <div className="text-[11px] text-[var(--pl-text-muted)]">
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
                          className="rounded-2xl border border-[var(--pl-accent-border)] bg-[var(--pl-bg-surface)] p-4 sm:p-5 flex flex-col justify-between gap-3.5 cursor-pointer hover:border-[var(--pl-accent)] transition-colors shadow-[var(--pl-shadow-card)]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--pl-accent-soft)] text-xs font-black text-[var(--pl-accent)]">
                                {item.ownerName.trim().charAt(0)}
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[var(--pl-text-primary)] truncate m-0">
                                  {item.plan.title}
                                </h3>
                                <span className="text-[11px] text-[var(--pl-text-muted)]">
                                  {item.ownerName} · {item.grant.permission === 'edit' ? 'هدف مشترك' : 'شريك التزام'}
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
                            <div className="flex-1 h-1.5 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--pl-accent)] transition-all"
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                            <NumberFlow
                              value={item.progress}
                              suffix="%"
                              locales="en-US"
                              className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-primary)] shrink-0"
                            />
                          </div>

                          <div className="border-t border-[var(--pl-border)] pt-2.5 flex items-center justify-between gap-2 text-xs">
                            <span className="text-[var(--pl-text-muted)] truncate">
                              {item.latestCompletedMilestone
                                ? `آخر إنجاز: «${item.latestCompletedMilestone.title}»`
                                : item.latestCheckin
                                  ? `آخر تحديث: «${item.latestCheckin.note || item.latestCheckin.stepTitle || 'تحديث حالة'}»`
                                  : 'في انتظار أول خطوة'}
                              {item.targets.length > 0 && ` · ${item.targets.length} مقاييس`}
                            </span>
                            <span className="font-bold text-[var(--pl-accent)] inline-flex items-center gap-1 shrink-0">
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
              {!sharedOnly && completedPlans.length > 0 && (
                <section className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowCompleted((v) => !v)}
                    className="min-h-10 inline-flex items-center gap-2 text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] cursor-pointer"
                  >
                    <CheckCircle className="size-4 text-[var(--pl-on-track)]" weight="duotone" />
                    <span>المكتملة ({completedPlans.length})</span>
                    <ChevronDown className={cn('size-3.5 transition-transform', showCompleted && 'rotate-180')} />
                  </button>
                  <AnimatePresence initial={false}>
                    {showCompleted && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden pt-1"
                      >
                        {renderGroupContent(completedPlans)}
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
        onClose={() => {
          setPlanModalOpen(false);
          setEditingPlan(null);
        }}
        onPlanSaved={() => setMetaVersion((v) => v + 1)}
        initialPlan={editingPlan}
        defaultHorizon={horizonFilter === 'all' ? 'quarter' : horizonFilter}
      />

      {targetModalState && (
        <GoalTargetModal
          open={Boolean(targetModalState)}
          onOpenChange={(open) => {
            if (!open) setTargetModalState(null);
          }}
          planId={targetModalState.plan.id}
          planTitle={targetModalState.plan.title}
          initialTarget={targetModalState.target}
          onSaved={() => setMetaVersion((v) => v + 1)}
        />
      )}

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
        title="تصفية الأهداف"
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
                setSpaceFilter('all');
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
            <span className="text-xs font-bold text-text-secondary block">المساحة المرتبطة</span>
            <div className="flex flex-wrap gap-1.5">
              {PLAN_SPACE_FILTER_CHIPS.map((opt) => {
                const active = spaceFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setSpaceFilter(opt.key);
                      setFilterSheetOpen(false);
                    }}
                    className={cn(
                      'min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                      active
                        ? 'bg-space-soft border-space-border text-space-text'
                        : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                    )}
                  >
                    {opt.dotClass && <span className={cn('size-2 rounded-full shrink-0', opt.dotClass)} />}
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
            <span>إظهار الأهداف المكتملة ({completedPlans.length})</span>
            <CheckCircle className="size-4 shrink-0" weight={showCompleted ? 'duotone' : 'regular'} />
          </button>
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={Boolean(deletePlanTarget)}
        tone="danger"
        title={`حذف هدف «${deletePlanTarget?.title ?? ''}»؟`}
        description="سيتم حذف الهدف ومراحله ومقاييسه مع الإبقاء على مهام المساحات الأخرى والدورات والخزن المرتبطة (تُفك فقط)."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setDeletePlanTarget(null)}
      />
    </div>
  );
};
