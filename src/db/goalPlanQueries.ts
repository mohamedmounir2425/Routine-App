import { db } from './database';
import { GoalPlan, PlanMilestone, LifeTask, LearningItem } from '../types';
import { deletePlanFinancialMeta, getPlanFinancialMeta, type PlanFinancialMeta } from './planMetaStore';
import { updateLearningItem } from './learningQueries';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { 
  syncSinglePlan, 
  syncSinglePlanDelete, 
  syncSingleMilestone, 
  syncSingleMilestoneDelete 
} from './syncEngine';

export type PlanNextStep =
  | { kind: 'financial'; meta: PlanFinancialMeta }
  | { kind: 'milestone'; milestone: PlanMilestone }
  | { kind: 'task'; task: LifeTask }
  | { kind: 'learning'; item: LearningItem }
  | null;

/**
 * Deterministically calculate a plan's progress percentage:
 * - Financial goals: currentAmount / targetAmount.
 * - Milestones + linked LearningItems (non-archived): equal-weight segments.
 *   Open milestones earn proportional progress from their completed micro-tasks (milestoneId).
 *   Linked LearningItems contribute completedUnits / totalUnits.
 * - Falls back to direct linked task completion percentage if neither exists.
 */
export async function calculatePlanProgress(planId: string): Promise<number> {
  try {
    const finMeta = getPlanFinancialMeta(planId);
    if (finMeta && finMeta.targetAmount > 0) {
      return Math.min(100, Math.max(0, Math.round((finMeta.currentAmount / finMeta.targetAmount) * 100)));
    }

    const [milestones, linkedTasks, allLinkedLearning] = await Promise.all([
      db.planMilestones.where('planId').equals(planId).sortBy('order'),
      db.tasks.where('planId').equals(planId).toArray(),
      db.learningItems.where('goalPlanId').equals(planId).toArray(),
    ]);
    const linkedLearning = allLinkedLearning.filter((item) => item.status !== 'archived');

    const totalSegments = milestones.length + linkedLearning.length;
    if (totalSegments > 0) {
      let totalScore = 0;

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

      for (const item of linkedLearning) {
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
  const finMeta = getPlanFinancialMeta(planId);
  if (finMeta && finMeta.targetAmount > 0) {
    return { kind: 'financial', meta: finMeta };
  }

  const [milestones, tasks, learning] = await Promise.all([
    db.planMilestones.where('planId').equals(planId).sortBy('order'),
    db.tasks.where('planId').equals(planId).toArray(),
    db.learningItems.where('goalPlanId').equals(planId).toArray(),
  ]);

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
 * Delete a plan and clean up all its milestones and linked tasks.
 */
export async function deletePlan(id: string): Promise<void> {
  try {
    const linkedCourses = await db.learningItems.where('goalPlanId').equals(id).toArray();
    for (const course of linkedCourses) {
      await updateLearningItem(course.id, { goalPlanId: null });
    }
    deletePlanFinancialMeta(id);

    await db.plans.delete(id);
    await db.planMilestones.where('planId').equals(id).delete();
    await db.tasks.where('planId').equals(id).delete();

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSinglePlanDelete(session.user.id, id);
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
 * Delete a single milestone.
 */
export async function deleteMilestone(milestoneId: string): Promise<void> {
  try {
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
