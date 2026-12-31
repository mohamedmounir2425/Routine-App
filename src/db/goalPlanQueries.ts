import { db } from './database';
import { GoalPlan, PlanMilestone, LifeTask, LearningItem } from '../types';
import { deletePlanFinancialMeta, getPlanFinancialMeta, type PlanFinancialMeta } from './planMetaStore';
import { resolveTargetLiveProgress } from './goalCrossSpaceBridge';
import { updateLearningItem } from './learningQueries';
import { saveTask } from './taskQueries';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { 
  syncSinglePlan, 
  syncSinglePlanDelete, 
  syncSingleMilestone, 
  syncSingleMilestoneDelete,
  syncSingleGoalTargetDelete,
  syncSingleGoalCheckinDelete,
  syncSingleFinanceVault,
  syncSingleFinanceWishlist,
} from './syncEngine';

export type PlanNextStep =
  | { kind: 'financial'; meta: PlanFinancialMeta }
  | { kind: 'milestone'; milestone: PlanMilestone }
  | { kind: 'task'; task: LifeTask }
  | { kind: 'learning'; item: LearningItem }
  | null;

/**
 * Deterministically calculate a plan's progress percentage:
 * - Combines GoalTargets (resolved live across spaces), Milestones, and non-archived LearningItems
 *   that are not already tracked by a linked_learning GoalTarget.
 * - Falls back to legacy planMetaStore financial metadata only when no currency GoalTarget exists.
 * - Falls back to direct linked task completion percentage if none of the above exist.
 */
export async function calculatePlanProgress(planId: string): Promise<number> {
  try {
    const [goalTargets, milestones, linkedTasks, allLinkedLearning] = await Promise.all([
      db.goalTargets.where('planId').equals(planId).toArray(),
      db.planMilestones.where('planId').equals(planId).sortBy('order'),
      db.tasks.where('planId').equals(planId).toArray(),
      db.learningItems.where('goalPlanId').equals(planId).toArray(),
    ]);
    const linkedLearning = allLinkedLearning.filter((item) => item.status !== 'archived');

    const hasCurrencyTarget = goalTargets.some((t) => t.kind === 'currency');
    const trackedLearningIds = new Set(
      goalTargets
        .filter((t) => t.kind === 'linked_learning' && Boolean(t.linkedLearningId))
        .map((t) => t.linkedLearningId as string)
    );
    const untrackedLearning = linkedLearning.filter((item) => !trackedLearningIds.has(item.id));

    if (!hasCurrencyTarget) {
      const finMeta = getPlanFinancialMeta(planId);
      if (finMeta && finMeta.targetAmount > 0 && goalTargets.length === 0) {
        return Math.min(100, Math.max(0, Math.round((finMeta.currentAmount / finMeta.targetAmount) * 100)));
      }
    }

    const totalSegments = goalTargets.length + milestones.length + untrackedLearning.length;
    if (totalSegments > 0) {
      let totalScore = 0;

      if (goalTargets.length > 0) {
        const resolved = await Promise.all(goalTargets.map((t) => resolveTargetLiveProgress(t)));
        for (const r of resolved) {
          totalScore += Math.min(1, Math.max(0, r.percent / 100));
        }
      }

      for (const m of milestones) {
        if (m.isCompleted) {
          totalScore += 1.0;
        } else {
          const milestoneTasks = linkedTasks.filter((t) => t.milestoneId === m.id);
          if (milestoneTasks.length > 0) {
            const completedCount = milestoneTasks.filter((t) => t.isCompleted).length;
            totalScore += completedCount / milestoneTasks.length;
          }
        }
      }

      for (const item of untrackedLearning) {
        totalScore += Math.min(1, Math.max(0, item.completedUnits / Math.max(1, item.totalUnits)));
      }

      return Math.min(100, Math.max(0, Math.round((totalScore / totalSegments) * 100)));
    }

    if (linkedTasks.length > 0) {
      const completedTasks = linkedTasks.filter((t) => t.isCompleted).length;
      return Math.min(100, Math.max(0, Math.round((completedTasks / linkedTasks.length) * 100)));
    }

    return 0;
  } catch (error) {
    console.error(`Failed to calculate progress for plan ${planId}:`, error);
    return 0;
  }
}

/**
 * Returns the single actionable "Next Step" for a plan on the Calm Focus Board.
 */
export async function getPlanNextStep(planId: string): Promise<PlanNextStep> {
  const [goalTargets, milestones, tasks, learning] = await Promise.all([
    db.goalTargets.where('planId').equals(planId).toArray(),
    db.planMilestones.where('planId').equals(planId).sortBy('order'),
    db.tasks.where('planId').equals(planId).toArray(),
    db.learningItems.where('goalPlanId').equals(planId).toArray(),
  ]);

  const currencyTarget = goalTargets.find((t) => t.kind === 'currency' && t.targetValue > 0);
  if (currencyTarget) {
    const resolved = await resolveTargetLiveProgress(currencyTarget);
    return {
      kind: 'financial',
      meta: {
        targetAmount: resolved.target,
        currentAmount: resolved.current,
        currency: currencyTarget.currency || 'ج.م',
        updatedAt: currencyTarget.updatedAt,
      },
    };
  }

  const finMeta = getPlanFinancialMeta(planId);
  if (finMeta && finMeta.targetAmount > 0) {
    return { kind: 'financial', meta: finMeta };
  }

  const nextMilestone = milestones.find((m) => !m.isCompleted);
  if (nextMilestone) return { kind: 'milestone', milestone: nextMilestone };

  const nextTask = tasks.find((t) => !t.isCompleted && !t.isRecurring);
  if (nextTask) return { kind: 'task', task: nextTask };

  const nextCourse = learning.find(
    (item) => item.status === 'active' && item.completedUnits < item.totalUnits
  );
  if (nextCourse) return { kind: 'learning', item: nextCourse };

  return null;
}

/**
 * Create a new goal plan and optionally its initial milestones.
 */
export async function createPlan(
  planData: Omit<GoalPlan, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  initialMilestones?: Array<Omit<PlanMilestone, 'id' | 'planId' | 'isCompleted'> & { id?: string; isCompleted?: boolean }>
): Promise<GoalPlan> {
  const planId = planData.id || `plan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();

  const plan: GoalPlan = {
    ...planData,
    id: planId,
    status: planData.status || 'active',
    createdAt: now,
    updatedAt: now,
  };

  try {
    await db.plans.put(plan);

    if (initialMilestones && initialMilestones.length > 0) {
      const milestonesToInsert: PlanMilestone[] = initialMilestones.map((m, idx) => ({
        ...m,
        id: m.id || `ms_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        planId,
        order: m.order !== undefined ? m.order : idx,
        isCompleted: m.isCompleted ?? false,
      }));

      await db.planMilestones.bulkPut(milestonesToInsert);

      if (isSupabaseConfigured()) {
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session?.user) {
            syncSinglePlan(session.user.id, plan);
            milestonesToInsert.forEach((ms) => syncSingleMilestone(session.user.id, ms));
          }
        });
      }
    } else if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSinglePlan(session.user.id, plan);
        }
      });
    }

    return plan;
  } catch (error) {
    console.error('Failed to create plan:', error);
    return plan;
  }
}

/**
 * Update a plan's metadata.
 */
export async function updatePlan(id: string, partial: Partial<GoalPlan>): Promise<GoalPlan | null> {
  try {
    const existing = await db.plans.get(id);
    if (!existing) return null;

    const updated: GoalPlan = {
      ...existing,
      ...partial,
      id,
      updatedAt: new Date().toISOString(),
    };

    await db.plans.put(updated);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSinglePlan(session.user.id, updated);
        }
      });
    }

    return updated;
  } catch (error) {
    console.error('Failed to update plan:', error);
    return null;
  }
}

/**
 * Delete a plan safely:
 * - Preserves all linked tasks across spaces (work, home, worship, health, plans) by unlinking planId/milestoneId.
 * - Preserves linked learning items (unlinks goalPlanId).
 * - Preserves linked finance vaults (unlinks linkedPlanId).
 * - Deletes plan-owned milestones, goalTargets, goalCheckins, and the plan itself.
 */
export async function deletePlan(id: string): Promise<void> {
  try {
    const [linkedCourses, linkedTasks, linkedVaults, linkedWishlist, allPlans, targets, checkins] = await Promise.all([
      db.learningItems.where('goalPlanId').equals(id).toArray(),
      db.tasks.where('planId').equals(id).toArray(),
      db.financeVaults.where('linkedPlanId').equals(id).toArray(),
      db.financeWishlist.where('linkedPlanId').equals(id).toArray(),
      db.plans.toArray(),
      db.goalTargets.where('planId').equals(id).toArray(),
      db.goalCheckins.where('planId').equals(id).toArray(),
    ]);

    for (const course of linkedCourses) {
      await updateLearningItem(course.id, { goalPlanId: null });
    }

    const now = new Date().toISOString();
    for (const task of linkedTasks) {
      const shouldResetSource = task.sourceType === 'plan' && (!task.sourceId || task.sourceId === id);
      await saveTask({
        ...task,
        planId: undefined,
        milestoneId: undefined,
        sourceType: shouldResetSource ? 'manual' : task.sourceType,
        sourceId: shouldResetSource ? undefined : task.sourceId,
        updatedAt: now,
      });
    }

    const updatedVaults = linkedVaults.map((vault) => ({
      ...vault,
      linkedPlanId: null,
      updatedAt: now,
    }));
    for (const vault of updatedVaults) {
      await db.financeVaults.put(vault);
    }

    const updatedWishlist = linkedWishlist.map((item) => ({
      ...item,
      linkedPlanId: null,
      linkedMilestoneId: null,
      updatedAt: now,
    }));
    for (const item of updatedWishlist) {
      await db.financeWishlist.put(item);
    }

    const siblingPlansToUpdate = allPlans
      .filter((p) => p.id !== id && Array.isArray(p.dependsOnPlanIds) && p.dependsOnPlanIds.includes(id))
      .map((p) => ({
        ...p,
        dependsOnPlanIds: p.dependsOnPlanIds!.filter((depId) => depId !== id),
        updatedAt: now,
      }));
    for (const sibling of siblingPlansToUpdate) {
      await db.plans.put(sibling);
    }

    deletePlanFinancialMeta(id);

    await db.transaction(
      'rw',
      [db.plans, db.planMilestones, db.goalTargets, db.goalCheckins],
      async () => {
        await db.planMilestones.where('planId').equals(id).delete();
        await db.goalTargets.where('planId').equals(id).delete();
        await db.goalCheckins.where('planId').equals(id).delete();
        await db.plans.delete(id);
      }
    );

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          const uid = session.user.id;
          updatedVaults.forEach((v) => void syncSingleFinanceVault(uid, v));
          updatedWishlist.forEach((w) => void syncSingleFinanceWishlist(uid, w));
          siblingPlansToUpdate.forEach((p) => void syncSinglePlan(uid, p));
          targets.forEach((t) => void syncSingleGoalTargetDelete(uid, t.id));
          checkins.forEach((c) => void syncSingleGoalCheckinDelete(uid, c.id));
          void syncSinglePlanDelete(uid, id);
        }
      });
    }
  } catch (error) {
    console.error('Failed to delete plan:', error);
  }
}

/**
 * Get all plans.
 */
export async function getPlans(): Promise<GoalPlan[]> {
  try {
    return await db.plans.orderBy('createdAt').reverse().toArray();
  } catch (error) {
    console.error('Failed to get plans:', error);
    return [];
  }
}

/**
 * Get active plans.
 */
export async function getActivePlans(): Promise<GoalPlan[]> {
  try {
    const all = await db.plans.toArray();
    return all.filter((p) => p.status === 'active');
  } catch (error) {
    console.error('Failed to get active plans:', error);
    return [];
  }
}

/**
 * Get milestones for a given plan.
 */
export async function getPlanMilestones(planId: string): Promise<PlanMilestone[]> {
  try {
    return await db.planMilestones.where('planId').equals(planId).sortBy('order');
  } catch (error) {
    console.error(`Failed to get milestones for plan ${planId}:`, error);
    return [];
  }
}

/**
 * Save or update a milestone.
 */
export async function saveMilestone(
  milestoneData: Omit<PlanMilestone, 'id'> & { id?: string }
): Promise<PlanMilestone> {
  const milestone: PlanMilestone = {
    ...milestoneData,
    id: milestoneData.id || `ms_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
  };

  try {
    await db.planMilestones.put(milestone);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleMilestone(session.user.id, milestone);
        }
      });
    }

    return milestone;
  } catch (error) {
    console.error('Failed to save milestone:', error);
    return milestone;
  }
}

/**
 * Delete a single milestone safely:
 * - Preserves linked tasks by unlinking milestoneId.
 * - Strips milestoneId from sibling milestones' dependsOnMilestoneIds.
 * - Deletes the milestone record and dispatches cloud delete sync.
 */
export async function deleteMilestone(milestoneId: string): Promise<void> {
  try {
    const ms = await db.planMilestones.get(milestoneId);
    const now = new Date().toISOString();

    const candidateTasks = ms
      ? await db.tasks.where('planId').equals(ms.planId).toArray()
      : await db.tasks.toArray();
    const linkedTasks = candidateTasks.filter((t) => t.milestoneId === milestoneId);

    for (const task of linkedTasks) {
      await saveTask({
        ...task,
        milestoneId: undefined,
        updatedAt: now,
      });
    }

    if (ms) {
      const siblings = await db.planMilestones.where('planId').equals(ms.planId).toArray();
      for (const sibling of siblings) {
        if (sibling.id === milestoneId) continue;
        if (
          Array.isArray(sibling.dependsOnMilestoneIds) &&
          sibling.dependsOnMilestoneIds.includes(milestoneId)
        ) {
          await saveMilestone({
            ...sibling,
            dependsOnMilestoneIds: sibling.dependsOnMilestoneIds.filter(
              (id) => id !== milestoneId
            ),
          });
        }
      }
    }

    await db.planMilestones.delete(milestoneId);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleMilestoneDelete(session.user.id, milestoneId);
        }
      });
    }
  } catch (error) {
    console.error('Failed to delete milestone:', error);
  }
}

/**
 * Toggle a milestone's completion status.
 */
export async function toggleMilestoneCompletion(id: string): Promise<PlanMilestone | null> {
  try {
    const milestone = await db.planMilestones.get(id);
    if (!milestone) return null;

    const isCompleted = !milestone.isCompleted;
    const updated: PlanMilestone = {
      ...milestone,
      isCompleted,
      completedAt: isCompleted ? new Date().toISOString() : undefined,
    };

    await db.planMilestones.put(updated);

    if (updated.isCompleted) {
      try {
        const { unlockWishlistRewardsForMilestone } = await import('./financeBridge');
        await unlockWishlistRewardsForMilestone(updated.id);
      } catch {
        // non-fatal
      }
    }

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleMilestone(session.user.id, updated);
        }
      });
    }

    return updated;
  } catch (error) {
    console.error('Failed to toggle milestone completion:', error);
    return null;
  }
}
