import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Archive,
  ArrowLeft,
  CalendarRange,
  Edit3,
  MoreHorizontal,
  PlayCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
import type { GoalPlan, PlanCategory } from '../../../types';
import { createPlan, deletePlan, updatePlan } from '../../../db/goalPlanQueries';
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { CATEGORY_LABELS_AR } from '../planCockpitEngine';
import { PLAN_CATEGORY_THEME } from '../planCategoryTheme';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';
import { PlanModal } from '../list/PlanModal';

const CATEGORY_OPTIONS: Array<{ key: PlanCategory; label: string }> = [
  { key: 'faith', label: 'إيماني' },
  { key: 'career', label: 'مهني' },
  { key: 'finance', label: 'مالي' },
  { key: 'health', label: 'صحي' },
  { key: 'personal', label: 'شخصي' },
];

export const PlansAmbitionsView: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayStr = useMemo(() => getLocalDateString(), []);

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

  const setCategoryFilter = (nextCat: 'all' | PlanCategory) => {
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        if (nextCat !== 'all') next.set('cat', nextCat);
        else next.delete('cat');
        return next;
      },
      { replace: true }
    );
  };

  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [targetCounts, setTargetCounts] = useState<Record<string, number>>({});
  const [milestoneCounts, setMilestoneCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  // Quick 2-field capture state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCategory, setQuickCategory] = useState<PlanCategory>('personal');
  const [quickWhy, setQuickWhy] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);

  // Overlays
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<GoalPlan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GoalPlan | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [allPlans, allTargets, allMilestones] = await Promise.all([
        db.plans.toArray(),
        db.goalTargets.toArray(),
        db.planMilestones.toArray(),
      ]);
      const tCounts: Record<string, number> = {};
      const mCounts: Record<string, number> = {};
      for (const t of allTargets) tCounts[t.planId] = (tCounts[t.planId] ?? 0) + 1;
      for (const m of allMilestones) mCounts[m.planId] = (mCounts[m.planId] ?? 0) + 1;
      allPlans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { allPlans, tCounts, mCounts };
    }).subscribe({
      next: ({ allPlans, tCounts, mCounts }) => {
        setPlans(allPlans);
        setTargetCounts(tCounts);
        setMilestoneCounts(mCounts);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load ambitions vault:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, []);

  useEffect(() => {
    const onOpenFilters = () => setFilterSheetOpen(true);
    window.addEventListener('plans:open-filters', onOpenFilters);
    return () => window.removeEventListener('plans:open-filters', onOpenFilters);
  }, []);

  useEffect(() => {
    const count = categoryFilter !== 'all' ? 1 : 0;
    window.dispatchEvent(new CustomEvent('plans:filter-count', { detail: { count } }));
  }, [categoryFilter]);

  const activeCycleCount = useMemo(
    () =>
      plans.filter(
        (p) =>
          !p.isArchived &&
          p.status === 'active' &&
          p.horizon !== 'year' &&
          p.horizon !== 'ambition'
      ).length,
    [plans]
  );

  const ambitions = useMemo(() => {
    const q = urlQuery.toLocaleLowerCase('ar');
    return plans.filter((p) => {
      if (p.isArchived) return false;
      const isAmbition = p.horizon === 'ambition' || (p.status === 'paused' && !p.horizon);
      if (!isAmbition) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.whyStatement ?? ''} ${p.description ?? ''}`
        .toLocaleLowerCase('ar')
        .includes(q);
    });
  }, [plans, categoryFilter, urlQuery]);

  const handleQuickCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickTitle.trim();
    if (!clean) return;
    setSavingQuick(true);
    try {
      await createPlan({
        title: clean,
        category: quickCategory,
        whyStatement: quickWhy.trim() || undefined,
        horizon: 'ambition',
        status: 'paused',
      });
      setQuickTitle('');
      setQuickWhy('');
      toast.success('تم حفظ الطموح في البنك بهدوء');
    } finally {
      setSavingQuick(false);
    }
  };

  const handlePromoteToCycle = async (plan: GoalPlan) => {
    const prevHorizon = plan.horizon;
    const prevStatus = plan.status;
    await updatePlan(plan.id, {
      horizon: 'quarter',
      status: 'active',
      startDate: plan.startDate || todayStr,
      cycleLabel: plan.cycleLabel || 'الربع الحالي',
    });
    toast.success(`تم تفعيل «${plan.title}» في الدورة الحالية`, {
      action: {
        label: 'تراجع',
        onClick: () => {
          void updatePlan(plan.id, { horizon: prevHorizon, status: prevStatus });
        },
      },
    });
  };

  const handlePromoteToYear = async (plan: GoalPlan) => {
    const prevHorizon = plan.horizon;
    const prevStatus = plan.status;
    await updatePlan(plan.id, {
      horizon: 'year',
      status: 'active',
      startDate: plan.startDate || todayStr,
    });
    toast.success(`نُقل «${plan.title}» إلى أهداف السنة`, {
      action: {
        label: 'تراجع',
        onClick: () => {
          void updatePlan(plan.id, { horizon: prevHorizon, status: prevStatus });
        },
      },
    });
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    await deletePlan(deleteTarget.id);
    setDeleteTarget(null);
    toast.success('تم حذف الطموح من البنك');
  };

  return (
    <div dir="rtl" className="space-y-5 pb-20 text-right font-['Tajawal']">
      {/* Calm Capacity Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-xs font-medium text-[var(--pl-text-muted)] m-0 max-w-xl">
          هنا تحفظ أفكارك وطموحاتك المستقبلية بدون ضغط أو مواعيد متأخرة — وفعّل ما يناسب وقتك بضغطة واحدة.
        </p>

        <div
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold shrink-0',
            activeCycleCount >= 3
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-[var(--pl-border)] bg-[var(--pl-bg-surface)] text-[var(--pl-text-secondary)]'
          )}
        >
          <Sparkles className="size-3.5 shrink-0" />
          <span>
            أهداف الدورة النشطة الآن:{' '}
            <span className="font-mono tabular-nums font-black">{activeCycleCount}/3</span>
          </span>
        </div>
      </div>

      {/* 2-Field Quick Capture Form */}
      <form
        onSubmit={handleQuickCapture}
        className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 sm:p-5 shadow-[var(--pl-shadow-card)] space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 flex items-center gap-2 min-h-11 px-3.5 rounded-xl bg-[var(--pl-bg-subtle)] border border-[var(--pl-border)] focus-within:border-[var(--pl-accent)]">
            <Plus className="size-4 text-[var(--pl-accent)] shrink-0" />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="فكرة أو طموح تود تحقيقه لاحقاً…"
              className="w-full bg-transparent text-sm text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={quickWhy}
            onChange={(e) => setQuickWhy(e.target.value)}
            placeholder="الدافع (اختياري)…"
            className="sm:w-64 min-h-11 px-3.5 rounded-xl bg-[var(--pl-bg-subtle)] border border-[var(--pl-border)] text-xs text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none focus:border-[var(--pl-accent)]"
          />
          <button
            type="submit"
            disabled={savingQuick || !quickTitle.trim()}
            className="min-h-11 px-5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black shrink-0 cursor-pointer disabled:opacity-50"
          >
            حفظ في البنك
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
          {CATEGORY_OPTIONS.map((cat) => {
            const active = quickCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setQuickCategory(cat.key)}
                className={cn(
                  'snap-start shrink-0 min-h-8.5 px-3 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  active
                    ? 'border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] text-[var(--pl-accent)]'
                    : 'border-transparent bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
                )}
              >
                <PlanCategoryIcon category={cat.key} className="size-3.5 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </form>

      {/* Active Search / Filter Feedback */}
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
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
            <span>مسح</span>
          </button>
        </div>
      )}

      {/* Desktop Category Filter Bar */}
      <div className="hidden md:flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={cn(
            'min-h-9 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors',
            categoryFilter === 'all'
              ? 'bg-[var(--pl-accent-soft)] border-[var(--pl-accent-border)] text-[var(--pl-accent)]'
              : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
          )}
        >
          الكل
        </button>
        {CATEGORY_OPTIONS.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategoryFilter(cat.key)}
            className={cn(
              'min-h-9 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              categoryFilter === cat.key
                ? 'bg-[var(--pl-accent-soft)] border-[var(--pl-accent-border)] text-[var(--pl-accent)]'
                : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
            )}
          >
            <PlanCategoryIcon category={cat.key} className="size-3.5 shrink-0" />
            <span>{cat.label}</span>
          </button>
        ))}
      </div>

      {/* Ambitions Gallery */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
          ))}
        </div>
      ) : ambitions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-surface)] p-10 text-center space-y-2">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)]">
            <Archive className="size-5" />
          </div>
          <h3 className="text-sm font-black text-[var(--pl-text-primary)] m-0">بنك الطموحات هادئ الآن</h3>
          <p className="text-xs text-[var(--pl-text-muted)] max-w-md mx-auto m-0">
            أضف أي فكرة أو حلم مؤجل بالأعلى لتحفظه في مكان آمن دون تشتيت تركيزك الحالي.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence initial={false}>
            {ambitions.map((plan) => {
              const catTheme = PLAN_CATEGORY_THEME[plan.category];
              const tCount = targetCounts[plan.id] ?? 0;
              const mCount = milestoneCounts[plan.id] ?? 0;

              return (
                <motion.article
                  key={plan.id}
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] overflow-hidden shadow-[var(--pl-shadow-card)] flex flex-col justify-between min-w-0 hover:border-[var(--pl-accent-border)] transition-colors"
                >
                  <div className={cn('h-1 w-full', catTheme.topBar)} />
                  <div className="p-4 sm:p-5 flex flex-col gap-3.5 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', catTheme.iconBg)}>
                          <PlanCategoryIcon category={plan.category} className="size-4.5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-black text-[var(--pl-text-primary)] leading-snug m-0">
                            {plan.title}
                          </h3>
                          <span className={cn('text-[11px] font-bold', catTheme.pillText)}>
                            {CATEGORY_LABELS_AR[plan.category]}
                          </span>
                        </div>
                      </div>

                      <DropdownMenu dir="rtl">
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`خيارات طموح ${plan.title}`}
                            className="size-8.5 rounded-lg text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] flex items-center justify-center cursor-pointer"
                          >
                            <MoreHorizontal className="size-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="font-['Tajawal']">
                          <DropdownMenuItem onSelect={() => void handlePromoteToYear(plan)}>
                            <CalendarRange />
                            <span>نقل لأهداف السنة</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              setEditingPlan(plan);
                              setPlanModalOpen(true);
                            }}
                          >
                            <Edit3 />
                            <span>تعديل</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => navigate(`/plans/roadmap/${plan.id}`)}>
                            <ArrowLeft />
                            <span>فتح الخريطة</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem destructive onSelect={() => setDeleteTarget(plan)}>
                            <Trash2 />
                            <span>حذف</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {(plan.whyStatement || plan.description) && (
                      <p className="text-xs text-[var(--pl-text-muted)] leading-relaxed line-clamp-2 m-0">
                        {plan.whyStatement || plan.description}
                      </p>
                    )}

                    {(tCount > 0 || mCount > 0) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--pl-text-muted)]">
                        {tCount > 0 && (
                          <span className="rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 font-mono tabular-nums">
                            {tCount} مقاييس
                          </span>
                        )}
                        {mCount > 0 && (
                          <span className="rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 font-mono tabular-nums">
                            {mCount} محطات
                          </span>
                        )}
                      </div>
                    )}

                    <div className="pt-2 border-t border-[var(--pl-border)] mt-auto">
                      <button
                        type="button"
                        onClick={() => void handlePromoteToCycle(plan)}
                        className="w-full min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent-soft)] hover:bg-[var(--pl-accent)] text-[var(--pl-accent)] hover:text-[var(--pl-accent-fg)] border border-[var(--pl-accent-border)] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <PlayCircle className="size-4 shrink-0" />
                        <span>تفعيل في الدورة الحالية</span>
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <PlanModal
        isOpen={planModalOpen}
        onClose={() => {
          setPlanModalOpen(false);
          setEditingPlan(null);
        }}
        initialPlan={editingPlan}
        defaultHorizon="ambition"
        onPlanSaved={() => undefined}
      />

      <ResponsiveOverlay
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        kind="details"
        title="تصفية الطموحات"
        icon={
          <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <SlidersHorizontal className="size-4" />
          </div>
        }
        desktopClassName="max-w-md"
      >
        <div className="flex flex-wrap gap-1.5 font-['Tajawal']">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setFilterSheetOpen(false);
            }}
            className={cn(
              'min-h-10 px-3.5 rounded-xl border text-xs font-bold cursor-pointer',
              categoryFilter === 'all'
                ? 'bg-space-soft border-space-border text-space-text'
                : 'bg-bg-subtle border-border-default text-text-muted'
            )}
          >
            الكل
          </button>
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setCategoryFilter(opt.key);
                setFilterSheetOpen(false);
              }}
              className={cn(
                'min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer',
                categoryFilter === opt.key
                  ? 'bg-space-soft border-space-border text-space-text'
                  : 'bg-bg-subtle border-border-default text-text-muted'
              )}
            >
              <PlanCategoryIcon category={opt.key} className="size-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={Boolean(deleteTarget)}
        tone="danger"
        title={`حذف طموح «${deleteTarget?.title ?? ''}»؟`}
        description="سيُحذف الطموح من بنك الطموحات مع الإبقاء على أي مهام مرتبطة بمساحات أخرى."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
