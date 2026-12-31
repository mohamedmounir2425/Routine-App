import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  BookMarked,
  BookOpen,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronDown,
  Clock,
  GraduationCap,
  Lightbulb,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Trash2,
  Sparkles,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  createLearningItem,
  deleteLearningItem,
  getCoursesShownInToday,
  logLearningProgress,
  setLearningCompletedUnits,
  setLearningItemStatus,
  toggleCourseShownInToday,
  updateLearningItem,
  updateLearningItemDailyPace,
} from '../../db/learningQueries';
import {
  DURATION_PRESET_OPTIONS,
  computeLearningForecast,
  computeLearningWeeklyMilestones,
  getUnitLabelAr,
  loadAllLearningPacingPlans,
  previewDurationPace,
  rebalanceLearningPacingPlan,
  saveLearningPacingPlan,
  type LearningDurationPreset,
  type LearningPacingPlan,
} from '../../db/learningPacingStore';
import {
  PLAN_META_CHANGED_EVENT,
  isWipBannerSnoozed,
  snoozeWipBanner,
} from '../../db/planMetaStore';
import type {
  GoalPlan,
  LearningItem,
  LearningItemStatus,
  LearningItemType,
  LearningUnitLabel,
  LifeSpaceId,
} from '../../types';
import { getLocalDateString } from '../../utils/dateUtils';
import { celebrateCalmly } from '../../utils/celebrate';
import { cn } from '../../lib/utils';
import { ConfirmOverlay, ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSelectPicker,
  FormSummaryPill,
  useFormFocusSection,
} from '../ui/form-primitives';
import { blurActiveElement } from '../../hooks/useVisualViewport';

export interface UnifiedLearningHubProps {
  /** When set (e.g. 'worship'), locks view to that space and hides the space filter bar. */
  lockedSpaceId?: LifeSpaceId;
  todayStr?: string;
  /** Optional callback triggered after any mutation (e.g. to refresh Worship snapshot). */
  onChanged?: () => void;
  /** Optional slot rendered at the top (e.g. WorshipSmartNudgeBanner). */
  headerSlot?: React.ReactNode;
  /** Optional search query forwarded from space floating search pill. */
  searchQuery?: string;
  /** Incrementing signal to open the create form externally (e.g. Hub +). */
  openCreateSignal?: number;
  /** Incrementing signal to open the filter sheet externally (e.g. floating pill). */
  openFiltersSignal?: number;
  /** Reports active filter count for floating pill badge. */
  onFilterCountChange?: (count: number) => void;
  /** Hides top filter chips on mobile when using a bottom-tab filter sheet. */
  hideMobileTopFilters?: boolean;
  /** Optional controlled space filter (e.g. synced with URL search params). */
  externalSpaceFilter?: 'all' | 'worship' | 'work' | 'personal';
  onSpaceFilterChange?: (next: 'all' | 'worship' | 'work' | 'personal') => void;
}

const SPACE_META: Record<string, { label: string; badgeClass: string }> = {
  worship: {
    label: 'العبادات',
    badgeClass: 'bg-success-soft text-success-text border-success-border',
  },
  work: {
    label: 'العمل والتعلم',
    badgeClass: 'bg-info-soft text-info-text border-info-border',
  },
  personal: {
    label: 'شخصي',
    badgeClass: 'bg-space-soft text-space-text border-space-border',
  },
  plans: {
    label: 'الخطط',
    badgeClass: 'bg-space-soft text-space-text border-space-border',
  },
  health: {
    label: 'الصحة',
    badgeClass: 'bg-success-soft text-success-text border-success-border',
  },
  home: {
    label: 'المنزل',
    badgeClass: 'bg-warning-soft text-warning-text border-warning-border',
  },
};

const SPACE_FILTER_OPTIONS: Array<{ id: 'all' | 'worship' | 'work' | 'personal'; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'worship', label: 'العبادات' },
  { id: 'work', label: 'العمل والتعلم' },
  { id: 'personal', label: 'شخصي' },
];

const CREATE_SPACE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'worship', label: 'العبادات' },
  { id: 'work', label: 'العمل والتعلم' },
  { id: 'personal', label: 'شخصي' },
];

const STATUS_FILTER_OPTIONS: Array<{ id: 'all' | 'active' | 'later' | 'completed'; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'active', label: 'نشط' },
  { id: 'later', label: 'في الانتظار' },
  { id: 'completed', label: 'مكتمل' },
];

const STARTER_SUGGESTIONS: Array<{
  itemType: LearningItemType;
  spaceId: string;
  title: string;
  authorOrTeacher: string;
  totalUnits: number;
  unitLabel: LearningUnitLabel;
  preset: LearningDurationPreset;
}> = [
  {
    itemType: 'course',
    spaceId: 'worship',
    title: 'دورة علمية أو تفسير',
    authorOrTeacher: 'مسار معرفي',
    totalUnits: 20,
    unitLabel: 'lesson',
    preset: '1m',
  },
  {
    itemType: 'course',
    spaceId: 'work',
    title: 'تطوير مهارة تقنية',
    authorOrTeacher: 'مسار مهني',
    totalUnits: 16,
    unitLabel: 'lecture',
    preset: '1m',
  },
  {
    itemType: 'book',
    spaceId: 'worship',
    title: 'كتاب تقرأه حالياً',
    authorOrTeacher: 'قراءة يومية',
    totalUnits: 280,
    unitLabel: 'page',
    preset: '2m',
  },
];

function formatLastStudiedLabel(days: number | null): string {
  if (days === null) return 'لم تبدأ بعد';
  if (days === 0) return 'أنجزت اليوم';
  if (days === 1) return 'آخر متابعة أمس';
  if (days === 2) return 'منذ يومين';
  return `منذ ${days} أيام`;
}

export const UnifiedLearningHub: React.FC<UnifiedLearningHubProps> = ({
  lockedSpaceId,
  todayStr: propTodayStr,
  onChanged,
  headerSlot,
  searchQuery = '',
  openCreateSignal = 0,
  openFiltersSignal = 0,
  onFilterCountChange,
  hideMobileTopFilters = false,
  externalSpaceFilter,
  onSpaceFilterChange,
}) => {
  const todayStr = useMemo(() => propTodayStr || getLocalDateString(), [propTodayStr]);
  const [items, setItems] = useState<LearningItem[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [pacingPlans, setPacingPlans] = useState<Record<string, LearningPacingPlan>>(() =>
    loadAllLearningPacingPlans()
  );
  const [shownInToday, setShownInToday] = useState<string[]>(() => getCoursesShownInToday());
  const [wipSnoozed, setWipSnoozed] = useState<boolean>(() => isWipBannerSnoozed('learning'));

  // Filters
  const [internalSpaceFilter, setInternalSpaceFilter] = useState<'all' | 'worship' | 'work' | 'personal'>('all');
  const spaceFilter = externalSpaceFilter ?? internalSpaceFilter;
  const setSpaceFilter = (next: 'all' | 'worship' | 'work' | 'personal') => {
    setInternalSpaceFilter(next);
    onSpaceFilterChange?.(next);
  };
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'later' | 'completed'>('all');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Expanded episode grids (CLOSED by default for calm UX)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Inline book page jump
  const [jumpOpenId, setJumpOpenId] = useState<string | null>(null);
  const [jumpValue, setJumpValue] = useState<string>('');

  // Add/Edit ResponsiveOverlay
  const focus = useFormFocusSection<'pacing' | 'linking' | 'author'>(null);
  const [discardFormOpen, setDiscardFormOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<LearningItem | null>(null);
  const [formType, setFormType] = useState<LearningItemType>('course');
  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formSpaceId, setFormSpaceId] = useState<string>(lockedSpaceId ?? 'worship');
  const [formPlanId, setFormPlanId] = useState<string>('');
  const [formTotalUnits, setFormTotalUnits] = useState<number>(20);
  const [formUnitLabel, setFormUnitLabel] = useState<LearningUnitLabel>('lesson');
  const [formStatus, setFormStatus] = useState<'active' | 'later'>('active');
  const [formPreset, setFormPreset] = useState<LearningDurationPreset>('1m');
  const [formInitialSnapshot, setFormInitialSnapshot] = useState<string>('');

  // Takeaway Overlay
  const [noteItem, setNoteItem] = useState<LearningItem | null>(null);
  const [noteText, setNoteText] = useState('');

  // Delete ConfirmOverlay
  const [deleteTarget, setDeleteTarget] = useState<LearningItem | null>(null);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [allItems, allPlans] = await Promise.all([
        lockedSpaceId
          ? db.learningItems.where('spaceId').equals(lockedSpaceId).toArray()
          : db.learningItems.toArray(),
        db.plans.toArray(),
      ]);
      return { allItems, allPlans };
    }).subscribe({
      next: ({ allItems, allPlans }) => {
        setItems(allItems.filter((i) => i.status !== 'archived'));
        setPlans(allPlans);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load learning items:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [lockedSpaceId]);

  useEffect(() => {
    const onMetaChange = () => setWipSnoozed(isWipBannerSnoozed('learning'));
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMetaChange);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMetaChange);
  }, []);

  const planMap = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);

  const activeItemsCount = useMemo(
    () => items.filter((i) => i.status === 'active' && i.completedUnits < i.totalUnits).length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('ar');
    return items
      .filter((item) => {
        if (!lockedSpaceId && spaceFilter !== 'all') {
          if (spaceFilter === 'personal') {
            if (item.spaceId === 'worship' || item.spaceId === 'work') return false;
          } else if (item.spaceId !== spaceFilter) {
            return false;
          }
        }
        if (statusFilter === 'completed') {
          if (!(item.status === 'completed' || item.completedUnits >= item.totalUnits)) return false;
        } else if (statusFilter === 'active') {
          if (!(item.status === 'active' && item.completedUnits < item.totalUnits)) return false;
        } else if (statusFilter === 'later') {
          if (item.status !== 'later') return false;
        }
        if (!q) return true;
        const haystack = `${item.title} ${item.authorOrTeacher ?? ''}`.toLocaleLowerCase('ar');
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const order = (i: LearningItem) => {
          if (i.status === 'active' && i.completedUnits < i.totalUnits) return 0;
          if (i.status === 'later') return 1;
          return 2;
        };
        const diff = order(a) - order(b);
        if (diff !== 0) return diff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [items, lockedSpaceId, spaceFilter, statusFilter, searchQuery]);

  useEffect(() => {
    if (!onFilterCountChange) return;
    const count = (!lockedSpaceId && spaceFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);
    onFilterCountChange(count);
  }, [onFilterCountChange, lockedSpaceId, spaceFilter, statusFilter]);

  useEffect(() => {
    if (openFiltersSignal > 0) setFilterSheetOpen(true);
  }, [openFiltersSignal]);

  useEffect(() => {
    if (openCreateSignal > 0) openCreateForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const selectedDurationDays =
    DURATION_PRESET_OPTIONS.find((o) => o.value === formPreset)?.days ?? null;
  const livePacePreview = useMemo(
    () => previewDurationPace(formTotalUnits, selectedDurationDays, formUnitLabel),
    [formTotalUnits, selectedDurationDays, formUnitLabel]
  );

  const openCreateForm = (defaults?: Partial<typeof STARTER_SUGGESTIONS[number]>) => {
    focus.closeSection();
    setDiscardFormOpen(false);
    const nextType = defaults?.itemType ?? 'course';
    const nextTitle = defaults?.title ?? '';
    const nextAuthor = defaults?.authorOrTeacher ?? '';
    const nextSpace = lockedSpaceId ?? defaults?.spaceId ?? (spaceFilter === 'all' ? 'worship' : spaceFilter);
    const nextTotal = defaults?.totalUnits ?? (nextType === 'book' ? 200 : 20);
    const nextUnit = defaults?.unitLabel ?? (nextType === 'book' ? 'page' : 'lesson');
    const nextPreset = defaults?.preset ?? '1m';

    setEditingItem(null);
    setFormType(nextType);
    setFormTitle(nextTitle);
    setFormAuthor(nextAuthor);
    setFormSpaceId(nextSpace);
    setFormPlanId('');
    setFormTotalUnits(nextTotal);
    setFormUnitLabel(nextUnit);
    setFormStatus('active');
    setFormPreset(nextPreset);
    setFormInitialSnapshot(
      JSON.stringify({ nextType, nextTitle, nextAuthor, nextSpace, planId: '', nextTotal, nextUnit, status: 'active', nextPreset })
    );
    setFormOpen(true);
  };

  const openEditForm = (item: LearningItem) => {
    focus.closeSection();
    setDiscardFormOpen(false);
    const existingPlan = pacingPlans[item.id];
    const nextStatus = item.status === 'later' ? 'later' : 'active';
    const nextPreset = existingPlan?.preset ?? '1m';

    setEditingItem(item);
    setFormType(item.itemType);
    setFormTitle(item.title);
    setFormAuthor(item.authorOrTeacher ?? '');
    setFormSpaceId(item.spaceId);
    setFormPlanId(item.goalPlanId ?? '');
    setFormTotalUnits(item.totalUnits);
    setFormUnitLabel(item.unitLabel);
    setFormStatus(nextStatus);
    setFormPreset(nextPreset);
    setFormInitialSnapshot(
      JSON.stringify({
        nextType: item.itemType,
        nextTitle: item.title,
        nextAuthor: item.authorOrTeacher ?? '',
        nextSpace: item.spaceId,
        planId: item.goalPlanId ?? '',
        nextTotal: item.totalUnits,
        nextUnit: item.unitLabel,
        status: nextStatus,
        nextPreset,
      })
    );
    setFormOpen(true);
  };

  const isFormDirty = useMemo(() => {
    if (!formOpen || !formInitialSnapshot) return false;
    return (
      JSON.stringify({
        nextType: formType,
        nextTitle: formTitle,
        nextAuthor: formAuthor,
        nextSpace: formSpaceId,
        planId: formPlanId,
        nextTotal: formTotalUnits,
        nextUnit: formUnitLabel,
        status: formStatus,
        nextPreset: formPreset,
      }) !== formInitialSnapshot
    );
  }, [formOpen, formInitialSnapshot, formType, formTitle, formAuthor, formSpaceId, formPlanId, formTotalUnits, formUnitLabel, formStatus, formPreset]);

  const forceCloseForm = () => {
    blurActiveElement();
    focus.closeSection();
    setDiscardFormOpen(false);
    setFormOpen(false);
  };

  const requestCloseForm = () => {
    if (isFormDirty) {
      blurActiveElement();
      setDiscardFormOpen(true);
      return;
    }
    forceCloseForm();
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      toast.warning('اكتب اسم الدورة أو الكتاب أولاً');
      return;
    }

    const days = DURATION_PRESET_OPTIONS.find((o) => o.value === formPreset)?.days ?? null;

    if (editingItem) {
      await updateLearningItem(editingItem.id, {
        title: formTitle.trim(),
        authorOrTeacher: formAuthor.trim() || null,
        spaceId: lockedSpaceId ?? formSpaceId,
        goalPlanId: formPlanId || null,
        totalUnits: Math.max(1, formTotalUnits),
        unitLabel: formUnitLabel,
        status:
          editingItem.completedUnits >= Math.max(1, formTotalUnits) ? 'completed' : formStatus,
        targetDailyUnits: Math.max(1, livePacePreview.dailyUnits),
      });
      const prev = pacingPlans[editingItem.id];
      saveLearningPacingPlan({
        itemId: editingItem.id,
        preset: formPreset,
        durationDays: days,
        startDate: todayStr,
        baselineUnits: editingItem.completedUnits,
        latestTakeaway: prev?.latestTakeaway,
      });
      toast.success('تم تحديث بيانات الدورة بنجاح');
    } else {
      const created = await createLearningItem({
        itemType: formType,
        title: formTitle.trim(),
        authorOrTeacher: formAuthor.trim() || undefined,
        spaceId: lockedSpaceId ?? formSpaceId,
        goalPlanId: formPlanId || null,
        totalUnits: Math.max(1, formTotalUnits),
        unitLabel: formUnitLabel,
        status: formStatus,
        targetDailyUnits: Math.max(1, livePacePreview.dailyUnits),
      });
      saveLearningPacingPlan({
        itemId: created.id,
        preset: formPreset,
        durationDays: days,
        startDate: todayStr,
        baselineUnits: 0,
      });
      toast.success(
        formStatus === 'later'
          ? 'تمت الإضافة لقائمة الانتظار بهدوء'
          : 'تمت الإضافة وتقسيم المحطات الأسبوعية بنجاح'
      );
      if (activeItemsCount >= 2 && formStatus === 'active') {
        toast('عندك أكتر من دورتين نشطتين — تقدر تركن واحدة للانتظار في أي وقت');
      }
    }

    setPacingPlans(loadAllLearningPacingPlans());
    setShownInToday(getCoursesShownInToday());
    forceCloseForm();
    onChanged?.();
  };

  const handleQuickLog = async (item: LearningItem, units: number) => {
    const prevUnits = item.completedUnits;
    const res = await logLearningProgress({
      learningItemId: item.id,
      unitsCompleted: units,
      logDate: todayStr,
    });
    if (!res) return;
    const unitAr = getUnitLabelAr(item.unitLabel);
    const finished = res.item.completedUnits >= res.item.totalUnits;

    if (finished) {
      celebrateCalmly('goal');
      toast.success(`مبارك الإنجاز! أتممت «${item.title}» بحمد الله`);
    } else {
      toast.success(`عاش! +${units} ${unitAr} في «${item.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void setLearningCompletedUnits({
              learningItemId: item.id,
              completedUnits: prevUnits,
              logDate: todayStr,
            }).then(() => onChanged?.());
          },
        },
      });
    }
    onChanged?.();
  };

  const handleToggleStatus = async (item: LearningItem) => {
    const prevStatus = item.status;
    const nextStatus: LearningItemStatus = prevStatus === 'later' ? 'active' : 'later';
    await setLearningItemStatus(item.id, nextStatus);
    toast(
      nextStatus === 'later'
        ? `تم نقل «${item.title}» لقائمة الانتظار لحماية تركيزك`
        : `تم تفعيل «${item.title}» للتركيز الآن`,
      {
        action: {
          label: 'تراجع',
          onClick: () => {
            void setLearningItemStatus(item.id, prevStatus).then(() => onChanged?.());
          },
        },
      }
    );
    onChanged?.();
  };

  const handleToggleToday = (item: LearningItem) => {
    const next = toggleCourseShownInToday(item.id);
    setShownInToday(next);
    const enabled = next.includes(item.id);
    toast.success(
      enabled ? `ستظهر «${item.title}» في صفحة اليوم` : `تم إخفاء «${item.title}» من صفحة اليوم`
    );
  };

  const handleRebalance = async (
    item: LearningItem,
    plan: LearningPacingPlan,
    mode: 'distribute' | 'extend_week'
  ) => {
    const updated = rebalanceLearningPacingPlan(item, plan, mode, todayStr);
    setPacingPlans(loadAllLearningPacingPlans());
    const remaining = Math.max(1, item.totalUnits - item.completedUnits);
    await updateLearningItemDailyPace(item.id, Math.max(1, Math.ceil(remaining / (updated.durationDays || 14))));
    toast.success(
      mode === 'extend_week'
        ? 'تم مدّ المهلة أسبوعاً إضافياً لتكمل على راحتك'
        : 'تم توزيع الباقي بهدوء على المدة المتبقية'
    );
    onChanged?.();
  };

  const handleConfirmJump = async (item: LearningItem) => {
    const num = Number(jumpValue);
    if (!Number.isFinite(num)) {
      setJumpOpenId(null);
      return;
    }
    const clamped = Math.max(0, Math.min(item.totalUnits, Math.round(num)));
    await setLearningCompletedUnits({ learningItemId: item.id, completedUnits: clamped, logDate: todayStr });
    if (clamped >= item.totalUnits) {
      celebrateCalmly('goal');
      toast.success(`مبارك! أتممت قراءة «${item.title}» بالكامل`);
    } else {
      toast.success(`تم تحديث الفاصل إلى صفحة ${clamped}`);
    }
    setJumpOpenId(null);
    setJumpValue('');
    onChanged?.();
  };

  const handleEpisodeSquareClick = async (item: LearningItem, unitNumber: number) => {
    const nextUnits = unitNumber === item.completedUnits ? Math.max(0, unitNumber - 1) : unitNumber;
    await setLearningCompletedUnits({ learningItemId: item.id, completedUnits: nextUnits, logDate: todayStr });
    if (nextUnits >= item.totalUnits) {
      celebrateCalmly('goal');
      toast.success(`مبارك الإنجاز! أتممت «${item.title}» بحمد الله`);
    }
    onChanged?.();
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
    saveLearningPacingPlan({ ...prev, latestTakeaway: noteText.trim() || undefined });
    setPacingPlans(loadAllLearningPacingPlans());
    setNoteItem(null);
    toast.success('تم حفظ الفائدة');
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    await deleteLearningItem(deleteTarget.id);
    setPacingPlans(loadAllLearningPacingPlans());
    setDeleteTarget(null);
    toast.success('تم الحذف');
    onChanged?.();
  };

  const handleStarterQuickAdd = async (s: (typeof STARTER_SUGGESTIONS)[number]) => {
    const created = await createLearningItem({
      itemType: s.itemType,
      title: s.title,
      authorOrTeacher: s.authorOrTeacher,
      spaceId: lockedSpaceId ?? s.spaceId,
      totalUnits: s.totalUnits,
      unitLabel: s.unitLabel,
      status: activeItemsCount >= 2 ? 'later' : 'active',
    });
    const days = DURATION_PRESET_OPTIONS.find((o) => o.value === s.preset)?.days ?? 28;
    saveLearningPacingPlan({
      itemId: created.id,
      preset: s.preset,
      durationDays: days,
      startDate: todayStr,
      baselineUnits: 0,
    });
    setPacingPlans(loadAllLearningPacingPlans());
    setShownInToday(getCoursesShownInToday());
    toast.success(`تمت إضافة «${s.title}»`);
    onChanged?.();
  };

  return (
    <div className="space-y-4 font-['Tajawal']" dir="rtl">
      {headerSlot}

      {/* Soft Anti-Burnout WIP Banner (only when > 2 active courses) */}
      <AnimatePresence>
        {activeItemsCount > 2 && !wipSnoozed && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-2xl border border-warning-border bg-warning-soft/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-black text-warning-text">
                <Sparkles className="size-4 shrink-0" />
                <span>لحماية تركيزك من التشتت</span>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                عندك <strong className="font-mono">{activeItemsCount}</strong> دورات وكتب مفتوحة في نفس الوقت.
                التركيز على <strong>دورتين بس</strong> يخلّيك تخلصهم أسرع وبمتعة أكبر.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className="min-h-11 px-3.5 rounded-xl bg-bg-surface border border-warning-border text-xs font-bold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
              >
                ترتيب قائمة الانتظار
              </button>
              <button
                type="button"
                onClick={() => {
                  snoozeWipBanner('learning', 48);
                  setWipSnoozed(true);
                }}
                className="min-h-11 px-3 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
              >
                تجاهل مؤقتاً
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter & Primary Add Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {hideMobileTopFilters && (spaceFilter !== 'all' || statusFilter !== 'all') && (
          <div className="flex md:hidden items-center gap-2">
            <div className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-space-border bg-space-soft ps-3 pe-1.5 text-xs font-bold text-space-text">
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                className="inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="size-3.5 shrink-0" />
                <span>
                  {[
                    !lockedSpaceId && spaceFilter !== 'all'
                      ? SPACE_FILTER_OPTIONS.find((o) => o.id === spaceFilter)?.label
                      : null,
                    statusFilter !== 'all'
                      ? STATUS_FILTER_OPTIONS.find((o) => o.id === statusFilter)?.label
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
              <button
                type="button"
                aria-label="مسح التصفية"
                onClick={() => {
                  setSpaceFilter('all');
                  setStatusFilter('all');
                }}
                className="grid size-6 place-items-center rounded-full hover:bg-bg-surface/60 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className={cn('min-w-0 flex-1 flex-col gap-2', hideMobileTopFilters ? 'hidden md:flex' : 'flex')}>
          {!lockedSpaceId && (
            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
              {SPACE_FILTER_OPTIONS.map((opt) => {
                const active = spaceFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSpaceFilter(opt.id);
                      setFilterSheetOpen(false);
                    }}
                    className={cn(
                      'relative snap-start shrink-0 min-h-10 px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                      active
                        ? 'bg-space-soft text-space-text border-space-border'
                        : 'bg-bg-surface text-text-muted border-border-default hover:text-text-primary'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.id);
                    setFilterSheetOpen(false);
                  }}
                  className={cn(
                    'snap-start shrink-0 min-h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                    active
                      ? 'bg-bg-surface text-text-primary border-border-strong shadow-xs'
                      : 'bg-bg-subtle/70 text-text-muted border-transparent hover:text-text-primary'
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => openCreateForm()}
          className="min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
        >
          <Plus className="size-4" />
          <span>إضافة دورة أو كتاب</span>
        </motion.button>
      </div>

      {/* Cards Feed */}
      {loading ? (
        <div className="space-y-3">
          <div className="h-32 rounded-3xl bg-bg-subtle animate-pulse" />
          <div className="h-32 rounded-3xl bg-bg-subtle animate-pulse" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-border-default bg-bg-surface p-7 sm:p-9 text-center space-y-4 shadow-[var(--shadow-card)]">
          <div className="mx-auto size-12 rounded-2xl bg-space-soft text-space-text flex items-center justify-center">
            <GraduationCap className="size-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-black text-text-primary">
              مافيش دورات أو كتب في هذا التصنيف حالياً
            </h3>
            <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
              أضف دورة واحدة أو كتاباً وتابع خطوة بخطوة بدون تراكم أو ضغط.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {STARTER_SUGGESTIONS.filter((s) => !lockedSpaceId || s.spaceId === lockedSpaceId).map((s) => (
              <motion.button
                key={s.title}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => void handleStarterQuickAdd(s)}
                className="min-h-10 px-3.5 rounded-xl bg-bg-subtle hover:bg-space-soft border border-border-default hover:border-space-border text-xs font-bold text-text-primary cursor-pointer"
              >
                + {s.title}
              </motion.button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          <AnimatePresence initial={false}>
            {filteredItems.map((item) => {
              const forecast = computeLearningForecast(item, todayStr);
              const plan = pacingPlans[item.id] ?? null;
              const ms = computeLearningWeeklyMilestones(item, plan, todayStr);
              const unitAr = getUnitLabelAr(item.unitLabel);
              const isBook = item.itemType === 'book' || item.unitLabel === 'page';
              const isComplete = item.status === 'completed' || item.completedUnits >= item.totalUnits;
              const isLater = item.status === 'later';
              const isShownInToday = shownInToday.includes(item.id);
              const isExpanded = Boolean(expandedIds[item.id]);
              const linkedPlan = item.goalPlanId ? planMap.get(item.goalPlanId) : undefined;
              const spaceMeta = SPACE_META[item.spaceId] ?? {
                label: item.spaceId,
                badgeClass: 'bg-bg-subtle text-text-secondary border-border-default',
              };

              const blockSize =
                item.totalUnits <= 60 ? 1 : Math.max(5, Math.ceil(item.totalUnits / 30));
              const cellCount = Math.ceil(item.totalUnits / blockSize);

              return (
                <motion.div
                  key={item.id}
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    'rounded-3xl border p-4 sm:p-5 space-y-3.5 transition-colors',
                    isLater
                      ? 'bg-bg-subtle/60 border-border-default opacity-90'
                      : 'bg-bg-surface border-border-default shadow-[var(--shadow-card)]',
                    isComplete && 'border-success-border/70'
                  )}
                >
                  {/* Top Row: Badges + 1-Click Controls */}
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!lockedSpaceId && (
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-lg border text-[10px] font-bold',
                              spaceMeta.badgeClass
                            )}
                          >
                            {spaceMeta.label}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-bg-subtle border border-border-subtle text-[10px] font-bold text-text-secondary">
                          {isBook ? <BookOpen className="size-3" /> : <GraduationCap className="size-3" />}
                          {isBook ? 'كتاب' : 'دورة'}
                        </span>
                        {linkedPlan && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-space-soft border border-space-border text-[10px] font-bold text-space-text">
                            <Target className="size-3" />
                            <span className="truncate max-w-[140px]">{linkedPlan.title}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-text-muted">
                          <Clock className="size-3" />
                          {formatLastStudiedLabel(forecast.daysSinceLastStudy)}
                        </span>
                      </div>

                      <h3 className="text-[15px] sm:text-base font-black text-text-primary leading-snug break-words">
                        {item.title}
                        {item.authorOrTeacher && (
                          <span className="text-xs font-medium text-text-muted"> · {item.authorOrTeacher}</span>
                        )}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isComplete && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleToday(item)}
                            title={isShownInToday ? 'في صفحة اليوم' : 'أضف ليومي'}
                            className={cn(
                              'min-h-9 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer',
                              isShownInToday
                                ? 'bg-success-soft border-success-border text-success-text'
                                : 'bg-bg-subtle border-border-default text-text-secondary hover:text-text-primary'
                            )}
                          >
                            <CalendarCheck2 className="size-3.5" />
                            <span className="hidden sm:inline">{isShownInToday ? 'في يومي' : 'أضف ليومي'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(item)}
                            title={isLater ? 'تفعيل للتركيز' : 'نقل لقائمة الانتظار'}
                            className={cn(
                              'min-h-9 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer',
                              isLater
                                ? 'bg-space-soft border-space-border text-space-text'
                                : 'bg-bg-subtle border-border-default text-text-secondary hover:text-text-primary'
                            )}
                          >
                            {isLater ? <PlayCircle className="size-3.5" /> : <PauseCircle className="size-3.5" />}
                            <span className="hidden sm:inline">{isLater ? 'تفعيل' : 'للانتظار'}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setNoteItem(item);
                          setNoteText(plan?.latestTakeaway ?? '');
                        }}
                        aria-label="فائدة الدرس"
                        className={cn(
                          'size-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors',
                          plan?.latestTakeaway
                            ? 'bg-warning-soft border-warning-border text-warning-text'
                            : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                        )}
                      >
                        <Lightbulb className="size-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`حذف ${item.title}`}
                        className="size-9 rounded-xl border border-transparent text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>

                  {/* Slim Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-text-muted">
                      <span className="font-mono">
                        {item.completedUnits} / {item.totalUnits} {unitAr}
                      </span>
                      <span className={cn('font-mono', isComplete ? 'text-success-text' : 'text-space-text')}>
                        {forecast.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-bg-subtle overflow-hidden">
                      <motion.div
                        className={cn('h-full rounded-full', isComplete ? 'bg-success-base' : 'bg-space-primary')}
                        initial={false}
                        animate={{ width: `${forecast.percent}%` }}
                        transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                      />
                    </div>
                  </div>

                  {/* Zero-Friction Next Step Execution Row */}
                  {!isComplete && !isLater && (
                    <div className="rounded-2xl bg-bg-subtle/80 border border-border-subtle p-3 flex flex-wrap items-center justify-between gap-2.5">
                      {isBook ? (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <BookMarked className="size-4 text-space-text shrink-0" />
                            <span className="text-xs font-bold text-text-primary truncate">
                              فاصل الكتاب: صفحة {item.completedUnits} من {item.totalUnits}
                            </span>
                          </div>

                          {jumpOpenId === item.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={item.totalUnits}
                                value={jumpValue}
                                onChange={(e) => setJumpValue(e.target.value)}
                                placeholder="رقم الصفحة"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleConfirmJump(item);
                                  if (e.key === 'Escape') setJumpOpenId(null);
                                }}
                                className="w-24 min-h-9 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-space-primary"
                              />
                              <button
                                type="button"
                                onClick={() => void handleConfirmJump(item)}
                                className="min-h-9 px-3 rounded-xl bg-space-primary text-space-primary-fg text-xs font-bold cursor-pointer"
                              >
                                حفظ
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                onClick={() => void handleQuickLog(item, 5)}
                                className="min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default text-xs font-bold text-text-primary hover:border-space-border cursor-pointer"
                              >
                                +5 ص
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                onClick={() => void handleQuickLog(item, 10)}
                                className="min-h-10 px-3 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
                              >
                                +10 ص
                              </motion.button>
                              <button
                                type="button"
                                onClick={() => {
                                  setJumpOpenId(item.id);
                                  setJumpValue(String(item.completedUnits));
                                }}
                                className="min-h-10 px-2.5 rounded-xl text-[11px] font-bold text-text-muted hover:text-text-primary cursor-pointer"
                              >
                                وصلت لصفحة...
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold text-space-text block">القادم الآن</span>
                            <AnimatePresence mode="wait">
                              <motion.span
                                key={item.completedUnits + 1}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.16 }}
                                className="text-xs sm:text-sm font-black text-text-primary block truncate"
                              >
                                {unitAr} #{item.completedUnits + 1} من {item.totalUnits}
                              </motion.span>
                            </AnimatePresence>
                          </div>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => void handleQuickLog(item, 1)}
                            className="min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                          >
                            <Play className="size-3.5" />
                            <span>أنجزت {unitAr} #{item.completedUnits + 1}</span>
                          </motion.button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Compassionate Rebalance Banner (only when behind / mid-week warning) */}
                  {!isComplete && !isLater && ms.hasDuration && (ms.isBehindSchedule || ms.isEarlyMidWeekWarning) && plan && (
                    <div className="rounded-2xl border border-warning-border bg-warning-soft/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-xs text-warning-text font-bold leading-relaxed">
                        فاتك شوية أيام؟ مفيش مشكلة خالص — نقدر نعدّل الوتيرة على راحتك.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRebalance(item, plan, 'extend_week')}
                          className="min-h-9 px-3 rounded-xl bg-bg-surface border border-warning-border text-[11px] font-bold text-text-primary cursor-pointer"
                        >
                          + مدّ أسبوعاً إضافياً
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRebalance(item, plan, 'distribute')}
                          className="min-h-9 px-3 rounded-xl bg-bg-surface border border-border-default text-[11px] font-bold text-text-secondary inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="size-3" />
                          <span>وزّع الباقي بهدوء</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Expandable Details (Closed by Default!) */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="min-h-9 inline-flex items-center gap-1.5 text-[11px] font-bold text-text-muted hover:text-text-primary cursor-pointer transition-colors"
                    >
                      <span>{isBook ? 'تفاصيل المحطات الأسبوعية' : 'عرض الحلقات والمحطات الأسبوعية'}</span>
                      <ChevronDown
                        className={cn(
                          'size-3.5 transition-transform duration-200',
                          isExpanded && 'rotate-180'
                        )}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="min-h-9 px-2 text-[11px] font-bold text-space-text hover:opacity-80 cursor-pointer"
                    >
                      تعديل وربط بخطة
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-3 border-t border-border-subtle space-y-3">
                          {ms.hasDuration && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between text-[11px] text-text-muted">
                                <span className="font-bold text-text-secondary">{ms.statusHeadline}</span>
                                <span className="font-mono">{ms.pacePreviewLabel}</span>
                              </div>
                              <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
                                {ms.milestones.map((cell) => (
                                  <div
                                    key={cell.weekIndex}
                                    className={cn(
                                      'snap-start shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 border',
                                      cell.state === 'done'
                                        ? 'bg-success-soft border-success-border text-success-text'
                                        : cell.weekIndex === ms.currentWeekIndex
                                          ? 'bg-space-soft border-space-border text-space-text'
                                          : 'bg-bg-subtle border-border-subtle text-text-muted'
                                    )}
                                  >
                                    {cell.state === 'done' && <Check className="size-3" />}
                                    <span>أسبوع {cell.weekIndex}</span>
                                    <span className="font-mono opacity-80">
                                      ({cell.doneInThisWeek}/{cell.quotaThisWeek})
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {!isBook && (
                            <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                              {Array.from({ length: cellCount }).map((_, idx) => {
                                const endUnit = Math.min(item.totalUnits, (idx + 1) * blockSize);
                                const done = item.completedUnits >= endUnit;
                                const startUnit = idx * blockSize + 1;
                                const isNext =
                                  !done && item.completedUnits >= startUnit - 1 && item.completedUnits < endUnit;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => void handleEpisodeSquareClick(item, endUnit)}
                                    className={cn(
                                      'h-9 rounded-xl text-[11px] font-mono font-bold border transition-all active:scale-90 cursor-pointer flex items-center justify-center',
                                      done
                                        ? 'bg-space-primary border-space-primary text-space-primary-fg'
                                        : isNext
                                          ? 'bg-space-soft border-space-border text-space-text'
                                          : 'bg-bg-subtle border-border-subtle text-text-muted hover:text-text-primary'
                                    )}
                                  >
                                    {done ? <Check className="size-3.5" /> : endUnit}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {plan?.latestTakeaway && (
                            <div className="rounded-xl bg-warning-soft/50 border border-warning-border/70 p-2.5 text-xs text-text-secondary flex items-start gap-2">
                              <Lightbulb className="size-3.5 text-warning-text shrink-0 mt-0.5" />
                              <span>{plan.latestTakeaway}</span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Add / Edit ResponsiveOverlay (Playbook Patterns 04, 05, 06, 07, 08) */}
      <ResponsiveOverlay
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) requestCloseForm();
        }}
        kind="form"
        title={editingItem ? 'تعديل الدورة أو الكتاب' : 'إضافة دورة أو كتاب جديد'}
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <GraduationCap className="size-5" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={requestCloseForm}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="unified-learning-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
            >
              {editingItem ? 'حفظ التعديلات' : 'إضافة'}
            </button>
          </div>
        }
      >
        <form id="unified-learning-form" onSubmit={handleSaveForm} className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']">
          {/* Proactive Focus Shield WIP Gate for Learning Tracks */}
          {!editingItem && formStatus === 'active' && activeItemsCount >= 2 && (
            <div className="rounded-2xl border border-warning-border bg-warning-soft/75 p-3 space-y-2 text-xs">
              <p className="font-bold text-warning-text m-0">
                درع التركيز ({activeItemsCount}/2 نشط): لديك مساران نشطان بالفعل. الأفضل حفظ الجديد في قائمة الانتظار لمنع التشتت.
              </p>
              <button
                type="button"
                onClick={() => setFormStatus('later')}
                className="min-h-10 px-3 rounded-xl bg-space-primary text-space-primary-fg font-black text-[11px] cursor-pointer"
              >
                حفظ في قائمة الانتظار
              </button>
            </div>
          )}

          {/* Type */}
          <FormSegmentedControl
            columns={2}
            value={formType}
            onChange={(t) => {
              setFormType(t);
              setFormUnitLabel(t === 'book' ? 'page' : 'lesson');
              if (!editingItem) setFormTotalUnits(t === 'book' ? 200 : 20);
            }}
            options={[
              { value: 'course', label: 'دورة تعليمية', icon: <GraduationCap /> },
              { value: 'book', label: 'كتاب', icon: <BookOpen /> },
            ]}
          />

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>العنوان</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              autoFocus={!editingItem}
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder={formType === 'book' ? 'مثال: اسم الكتاب الذي تقرأه…' : 'مثال: اسم الدورة أو المسار التعليمي…'}
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Total units + Unit label (Radix FormSelectPicker) */}
          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">الإجمالي</label>
              <input
                type="number"
                min={1}
                value={formTotalUnits}
                onChange={(e) => setFormTotalUnits(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm font-mono text-text-primary focus:outline-none focus:border-space-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">الوحدة</label>
              <FormSelectPicker
                title="نوع الوحدة"
                value={formUnitLabel}
                onChange={(val) => setFormUnitLabel(val as LearningUnitLabel)}
                options={[
                  { value: 'lesson', label: 'درس' },
                  { value: 'lecture', label: 'محاضرة' },
                  { value: 'page', label: 'صفحة' },
                  { value: 'chapter', label: 'فصل' },
                ]}
              />
            </div>
          </div>

          {/* Status */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الحالة</label>
            <FormSegmentedControl
              columns={2}
              value={formStatus}
              onChange={setFormStatus}
              options={[
                { value: 'active', label: 'نشط الآن (التركيز)' },
                {
                  value: 'later',
                  label: 'في الانتظار (Queue)',
                  activeClass: 'border-warning-border bg-warning-soft text-warning-text',
                },
              ]}
            />
          </div>

          {/* Sub-Sheet: Pacing & Duration */}
          <FormFocusSection
            title="المدة والإيقاع الأسبوعي"
            icon={<Calendar />}
            open={focus.isOpen('pacing')}
            onOpen={() => focus.openSection('pacing')}
            onDone={focus.closeSection}
            summary={
              <FormSummaryPill tone="primary">
                {DURATION_PRESET_OPTIONS.find((o) => o.value === formPreset)?.label ?? 'شهر'}
              </FormSummaryPill>
            }
          >
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormPreset(opt.value)}
                  className={cn(
                    'min-h-10 px-3 rounded-xl border text-xs font-bold cursor-pointer',
                    formPreset === opt.value
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-subtle border-border-default text-text-muted'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold text-space-text bg-space-soft/60 border border-space-border/60 rounded-xl px-3 py-2.5">
              {livePacePreview.summaryText}
            </p>
          </FormFocusSection>

          {/* Sub-Sheet: Linking & Space */}
          {(Boolean(formPlanId) || !lockedSpaceId || focus.activeSection === 'linking') && (
            <FormFocusSection
              title="المساحة وربط الخطة"
              icon={<Target />}
              open={focus.isOpen('linking')}
              onOpen={() => focus.openSection('linking')}
              onDone={focus.closeSection}
              onClear={() => setFormPlanId('')}
              isEmptyOptional={!formPlanId && Boolean(lockedSpaceId)}
              summary={
                <>
                  {!lockedSpaceId && (
                    <FormSummaryPill>{SPACE_META[formSpaceId]?.label ?? formSpaceId}</FormSummaryPill>
                  )}
                  {formPlanId && (
                    <FormSummaryPill tone="primary">
                      {planMap.get(formPlanId)?.title ?? 'خطة مرتبطة'}
                    </FormSummaryPill>
                  )}
                </>
              }
            >
              {!lockedSpaceId && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-text-secondary">المساحة</label>
                  <FormSelectPicker
                    title="اختر المساحة"
                    value={formSpaceId}
                    onChange={setFormSpaceId}
                    options={CREATE_SPACE_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-text-secondary">ربط بخطة (اختياري)</label>
                <FormSelectPicker
                  title="ربط بخطة"
                  value={formPlanId}
                  onChange={setFormPlanId}
                  emptyLabel="بدون ربط بخطة"
                  options={plans
                    .filter((p) => p.status !== 'completed')
                    .map((p) => ({ value: p.id, label: p.title }))}
                />
              </div>
            </FormFocusSection>
          )}

          {/* Sub-Sheet: Author / Teacher */}
          {(Boolean(formAuthor.trim()) || focus.activeSection === 'author') && (
            <FormFocusSection
              title="الشيخ / المدرب / المؤلف"
              icon={<GraduationCap />}
              open={focus.isOpen('author')}
              onOpen={() => focus.openSection('author')}
              onDone={focus.closeSection}
              onClear={() => setFormAuthor('')}
              isEmptyOptional={!formAuthor.trim()}
              summary={formAuthor.trim() ? <FormSummaryPill>{formAuthor.trim()}</FormSummaryPill> : undefined}
            >
              <input
                type="text"
                value={formAuthor}
                onChange={(e) => setFormAuthor(e.target.value)}
                placeholder="مثال: علاء حامد، فاضل سليمان، ابن القيم…"
                className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary focus:outline-none focus:border-space-primary"
              />
            </FormFocusSection>
          )}

          <FormSectionLauncher
            items={[
              ...(Boolean(formPlanId) || !lockedSpaceId || focus.activeSection === 'linking'
                ? []
                : [{ key: 'linking', label: 'ربط بخطة', icon: <Target />, onClick: () => focus.openSection('linking') }]),
              ...(Boolean(formAuthor.trim()) || focus.activeSection === 'author'
                ? []
                : [{ key: 'author', label: 'المؤلف / المدرب', icon: <GraduationCap />, onClick: () => focus.openSection('author') }]),
            ]}
          />
        </form>
      </ResponsiveOverlay>

      {/* Discard Unsaved Changes ConfirmOverlay */}
      <ConfirmOverlay
        open={discardFormOpen}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="لديك بيانات لم تُحفظ بعد في هذه الدورة أو الكتاب."
        confirmLabel="تجاهل"
        cancelLabel="متابعة التعديل"
        onConfirm={forceCloseForm}
        onCancel={() => setDiscardFormOpen(false)}
      />

      {/* Takeaway Overlay */}
      <ResponsiveOverlay
        open={Boolean(noteItem)}
        onOpenChange={(open) => !open && setNoteItem(null)}
        kind="form"
        title="فائدة أو ملخص سريع"
        description={noteItem?.title}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setNoteItem(null)}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:bg-bg-subtle cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={() => void handleSaveTakeaway()}
              className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ الفائدة
            </button>
          </div>
        }
      >
        <textarea
          rows={4}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="اكتب فكرة أو آية أو ملاحظة عملية تثبتها..."
          className="w-full p-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary focus:outline-none focus:border-space-primary resize-none font-['Tajawal']"
        />
      </ResponsiveOverlay>

      {/* Filter Sheet (Floating Pill Integration) */}
      <ResponsiveOverlay
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        kind="details"
        title="تصفية الدورات والكتب"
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
                setStatusFilter('all');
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
          {!lockedSpaceId && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-text-secondary block">المساحة</span>
              <div className="flex flex-wrap gap-1.5">
                {SPACE_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSpaceFilter(opt.id);
                      setFilterSheetOpen(false);
                    }}
                    className={cn(
                      'min-h-10 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors',
                      spaceFilter === opt.id
                        ? 'bg-space-soft border-space-border text-space-text'
                        : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <span className="text-xs font-bold text-text-secondary block">الحالة</span>
            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.id);
                    setFilterSheetOpen(false);
                  }}
                  className={cn(
                    'min-h-10 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors',
                    statusFilter === opt.id
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ResponsiveOverlay>

      {/* Delete ConfirmOverlay */}
      <ConfirmOverlay
        open={Boolean(deleteTarget)}
        title={`حذف «${deleteTarget?.title ?? ''}»؟`}
        description="سيتم حذف الدورة وسجل تقدمها نهائياً."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
