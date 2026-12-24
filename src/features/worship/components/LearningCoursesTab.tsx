import React, { useMemo, useState } from 'react';
import { Button, Input, InputNumber, Progress, Segmented, Tooltip, message } from 'antd';
import {
  BookMarked,
  BookOpen,
  Calendar,
  CalendarCheck2,
  Check,
  Clock,
  GraduationCap,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { LearningItem, LearningItemType, LearningUnitLabel, WorshipSettings } from '../types';
import { computeLearningForecast, getUnitLabelAr } from '../data/worshipCalc';
import {
  getCoursesShownInToday,
  toggleCourseShownInToday,
} from '../data/worshipRepository';
import {
  DURATION_PRESET_OPTIONS,
  computeLearningWeeklyMilestones,
  computeWorshipSmartNudges,
  loadAllLearningPacingPlans,
  loadHalaqahPlan,
  previewDurationPace,
  rebalanceLearningPacingPlan,
  saveLearningPacingPlan,
  type LearningDurationPreset,
  type LearningPacingPlan,
  type WorshipSmartNudge,
} from '../data/worshipCompanionStore';
import { WorshipBottomSheet } from './WorshipBottomSheet';
import { WorshipSmartNudgeBanner } from './WorshipSmartNudgeBanner';

export interface LearningCoursesTabProps {
  todayStr: string;
  settings?: WorshipSettings;
  learningItems: LearningItem[];
  onCreateItem: (input: {
    itemType: LearningItemType;
    title: string;
    authorOrTeacher?: string;
    totalUnits: number;
    unitLabel: LearningUnitLabel;
    targetDailyUnits: number;
  }) => Promise<LearningItem | void>;
  onLogProgress: (input: {
    learningItemId: string;
    unitsCompleted: number;
    reflectionNote?: string;
  }) => Promise<void>;
  onSetCompletedUnits?: (learningItemId: string, completedUnits: number) => Promise<void>;
  onUpdateDailyPace?: (learningItemId: string, targetDailyUnits: number) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  demoPreview?: boolean;
  onExitDemoPreview?: () => void;
}

const STARTER_SUGGESTIONS: Array<{
  itemType: LearningItemType;
  title: string;
  authorOrTeacher: string;
  totalUnits: number;
  unitLabel: LearningUnitLabel;
  targetDailyUnits: number;
  preset: LearningDurationPreset;
}> = [
  {
    itemType: 'course',
    title: 'تدبر أسماء الله الحسنى',
    authorOrTeacher: 'دورة إيمانية',
    totalUnits: 20,
    unitLabel: 'lesson',
    targetDailyUnits: 1,
    preset: '1m',
  },
  {
    itemType: 'course',
    title: 'السيرة النبوية وتطبيقاتها',
    authorOrTeacher: 'دورة السيرة',
    totalUnits: 16,
    unitLabel: 'lecture',
    targetDailyUnits: 1,
    preset: '1m',
  },
  {
    itemType: 'book',
    title: 'الداء والدواء (الجواب الكافي)',
    authorOrTeacher: 'ابن القيم',
    totalUnits: 280,
    unitLabel: 'page',
    targetDailyUnits: 10,
    preset: '1m',
  },
];

function formatLastStudiedLabel(days: number | null): string {
  if (days === null) return 'لم تبدأ بعد';
  if (days === 0) return 'أنجزت اليوم';
  if (days === 1) return 'آخر متابعة أمس';
  if (days === 2) return 'منذ يومين';
  return `منذ ${days} أيام`;
}

export const LearningCoursesTab: React.FC<LearningCoursesTabProps> = ({
  todayStr,
  settings,
  learningItems,
  onCreateItem,
  onLogProgress,
  onSetCompletedUnits,
  onUpdateDailyPace,
  onDeleteItem,
  demoPreview = false,
  onExitDemoPreview,
}) => {
  const [filter, setFilter] = useState<'all' | 'course' | 'book' | 'completed'>('all');
  const [pacingPlans, setPacingPlans] = useState<Record<string, LearningPacingPlan>>(() =>
    loadAllLearningPacingPlans()
  );
  const [shownInToday, setShownInToday] = useState<string[]>(() => getCoursesShownInToday());

  // Add Sheet State
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [itemType, setItemType] = useState<LearningItemType>('course');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalUnits, setTotalUnits] = useState(20);
  const [unitLabel, setUnitLabel] = useState<LearningUnitLabel>('lesson');
  const [durationPreset, setDurationPreset] = useState<LearningDurationPreset>('1m');

  // Edit Duration / Plan Sheet for existing item
  const [planEditItem, setPlanEditItem] = useState<LearningItem | null>(null);
  const [planEditPreset, setPlanEditPreset] = useState<LearningDurationPreset>('1m');

  // Book Page Jump Sheet («وصلت لصفحة...»)
  const [bookJumpItem, setBookJumpItem] = useState<LearningItem | null>(null);
  const [bookJumpPage, setBookJumpPage] = useState<number>(1);

  // Quick Takeaway / Benefit Sheet
  const [noteItem, setNoteItem] = useState<LearningItem | null>(null);
  const [noteText, setNoteText] = useState('');

  const refreshPacingState = () => {
    setPacingPlans(loadAllLearningPacingPlans());
  };

  const selectedDurationDays =
    DURATION_PRESET_OPTIONS.find((o) => o.value === durationPreset)?.days ?? null;
  const livePacePreview = useMemo(
    () => previewDurationPace(totalUnits, selectedDurationDays, unitLabel),
    [totalUnits, selectedDurationDays, unitLabel]
  );

  const learningNudges = useMemo(() => {
    if (!settings) return [];
    const all = computeWorshipSmartNudges({
      todayStr,
      settings,
      halaqahPlan: loadHalaqahPlan(),
      hifzTrackers: [],
      quranLogs: [],
      learningItems,
      pacingPlans,
      demoPreview,
    });
    return all.filter((n) => n.category === 'learning');
  }, [todayStr, settings, learningItems, pacingPlans, demoPreview]);

  const filteredItems = useMemo(() => {
    return learningItems
      .filter((item) => {
        if (filter === 'completed') return item.status === 'completed';
        if (filter === 'course') return item.itemType === 'course' && item.status !== 'archived';
        if (filter === 'book') return item.itemType === 'book' && item.status !== 'archived';
        return item.status !== 'archived';
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status === 'completed') return b.updatedAt.localeCompare(a.updatedAt);
        if (a.status === 'completed') return 1;
        if (b.status === 'completed') return -1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [learningItems, filter]);

  const handleToggleToday = (course: LearningItem) => {
    const next = toggleCourseShownInToday(course.id);
    setShownInToday(next);
    const enabled = next.includes(course.id);
    message.success(
      enabled
        ? `ستظهر «${course.title}» في صفحة يومي المرتب`
        : `تم إخفاء «${course.title}» من صفحة يومي`
    );
  };

  const handleSubmitNew = async () => {
    if (!title.trim()) {
      message.warning('اكتب اسم الدورة أو الكتاب أولاً');
      return;
    }
    const created = await onCreateItem({
      itemType,
      title: title.trim(),
      authorOrTeacher: author.trim() || undefined,
      totalUnits: Math.max(1, totalUnits),
      unitLabel,
      targetDailyUnits: Math.max(1, livePacePreview.dailyUnits),
    });

    if (created && typeof created === 'object' && 'id' in created) {
      saveLearningPacingPlan({
        itemId: created.id,
        preset: durationPreset,
        durationDays: selectedDurationDays,
        startDate: todayStr,
        baselineUnits: 0,
      });
      refreshPacingState();
      setShownInToday(getCoursesShownInToday());
    }

    setTitle('');
    setAuthor('');
    setAddSheetOpen(false);
    message.success('تمت الإضافة وتقسيم الخطة الأسبوعية بنجاح');
  };

  const handleQuickLog = async (item: LearningItem, customUnits?: number) => {
    const step =
      customUnits ??
      (item.itemType === 'book' || item.unitLabel === 'page'
        ? Math.max(5, Math.min(10, item.targetDailyUnits || 10))
        : 1);
    await onLogProgress({
      learningItemId: item.id,
      unitsCompleted: step,
    });
    message.success(`تقبّل الله! تم تسجيل +${step} ${getUnitLabelAr(item.unitLabel)}`);
  };

  const handleEpisodeSquareClick = async (item: LearningItem, targetUnitNumber: number) => {
    if (!onSetCompletedUnits) {
      await handleQuickLog(item, 1);
      return;
    }
    const nextUnits =
      targetUnitNumber === item.completedUnits ? Math.max(0, targetUnitNumber - 1) : targetUnitNumber;
    await onSetCompletedUnits(item.id, nextUnits);
    if (nextUnits >= item.totalUnits) {
      message.success(`ما شاء الله! أتممت «${item.title}» بحمد الله`);
    }
  };

  const handleRebalance = async (
    item: LearningItem,
    plan: LearningPacingPlan,
    mode: 'distribute' | 'extend_week'
  ) => {
    const updatedPlan = rebalanceLearningPacingPlan(item, plan, mode, todayStr);
    refreshPacingState();
    const remaining = Math.max(1, item.totalUnits - item.completedUnits);
    const nextDaily = Math.max(1, Math.ceil(remaining / (updatedPlan.durationDays || 14)));
    await onUpdateDailyPace?.(item.id, nextDaily);
    message.success(
      mode === 'extend_week'
        ? 'تم مدّ الخطة أسبوعاً إضافياً لتستكمل بهدوء دون ضغط'
        : 'تمت إعادة توزيع الباقي على المدة المتبقية بنجاح'
    );
  };

  const handleSaveEditedPlan = async () => {
    if (!planEditItem) return;
    const days = DURATION_PRESET_OPTIONS.find((o) => o.value === planEditPreset)?.days ?? null;
    const prev = pacingPlans[planEditItem.id];
    saveLearningPacingPlan({
      itemId: planEditItem.id,
      preset: planEditPreset,
      durationDays: days,
      startDate: todayStr,
      baselineUnits: planEditItem.completedUnits,
      latestTakeaway: prev?.latestTakeaway,
    });
    refreshPacingState();
    if (days) {
      const rem = Math.max(1, planEditItem.totalUnits - planEditItem.completedUnits);
      await onUpdateDailyPace?.(planEditItem.id, Math.max(1, Math.ceil(rem / days)));
    }
    setPlanEditItem(null);
    message.success('تم تحديث مدة الخطة والمحطات الأسبوعية');
  };

  const handleConfirmBookJump = async () => {
    if (!bookJumpItem) return;
    const clamped = Math.max(0, Math.min(bookJumpItem.totalUnits, bookJumpPage));
    if (onSetCompletedUnits) {
      await onSetCompletedUnits(bookJumpItem.id, clamped);
    } else if (clamped > bookJumpItem.completedUnits) {
      await onLogProgress({
        learningItemId: bookJumpItem.id,
        unitsCompleted: clamped - bookJumpItem.completedUnits,
      });
    }
    message.success(`تم تحديث فاصل الكتاب إلى صفحة ${clamped}`);
    setBookJumpItem(null);
  };

  const handleSaveTakeaway = async () => {
    if (!noteItem) return;
    const prev = pacingPlans[noteItem.id] ?? {
      itemId: noteItem.id,
      preset: 'open' as const,
      durationDays: null,
      startDate: todayStr,
      baselineUnits: 0,
    };
    saveLearningPacingPlan({
      ...prev,
      latestTakeaway: noteText.trim() || undefined,
    });
    refreshPacingState();
    setNoteItem(null);
    message.success('تم حفظ الفائدة');
  };

  const handleExecuteNudge = (nudge: WorshipSmartNudge) => {
    if (nudge.learningItemId) {
      const target = learningItems.find((i) => i.id === nudge.learningItemId);
      if (target) {
        void handleQuickLog(target);
        return;
      }
    }
    if (learningItems[0]) {
      void handleQuickLog(learningItems[0]);
    } else {
      setAddSheetOpen(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* 0. SMART NUDGE BANNER (+ DEMO PREVIEW) */}
      <WorshipSmartNudgeBanner
        nudges={learningNudges}
        isDemoMode={demoPreview}
        onExitDemoMode={onExitDemoPreview}
        onExecuteNudge={handleExecuteNudge}
      />

      {/* 1. TOP FILTER & PROMINENT "+ ADD COURSE OR BOOK" BAR */}
      <div className="worship-card rounded-3xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex-1 min-w-[210px]">
          <Segmented
            block
            value={filter}
            onChange={(v) => setFilter(v as typeof filter)}
            options={[
              { value: 'all', label: 'الكل' },
              { value: 'course', label: 'دورات' },
              { value: 'book', label: 'كتب' },
              { value: 'completed', label: 'مكتمل' },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={() => setAddSheetOpen(true)}
          className="worship-btn-primary h-9 px-4 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
        >
          <Plus size={15} strokeWidth={2} />
          <span>إضافة دورة أو كتاب</span>
        </button>
      </div>

      {/* 2. ITEMS LIST OR EMPTY STATE */}
      {filteredItems.length === 0 ? (
        <div className="worship-card rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div
            className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
          >
            <GraduationCap size={24} strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
              تابع دوراتك وكتبك بمحطات أسبوعية ذكية
            </h3>
            <p className="text-xs max-w-md mx-auto leading-relaxed m-0" style={{ color: 'var(--w-text-muted)' }}>
              حدد المدة التي تريد الإنجاز فيها (أسبوعين أو شهر مثلاً)، وسيقسمها النظام تلقائياً لأهداف أسبوعية مريحة وينبهك مبكراً قبل تراكمها.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {STARTER_SUGGESTIONS.map((s) => (
              <Button
                key={s.title}
                onClick={async () => {
                  const created = await onCreateItem({
                    itemType: s.itemType,
                    title: s.title,
                    authorOrTeacher: s.authorOrTeacher,
                    totalUnits: s.totalUnits,
                    unitLabel: s.unitLabel,
                    targetDailyUnits: s.targetDailyUnits,
                  });
                  if (created && typeof created === 'object' && 'id' in created) {
                    const days = DURATION_PRESET_OPTIONS.find((o) => o.value === s.preset)?.days ?? 28;
                    saveLearningPacingPlan({
                      itemId: created.id,
                      preset: s.preset,
                      durationDays: days,
                      startDate: todayStr,
                      baselineUnits: 0,
                    });
                    refreshPacingState();
                    setShownInToday(getCoursesShownInToday());
                  }
                  message.success(`تمت إضافة «${s.title}» بخطة شهرية مقسمة`);
                }}
              >
                + {s.title}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredItems.map((item) => {
            const forecast = computeLearningForecast(item, todayStr);
            const plan = pacingPlans[item.id] ?? null;
            const ms = computeLearningWeeklyMilestones(item, plan, todayStr);
            const unitAr = getUnitLabelAr(item.unitLabel);
            const isShownInToday = shownInToday.includes(item.id);
            const isComplete = item.status === 'completed' || item.completedUnits >= item.totalUnits;
            const isBook = item.itemType === 'book' || item.unitLabel === 'page';

            // Episode cells for Courses (<= 60 exact squares; > 60 grouped)
            const blockSize =
              item.totalUnits <= 60 ? 1 : Math.max(5, Math.ceil(item.totalUnits / 30));
            const cellCount = Math.ceil(item.totalUnits / blockSize);

            return (
              <div
                key={item.id}
                className="worship-card rounded-3xl p-4 sm:p-5 space-y-3.5"
                style={{
                  borderColor: isComplete
                    ? 'var(--w-gold-border)'
                    : ms.isBehindSchedule || ms.isEarlyMidWeekWarning || forecast.needsGentleNudge
                      ? 'var(--w-gold-border)'
                      : 'var(--w-border)',
                }}
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold"
                        style={{
                          background: 'var(--w-emerald-soft)',
                          color: 'var(--w-emerald-ink)',
                        }}
                      >
                        {isBook ? (
                          <BookOpen size={12} strokeWidth={1.75} />
                        ) : (
                          <GraduationCap size={12} strokeWidth={1.75} />
                        )}
                        <span>{isBook ? 'كتاب' : 'دورة'}</span>
                      </span>

                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-semibold"
                        style={{
                          color:
                            forecast.daysSinceLastStudy !== null && forecast.daysSinceLastStudy >= 3
                              ? 'var(--w-gold-ink)'
                              : 'var(--w-text-muted)',
                        }}
                      >
                        <Clock size={11} strokeWidth={1.75} />
                        <span>{formatLastStudiedLabel(forecast.daysSinceLastStudy)}</span>
                      </span>

                      {item.authorOrTeacher && (
                        <span className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                          · {item.authorOrTeacher}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
                      {item.title}
                    </h3>
                  </div>

                  {/* Quick Card Controls */}
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {!isComplete && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlanEditItem(item);
                          setPlanEditPreset(plan?.preset ?? '1m');
                        }}
                        className="h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: 'var(--w-surface-inset)',
                          border: '1px solid var(--w-border)',
                          color: 'var(--w-text-secondary)',
                        }}
                      >
                        <Calendar size={12} strokeWidth={1.75} />
                        <span>{ms.hasDuration ? `خطة ${ms.totalWeeks} أسابيع` : 'تحديد مدة'}</span>
                      </button>
                    )}

                    {!isComplete && (
                      <Tooltip title={isShownInToday ? 'معروض في صفحة يومي المرتب' : 'إظهار في صفحة يومي المرتب'}>
                        <button
                          type="button"
                          onClick={() => handleToggleToday(item)}
                          className="h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
                          style={{
                            background: isShownInToday ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                            border: `1px solid ${isShownInToday ? 'var(--w-emerald-border)' : 'var(--w-border)'}`,
                            color: isShownInToday ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
                          }}
                        >
                          <CalendarCheck2 size={13} strokeWidth={1.75} />
                          <span>{isShownInToday ? 'في يومي' : 'أضف ليومي'}</span>
                        </button>
                      </Tooltip>
                    )}

                    <Tooltip title="تسجيل فائدة أو ملخص سطر">
                      <button
                        type="button"
                        onClick={() => {
                          setNoteItem(item);
                          setNoteText(plan?.latestTakeaway ?? '');
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
                        style={{
                          background: plan?.latestTakeaway ? 'var(--w-gold-soft)' : 'var(--w-surface-inset)',
                          border: `1px solid ${plan?.latestTakeaway ? 'var(--w-gold-border)' : 'var(--w-border)'}`,
                          color: plan?.latestTakeaway ? 'var(--w-gold-ink)' : 'var(--w-text-secondary)',
                        }}
                        aria-label="فائدة الدرس"
                      >
                        <Lightbulb size={14} strokeWidth={1.75} />
                      </button>
                    </Tooltip>

                    <Tooltip title="حذف">
                      <button
                        type="button"
                        onClick={() => void onDeleteItem(item.id)}
                        className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer opacity-65 hover:opacity-100"
                        style={{ color: 'var(--w-text-muted)' }}
                        aria-label={`حذف ${item.title}`}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {/* WEEKLY MILESTONES STRIP & EARLY DRIFT REBALANCER */}
                {ms.hasDuration && !isComplete && (
                  <div
                    className="rounded-2xl p-3 space-y-2.5"
                    style={{
                      background:
                        ms.isBehindSchedule || ms.isEarlyMidWeekWarning
                          ? 'var(--w-gold-soft)'
                          : 'var(--w-surface-inset)',
                      border: `1px solid ${
                        ms.isBehindSchedule || ms.isEarlyMidWeekWarning
                          ? 'var(--w-gold-border)'
                          : 'var(--w-border)'
                      }`,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="text-xs font-bold"
                        style={{
                          color:
                            ms.isBehindSchedule || ms.isEarlyMidWeekWarning
                              ? 'var(--w-gold-ink)'
                              : 'var(--w-text)',
                        }}
                      >
                        {ms.statusHeadline}
                      </span>
                      <span className="text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
                        {ms.pacePreviewLabel}
                      </span>
                    </div>

                    {/* Visual Week Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                      {ms.milestones.map((cell) => (
                        <div
                          key={cell.weekIndex}
                          className="px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 flex items-center gap-1"
                          style={
                            cell.state === 'done'
                              ? {
                                  background: 'var(--w-emerald)',
                                  color: '#ffffff',
                                }
                              : cell.weekIndex === ms.currentWeekIndex
                                ? {
                                    background: 'var(--w-surface)',
                                    border: '1.5px solid var(--w-gold)',
                                    color: 'var(--w-text)',
                                  }
                                : {
                                    background: 'var(--w-surface)',
                                    border: '1px solid var(--w-border)',
                                    color: 'var(--w-text-muted)',
                                  }
                          }
                        >
                          {cell.state === 'done' && <Check size={11} strokeWidth={2.5} />}
                          <span>أسبوع {cell.weekIndex}</span>
                          <span className="font-mono opacity-85">
                            ({cell.doneInThisWeek}/{cell.quotaThisWeek})
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* 1-Tap Rebalance Buttons when behind or early warning */}
                    {(ms.isBehindSchedule || ms.isEarlyMidWeekWarning) && plan && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="text-[11px] font-bold" style={{ color: 'var(--w-gold-ink)' }}>
                          إعادة توازن الخطة:
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRebalance(item, plan, 'distribute')}
                          className="h-7 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            background: 'var(--w-surface)',
                            border: '1px solid var(--w-border)',
                            color: 'var(--w-text)',
                          }}
                        >
                          <RotateCcw size={11} strokeWidth={1.75} />
                          <span>وزّع الباقي على المدة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRebalance(item, plan, 'extend_week')}
                          className="h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer"
                          style={{
                            background: 'var(--w-surface)',
                            border: '1px solid var(--w-border)',
                            color: 'var(--w-emerald-ink)',
                          }}
                        >
                          + مدّ المهلة أسبوعاً
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* TAILORED PRIMARY ACTION: BOOK BOOKMARK vs COURSE NEXT LECTURE */}
                {isBook ? (
                  <div className="space-y-2.5">
                    <div
                      className="rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                      style={{ background: 'var(--w-surface-inset)', border: '1px solid var(--w-border)' }}
                    >
                      <div className="flex items-center gap-2">
                        <BookMarked size={17} strokeWidth={1.75} style={{ color: 'var(--w-emerald)' }} />
                        <div>
                          <div className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                            {isComplete
                              ? `أتممت قراءة الكتاب (${item.totalUnits} صفحة)`
                              : `فاصل الكتاب: صفحة ${item.completedUnits} من ${item.totalUnits}`}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                            نسبة الإنجاز: {forecast.percent}%
                          </div>
                        </div>
                      </div>

                      {!isComplete && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setBookJumpItem(item);
                              setBookJumpPage(item.completedUnits);
                            }}
                            className="h-8 px-2.5 rounded-xl text-xs font-bold cursor-pointer"
                            style={{
                              background: 'var(--w-surface)',
                              border: '1px solid var(--w-border)',
                              color: 'var(--w-text)',
                            }}
                          >
                            وصِلت لصفحة...
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickLog(item, 5)}
                            className="h-8 px-2.5 rounded-xl text-xs font-bold cursor-pointer"
                            style={{
                              background: 'var(--w-surface)',
                              border: '1px solid var(--w-border)',
                              color: 'var(--w-emerald-ink)',
                            }}
                          >
                            +5 ص
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickLog(item, 10)}
                            className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold cursor-pointer active:scale-95"
                          >
                            +10 ص
                          </button>
                        </div>
                      )}
                    </div>

                    <Progress
                      percent={forecast.percent}
                      showInfo={false}
                      strokeColor={isComplete ? 'var(--w-gold)' : 'var(--w-emerald)'}
                      trailColor="var(--w-surface-inset)"
                      size="small"
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Direct Next Lecture Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
                        {isComplete
                          ? `مكتمل بالكامل (${item.totalUnits} ${unitAr})`
                          : `القادم: ${unitAr} #${item.completedUnits + 1} من ${item.totalUnits} (${forecast.percent}%)`}
                      </span>

                      {!isComplete && (
                        <button
                          type="button"
                          onClick={() => void handleQuickLog(item, 1)}
                          className="worship-btn-primary h-8 px-3.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <Play size={12} strokeWidth={2} />
                          <span>أنجزت {unitAr} #{item.completedUnits + 1}</span>
                        </button>
                      )}
                    </div>

                    {/* Numbered Episode Grid */}
                    <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                      {Array.from({ length: cellCount }).map((_, idx) => {
                        const endUnit = Math.min(item.totalUnits, (idx + 1) * blockSize);
                        const startUnit = idx * blockSize + 1;
                        const done = item.completedUnits >= endUnit;
                        const isNext =
                          !done && item.completedUnits >= startUnit - 1 && item.completedUnits < endUnit;
                        const label = String(endUnit);

                        return (
                          <Tooltip
                            key={idx}
                            title={
                              blockSize === 1
                                ? `${unitAr} ${endUnit}${done ? ' (مُنجز — اضغط للإلغاء)' : ' — اضغط للتعليم'}`
                                : `${startUnit}–${endUnit} ${unitAr}`
                            }
                          >
                            <button
                              type="button"
                              onClick={() => void handleEpisodeSquareClick(item, endUnit)}
                              className="h-8 rounded-xl text-[11px] font-mono font-bold flex items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-90"
                              style={
                                done
                                  ? {
                                      background: 'var(--w-emerald)',
                                      color: '#ffffff',
                                      border: '1px solid var(--w-emerald)',
                                    }
                                  : isNext
                                    ? {
                                        background: 'var(--w-gold-soft)',
                                        color: 'var(--w-gold-ink)',
                                        border: '1.5px solid var(--w-gold)',
                                      }
                                    : {
                                        background: 'var(--w-surface-inset)',
                                        color: 'var(--w-text-muted)',
                                        border: '1px solid var(--w-border)',
                                      }
                              }
                            >
                              {done && blockSize === 1 && cellCount <= 30 ? (
                                <Check size={12} strokeWidth={2.5} />
                              ) : (
                                <span>{label}</span>
                              )}
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Saved Takeaway Gem if present */}
                {plan?.latestTakeaway && (
                  <div
                    onClick={() => {
                      setNoteItem(item);
                      setNoteText(plan.latestTakeaway ?? '');
                    }}
                    className="rounded-xl px-3 py-2 text-xs flex items-center gap-2 cursor-pointer"
                    style={{
                      background: 'var(--w-surface-inset)',
                      border: '1px dashed var(--w-gold-border)',
                      color: 'var(--w-text-secondary)',
                    }}
                  >
                    <Lightbulb size={13} strokeWidth={1.75} style={{ color: 'var(--w-gold)' }} className="shrink-0" />
                    <span className="truncate">فائدة: {plan.latestTakeaway}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ================= SHEET 1: ADD COURSE OR BOOK WITH SMART DURATION ================= */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="إضافة دورة أو كتاب بخطة ذكية"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={() => void handleSubmitNew()}>
              حفظ وتقسيم الهدف
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Segmented
            block
            value={itemType}
            onChange={(val) => {
              const nextType = val as LearningItemType;
              setItemType(nextType);
              if (nextType === 'book') {
                setUnitLabel('page');
                setTotalUnits(200);
              } else {
                setUnitLabel('lesson');
                setTotalUnits(20);
              }
            }}
            options={[
              { value: 'course', label: '🎓 دورة / سلسلة دروس' },
              { value: 'book', label: '📖 كتاب للقراءة' },
            ]}
          />

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              {itemType === 'book' ? 'اسم الكتاب' : 'اسم الدورة أو السلسلة'}
            </label>
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onPressEnter={() => void handleSubmitNew()}
              placeholder={
                itemType === 'book'
                  ? 'مثال: الداء والدواء، الرحيق المختوم...'
                  : 'مثال: شرح كتاب التوحيد، فقه العبادات...'
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                {itemType === 'book' ? 'إجمالي الصفحات' : 'عدد المحاضرات / الدروس'}
              </label>
              <InputNumber
                className="w-full"
                min={1}
                max={5000}
                value={totalUnits}
                onChange={(v) => setTotalUnits(v || 1)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الشيخ / المؤلف (اختياري)
              </label>
              <Input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="اختياري"
              />
            </div>
          </div>

          {/* 1-Tap Duration Selector + Auto Weekly Milestone Preview */}
          <div className="space-y-2">
            <label className="block text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
              عايز تخلصها في قد إيه؟ (لتقسيمها لمحطات أسبوعية صغيرة)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESET_OPTIONS.map((opt) => {
                const active = durationPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDurationPreset(opt.value)}
                    className="h-8 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all"
                    style={{
                      background: active ? 'var(--w-emerald)' : 'var(--w-surface-inset)',
                      color: active ? '#ffffff' : 'var(--w-text-secondary)',
                      border: `1px solid ${active ? 'var(--w-emerald)' : 'var(--w-border)'}`,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Live Smart Auto-Pace Preview */}
            <div
              className="rounded-2xl p-3 text-xs font-bold flex items-center gap-2"
              style={{
                background: 'var(--w-emerald-soft)',
                border: '1px solid var(--w-emerald-border)',
                color: 'var(--w-emerald-ink)',
              }}
            >
              <CalendarCheck2 size={15} strokeWidth={1.75} className="shrink-0" />
              <span>{livePacePreview.summaryText}</span>
            </div>
          </div>
        </div>
      </WorshipBottomSheet>

      {/* ================= SHEET 2: EDIT DURATION / PACING FOR EXISTING ITEM ================= */}
      <WorshipBottomSheet
        open={Boolean(planEditItem)}
        onClose={() => setPlanEditItem(null)}
        title={planEditItem ? `ضبط مدة «${planEditItem.title}»` : 'ضبط المدة'}
        footer={
          <>
            <Button onClick={() => setPlanEditItem(null)}>إلغاء</Button>
            <Button type="primary" onClick={() => void handleSaveEditedPlan()}>
              تحديث الخطة
            </Button>
          </>
        }
      >
        {planEditItem && (
          <div className="space-y-4">
            <div className="text-xs" style={{ color: 'var(--w-text-secondary)' }}>
              المتبقي حالياً:{' '}
              <strong className="font-mono">
                {Math.max(0, planEditItem.totalUnits - planEditItem.completedUnits)}
              </strong>{' '}
              {getUnitLabelAr(planEditItem.unitLabel)} — اختر المدة المطلوبة لإنجاز الباقي:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESET_OPTIONS.map((opt) => {
                const active = planEditPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPlanEditPreset(opt.value)}
                    className="h-8 px-3 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      background: active ? 'var(--w-emerald)' : 'var(--w-surface-inset)',
                      color: active ? '#ffffff' : 'var(--w-text-secondary)',
                      border: `1px solid ${active ? 'var(--w-emerald)' : 'var(--w-border)'}`,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div
              className="rounded-2xl p-3 text-xs font-bold"
              style={{
                background: 'var(--w-emerald-soft)',
                border: '1px solid var(--w-emerald-border)',
                color: 'var(--w-emerald-ink)',
              }}
            >
              {
                previewDurationPace(
                  Math.max(1, planEditItem.totalUnits - planEditItem.completedUnits),
                  DURATION_PRESET_OPTIONS.find((o) => o.value === planEditPreset)?.days ?? null,
                  planEditItem.unitLabel
                ).summaryText
              }
            </div>
          </div>
        )}
      </WorshipBottomSheet>

      {/* ================= SHEET 3: BOOK PAGE JUMPER («وصلت لصفحة...») ================= */}
      <WorshipBottomSheet
        open={Boolean(bookJumpItem)}
        onClose={() => setBookJumpItem(null)}
        title={bookJumpItem ? `تحديث فاصل «${bookJumpItem.title}»` : 'فاصل الكتاب'}
        footer={
          <>
            <Button onClick={() => setBookJumpItem(null)}>إلغاء</Button>
            <Button type="primary" onClick={() => void handleConfirmBookJump()}>
              حفظ الصفحة
            </Button>
          </>
        }
      >
        {bookJumpItem && (
          <div className="space-y-3">
            <label className="block text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
              اكتب رقم الصفحة التي وصلت إليها (من ١ إلى {bookJumpItem.totalUnits}):
            </label>
            <InputNumber
              className="w-full"
              size="large"
              min={0}
              max={bookJumpItem.totalUnits}
              value={bookJumpPage}
              onChange={(v) => setBookJumpPage(Number(v) || 0)}
            />
            {bookJumpPage > bookJumpItem.completedUnits && (
              <div className="text-xs font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
                سيتم تسجيل قراءة +{bookJumpPage - bookJumpItem.completedUnits} صفحة اليوم.
              </div>
            )}
          </div>
        )}
      </WorshipBottomSheet>

      {/* ================= SHEET 4: QUICK 1-LINE TAKEAWAY ================= */}
      <WorshipBottomSheet
        open={Boolean(noteItem)}
        onClose={() => setNoteItem(null)}
        title="تسجيل فائدة أو ملخص سطر"
        footer={
          <>
            <Button onClick={() => setNoteItem(null)}>إلغاء</Button>
            <Button type="primary" onClick={() => void handleSaveTakeaway()}>
              حفظ الفائدة
            </Button>
          </>
        }
      >
        <Input.TextArea
          rows={3}
          placeholder="اكتب فائدة سريعة أو فكرة استوقفتك في الدرس أو الكتاب..."
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
        />
      </WorshipBottomSheet>
    </div>
  );
};
