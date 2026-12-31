import type { LifeSpaceId, LifeTask } from '../../types';
import { decisionExplanation, type DayDecision } from './todayDecisionEngine';
import type { DayRhythmWindowMeta } from './todayRhythmEngine';
import type { TodayItem, TodaySpaceSnapshots } from './todayTypes';

export type AttentionActionKind =
  | 'complete_item'
  | 'defer_tomorrow'
  | 'snooze_plan'
  | 'open_plan'
  | 'complete_azkar'
  | 'add_quran_page'
  | 'pay_commitment'
  | 'start_workout';

export interface AttentionQuickAction {
  kind: AttentionActionKind;
  labelAr: string;
  labelEn: string;
  tone?: 'primary' | 'neutral';
}

export interface TodayAttentionItem {
  id: string;
  category: 'overdue_task' | 'idle_plan' | 'finance_due' | 'worship_essential' | 'health_essential';
  space: LifeSpaceId;
  title: string;
  reasonAr: string;
  reasonEn: string;
  urgencyRank: number;
  item?: TodayItem;
  planId?: string;
  commitment?: { id: string; cycleKey: string; title: string };
  azkarKey?: 'morning' | 'evening';
  quickActions: AttentionQuickAction[];
}

export interface TodayExecutiveBrief {
  remaining: {
    pendingCount: number;
    totalCount: number;
    completedCount: number;
    estimatedMinutes: number;
    bySpace: Array<{ space: LifeSpaceId; pending: number; total: number }>;
    headlineAr: string;
    headlineEn: string;
    sublineAr: string;
    sublineEn: string;
  };
  attention: {
    count: number;
    items: TodayAttentionItem[];
    calmEmptyAr: string;
    calmEmptyEn: string;
  };
  nowSummary: {
    answerAr: string;
    answerEn: string;
  };
}

const FALLBACK_MINUTES_BY_TYPE: Record<TodayItem['type'], number> = {
  prayer: 5,
  dhikr: 5,
  quran: 15,
  workout: 20,
  work_task: 25,
  health_task: 15,
  home_task: 15,
  home_routine: 10,
  worship_task: 15,
  project_action: 20,
  plan_action: 20,
  focus_session: 25,
  finance_commitment: 5,
};

function estimateItemMinutes(item: TodayItem): number {
  if (typeof item.estimatedMinutes === 'number' && item.estimatedMinutes > 0) {
    return item.estimatedMinutes;
  }
  return FALLBACK_MINUTES_BY_TYPE[item.type] ?? 15;
}

export function formatDurationCompact(minutes: number, ar: boolean): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return ar ? `${safe} د` : `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return ar ? `${h} س` : `${h}h`;
  return ar ? `${h} س ${m} د` : `${h}h ${m}m`;
}

function canTaskDeferToTomorrow(task: LifeTask | undefined): boolean {
  if (!task) return true;
  if (task.isRecurring) return false;
  if (task.calendarItemType === 'event') return false;
  if (task.deadlineAt) return false;
  return true;
}

/**
 * Pure deterministic engine that answers the 3 core questions calmly:
 * 1. What remains today (count + estimated minutes + per-space breakdown)
 * 2. What is overdue, idle, or waiting for attention (with 1-tap actions & zero-guilt copy)
 * 3. What is the single best step right now
 *
 * NOTE: Never mutates TodayItem or fabricates TodayItem.estimatedMinutes.
 */
export function buildTodayExecutiveBrief(input: {
  items: TodayItem[];
  overdueItems: TodayItem[];
  snapshots?: TodaySpaceSnapshots;
  currentWindow: DayRhythmWindowMeta;
  isWeekend: boolean;
  lowEnergy: boolean;
  free20Min: boolean;
  topCandidate: DayDecision | null;
  tasksById?: Map<string, LifeTask>;
  snoozedPlanIds?: Set<string>;
}): TodayExecutiveBrief {
  const {
    items,
    overdueItems,
    snapshots,
    currentWindow,
    lowEnergy,
    free20Min,
    topCandidate,
    tasksById,
    snoozedPlanIds,
  } = input;

  const activeItems = items.filter((i) => i.status !== 'skipped');
  const pendingItems = activeItems.filter((i) => !i.isCompleted);
  const completedCount = activeItems.length - pendingItems.length;
  const totalCount = activeItems.length;
  const estimatedMinutes = pendingItems.reduce((sum, i) => sum + estimateItemMinutes(i), 0);

  const spaceMap = new Map<LifeSpaceId, { pending: number; total: number }>();
  for (const item of activeItems) {
    const entry = spaceMap.get(item.space) ?? { pending: 0, total: 0 };
    entry.total += 1;
    if (!item.isCompleted) entry.pending += 1;
    spaceMap.set(item.space, entry);
  }
  const bySpace = Array.from(spaceMap.entries())
    .filter(([, counts]) => counts.pending > 0)
    .map(([space, counts]) => ({ space, pending: counts.pending, total: counts.total }))
    .sort((a, b) => b.pending - a.pending);

  let headlineAr: string;
  let headlineEn: string;
  let sublineAr: string;
  let sublineEn: string;

  if (totalCount === 0) {
    headlineAr = 'يومك هادئ وجاهز لخطوة واحدة';
    headlineEn = 'A calm day ready for one step';
    sublineAr = 'اختر من مساحاتك أو أضف مهمة خفيفة';
    sublineEn = 'Pick from your spaces or add a light task';
  } else if (pendingItems.length === 0) {
    headlineAr = 'أنجزت كل مهام اليوم بفضل الله';
    headlineEn = 'All items done for today';
    sublineAr = `اكتملت ${completedCount} خطوات بتوازن`;
    sublineEn = `${completedCount} steps completed with balance`;
  } else {
    const durAr = formatDurationCompact(estimatedMinutes, true);
    const durEn = formatDurationCompact(estimatedMinutes, false);
    const itemWordAr =
      pendingItems.length === 1
        ? 'مهمة واحدة'
        : pendingItems.length === 2
          ? 'مهمتان'
          : pendingItems.length <= 10
            ? `${pendingItems.length} مهام`
            : `${pendingItems.length} مهمة`;
    headlineAr = `فاضل لك ${itemWordAr} · ~${durAr}`;
    headlineEn = `${pendingItems.length} left · ~${durEn}`;
    sublineAr = `أُنجز ${completedCount} من ${totalCount}`;
    sublineEn = `${completedCount} of ${totalCount} done`;
  }

  // Q2: What needs attention (calm, zero-guilt)
  const attentionList: TodayAttentionItem[] = [];
  const seenIds = new Set<string>();
  const addAttention = (entry: TodayAttentionItem) => {
    if (seenIds.has(entry.id)) return;
    seenIds.add(entry.id);
    attentionList.push(entry);
  };

  // 1. Genuine overdue non-worship items
  for (const item of overdueItems) {
    if (item.isCompleted) continue;
    if (item.type === 'finance_commitment' && item.actionPayload?.commitmentId && item.actionPayload?.cycleKey) {
      addAttention({
        id: `att_fin_${item.actionPayload.commitmentId}_${item.actionPayload.cycleKey}`,
        category: 'finance_due',
        space: 'finance',
        title: item.title,
        reasonAr: item.subtitle || 'التزام مالي متأخر',
        reasonEn: 'Overdue commitment',
        urgencyRank: 5,
        item,
        commitment: {
          id: String(item.actionPayload.commitmentId),
          cycleKey: String(item.actionPayload.cycleKey),
          title: item.title,
        },
        quickActions: [{ kind: 'pay_commitment', labelAr: 'سداد', labelEn: 'Pay', tone: 'primary' }],
      });
      continue;
    }

    const task = item.actionType === 'toggle_task' ? tasksById?.get(item.sourceId) : undefined;
    const deferrable = item.actionType === 'toggle_task' && canTaskDeferToTomorrow(task);
    const actions: AttentionQuickAction[] = [
      { kind: 'complete_item', labelAr: 'إنجاز', labelEn: 'Done', tone: 'primary' },
    ];
    if (deferrable) {
      actions.push({ kind: 'defer_tomorrow', labelAr: 'ترحيل لبكرة', labelEn: 'Tomorrow', tone: 'neutral' });
    }
    addAttention({
      id: `att_overdue_${item.id}`,
      category: 'overdue_task',
      space: item.space,
      title: item.title,
      reasonAr: 'من وقت سابق — أنجزها أو رحّلها بهدوء',
      reasonEn: 'From earlier — finish or defer calmly',
      urgencyRank: 10,
      item,
      quickActions: actions,
    });
  }

  // 2. Unpaid due finance commitments (not already added from overdueItems)
  for (const due of snapshots?.finance?.dueCommitments ?? []) {
    if (due.isPaid) continue;
    const attId = `att_fin_${due.id}_${due.cycleKey}`;
    if (seenIds.has(attId)) continue;
    const days = due.daysUntilDue;
    const reasonAr =
      typeof days === 'number' && days < 0
        ? `التزام متأخر منذ ${Math.abs(days)} يوم`
        : days === 0
          ? 'التزام مستحق اليوم'
          : typeof days === 'number'
            ? `التزام مستحق خلال ${days} أيام`
            : 'التزام مالي قريب';
    addAttention({
      id: attId,
      category: 'finance_due',
      space: 'finance',
      title: due.title,
      reasonAr,
      reasonEn: 'Due financial commitment',
      urgencyRank: typeof days === 'number' && days <= 0 ? 8 : 12,
      commitment: { id: due.id, cycleKey: due.cycleKey, title: due.title },
      quickActions: [{ kind: 'pay_commitment', labelAr: 'سداد', labelEn: 'Pay', tone: 'primary' }],
    });
  }

  // 3. Overdue prayers (kept out of overdueItems bar, surfaced gently here)
  for (const item of activeItems) {
    if (item.type === 'prayer' && !item.isCompleted && item.timeTag === 'overdue') {
      addAttention({
        id: `att_prayer_${item.sourceId}`,
        category: 'worship_essential',
        space: 'worship',
        title: item.title,
        reasonAr: 'لم تُسجَّل بعد اليوم',
        reasonEn: 'Not logged yet today',
        urgencyRank: 15,
        item,
        quickActions: [{ kind: 'complete_item', labelAr: 'تم', labelEn: 'Done', tone: 'primary' }],
      });
    }
  }

  // 4. Idle active plans (respecting snoozedPlanIds guard)
  const idlePlans =
    snapshots?.plans?.idlePlans ??
    (snapshots?.plans?.idlePlan ? [snapshots.plans.idlePlan] : []);
  for (const plan of idlePlans) {
    if (snoozedPlanIds?.has(plan.id)) continue;
    addAttention({
      id: `att_idle_${plan.id}`,
      category: 'idle_plan',
      space: 'plans',
      title: plan.title,
      reasonAr: `متوقفة منذ ${plan.idleDays} أيام — خطوة صغيرة تعيد الزخم`,
      reasonEn: `Idle for ${plan.idleDays} days`,
      urgencyRank: 20,
      planId: plan.id,
      quickActions: [
        { kind: 'open_plan', labelAr: 'تحريك خطوة', labelEn: 'Move step', tone: 'primary' },
        { kind: 'snooze_plan', labelAr: 'تأجيل يومين', labelEn: 'Snooze 2d', tone: 'neutral' },
      ],
    });
  }

  // 5. Pending active/overdue Azkar
  for (const item of activeItems) {
    if (
      item.type === 'dhikr' &&
      !item.isCompleted &&
      (item.timeTag === 'now' || item.timeTag === 'overdue') &&
      (item.sourceId === 'morning' || item.sourceId === 'evening')
    ) {
      addAttention({
        id: `att_azkar_${item.sourceId}`,
        category: 'worship_essential',
        space: 'worship',
        title: item.title,
        reasonAr: item.timeTag === 'overdue' ? 'فات وقتها الأساسي — ما زالت متاحة' : 'وقتها مناسب الآن',
        reasonEn: item.timeTag === 'overdue' ? 'Still available today' : 'Good time right now',
        urgencyRank: 25,
        item,
        azkarKey: item.sourceId,
        quickActions: [{ kind: 'complete_azkar', labelAr: 'أتممتها', labelEn: 'Done', tone: 'primary' }],
      });
    }
  }

  // 6. Scheduled workout in evening window
  if (currentWindow.id === 'evening') {
    const workout = activeItems.find((i) => i.type === 'workout' && !i.isCompleted);
    if (workout) {
      addAttention({
        id: `att_workout_${workout.id}`,
        category: 'health_essential',
        space: 'health',
        title: workout.title,
        reasonAr: 'جلسة اليوم لم تبدأ بعد',
        reasonEn: 'Today session has not started yet',
        urgencyRank: 28,
        item: workout,
        quickActions: [{ kind: 'start_workout', labelAr: 'ابدأ', labelEn: 'Start', tone: 'primary' }],
      });
    }
  }

  // 7. Unstarted Quran in afternoon/evening
  if (currentWindow.id === 'afternoon' || currentWindow.id === 'evening') {
    const quranItem = activeItems.find((i) => i.type === 'quran' && !i.isCompleted);
    const pagesRead = Number(quranItem?.actionPayload?.pagesRead ?? snapshots?.worship?.quranPagesToday ?? 0);
    if (quranItem && pagesRead === 0) {
      addAttention({
        id: 'att_quran_unstarted',
        category: 'worship_essential',
        space: 'worship',
        title: quranItem.title,
        reasonAr: 'لم تبدأ ورد اليوم بعد — صفحة واحدة تكفي كبداية',
        reasonEn: 'Start with just 1 page today',
        urgencyRank: 30,
        item: quranItem,
        quickActions: [{ kind: 'add_quran_page', labelAr: '+١ صفحة', labelEn: '+1 page', tone: 'primary' }],
      });
    }
  }

  attentionList.sort((a, b) => a.urgencyRank - b.urgencyRank || a.id.localeCompare(b.id));

  // Q3: Direct spoken recommendation
  let answerAr: string;
  let answerEn: string;
  if (totalCount === 0) {
    answerAr = 'اختر خطوة واحدة خفيفة من مساحاتك لتبدأ إيقاع اليوم.';
    answerEn = 'Pick one light step from your spaces to start your day.';
  } else if (pendingItems.length === 0) {
    answerAr = 'لا مهام متبقية الآن — وقت مناسب للاستراحة أو إغلاق اليوم بهدوء.';
    answerEn = 'Nothing left right now — a great time to rest or close your day.';
  } else if (topCandidate) {
    const mins = topCandidate.minutes ?? estimateItemMinutes(topCandidate.item);
    const modePrefixAr = lowEnergy
      ? 'بحسب طاقتك اليوم، '
      : free20Min
        ? 'بما إن معك ٢٠ دقيقة، '
        : '';
    const modePrefixEn = lowEnergy
      ? 'For your light pace, '
      : free20Min
        ? 'With 20 free minutes, '
        : '';
    answerAr = `${modePrefixAr}أنسب خطوة الآن (${mins} د) — ${decisionExplanation(topCandidate, true)}`;
    answerEn = `${modePrefixEn}best right now (${mins}m) — ${decisionExplanation(topCandidate, false)}`;
  } else {
    answerAr = 'ابدأ بخطوة صغيرة من النافذة الحالية.';
    answerEn = 'Start with one small step in your current window.';
  }

  return {
    remaining: {
      pendingCount: pendingItems.length,
      totalCount,
      completedCount,
      estimatedMinutes,
      bySpace,
      headlineAr,
      headlineEn,
      sublineAr,
      sublineEn,
    },
    attention: {
      count: attentionList.length,
      items: attentionList,
      calmEmptyAr: 'لا يوجد أي تأخير أو خطة متوقفة — إيقاعك متوازن',
      calmEmptyEn: 'No delays or idle plans — your rhythm is balanced',
    },
    nowSummary: {
      answerAr,
      answerEn,
    },
  };
}
