import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { toast } from 'sonner';
import { aggregateTodayFeed } from './todayAggregator';
import type { TodayAggregationResult, TodayItem } from './todayTypes';
import {
  executeToggleTask,
  executeTogglePrayer,
  executeCompleteProjectAction,
  executeAddQuranPage,
  executeCompleteAzkar,
  executeUndoAzkar,
} from './todayActions';
import {
  getLastPostureBreakAt,
  getPostureBreakStreakDays,
  getSavedTodayPreferences,
  getTodayPostureBreakCount,
  normalizeTodayPreferences,
  recordPostureBreakNow,
  saveTodayPreferences,
} from './todayPreferencesService';
import { DeskBreakModal, NutritionCard } from '../health/ui';
import { migrateHealth } from '../health/public';
import { TodayHeader } from './components/TodayHeader';
import { TodaySmartHero, type TodayLiveFeedback } from './components/TodaySmartHero';
import { TodayRhythmTimeline } from './components/TodayRhythmTimeline';
import { TodaySpaceBento } from './components/TodaySpaceBento';
import { TodaySpaceQuickSheet } from './components/TodaySpaceQuickSheet';
import { TodayRestBreakModal } from './components/TodayRestBreakModal';
import { DayPlanningDialog } from './components/DayPlanningDialog';
import { TodaySpacePickerModal } from './components/TodaySpacePickerModal';
import { TodayQuickAddModal } from './components/TodayQuickAddModal';
import { TodayPreferencesModal } from './components/TodayPreferencesModal';
import { TodayWorkoutModal } from './components/TodayWorkoutModal';
import { SpaceManagementDialog } from '../spaces/ui';
import { ResponsiveOverlay } from '../../components/ui/ResponsiveOverlay';
import { loadTodayInsights, type TodayInsights } from './todayInsights';
import { decideToday } from './todayDecisionEngine';
import {
  buildHeroCandidates,
  computePostureBreakStatus,
  evaluatePacingGuard,
  getCurrentDayWindow,
  getResolvedRhythmOptions,
  isWeekendDate,
} from './todayRhythmEngine';
import { buildGroupedTodayTimeline } from './todayGroupingEngine';
import {
  buildTodayExecutiveBrief,
  type AttentionActionKind,
  type TodayAttentionItem,
} from './todayBriefEngine';
import {
  deferTaskUntilTomorrow,
  removeItemFromDayPlan,
  buildTaskRefKey,
  rollOverOverdueTasks,
} from './todayPlanningService';
import {
  PLAN_META_CHANGED_EVENT,
  isLowEnergyModeToday,
  setLowEnergyModeToday,
  snoozePlanNudge,
} from '../../db/planMetaStore';
import { toggleMilestoneCompletion } from '../../db/goalPlanQueries';
import { incrementGoalTargetValue } from '../../db/goalTargetsQueries';
import { getLocalDateString } from '../../utils/dateUtils';
import { celebrateCalmly } from '../../utils/celebrate';
import {
  startTaskFocus,
  pauseActiveFocus,
  completeTaskWithFocus,
  captureAndStartInterruption,
  getPersistedActiveFocusState,
} from '../work/public';
import { logLearningProgress } from '../worship/public';
import { depositToVault, toggleFinanceCommitmentPaidForCycle } from '../finance/public';
import type { Routine, TodayPreferences, LifeSpaceId, LifeTask } from '../../types';
import { LIFE_SPACES_CONFIG } from '../../config/spacesConfig';
import { db } from '../../db/database';
import { useTranslation } from '../../i18n';
import './today.css';

export function TodayPage({ onStartRoutine }: { onStartRoutine?: (routine: Routine) => void }) {
  const navigate = useNavigate();
  const { language } = useTranslation();
  const ar = language === 'ar';

  const [preferences, setPreferences] = useState<TodayPreferences>(getSavedTodayPreferences);
  const [data, setData] = useState<TodayAggregationResult | null>(null);
  const [insights, setInsights] = useState<TodayInsights | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const todayStr = useMemo(() => getLocalDateString(now), [now]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Interactive rhythm states
  const [lowEnergy, setLowEnergy] = useState<boolean>(() => isLowEnergyModeToday(getLocalDateString()));
  const [free20Min, setFree20Min] = useState(false);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [pacingDismissedDate, setPacingDismissedDate] = useState<string | null>(null);
  const [lastPostureBreakAt, setLastPostureBreakAt] = useState<number | null>(() =>
    getLastPostureBreakAt()
  );

  // Search & filtering (progressive disclosure: hidden by default)
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedSpace, setSelectedSpace] = useState<LifeSpaceId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');

  // Modals / overlays
  const [isDayPlanningOpen, setIsDayPlanningOpen] = useState(false);
  const [isSpacePickerOpen, setIsSpacePickerOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<LifeTask | null>(null);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  const [isWorkoutScheduleOpen, setIsWorkoutScheduleOpen] = useState(false);
  const [isSpaceManagementOpen, setIsSpaceManagementOpen] = useState(false);
  const [isRestBreakOpen, setIsRestBreakOpen] = useState(false);
  const [isDeskBreakOpen, setIsDeskBreakOpen] = useState(false);
  const [isNutritionOpen, setIsNutritionOpen] = useState(false);
  const [attentionOpen, setAttentionOpen] = useState(false);
  const [quickSheetSpace, setQuickSheetSpace] = useState<LifeSpaceId | null>(null);
  const [liveFeedback, setLiveFeedback] = useState<TodayLiveFeedback | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const actionLock = useRef(false);
  const requestId = useRef(0);
  const celebratedDateRef = useRef<string | null>(null);
  const invalidateRequests = useCallback(() => {
    requestId.current += 1;
  }, []);

  const announceFeedback = useCallback((feedback: TodayLiveFeedback) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setLiveFeedback(feedback);
    feedbackTimerRef.current = window.setTimeout(() => {
      setLiveFeedback(null);
      feedbackTimerRef.current = null;
    }, 8000);
  }, []);

  const dismissFeedback = useCallback(() => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setLiveFeedback(null);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Run one-time legacy health migration outside Dexie liveQuery
  useEffect(() => {
    void migrateHealth().catch((err) => console.error('Health migration failed:', err));
  }, []);

  // Sync preferences from Dexie settings
  useEffect(() => {
    const subscription = liveQuery(() => db.settings.get('current_settings')).subscribe({
      next: (settings) => {
        const rawPrefs = settings?.todayPreferences;
        if (!rawPrefs) return;
        const normalized = normalizeTodayPreferences(rawPrefs);
        saveTodayPreferences(normalized);
        setPreferences((current) =>
          JSON.stringify(current) === JSON.stringify(normalized) ? current : normalized
        );
      },
      error: (err) => console.error('Today settings could not be refreshed:', err),
    });
    return () => subscription.unsubscribe();
  }, []);

  // Keep Low-Energy mode synced with /plans and midnight date rollover
  const currentDateKey = getLocalDateString(now);
  useEffect(() => {
    setLowEnergy(isLowEnergyModeToday(currentDateKey));
  }, [currentDateKey]);

  const loadFeed = useCallback(async () => {
    const request = ++requestId.current;
    try {
      const [result, details] = await Promise.all([
        aggregateTodayFeed({ preferences }),
        loadTodayInsights(),
      ]);
      if (request === requestId.current) {
        setData(result);
        setInsights(details);
        setError('');
      }
    } catch (err) {
      console.error('Failed to load Today:', err);
      if (request === requestId.current) {
        setError(ar ? 'تعذر تحديث يومك. حاول مرة أخرى.' : 'Could not refresh your day. Please retry.');
      }
    } finally {
      if (request === requestId.current) setIsLoading(false);
    }
  }, [preferences, ar]);

  useEffect(() => {
    const onMeta = () => {
      setLowEnergy(isLowEnergyModeToday(getLocalDateString()));
      void loadFeed();
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
  }, [loadFeed]);

  useEffect(() => {
    const subscription = liveQuery(() =>
      Promise.all([aggregateTodayFeed({ preferences }), loadTodayInsights()])
    ).subscribe({
      next: ([result, details]) => {
        ++requestId.current;
        setData(result);
        setInsights(details);
        setIsLoading(false);
        setError('');
      },
      error: (err) => {
        console.error(err);
        setError(ar ? 'تعذر تحميل اليوم.' : 'Could not load Today.');
        setIsLoading(false);
      },
    });
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
        void loadFeed();
      }
    };
    const storage = () => {
      setPreferences(getSavedTodayPreferences());
      setLowEnergy(isLowEnergyModeToday(getLocalDateString()));
      void loadFeed();
    };
    let lastDateKey = getLocalDateString();
    const timer = window.setInterval(() => {
      const nextDate = new Date();
      setNow(nextDate);
      const nextDateKey = getLocalDateString(nextDate);
      if (nextDateKey !== lastDateKey) {
        lastDateKey = nextDateKey;
        if (document.visibilityState === 'visible') void loadFeed();
      }
    }, 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storage);
    return () => {
      invalidateRequests();
      subscription.unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', storage);
    };
  }, [preferences, loadFeed, ar, invalidateRequests]);

  // Quick-add, Plan-Day, and Rest-Break listeners (query params or global Ctrl+K events)
  useEffect(() => {
    const openQuickAdd = () => {
      setEditingTask(null);
      setIsQuickAddOpen(true);
    };
    const openPlanDay = () => setIsDayPlanningOpen(true);
    const openRestBreak = () => setIsRestBreakOpen(true);

    const params = new URLSearchParams(window.location.search);
    let mutated = false;
    if (params.get('new') === '1') {
      openQuickAdd();
      params.delete('new');
      mutated = true;
    }
    const action = params.get('action');
    if (action === 'plan-day') {
      openPlanDay();
      params.delete('action');
      mutated = true;
    } else if (action === 'rest-break') {
      openRestBreak();
      params.delete('action');
      mutated = true;
    }
    if (mutated) {
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      );
    }

    window.addEventListener('today:open-quick-add', openQuickAdd);
    window.addEventListener('today:open-plan-day', openPlanDay);
    window.addEventListener('today:open-rest-break', openRestBreak);
    return () => {
      window.removeEventListener('today:open-quick-add', openQuickAdd);
      window.removeEventListener('today:open-plan-day', openPlanDay);
      window.removeEventListener('today:open-rest-break', openRestBreak);
    };
  }, []);

  const perform = async (action: () => Promise<void> | void) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      await loadFeed();
    } catch (err) {
      console.error(err);
      setError(
        ar ? 'لم يتم حفظ التغيير. حاول مرة أخرى.' : 'Your change could not be saved. Please retry.'
      );
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const handleTogglePrayerItem = (item: TodayItem) =>
    perform(async () => {
      const prevDone = item.isCompleted;
      await executeTogglePrayer(item.sourceId, todayStr, prevDone);
      const currentDoneCount = (data?.items ?? []).filter(
        (i) => i.type === 'prayer' && i.isCompleted
      ).length;
      const nextCount = Math.max(0, Math.min(5, currentDoneCount + (prevDone ? -1 : 1)));
      announceFeedback({
        message: prevDone
          ? ar
            ? `تم التراجع عن تسجيل ${item.title} (${nextCount}/5)`
            : `Unmarked ${item.title} (${nextCount}/5)`
          : ar
            ? `تقبل الله — أتممت ${nextCount} من 5 صلوات اليوم`
            : `Logged ${item.title} (${nextCount}/5 done)`,
        tone: prevDone ? 'info' : 'success',
        undoLabel: ar ? 'تراجع' : 'Undo',
        onUndo: () => {
          dismissFeedback();
          void perform(async () => {
            await executeTogglePrayer(item.sourceId, todayStr, !prevDone);
          });
        },
      });
    });

  const handleToggleAzkarItem = (categoryKey: 'morning' | 'evening', isCompleted: boolean) =>
    perform(async () => {
      const labelAr = categoryKey === 'morning' ? 'أذكار الصباح' : 'أذكار المساء';
      if (isCompleted) {
        await executeUndoAzkar(categoryKey, todayStr);
        announceFeedback({
          message: ar ? `تم التراجع عن ${labelAr}` : `Undid ${categoryKey} Adhkar`,
          tone: 'info',
        });
      } else {
        await executeCompleteAzkar(categoryKey, todayStr);
        announceFeedback({
          message: ar ? `تقبل الله — تم تسجيل ${labelAr}` : `Completed ${categoryKey} Adhkar`,
          tone: 'success',
          undoLabel: ar ? 'تراجع' : 'Undo',
          onUndo: () => {
            dismissFeedback();
            void perform(async () => {
              await executeUndoAzkar(categoryKey, todayStr);
            });
          },
        });
      }
    });

  const handleAddQuranPages = (amount: number) =>
    perform(async () => {
      const pages = await executeAddQuranPage(amount, todayStr);
      const target = data?.spaceSnapshots?.worship?.quranDailyTarget ?? 10;
      announceFeedback({
        message: ar
          ? `بارك الله في وقتك — قرأت ${pages}/${target} صفحات اليوم`
          : `Logged +${amount} page (${pages}/${target} today)`,
        tone: 'success',
      });
    });

  const handleLogLearningUnit = (learningItemId: string, units: number, title: string) =>
    perform(async () => {
      await logLearningProgress({ learningItemId, unitsCompleted: units });
      announceFeedback({
        message: ar
          ? `ممتاز — سُجّل تقدم جديد (+${units}) في «${title}»`
          : `Logged +${units} in "${title}"`,
        tone: 'success',
      });
    });

  const handleToggleMilestoneQuick = (
    milestoneId: string,
    planTitle: string,
    milestoneTitle: string
  ) =>
    perform(async () => {
      const updated = await toggleMilestoneCompletion(milestoneId);
      if (!updated) return;
      announceFeedback({
        message: updated.isCompleted
          ? ar
            ? `إنجاز رائع — تم إتمام محطة «${milestoneTitle}» في «${planTitle}»`
            : `Completed milestone "${milestoneTitle}"`
          : ar
            ? `تم التراجع عن محطة «${milestoneTitle}»`
            : `Reopened milestone "${milestoneTitle}"`,
        tone: updated.isCompleted ? 'success' : 'info',
        undoLabel: ar ? 'تراجع' : 'Undo',
        onUndo: () => {
          dismissFeedback();
          void perform(async () => {
            await toggleMilestoneCompletion(milestoneId);
          });
        },
      });
    });

  const handleIncrementGoalTargetQuick = (
    targetId: string,
    delta: number,
    planTitle: string,
    targetTitle: string
  ) =>
    perform(async () => {
      const updated = await incrementGoalTargetValue(targetId, delta);
      if (!updated) return;
      announceFeedback({
        message: ar
          ? `تم تحديث مقياس «${targetTitle}» في «${planTitle}» (${delta >= 0 ? '+' : ''}${delta})`
          : `Updated "${targetTitle}" (${delta >= 0 ? '+' : ''}${delta})`,
        tone: 'success',
        undoLabel: ar ? 'تراجع' : 'Undo',
        onUndo: () => {
          dismissFeedback();
          void perform(async () => {
            await incrementGoalTargetValue(targetId, -delta);
          });
        },
      });
    });

  const handleSnoozePlanQuick = (planId: string, planTitle: string) =>
    perform(async () => {
      snoozePlanNudge(planId, 2);
      announceFeedback({
        message: ar
          ? `تم تأجيل تنبيه «${planTitle}» ليومين بهدوء`
          : `Snoozed "${planTitle}" for 2 days`,
        tone: 'info',
      });
    });

  const handleExecuteAction = (item: TodayItem) =>
    perform(async () => {
      switch (item.actionType) {
        case 'start_workout':
          if (item.actionPayload?.routine && onStartRoutine) {
            onStartRoutine(item.actionPayload.routine);
          } else {
            navigate('/health');
          }
          break;
        case 'log_prayer': {
          const prevDone = item.isCompleted;
          await executeTogglePrayer(item.sourceId, todayStr, prevDone);
          const currentDoneCount = (data?.items ?? []).filter(
            (i) => i.type === 'prayer' && i.isCompleted
          ).length;
          const nextCount = Math.max(0, Math.min(5, currentDoneCount + (prevDone ? -1 : 1)));
          announceFeedback({
            message: prevDone
              ? ar
                ? `تم التراجع عن تسجيل ${item.title} (${nextCount}/5)`
                : `Unmarked ${item.title} (${nextCount}/5)`
              : ar
                ? `تقبل الله — أتممت ${nextCount} من 5 صلوات اليوم`
                : `Logged ${item.title} (${nextCount}/5 done)`,
            tone: prevDone ? 'info' : 'success',
            undoLabel: ar ? 'تراجع' : 'Undo',
            onUndo: () => {
              dismissFeedback();
              void perform(async () => {
                await executeTogglePrayer(item.sourceId, todayStr, !prevDone);
              });
            },
          });
          break;
        }
        case 'open_azkar': {
          const cat = item.actionPayload?.categoryKey;
          navigate(cat ? `/worship/azkar?session=${cat}` : '/worship/azkar');
          break;
        }
        case 'open_quran':
          navigate('/worship/quran');
          break;
        case 'log_learning':
          if (item.actionPayload?.learningItemId) {
            const units = Number(item.actionPayload.unitsCompleted) || 1;
            await logLearningProgress({
              learningItemId: String(item.actionPayload.learningItemId),
              unitsCompleted: units,
            });
            announceFeedback({
              message: ar
                ? `ممتاز — سُجّل تقدم جديد (+${units}) في «${item.title}»`
                : `Logged +${units} in "${item.title}"`,
              tone: 'success',
            });
          } else {
            navigate('/worship/learning');
          }
          break;
        case 'start_focus':
          navigate('/work/focus');
          break;
        case 'complete_project_step':
          if (!item.actionPayload?.projectId || !item.actionPayload?.stepId) {
            throw new Error('Missing project action');
          }
          if (!(await executeCompleteProjectAction(item.actionPayload.projectId, item.actionPayload.stepId))) {
            throw new Error('Project action failed');
          }
          announceFeedback({
            message: ar ? `أحسنت — اكتملت خطوة «${item.title}»` : `Completed "${item.title}"`,
            tone: 'success',
          });
          break;
        case 'toggle_finance_commitment':
          if (!item.actionPayload?.commitmentId || !item.actionPayload?.cycleKey) {
            throw new Error('Missing finance commitment action');
          }
          await toggleFinanceCommitmentPaidForCycle(
            String(item.actionPayload.commitmentId),
            String(item.actionPayload.cycleKey)
          );
          announceFeedback({
            message: ar ? `تم تحديث حالة التزام «${item.title}»` : `Updated "${item.title}"`,
            tone: 'success',
          });
          break;
        case 'toggle_task': {
          const task = await db.tasks.get(item.sourceId);
          const wasCompleted = item.isCompleted;
          const result =
            task && !task.isCompleted && !task.isRecurring
              ? await completeTaskWithFocus(task.id)
              : await executeToggleTask(item.sourceId);
          if (!result) throw new Error('Task update failed');
          const pendingBefore = (data?.items ?? []).filter(
            (i) => i.status !== 'skipped' && !i.isCompleted
          ).length;
          const leftAfter = Math.max(0, pendingBefore + (wasCompleted ? 1 : -1));
          announceFeedback({
            message: wasCompleted
              ? ar
                ? `تمت إعادة فتح «${item.title}»`
                : `Reopened "${item.title}"`
              : ar
                ? leftAfter === 0
                  ? 'أحسنت — أنجزت كل مهام اليوم بتوازن'
                  : `أحسنت — باقي لك ${leftAfter} مهام اليوم`
                : leftAfter === 0
                  ? 'All done for today!'
                  : `Nice — ${leftAfter} left today`,
            tone: wasCompleted ? 'info' : 'success',
            undoLabel: ar ? 'تراجع' : 'Undo',
            onUndo: () => {
              dismissFeedback();
              void perform(async () => {
                await executeToggleTask(item.sourceId);
              });
            },
          });
          break;
        }
      }
    });

  const handleDeferTask = (taskId: string) =>
    perform(async () => {
      try {
        await deferTaskUntilTomorrow(taskId, new Date());
        toast.success(ar ? 'تم ترحيل المهمة لبكرة بهدوء' : 'Moved to tomorrow');
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : ar
              ? 'لا يمكن ترحيل هذه المهمة'
              : 'Cannot defer this task'
        );
      }
    });

  const handleRemoveFromDay = (item: TodayItem) =>
    perform(async () => {
      const refKey = item.refKey || buildTaskRefKey(item.sourceId);
      await removeItemFromDayPlan(todayStr, refKey);
    });

  const handleEditTask = async (item: TodayItem) => {
    try {
      const task = await db.tasks.get(item.sourceId);
      if (!task) throw new Error('Task not found');
      setEditingTask(task);
      setIsQuickAddOpen(true);
    } catch {
      setError(ar ? 'تعذر فتح المهمة للتعديل.' : 'Could not open this task.');
    }
  };

  // Rhythm calculations (memoized)
  const rhythmOpts = useMemo(() => getResolvedRhythmOptions(preferences), [preferences]);
  const isWeekend = useMemo(
    () => isWeekendDate(now, rhythmOpts.weekendDays),
    [now, rhythmOpts.weekendDays]
  );
  const currentWindow = useMemo(
    () => getCurrentDayWindow(now, rhythmOpts),
    [now, rhythmOpts]
  );
  const postureBreak = useMemo(
    () =>
      computePostureBreakStatus({
        now,
        opts: rhythmOpts,
        lastBreakAtMs: lastPostureBreakAt,
        isWeekend,
        todayCount: getTodayPostureBreakCount(todayStr),
        streakDays: getPostureBreakStreakDays(todayStr),
      }),
    [now, rhythmOpts, lastPostureBreakAt, isWeekend, todayStr]
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    return (data?.items ?? []).filter((item) => {
      if (selectedSpace !== 'all' && item.space !== selectedSpace) return false;
      if (statusFilter === 'pending' && item.isCompleted) return false;
      if (statusFilter === 'completed' && !item.isCompleted) return false;
      if (q && !`${item.title} ${item.subtitle || ''} ${item.categoryLabel || ''}`.toLocaleLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data?.items, selectedSpace, statusFilter, searchQuery]);

  const groupedTimeline = useMemo(
    () =>
      buildGroupedTodayTimeline({
        items: visibleItems,
        opts: rhythmOpts,
        isWeekend,
        ar,
        worshipSnapshot: data?.spaceSnapshots?.worship,
      }),
    [visibleItems, rhythmOpts, isWeekend, ar, data?.spaceSnapshots?.worship]
  );

  const tasksById = useMemo(
    () => new Map((insights?.tasks ?? []).map((t) => [t.id, t])),
    [insights?.tasks]
  );

  const overdueItems = groupedTimeline.overdueItems;

  const decision = useMemo(
    () =>
      decideToday(
        data?.items || [],
        insights?.tasks || [],
        insights?.dayPlan,
        now,
        free20Min ? 25 : undefined
      ),
    [data?.items, insights?.tasks, insights?.dayPlan, now, free20Min]
  );

  const heroCandidates = useMemo(
    () =>
      buildHeroCandidates({
        decision,
        items: data?.items || [],
        windowId: currentWindow.id,
        isWeekend,
        lowEnergy,
        free20Min,
        opts: rhythmOpts,
      }),
    [decision, data?.items, currentWindow.id, isWeekend, lowEnergy, free20Min, rhythmOpts]
  );

  const activeTopCandidate =
    heroCandidates.length > 0 ? heroCandidates[candidateIndex % heroCandidates.length] : null;

  const executiveBrief = useMemo(
    () =>
      buildTodayExecutiveBrief({
        items: data?.items ?? [],
        overdueItems,
        snapshots: data?.spaceSnapshots,
        currentWindow,
        isWeekend,
        lowEnergy,
        free20Min,
        topCandidate: activeTopCandidate,
        tasksById,
      }),
    [
      data?.items,
      data?.spaceSnapshots,
      overdueItems,
      currentWindow,
      isWeekend,
      lowEnergy,
      free20Min,
      activeTopCandidate,
      tasksById,
    ]
  );

  const handleAttentionAction = (entry: TodayAttentionItem, kind: AttentionActionKind) => {
    switch (kind) {
      case 'complete_item':
        if (entry.item) void handleExecuteAction(entry.item);
        break;
      case 'defer_tomorrow':
        if (entry.item) void handleDeferTask(entry.item.sourceId);
        break;
      case 'snooze_plan':
        if (entry.planId) void handleSnoozePlanQuick(entry.planId, entry.title);
        break;
      case 'open_plan':
        setQuickSheetSpace('plans');
        break;
      case 'complete_azkar':
        if (entry.azkarKey) void handleToggleAzkarItem(entry.azkarKey, false);
        break;
      case 'add_quran_page':
        void handleAddQuranPages(1);
        break;
      case 'pay_commitment':
        if (entry.commitment) {
          void handleQuickPayCommitment(
            entry.commitment.id,
            entry.commitment.cycleKey,
            entry.commitment.title
          );
        }
        break;
      case 'start_workout':
        if (entry.item) void handleExecuteAction(entry.item);
        break;
    }
  };

  const pacingGuard = useMemo(() => {
    if (pacingDismissedDate === todayStr || !insights?.week) return null;
    return evaluatePacingGuard(insights.week, todayStr);
  }, [insights?.week, todayStr, pacingDismissedDate]);

  const allItems = data?.items ?? [];
  const totalCount = data?.totalCount ?? 0;
  const completedCount = data?.completedCount ?? 0;
  const isEmptyDay = !isLoading && allItems.length === 0;
  const isAllDone = !isLoading && allItems.length > 0 && completedCount === totalCount;

  // One calm celebration per day when all day items complete
  useEffect(() => {
    if (isAllDone && celebratedDateRef.current !== todayStr) {
      celebratedDateRef.current = todayStr;
      celebrateCalmly('milestone');
    }
  }, [isAllDone, todayStr]);

  // Spaces visible in Bento (globally enabled AND toggled ON in TodayPreferences)
  const visibleBentoSpaces = useMemo<LifeSpaceId[]>(() => {
    const enabled = new Set(insights?.enabledSpaces ?? LIFE_SPACES_CONFIG.map((s) => s.id));
    const prefVisible: Record<LifeSpaceId, boolean> = {
      worship: preferences.showWorship && enabled.has('worship'),
      work: preferences.showWork && enabled.has('work'),
      health: preferences.showHealth && enabled.has('health'),
      home: preferences.showHome && enabled.has('home'),
      plans: preferences.showPlans && enabled.has('plans'),
      finance: preferences.showFinance !== false && enabled.has('finance'),
      marsa: false,
    };
    return (['worship', 'work', 'health', 'home', 'plans', 'finance'] as LifeSpaceId[]).filter(
      (id) => prefVisible[id]
    );
  }, [insights?.enabledSpaces, preferences]);

  const handleToggleLowEnergy = () => {
    const next = !lowEnergy;
    setLowEnergyModeToday(next, todayStr);
    setLowEnergy(next);
    setCandidateIndex(0);
    toast(
      next
        ? ar
          ? 'تم تفعيل اليوم الخفيف — الأولوية للأهم فقط'
          : 'Light day enabled'
        : ar
          ? 'تمت العودة للإيقاع الطبيعي'
          : 'Returned to normal pace'
    );
  };

  const handleRollOverOverdue = (target: 'today' | 'tomorrow') =>
    perform(async () => {
      const taskIds = overdueItems
        .filter((i) => i.actionType === 'toggle_task')
        .map((i) => i.sourceId);
      const count = await rollOverOverdueTasks(taskIds, target, new Date());
      if (count > 0) {
        toast.success(
          target === 'today'
            ? ar
              ? `تم ضم ${count} مهام إلى اليوم`
              : `Moved ${count} tasks to today`
            : ar
              ? `تم ترحيل ${count} مهام إلى بكرة بهدوء`
              : `Deferred ${count} tasks to tomorrow`
        );
      } else {
        toast(
          ar
            ? 'لا توجد مهام مرنة قابلة للترحيل (المواعيد الثابتة محفوظة)'
            : 'No flexible tasks to move'
        );
      }
    });

  const handleQuickDepositVault = (vaultId: string, amount: number, title: string, currency: string) =>
    perform(async () => {
      await depositToVault(vaultId, amount, todayStr);
      announceFeedback({
        message: ar
          ? `تم إيداع ${amount} ${currency} في «${title}»`
          : `Added ${amount} ${currency} to "${title}"`,
        tone: 'success',
      });
    });

  const handleQuickPayCommitment = (commitmentId: string, cycleKey: string, title: string) =>
    perform(async () => {
      await toggleFinanceCommitmentPaidForCycle(commitmentId, cycleKey);
      announceFeedback({
        message: ar ? `تم تسجيل سداد «${title}»` : `Marked "${title}" paid`,
        tone: 'success',
      });
    });

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedSpace('all');
    setStatusFilter('all');
  };

  return (
    <div
      dir={ar ? 'rtl' : 'ltr'}
      className="max-w-[1160px] mx-auto px-3 sm:px-4 pb-24 space-y-5 sm:space-y-6 font-['Tajawal']"
    >
      {/* 1. Slim 1-Line Header (+ conditional work-hours posture break pill) */}
      <TodayHeader
        ar={ar}
        totalCount={totalCount}
        completedCount={completedCount}
        nextPrayerLabel={data?.spaceSnapshots?.worship?.nextPrayerNameAr}
        nextPrayerTime={data?.spaceSnapshots?.worship?.nextPrayerTime}
        postureBreak={postureBreak}
        onAckPostureBreak={() => {
          const ts = recordPostureBreakNow();
          setLastPostureBreakAt(ts);
          toast.success(ar ? 'أحسنت — صحة ظهرك أولاً' : 'Nice movement break');
        }}
        onOpenDeskBreak={() => setIsDeskBreakOpen(true)}
        searchOpen={searchOpen}
        onToggleSearch={() => setSearchOpen((v) => !v)}
        onOpenPlanDay={() => setIsDayPlanningOpen(true)}
        onOpenQuickAdd={() => {
          setEditingTask(null);
          setIsQuickAddOpen(true);
        }}
        onOpenPreferences={() => setIsPreferencesOpen(true)}
      />

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-danger-border bg-danger-soft px-4 py-3 text-xs sm:text-sm font-bold text-danger-text flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="min-h-10 px-3 rounded-xl border border-danger-border cursor-pointer"
          >
            {ar ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {/* 2. Smart Conversational Hero ("بوصلة اللحظة") */}
      <TodaySmartHero
        ar={ar}
        windowMeta={currentWindow}
        isWeekend={isWeekend}
        lowEnergy={lowEnergy}
        free20Min={free20Min}
        busy={busy}
        isEmptyDay={isEmptyDay}
        isAllDone={isAllDone}
        completedCount={completedCount}
        totalCount={totalCount}
        brief={executiveBrief}
        attentionOpen={attentionOpen}
        onToggleAttention={() => setAttentionOpen((v) => !v)}
        onAttentionAction={handleAttentionAction}
        liveFeedback={liveFeedback}
        onDismissFeedback={dismissFeedback}
        candidates={heroCandidates}
        candidateIndex={candidateIndex}
        onCycleCandidate={() => setCandidateIndex((i) => i + 1)}
        pacingGuard={pacingGuard}
        onDismissPacing={() => setPacingDismissedDate(todayStr)}
        focus={getPersistedActiveFocusState()}
        tasks={insights?.tasks ?? []}
        onStartFocus={(id) =>
          void perform(async () => {
            if (!(await startTaskFocus(id))) throw new Error('Focus could not start');
          })
        }
        onPauseFocus={() =>
          void perform(async () => {
            await pauseActiveFocus();
          })
        }
        onInterruptFocus={async (title) => {
          if (actionLock.current) throw new Error('Another action is in progress');
          actionLock.current = true;
          setBusy(true);
          try {
            await captureAndStartInterruption(
              {
                title,
                spaceId: 'work',
                priority: 'medium',
                isCompleted: false,
                dueDate: todayStr,
              },
              title
            );
            await loadFeed();
          } finally {
            actionLock.current = false;
            setBusy(false);
          }
        }}
        onExecute={(item) => void handleExecuteAction(item)}
        onToggleFree20={() => {
          setFree20Min((v) => !v);
          setCandidateIndex(0);
        }}
        onToggleLowEnergy={handleToggleLowEnergy}
        onOpenRestBreak={() => setIsRestBreakOpen(true)}
        onOpenQuickAdd={() => {
          setEditingTask(null);
          setIsQuickAddOpen(true);
        }}
        onOpenSpacePicker={() => setIsSpacePickerOpen(true)}
        onOpenShutdown={() => navigate('/plans?action=shutdown')}
      />

      {/* 3 & 4. Two-Column Calm Workspace: Rhythm Timeline + Living Space Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 min-w-0">
          {isLoading && !data ? (
            <div className="space-y-3">
              <div className="h-14 rounded-2xl bg-bg-surface border border-border-default animate-pulse" />
              <div className="h-28 rounded-2xl bg-bg-surface border border-border-default animate-pulse" />
              <div className="h-14 rounded-2xl bg-bg-surface border border-border-default animate-pulse" />
            </div>
          ) : (
            <TodayRhythmTimeline
              ar={ar}
              currentWindowId={currentWindow.id}
              timeline={groupedTimeline}
              busy={busy}
              activeFocusedTaskId={getPersistedActiveFocusState().focusedTaskId}
              searchOpen={searchOpen}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              selectedSpace={selectedSpace}
              onClearFilters={handleClearFilters}
              onCloseSearch={() => setSearchOpen(false)}
              onTogglePrayer={(item) => void handleTogglePrayerItem(item)}
              onCompleteAzkar={(cat, done) => void handleToggleAzkarItem(cat, done)}
              onStartFocus={(taskId) =>
                void perform(async () => {
                  if (!(await startTaskFocus(taskId))) throw new Error('Focus could not start');
                })
              }
              onExecuteAction={(item) => void handleExecuteAction(item)}
              onAddQuranPage={(amount) => void handleAddQuranPages(amount)}
              onEditTask={(item) => void handleEditTask(item)}
              onDeferTask={(id) => void handleDeferTask(id)}
              onRemoveFromDay={(item) => void handleRemoveFromDay(item)}
              onRollOverOverdue={(target) => void handleRollOverOverdue(target)}
              onOpenSpacePicker={() => setIsSpacePickerOpen(true)}
              onOpenShutdown={() => navigate('/plans?action=shutdown')}
            />
          )}
        </div>

        <div className="lg:col-span-5 lg:sticky lg:top-6 min-w-0">
          <TodaySpaceBento
            ar={ar}
            enabledSpaces={visibleBentoSpaces}
            snapshots={data?.spaceSnapshots}
            selectedSpace={selectedSpace}
            busy={busy}
            onSelectSpace={setSelectedSpace}
            onQuickStartAzkar={(cat) => navigate(cat ? `/worship/azkar?session=${cat}` : '/worship/azkar')}
            onQuickAddQuranPage={() => void handleAddQuranPages(1)}
            onQuickStartWorkFocus={(taskId) =>
              void perform(async () => {
                if (!(await startTaskFocus(taskId))) throw new Error('Focus could not start');
              })
            }
            onOpenNutrition={() => setIsNutritionOpen(true)}
            onQuickToggleHomeTask={(taskId) =>
              void perform(async () => {
                await executeToggleTask(taskId);
                announceFeedback({
                  message: ar ? 'أحسنت — تم إنجاز مهمة المنزل' : 'Home task done',
                  tone: 'success',
                });
              })
            }
            onQuickDepositVault={(id, title, currency) =>
              void handleQuickDepositVault(id, 100, title, currency)
            }
            onQuickPayCommitment={(id, cycleKey, title) =>
              void handleQuickPayCommitment(id, cycleKey, title)
            }
            onOpenSpaceQuickSheet={(space) => setQuickSheetSpace(space)}
            onOpenPreferences={() => setIsPreferencesOpen(true)}
          />
        </div>
      </div>

      {/* Overlays & Modals */}
      <TodaySpaceQuickSheet
        ar={ar}
        activeSpace={quickSheetSpace}
        onClose={() => setQuickSheetSpace(null)}
        items={data?.items ?? []}
        snapshots={data?.spaceSnapshots}
        busy={busy}
        onTogglePrayer={(item) => void handleTogglePrayerItem(item)}
        onCompleteAzkar={(cat, done) => void handleToggleAzkarItem(cat, done)}
        onAddQuranPage={(amount) => void handleAddQuranPages(amount)}
        onLogLearning={(id, units, title) => void handleLogLearningUnit(id, units, title)}
        onToggleMilestone={(id, planTitle, msTitle) =>
          void handleToggleMilestoneQuick(id, planTitle, msTitle)
        }
        onIncrementGoalTarget={(id, delta, planTitle, targetTitle) =>
          void handleIncrementGoalTargetQuick(id, delta, planTitle, targetTitle)
        }
        onSnoozePlan={(id, planTitle) => void handleSnoozePlanQuick(id, planTitle)}
        onDepositVault={(id, amount, title, currency) =>
          void handleQuickDepositVault(id, amount, title, currency)
        }
        onPayCommitment={(id, cycleKey, title) =>
          void handleQuickPayCommitment(id, cycleKey, title)
        }
        onExecuteItem={(item) => void handleExecuteAction(item)}
        onStartFocus={(taskId) =>
          void perform(async () => {
            if (!(await startTaskFocus(taskId))) throw new Error('Focus could not start');
          })
        }
        onDeferTask={(taskId) => void handleDeferTask(taskId)}
        onOpenNutrition={() => setIsNutritionOpen(true)}
        onOpenDeskBreak={() => setIsDeskBreakOpen(true)}
      />

      <TodayRestBreakModal
        open={isRestBreakOpen}
        onOpenChange={setIsRestBreakOpen}
        defaultMinutes={rhythmOpts.restBreakMinutes}
        ar={ar}
      />

      <DeskBreakModal
        isOpen={isDeskBreakOpen}
        onClose={() => setIsDeskBreakOpen(false)}
        onComplete={() => {
          const ts = recordPostureBreakNow();
          setLastPostureBreakAt(ts);
          toast.success(ar ? 'ممتاز — تم تسجيل فاصل التمدد' : 'Stretch break logged');
        }}
      />

      <ResponsiveOverlay
        open={isNutritionOpen}
        onOpenChange={setIsNutritionOpen}
        kind="details"
        desktopVariant="modal"
        title={ar ? 'نظامي الغذائي' : 'Nutrition'}
        dir={ar ? 'rtl' : 'ltr'}
      >
        <NutritionCard />
      </ResponsiveOverlay>

      <TodayQuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onTaskCreated={async (task) => {
          const settings = await db.settings.get('current_settings');
          if (settings?.todayPreferences) {
            setPreferences(normalizeTodayPreferences(settings.todayPreferences));
          }
          setSelectedSpace('all');
          const isEnabled = !settings?.enabledSpaces || settings.enabledSpaces.includes(task.spaceId);
          toast.success(
            !isEnabled
              ? ar
                ? 'تم حفظ المهمة — فعّل مساحتها لإظهارها هنا'
                : 'Task saved'
              : task.dueDate && task.dueDate > todayStr
                ? ar
                  ? `تم حفظ المهمة ليوم ${task.dueDate}`
                  : `Saved for ${task.dueDate}`
                : ar
                  ? 'تم حفظ المهمة في مساحتها'
                  : 'Task saved'
          );
          await loadFeed();
        }}
        initialTask={editingTask}
        initialSpace={
          selectedSpace === 'all' ? insights?.enabledSpaces[0] || 'work' : selectedSpace
        }
      />

      {isPreferencesOpen && (
        <TodayPreferencesModal
          isOpen
          onClose={() => setIsPreferencesOpen(false)}
          currentPreferences={preferences}
          onSavePreferences={setPreferences}
        />
      )}

      {isWorkoutScheduleOpen && (
        <TodayWorkoutModal
          onClose={() => setIsWorkoutScheduleOpen(false)}
          onSaved={() => void loadFeed()}
        />
      )}

      {isDayPlanningOpen && insights && (
        <DayPlanningDialog
          plan={insights.dayPlan}
          tasks={insights.tasks}
          ar={ar}
          onClose={() => setIsDayPlanningOpen(false)}
          onSaved={() => void loadFeed()}
        />
      )}

      {isSpacePickerOpen && (
        <TodaySpacePickerModal
          enabledSpaces={insights?.enabledSpaces || LIFE_SPACES_CONFIG.map((s) => s.id)}
          ar={ar}
          onClose={() => setIsSpacePickerOpen(false)}
          onChanged={() => void loadFeed()}
        />
      )}

      {isSpaceManagementOpen && (
        <SpaceManagementDialog
          enabledSpaces={insights?.enabledSpaces || LIFE_SPACES_CONFIG.map((s) => s.id)}
          onClose={() => setIsSpaceManagementOpen(false)}
          onSaved={(prefs) => {
            setPreferences(normalizeTodayPreferences(prefs));
            setSelectedSpace('all');
          }}
        />
      )}
    </div>
  );
}
