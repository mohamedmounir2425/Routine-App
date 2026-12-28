import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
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
import { ArrowRight, Columns3, GanttChartSquare, List, Map as MapIcon, Pencil, Plus, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import {
  calculatePlanProgress,
  saveMilestone,
  toggleMilestoneCompletion,
} from '../../../db/goalPlanQueries';
import {
  PLAN_META_CHANGED_EVENT,
  getPlanDetailViewMode,
  getPlanFinancialMeta,
  incrementPlanFinancialAmount,
  isLowEnergyModeToday,
  setPlanDetailViewMode,
  type PlanDetailViewMode,
  type PlanFinancialMeta,
} from '../../../db/planMetaStore';
import type { ShareGrant } from '../../../db/sharing/shareModel';
import { listPlanShareGrants } from '../../../db/sharing/shareRepository';
import { sendPlanEncouragement } from '../../../db/sharing/collabNotificationService';
import { usePlansSharing } from '../sharing/PlansSharingContext';
import {
  CHEER_PRESETS,
  addSharedMilestoneCloud,
  notifyPlanMilestoneCompleted,
  toggleSharedMilestoneCloud,
} from '../sharing/plansSharingService';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import type { GoalPlan, LearningItem, LifeTask, PlanMilestone } from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { QuickShareModal } from '../../../components/sharing/QuickShareModal';
import { useAuth } from '../../../context/AuthContext';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { getLocalDateString } from '../../../utils/dateUtils';
import { celebrateCalmly } from '../../../utils/celebrate';
import { sounds } from '../../../utils/audio';
import { cn } from '../../../lib/utils';
import { CATEGORY_LABELS_AR } from '../planCockpitEngine';
import { PLAN_CATEGORY_THEME } from '../planCategoryTheme';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';
import { PlanModal } from '../list/PlanModal';
import { ProofOfWorkSheet, type ProofOfWorkTarget } from './ProofOfWorkSheet';
import { PlanBoardViewPanel, PlanListViewPanel } from './PlanListBoardViews';
import { ClickUpGantt } from '../../../components/gantt/ClickUpGantt';

type RoadmapNodeState = 'completed' | 'active' | 'locked';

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
      {/* Explicit Handles: vertical spine vs horizontal branches (no bottom-to-side wrapping) */}
      {!isBranch && (
        <>
          <Handle
            id="top"
            type="target"
            position={Position.Top}
            className="!size-2 !bg-border-strong !border-0"
          />
          <Handle
            id="bottom"
            type="source"
            position={Position.Bottom}
            className="!size-2 !bg-border-strong !border-0"
          />
          <Handle
            id="side-right-out"
            type="source"
            position={Position.Right}
            className="!size-2 !bg-border-strong !border-0"
          />
          <Handle
            id="side-left-out"
            type="source"
            position={Position.Left}
            className="!size-2 !bg-border-strong !border-0"
          />
        </>
      )}

      {isRightBranch && (
        <Handle
          id="branch-in-left"
          type="target"
          position={Position.Left}
          className="!size-2 !bg-border-strong !border-0"
        />
      )}

      {isLeftBranch && (
        <Handle
          id="branch-in-right"
          type="target"
          position={Position.Right}
          className="!size-2 !bg-border-strong !border-0"
        />
      )}

      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-normal">
            {data.kind === 'course' && (
              <span className="inline-flex items-center gap-1 text-info-text font-['Tajawal'] tracking-normal">
                <GraduationCap className="size-3.5 shrink-0" weight="duotone" />
                <span>دورة مرتبطة</span>
              </span>
            )}
            {data.kind === 'task' && (
              <span className="text-text-muted font-['Tajawal'] tracking-normal">مهمة مرتبطة</span>
            )}
            {data.kind === 'milestone' && (
              isActive ? (
                <span className="inline-flex items-center rounded-md bg-space-primary px-2 py-0.5 text-[11px] font-bold text-space-primary-fg font-['Tajawal'] tracking-normal">
                  أنت هنا
                </span>
              ) : (
                <span className="text-text-muted font-['Tajawal'] tracking-normal">
                  محطة{' '}
                  <span className="font-mono tabular-nums">{data.orderNumber ?? ''}</span>
                </span>
              )
            )}
          </div>

          <p className="text-xs sm:text-sm font-bold leading-snug line-clamp-2 m-0 text-text-primary font-['Tajawal'] tracking-normal">
            {data.title}
          </p>

          {(data.subtitlePrefix || data.subtitleValue) && (
            <p className="text-[11px] font-medium text-text-muted m-0 font-['Tajawal'] tracking-normal">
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
  shareGrants: ShareGrant[];
  progress: number;
  finMeta: PlanFinancialMeta | null;
}

const VIEW_SWITCH_OPTIONS: Array<{
  key: PlanDetailViewMode;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: 'roadmap', label: 'الخريطة', icon: <MapIcon className="size-3.5" strokeWidth={1.75} /> },
  { key: 'list', label: 'القائمة', icon: <List className="size-3.5" strokeWidth={1.75} /> },
  { key: 'board', label: 'لوحة', icon: <Columns3 className="size-3.5" strokeWidth={1.75} /> },
  { key: 'gantt', label: 'الجدول الزمني', icon: <GanttChartSquare className="size-3.5" strokeWidth={1.75} /> },
];

export const PlanRoadmapView: React.FC = () => {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest';

  const [snap, setSnap] = useState<RoadmapSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [metaVersion, setMetaVersion] = useState(0);
  const [lowEnergyMode, setLowEnergyMode] = useState<boolean>(() => isLowEnergyModeToday(todayStr));
  const [viewMode, setViewMode] = useState<PlanDetailViewMode>(() => getPlanDetailViewMode());

  const [proofTarget, setProofTarget] = useState<ProofOfWorkTarget | null>(null);
  const [proofOpen, setProofOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [addMsOpen, setAddMsOpen] = useState(false);
  const [draftMsTitle, setDraftMsTitle] = useState('');
  const [discardMsOpen, setDiscardMsOpen] = useState(false);
  const [floatingDeposit, setFloatingDeposit] = useState<{ text: string; key: number } | null>(null);
  const [encouragedRecently, setEncouragedRecently] = useState(false);
  const [cheerMenuOpen, setCheerMenuOpen] = useState(false);
  const { getSharedPartnerPlan, sendCheer, refresh: refreshSharing } = usePlansSharing();
  const sharedPartnerEntry = planId ? getSharedPartnerPlan(planId) : null;

  const loadRoadmap = useCallback(async (): Promise<RoadmapSnapshot> => {
    if (!planId) {
      return {
        plan: null,
        milestones: [],
        tasks: [],
        courses: [],
        shareGrants: [],
        progress: 0,
        finMeta: null,
      };
    }
    const [plan, milestones, tasks, allCourses, allGrants, progress] = await Promise.all([
      db.plans.get(planId),
      db.planMilestones.where('planId').equals(planId).sortBy('order'),
      db.tasks.where('planId').equals(planId).toArray(),
      db.learningItems.where('goalPlanId').equals(planId).toArray(),
      listPlanShareGrants(planId, db),
      calculatePlanProgress(planId),
    ]);
    if (!plan && sharedPartnerEntry) {
      return {
        plan: sharedPartnerEntry.plan,
        milestones: sharedPartnerEntry.milestones,
        tasks: sharedPartnerEntry.tasks.filter((t) => !t.isRecurring),
        courses: [],
        shareGrants: [sharedPartnerEntry.grant],
        progress: sharedPartnerEntry.progress,
        finMeta: null,
      };
    }
    return {
      plan: plan ?? null,
      milestones,
      tasks: tasks.filter((t) => !t.isRecurring),
      courses: allCourses.filter((c) => c.status !== 'archived'),
      shareGrants: allGrants.filter((g) => g.status === 'accepted' || g.status === 'pending'),
      progress,
      finMeta: getPlanFinancialMeta(planId),
    };
  }, [planId, sharedPartnerEntry]);

  useEffect(() => {
    const sub = liveQuery(() => loadRoadmap()).subscribe({
      next: (nextSnap) => {
        setSnap(nextSnap);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load plan roadmap:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadRoadmap]);

  useEffect(() => {
    const onMeta = () => {
      setLowEnergyMode(isLowEnergyModeToday(todayStr));
      setViewMode(getPlanDetailViewMode());
      setMetaVersion((v) => v + 1);
      void loadRoadmap().then((nextSnap) => setSnap(nextSnap));
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
  }, [loadRoadmap, todayStr]);

  const activeMilestoneIndex = useMemo(() => {
    if (!snap) return -1;
    return snap.milestones.findIndex((m) => !m.isCompleted);
  }, [snap]);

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

  const handleViewChange = (nextMode: PlanDetailViewMode) => {
    setViewMode(nextMode);
    setPlanDetailViewMode(nextMode);
  };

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
    (plan: GoalPlan, ms: PlanMilestone) => {
      if (isReadOnly) return;
      setProofTarget({ plan, title: ms.title, milestone: ms });
      setProofOpen(true);
    },
    [isReadOnly]
  );

  const openProofForCourse = useCallback(
    (plan: GoalPlan, course: LearningItem) => {
      if (isReadOnly) return;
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
    (plan: GoalPlan, task: LifeTask) => {
      if (isReadOnly) return;
      setProofTarget({ plan, title: task.title, task });
      setProofOpen(true);
    },
    [isReadOnly]
  );

  const handleMilestoneClick = useCallback(
    (plan: GoalPlan, ms: PlanMilestone, state: RoadmapNodeState) => {
      if (isReadOnly) return;
      if (isPartnerPlan && sharedPartnerEntry) {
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
          toast.success(
            state === 'completed' ? `أُعيد فتح «${ms.title}»` : `تم إنجاز «${ms.title}»`
          );
          void refreshSharing();
        });
        return;
      }
      if (state === 'completed') {
        void toggleMilestoneCompletion(ms.id);
        toast(`تم إعادة فتح المحطة «${ms.title}»`, {
          action: {
            label: 'تراجع',
            onClick: () => {
              void toggleMilestoneCompletion(ms.id);
            },
          },
        });
        return;
      }
      openProofForMilestone(plan, ms);
    },
    [isReadOnly, isPartnerPlan, sharedPartnerEntry, user, refreshSharing, openProofForMilestone]
  );

  const handleFinancialDeposit = (delta: number) => {
    if (!snap?.plan || !snap.finMeta) return;
    const updated = incrementPlanFinancialAmount(snap.plan.id, delta);
    if (!updated) return;
    setFloatingDeposit({ text: `+${delta.toLocaleString('en-US')} ${updated.currency}`, key: Date.now() });
    window.setTimeout(() => setFloatingDeposit(null), 850);
    if (updated.currentAmount >= updated.targetAmount) {
      celebrateCalmly('goal');
      toast.success(`مبارك! وصلت إلى هدف «${snap.plan.title}» بالكامل`);
    } else {
      toast.success(`تمت إضافة ${delta.toLocaleString('en-US')} ${updated.currency}`);
    }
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
  };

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
            onSelect: () => handleMilestoneClick(plan, ms, state),
          },
        });

        // Main vertical spine: strictly straight solid line from bottom -> top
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

        // Branch tasks linked directly to this milestone on the LEFT (x = -320)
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
            style: {
              stroke: 'var(--border-strong)',
              strokeWidth: 1.75,
              strokeDasharray: '5 5',
            },
          });
        });
      });

      // Linked LearningItem courses branch cleanly on the RIGHT (x = +320)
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
          style: {
            stroke: 'var(--border-strong)',
            strokeWidth: 1.75,
            strokeDasharray: '5 5',
          },
        });
      });
    } else if (snap.finMeta) {
      // Financial milestone track (25 / 50 / 75 / 100%)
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
    // metaVersion forces financial milestone refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, activeMilestoneIndex, handleMilestoneClick, openProofForCourse, openProofForTask, metaVersion]);

  if (loading) {
    return (
      <div className="space-y-4 py-6">
        <div className="h-16 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
        <div className="h-[460px] rounded-3xl border border-border-default bg-bg-surface animate-pulse" />
      </div>
    );
  }

  if (!snap?.plan) {
    return (
      <div dir="rtl" className="rounded-3xl border border-border-default bg-bg-surface p-8 text-center space-y-4 font-['Tajawal']">
        <h1 className="text-lg font-black text-text-primary">الخطة غير موجودة</h1>
        <button
          type="button"
          onClick={() => navigate('/plans')}
          className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
        >
          العودة لبوصلة التركيز
        </button>
      </div>
    );
  }

  const { plan, milestones, tasks, courses, progress, finMeta } = snap;
  const catTheme = PLAN_CATEGORY_THEME[plan.category];

  return (
    <div dir="rtl" className="w-full pb-20 space-y-4 text-right font-['Tajawal'] tracking-normal">
      {/* Sticky Single-Row Roadmap Topbar */}
      <header className="sticky top-0 z-[var(--z-sticky)] -mx-4 sm:-mx-6 lg:-mx-8 flex items-center justify-between gap-2 border-b border-border-default bg-bg-surface/92 px-3.5 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/plans')}
            aria-label="العودة لبوصلة التركيز"
            className="min-h-11 min-w-11 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowRight className="size-4" strokeWidth={1.75} />
          </button>

          <div
            className={cn(
              'size-9 rounded-xl flex items-center justify-center shrink-0',
              catTheme.iconBg
            )}
          >
            <PlanCategoryIcon category={plan.category} className="size-5" />
          </div>

          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black text-text-primary truncate tracking-normal">
              {plan.title}
            </h1>
            <div className="flex items-center gap-2 text-[11px] font-medium text-text-muted">
              <span>{CATEGORY_LABELS_AR[plan.category]}</span>
              <span>·</span>
              <NumberFlow
                value={progress}
                suffix="%"
                locales="en-US"
                className="font-mono tabular-nums font-bold text-text-primary"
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

          {isPartnerPlan && sharedPartnerEntry ? (
            <Popover open={cheerMenuOpen} onOpenChange={setCheerMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  disabled={encouragedRecently}
                  className="min-h-11 px-3.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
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
                      className="min-h-9 rounded-xl px-3 text-start text-xs font-bold text-text-primary hover:bg-amber-500/12 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          ) : isReadOnly ? (
            <button
              type="button"
              disabled={encouragedRecently}
              onClick={handleSendEncouragement}
              className="min-h-11 px-3.5 rounded-xl bg-space-soft border border-space-border text-space-text hover:bg-space-primary hover:text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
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
                className="min-h-11 min-w-11 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-space-text hover:border-space-border flex items-center justify-center cursor-pointer transition-colors"
              >
                <Share2 className="size-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setPlanModalOpen(true)}
                aria-label="تعديل الخطة"
                className="min-h-11 px-3 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <Pencil className="size-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">تعديل</span>
              </button>
              <button
                type="button"
                onClick={() => setAddMsOpen(true)}
                className="min-h-11 px-3.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="size-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">محطة جديدة</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Progress, Financial Quick Deposit Strip & View Switcher */}
      <section className="rounded-2xl border border-border-default bg-bg-surface p-4 space-y-3 shadow-[var(--shadow-card)] overflow-hidden shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Compact Animated View Switcher */}
          <div
            role="tablist"
            aria-label="طريقة عرض تفاصيل الخطة"
            className="inline-flex items-center gap-0.5 rounded-xl border border-border-default bg-bg-subtle p-1"
          >
            {VIEW_SWITCH_OPTIONS.map((opt) => {
              const active = viewMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleViewChange(opt.key)}
                  className={cn(
                    'relative min-h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                    active ? 'text-space-text' : 'text-text-muted hover:text-text-primary'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="plan-detail-view-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-bg-surface border border-border-default shadow-2xs"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {opt.icon}
                    <span>{opt.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {isReadOnly && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-text-muted">
              <Lock className="size-3.5" weight="duotone" />
              <span>وضع المتابعة — يمكنك تشجيع صاحب الهدف</span>
            </span>
          )}
        </div>

        {plan.description && (
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed">{plan.description}</p>
        )}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 rounded-full bg-bg-subtle overflow-hidden">
            <motion.div
              className={cn('h-full rounded-full', catTheme.progressFill)}
              initial={false}
              animate={{ width: `${progress}%` }}
              transition={{ type: 'spring', stiffness: 180, damping: 24 }}
            />
          </div>
          <NumberFlow
            value={progress}
            suffix="%"
            locales="en-US"
            className="font-mono tabular-nums text-xs font-black text-text-primary shrink-0"
          />
        </div>

        {finMeta && (
          <div className="relative flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
            <span className="font-mono tabular-nums text-xs font-bold text-text-secondary">
              <NumberFlow value={finMeta.currentAmount} locales="en-US" /> /{' '}
              {finMeta.targetAmount.toLocaleString('en-US')} {finMeta.currency}
            </span>

            {!isReadOnly && (
              <div className="relative flex items-center gap-1.5">
                <AnimatePresence>
                  {floatingDeposit && (
                    <motion.span
                      key={floatingDeposit.key}
                      initial={{ opacity: 1, y: 0 }}
                      animate={{ opacity: 0, y: -26 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.7 }}
                      className="pointer-events-none absolute -top-6 left-2 text-xs font-black font-mono tabular-nums text-amber-600 dark:text-amber-400"
                    >
                      {floatingDeposit.text}
                    </motion.span>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  onClick={() => handleFinancialDeposit(100)}
                  className="h-9 px-3 rounded-lg bg-bg-subtle hover:bg-space-soft hover:text-space-text text-text-primary text-xs font-bold font-mono tabular-nums cursor-pointer"
                >
                  +100
                </button>
                <button
                  type="button"
                  onClick={() => handleFinancialDeposit(500)}
                  className="h-9 px-3 rounded-lg bg-bg-subtle hover:bg-space-soft hover:text-space-text text-text-primary text-xs font-bold font-mono tabular-nums cursor-pointer"
                >
                  +500
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Active View: Roadmap | List | Board | Gantt */}
      {viewMode === 'gantt' ? (
        <ClickUpGantt
          scopeKey={`plan:${plan.id}`}
          spaceId="plans"
          planId={plan.id}
          defaultGroupBy="milestone"
          readOnly={isReadOnly}
          onOpenTask={(task) => openProofForTask(plan, task)}
          onTasksChanged={() => void loadRoadmap().then((nextSnap) => setSnap(nextSnap))}
          className="h-[calc(100vh-220px)] min-h-[520px]"
        />
      ) : viewMode === 'list' ? (
        <PlanListViewPanel
          plan={plan}
          milestones={milestones}
          tasks={tasks}
          courses={courses}
          activeMilestoneIndex={activeMilestoneIndex}
          readOnly={isReadOnly}
          onOpenProofMilestone={(ms) => openProofForMilestone(plan, ms)}
          onOpenProofTask={(task) => openProofForTask(plan, task)}
          onOpenProofCourse={(course) => openProofForCourse(plan, course)}
          onChanged={() => void loadRoadmap().then((nextSnap) => setSnap(nextSnap))}
        />
      ) : viewMode === 'board' ? (
        <PlanBoardViewPanel
          plan={plan}
          milestones={milestones}
          tasks={tasks}
          courses={courses}
          activeMilestoneIndex={activeMilestoneIndex}
          readOnly={isReadOnly}
          onOpenProofMilestone={(ms) => openProofForMilestone(plan, ms)}
          onOpenProofTask={(task) => openProofForTask(plan, task)}
          onOpenProofCourse={(course) => openProofForCourse(plan, course)}
          onChanged={() => void loadRoadmap().then((nextSnap) => setSnap(nextSnap))}
        />
      ) : nodes.length === 0 ? (
        <div className="rounded-3xl border border-border-default bg-bg-surface p-8 text-center space-y-3 shadow-[var(--shadow-card)]">
          <Sparkle className="size-8 mx-auto text-space-text" weight="duotone" />
          <h2 className="text-base font-black text-text-primary">خريطتك جاهزة لبناء أول محطة</h2>
          <p className="text-xs text-text-muted max-w-sm mx-auto leading-relaxed">
            أضف مراحل واضحة مرتبة لتحويل هذا الهدف إلى مسار بصري سهل المتابعة.
          </p>
          <button
            type="button"
            onClick={() => setAddMsOpen(true)}
            className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="size-4" strokeWidth={1.75} />
            <span>إضافة أول محطة</span>
          </button>
        </div>
      ) : isMobile ? (
        /* Mobile Vertical Timeline (High-contrast rounded-xl states) */
        <div className="border-s-2 border-border-default ms-4 ps-5 space-y-3 py-1">
          {milestones.length > 0
            ? milestones.map((ms, idx) => {
                const state: RoadmapNodeState = ms.isCompleted
                  ? 'completed'
                  : idx === activeMilestoneIndex
                    ? 'active'
                    : 'locked';
                const msTasks = tasks.filter((t) => t.milestoneId === ms.id);
                return (
                  <div key={ms.id} className="relative space-y-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute -start-[27px] top-4 size-3 rounded-full border-2 border-bg-canvas',
                        state === 'completed'
                          ? 'bg-success-base'
                          : state === 'active'
                            ? 'bg-space-primary'
                            : 'bg-border-strong'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => handleMilestoneClick(plan, ms, state)}
                      className={cn(
                        'w-full min-h-14 rounded-xl p-4 text-right flex items-center justify-between gap-3 cursor-pointer transition-colors tracking-normal',
                        state === 'completed' &&
                          'bg-success-soft border-2 border-success-border text-text-primary',
                        state === 'active' &&
                          'bg-space-soft border-2 border-space-primary text-text-primary shadow-[var(--shadow-card)]',
                        state === 'locked' &&
                          'bg-bg-surface border border-border-strong text-text-primary'
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        {state === 'active' ? (
                          <span className="inline-flex items-center rounded-md bg-space-primary px-2 py-0.5 text-[10px] font-bold text-space-primary-fg">
                            أنت هنا
                          </span>
                        ) : (
                          <span className="block text-[11px] font-bold text-text-muted">
                            محطة <span className="font-mono tabular-nums">{idx + 1}</span>
                          </span>
                        )}
                        <span className="block text-sm font-bold leading-snug text-text-primary">
                          {ms.title}
                        </span>
                      </div>
                      {state === 'completed' ? (
                        <CheckCircle className="size-5 text-success-text shrink-0" weight="duotone" />
                      ) : state === 'locked' ? (
                        <Lock className="size-4 text-text-muted shrink-0" weight="duotone" />
                      ) : (
                        <span className="text-[11px] font-black text-space-text shrink-0">
                          إثبات
                        </span>
                      )}
                    </button>

                    {msTasks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 ps-1">
                        {msTasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => openProofForTask(plan, t)}
                            className="min-h-8 px-2.5 rounded-lg border border-border-strong bg-bg-surface text-[11px] font-medium text-text-primary cursor-pointer"
                          >
                            {t.title}
                          </button>
                        ))}
                      </div>
                    )}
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
                        'absolute -start-[27px] top-4 size-3 rounded-full border-2 border-bg-canvas',
                        done ? 'bg-amber-500' : 'bg-border-strong'
                      )}
                    />
                    <div
                      className={cn(
                        'rounded-xl p-4 border-2 flex items-center justify-between text-text-primary',
                        done
                          ? 'bg-success-soft border-success-border'
                          : 'bg-bg-surface border-border-strong'
                      )}
                    >
                      <span className="text-sm font-bold">{pct}% من الهدف</span>
                      <span className="font-mono tabular-nums text-xs font-bold">
                        {amountAtTier.toLocaleString('en-US')} {finMeta.currency}
                      </span>
                    </div>
                  </div>
                );
              })}

          {courses.length > 0 && (
            <div className="pt-2 space-y-2">
              <span className="text-[11px] font-bold text-text-muted block">الدورات المرتبطة</span>
              {courses.map((course) => (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => openProofForCourse(plan, course)}
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-xl border-2 border-info-border bg-info-soft/70 flex items-center justify-between gap-2 text-right cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <GraduationCap className="size-4 text-info-text shrink-0" weight="duotone" />
                    <span className="text-xs font-bold text-text-primary truncate">
                      {course.title}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-text-secondary shrink-0">
                    {course.completedUnits}/{course.totalUnits}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Desktop Interactive Node Graph (@xyflow/react) */
        <div
          dir="ltr"
          className="h-[560px] w-full rounded-3xl border border-border-default bg-bg-canvas overflow-hidden shadow-[var(--shadow-card)]"
        >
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
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1.2}
              color="var(--border-strong)"
            />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      )}

      {/* Proof of Work Sheet */}
      <ProofOfWorkSheet
        open={proofOpen}
        onOpenChange={setProofOpen}
        target={proofTarget}
        lowEnergyMode={lowEnergyMode}
        todayStr={todayStr}
        onCompleted={() => void loadRoadmap().then((nextSnap) => setSnap(nextSnap))}
      />

      {/* Add Milestone Form */}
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
        description={`ضمن خطة «${plan.title}»`}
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
        onPlanSaved={() => void loadRoadmap().then((nextSnap) => setSnap(nextSnap))}
      />

      <QuickShareModal
        open={shareModalOpen}
        onOpenChange={setShareModalOpen}
        goalPlanId={plan.id}
        goalPlanTitle={plan.title}
        onChanged={() => {
          void loadRoadmap().then((nextSnap) => setSnap(nextSnap));
          void refreshSharing();
        }}
      />
    </div>
  );
};
