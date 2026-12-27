import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  App,
  Drawer,
  Dropdown,
  Popconfirm,
  Tooltip,
  type MenuProps,
} from 'antd';
import {
  ArrowUpDown,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChefHat,
  Clock3,
  Dices,
  ExternalLink,
  Heart,
  Info,
  Package,
  Pencil,
  Play,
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
  extractYouTubeVideoId,
  filterRecipes,
  getVideoSourceLabel,
  parseSharedRecipeInput,
  safeMediaUrl,
  type MealType,
  type Recipe,
  type RecipeFilters,
  type RecipeMatchResult,
  type SharedRecipePayload,
} from './recipeModel';
import { deleteRecipe, toggleRecipeFavorite } from './recipeRepository';
import { RecipeDialog } from './RecipeDialog';
import type { InventoryItem } from '../inventory/inventoryModel';
import type { HouseholdItem } from '../inventory/householdItemModel';
import { addRecipeIngredientsToShopping } from '../shopping/shoppingRepository';
import { emptyShoppingDraft } from '../shopping/shoppingModel';
import { getMealSlotMeta, isBuiltInMealSlot, setMealForSlot, type MealSlotId } from '../homeMealPlan';
import { getOrderedMealSlots, useHomePreferences } from '../homePreferences';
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
import { Button } from '../../../components/ui/button';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useBackClose } from '../../../hooks/useBackClose';
import { cn } from '../../../lib/utils';
import './recipes.css';

function toMealIconType(id?: string): MealIconType {
  if (id === 'breakfast' || id === 'lunch' || id === 'dinner' || id === 'snack' || id === 'sandwich') {
    return id;
  }
  return 'lunch';
}

const PAGE_SIZE = 12;

const SORT_OPTIONS: { value: RecipeFilters['sort']; label: string }[] = [
  { value: 'recent', label: 'آخر تعديل' },
  { value: 'title', label: 'الاسم أبجديًا' },
  { value: 'duration', label: 'الأسرع تحضيرًا' },
];

export function RecipeLibrary() {
  const navigate = useNavigate();
  const { message: antMessage } = App.useApp();
  const [params, setParams] = useSearchParams();
  const today = getLocalDateString();
  const prefs = useHomePreferences();
  const orderedMealSlots = useMemo(() => getOrderedMealSlots(prefs), [prefs]);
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
    query: params.get('q') ?? '',
    meal: MEAL_TYPES.find(t => t.id === params.get('meal'))?.id ?? 'all',
  }));
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searchFocused, setSearchFocused] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [brokenImgIds, setBrokenImgIds] = useState<Set<string>>(() => new Set());
  const lastUrlQRef = useRef<string | null>(params.get('q'));

  const markImgBroken = (id: string) => {
    setBrokenImgIds(prev => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  // Side drawer for viewing vs RecipeDialog for editing/creating
  const isMobile = useIsMobile();
  const [drawerRecipeId, setDrawerRecipeId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Recipe | 'new' | null>(null);
  const [sharedDraft, setSharedDraft] = useState<SharedRecipePayload | null>(null);
  const [showInlineVideo, setShowInlineVideo] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  useBackClose(Boolean(drawerRecipeId), () => setDrawerRecipeId(null));

  useEffect(() => {
    setShowInlineVideo(false);
  }, [drawerRecipeId]);

  const searchRef = useRef<HTMLInputElement>(null);
  const linkedOpened = useRef(false);

  // Sync URL ?q= externally (never clobber active typing)
  useEffect(() => {
    const qParam = params.get('q');
    if (qParam !== lastUrlQRef.current) {
      lastUrlQRef.current = qParam;
      setFilters(prev => ({ ...prev, query: qParam ?? '' }));
    }
  }, [params]);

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

  const recipes = useMemo(
    () => (isViewingShared ? (sharedData?.recipes ?? []) : localRecipes),
    [isViewingShared, sharedData?.recipes, localRecipes]
  );
  const inventory = useMemo(
    () => (isViewingShared ? (sharedData?.inventoryItems ?? []) : localInventory),
    [isViewingShared, sharedData?.inventoryItems, localInventory]
  );
  const catalog = useMemo(
    () => (isViewingShared ? (sharedData?.householdItems ?? []) : localCatalog),
    [isViewingShared, sharedData?.householdItems, localCatalog]
  );
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;

  useEffect(() => {
    if (linkedOpened.current || loading) return;
    const id = params.get('recipe');
    const shareTitle = params.get('share_title');
    const shareText = params.get('share_text');
    const shareUrl = params.get('share_url');
    if (shareTitle || shareText || shareUrl) {
      linkedOpened.current = true;
      setSharedDraft(parseSharedRecipeInput({ title: shareTitle, text: shareText, url: shareUrl }));
      setEditTarget('new');
      setParams(curr => {
        const next = new URLSearchParams(curr);
        next.delete('share_title');
        next.delete('share_text');
        next.delete('share_url');
        return next;
      }, { replace: true });
    } else if (params.get('new') === '1') {
      linkedOpened.current = true;
      setSharedDraft(null);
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
    const base = filterRecipes(recipes, filters, prefs.smartDefaults.quickRecipeMaxMinutes);
    if (!onlyAvailable) return base;
    return base
      .filter(r => matchMap.get(r.id)?.isReady70Plus)
      .sort((a, b) => (matchMap.get(b.id)?.matchPercent ?? 0) - (matchMap.get(a.id)?.matchPercent ?? 0));
  }, [recipes, filters, onlyAvailable, matchMap, prefs.smartDefaults.quickRecipeMaxMinutes]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, onlyAvailable]);

  const displayed = visible.slice(0, visibleCount);
  const drawerRecipe = useMemo(
    () => (drawerRecipeId ? recipes.find(r => r.id === drawerRecipeId) ?? null : null),
    [drawerRecipeId, recipes]
  );

  const mealCounts = useMemo(() => {
    const map = new Map<MealType, number>();
    for (const r of recipes) {
      for (const m of r.mealTypes) {
        map.set(m, (map.get(m) ?? 0) + 1);
      }
    }
    return map;
  }, [recipes]);

  const sheetFilterCount =
    Number(filters.meal !== 'all') +
    Number(onlyAvailable) +
    Number(filters.favorites) +
    Number(filters.quick) +
    Number(filters.light) +
    Number(filters.sort !== 'recent');

  const hasActiveFilters = Boolean(filters.query.trim()) || sheetFilterCount > 0;

  // Publish live filter count & listen for open-filters from HomeSpace floating search pill
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('home:filter-count', { detail: { count: sheetFilterCount } })
    );
  }, [sheetFilterCount]);

  useEffect(() => {
    const onOpenFilters = () => setFiltersOpen(true);
    window.addEventListener('home:open-filters', onOpenFilters);
    return () => window.removeEventListener('home:open-filters', onOpenFilters);
  }, []);

  const handleSearchChange = (val: string) => {
    setFilters(prev => ({ ...prev, query: val }));
    lastUrlQRef.current = val ? val : null;
    setParams(
      curr => {
        const next = new URLSearchParams(curr);
        if (val) next.set('q', val);
        else next.delete('q');
        return next;
      },
      { replace: true }
    );
  };

  const clearSheetFilters = () => {
    setFilters(prev => ({
      ...defaultRecipeFilters,
      query: prev.query,
    }));
    setOnlyAvailable(false);
  };

  const clearAllFilters = () => {
    setFilters(defaultRecipeFilters);
    setOnlyAvailable(false);
    lastUrlQRef.current = null;
    if (params.get('q')) {
      setParams(
        curr => {
          const next = new URLSearchParams(curr);
          next.delete('q');
          return next;
        },
        { replace: true }
      );
    }
  };

  const activeMealLabel = filters.meal === 'all' ? '' : getMealSlotMeta(filters.meal, prefs).label;
  const activeSortLabel = SORT_OPTIONS.find(o => o.value === filters.sort)?.label ?? '';

  const mealMenuFor = (recipe: Recipe): MenuProps => ({
    items: orderedMealSlots.map(slot => ({
      key: slot.id as MealSlotId,
      icon: isBuiltInMealSlot(slot.id) ? <MealDuotoneIcon type={slot.id} size={16} /> : <span>{slot.emoji}</span>,
      label: slot.label,
      onClick: () => {
        setMealForSlot(slot.id, recipe.id, today);
        antMessage.success(`تمت إضافة «${recipe.title}» إلى ${slot.label} اليوم`);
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
      {/* ================= NOON-STYLE UNIFIED SEARCH BAR WITH EMBEDDED FILTER TRIGGER ================= */}
      <div className="flex flex-col gap-2">
        <div className="flex h-10.5 items-center gap-1.5 rounded-xl border border-input bg-card/95 px-2.5 shadow-2xs transition-colors">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={searchRef}
            type="text"
            enterKeyHint="search"
            value={filters.query}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            onChange={e => handleSearchChange(e.target.value)}
            placeholder="دوّر على أكلة أو مكوّن من البيت…"
            aria-label="ابحث باسم الأكلة أو بالمكونات"
            className="input-bare min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground"
          />
          {filters.query && (
            <button
              type="button"
              onClick={() => {
                handleSearchChange('');
                searchRef.current?.focus();
              }}
              aria-label="مسح البحث"
              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-expanded={filtersOpen}
            aria-label="فلترة وترتيب الوصفات"
            title="نوع الوجبة والخصائص والترتيب"
            className={cn(
              'relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors',
              filtersOpen || sheetFilterCount > 0
                ? 'border-primary/35 bg-primary/14 text-primary'
                : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <SlidersHorizontal className="size-4" />
            {sheetFilterCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -start-1 grid size-4 place-items-center rounded-full bg-primary text-[9px] font-black tabular-nums text-primary-foreground"
              >
                {sheetFilterCount}
              </span>
            )}
          </button>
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
                onClick={() => handleSearchChange(name)}
                className="inline-flex h-7.5 shrink-0 items-center rounded-full border border-home-border bg-home-raised/70 px-2.5 text-[11px] font-semibold text-home-muted hover:border-home-accent hover:text-home-text"
              >
                {name}
              </button>
            ))}
          </div>
        )}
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

      {/* ================= RESULTS COUNTER + REMOVABLE ACTIVE FILTER CHIPS ================= */}
      {!loading && recipes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-0.5 text-xs text-muted-foreground">
          <span className="font-semibold">
            {displayed.length < visible.length ? (
              <>
                عرض <strong className="tabular-nums text-foreground">{displayed.length}</strong> من{' '}
                <strong className="tabular-nums text-foreground">{visible.length}</strong> وصفة
              </>
            ) : (
              <>
                <strong className="tabular-nums text-foreground">{visible.length}</strong> وصفة
              </>
            )}
          </span>

          {filters.meal !== 'all' && (
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, meal: 'all' }))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary"
            >
              <span>{activeMealLabel}</span>
              <X className="size-3" />
            </button>
          )}

          {onlyAvailable && (
            <button
              type="button"
              onClick={() => setOnlyAvailable(false)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
            >
              <span>متاح 70%+</span>
              <X className="size-3" />
            </button>
          )}

          {filters.favorites && (
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, favorites: false }))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300"
            >
              <span>المفضلة</span>
              <X className="size-3" />
            </button>
          )}

          {filters.quick && (
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, quick: false }))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300"
            >
              <span>سريعة</span>
              <X className="size-3" />
            </button>
          )}

          {filters.light && (
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, light: false }))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
            >
              <span>خفيفة</span>
              <X className="size-3" />
            </button>
          )}

          {filters.sort !== 'recent' && (
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, sort: 'recent' }))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-bold text-foreground"
            >
              <ArrowUpDown className="size-3 text-primary" />
              <span>{activeSortLabel}</span>
              <X className="size-3" />
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="cursor-pointer px-1.5 py-0.5 text-[11px] font-bold text-primary hover:underline"
            >
              مسح الكل
            </button>
          )}
        </div>
      )}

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
            onClick={clearAllFilters}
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
                  className="home-card-shadow group relative flex flex-col overflow-hidden rounded-2xl border border-border-default bg-bg-surface transition-all duration-200 active:scale-[0.985] hover:-translate-y-0.5 hover:border-space-border"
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
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15"
                          />
                        </>
                      ) : (
                        <div className="grid size-full place-items-center transition-transform duration-300 group-hover:scale-105">
                          <MealDuotoneIcon type={toMealIconType(firstMealId)} size={42} />
                        </div>
                      )}
                      {recipe.durationMinutes !== null && (
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full border border-border-default bg-bg-surface/90 px-2 py-0.5 text-[10px] font-bold tabular-nums text-text-primary shadow-xs backdrop-blur-md">
                          <Clock3 size={10} /> {recipe.durationMinutes} د
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:gap-2 sm:p-3.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {recipe.mealTypes
                          .slice(0, 1)
                          .map(typeId => {
                            const meta = getMealSlotMeta(typeId, prefs);
                            return (
                              <span
                                key={typeId}
                                className="rounded-md bg-home-raised px-1.5 py-0.5 text-[10px] font-bold text-home-muted"
                              >
                                {meta.label}
                              </span>
                            );
                          })}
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
                          className="grid size-10 place-items-center rounded-full border border-border-default bg-bg-surface/90 text-text-primary shadow-xs backdrop-blur-md transition-transform active:scale-95 hover:scale-105 hover:bg-space-primary hover:text-space-primary-fg"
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
                        className={`grid size-10 place-items-center rounded-full border border-border-default bg-bg-surface/90 shadow-xs backdrop-blur-md transition-transform active:scale-95 hover:scale-105 ${
                          recipe.isFavorite ? 'text-danger-base' : 'text-text-secondary hover:text-danger-base'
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
        placement={isMobile ? 'bottom' : 'left'}
        width={isMobile ? undefined : 480}
        height={isMobile ? '88dvh' : undefined}
        maskClosable
        destroyOnHidden
        styles={
          isMobile
            ? {
                wrapper: {
                  left: 0,
                  right: 0,
                  width: '100%',
                  borderRadius: '24px 24px 0 0',
                  overflow: 'hidden',
                  boxShadow: '0 -14px 40px rgba(0,0,0,0.3)',
                },
              }
            : undefined
        }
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
        {drawerRecipe && (() => {
          let drawerVideo = '';
          try {
            drawerVideo = safeMediaUrl(drawerRecipe.videoUrl ?? '', true);
          } catch {
            drawerVideo = '';
          }
          const ytId = drawerVideo ? extractYouTubeVideoId(drawerVideo) : null;
          let drawerImage = '';
          try {
            drawerImage = safeMediaUrl(drawerRecipe.imageUrl ?? '');
          } catch {
            drawerImage = '';
          }
          return (
          <div dir="rtl" className="flex flex-col gap-4">
            {/* Cover / Inline YouTube Video Player */}
            {ytId && showInlineVideo ? (
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border-default bg-black">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                  title={drawerRecipe.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="size-full border-0"
                />
              </div>
            ) : (
              <div className="relative h-44 overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-teal-500/10">
                {drawerImage && !brokenImgIds.has(drawerRecipe.id) ? (
                  <img
                    src={drawerImage}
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
                {ytId && (
                  <button
                    type="button"
                    onClick={() => setShowInlineVideo(true)}
                    className="absolute bottom-3 start-3 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-slate-950/80 px-3.5 text-xs font-bold text-text-on-accent backdrop-blur-sm transition-transform hover:scale-105 cursor-pointer"
                  >
                    <Play size={14} className="fill-current" />
                    <span>تشغيل الفيديو</span>
                  </button>
                )}
              </div>
            )}

            {/* Video Action Bar */}
            {drawerVideo && (
              <div className="flex flex-wrap items-center gap-2">
                {ytId ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowInlineVideo(v => !v)}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-space-border bg-space-soft px-3.5 text-xs font-bold text-space-text transition-opacity hover:opacity-90 cursor-pointer"
                    >
                      <Play size={14} className={showInlineVideo ? '' : 'fill-current'} />
                      <span>{showInlineVideo ? 'عرض الصورة' : 'تشغيل الفيديو هنا'}</span>
                    </button>
                    <a
                      href={drawerVideo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3.5 text-xs font-bold text-text-primary hover:border-space-border"
                    >
                      <ExternalLink size={14} />
                      <span>فتح على YouTube</span>
                    </a>
                  </>
                ) : (
                  <a
                    href={drawerVideo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-space-border bg-space-soft px-4 text-xs font-bold text-space-text transition-opacity hover:opacity-90"
                  >
                    <ExternalLink size={15} />
                    <span>مشاهدة الفيديو على {getVideoSourceLabel(drawerVideo)}</span>
                  </a>
                )}
              </div>
            )}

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
          );
        })()}
      </Drawer>

      {/* Unified Filter & Sort Bottom Sheet */}
      <ResponsiveOverlay
        open={filtersOpen}
        kind="details"
        onOpenChange={setFiltersOpen}
        title="تصفية وترتيب الأكلات"
        description="اختر نوع الوجبة أو الخصائص أو طريقة الترتيب"
        icon={
          <IconBadge tone="primary" size="md">
            <SlidersHorizontal />
          </IconBadge>
        }
        desktopClassName="max-w-lg"
        footer={
          <div dir="rtl" className="flex w-full items-center gap-2">
            {sheetFilterCount > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={clearSheetFilters}
                className="h-11"
              >
                مسح الكل
              </Button>
            )}
            <Button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="h-11 flex-1"
            >
              عرض النتائج ({visible.length} وصفة)
            </Button>
          </div>
        }
      >
        <div dir="rtl" className="flex flex-col gap-5" data-vaul-no-drag>
          {/* Meal Type Grid */}
          <div className="flex flex-col gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
              <ChefHat className="size-3.5 text-primary" />
              <span>نوع الوجبة</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={filters.meal === 'all'}
                onClick={() => setFilters(prev => ({ ...prev, meal: 'all' }))}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all active:scale-[0.98]',
                  filters.meal === 'all'
                    ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                    : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-xl [&_svg]:size-4',
                      filters.meal === 'all'
                        ? 'bg-primary/15 text-primary'
                        : 'bg-card text-muted-foreground'
                    )}
                  >
                    <ChefHat />
                  </span>
                  <span className="truncate text-xs font-bold">كل الوجبات</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums',
                    filters.meal === 'all'
                      ? 'bg-primary/15 text-primary'
                      : 'bg-card text-muted-foreground'
                  )}
                >
                  {recipes.length}
                </span>
              </button>

              {orderedMealSlots.map(m => {
                const mealId = m.id as MealType;
                const active = filters.meal === mealId;
                const count = mealCounts.get(mealId) ?? 0;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilters(prev => ({ ...prev, meal: mealId }))}
                    className={cn(
                      'flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all active:scale-[0.98]',
                      active
                        ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                        : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'grid size-8 shrink-0 place-items-center rounded-xl',
                          active ? 'bg-primary/15' : 'bg-card'
                        )}
                      >
                        {isBuiltInMealSlot(m.id) ? (
                          <MealDuotoneIcon type={toMealIconType(m.id)} size={16} />
                        ) : (
                          <span className="text-sm">{m.emoji}</span>
                        )}
                      </span>
                      <span className="truncate text-xs font-bold">{m.label}</span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums',
                        active
                          ? 'bg-primary/15 text-primary'
                          : 'bg-card text-muted-foreground'
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recipe Traits */}
          <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
            <span className="text-xs font-extrabold text-foreground">خصائص الوصفة</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={onlyAvailable}
                onClick={() => setOnlyAvailable(v => !v)}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all active:scale-[0.98]',
                  onlyAvailable
                    ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                    : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <RecipeTraitIcon trait="available" size={16} />
                  <span className="truncate text-xs font-bold">متاح 70%+</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums',
                    onlyAvailable
                      ? 'bg-primary/15 text-primary'
                      : 'bg-card text-muted-foreground'
                  )}
                >
                  {ready70Count}
                </span>
              </button>

              {(
                [
                  { key: 'favorites' as const, trait: 'favorites' as const, label: 'المفضلة فقط' },
                  { key: 'quick' as const, trait: 'quick' as const, label: 'سريعة (≤ 30د)' },
                  { key: 'light' as const, trait: 'light' as const, label: 'خفيفة' },
                ] as const
              ).map(opt => {
                const active = filters[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilters(prev => ({ ...prev, [opt.key]: !prev[opt.key] }))}
                    className={cn(
                      'flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all active:scale-[0.98]',
                      active
                        ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                        : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <RecipeTraitIcon trait={opt.trait} size={16} />
                      <span className="truncate text-xs font-bold">{opt.label}</span>
                    </span>
                    {active && <Check className="size-4 shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sort Options */}
          <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
              <ArrowUpDown className="size-3.5 text-primary" />
              <span>الترتيب</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {SORT_OPTIONS.map(opt => {
                const active = filters.sort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilters(prev => ({ ...prev, sort: opt.value }))}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 py-2 text-center text-xs font-bold transition-all active:scale-[0.98]',
                      active
                        ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                        : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </ResponsiveOverlay>

      {/* Existing RecipeDialog Preserved 100% */}
      {editTarget && (
        <RecipeDialog
          key={editTarget === 'new' ? (sharedDraft?.sourceUrl ? `new-${sharedDraft.sourceUrl}` : 'new') : editTarget.id}
          recipe={editTarget === 'new' ? undefined : editTarget}
          creating={editTarget === 'new'}
          initialEditing={true}
          initialShare={editTarget === 'new' ? sharedDraft : null}
          onClose={() => {
            setEditTarget(null);
            setSharedDraft(null);
          }}
          onSaved={msg => antMessage.success(msg)}
        />
      )}
      <KeyboardShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </section>
    </SharedSectionGate>
  );
}
