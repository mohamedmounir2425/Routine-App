import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CircleX,
  Compass,
  Dumbbell,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Exercise, MuscleCategory } from '../../../types';
import { SlidingTabs } from '../../../components/common/SlidingTabs';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useBackClose } from '../../../hooks/useBackClose';
import {
  CDN_BASE,
  filterExercisesDataset,
  getDatasetFacets,
  type ExerciseDatasetEntry,
} from '../../../utils/exerciseMedia';
import { useExerciseFilter } from './useExerciseFilter';
import { SafetyTipsAccordion } from './components/SafetyTipsAccordion';
import { ExerciseCard } from './components/ExerciseCard';
import { ExerciseDetailsModal } from './components/ExerciseDetailsModal';
import { AddExerciseModal } from './components/AddExerciseModal';

interface Props {
  exercises: Exercise[];
  onToggleFavorite: (id: string, isFav: boolean) => void;
  onAddExercise: (newEx: Omit<Exercise, 'id' | 'createdAt'>) => void | Promise<unknown>;
  onPreviewExerciseInPlayer?: (exercise: Exercise) => void;
}

const BODY_PART_AR: Record<string, string> = {
  all: 'الكل',
  back: 'الظهر',
  waist: 'البطن والخصر',
  'upper legs': 'الأفخاذ',
  'lower legs': 'الساقين',
  chest: 'الصدر',
  shoulders: 'الأكتاف',
  'upper arms': 'الذراعين',
  'lower arms': 'الساعد',
  cardio: 'كارديو',
  neck: 'الرقبة',
};

const EQUIPMENT_AR: Record<string, string> = {
  all: 'كل المعدات',
  'body weight': 'وزن الجسم',
  dumbbell: 'دمبل',
  barbell: 'بار',
  band: 'حبل مقاومة',
  cable: 'كابل',
  kettlebell: 'كيتلبيل',
  'stability ball': 'كرة توازن',
  'medicine ball': 'كرة طبية',
  'foam roll': 'فوم رولر',
  assisted: 'بمساعدة',
  'leverage machine': 'جهاز',
};

function mapBodyPartToCategory(bodyPart: string): MuscleCategory {
  if (bodyPart === 'back') return 'back';
  if (bodyPart === 'waist') return 'core';
  if (bodyPart === 'neck') return 'neck';
  if (bodyPart === 'upper legs' || bodyPart === 'lower legs') return 'legs';
  return 'mobility';
}

const PAGE_SIZE = 24;

export const ExerciseLibrary: React.FC<Props> = ({
  exercises,
  onToggleFavorite,
  onAddExercise,
  onPreviewExerciseInPlayer,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'mine' | 'explore'>('mine');

  // My Library filter state
  const {
    searchTerm,
    setSearchTerm,
    selectedCategory,
    setSelectedCategory,
    filteredExercises,
  } = useExerciseFilter(exercises);

  // Explorer state
  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreBodyPart, setExploreBodyPart] = useState('all');
  const [exploreEquipment, setExploreEquipment] = useState('all');
  const [exploreLimit, setExploreLimit] = useState(PAGE_SIZE);

  // Overlays
  const [activeExercise, setActiveExercise] = useState<Exercise | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [importPrefill, setImportPrefill] = useState<Partial<Omit<Exercise, 'id' | 'createdAt'>> | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Pattern 03: Mobile Floating Search Pill (no backdrop mask, scroll-to-top on typing, separated clear/close)
  const [pillExpanded, setPillExpanded] = useState(false);
  const pillInputRef = useRef<HTMLInputElement>(null);

  useBackClose(pillExpanded, () => setPillExpanded(false));

  useEffect(() => {
    if (pillExpanded) {
      const id = requestAnimationFrame(() => pillInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [pillExpanded]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setImportPrefill(null);
      setShowAddModal(true);
      setSearchParams(
        (curr) => {
          const next = new URLSearchParams(curr);
          next.delete('new');
          return next;
        },
        { replace: true }
      );
    }
  }, [searchParams, setSearchParams]);

  const facets = useMemo(() => getDatasetFacets(), []);

  const exploreResults = useMemo(() => {
    return filterExercisesDataset({
      query: exploreQuery,
      bodyPart: exploreBodyPart,
      equipment: exploreEquipment,
      limit: exploreLimit,
      offset: 0,
    });
  }, [exploreQuery, exploreBodyPart, exploreEquipment, exploreLimit]);

  const importedDatasetIds = useMemo(
    () => new Set(exercises.map((e) => e.datasetId).filter(Boolean)),
    [exercises]
  );

  const activeFilterCount =
    activeTab === 'mine'
      ? selectedCategory !== 'all'
        ? 1
        : 0
      : (exploreBodyPart !== 'all' ? 1 : 0) + (exploreEquipment !== 'all' ? 1 : 0);

  const currentSearch = activeTab === 'mine' ? searchTerm : exploreQuery;
  const updateSearch = (val: string) => {
    if (activeTab === 'mine') {
      setSearchTerm(val);
    } else {
      setExploreQuery(val);
      setExploreLimit(PAGE_SIZE);
    }
    if (val.length > 0 && typeof window !== 'undefined' && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleImportDatasetItem = (entry: ExerciseDatasetEntry) => {
    setImportPrefill({
      arabicName: '',
      name: entry.name,
      category: mapBodyPartToCategory(entry.category),
      targetMuscles: [entry.target],
      gifUrl: `${CDN_BASE}${entry.gif}`,
      thumbnailUrl: `${CDN_BASE}${entry.image}`,
      mediaId: entry.mediaId,
      datasetId: entry.id,
      durationSeconds: 45,
      restAfterSeconds: 15,
    });
    setShowAddModal(true);
  };

  return (
    <div className="space-y-5">
      {/* Header Controls: Tabs + Add Exercise */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SlidingTabs
          tabs={[
            { id: 'mine', label: `مكتبتي (${exercises.length})` },
            { id: 'explore', label: `استكشاف (${facets.total})` },
          ]}
          activeTab={activeTab}
          onChange={(t) => setActiveTab(t as 'mine' | 'explore')}
          size="sm"
        />

        <button
          type="button"
          onClick={() => {
            setImportPrefill(null);
            setShowAddModal(true);
          }}
          className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-black shadow-xs"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة تمرين</span>
        </button>
      </div>

      {/* Desktop Search & Filter Toolbar */}
      {activeTab === 'mine' ? (
        <div className="hidden flex-col items-stretch gap-3 md:flex lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="ابحث باسم التمرين أو العضلة..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="min-h-11 w-full rounded-2xl border border-border-default bg-bg-surface pr-10 pl-4 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
            />
          </div>

          <div className="no-scrollbar shrink-0 overflow-x-auto pb-1">
            <SlidingTabs
              tabs={[
                { id: 'all', label: 'الكل' },
                { id: 'favorites', label: 'المفضلة' },
                { id: 'back', label: 'الظهر' },
                { id: 'core', label: 'الجذع' },
                { id: 'mobility', label: 'المرونة' },
                { id: 'neck', label: 'الرقبة' },
                { id: 'legs', label: 'الأرجل' },
              ]}
              activeTab={selectedCategory}
              onChange={setSelectedCategory}
              size="sm"
              className="w-max"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-border-default bg-bg-surface p-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative hidden flex-1 md:block">
              <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                dir="ltr"
                placeholder="Search English name, muscle, equipment..."
                value={exploreQuery}
                onChange={(e) => {
                  setExploreQuery(e.target.value);
                  setExploreLimit(PAGE_SIZE);
                }}
                className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle pr-10 pl-4 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
              />
            </div>
            <p className="text-xs text-text-muted">
              <Compass className="ms-1 inline size-3.5 text-space-text" />
              <span>أسماء الكتالوج بالإنجليزية؛ سمّ التمرين بالعربية عند الاستيراد. الصور تتطلب إنترنت.</span>
            </p>
          </div>

          <div className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto pb-0.5 md:flex">
            {['all', ...facets.bodyParts].map((bp) => (
              <button
                key={bp}
                type="button"
                onClick={() => {
                  setExploreBodyPart(bp);
                  setExploreLimit(PAGE_SIZE);
                }}
                className={`min-h-9 shrink-0 cursor-pointer rounded-full border px-3 text-xs font-bold transition-colors ${
                  exploreBodyPart === bp
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                }`}
              >
                {BODY_PART_AR[bp] ?? bp}
              </button>
            ))}
          </div>

          <div className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto pb-0.5 md:flex">
            {['all', 'body weight', 'dumbbell', 'barbell', 'band', 'cable', 'kettlebell', 'stability ball'].map(
              (eq) => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => {
                    setExploreEquipment(eq);
                    setExploreLimit(PAGE_SIZE);
                  }}
                  className={`min-h-8 shrink-0 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                    exploreEquipment === eq
                      ? 'border-border-strong bg-bg-surface text-text-primary shadow-xs'
                      : 'border-transparent bg-bg-subtle text-text-muted hover:text-text-primary'
                  }`}
                >
                  {EQUIPMENT_AR[eq] ?? eq}
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Tab Body */}
      {activeTab === 'mine' ? (
        <div className="space-y-5">
          <SafetyTipsAccordion />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredExercises.map((ex) => (
              <ExerciseCard
                key={ex.id}
                exercise={ex}
                onSelect={setActiveExercise}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>

          {filteredExercises.length === 0 && (
            <div className="rounded-2xl border border-border-default bg-bg-surface py-16 text-center shadow-[var(--shadow-card)]">
              <Dumbbell className="mx-auto mb-2 h-10 w-10 text-text-muted" />
              <p className="text-sm text-text-muted">لا توجد تمارين تطابق هذا البحث أو التصنيف.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>النتائج: {exploreResults.total} تمرين</span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {exploreResults.items.map((entry) => {
              const alreadyImported = importedDatasetIds.has(entry.id);
              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border-default bg-bg-surface p-3.5 shadow-[var(--shadow-card)]"
                >
                  <div>
                    <div className="relative mb-2.5 flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-bg-subtle">
                      <img
                        src={`${CDN_BASE}${entry.image}`}
                        alt={entry.name}
                        loading="lazy"
                        className="h-full w-full object-contain"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                    <h3 className="line-clamp-2 text-sm font-bold text-text-primary" dir="ltr">
                      {entry.name}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <span className="rounded-full border border-border-default bg-bg-subtle px-2 py-0.5 text-[10px] font-bold text-text-secondary">
                        {BODY_PART_AR[entry.category] ?? entry.category}
                      </span>
                      <span className="rounded-full border border-border-default bg-bg-subtle px-2 py-0.5 text-[10px] font-bold text-text-muted">
                        {EQUIPMENT_AR[entry.equipment] ?? entry.equipment}
                      </span>
                    </div>
                  </div>

                  {alreadyImported ? (
                    <span className="inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-xl border border-success-border bg-success-soft text-xs font-bold text-success-text">
                      <Check className="size-3.5" />
                      <span>في مكتبتك</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleImportDatasetItem(entry)}
                      className="inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-space-border bg-space-soft text-xs font-bold text-space-text transition-colors hover:bg-space-primary hover:text-space-primary-fg"
                    >
                      <Plus className="size-3.5" />
                      <span>استيراد وتسمية</span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>

          {exploreResults.hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setExploreLimit((n) => n + PAGE_SIZE)}
                className="min-h-11 cursor-pointer rounded-xl border border-border-default bg-bg-surface px-6 text-xs font-bold text-text-primary transition-colors hover:border-space-border"
              >
                عرض المزيد ({exploreResults.total - exploreResults.items.length} متبقي)
              </button>
            </div>
          )}

          {exploreResults.items.length === 0 && (
            <div className="rounded-2xl border border-border-default bg-bg-surface py-12 text-center text-sm text-text-muted">
              لا توجد نتائج مطابقة في الكتالوج.
            </div>
          )}
        </div>
      )}

      {/* Pattern 03: Mobile Floating Search Pill (NO Backdrop Mask) */}
      <div className="fixed inset-x-3 bottom-[84px] z-30 flex justify-center md:hidden pointer-events-none">
        <AnimatePresence mode="wait">
          {!pillExpanded ? (
            <motion.div
              key="collapsed"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-border-strong bg-bg-surface-elevated/95 p-1 shadow-[var(--shadow-elevated)] backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => setPillExpanded(true)}
                className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3.5 text-xs font-bold text-text-primary"
              >
                <Search className="size-4 text-space-text" />
                <span className="max-w-[120px] truncate">
                  {currentSearch || (activeTab === 'mine' ? 'ابحث في تمارينك' : 'ابحث في الكتالوج')}
                </span>
              </button>
              <span className="h-5 w-px bg-border-default" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                aria-label="الفلاتر"
                className="relative grid size-10 cursor-pointer place-items-center rounded-full text-text-secondary hover:text-space-text"
              >
                <SlidersHorizontal className="size-4" />
                {activeFilterCount > 0 && (
                  <span className="absolute top-1 left-1 grid h-4 min-w-4 place-items-center rounded-full bg-space-primary px-1 text-[9px] font-black text-space-primary-fg">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="pointer-events-auto flex w-full max-w-md items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-text-muted" />
                <input
                  ref={pillInputRef}
                  type="text"
                  value={currentSearch}
                  onChange={(e) => updateSearch(e.target.value)}
                  placeholder={activeTab === 'mine' ? 'ابحث باسم التمرين...' : 'Search exercise name...'}
                  className="min-h-11 w-full rounded-full border border-space-border bg-bg-surface-elevated pr-10 pl-10 text-sm text-text-primary shadow-[var(--shadow-elevated)] focus:outline-none"
                />
                {currentSearch && (
                  <button
                    type="button"
                    aria-label="مسح النص"
                    onClick={() => {
                      updateSearch('');
                      pillInputRef.current?.focus();
                    }}
                    className="absolute top-1/2 left-2.5 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-text-muted hover:text-text-primary"
                  >
                    <CircleX className="size-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label="إغلاق البحث"
                onClick={() => setPillExpanded(false)}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-border-default bg-bg-surface-elevated text-text-primary shadow-[var(--shadow-elevated)]"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile Filter Sheet */}
      <ResponsiveOverlay
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        kind="details"
        title="تصفية التمارين"
        desktopClassName="max-w-md"
      >
        {activeTab === 'mine' ? (
          <div className="flex flex-wrap gap-2 pb-2">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'favorites', label: 'المفضلة' },
              { id: 'back', label: 'الظهر' },
              { id: 'core', label: 'الجذع' },
              { id: 'mobility', label: 'المرونة' },
              { id: 'neck', label: 'الرقبة' },
              { id: 'legs', label: 'الأرجل' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(item.id);
                  setFilterSheetOpen(false);
                }}
                className={`min-h-10 cursor-pointer rounded-full border px-4 text-xs font-bold ${
                  selectedCategory === item.id
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-subtle text-text-secondary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-4 pb-2">
            <div className="space-y-2">
              <h4 className="text-xs font-black text-text-primary">منطقة الجسم</h4>
              <div className="flex flex-wrap gap-2">
                {['all', ...facets.bodyParts].map((bp) => (
                  <button
                    key={bp}
                    type="button"
                    onClick={() => {
                      setExploreBodyPart(bp);
                      setExploreLimit(PAGE_SIZE);
                    }}
                    className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs font-bold ${
                      exploreBodyPart === bp
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-subtle text-text-secondary'
                    }`}
                  >
                    {BODY_PART_AR[bp] ?? bp}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-black text-text-primary">المعدات</h4>
              <div className="flex flex-wrap gap-2">
                {['all', 'body weight', 'dumbbell', 'barbell', 'band', 'cable', 'kettlebell', 'stability ball'].map(
                  (eq) => (
                    <button
                      key={eq}
                      type="button"
                      onClick={() => {
                        setExploreEquipment(eq);
                        setExploreLimit(PAGE_SIZE);
                      }}
                      className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs font-bold ${
                        exploreEquipment === eq
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-subtle text-text-secondary'
                      }`}
                    >
                      {EQUIPMENT_AR[eq] ?? eq}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}
      </ResponsiveOverlay>

      {/* Exercise Detail Modal */}
      <ExerciseDetailsModal
        exercise={activeExercise}
        onClose={() => setActiveExercise(null)}
        onToggleFavorite={onToggleFavorite}
        onPreviewExerciseInPlayer={onPreviewExerciseInPlayer}
      />

      {/* Add / Import Exercise Modal */}
      <AddExerciseModal
        isOpen={showAddModal}
        prefill={importPrefill}
        onClose={() => {
          setShowAddModal(false);
          setImportPrefill(null);
        }}
        onAddExercise={onAddExercise}
      />
    </div>
  );
};
