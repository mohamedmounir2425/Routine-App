import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CheckCircle, GraduationCap, HandsClapping, Lock, Sparkle } from '@phosphor-icons/react';
import {
  ArrowRight,
  Calendar,
  Clock,
  Columns3,
  GanttChartSquare,
  List,
  ListChecks,
  Map as MapIcon,
  Pencil,
  Plus,
  Share2,
  Target,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import {
  calculatePlanProgress,
  getPlanNextStep,
  saveMilestone,
  type PlanNextStep,
} from '../../../db/goalPlanQueries';
import {
  computePlanHealthStatus,
  computePlanWeeklyRhythm,
  resolveTargetLiveProgress,
  type PlanWeeklyRhythmSummary,
  type TargetLiveProgress,
} from '../../../db/goalCrossSpaceBridge';
import { getDayPlan } from '../../../db/dayPlanQueries';
import { deleteTask, saveTask } from '../../../db/taskQueries';
import {
  PLAN_META_CHANGED_EVENT,
  getPlanFinancialMeta,
  incrementPlanFinancialAmount,
  isLowEnergyModeToday,
  type PlanFinancialMeta,
} from '../../../db/planMetaStore';
import type { ShareGrant } from '../../../db/sharing/shareModel';
import { listPlanShareGrants } from '../../../db/sharing/shareRepository';
import { sendPlanEncouragement } from '../../../db/sharing/collabNotificationService';
import { usePlansSharing } from '../sharing/PlansSharingContext';
import {
  CHEER_PRESETS,
  addSharedMilestoneCloud,
  deleteSharedGoalCheckinCloud,
  deleteSharedGoalTargetCloud,
  incrementSharedGoalTargetCloud,
  notifyPlanCheckinAdded,
  notifyPlanMilestoneCompleted,
  resolveSharedTargetProgress,
  saveSharedGoalCheckinCloud,
  saveSharedGoalTargetCloud,
  toggleSharedMilestoneCloud,
} from '../sharing/plansSharingService';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import type {
  DayPlan,
  GoalCheckin,
  GoalHealthStatus,
  GoalPlan,
  GoalTarget,
  LearningItem,
  LifeTask,
  PlanMilestone,
} from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { QuickShareModal } from '../../../components/sharing/QuickShareModal';
import { useAuth } from '../../../context/AuthContext';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { getLocalDateString, parseLocalDate } from '../../../utils/dateUtils';
import { celebrateCalmly } from '../../../utils/celebrate';
import { sounds } from '../../../utils/audio';
import { cn } from '../../../lib/utils';
import { CATEGORY_LABELS_AR } from '../planCockpitEngine';
import { PLAN_CATEGORY_THEME } from '../planCategoryTheme';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';
import { GoalHealthBadge } from '../components/GoalHealthBadge';
import { GoalTargetModal } from '../components/GoalTargetModal';
import { PlanModal } from '../list/PlanModal';
import { ProofOfWorkSheet, type ProofOfWorkTarget } from './ProofOfWorkSheet';
import { PlanBoardViewPanel, PlanListViewPanel } from './PlanListBoardViews';
import { GoalOverviewTab } from './GoalOverviewTab';
import { MilestoneDetailDrawer } from './MilestoneDetailDrawer';
import { ClickUpGantt } from '../../../components/gantt/ClickUpGantt';
import { ClickUpCalendar } from '../../../components/calendar/ClickUpCalendar';

type RoadmapNodeState = 'completed' | 'active' | 'locked';
type GoalDetailTab = 'overview' | 'execution' | 'timeline';
type ExecutionSubView = 'list' | 'board' | 'roadmap';
type TimelineSubView = 'gantt' | 'calendar';

const DETAIL_TAB_STORAGE_KEY = 'routine_plan_detail_tab_v2';

interface RoadmapNodeData extends Record<string, unknown> {
  title: string;
  subtitlePrefix?: string;
  subtitleValue?: string;
  state: RoadmapNodeState;
  orderNumber?: number;
  kind: 'milestone' | 'course' | 'task';
  branchSide?: 'right' | 'left';
  onSelect: () => void;
}

type FlowRoadmapNode = Node<RoadmapNodeData, 'roadmap'>;

const RoadmapFlowNode = memo(({ data }: NodeProps<FlowRoadmapNode>) => {
  const isCompleted = data.state === 'completed';
  const isActive = data.state === 'active';
  const isBranch = data.kind !== 'milestone';
  const isRightBranch = isBranch && data.branchSide === 'right';
  const isLeftBranch = isBranch && data.branchSide === 'left';

  const containerClass = isBranch
    ? data.kind === 'course'
      ? isCompleted
        ? 'bg-success-soft border-2 border-success-border text-text-primary'
        : 'bg-info-soft/80 border-2 border-info-border text-text-primary hover:border-space-primary'
      : isCompleted
        ? 'bg-success-soft border-2 border-success-border text-text-primary'
        : 'bg-bg-surface border border-border-strong text-text-primary hover:border-space-primary'
    : isActive
      ? 'bg-space-soft border-2 border-space-primary text-text-primary shadow-[var(--shadow-card)]'
      : isCompleted
        ? 'bg-success-soft border-2 border-success-border text-text-primary'
        : 'bg-bg-surface border border-border-strong text-text-primary hover:border-space-border';

  return (
    <div
      dir="rtl"
      onClick={data.onSelect}
      className={cn(
        'relative rounded-xl px-4 py-3 text-right transition-colors cursor-pointer font-["Tajawal"] tracking-normal select-none',
        isBranch ? 'w-[220px]' : 'w-[264px]',
        containerClass
      )}
    >
      {!isBranch && (
        <>
          <Handle id="top" type="target" position={Position.Top} className="!size-2 !bg-border-strong !border-0" />
          <Handle id="bottom" type="source" position={Position.Bottom} className="!size-2 !bg-border-strong !border-0" />
          <Handle id="side-right-out" type="source" position={Position.Right} className="!size-2 !bg-border-strong !border-0" />
          <Handle id="side-left-out" type="source" position={Position.Left} className="!size-2 !bg-border-strong !border-0" />
        </>
      )}

      {isRightBranch && (
        <Handle id="branch-in-left" type="target" position={Position.Left} className="!size-2 !bg-border-strong !border-0" />
      )}

      {isLeftBranch && (
        <Handle id="branch-in-right" type="target" position={Position.Right} className="!size-2 !bg-border-strong !border-0" />
      )}

      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-normal">
            {data.kind === 'course' && (
              <span className="inline-flex items-center gap-1 text-info-text">
                <GraduationCap className="size-3.5 shrink-0" weight="duotone" />
                <span>دورة مرتبطة</span>
              </span>
            )}
            {data.kind === 'task' && (
              <span className="text-text-muted">مهمة مرتبطة</span>
            )}
            {data.kind === 'milestone' &&
              (isActive ? (
                <span className="inline-flex items-center rounded-md bg-space-primary px-2 py-0.5 text-[11px] font-bold text-space-primary-fg">
                  أنت هنا
                </span>
              ) : (
                <span className="text-text-muted">
                  محطة <span className="font-mono tabular-nums">{data.orderNumber ?? ''}</span>
                </span>
              ))}
          </div>

          <p className="text-xs sm:text-sm font-bold leading-snug line-clamp-2 m-0 text-text-primary">
            {data.title}
          </p>

          {(data.subtitlePrefix || data.subtitleValue) && (
            <p className="text-[11px] font-medium text-text-muted m-0">
              {data.subtitlePrefix && <span>{data.subtitlePrefix} </span>}
              {data.subtitleValue && (
                <span className="font-mono tabular-nums">{data.subtitleValue}</span>
              )}
            </p>
          )}
        </div>

        <span className="shrink-0 mt-0.5">
          {isCompleted ? (
            <CheckCircle className="size-5 text-success-text" weight="duotone" />
          ) : isActive ? (
            <span className="relative flex size-3 mt-1">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-space-primary opacity-60" />
              <span className="relative inline-flex rounded-full size-3 bg-space-primary" />
            </span>
          ) : (
            <Lock className="size-4 text-text-muted" weight="duotone" />
          )}
        </span>
      </div>
    </div>
  );
});

RoadmapFlowNode.displayName = 'RoadmapFlowNode';

const NODE_TYPES = { roadmap: RoadmapFlowNode };

interface RoadmapSnapshot {
  plan: GoalPlan | null;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  courses: LearningItem[];
  targets: Array<{ target: GoalTarget; resolved: TargetLiveProgress }>;
  checkins: GoalCheckin[];
  dayPlan?: DayPlan;
  shareGrants: ShareGrant[];
  progress: number;
  nextStep: PlanNextStep;
  health: GoalHealthStatus | null;
  rhythm: PlanWeeklyRhythmSummary;
  elapsedPct: number | null;
  finMeta: PlanFinancialMeta | null;
}

const EMPTY_RHYTHM: PlanWeeklyRhythmSummary = {
  loggedMinutes: 0,
  targetMinutes: 0,
  percent: 0,
  hasTarget: false,
};

function formatHoursShort(minutes: number): string {
  const hrs = minutes / 60;
  if (hrs === 0) return '0';
  return Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(1);
}

function computeElapsedPercent(plan: GoalPlan, todayStr: string): number | null {
  if (!plan.targetDate) return null;
  const startStr = plan.startDate || plan.createdAt?.slice(0, 10) || todayStr;
  const startMs = parseLocalDate(startStr).getTime();
  const targetMs = parseLocalDate(plan.targetDate).getTime();
  const todayMs = parseLocalDate(todayStr).getTime();
  const total = targetMs - startMs;
  if (total <= 0) return todayMs >= targetMs ? 100 : 0;
  return Math.min(100, Math.max(0, Math.round(((todayMs - startMs) / total) * 100)));
}

function readInitialTab(urlTab: string | null): GoalDetailTab {
  if (urlTab === 'overview' || urlTab === 'execution' || urlTab === 'timeline') {
    return urlTab;
  }
  try {
    const saved = localStorage.getItem(DETAIL_TAB_STORAGE_KEY);
    if (saved === 'overview' || saved === 'execution' || saved === 'timeline') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'overview';
}

export const PlanRoadmapView: React.FC = () => {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest';

  const [snap, setSnap] = useState<RoadmapSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [metaVersion, setMetaVersion] = useState(0);
  const [lowEnergyMode, setLowEnergyMode] = useState<boolean>(() => isLowEnergyModeToday(todayStr));

  // Primary 3 tabs + clean sub-views
  const [activeTab, setActiveTab] = useState<GoalDetailTab>(() =>
    readInitialTab(searchParams.get('tab'))
  );
  const [executionSubView, setExecutionSubView] = useState<ExecutionSubView>('list');
  const [timelineSubView, setTimelineSubView] = useState<TimelineSubView>('gantt');

  // Overlays & Drawers
  const [drawerMilestoneId, setDrawerMilestoneId] = useState<string | null>(null);
  const [proofTarget, setProofTarget] = useState<ProofOfWorkTarget | null>(null);
  const [proofInitialMode, setProofInitialMode] = useState<'focus' | 'log'>('focus');
  const [proofOpen, setProofOpen] = useState(false);
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<GoalTarget | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [addMsOpen, setAddMsOpen] = useState(false);
  const [draftMsTitle, setDraftMsTitle] = useState('');
  const [discardMsOpen, setDiscardMsOpen] = useState(false);
  const [encouragedRecently, setEncouragedRecently] = useState(false);
  const [cheerMenuOpen, setCheerMenuOpen] = useState(false);

  const { getSharedPartnerPlan, sendCheer, refresh: refreshSharing } = usePlansSharing();
  const sharedPartnerEntry = planId ? getSharedPartnerPlan(planId) : null;

  const handleSelectTab = (nextTab: GoalDetailTab) => {
    setActiveTab(nextTab);
    try {
      localStorage.setItem(DETAIL_TAB_STORAGE_KEY, nextTab);
    } catch {
      // ignore storage errors
    }
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
  };

  const loadRoadmap = useCallback(async (): Promise<RoadmapSnapshot> => {
    if (!planId) {
      return {
        plan: null,
        milestones: [],
        tasks: [],
        courses: [],
        targets: [],
        checkins: [],
        shareGrants: [],
        progress: 0,
        nextStep: null,
        health: null,
        rhythm: EMPTY_RHYTHM,
        elapsedPct: null,
        finMeta: null,
      };
    }

    const [
      plan,
      milestones,
      tasks,
      allCourses,
      rawTargets,
      rawCheckins,
      allLearningLogs,
      dayPlan,
      // Read peer target sources so liveQuery updates automatically when they change
      _projects,
      _financeVaults,
      _workoutLogs,
      _quranLogs,
      allGrants,
      progress,
      nextStep,
    ] = await Promise.all([
      db.plans.get(planId),
      db.planMilestones.where('planId').equals(planId).sortBy('order'),
      db.tasks.where('planId').equals(planId).toArray(),
      db.learningItems.where('goalPlanId').equals(planId).toArray(),
      db.goalTargets.where('planId').equals(planId).toArray(),
      db.goalCheckins.where('planId').equals(planId).toArray(),
      db.learningLogs.toArray(),
      getDayPlan(todayStr),
      db.projects.toArray(),
      db.financeVaults.toArray(),
      db.workoutLogs.toArray(),
      db.quranLogs.toArray(),
      listPlanShareGrants(planId, db),
      calculatePlanProgress(planId),
      getPlanNextStep(planId),
    ]);
    void _projects;
    void _financeVaults;
    void _workoutLogs;
    void _quranLogs;

    if (!plan && sharedPartnerEntry) {
      const pTasks = sharedPartnerEntry.tasks.filter((t) => !t.isRecurring);
      const sharedCheckins = sharedPartnerEntry.checkins ?? [];
      const sharedTargets = (sharedPartnerEntry.targets ?? []).map((target) => ({
        target,
        resolved: resolveSharedTargetProgress(target),
      }));
      const health = computePlanHealthStatus(sharedPartnerEntry.plan, sharedPartnerEntry.progress, todayStr);
      const rhythm = computePlanWeeklyRhythm({
        plan: sharedPartnerEntry.plan,
        tasks: pTasks,
        checkins: sharedCheckins,
        todayStr,
      });
      return {
        plan: sharedPartnerEntry.plan,
        milestones: sharedPartnerEntry.milestones,
        tasks: pTasks,
        courses: [],
        targets: sharedTargets,
        checkins: sharedCheckins,
        dayPlan,
        shareGrants: [sharedPartnerEntry.grant],
        progress: sharedPartnerEntry.progress,
        nextStep: null,
        health,
        rhythm,
        elapsedPct: computeElapsedPercent(sharedPartnerEntry.plan, todayStr),
        finMeta: null,
      };
    }

    const activeCourses = allCourses.filter((c) => c.status !== 'archived');
    const sortedTargets = [...rawTargets].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
    );
    const resolvedTargets = await Promise.all(
      sortedTargets.map(async (target) => ({
        target,
        resolved: await resolveTargetLiveProgress(target, todayStr),
      }))
    );

    const sortedCheckins = [...rawCheckins].sort(
      (a, b) => b.logDate.localeCompare(a.logDate) || b.createdAt.localeCompare(a.createdAt)
    );

    const linkedLearningIds = Array.from(
      new Set([
        ...activeCourses.map((c) => c.id),
        ...sortedTargets
          .filter((t) => t.kind === 'linked_learning' && Boolean(t.linkedLearningId))
          .map((t) => t.linkedLearningId as string),
      ])
    );

    const cleanTasks = tasks.filter((t) => !t.isRecurring);
    const health = plan ? computePlanHealthStatus(plan, progress, todayStr) : null;
    const rhythm = plan
      ? computePlanWeeklyRhythm({
          plan,
          tasks: cleanTasks,
          checkins: sortedCheckins,
          linkedLearningIds,
          learningLogs: allLearningLogs,
          todayStr,
        })
      : EMPTY_RHYTHM;

    return {
      plan: plan ?? null,
      milestones,
      tasks: cleanTasks,
      courses: activeCourses,
      targets: resolvedTargets,
      checkins: sortedCheckins,
      dayPlan,
      shareGrants: allGrants.filter((g) => g.status === 'accepted' || g.status === 'pending'),
      progress,
      nextStep,
      health,
      rhythm,
      elapsedPct: plan ? computeElapsedPercent(plan, todayStr) : null,
      finMeta: getPlanFinancialMeta(planId),
    };
  }, [planId, sharedPartnerEntry, todayStr]);

  useEffect(() => {
    const sub = liveQuery(() => loadRoadmap()).subscribe({
      next: (nextSnap) => {
        setSnap(nextSnap);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load goal detail:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadRoadmap, metaVersion]);

  useEffect(() => {
    const onMeta = () => {
      setLowEnergyMode(isLowEnergyModeToday(getLocalDateString()));
      setMetaVersion((v) => v + 1);
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    window.addEventListener('storage', onMeta);
    return () => {
      window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
      window.removeEventListener('storage', onMeta);
    };
  }, [todayStr]);

  const activeMilestoneIndex = useMemo(() => {
    if (!snap) return -1;
    return snap.milestones.findIndex((m) => !m.isCompleted);
  }, [snap]);

  const drawerMilestone = useMemo(() => {
    if (!drawerMilestoneId || !snap) return null;
    return snap.milestones.find((m) => m.id === drawerMilestoneId) ?? null;
  }, [drawerMilestoneId, snap]);

  const followerGrant = useMemo(() => {
    if (!snap || currentUserId === 'guest') return null;
    return (
      snap.shareGrants.find(
        (g) =>
          g.sharedWithUserId === currentUserId &&
          g.permission === 'view' &&
          g.status === 'accepted'
      ) ?? null
    );
  }, [snap, currentUserId]);

  const isPartnerPlan = Boolean(sharedPartnerEntry);
  const isReadOnly = isPartnerPlan
    ? sharedPartnerEntry?.grant.permission !== 'edit'
    : Boolean(followerGrant);

  const partnerInitials = useMemo(() => {
    if (!snap) return [] as string[];
    return snap.shareGrants.map((g) => {
      const label = (g.partnerDisplayName || g.invitedEmail || '').trim();
      return label ? label[0].toUpperCase() : 'ش';
    });
  }, [snap]);

  const canShowRoadmap = Boolean(snap && (snap.milestones.length >= 2 || Boolean(snap.finMeta)));
  const effectiveExecutionSubView: ExecutionSubView =
    executionSubView === 'roadmap' && !canShowRoadmap ? 'list' : executionSubView;

  const handleSendEncouragement = () => {
    if (!snap?.plan || !followerGrant || encouragedRecently) return;
    const actorName =
      user?.user_metadata?.user_name ||
      user?.user_metadata?.full_name ||
      user?.email?.split('@')[0] ||
      'شريك الالتزام';
    sendPlanEncouragement({
      ownerUserId: followerGrant.invitedByUserId,
      actorUserId: currentUserId,
      actorName: String(actorName),
      goalPlanId: snap.plan.id,
      planTitle: snap.plan.title,
    });
    sounds.playGoChime();
    setEncouragedRecently(true);
    toast.success(`أرسلت تشجيعاً لصاحب هدف «${snap.plan.title}»`);
    window.setTimeout(() => setEncouragedRecently(false), 4000);
  };

  const openProofForMilestone = useCallback(
    (plan: GoalPlan, ms: PlanMilestone, mode: 'focus' | 'log' = 'focus') => {
      if (isReadOnly) return;
      setProofInitialMode(mode);
      setProofTarget({ plan, title: ms.title, milestone: ms });
      setProofOpen(true);
    },
    [isReadOnly]
  );

  const openProofForCourse = useCallback(
    (plan: GoalPlan, course: LearningItem, mode: 'focus' | 'log' = 'focus') => {
      if (isReadOnly) return;
      setProofInitialMode(mode);
      setProofTarget({
        plan,
        title: `${course.title} (${course.completedUnits + 1}/${course.totalUnits})`,
        course,
      });
      setProofOpen(true);
    },
    [isReadOnly]
  );

  const openProofForTask = useCallback(
    (plan: GoalPlan, task: LifeTask, mode: 'focus' | 'log' = 'focus') => {
      if (isReadOnly) return;
      setProofInitialMode(mode);
      setProofTarget({ plan, title: task.title, task });
      setProofOpen(true);
    },
    [isReadOnly]
  );

  const handleStartNextFocus = (mode: 'focus' | 'log') => {
    if (!snap?.plan || isReadOnly) return;
    const ns = snap.nextStep;
    if (ns?.kind === 'milestone') {
      openProofForMilestone(snap.plan, ns.milestone, mode);
    } else if (ns?.kind === 'task') {
      openProofForTask(snap.plan, ns.task, mode);
    } else if (ns?.kind === 'learning') {
      openProofForCourse(snap.plan, ns.item, mode);
    } else {
      setProofInitialMode(mode);
      setProofTarget({ plan: snap.plan, title: snap.plan.title });
      setProofOpen(true);
    }
  };

  const handleRoadmapNodeClick = useCallback(
    (plan: GoalPlan, ms: PlanMilestone, state: RoadmapNodeState) => {
      if (isPartnerPlan && sharedPartnerEntry && !isReadOnly) {
        void toggleSharedMilestoneCloud(ms).then((ok) => {
          if (!ok) {
            toast.error('تعذر تحديث المحطة — تأكد من الاتصال بالإنترنت.');
            return;
          }
          if (state !== 'completed' && user?.id) {
            const actorName = String(
              user.user_metadata?.user_name ||
                user.user_metadata?.full_name ||
                user.email?.split('@')[0] ||
                'شريك الالتزام'
            );
            notifyPlanMilestoneCompleted({
              roomOwnerId: sharedPartnerEntry.grant.invitedByUserId,
              actorUserId: user.id,
              actorName,
              goalPlanId: plan.id,
              planTitle: plan.title,
              milestoneTitle: ms.title,
            });
          }
          void refreshSharing();
        });
        return;
      }
      setDrawerMilestoneId(ms.id);
    },
    [isPartnerPlan, sharedPartnerEntry, isReadOnly, user, refreshSharing]
  );

  const handleFinancialDeposit = (delta: number) => {
    if (!snap?.plan || !snap.finMeta) return;
    const updated = incrementPlanFinancialAmount(snap.plan.id, delta);
    if (!updated) return;
    if (updated.currentAmount >= updated.targetAmount) {
      celebrateCalmly('goal');
      toast.success(`مبارك! وصلت إلى هدف «${snap.plan.title}» بالكامل`);
    } else {
      toast.success(`تمت إضافة ${delta.toLocaleString('en-US')} ${updated.currency}`);
    }
    setMetaVersion((v) => v + 1);
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snap?.plan) return;
    const clean = draftMsTitle.trim();
    if (!clean) return;
    const nextOrder =
      snap.milestones.reduce((max, m) => Math.max(max, m.order || 0), 0) + 1;
    if (isPartnerPlan && sharedPartnerEntry) {
      const ok = await addSharedMilestoneCloud(
        sharedPartnerEntry.grant.invitedByUserId,
        snap.plan.id,
        clean,
        nextOrder
      );
      if (!ok) {
        toast.error('تعذر إضافة المحطة المشتركة — تأكد من الاتصال بالإنترنت.');
        return;
      }
      void refreshSharing();
    } else {
      await saveMilestone({
        planId: snap.plan.id,
        title: clean,
        order: nextOrder,
        isCompleted: false,
      });
    }
    toast.success(`تمت إضافة المحطة «${clean}»`);
    blurActiveElement();
    setDraftMsTitle('');
    setAddMsOpen(false);
    setDiscardMsOpen(false);
    setMetaVersion((v) => v + 1);
  };

  const handleCalendarSaveTask = useCallback(
    async (task: LifeTask) => {
      if (!planId) return;
      await saveTask({
        ...task,
        planId: task.planId ?? planId,
        sourceType: task.sourceType ?? 'plan',
        sourceId: task.sourceId ?? planId,
        updatedAt: new Date().toISOString(),
      });
      setMetaVersion((v) => v + 1);
    },
    [planId]
  );

  const handleCalendarDeleteTask = useCallback(async (taskId: string) => {
    await deleteTask(taskId);
    setMetaVersion((v) => v + 1);
  }, []);

  const { nodes, edges } = useMemo<{ nodes: FlowRoadmapNode[]; edges: Edge[] }>(() => {
    if (!snap?.plan) return { nodes: [], edges: [] };
    const plan = snap.plan;
    const listNodes: FlowRoadmapNode[] = [];
    const listEdges: Edge[] = [];
    const rowGap = 138;
    const spineX = 0;
    const rightBranchX = 320;
    const leftBranchX = -320;

    if (snap.milestones.length > 0) {
      snap.milestones.forEach((ms, idx) => {
        const state: RoadmapNodeState = ms.isCompleted
          ? 'completed'
          : idx === activeMilestoneIndex
            ? 'active'
            : 'locked';
        const nodeId = `ms_${ms.id}`;
        listNodes.push({
          id: nodeId,
          type: 'roadmap',
          position: { x: spineX, y: idx * rowGap },
          data: {
            title: ms.title,
            state,
            orderNumber: idx + 1,
            kind: 'milestone',
            subtitlePrefix: ms.targetDate ? 'الموعد:' : undefined,
            subtitleValue: ms.targetDate || undefined,
            onSelect: () => handleRoadmapNodeClick(plan, ms, state),
          },
        });

        if (idx > 0) {
          listEdges.push({
            id: `e_${snap.milestones[idx - 1].id}_${ms.id}`,
            source: `ms_${snap.milestones[idx - 1].id}`,
            sourceHandle: 'bottom',
            target: nodeId,
            targetHandle: 'top',
            type: 'straight',
            style: {
              stroke: snap.milestones[idx - 1].isCompleted
                ? PLAN_CATEGORY_THEME[plan.category].accentHex
                : 'var(--border-strong)',
              strokeWidth: 2.5,
            },
          });
        }

        const msTasks = snap.tasks.filter((t) => t.milestoneId === ms.id);
        msTasks.slice(0, 2).forEach((task, tIdx) => {
          const branchId = `task_${task.id}`;
          const tState: RoadmapNodeState = task.isCompleted
            ? 'completed'
            : state === 'active'
              ? 'active'
              : 'locked';
          const yOffset = msTasks.length > 1 ? tIdx * 88 - 22 : 6;
          listNodes.push({
            id: branchId,
            type: 'roadmap',
            position: { x: leftBranchX, y: idx * rowGap + yOffset },
            data: {
              title: task.title,
              state: tState,
              kind: 'task',
              branchSide: 'left',
              subtitlePrefix: task.actualMinutes ? 'التركيز:' : undefined,
              subtitleValue: task.actualMinutes ? `${task.actualMinutes} د` : undefined,
              onSelect: () => openProofForTask(plan, task),
            },
          });
          listEdges.push({
            id: `eb_${nodeId}_${branchId}`,
            source: nodeId,
            sourceHandle: 'side-left-out',
            target: branchId,
            targetHandle: 'branch-in-right',
            type: 'bezier',
            style: { stroke: 'var(--border-strong)', strokeWidth: 1.75, strokeDasharray: '5 5' },
          });
        });
      });

      const anchorIdx = Math.max(0, activeMilestoneIndex);
      const anchorNodeId = `ms_${snap.milestones[anchorIdx].id}`;
      const anchorY = anchorIdx * rowGap;

      snap.courses.forEach((course, cIdx) => {
        const cNodeId = `course_${course.id}`;
        const done = course.completedUnits >= course.totalUnits;
        const yOffset = snap.courses.length > 1 ? cIdx * 96 - 16 : 6;
        listNodes.push({
          id: cNodeId,
          type: 'roadmap',
          position: { x: rightBranchX, y: anchorY + yOffset },
          data: {
            title: course.title,
            state: done ? 'completed' : 'active',
            kind: 'course',
            branchSide: 'right',
            subtitleValue: `${course.completedUnits}/${course.totalUnits}`,
            onSelect: () => openProofForCourse(plan, course),
          },
        });
        listEdges.push({
          id: `ec_${anchorNodeId}_${cNodeId}`,
          source: anchorNodeId,
          sourceHandle: 'side-right-out',
          target: cNodeId,
          targetHandle: 'branch-in-left',
          type: 'bezier',
          style: { stroke: 'var(--border-strong)', strokeWidth: 1.75, strokeDasharray: '5 5' },
        });
      });
    } else if (snap.finMeta) {
      const tiers = [25, 50, 75, 100];
      const currentPct = snap.progress;
      const firstOpenTierIdx = tiers.findIndex((pct) => currentPct < pct);
      tiers.forEach((pct, idx) => {
        const state: RoadmapNodeState =
          currentPct >= pct ? 'completed' : idx === firstOpenTierIdx ? 'active' : 'locked';
        const amountAtTier = Math.round((snap.finMeta!.targetAmount * pct) / 100);
        const nodeId = `fin_${pct}`;
        listNodes.push({
          id: nodeId,
          type: 'roadmap',
          position: { x: spineX, y: idx * rowGap },
          data: {
            title: `${pct}% من الهدف المالي`,
            subtitleValue: `${amountAtTier.toLocaleString('en-US')} ${snap.finMeta!.currency}`,
            state,
            orderNumber: idx + 1,
            kind: 'milestone',
            onSelect: () => {
              if (state === 'active') handleFinancialDeposit(100);
            },
          },
        });
        if (idx > 0) {
          listEdges.push({
            id: `ef_${tiers[idx - 1]}_${pct}`,
            source: `fin_${tiers[idx - 1]}`,
            sourceHandle: 'bottom',
            target: nodeId,
            targetHandle: 'top',
            type: 'straight',
            style: {
              stroke: currentPct >= tiers[idx - 1] ? '#f59e0b' : 'var(--border-strong)',
              strokeWidth: 2.5,
            },
          });
        }
      });
    }

    return { nodes: listNodes, edges: listEdges };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, activeMilestoneIndex, handleRoadmapNodeClick, openProofForCourse, openProofForTask, metaVersion]);

  if (loading) {
    return (
      <div className="space-y-4 py-4">
        <div className="h-16 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
        <div className="h-24 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
        <div className="h-[420px] rounded-3xl border border-border-default bg-bg-surface animate-pulse" />
      </div>
    );
  }

  if (!snap?.plan) {
    return (
      <div dir="rtl" className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-8 text-center space-y-4 font-['Tajawal']">
        <h1 className="text-lg font-black text-[var(--pl-text-primary)]">الهدف غير موجود</h1>
        <button
          type="button"
          onClick={() => navigate('/plans/list')}
          className="min-h-11 px-5 rounded-xl bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-xs font-black cursor-pointer"
        >
          العودة لكل الأهداف
        </button>
      </div>
    );
  }

  const { plan, milestones, tasks, courses, targets, checkins, dayPlan, progress, nextStep, health, rhythm, elapsedPct, finMeta } = snap;
  const catTheme = PLAN_CATEGORY_THEME[plan.category];
  const openExecutionCount =
    milestones.filter((m) => !m.isCompleted).length + tasks.filter((t) => !t.isCompleted).length;

  const PRIMARY_TABS: Array<{
    key: GoalDetailTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { key: 'overview', label: 'الهدف والمقاييس', icon: <Target className="size-3.5" />, badge: targets.length },
    { key: 'execution', label: 'خارطة التنفيذ', icon: <ListChecks className="size-3.5" />, badge: openExecutionCount },
    { key: 'timeline', label: 'الجدول الزمني', icon: <GanttChartSquare className="size-3.5" /> },
  ];

  return (
    <div dir="rtl" className="w-full pb-20 space-y-4 text-right font-['Tajawal'] tracking-normal">
      {/* Sticky Goal Header */}
      <header className="sticky top-14 z-20 flex items-center justify-between gap-2 rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)]/92 px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3 shadow-[var(--pl-shadow-card)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/plans/list')}
            aria-label="العودة لكل الأهداف"
            className="min-h-10 min-w-10 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowRight className="size-4" strokeWidth={1.85} />
          </button>

          <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', catTheme.iconBg)}>
            <PlanCategoryIcon category={plan.category} className="size-5" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h1 className="text-sm sm:text-lg font-black text-[var(--pl-text-primary)] truncate m-0">
                {plan.title}
              </h1>
              <GoalHealthBadge status={health} compact />
            </div>
            <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--pl-text-muted)]">
              <span>{CATEGORY_LABELS_AR[plan.category]}</span>
              {plan.cycleLabel && (
                <>
                  <span>·</span>
                  <span>{plan.cycleLabel}</span>
                </>
              )}
              <span>·</span>
              <NumberFlow
                value={progress}
                suffix="%"
                locales="en-US"
                className="font-mono tabular-nums font-bold text-[var(--pl-text-primary)]"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {partnerInitials.length > 0 && (
            <div className="hidden sm:flex -space-x-1.5 space-x-reverse me-1">
              {partnerInitials.slice(0, 2).map((initial, idx) => (
                <span
                  key={`${plan.id}-hp-${idx}`}
                  className="size-6 rounded-full ring-2 ring-[var(--pl-bg-surface)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] text-[10px] font-bold flex items-center justify-center"
                >
                  {initial}
                </span>
              ))}
            </div>
          )}

          {isPartnerPlan && sharedPartnerEntry ? (
            <>
              <Popover open={cheerMenuOpen} onOpenChange={setCheerMenuOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    disabled={encouragedRecently}
                    className="min-h-10 px-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <HandsClapping className="size-4" weight="duotone" />
                    <span>{encouragedRecently ? 'تم التشجيع' : 'تشجيع'}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56 p-2 font-['Tajawal']">
                  <div className="mb-1.5 px-2 text-[11px] font-bold text-text-muted">
                    ابعت تشجيع لـ {sharedPartnerEntry.ownerName}
                  </div>
                  <div className="flex flex-col gap-1">
                    {CHEER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          sendCheer({
                            ownerUserId: sharedPartnerEntry.grant.invitedByUserId,
                            goalPlanId: plan.id,
                            planTitle: plan.title,
                            message: preset.message,
                          });
                          setEncouragedRecently(true);
                          setCheerMenuOpen(false);
                          window.setTimeout(() => setEncouragedRecently(false), 4000);
                        }}
                        className="min-h-9 rounded-xl px-3 text-start text-xs font-bold text-text-primary hover:bg-amber-500/12 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              {!isReadOnly &&
                (activeTab === 'overview' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTarget(null);
                      setTargetModalOpen(true);
                    }}
                    className="min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="size-4" strokeWidth={2} />
                    <span className="hidden sm:inline">مقياس جديد</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddMsOpen(true)}
                    className="min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="size-4" strokeWidth={2} />
                    <span className="hidden sm:inline">محطة جديدة</span>
                  </button>
                ))}
            </>
          ) : isReadOnly ? (
            <button
              type="button"
              disabled={encouragedRecently}
              onClick={handleSendEncouragement}
              className="min-h-10 px-3 rounded-xl bg-[var(--pl-accent-soft)] border border-[var(--pl-accent-border)] text-[var(--pl-accent)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <HandsClapping className="size-4" weight="duotone" />
              <span>{encouragedRecently ? 'تم التشجيع' : 'تشجيع'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                aria-label="مشاركة الهدف"
                className="min-h-10 min-w-10 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-accent)] flex items-center justify-center cursor-pointer"
              >
                <Share2 className="size-4" strokeWidth={1.85} />
              </button>
              <button
                type="button"
                onClick={() => setPlanModalOpen(true)}
                aria-label="تعديل الهدف"
                className="min-h-10 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <Pencil className="size-3.5" strokeWidth={1.85} />
                <span className="hidden sm:inline">تعديل</span>
              </button>
              {activeTab === 'overview' ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTarget(null);
                    setTargetModalOpen(true);
                  }}
                  className="min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="size-4" strokeWidth={2} />
                  <span className="hidden sm:inline">مقياس جديد</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddMsOpen(true)}
                  className="min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="size-4" strokeWidth={2} />
                  <span className="hidden sm:inline">محطة جديدة</span>
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Progress vs Time-Elapsed + Primary 3-Tab Switcher */}
      <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-3.5 sm:p-4 space-y-3 shadow-[var(--pl-shadow-card)]">
        {/* Progress & Weekly Rhythm Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 space-y-1.5 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[var(--pl-text-secondary)]">
                التقدم الكلي
                {elapsedPct !== null && (
                  <span className="text-[var(--pl-text-muted)] font-medium">
                    {' '}· مضى <span className="font-mono tabular-nums">{elapsedPct}%</span> من الوقت
                  </span>
                )}
              </span>
              <NumberFlow
                value={progress}
                suffix="%"
                locales="en-US"
                className="font-mono tabular-nums text-xs font-black text-[var(--pl-text-primary)]"
              />
            </div>
            <div className="relative h-2 rounded-full bg-[var(--pl-bg-subtle)] overflow-visible">
              <motion.div
                className={cn('h-full rounded-full', catTheme.progressFill)}
                initial={false}
                animate={{ width: `${progress}%` }}
                transition={{ type: 'spring', stiffness: 180, damping: 24 }}
              />
              {elapsedPct !== null && elapsedPct > 0 && elapsedPct < 100 && (
                <span
                  aria-hidden="true"
                  title={`انقضى ${elapsedPct}% من المدة`}
                  className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded-full bg-[var(--pl-text-primary)]/55"
                  style={{ insetInlineStart: `${elapsedPct}%` }}
                />
              )}
            </div>
          </div>

          {(rhythm.hasTarget || rhythm.loggedMinutes > 0) && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] px-3 py-1.5 text-[11px] font-bold text-[var(--pl-text-secondary)] shrink-0">
              <Clock className="size-3.5 text-[var(--pl-accent)]" />
              <span>إيقاع الأسبوع:</span>
              <span className="font-mono tabular-nums font-black text-[var(--pl-text-primary)]">
                {formatHoursShort(rhythm.loggedMinutes)}
                {rhythm.hasTarget ? ` / ${formatHoursShort(rhythm.targetMinutes)}` : ''} س
              </span>
            </div>
          )}
        </div>

        {/* 3 Primary Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--pl-border)]">
          <div
            role="tablist"
            aria-label="أقسام تفاصيل الهدف"
            className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] p-1 overflow-x-auto no-scrollbar max-w-full"
          >
            {PRIMARY_TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectTab(tab.key)}
                  className={cn(
                    'relative min-h-8.5 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                    active ? 'text-[var(--pl-accent)]' : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="goal-detail-primary-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[var(--pl-bg-surface)] border border-[var(--pl-border)] shadow-2xs"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span className="font-mono tabular-nums text-[10.5px] opacity-75">
                        ({tab.badge})
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {isReadOnly && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--pl-text-muted)]">
              <Lock className="size-3.5" weight="duotone" />
              <span>وضع المتابعة</span>
            </span>
          )}
        </div>
      </section>

      {/* ================= TAB 1: GOAL & METRICS ================= */}
      {activeTab === 'overview' && (
        <GoalOverviewTab
          plan={plan}
          progress={progress}
          health={health}
          rhythm={rhythm}
          targets={targets}
          checkins={checkins}
          milestones={milestones}
          tasks={tasks}
          courses={courses}
          nextStep={nextStep}
          todayStr={todayStr}
          readOnly={isReadOnly}
          onEditPlan={() => setPlanModalOpen(true)}
          onAddTarget={() => {
            setEditingTarget(null);
            setTargetModalOpen(true);
          }}
          onEditTarget={(t) => {
            setEditingTarget(t);
            setTargetModalOpen(true);
          }}
          onIncrementTarget={
            isPartnerPlan && sharedPartnerEntry && !isReadOnly
              ? async (target, delta) => {
                  const updated = await incrementSharedGoalTargetCloud(target, delta);
                  if (!updated) {
                    toast.error('تعذر تحديث المقياس المشترك — تأكد من الاتصال بالإنترنت.');
                    return;
                  }
                  const sign = delta > 0 ? `+${delta}` : String(delta);
                  toast.success(`${sign} في «${target.title}»`);
                  void refreshSharing();
                }
              : undefined
          }
          onSaveCheckin={
            isPartnerPlan && sharedPartnerEntry && !isReadOnly
              ? async ({ healthStatus, progressPercent, note }) => {
                  const saved = await saveSharedGoalCheckinCloud(
                    sharedPartnerEntry.grant.invitedByUserId,
                    {
                      planId: plan.id,
                      logDate: todayStr,
                      kind: 'checkin',
                      healthStatus,
                      progressPercent,
                      note,
                    }
                  );
                  if (!saved) {
                    toast.error('تعذر حفظ التحديث المشترك — تأكد من الاتصال بالإنترنت.');
                    return;
                  }
                  if (user?.id) {
                    const actorName = String(
                      user.user_metadata?.user_name ||
                        user.user_metadata?.full_name ||
                        user.email?.split('@')[0] ||
                        'شريك الالتزام'
                    );
                    notifyPlanCheckinAdded({
                      roomOwnerId: sharedPartnerEntry.grant.invitedByUserId,
                      actorUserId: user.id,
                      actorName,
                      goalPlanId: plan.id,
                      planTitle: plan.title,
                      note,
                    });
                  }
                  toast.success('تم تسجيل التحديث في الهدف المشترك');
                  void refreshSharing();
                }
              : undefined
          }
          onDeleteCheckin={
            isPartnerPlan && sharedPartnerEntry && !isReadOnly
              ? async (checkinId) => {
                  const ok = await deleteSharedGoalCheckinCloud(checkinId);
                  if (!ok) {
                    toast.error('تعذر حذف التحديث المشترك — تأكد من الاتصال بالإنترنت.');
                    return;
                  }
                  toast('تم حذف التحديث من الهدف المشترك');
                  void refreshSharing();
                }
              : undefined
          }
          onStartNextFocus={handleStartNextFocus}
          onOpenCourseProof={(course) => openProofForCourse(plan, course)}
          onSwitchTab={(tab) => handleSelectTab(tab)}
          onChanged={() => setMetaVersion((v) => v + 1)}
        />
      )}

      {/* ================= TAB 2: EXECUTION ROADMAP ================= */}
      {activeTab === 'execution' && (
        <div className="space-y-3.5">
          {/* Sub-view Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="طريقة عرض خارطة التنفيذ"
              className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveExecutionSubView === 'list'}
                onClick={() => setExecutionSubView('list')}
                className={cn(
                  'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  effectiveExecutionSubView === 'list'
                    ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                    : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
                )}
              >
                <List className="size-3.5" />
                <span>القائمة</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveExecutionSubView === 'board'}
                onClick={() => setExecutionSubView('board')}
                className={cn(
                  'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  effectiveExecutionSubView === 'board'
                    ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                    : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
                )}
              >
                <Columns3 className="size-3.5" />
                <span>لوحة</span>
              </button>
              {canShowRoadmap && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveExecutionSubView === 'roadmap'}
                  onClick={() => setExecutionSubView('roadmap')}
                  className={cn(
                    'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                    effectiveExecutionSubView === 'roadmap'
                      ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                      : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
                  )}
                >
                  <MapIcon className="size-3.5" />
                  <span>الخريطة البصرية</span>
                </button>
              )}
            </div>

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setAddMsOpen(true)}
                className="min-h-9 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] hover:border-[var(--pl-accent-border)] text-xs font-bold text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>إضافة محطة</span>
              </button>
            )}
          </div>

          {effectiveExecutionSubView === 'list' ? (
            <PlanListViewPanel
              plan={plan}
              milestones={milestones}
              tasks={tasks}
              courses={courses}
              activeMilestoneIndex={activeMilestoneIndex}
              dayPlan={dayPlan}
              todayStr={todayStr}
              readOnly={isReadOnly}
              onOpenMilestoneDrawer={(ms) => setDrawerMilestoneId(ms.id)}
              onOpenProofMilestone={(ms) => openProofForMilestone(plan, ms)}
              onOpenProofTask={(task) => openProofForTask(plan, task)}
              onOpenProofCourse={(course) => openProofForCourse(plan, course)}
              onChanged={() => setMetaVersion((v) => v + 1)}
            />
          ) : effectiveExecutionSubView === 'board' ? (
            <PlanBoardViewPanel
              plan={plan}
              milestones={milestones}
              tasks={tasks}
              courses={courses}
              activeMilestoneIndex={activeMilestoneIndex}
              dayPlan={dayPlan}
              todayStr={todayStr}
              readOnly={isReadOnly}
              onOpenMilestoneDrawer={(ms) => setDrawerMilestoneId(ms.id)}
              onOpenProofMilestone={(ms) => openProofForMilestone(plan, ms)}
              onOpenProofTask={(task) => openProofForTask(plan, task)}
              onOpenProofCourse={(course) => openProofForCourse(plan, course)}
              onChanged={() => setMetaVersion((v) => v + 1)}
            />
          ) : nodes.length === 0 ? (
            <div className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-8 text-center space-y-3">
              <Sparkle className="size-8 mx-auto text-[var(--pl-accent)]" weight="duotone" />
              <p className="text-sm font-black text-[var(--pl-text-primary)] m-0">
                أضف محطتين على الأقل لعرض الخريطة البصرية
              </p>
            </div>
          ) : isMobile ? (
            <div className="border-s-2 border-[var(--pl-border)] ms-4 ps-5 space-y-3 py-1">
              {milestones.length > 0
                ? milestones.map((ms, idx) => {
                    const state: RoadmapNodeState = ms.isCompleted
                      ? 'completed'
                      : idx === activeMilestoneIndex
                        ? 'active'
                        : 'locked';
                    return (
                      <div key={ms.id} className="relative">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute -start-[27px] top-4 size-3 rounded-full border-2 border-[var(--pl-bg-app)]',
                            state === 'completed'
                              ? 'bg-[var(--pl-on-track)]'
                              : state === 'active'
                                ? 'bg-[var(--pl-accent)]'
                                : 'bg-[var(--pl-border-strong)]'
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => handleRoadmapNodeClick(plan, ms, state)}
                          className={cn(
                            'w-full min-h-14 rounded-xl p-4 text-right flex items-center justify-between gap-3 cursor-pointer transition-colors',
                            state === 'completed' && 'bg-success-soft border-2 border-success-border',
                            state === 'active' && 'bg-[var(--pl-accent-soft)] border-2 border-[var(--pl-accent)]',
                            state === 'locked' && 'bg-[var(--pl-bg-surface)] border border-[var(--pl-border-strong)]'
                          )}
                        >
                          <div className="min-w-0 space-y-1">
                            <span className="block text-[11px] font-bold text-[var(--pl-text-muted)]">
                              {state === 'active' ? 'أنت هنا' : `محطة ${idx + 1}`}
                            </span>
                            <span className="block text-sm font-bold text-[var(--pl-text-primary)]">{ms.title}</span>
                          </div>
                          {state === 'completed' ? (
                            <CheckCircle className="size-5 text-[var(--pl-on-track)] shrink-0" weight="duotone" />
                          ) : state === 'locked' ? (
                            <Lock className="size-4 text-[var(--pl-text-muted)] shrink-0" weight="duotone" />
                          ) : (
                            <span className="text-[11px] font-black text-[var(--pl-accent)] shrink-0">التفاصيل</span>
                          )}
                        </button>
                      </div>
                    );
                  })
                : finMeta &&
                  [25, 50, 75, 100].map((pct) => {
                    const done = progress >= pct;
                    const amountAtTier = Math.round((finMeta.targetAmount * pct) / 100);
                    return (
                      <div key={pct} className="relative">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute -start-[27px] top-4 size-3 rounded-full border-2 border-[var(--pl-bg-app)]',
                            done ? 'bg-amber-500' : 'bg-[var(--pl-border-strong)]'
                          )}
                        />
                        <div className={cn('rounded-xl p-4 border-2 flex items-center justify-between', done ? 'bg-success-soft border-success-border' : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border-strong)]')}>
                          <span className="text-sm font-bold">{pct}% من الهدف</span>
                          <span className="font-mono tabular-nums text-xs font-bold">
                            {amountAtTier.toLocaleString('en-US')} {finMeta.currency}
                          </span>
                        </div>
                      </div>
                    );
                  })}
            </div>
          ) : (
            <div dir="ltr" className="h-[560px] w-full rounded-3xl border border-[var(--pl-border)] bg-bg-canvas overflow-hidden shadow-[var(--pl-shadow-card)]">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={NODE_TYPES}
                fitView
                fitViewOptions={{ padding: 0.28 }}
                nodesDraggable={false}
                nodesConnectable={false}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="var(--border-strong)" />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: TIMELINE (GANTT & CALENDAR) ================= */}
      {activeTab === 'timeline' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="عرض الجدول الزمني"
              className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={timelineSubView === 'gantt'}
                onClick={() => setTimelineSubView('gantt')}
                className={cn(
                  'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  timelineSubView === 'gantt'
                    ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                    : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
                )}
              >
                <GanttChartSquare className="size-3.5" />
                <span>مخطط جانت</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={timelineSubView === 'calendar'}
                onClick={() => setTimelineSubView('calendar')}
                className={cn(
                  'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  timelineSubView === 'calendar'
                    ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                    : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
                )}
              >
                <Calendar className="size-3.5" />
                <span>التقويم</span>
              </button>
            </div>
          </div>

          {timelineSubView === 'gantt' ? (
            <ClickUpGantt
              scopeKey={`plan:${plan.id}`}
              spaceId="plans"
              planId={plan.id}
              defaultGroupBy="milestone"
              readOnly={isReadOnly}
              onOpenTask={(task) => openProofForTask(plan, task)}
              onOpenMilestone={(_, ms) => setDrawerMilestoneId(ms.id)}
              onTasksChanged={() => setMetaVersion((v) => v + 1)}
              className="h-[calc(100vh-250px)] min-h-[520px]"
            />
          ) : (
            <ClickUpCalendar
              mode="space"
              spaceId="plans"
              scopeKeyOverride={`plan-cal:${plan.id}`}
              readOnly={isReadOnly}
              externalData={{ tasks }}
              onExternalSaveTask={handleCalendarSaveTask}
              onExternalDeleteTask={handleCalendarDeleteTask}
              onTasksChanged={() => setMetaVersion((v) => v + 1)}
              dir="rtl"
              className="h-[calc(100vh-250px)] min-h-[540px]"
            />
          )}
        </div>
      )}

      {/* ================= MODALS & DRAWERS ================= */}
      <MilestoneDetailDrawer
        open={Boolean(drawerMilestone)}
        onOpenChange={(open) => {
          if (!open) setDrawerMilestoneId(null);
        }}
        plan={plan}
        milestone={drawerMilestone}
        siblingMilestones={milestones}
        tasks={tasks}
        dayPlan={dayPlan}
        todayStr={todayStr}
        readOnly={isReadOnly}
        onStartFocus={(ms) => openProofForMilestone(plan, ms, 'focus')}
        onStartTaskFocus={(task) => openProofForTask(plan, task, 'focus')}
        onChanged={() => setMetaVersion((v) => v + 1)}
      />

      <GoalTargetModal
        open={targetModalOpen}
        onOpenChange={(open) => {
          setTargetModalOpen(open);
          if (!open) setEditingTarget(null);
        }}
        planId={plan.id}
        planTitle={plan.title}
        initialTarget={editingTarget}
        sharedMode={isPartnerPlan}
        onCustomSave={
          isPartnerPlan && sharedPartnerEntry && !isReadOnly
            ? async (input) => {
                const saved = await saveSharedGoalTargetCloud(
                  sharedPartnerEntry.grant.invitedByUserId,
                  input
                );
                if (!saved) {
                  toast.error('تعذر حفظ المقياس المشترك — تأكد من الاتصال بالإنترنت.');
                  return false;
                }
                void refreshSharing();
                return true;
              }
            : undefined
        }
        onCustomDelete={
          isPartnerPlan && sharedPartnerEntry && !isReadOnly
            ? async (targetId) => {
                const ok = await deleteSharedGoalTargetCloud(targetId);
                if (!ok) {
                  toast.error('تعذر حذف المقياس المشترك — تأكد من الاتصال بالإنترنت.');
                  return false;
                }
                void refreshSharing();
                return true;
              }
            : undefined
        }
        onSaved={() => setMetaVersion((v) => v + 1)}
      />

      <ProofOfWorkSheet
        open={proofOpen}
        onOpenChange={setProofOpen}
        target={proofTarget}
        lowEnergyMode={lowEnergyMode}
        todayStr={todayStr}
        initialMode={proofInitialMode}
        onCompleted={() => setMetaVersion((v) => v + 1)}
      />

      <ResponsiveOverlay
        open={addMsOpen}
        onOpenChange={(next) => {
          if (!next) {
            if (draftMsTitle.trim()) setDiscardMsOpen(true);
            else {
              blurActiveElement();
              setAddMsOpen(false);
            }
          }
        }}
        kind="form"
        title="إضافة محطة جديدة"
        description={`ضمن هدف «${plan.title}»`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                if (draftMsTitle.trim()) setDiscardMsOpen(true);
                else {
                  blurActiveElement();
                  setAddMsOpen(false);
                }
              }}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="add-milestone-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ المحطة
            </button>
          </div>
        }
      >
        <form
          id="add-milestone-form"
          onSubmit={(e) => void handleCreateMilestone(e)}
          className="flex flex-col gap-4 [&>*]:shrink-0 text-right font-['Tajawal']"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-text-secondary">عنوان المحطة</label>
            <input
              type="text"
              autoFocus
              required
              value={draftMsTitle}
              onChange={(e) => setDraftMsTitle(e.target.value)}
              placeholder="مثال: كتابة Tasks API Controller..."
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardMsOpen}
        tone="warning"
        title="تجاهل المحطة الجديدة؟"
        description="لديك عنوان لم يتم حفظه بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={() => {
          blurActiveElement();
          setDraftMsTitle('');
          setDiscardMsOpen(false);
          setAddMsOpen(false);
        }}
        onCancel={() => setDiscardMsOpen(false)}
      />

      <PlanModal
        isOpen={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        initialPlan={plan}
        onPlanSaved={() => setMetaVersion((v) => v + 1)}
      />

      <QuickShareModal
        open={shareModalOpen}
        onOpenChange={setShareModalOpen}
        goalPlanId={plan.id}
        goalPlanTitle={plan.title}
        onChanged={() => {
          setMetaVersion((v) => v + 1);
          void refreshSharing();
        }}
      />
    </div>
  );
};
