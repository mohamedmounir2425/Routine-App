import { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { Link } from 'react-router-dom';
import { App, Drawer, Dropdown, Input, Tooltip, type MenuProps } from 'antd';
import {
  Archive,
  ArrowLeft,
  Check,
  ChefHat,
  Clock3,
  Copy,
  Dices,
  Heart,
  Hourglass,
  ListChecks,
  PackageCheck,
  Plus,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import type { LifeTask } from '../../types';
import { saveTask, toggleTaskCompletion } from '../../db/taskQueries';
import { getLocalDateString } from '../../utils/dateUtils';
import { isHomeTaskDone, isShoppingTask } from './homeTasks';
import { isSpaceTaskDue } from '../../shared/tasks/taskCalendar';
import { MEAL_TYPES, safeMediaUrl, type Recipe } from './recipes/recipeModel';
import { toggleRecipeFavorite } from './recipes/recipeRepository';
import { inventoryFlags, type InventoryItem } from './inventory/inventoryModel';
import {
  SHOPPING_STORE_CONTEXTS,
  canReceiveShoppingItem,
  deriveShoppingState,
  emptyShoppingDraft,
  formatShoppingQuantityBadge,
  normalizeShoppingKey,
  parseShoppingTitle,
  type ShoppingItem,
  type ShoppingStoreContext,
} from './shopping/shoppingModel';
import {
  addRecipeIngredientsToShopping,
  addShortagesFromInventoryToShopping,
  migrateLegacyShoppingTasks,
  saveShoppingItem,
  toggleShoppingItemBought,
} from './shopping/shoppingRepository';
import {
  MEAL_SLOT_META,
  addExtraMealSlot,
  getCurrentMealSlot,
  loadTodayMealPlan,
  removeExtraMealSlot,
  setMealForSlot,
  subscribeTodayMealPlan,
  type MealSlotId,
  type TodayMealPlan,
} from './homeMealPlan';

function ProgressRing({ done, total }: { done: number; total: number }) {
  const pct = total ? done / total : 1;
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className="relative grid size-11 shrink-0 place-items-center" aria-hidden="true">
      <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
        <circle cx="22" cy="22" r={radius} fill="none" strokeWidth="4.5" className="stroke-sky-500/15" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          className="stroke-sky-500 transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute text-[11px] font-extrabold text-sky-600 dark:text-sky-400">
        {Math.round(pct * 100)}%
      </span>
    </span>
  );
}

export function HomeOverview() {
  const { message } = App.useApp();
  const today = getLocalDateString();

  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  // Smart Time-Aware Meal Plan State
  const [mealPlan, setMealPlan] = useState<TodayMealPlan>(() => loadTodayMealPlan(today));
  const [activeSlot, setActiveSlot] = useState<MealSlotId>(() => getCurrentMealSlot());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  // Quick Shopping & Chores Inline Inputs
  const [shopDraft, setShopDraft] = useState('');
  const [shopStoreFilter, setShopStoreFilter] = useState<ShoppingStoreContext | 'all'>('all');
  const [choreDraft, setChoreDraft] = useState('');

  useEffect(() => {
    setMealPlan(loadTodayMealPlan(today));
    return subscribeTodayMealPlan(() => setMealPlan(loadTodayMealPlan(today)));
  }, [today]);

  useEffect(() => {
    void migrateLegacyShoppingTasks();
    const sub = liveQuery(async () => ({
      tasks: await db.tasks.where('spaceId').equals('home').toArray(),
      shoppingItems: await db.shoppingItems.toArray(),
      recipes: await db.recipes.toArray(),
      inventory: await db.inventoryItems.toArray(),
    })).subscribe({
      next: data => {
        setTasks(data.tasks);
        setShoppingItems(
          data.shoppingItems
            .filter(i => !i.archivedAt)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
        setRecipes(data.recipes);
        setInventory(data.inventory);
        setLoading(false);
      },
      error: () => {
        message.error('تعذر تحميل بيانات المنزل.');
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [message]);

  // Derived Shopping Metrics
  const pendingShopping = useMemo(
    () =>
      shoppingItems.filter(item => {
        const st = deriveShoppingState(item);
        return st === 'needed' || st === 'partially_bought';
      }),
    [shoppingItems]
  );

  const pendingStockCount = useMemo(
    () => shoppingItems.filter(canReceiveShoppingItem).length,
    [shoppingItems]
  );

  const visibleShopping = useMemo(
    () =>
      shopStoreFilter === 'all'
        ? pendingShopping
        : pendingShopping.filter(i => i.storeContext === shopStoreFilter),
    [pendingShopping, shopStoreFilter]
  );

  // Derived Inventory Metrics
  const urgentInventory = useMemo(
    () =>
      inventory.filter(item => {
        const f = inventoryFlags(item, today);
        return f.expired || f.expiring || f.useFirst;
      }),
    [inventory, today]
  );

  const shortageCount = useMemo(() => {
    const openKeys = new Set(pendingShopping.map(i => normalizeShoppingKey(i.title)));
    return inventory.filter(item => {
      const f = inventoryFlags(item, today);
      return (f.out || f.low) && !openKeys.has(normalizeShoppingKey(item.name));
    }).length;
  }, [inventory, pendingShopping, today]);

  // Helper: check recipe ingredient availability against current pantry
  const availablePantryNames = useMemo(
    () =>
      inventory
        .filter(i => !inventoryFlags(i, today).out)
        .map(i => normalizeShoppingKey(i.name)),
    [inventory, today]
  );

  const getRecipeReadiness = (recipe: Recipe) => {
    const total = recipe.ingredients.length;
    if (!total) return { have: 0, total: 0 };
    const have = recipe.ingredients.filter(ing => {
      const key = normalizeShoppingKey(ing.name);
      return key && availablePantryNames.some(p => p.includes(key) || key.includes(p));
    }).length;
    return { have, total };
  };

  // Derived Tasks for Today
  const todayChores = useMemo(
    () =>
      tasks
        .filter(
          t =>
            !isShoppingTask(t) &&
            isSpaceTaskDue(t, today) &&
            (t.isRecurring || (!!t.dueDate && t.dueDate <= today))
        )
        .sort(
          (a, b) =>
            Number(isHomeTaskDone(a, today)) - Number(isHomeTaskDone(b, today)) ||
            (a.dueDate ?? today).localeCompare(b.dueDate ?? today)
        ),
    [tasks, today]
  );

  const doneChoresCount = useMemo(
    () => todayChores.filter(t => isHomeTaskDone(t, today)).length,
    [todayChores, today]
  );

  // Visible meal slots (always breakfast, lunch, dinner + any enabled extra slots)
  const visibleSlots: MealSlotId[] = useMemo(
    () => ['breakfast', 'lunch', 'dinner', ...mealPlan.extraSlots],
    [mealPlan.extraSlots]
  );

  const activeRecipe = useMemo(() => {
    const id = mealPlan.slots[activeSlot];
    return id ? recipes.find(r => r.id === id) ?? null : null;
  }, [mealPlan.slots, activeSlot, recipes]);

  // Actions
  const handlePickRecipe = (recipe: Recipe) => {
    setMealForSlot(activeSlot, recipe.id, today);
    setPickerOpen(false);
    setPickerQuery('');
    message.success(`تم اعتماد «${recipe.title}» لوجبة ${MEAL_SLOT_META[activeSlot].label}`);
  };

  const handleSuggestForSlot = () => {
    const slotMeta = MEAL_SLOT_META[activeSlot];
    const matching = recipes.filter(r => r.mealTypes.includes(slotMeta.mealType));
    const pool = matching.length ? matching : recipes;
    if (!pool.length) {
      message.info('أضف وصفات في «أكلات البيت» أولاً لنقترح لك وجبة.');
      return;
    }
    const currentId = mealPlan.slots[activeSlot];
    const candidates = pool.length > 1 ? pool.filter(r => r.id !== currentId) : pool;
    // Prefer recipes with higher pantry availability
    const scored = [...candidates].sort((a, b) => {
      const ra = getRecipeReadiness(a);
      const rb = getRecipeReadiness(b);
      const pa = ra.total ? ra.have / ra.total : 0;
      const pb = rb.total ? rb.have / rb.total : 0;
      return pb - pa;
    });
    const topPool = scored.slice(0, Math.min(3, scored.length));
    const chosen = topPool[Math.floor(Math.random() * topPool.length)];
    if (chosen) {
      setMealForSlot(activeSlot, chosen.id, today);
      message.success(`اقتراح ${slotMeta.label}: ${chosen.title}`);
    }
  };

  const handleClearSlot = () => {
    setMealForSlot(activeSlot, null, today);
    message.info(`تمت إزالة وجبة ${MEAL_SLOT_META[activeSlot].label}`);
  };

  const handleAddExtraSlot = (slot: 'snack' | 'sandwich') => {
    addExtraMealSlot(slot, today);
    setActiveSlot(slot);
  };

  const handleRemoveExtraSlot = (slot: 'snack' | 'sandwich') => {
    removeExtraMealSlot(slot, today);
    if (activeSlot === slot) setActiveSlot(getCurrentMealSlot());
  };

  const handleSendIngredients = async (recipe: Recipe) => {
    if (!recipe.ingredients.length) {
      message.info('لا توجد مقادير مسجلة لهذه الوصفة.');
      return;
    }
    setBusy('ingredients');
    try {
      const { added } = await addRecipeIngredientsToShopping(recipe);
      if (added > 0) message.success(`تم نقل ${added} مقادير إلى المشتريات`);
      else message.info('جميع المقادير موجودة بالفعل في المشتريات.');
    } catch {
      message.error('تعذر نقل المقادير للمشتريات.');
    } finally {
      setBusy('');
    }
  };

  const handleImportShortages = async () => {
    setBusy('shortages');
    try {
      const shortages = inventory.filter(item => {
        const f = inventoryFlags(item, today);
        return f.out || f.low;
      });
      const { added } = await addShortagesFromInventoryToShopping(shortages, today);
      if (added > 0) message.success(`تمت إضافة ${added} أصناف ناقصة للمشتريات`);
      else message.info('كل النواقص موجودة بالفعل في المشتريات.');
    } catch {
      message.error('تعذر استيراد النواقص.');
    } finally {
      setBusy('');
    }
  };

  const handleQuickAddShop = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = shopDraft.trim();
    if (!raw || busy) return;
    setBusy('shop-add');
    try {
      const parsed = parseShoppingTitle(raw);
      await saveShoppingItem({
        ...emptyShoppingDraft(),
        title: parsed.title,
        quantityText: parsed.quantityText,
        storeContext: shopStoreFilter === 'all' ? 'supermarket' : shopStoreFilter,
        sourceType: 'manual',
      });
      setShopDraft('');
      message.success(`أُضيف «${parsed.title}» للمشتريات`);
    } catch {
      message.error('تعذر إضافة الصنف.');
    } finally {
      setBusy('');
    }
  };

  const handleToggleShop = async (item: ShoppingItem) => {
    if (busy) return;
    setBusy(item.id);
    try {
      const updated = await toggleShoppingItemBought(item.id);
      message.success(updated.isBought ? `تم شراء «${item.title}»` : `أُعيد «${item.title}» للمطلوب`);
    } catch {
      message.error('تعذر تحديث الصنف.');
    } finally {
      setBusy('');
    }
  };

  const handleCopyShoppingList = async () => {
    if (!visibleShopping.length) {
      message.info('لا توجد أصناف مطلوبة للنسخ.');
      return;
    }
    const text =
      'قائمة المشتريات:\n' +
      visibleShopping
        .map(i => {
          const q = formatShoppingQuantityBadge(i);
          return `- ${i.title}${q ? ` (${q})` : ''}`;
        })
        .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      message.success('تم نسخ قائمة المشتريات');
    } catch {
      message.error('تعذر النسخ.');
    }
  };

  const handleQuickAddChore = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = choreDraft.trim();
    if (!title || busy) return;
    setBusy('chore-add');
    try {
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `home_task_${Date.now()}`;
      await saveTask({
        id,
        spaceId: 'home',
        title,
        priority: 'medium',
        status: 'TODO',
        isCompleted: false,
        dueDate: today,
        isRecurring: false,
        createdAt: new Date().toISOString(),
      });
      setChoreDraft('');
      message.success(`أُضيفت «${title}» لأعمال اليوم`);
    } catch {
      message.error('تعذر إضافة المهمة.');
    } finally {
      setBusy('');
    }
  };

  const handleToggleChore = async (task: LifeTask) => {
    if (busy) return;
    setBusy(task.id);
    try {
      await toggleTaskCompletion(task.id, today);
    } catch {
      message.error('تعذر تحديث المهمة.');
    } finally {
      setBusy('');
    }
  };

  const extraSlotMenu: MenuProps = {
    items: (['snack', 'sandwich'] as const).map(slot => {
      const enabled = mealPlan.extraSlots.includes(slot);
      return {
        key: slot,
        label: `${MEAL_SLOT_META[slot].emoji} ${MEAL_SLOT_META[slot].label}`,
        disabled: enabled,
        onClick: () => handleAddExtraSlot(slot),
      };
    }),
  };

  const pickerRecipes = useMemo(() => {
    const q = normalizeShoppingKey(pickerQuery);
    const slotMeta = MEAL_SLOT_META[activeSlot];
    return [...recipes]
      .filter(r => !q || normalizeShoppingKey(`${r.title} ${r.ingredients.map(i => i.name).join(' ')}`).includes(q))
      .sort((a, b) => {
        const am = Number(a.mealTypes.includes(slotMeta.mealType));
        const bm = Number(b.mealTypes.includes(slotMeta.mealType));
        return bm - am || Number(b.isFavorite) - Number(a.isFavorite) || a.title.localeCompare(b.title, 'ar');
      });
  }, [recipes, pickerQuery, activeSlot]);

  const activeReadiness = activeRecipe ? getRecipeReadiness(activeRecipe) : { have: 0, total: 0 };
  const activeCover = activeRecipe ? safeMediaUrl(activeRecipe.imageUrl) : '';
  const choresPct = todayChores.length ? Math.round((doneChoresCount / todayChores.length) * 100) : 100;

  return (
    <div className="flex flex-col gap-5" dir="rtl">
      {/* ================= 1. COMPACT SUMMARY STRIP ================= */}
      <section className="grid grid-cols-3 gap-3 max-[640px]:gap-2" aria-label="ملخص اليوم">
        <Link
          to="/home/shopping"
          className="group flex items-center gap-3 rounded-2xl border border-home-border bg-home-panel p-3.5 no-underline transition-all hover:-translate-y-0.5 hover:border-home-accent hover:shadow-sm max-[640px]:flex-col max-[640px]:items-start max-[640px]:gap-1.5 max-[640px]:p-3"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-500/12 text-rose-500 max-[640px]:size-8">
            <ShoppingBasket size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-home-muted">المشتريات</div>
            <div className="flex items-baseline gap-1 text-xl font-extrabold text-home-text max-[640px]:text-lg">
              <span>{pendingShopping.length}</span>
              <span className="text-xs font-semibold text-home-muted">
                {pendingShopping.length ? 'نواقص' : 'مكتملة'}
              </span>
            </div>
            <div className="hidden truncate text-[11px] text-home-muted sm:block">
              {pendingShopping.length
                ? pendingShopping.slice(0, 2).map(i => i.title).join('، ')
                : 'كل الاحتياجات متوفرة'}
            </div>
          </div>
        </Link>

        <Link
          to={urgentInventory.length ? '/home/inventory?filter=first' : '/home/inventory'}
          className="group flex items-center gap-3 rounded-2xl border border-home-border bg-home-panel p-3.5 no-underline transition-all hover:-translate-y-0.5 hover:border-home-accent hover:shadow-sm max-[640px]:flex-col max-[640px]:items-start max-[640px]:gap-1.5 max-[640px]:p-3"
        >
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl max-[640px]:size-8 ${
              urgentInventory.length
                ? 'bg-amber-500/14 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {urgentInventory.length ? <Hourglass size={19} /> : <Archive size={19} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-home-muted">الخزين</div>
            <div className="flex items-baseline gap-1 text-xl font-extrabold text-home-text max-[640px]:text-lg">
              <span>{urgentInventory.length || inventory.length}</span>
              <span className="text-xs font-semibold text-home-muted">
                {urgentInventory.length ? 'عاجل' : 'صنف'}
              </span>
            </div>
            <div className="hidden truncate text-[11px] text-home-muted sm:block">
              {urgentInventory.length
                ? urgentInventory.slice(0, 2).map(i => i.name).join('، ')
                : 'لا توجد صلاحيات قريبة'}
            </div>
          </div>
        </Link>

        <a
          href="#home-chores-card"
          className="group flex items-center gap-3 rounded-2xl border border-home-border bg-home-panel p-3.5 no-underline transition-all hover:-translate-y-0.5 hover:border-home-accent hover:shadow-sm max-[640px]:flex-col max-[640px]:items-start max-[640px]:gap-1.5 max-[640px]:p-3"
        >
          <ProgressRing done={doneChoresCount} total={todayChores.length} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-home-muted">أعمال اليوم</div>
            <div className="flex items-baseline gap-1 text-xl font-extrabold text-home-text max-[640px]:text-lg">
              <span>{doneChoresCount}</span>
              <span className="text-xs font-semibold text-home-muted">من {todayChores.length}</span>
            </div>
            <div className="hidden truncate text-[11px] text-home-muted sm:block">
              {todayChores.length - doneChoresCount > 0
                ? `متبقي ${todayChores.length - doneChoresCount} مهام`
                : 'كل المهام منجزة'}
            </div>
          </div>
        </a>
      </section>

      {/* ================= 2. SMART ACTIONABLE NUDGES (ONLY IF NEEDED) ================= */}
      {(shortageCount > 0 || pendingStockCount > 0 || urgentInventory.length > 0) && (
        <section className="flex flex-wrap items-center gap-2" aria-label="إجراءات سريعة مقترحة">
          {shortageCount > 0 && (
            <button
              type="button"
              disabled={busy === 'shortages'}
              onClick={handleImportShortages}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-700 transition-colors hover:bg-amber-500/15 dark:text-amber-300"
            >
              <Sparkles size={14} />
              <span>{shortageCount} أصناف خلصت في الخزين — أضفهم للمشتريات</span>
            </button>
          )}
          {pendingStockCount > 0 && (
            <Link
              to="/home/shopping"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-700 no-underline transition-colors hover:bg-emerald-500/15 dark:text-emerald-300"
            >
              <PackageCheck size={14} />
              <span>{pendingStockCount} مشتريات بانتظار الإدخال للخزين</span>
              <ArrowLeft size={13} />
            </Link>
          )}
          {urgentInventory.length > 0 && (
            <Link
              to="/home/inventory?filter=first"
              className="inline-flex items-center gap-2 rounded-xl border border-home-border bg-home-panel px-3 py-1.5 text-xs font-bold text-home-text no-underline transition-colors hover:border-home-accent"
            >
              <Hourglass size={13} className="text-amber-500" />
              <span>استهلك أولاً: {urgentInventory.slice(0, 2).map(i => i.name).join('، ')}</span>
            </Link>
          )}
        </section>
      )}

      {/* ================= 3. BENTO GRID: SHOPPING & CHORES + SMART TODAY'S MENU ================= */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* RIGHT/END COLUMN ON MOBILE FIRST -> SMART TIME-AWARE TODAY'S MENU */}
        <section
          aria-label="منيو النهارده"
          className="order-1 overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs lg:order-2"
        >
          {/* Header + Time-Aware Segmented Switcher */}
          <div className="border-b border-home-border px-4 pt-3.5 pb-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-xl bg-orange-500/12 text-orange-600 dark:text-orange-400">
                  <ChefHat size={17} />
                </span>
                <div>
                  <h2 className="text-[15px] font-extrabold text-home-text leading-tight">منيو النهارده</h2>
                  <p className="text-[11px] text-home-muted">يتغير تلقائياً حسب وقت اليوم</p>
                </div>
              </div>
              <Link
                to="/home/recipes"
                className="inline-flex items-center gap-1 text-xs font-bold text-home-accent no-underline hover:underline"
              >
                <span>الأكلات ({recipes.length})</span>
                <ArrowLeft size={13} />
              </Link>
            </div>

            {/* Segmented Pill Switcher + Add Extra Slot (+) */}
            <div className="flex items-center gap-1.5">
              <div
                role="tablist"
                aria-label="وجبات اليوم"
                className="flex flex-1 items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]"
              >
                {visibleSlots.map(slot => {
                  const meta = MEAL_SLOT_META[slot];
                  const selected = activeSlot === slot;
                  const hasMeal = Boolean(mealPlan.slots[slot]);
                  const isExtra = slot === 'snack' || slot === 'sandwich';
                  return (
                    <button
                      key={slot}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveSlot(slot)}
                      className={`relative flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${
                        selected
                          ? 'bg-home-panel text-home-text shadow-xs'
                          : 'text-home-muted hover:text-home-text'
                      }`}
                    >
                      <span aria-hidden="true">{meta.emoji}</span>
                      <span>{meta.short}</span>
                      {hasMeal && (
                        <span
                          className="size-1.5 rounded-full bg-emerald-500"
                          title="تم اختيار وجبة"
                        />
                      )}
                      {isExtra && selected && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={e => {
                            e.stopPropagation();
                            handleRemoveExtraSlot(slot);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.stopPropagation();
                              handleRemoveExtraSlot(slot);
                            }
                          }}
                          title="إزالة الوجبة الإضافية"
                          className="ms-0.5 grid size-4 place-items-center rounded-full text-home-muted hover:bg-home-raised hover:text-rose-500"
                        >
                          <X size={11} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {mealPlan.extraSlots.length < 2 && (
                <Dropdown menu={extraSlotMenu} trigger={['click']} placement="bottomLeft">
                  <Tooltip title="إضافة سناكس أو وجبة إضافية">
                    <button
                      type="button"
                      aria-label="إضافة وجبة إضافية لليوم"
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-muted transition-colors hover:border-home-accent hover:text-home-accent"
                    >
                      <Plus size={16} />
                    </button>
                  </Tooltip>
                </Dropdown>
              )}
            </div>
          </div>

          {/* Active Meal Slot Body */}
          <div className="p-4">
            {loading ? (
              <div className="py-8 text-center text-sm text-home-muted">جارٍ تحميل منيو اليوم…</div>
            ) : activeRecipe ? (
              <div className="flex flex-col gap-3">
                {/* Visual Cover / Gradient Banner */}
                <Link
                  to={`/home/recipes?recipe=${encodeURIComponent(activeRecipe.id)}`}
                  className="relative block h-36 overflow-hidden rounded-xl border border-home-border bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-teal-500/10 no-underline"
                >
                  {activeCover ? (
                    <img
                      src={activeCover}
                      alt={activeRecipe.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-5xl">
                      {MEAL_SLOT_META[activeSlot].emoji}
                    </div>
                  )}
                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-home-panel/85 px-2.5 py-1 text-[11px] font-bold text-home-text backdrop-blur-md">
                    {MEAL_SLOT_META[activeSlot].emoji} {MEAL_SLOT_META[activeSlot].label}
                  </span>
                  {activeRecipe.durationMinutes && (
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-home-panel/85 px-2.5 py-1 text-[11px] font-bold text-home-text backdrop-blur-md">
                      <Clock3 size={12} /> {activeRecipe.durationMinutes} د
                    </span>
                  )}
                </Link>

                {/* Title + Favorite + Readiness */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to={`/home/recipes?recipe=${encodeURIComponent(activeRecipe.id)}`}
                      className="block truncate text-base font-extrabold text-home-text no-underline hover:text-home-accent"
                    >
                      {activeRecipe.title}
                    </Link>
                    {activeReadiness.total > 0 && (
                      <div
                        className={`mt-1 text-xs font-bold ${
                          activeReadiness.have === activeReadiness.total
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-home-muted'
                        }`}
                      >
                        {activeReadiness.have === activeReadiness.total
                          ? '✓ كل المكونات متوفرة في الخزين'
                          : `متوفر ${activeReadiness.have} من ${activeReadiness.total} مكونات في البيت`}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleRecipeFavorite(activeRecipe.id)}
                    aria-label="المفضلة"
                    className={`grid size-8 shrink-0 place-items-center rounded-lg border transition-colors ${
                      activeRecipe.isFavorite
                        ? 'border-rose-500/30 bg-rose-500/12 text-rose-500'
                        : 'border-home-border bg-home-raised text-home-muted hover:text-rose-500'
                    }`}
                  >
                    <Heart size={15} fill={activeRecipe.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <Link
                    to={`/home/recipes?recipe=${encodeURIComponent(activeRecipe.id)}`}
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-xl bg-home-button px-3 text-xs font-bold text-home-button-text no-underline transition-colors hover:bg-home-button-hover"
                  >
                    عرض الوصفة
                  </Link>
                  <Tooltip title="تغيير الأكلة">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-text transition-colors hover:border-home-accent"
                    >
                      <Search size={15} />
                    </button>
                  </Tooltip>
                  <Tooltip title="اقترح أكلة أخرى">
                    <button
                      type="button"
                      onClick={handleSuggestForSlot}
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-text transition-colors hover:border-home-accent"
                    >
                      <Dices size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip title="نقل المقادير للمشتريات">
                    <button
                      type="button"
                      disabled={busy === 'ingredients' || !activeRecipe.ingredients.length}
                      onClick={() => void handleSendIngredients(activeRecipe)}
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-accent transition-colors hover:border-home-accent disabled:opacity-40"
                    >
                      <ShoppingBasket size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip title="إزالة من منيو اليوم">
                    <button
                      type="button"
                      onClick={handleClearSlot}
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-muted transition-colors hover:border-rose-500/40 hover:text-rose-500"
                    >
                      <Trash2 size={15} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            ) : (
              /* Empty Slot State — Clean Dashed Card */
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-home-border bg-home-raised/40 px-4 py-7 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-home-panel text-2xl shadow-2xs">
                  {MEAL_SLOT_META[activeSlot].emoji}
                </span>
                <div>
                  <div className="text-sm font-extrabold text-home-text">
                    لسه مختارتش {MEAL_SLOT_META[activeSlot].label} النهارده
                  </div>
                  <p className="mt-0.5 text-xs text-home-muted">
                    اختر أكلة من مكتبة البيت أو خلينا نقترحلك حسب خزينك
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover"
                  >
                    <Plus size={15} />
                    <span>اختر من أكلات البيت</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSuggestForSlot}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3.5 text-xs font-bold text-home-text transition-colors hover:border-home-accent"
                  >
                    <Dices size={15} />
                    <span>اقترح لي</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* LEFT/START COLUMN -> QUICK SHOPPING + TODAY'S CHORES */}
        <div className="order-2 flex flex-col gap-4 lg:order-1">
          {/* Quick Shopping Card */}
          <section className="rounded-2xl border border-home-border bg-home-panel p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-xl bg-rose-500/12 text-rose-500">
                  <ShoppingBasket size={17} />
                </span>
                <div>
                  <h2 className="text-[15px] font-extrabold text-home-text leading-tight">
                    المشتريات السريعة
                  </h2>
                  <p className="text-[11px] text-home-muted">
                    {pendingShopping.length ? `${pendingShopping.length} صنف مطلوب` : 'القائمة مكتملة'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Tooltip title="نسخ القائمة للمشاركة">
                  <button
                    type="button"
                    onClick={() => void handleCopyShoppingList()}
                    className="grid size-8 place-items-center rounded-lg border border-home-border bg-home-raised text-home-muted transition-colors hover:text-home-text"
                  >
                    <Copy size={14} />
                  </button>
                </Tooltip>
                <Link
                  to="/home/shopping"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-home-accent no-underline hover:bg-home-selection"
                >
                  <span>الكل</span>
                  <ArrowLeft size={13} />
                </Link>
              </div>
            </div>

            {/* Inline Quick Add */}
            <form
              onSubmit={e => void handleQuickAddShop(e)}
              className="mb-2.5 flex items-center gap-2 border-b border-dashed border-home-border pb-2"
            >
              <Plus size={17} className="shrink-0 text-home-accent" />
              <input
                value={shopDraft}
                onChange={e => setShopDraft(e.target.value)}
                maxLength={150}
                placeholder="أضف صنفًا… مثال: 2 كيلو طماطم واضغط Enter"
                className="min-w-0 flex-1 bg-transparent text-sm text-home-text outline-none placeholder:text-home-muted"
              />
              {shopDraft.trim() && (
                <button
                  type="submit"
                  disabled={busy === 'shop-add'}
                  className="rounded-lg bg-home-button px-2.5 py-1 text-xs font-bold text-home-button-text"
                >
                  إضافة
                </button>
              )}
            </form>

            {/* Compact Store Filter */}
            {pendingShopping.length > 0 && (
              <div className="mb-2 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none]">
                <button
                  type="button"
                  onClick={() => setShopStoreFilter('all')}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    shopStoreFilter === 'all'
                      ? 'bg-home-selection text-home-selection-text'
                      : 'bg-home-raised text-home-muted hover:text-home-text'
                  }`}
                >
                  الكل
                </button>
                {SHOPPING_STORE_CONTEXTS.slice(0, 4).map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setShopStoreFilter(st.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      shopStoreFilter === st.id
                        ? 'bg-home-selection text-home-selection-text'
                        : 'bg-home-raised text-home-muted hover:text-home-text'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}

            {/* Shopping List */}
            {visibleShopping.length ? (
              <>
                <ul className="divide-y divide-home-border">
                  {visibleShopping.slice(0, 6).map(item => {
                    const qty = formatShoppingQuantityBadge(item);
                    return (
                      <li key={item.id} className="flex items-center gap-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleShop(item)}
                          disabled={busy === item.id}
                          aria-label={`تم شراء ${item.title}`}
                          className="grid size-5 shrink-0 place-items-center rounded-full border-2 border-home-border text-transparent transition-colors hover:border-emerald-500"
                        >
                          <Check size={11} />
                        </button>
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-home-text">
                          {item.title}
                        </span>
                        {item.priority === 'high' && (
                          <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                            ضروري
                          </span>
                        )}
                        {qty && (
                          <span className="rounded-md bg-home-raised px-2 py-0.5 text-[11px] font-bold text-home-muted">
                            {qty}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {visibleShopping.length > 6 && (
                  <Link
                    to="/home/shopping"
                    className="mt-2 inline-block text-xs font-bold text-home-accent no-underline hover:underline"
                  >
                    + {visibleShopping.length - 6} أصناف أخرى في القائمة
                  </Link>
                )}
              </>
            ) : (
              <div className="py-5 text-center text-xs font-medium text-home-muted">
                {shopStoreFilter === 'all' ? 'لا توجد نواقص حاليًا 🎉' : 'لا توجد أصناف لهذا المشوار'}
              </div>
            )}
          </section>

          {/* Today's Chores Card */}
          <section
            id="home-chores-card"
            className="rounded-2xl border border-home-border bg-home-panel p-4 shadow-2xs"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-xl bg-sky-500/12 text-sky-500">
                  <ListChecks size={17} />
                </span>
                <div>
                  <h2 className="text-[15px] font-extrabold text-home-text leading-tight">
                    أعمال البيت اليوم
                  </h2>
                  <p className="text-[11px] text-home-muted">
                    {doneChoresCount} من {todayChores.length} منجزة
                  </p>
                </div>
              </div>
              <Link
                to="/home/tasks"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-home-accent no-underline hover:bg-home-selection"
              >
                <span>المهام</span>
                <ArrowLeft size={13} />
              </Link>
            </div>

            {/* Progress bar */}
            <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-sky-500/15">
              <div
                className="h-full rounded-full bg-sky-500 transition-[width] duration-400"
                style={{ width: `${choresPct}%` }}
              />
            </div>

            {/* Inline Quick Add Chore */}
            <form
              onSubmit={e => void handleQuickAddChore(e)}
              className="mb-2 flex items-center gap-2 border-b border-dashed border-home-border pb-2"
            >
              <Plus size={17} className="shrink-0 text-sky-500" />
              <input
                value={choreDraft}
                onChange={e => setChoreDraft(e.target.value)}
                maxLength={150}
                placeholder="أضف مهمة لليوم واضغط Enter…"
                className="min-w-0 flex-1 bg-transparent text-sm text-home-text outline-none placeholder:text-home-muted"
              />
              {choreDraft.trim() && (
                <button
                  type="submit"
                  disabled={busy === 'chore-add'}
                  className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-bold text-white"
                >
                  إضافة
                </button>
              )}
            </form>

            {todayChores.length ? (
              <ul className="divide-y divide-home-border">
                {todayChores.slice(0, 6).map(task => {
                  const done = isHomeTaskDone(task, today);
                  const late = !done && !!task.dueDate && task.dueDate < today;
                  return (
                    <li key={task.id} className="flex items-center gap-2.5 py-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleChore(task)}
                        disabled={busy === task.id}
                        aria-label={task.title}
                        className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                          done
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-home-border text-transparent hover:border-emerald-500'
                        }`}
                      >
                        <Check size={11} />
                      </button>
                      <span
                        className={`min-w-0 flex-1 truncate text-sm font-semibold ${
                          done ? 'text-home-muted line-through' : 'text-home-text'
                        }`}
                      >
                        {task.title}
                      </span>
                      {task.isRecurring ? (
                        <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400">
                          يومي
                        </span>
                      ) : late ? (
                        <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                          متأخرة
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="py-5 text-center text-xs font-medium text-home-muted">
                لا توجد مهام مستحقة اليوم ✨
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ================= MEAL PICKER SIDE DRAWER (Ant Design) ================= */}
      <Drawer
        open={pickerOpen}
        onClose={() => {
          setPickerOpen(false);
          setPickerQuery('');
        }}
        title={`اختيار وجبة ${MEAL_SLOT_META[activeSlot].label}`}
        placement="left"
        width={420}
        destroyOnHidden
      >
        <div dir="rtl" className="flex flex-col gap-3">
          <Input
            allowClear
            prefix={<Search size={15} className="text-home-muted" />}
            value={pickerQuery}
            onChange={e => setPickerQuery(e.target.value)}
            placeholder="ابحث باسم الأكلة أو مكوّن…"
          />

          <div className="flex flex-col gap-2">
            {pickerRecipes.length ? (
              pickerRecipes.map(recipe => {
                const readiness = getRecipeReadiness(recipe);
                const isSelected = mealPlan.slots[activeSlot] === recipe.id;
                const matchesSlot = recipe.mealTypes.includes(MEAL_SLOT_META[activeSlot].mealType);
                return (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => handlePickRecipe(recipe)}
                    className={`flex items-center gap-3 rounded-xl border p-2.5 text-start transition-all ${
                      isSelected
                        ? 'border-home-accent bg-home-selection'
                        : 'border-home-border bg-home-panel hover:border-home-accent'
                    }`}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-home-raised text-lg">
                      {MEAL_TYPES.find(t => recipe.mealTypes.includes(t.id))?.icon ?? '🍲'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-home-text">{recipe.title}</span>
                        {matchesSlot && (
                          <span className="shrink-0 rounded-full bg-home-green-bg px-1.5 py-0.5 text-[10px] font-bold text-home-green-text">
                            مناسب
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-home-muted">
                        {recipe.durationMinutes && <span>⏱ {recipe.durationMinutes} د</span>}
                        {readiness.total > 0 && (
                          <span
                            className={
                              readiness.have === readiness.total
                                ? 'font-bold text-emerald-600 dark:text-emerald-400'
                                : ''
                            }
                          >
                            خزين: {readiness.have}/{readiness.total}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && <Check size={16} className="shrink-0 text-home-accent" />}
                  </button>
                );
              })
            ) : (
              <div className="py-10 text-center text-sm text-home-muted">
                لا توجد وصفات مطابقة.{' '}
                <Link to="/home/recipes?new=1" className="font-bold text-home-accent">
                  أضف وصفة جديدة
                </Link>
              </div>
            )}
          </div>
        </div>
      </Drawer>
    </div>
  );
}
