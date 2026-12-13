import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  App,
  Drawer,
  Dropdown,
  Input,
  Popconfirm,
  Popover,
  Select,
  Tooltip,
  type InputRef,
  type MenuProps,
} from 'antd';
import {
  CalendarPlus,
  CheckCircle2,
  ChefHat,
  Clock3,
  Dices,
  Heart,
  Info,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import { db } from '../../../db/database';
import { getLocalDateString } from '../../../utils/dateUtils';
import {
  MEAL_TYPES,
  defaultRecipeFilters,
  evaluateRecipeMatch,
  filterRecipes,
  safeMediaUrl,
  type MealType,
  type Recipe,
  type RecipeFilters,
  type RecipeMatchResult,
} from './recipeModel';
import { deleteRecipe, toggleRecipeFavorite } from './recipeRepository';
import { RecipeDialog } from './RecipeDialog';
import type { InventoryItem } from '../inventory/inventoryModel';
import type { HouseholdItem } from '../inventory/householdItemModel';
import { addRecipeIngredientsToShopping } from '../shopping/shoppingRepository';
import { MEAL_SLOT_META, setMealForSlot, type MealSlotId } from '../homeMealPlan';
import { KeyboardShortcutsModal } from '../components/KeyboardShortcutsModal';
import { useSharedHome } from '../sharing/SharedHomeContext';
import './recipes.css';

const PAGE_SIZE = 12;

export function RecipeLibrary() {
  const navigate = useNavigate();
  const { message: antMessage } = App.useApp();
  const [params, setParams] = useSearchParams();
  const today = getLocalDateString();
  const { isViewingShared, sharedData, loadingShared } = useSharedHome();

  const [localRecipes, setLocalRecipes] = useState<Recipe[]>([]);
  const [localInventory, setLocalInventory] = useState<InventoryItem[]>([]);
  const [localCatalog, setLocalCatalog] = useState<HouseholdItem[]>([]);
  const [localLoading, setLocalLoading] = useState(true);

  const [filters, setFilters] = useState<RecipeFilters>(() => ({
    ...defaultRecipeFilters,
    meal: MEAL_TYPES.find(t => t.id === params.get('meal'))?.id ?? 'all',
  }));
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Side drawer for viewing vs RecipeDialog for editing/creating
  const [drawerRecipeId, setDrawerRecipeId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Recipe | 'new' | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const searchRef = useRef<InputRef>(null);
  const linkedOpened = useRef(false);

  useEffect(() => {
    const sub = liveQuery(async () => ({
      recipes: await db.recipes.toArray(),
      inventory: await db.inventoryItems.toArray(),
      catalog: await db.householdItems.toArray(),
    })).subscribe({
      next: data => {
        setLocalRecipes(data.recipes);
        setLocalInventory(data.inventory);
        setLocalCatalog(data.catalog);
        setLocalLoading(false);
      },
      error: () => {
        antMessage.error('تعذر تحميل الوصفات.');
        setLocalLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [antMessage]);

  const recipes = isViewingShared ? (sharedData?.recipes ?? []) : localRecipes;
  const inventory = isViewingShared ? (sharedData?.inventoryItems ?? []) : localInventory;
  const catalog = isViewingShared ? (sharedData?.householdItems ?? []) : localCatalog;
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;

  useEffect(() => {
    if (linkedOpened.current || loading) return;
    const id = params.get('recipe');
    if (params.get('new') === '1') {
      linkedOpened.current = true;
      setEditTarget('new');
      setParams(curr => {
        const next = new URLSearchParams(curr);
        next.delete('new');
        return next;
      }, { replace: true });
    } else if (id) {
      linkedOpened.current = true;
      const found = recipes.find(r => r.id === id);
      if (found) setDrawerRecipeId(found.id);
    }
  }, [params, setParams, recipes, loading]);

  useEffect(() => {
    if (editTarget || showShortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        target.closest('input,textarea,select,[role="dialog"],[contenteditable=true]')
      )
        return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditTarget('new');
      } else if (e.key === '[' || e.key === ']') {
        e.preventDefault();
        navigate('/home/inventory');
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts(v => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editTarget, showShortcuts, navigate]);

  const matchMap = useMemo(() => {
    const map = new Map<string, RecipeMatchResult>();
    for (const recipe of recipes) {
      map.set(recipe.id, evaluateRecipeMatch(recipe, inventory, catalog, today));
    }
    return map;
  }, [recipes, inventory, catalog, today]);

  const ready70Count = useMemo(
    () => recipes.filter(r => matchMap.get(r.id)?.isReady70Plus).length,
    [recipes, matchMap]
  );

  const visible = useMemo(() => {
    const base = filterRecipes(recipes, filters);
    if (!onlyAvailable) return base;
    return base
      .filter(r => matchMap.get(r.id)?.isReady70Plus)
      .sort((a, b) => (matchMap.get(b.id)?.matchPercent ?? 0) - (matchMap.get(a.id)?.matchPercent ?? 0));
  }, [recipes, filters, onlyAvailable, matchMap]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, onlyAvailable]);

  const displayed = visible.slice(0, visibleCount);
  const drawerRecipe = useMemo(
    () => (drawerRecipeId ? recipes.find(r => r.id === drawerRecipeId) ?? null : null),
    [drawerRecipeId, recipes]
  );

  const activeFilterCount =
    Number(filters.favorites) +
    Number(filters.light) +
    Number(filters.quick) +
    Number(filters.sort !== 'recent');

  const mealMenuFor = (recipe: Recipe): MenuProps => ({
    items: (['breakfast', 'lunch', 'dinner', 'snack', 'sandwich'] as MealSlotId[]).map(slot => ({
      key: slot,
      label: `${MEAL_SLOT_META[slot].emoji} ${MEAL_SLOT_META[slot].label}`,
      onClick: () => {
        setMealForSlot(slot, recipe.id, today);
        antMessage.success(`تمت إضافة «${recipe.title}» إلى ${MEAL_SLOT_META[slot].label} اليوم`);
      },
    })),
  });

  const handleSendToShopping = async (recipe: Recipe, onlyMissing = false) => {
    if (!recipe.ingredients.length) {
      antMessage.info('لا توجد مقادير مسجلة لهذه الوصفة.');
      return;
    }
    const match = matchMap.get(recipe.id);
    const list = onlyMissing && match ? match.missingIngredients : undefined;
    if (onlyMissing && (!list || list.length === 0)) {
      antMessage.info('كل مكونات الوصفة متوفرة في الخزين بالفعل 🎉');
      return;
    }
    try {
      const { added } = await addRecipeIngredientsToShopping(recipe, db, undefined, list);
      if (added > 0) {
        antMessage.success(
          onlyMissing ? `تمت إضافة ${added} نواقص إلى قائمة المشتريات` : `تم نقل ${added} مقادير إلى المشتريات`
        );
      } else {
        antMessage.info('كل المقادير المطلوبة موجودة بالفعل في المشتريات.');
      }
    } catch {
      antMessage.error('تعذر نقل المقادير.');
    }
  };

  const handleSuggestRandom = () => {
    if (!visible.length) {
      antMessage.info('لا توجد وصفات مطابقة للاقتراح.');
      return;
    }
    const chosen = visible[Math.floor(Math.random() * visible.length)];
    if (chosen) setDrawerRecipeId(chosen.id);
  };

  const filterPopover = (
    <div dir="rtl" className="flex w-[240px] flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-bold text-home-muted">تصفية سريعة</div>
        {[
          { key: 'favorites' as const, label: '❤️ المفضلة فقط' },
          { key: 'quick' as const, label: '⚡ سريعة (30 دقيقة أو أقل)' },
          { key: 'light' as const, label: '🌿 خفيفة' },
        ].map(opt => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setFilters(prev => ({ ...prev, [opt.key]: !prev[opt.key] }))}
            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
              filters[opt.key]
                ? 'bg-home-selection text-home-selection-text'
                : 'text-home-text hover:bg-home-raised'
            }`}
          >
            <span>{opt.label}</span>
            {filters[opt.key] && <span>✓</span>}
          </button>
        ))}
      </div>
      <div>
        <div className="mb-1.5 text-xs font-bold text-home-muted">الترتيب</div>
        <Select
          className="w-full"
          value={filters.sort}
          onChange={v => setFilters(prev => ({ ...prev, sort: v }))}
          options={[
            { value: 'recent', label: 'آخر تعديل' },
            { value: 'title', label: 'الاسم أبجديًا' },
            { value: 'duration', label: 'الأسرع تحضيرًا' },
          ]}
        />
      </div>
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={() => setFilters(prev => ({ ...defaultRecipeFilters, meal: prev.meal, query: prev.query }))}
          className="self-start text-xs font-bold text-home-accent hover:underline"
        >
          إعادة الضبط
        </button>
      )}
    </div>
  );

  return (
    <section className="flex min-w-0 flex-col gap-4 text-home-text" dir="rtl">
      {/* ================= UNIFIED SINGLE-ROW TOOLBAR ================= */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          ref={searchRef}
          allowClear
          prefix={<Search size={15} className="text-home-muted" />}
          value={filters.query}
          onChange={e => setFilters(prev => ({ ...prev, query: e.target.value }))}
          placeholder="ابحث باسم الأكلة أو بالمكونات…"
          className="min-w-[180px] flex-1"
        />

        <button
          type="button"
          onClick={() => setOnlyAvailable(v => !v)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
            onlyAvailable
              ? 'border-home-accent bg-home-selection text-home-selection-text'
              : 'border-home-border bg-home-panel text-home-muted hover:text-home-text'
          }`}
          title="إظهار الوصفات المتاح مكوناتها بنسبة 70% فأكثر من الخزين"
        >
          <Package size={15} />
          <span className="hidden sm:inline">متاح 70%+ ({ready70Count})</span>
        </button>

        <Popover content={filterPopover} trigger="click" placement="bottomLeft" title="الفلاتر والترتيب">
          <button
            type="button"
            className="relative inline-flex h-10 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3 text-xs font-bold text-home-text transition-colors hover:border-home-accent"
          >
            <SlidersHorizontal size={15} />
            <span className="hidden sm:inline">فلترة</span>
            {activeFilterCount > 0 && (
              <span className="grid size-4 place-items-center rounded-full bg-home-button text-[10px] font-bold text-home-button-text">
                {activeFilterCount}
              </span>
            )}
          </button>
        </Popover>

        <Tooltip title="اقترح أكلة عشوائية">
          <button
            type="button"
            onClick={handleSuggestRandom}
            aria-label="اقترح أكلة عشوائية"
            className="grid size-10 place-items-center rounded-xl border border-home-border bg-home-panel text-home-muted hover:border-home-accent hover:text-home-text"
          >
            <Dices size={17} />
          </button>
        </Tooltip>

        <button
          type="button"
          onClick={() => setEditTarget('new')}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover"
        >
          <Plus size={16} />
          <span>وصفة جديدة</span>
        </button>
      </div>

      {/* ================= MEAL TYPE SEGMENTED TABS ================= */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        <div className="inline-flex items-center gap-1 rounded-xl bg-home-raised p-1">
          <button
            type="button"
            onClick={() => setFilters(prev => ({ ...prev, meal: 'all' }))}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              filters.meal === 'all'
                ? 'bg-home-panel text-home-text shadow-2xs'
                : 'text-home-muted hover:text-home-text'
            }`}
          >
            الكل <span className="ms-1 opacity-60">{recipes.length}</span>
          </button>
          {MEAL_TYPES.map(m => {
            const count = recipes.filter(r => r.mealTypes.includes(m.id as MealType)).length;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setFilters(prev => ({ ...prev, meal: m.id as MealType }))}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  filters.meal === m.id
                    ? 'bg-home-panel text-home-text shadow-2xs'
                    : 'text-home-muted hover:text-home-text'
                }`}
              >
                <span aria-hidden="true">{m.icon}</span>
                <span>{m.label}</span>
                <span className="opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
        <span className="hidden shrink-0 text-xs font-semibold text-home-muted sm:inline">
          {visible.length} وصفة
        </span>
      </div>

      {/* ================= RECIPE CARDS GRID ================= */}
      {loading ? (
        <div className="py-12 text-center text-sm text-home-muted">جارٍ تحميل أكلات البيت…</div>
      ) : recipes.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-orange-500/12 text-orange-500">
            <ChefHat size={26} />
          </span>
          <h3 className="text-lg font-extrabold text-home-text">ابدأ مكتبة أكلات البيت</h3>
          <p className="max-w-sm text-sm text-home-muted">
            سجّل أكلات الأسرة بالاسم فقط، وأكمل المكونات والطريقة في أي وقت.
          </p>
          <button
            type="button"
            onClick={() => setEditTarget('new')}
            className="rounded-xl bg-home-button px-4 py-2 text-xs font-bold text-home-button-text"
          >
            إضافة أول وصفة
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-home-border bg-home-panel px-6 py-12 text-center">
          <h3 className="text-base font-extrabold text-home-text">لا توجد وصفات مطابقة</h3>
          <button
            type="button"
            onClick={() => {
              setFilters(defaultRecipeFilters);
              setOnlyAvailable(false);
            }}
            className="rounded-xl border border-home-border bg-home-raised px-3.5 py-1.5 text-xs font-bold text-home-text"
          >
            مسح البحث والفلاتر
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {displayed.map(recipe => {
              let img = '';
              try {
                img = safeMediaUrl(recipe.imageUrl);
              } catch {
                img = '';
              }
              const match = matchMap.get(recipe.id);
              const missingPreview = match?.missingIngredients.slice(0, 2).map(m => m.name).join('، ');
              return (
                <article
                  key={recipe.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs transition-all hover:-translate-y-0.5 hover:border-home-accent hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => setDrawerRecipeId(recipe.id)}
                    className="flex flex-1 flex-col text-start"
                  >
                    <div className="relative aspect-4/3 w-full overflow-hidden bg-gradient-to-br from-orange-500/12 via-amber-500/10 to-teal-500/10">
                      {img ? (
                        <img
                          src={img}
                          alt={recipe.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="grid size-full place-items-center text-4xl">
                          {MEAL_TYPES.find(t => recipe.mealTypes.includes(t.id))?.icon ?? '🍲'}
                        </div>
                      )}
                      {recipe.durationMinutes !== null && (
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-home-panel/85 px-2 py-0.5 text-[11px] font-bold text-home-text backdrop-blur-md">
                          <Clock3 size={11} /> {recipe.durationMinutes} د
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5 p-3">
                      <div className="flex flex-wrap gap-1">
                        {MEAL_TYPES.filter(t => recipe.mealTypes.includes(t.id))
                          .slice(0, 2)
                          .map(t => (
                            <span
                              key={t.id}
                              className="rounded-md bg-home-raised px-1.5 py-0.5 text-[10px] font-bold text-home-muted"
                            >
                              {t.label}
                            </span>
                          ))}
                      </div>
                      <h3 className="line-clamp-2 text-sm font-extrabold text-home-text leading-snug">
                        {recipe.title}
                      </h3>
                      <div className="mt-auto flex flex-col gap-1 pt-1.5 text-[11px] font-semibold text-home-muted">
                        <div className="flex items-center justify-between gap-2">
                          {match && match.totalCount > 0 ? (
                            <span
                              className={
                                match.isFullMatch
                                  ? 'font-bold text-emerald-600 dark:text-emerald-400'
                                  : match.isReady70Plus
                                    ? 'font-bold text-amber-600 dark:text-amber-400'
                                    : ''
                              }
                            >
                              متاح {match.matchPercent}% ({match.matchedCount}/{match.totalCount})
                            </span>
                          ) : (
                            <span>بدون مقادير</span>
                          )}
                          {recipe.isLight && <span className="text-emerald-600 dark:text-emerald-400">خفيفة</span>}
                        </div>
                        {match && match.isReady70Plus && !match.isFullMatch && missingPreview && (
                          <div className="truncate text-[10.5px] text-amber-700/90 dark:text-amber-300/90">
                            ناقص فقط: {missingPreview}
                            {match.missingIngredients.length > 2 ? ` +${match.missingIngredients.length - 2}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Top-left floating buttons: Favorite + Add to Today's Menu */}
                  <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                    <Dropdown menu={mealMenuFor(recipe)} trigger={['click']} placement="bottomLeft">
                      <Tooltip title="إضافة لمنيو اليوم">
                        <button
                          type="button"
                          onClick={e => e.stopPropagation()}
                          aria-label={`إضافة ${recipe.title} لمنيو اليوم`}
                          className="grid size-7 place-items-center rounded-full bg-home-panel/85 text-home-text backdrop-blur-md transition-transform hover:scale-105 hover:text-home-accent"
                        >
                          <CalendarPlus size={14} />
                        </button>
                      </Tooltip>
                    </Dropdown>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        void toggleRecipeFavorite(recipe.id);
                      }}
                      aria-label="المفضلة"
                      className={`grid size-7 place-items-center rounded-full bg-home-panel/85 backdrop-blur-md transition-transform hover:scale-105 ${
                        recipe.isFavorite ? 'text-rose-500' : 'text-home-muted hover:text-rose-500'
                      }`}
                    >
                      <Heart size={14} fill={recipe.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {visible.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
                className="rounded-xl border border-home-border bg-home-panel px-5 py-2 text-xs font-bold text-home-text hover:border-home-accent"
              >
                عرض المزيد ({visible.length - visibleCount})
              </button>
            </div>
          )}
        </>
      )}

      {/* ================= RECIPE VIEW SIDE DRAWER (Ant Design) ================= */}
      <Drawer
        open={Boolean(drawerRecipe)}
        onClose={() => setDrawerRecipeId(null)}
        title={drawerRecipe?.title ?? ''}
        placement="left"
        width={480}
        destroyOnHidden
        footer={
          drawerRecipe && (
            <div dir="rtl" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = drawerRecipe;
                  setDrawerRecipeId(null);
                  setEditTarget(target);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text"
              >
                <Pencil size={14} />
                <span>تعديل</span>
              </button>
              <Dropdown menu={mealMenuFor(drawerRecipe)} trigger={['click']} placement="top">
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-text hover:border-home-accent"
                >
                  <CalendarPlus size={15} />
                  <span>لمنيو اليوم</span>
                </button>
              </Dropdown>
              {drawerRecipe.ingredients.length > 0 && (() => {
                const dm = matchMap.get(drawerRecipe.id);
                const missingCount = dm?.missingIngredients.length ?? 0;
                return missingCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleSendToShopping(drawerRecipe, true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3 text-xs font-bold text-emerald-700 hover:border-emerald-500 dark:text-emerald-300"
                  >
                    <ShoppingBasket size={15} />
                    <span>إضافة النواقص فقط ({missingCount})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendToShopping(drawerRecipe, false)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-accent hover:border-home-accent"
                  >
                    <ShoppingBasket size={15} />
                    <span>للمشتريات</span>
                  </button>
                );
              })()}
              <Popconfirm
                title={`حذف وصفة «${drawerRecipe.title}»؟`}
                okText="حذف"
                cancelText="إلغاء"
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  try {
                    await deleteRecipe(drawerRecipe);
                    setDrawerRecipeId(null);
                    antMessage.success(`تم حذف «${drawerRecipe.title}»`);
                  } catch {
                    antMessage.error('تعذر حذف الوصفة.');
                  }
                }}
              >
                <Tooltip title="حذف الوصفة">
                  <button
                    type="button"
                    className="ms-auto grid size-9 place-items-center rounded-xl border border-home-border bg-home-raised text-rose-500 hover:border-rose-500/40"
                  >
                    <Trash2 size={15} />
                  </button>
                </Tooltip>
              </Popconfirm>
            </div>
          )
        }
      >
        {drawerRecipe && (
          <div dir="rtl" className="flex flex-col gap-4">
            {/* Cover */}
            <div className="relative h-44 overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-teal-500/10">
              {safeMediaUrl(drawerRecipe.imageUrl) ? (
                <img
                  src={safeMediaUrl(drawerRecipe.imageUrl)}
                  alt={drawerRecipe.title}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center text-5xl">
                  {MEAL_TYPES.find(t => drawerRecipe.mealTypes.includes(t.id))?.icon ?? '🍲'}
                </div>
              )}
            </div>

            {/* Meta row */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-home-muted">
              {drawerRecipe.durationMinutes !== null && (
                <span className="inline-flex items-center gap-1">
                  <Clock3 size={14} /> {drawerRecipe.durationMinutes} دقيقة
                </span>
              )}
              {drawerRecipe.servings !== null && (
                <span className="inline-flex items-center gap-1">
                  <Users size={14} /> {drawerRecipe.servings} أفراد
                </span>
              )}
              {drawerRecipe.isLight && <span className="text-emerald-600 dark:text-emerald-400">🌿 خفيفة</span>}
            </div>

            {/* Ingredients with Pantry Availability Check (70%+ Match) */}
            <div>
              {(() => {
                const dm = matchMap.get(drawerRecipe.id);
                return (
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-home-text">المكونات</h4>
                    {dm && dm.totalCount > 0 && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          dm.isFullMatch
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : dm.isReady70Plus
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-home-raised text-home-muted'
                        }`}
                      >
                        متاح {dm.matchPercent}% ({dm.matchedCount}/{dm.totalCount})
                      </span>
                    )}
                  </div>
                );
              })()}
              {drawerRecipe.ingredients.length ? (
                <ul className="divide-y divide-home-border overflow-hidden rounded-xl border border-home-border">
                  {(matchMap.get(drawerRecipe.id)?.ingredients ?? []).map((status, idx) => (
                    <li
                      key={`${status.ingredient.name}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-home-text">
                        {status.available ? (
                          <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                        ) : (
                          <Info size={14} className="shrink-0 text-amber-500/80" />
                        )}
                        <span>{status.ingredient.name}</span>
                        {!status.isEssential && (
                          <span className="rounded bg-home-raised px-1.5 py-0.5 text-[10px] text-home-muted">
                            اختياري
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-home-accent">{status.ingredient.quantity || '—'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-home-muted">لم تُضف المكونات بعد.</p>
              )}
            </div>

            {/* Steps */}
            {drawerRecipe.steps.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-extrabold text-home-text">طريقة التحضير</h4>
                <ol className="flex flex-col gap-2.5">
                  {drawerRecipe.steps.map((step, i) => (
                    <li key={i} className="flex gap-2.5 text-xs leading-relaxed text-home-text">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-home-selection text-[11px] font-extrabold text-home-selection-text">
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {drawerRecipe.notes && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-relaxed text-home-text">
                {drawerRecipe.notes}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Existing RecipeDialog Preserved 100% */}
      {editTarget && (
        <RecipeDialog
          key={editTarget === 'new' ? 'new' : editTarget.id}
          recipe={editTarget === 'new' ? undefined : editTarget}
          creating={editTarget === 'new'}
          initialEditing={true}
          onClose={() => setEditTarget(null)}
          onSaved={msg => antMessage.success(msg)}
        />
      )}
      <KeyboardShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </section>
  );
}
