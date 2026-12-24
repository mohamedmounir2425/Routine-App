import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  App,
  Drawer,
  Dropdown,
  Popconfirm,
  Popover,
  Select,
  Tooltip,
  type InputRef,
  type MenuProps,
} from 'antd';
import {
  CalendarPlus,
  Check,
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
  X,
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
import { emptyShoppingDraft } from '../shopping/shoppingModel';
import { MEAL_SLOT_META, setMealForSlot, type MealSlotId } from '../homeMealPlan';
import { KeyboardShortcutsModal } from '../components/KeyboardShortcutsModal';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';
import {
  MealDuotoneIcon,
  RecipeTraitIcon,
  type MealIconType,
} from '../components/HomeDuotoneIcons';
import './recipes.css';

function toMealIconType(id?: string): MealIconType {
  if (id === 'breakfast' || id === 'lunch' || id === 'dinner' || id === 'snack' || id === 'sandwich') {
    return id;
  }
  return 'lunch';
}

const PAGE_SIZE = 12;

export function RecipeLibrary() {
  const navigate = useNavigate();
  const { message: antMessage } = App.useApp();
  const [params, setParams] = useSearchParams();
  const today = getLocalDateString();
  const { user } = useAuth();
  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    currentActorName,
    sectionPermission,
    mutateSharedRow,
  } = useSharedHome();
  const canEditRecipes = !isViewingShared || sectionPermission('recipes') === 'edit';
  const canEditShopping = !isViewingShared || sectionPermission('shopping') === 'edit';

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
  const [searchFocused, setSearchFocused] = useState(false);
  const [brokenImgIds, setBrokenImgIds] = useState<Set<string>>(() => new Set());

  const markImgBroken = (id: string) => {
    setBrokenImgIds(prev => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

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

  // Top pantry ingredients for Noon-style quick search suggestions
  const pantrySuggestions = useMemo(() => {
    const names = inventory
      .filter(i => (i.quantity === null || i.quantity > 0) && i.state !== 'out')
      .map(i => i.name.trim())
      .filter(Boolean);
    return [...new Set(names)].slice(0, 6);
  }, [inventory]);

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
      icon: <MealDuotoneIcon type={slot} size={16} />,
      label: MEAL_SLOT_META[slot].label,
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
      antMessage.info('كل مكونات الوصفة متوفرة في الخزين بالفعل');
      return;
    }
    try {
      if (isViewingShared) {
        if (!canEditShopping) {
          antMessage.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
          return;
        }
        const source = list ?? recipe.ingredients;
        let added = 0;
        const now = new Date().toISOString();
        for (const ing of source) {
          if (!ing.name.trim()) continue;
          const id = crypto.randomUUID();
          await mutateSharedRow('shopping_items', id, 'upsert', {
            ...emptyShoppingDraft(),
            id,
            title: ing.name.trim(),
            quantityText: ing.quantity || '',
            sourceType: 'recipe',
            sourceRecipeId: recipe.id,
            householdItemId: ing.householdItemId ?? null,
            quantityStocked: 0,
            boughtAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          });
          added++;
        }
        if (added > 0) {
          if (user?.id) {
            emitHomeCollabEvent(
              {
                actorUserId: user.id,
                actorName: currentActorName,
                kind: 'shopping_added',
                title: 'مقادير وصفة للمشتريات',
                detail: `أضاف ${added} مكونات من «${recipe.title}» للمشتريات`,
                entityType: 'shopping',
                targetRoute: '/home/shopping',
                itemName: recipe.title,
              },
              activeSharedOwnerId ?? user.id
            );
          }
          antMessage.success(
            onlyMissing ? `تمت إضافة ${added} نواقص إلى قائمة المشتريات` : `تم نقل ${added} مقادير إلى المشتريات`
          );
        }
        return;
      }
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
    <div dir="rtl" className="home-theme flex w-[240px] flex-col gap-3 text-home-text">
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-bold text-home-muted">تصفية سريعة</div>
        {(
          [
            { key: 'favorites' as const, trait: 'favorites' as const, label: 'المفضلة فقط' },
            { key: 'quick' as const, trait: 'quick' as const, label: 'سريعة (30 دقيقة أو أقل)' },
            { key: 'light' as const, trait: 'light' as const, label: 'خفيفة' },
          ] as const
        ).map(opt => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setFilters(prev => ({ ...prev, [opt.key]: !prev[opt.key] }))}
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
              filters[opt.key]
                ? 'bg-home-selection text-home-selection-text'
                : 'text-home-text hover:bg-home-raised'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <RecipeTraitIcon trait={opt.trait} size={15} />
              <span>{opt.label}</span>
            </span>
            {filters[opt.key] && <Check size={14} className="text-home-accent" />}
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

  const handleToggleFavorite = async (recipe: Recipe) => {
    if (!canEditRecipes) return;
    try {
      if (isViewingShared) {
        await mutateSharedRow('recipes', recipe.id, 'upsert', {
          ...recipe,
          isFavorite: !recipe.isFavorite,
          updatedAt: new Date().toISOString(),
        } as unknown as Record<string, unknown>);
      } else {
        await toggleRecipeFavorite(recipe.id);
      }
    } catch {
      antMessage.error('تعذر تحديث المفضلة.');
    }
  };

  return (
    <SharedSectionGate section="recipes" title="أكلات البيت">
    <section className="flex min-w-0 flex-col gap-4 text-home-text" dir="rtl">
      {!canEditRecipes && <ReadOnlyBanner sectionLabel="أكلات البيت" />}
      {/* ================= NOON-STYLE FULL-WIDTH SEARCH BAR ================= */}
      <div className="flex flex-col gap-2">
        <div className="flex h-11 items-center gap-2 rounded-2xl border border-home-border bg-home-panel px-3 shadow-2xs transition-colors focus-within:border-home-accent">
          <Search size={17} className="shrink-0 text-home-muted" />
          <input
            ref={el => {
              if (el) {
                (searchRef as React.MutableRefObject<unknown>).current = el;
              }
            }}
            type="search"
            value={filters.query}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            onChange={e => setFilters(prev => ({ ...prev, query: e.target.value }))}
            placeholder="دوّر على أكلة أو مكوّن من البيت…"
            aria-label="ابحث باسم الأكلة أو بالمكونات"
            className="min-w-0 flex-1 bg-transparent text-sm font-medium text-home-text outline-none placeholder:text-home-muted"
          />
          {filters.query && (
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, query: '' }))}
              aria-label="مسح البحث"
              className="grid size-7 shrink-0 place-items-center rounded-full bg-home-raised text-home-muted hover:text-home-text"
            >
              <X size={13} />
            </button>
          )}
          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-home-border" />
          <Popover content={filterPopover} trigger="click" placement="bottomLeft" title="الفلاتر والترتيب">
            <button
              type="button"
              aria-label="فلترة وترتيب الوصفات"
              className={`relative grid size-8 shrink-0 place-items-center rounded-xl transition-colors ${
                activeFilterCount > 0
                  ? 'bg-home-selection text-home-selection-text'
                  : 'text-home-muted hover:bg-home-raised hover:text-home-text'
              }`}
            >
              <SlidersHorizontal size={16} />
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -left-0.5 grid size-4 place-items-center rounded-full bg-home-button text-[9px] font-bold text-home-button-text">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </Popover>
        </div>

        {/* Smart Quick Search Suggestions Strip (focused or typing) */}
        {(searchFocused || filters.query.trim().length > 0) && (
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => setOnlyAvailable(v => !v)}
              className={`inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                onlyAvailable
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-home-border bg-home-panel text-home-text'
              }`}
            >
              <RecipeTraitIcon trait="available" size={13} />
              <span>متاح 70%+</span>
            </button>
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => setFilters(prev => ({ ...prev, quick: !prev.quick }))}
              className={`inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                filters.quick
                  ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-home-border bg-home-panel text-home-text'
              }`}
            >
              <RecipeTraitIcon trait="quick" size={13} />
              <span>سريعة</span>
            </button>
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => setFilters(prev => ({ ...prev, light: !prev.light }))}
              className={`inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                filters.light
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-home-border bg-home-panel text-home-text'
              }`}
            >
              <RecipeTraitIcon trait="light" size={13} />
              <span>خفيفة</span>
            </button>
            {pantrySuggestions.map(name => (
              <button
                key={name}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => setFilters(prev => ({ ...prev, query: name }))}
                className="inline-flex h-7.5 shrink-0 items-center rounded-full border border-home-border bg-home-raised/70 px-2.5 text-[11px] font-semibold text-home-muted hover:border-home-accent hover:text-home-text"
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ================= MEAL TYPE PILLS (SINGLE HORIZONTAL ROW) ================= */}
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
            الكل <span className="ms-1 tabular-nums opacity-60">{recipes.length}</span>
          </button>
          {MEAL_TYPES.map(m => {
            const count = recipes.filter(r => r.mealTypes.includes(m.id as MealType)).length;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setFilters(prev => ({ ...prev, meal: m.id as MealType }))}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  filters.meal === m.id
                    ? 'bg-home-panel text-home-text shadow-2xs'
                    : 'text-home-muted hover:text-home-text'
                }`}
              >
                <MealDuotoneIcon type={toMealIconType(m.id)} size={15} />
                <span>{m.label}</span>
                <span className="tabular-nums opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
        <span className="hidden shrink-0 text-xs font-semibold text-home-muted sm:inline">
          {visible.length} وصفة
        </span>
      </div>

      {/* ================= COMPACT ACTION ROW ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyAvailable(v => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
              onlyAvailable
                ? 'border-home-accent bg-home-selection text-home-selection-text'
                : 'border-home-border bg-home-panel text-home-muted hover:text-home-text'
            }`}
            title="إظهار الوصفات المتاح مكوناتها بنسبة 70% فأكثر من الخزين"
          >
            <Package size={14} />
            <span>متاح 70%+ ({ready70Count})</span>
          </button>
          <button
            type="button"
            onClick={handleSuggestRandom}
            aria-label="اقترح أكلة عشوائية"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3 text-xs font-bold text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
          >
            <Dices size={15} />
            <span>اقترح لي</span>
          </button>
        </div>

        {!isViewingShared && canEditRecipes && (
          <button
            type="button"
            onClick={() => setEditTarget('new')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover"
          >
            <Plus size={15} />
            <span>وصفة جديدة</span>
          </button>
        )}
      </div>

      {/* ================= RECIPE CARDS GRID ================= */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="overflow-hidden rounded-2xl border border-home-border bg-home-panel">
              <div className="aspect-4/3 animate-pulse bg-home-raised" />
              <div className="space-y-2 p-3.5">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-home-raised" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-home-raised" />
              </div>
            </div>
          ))}
        </div>
      ) : recipes.length === 0 ? (
        <div className="home-card-shadow flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-16 text-center">
          <span className="grid size-15 place-items-center rounded-2xl bg-orange-500/12 text-orange-500">
            <ChefHat size={28} />
          </span>
          <h3 className="text-lg font-black text-home-text">ابدأ مكتبة أكلات البيت</h3>
          <p className="max-w-sm text-sm leading-relaxed text-home-muted">
            سجّل أكلات الأسرة بالاسم فقط، وأكمل المكونات والطريقة في أي وقت لتظهر لك الوصفات المتاحة من خزينك تلقائيًا.
          </p>
          <button
            type="button"
            onClick={() => setEditTarget('new')}
            className="mt-1 inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-5 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover"
          >
            <Plus size={15} />
            <span>إضافة أول وصفة</span>
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="home-card-shadow flex flex-col items-center gap-2.5 rounded-2xl border border-home-border bg-home-panel px-6 py-12 text-center">
          <h3 className="text-base font-black text-home-text">لا توجد وصفات مطابقة</h3>
          <button
            type="button"
            onClick={() => {
              setFilters(defaultRecipeFilters);
              setOnlyAvailable(false);
            }}
            className="rounded-xl border border-home-border bg-home-raised px-4 py-2 text-xs font-bold text-home-text transition-colors hover:border-home-accent"
          >
            مسح البحث والفلاتر
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {displayed.map(recipe => {
              let img = '';
              try {
                img = safeMediaUrl(recipe.imageUrl);
              } catch {
                img = '';
              }
              const showImg = Boolean(img) && !brokenImgIds.has(recipe.id);
              const firstMealId = MEAL_TYPES.find(t => recipe.mealTypes.includes(t.id))?.id;
              const match = matchMap.get(recipe.id);
              const missingPreview = match?.missingIngredients.slice(0, 2).map(m => m.name).join('، ');
              return (
                <article
                  key={recipe.id}
                  className="home-card-shadow group relative flex flex-col overflow-hidden rounded-2xl border border-home-border bg-home-panel transition-all duration-200 hover:-translate-y-0.5 hover:border-home-accent/60"
                >
                  <button
                    type="button"
                    onClick={() => setDrawerRecipeId(recipe.id)}
                    className="flex flex-1 flex-col text-start"
                  >
                    <div className="relative aspect-4/3 w-full overflow-hidden bg-gradient-to-br from-orange-500/14 via-amber-500/10 to-teal-500/12">
                      {showImg ? (
                        <>
                          <img
                            src={img}
                            alt={recipe.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() => markImgBroken(recipe.id)}
                            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/20"
                          />
                        </>
                      ) : (
                        <div className="grid size-full place-items-center transition-transform duration-300 group-hover:scale-105">
                          <MealDuotoneIcon type={toMealIconType(firstMealId)} size={42} />
                        </div>
                      )}
                      {recipe.durationMinutes !== null && (
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/65 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur-md">
                          <Clock3 size={10} /> {recipe.durationMinutes} د
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:gap-2 sm:p-3.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {MEAL_TYPES.filter(t => recipe.mealTypes.includes(t.id))
                          .slice(0, 1)
                          .map(t => (
                            <span
                              key={t.id}
                              className="rounded-md bg-home-raised px-1.5 py-0.5 text-[10px] font-bold text-home-muted"
                            >
                              {t.label}
                            </span>
                          ))}
                        {recipe.isLight && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            <RecipeTraitIcon trait="light" size={11} />
                            <span>خفيفة</span>
                          </span>
                        )}
                      </div>
                      <h3 className="line-clamp-2 text-[13px] font-black text-home-text leading-snug transition-colors group-hover:text-home-accent sm:text-[14.5px]">
                        {recipe.title}
                      </h3>
                      <div className="mt-auto flex flex-col gap-1.5 pt-1 text-[11px] font-semibold text-home-muted">
                        {match && match.totalCount > 0 ? (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={
                                  match.isFullMatch
                                    ? 'font-bold text-emerald-600 dark:text-emerald-400'
                                    : match.isReady70Plus
                                      ? 'font-bold text-amber-600 dark:text-amber-400'
                                      : ''
                                }
                              >
                                متاح {match.matchPercent}%
                              </span>
                              <span className="tabular-nums opacity-75">
                                {match.matchedCount}/{match.totalCount}
                              </span>
                            </div>
                            <div className="h-1 overflow-hidden rounded-full bg-home-raised">
                              <div
                                className={`h-full rounded-full ${
                                  match.isFullMatch
                                    ? 'bg-emerald-500'
                                    : match.isReady70Plus
                                      ? 'bg-amber-500'
                                      : 'bg-home-muted/40'
                                }`}
                                style={{ width: `${match.matchPercent}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <span>بدون مقادير مسجلة</span>
                        )}
                        {match && match.isReady70Plus && !match.isFullMatch && missingPreview && (
                          <div className="truncate text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                            ناقص: {missingPreview}
                            {match.missingIngredients.length > 2 ? ` +${match.missingIngredients.length - 2}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Top-left floating buttons: Favorite + Add to Today's Menu */}
                  <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5">
                    <Dropdown menu={mealMenuFor(recipe)} trigger={['click']} placement="bottomLeft">
                      <Tooltip title="إضافة لمنيو اليوم">
                        <button
                          type="button"
                          onClick={e => e.stopPropagation()}
                          aria-label={`إضافة ${recipe.title} لمنيو اليوم`}
                          className="grid size-8 place-items-center rounded-full border border-white/15 bg-slate-950/60 text-white backdrop-blur-md transition-transform hover:scale-105 hover:bg-home-button hover:text-home-button-text"
                        >
                          <CalendarPlus size={14} />
                        </button>
                      </Tooltip>
                    </Dropdown>
                    {canEditRecipes && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          void handleToggleFavorite(recipe);
                        }}
                        aria-label="المفضلة"
                        className={`grid size-8 place-items-center rounded-full border border-white/15 bg-slate-950/60 backdrop-blur-md transition-transform hover:scale-105 ${
                          recipe.isFavorite ? 'text-rose-400' : 'text-white/90 hover:text-rose-400'
                        }`}
                      >
                        <Heart size={14} fill={recipe.isFavorite ? 'currentColor' : 'none'} />
                      </button>
                    )}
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
                className="rounded-xl border border-home-border bg-home-panel px-5 py-2.5 text-xs font-bold text-home-text shadow-xs transition-colors hover:border-home-accent hover:text-home-accent"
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
              {!isViewingShared && canEditRecipes && (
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
              )}
              <Dropdown menu={mealMenuFor(drawerRecipe)} trigger={['click']} placement="top">
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-text hover:border-home-accent"
                >
                  <CalendarPlus size={15} />
                  <span>لمنيو اليوم</span>
                </button>
              </Dropdown>
              {canEditShopping && drawerRecipe.ingredients.length > 0 && (() => {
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
              {canEditRecipes && (
                <Popconfirm
                  title={`حذف وصفة «${drawerRecipe.title}»؟`}
                  okText="حذف"
                  cancelText="إلغاء"
                  okButtonProps={{ danger: true }}
                  onConfirm={async () => {
                    try {
                      if (isViewingShared) {
                        await mutateSharedRow('recipes', drawerRecipe.id, 'delete', null);
                      } else {
                        await deleteRecipe(drawerRecipe);
                      }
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
              )}
            </div>
          )
        }
      >
        {drawerRecipe && (
          <div dir="rtl" className="flex flex-col gap-4">
            {/* Cover */}
            <div className="relative h-44 overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-teal-500/10">
              {safeMediaUrl(drawerRecipe.imageUrl) && !brokenImgIds.has(drawerRecipe.id) ? (
                <img
                  src={safeMediaUrl(drawerRecipe.imageUrl)}
                  alt={drawerRecipe.title}
                  onError={() => markImgBroken(drawerRecipe.id)}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center">
                  <MealDuotoneIcon
                    type={toMealIconType(MEAL_TYPES.find(t => drawerRecipe.mealTypes.includes(t.id))?.id)}
                    size={54}
                  />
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
              {drawerRecipe.isLight && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <RecipeTraitIcon trait="light" size={14} /> خفيفة
                </span>
              )}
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
    </SharedSectionGate>
  );
}
