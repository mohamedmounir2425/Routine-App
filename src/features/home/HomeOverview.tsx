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
  SlidersHorizontal,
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
  addExtraMealSlot,
  getMealSlotMeta,
  getSmartCurrentMealSlot,
  isBuiltInMealSlot,
  loadTodayMealPlan,
  removeExtraMealSlot,
  setMealForSlot,
  subscribeTodayMealPlan,
  type MealSlotId,
  type TodayMealPlan,
} from './homeMealPlan';
import {
  getAllMealSlots,
  getEnabledMealSlots,
  getVisibleStores,
  useHomePreferences,
} from './homePreferences';
import { HomeCustomizeSheet } from './components/HomeCustomizeSheet';
import { useSharedHome } from './sharing/SharedHomeContext';
import { emitHomeCollabEvent } from './sharing/homeRealtimeService';
import { useAuth } from '../../context/AuthContext';
import { CURRENT_WORKSPACE } from '../../db/workspaceScope';
import { useBackClose } from '../../hooks/useBackClose';
import { useIsMobile } from '../../hooks/useIsMobile';
import { MealDuotoneIcon, type MealIconType } from './components/HomeDuotoneIcons';
import type { HomeOverviewWidgetKey } from './homePreferences';

function toMealIconType(id?: string): MealIconType {
  if (id === 'breakfast' || id === 'lunch' || id === 'dinner' || id === 'snack' || id === 'sandwich') {
    return id;
  }
  return 'lunch';
}

function renderMealSlotIcon(slotId: string, emoji: string, size = 16) {
  if (isBuiltInMealSlot(slotId)) {
    return <MealDuotoneIcon type={slotId} size={size} />;
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center leading-none"
      style={{ fontSize: Math.max(12, Math.round(size * 0.9)) }}
      aria-hidden="true"
    >
      {emoji}
    </span>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const pct = total ? done / total : 1;
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className="relative grid size-11 shrink-0 place-items-center" aria-hidden="true">
      <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
        <circle cx="22" cy="22" r={radius} fill="none" strokeWidth="4.5" className="stroke-space-primary/15" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          className="stroke-space-primary transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute text-[11px] font-extrabold text-space-text">
        {Math.round(pct * 100)}%
      </span>
    </span>
  );
}

let shoppingMigrationDone = false;

export function HomeOverview() {
  const { message } = App.useApp();
  const { user } = useAuth();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    currentActorName,
    sectionPermission,
    resolveUserName,
    mutateSharedRow,
    toggleSharedTask,
  } = useSharedHome();
  const today = getLocalDateString();

  const canViewShopping = !isViewingShared || sectionPermission('shopping') !== 'none';
  const canEditShopping = !isViewingShared || sectionPermission('shopping') === 'edit';
  const canViewInventory = !isViewingShared || sectionPermission('kitchen_inventory') !== 'none';
  const canViewRecipes = !isViewingShared || sectionPermission('recipes') !== 'none';
  const canViewTasks = !isViewingShared || sectionPermission('home_tasks') !== 'none';
  const canEditTasks = !isViewingShared || sectionPermission('home_tasks') === 'edit';

  const [localTasks, setLocalTasks] = useState<LifeTask[]>([]);
  const [localShoppingItems, setLocalShoppingItems] = useState<ShoppingItem[]>([]);
  const [localRecipes, setLocalRecipes] = useState<Recipe[]>([]);
  const [localInventory, setLocalInventory] = useState<InventoryItem[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [busy, setBusy] = useState('');

  // Smart Time-Aware Meal Plan State (driven by HomePreferences)
  const prefs = useHomePreferences();
  const enabledMealSlots = useMemo(() => getEnabledMealSlots(prefs), [prefs]);
  const allMealSlots = useMemo(() => getAllMealSlots(prefs), [prefs]);
  const visibleStores = useMemo(() => getVisibleStores(prefs), [prefs]);
  const [mealPlan, setMealPlan] = useState<TodayMealPlan>(() => loadTodayMealPlan(today));
  const [activeSlot, setActiveSlot] = useState<MealSlotId>(() => getSmartCurrentMealSlot(prefs));
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const isMobile = useIsMobile();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [coverBroken, setCoverBroken] = useState(false);

  useBackClose(pickerOpen, () => {
    setPickerOpen(false);
    setPickerQuery('');
  });

  // Quick Shopping & Chores Inline Inputs
  const [shopDraft, setShopDraft] = useState('');
  const [shopStoreFilter, setShopStoreFilter] = useState<ShoppingStoreContext | 'all'>('all');
  const [choreDraft, setChoreDraft] = useState('');

  useEffect(() => {
    setMealPlan(loadTodayMealPlan(today));
    return subscribeTodayMealPlan(() => setMealPlan(loadTodayMealPlan(today)));
  }, [today]);

  useEffect(() => {
    if (!shoppingMigrationDone) {
      shoppingMigrationDone = true;
      void migrateLegacyShoppingTasks();
    }
    const sub = liveQuery(async () => ({
      tasks: await db.tasks.where('spaceId').equals('home').toArray(),
      shoppingItems: await db.shoppingItems.toArray(),
      recipes: await db.recipes.toArray(),
      inventory: await db.inventoryItems.toArray(),
    })).subscribe({
      next: data => {
        setLocalTasks(data.tasks);
        setLocalShoppingItems(
          data.shoppingItems
            .filter(i => !i.archivedAt)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
        setLocalRecipes(data.recipes);
        setLocalInventory(data.inventory);
        setLocalLoading(false);
      },
      error: () => {
        message.error('تعذر تحميل بيانات المنزل.');
        setLocalLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [message]);

  // Unified active-home data (switches seamlessly between personal and shared home!)
  const tasks = useMemo(
    () => (isViewingShared ? (sharedData?.tasks ?? []) : localTasks),
    [isViewingShared, sharedData, localTasks]
  );
  const shoppingItems = useMemo(
    () =>
      isViewingShared
        ? (sharedData?.shoppingItems ?? [])
            .filter(i => !i.archivedAt)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : localShoppingItems,
    [isViewingShared, sharedData, localShoppingItems]
  );
  const recipes = useMemo(
    () => (isViewingShared ? (sharedData?.recipes ?? []) : localRecipes),
    [isViewingShared, sharedData, localRecipes]
  );
  const inventory = useMemo(
    () => (isViewingShared ? (sharedData?.inventoryItems ?? []) : localInventory),
    [isViewingShared, sharedData, localInventory]
  );
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;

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
        const f = inventoryFlags(item, today, prefs.smartDefaults.expiringSoonDays);
        return f.expired || f.expiring || f.useFirst;
      }),
    [inventory, today, prefs.smartDefaults.expiringSoonDays]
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

  // Visible meal slots (user's permanent enabled slots in custom order + today's extra one-off slots)
  const visibleSlots: MealSlotId[] = useMemo(() => {
    const baseIds = enabledMealSlots.map(s => s.id);
    const extras = mealPlan.extraSlots.filter(id => !baseIds.includes(id));
    return [...baseIds, ...extras];
  }, [enabledMealSlots, mealPlan.extraSlots]);

  useEffect(() => {
    if (!visibleSlots.includes(activeSlot)) {
      setActiveSlot(getSmartCurrentMealSlot(prefs));
    }
  }, [visibleSlots, activeSlot, prefs]);

  const activeSlotMeta = useMemo(() => getMealSlotMeta(activeSlot, prefs), [activeSlot, prefs]);

  const activeRecipe = useMemo(() => {
    const id = mealPlan.slots[activeSlot];
    return id ? recipes.find(r => r.id === id) ?? null : null;
  }, [mealPlan.slots, activeSlot, recipes]);

  useEffect(() => {
    setCoverBroken(false);
  }, [activeRecipe?.id, activeRecipe?.imageUrl]);

  // Actions
  const handlePickRecipe = (recipe: Recipe) => {
    setMealForSlot(activeSlot, recipe.id, today);
    setPickerOpen(false);
    setPickerQuery('');
    message.success(`تم اعتماد «${recipe.title}» لوجبة ${activeSlotMeta.label}`);
  };

  const handleSuggestForSlot = () => {
    const slotMeta = getMealSlotMeta(activeSlot, prefs);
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
    message.info(`تمت إزالة وجبة ${activeSlotMeta.label}`);
  };

  const handleAddExtraSlot = (slot: string) => {
    addExtraMealSlot(slot, today);
    setActiveSlot(slot);
  };

  const handleRemoveExtraSlot = (slot: string) => {
    removeExtraMealSlot(slot, today);
    if (activeSlot === slot) setActiveSlot(getSmartCurrentMealSlot(prefs));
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
    if (!canEditShopping) return;
    setBusy('shortages');
    try {
      if (isViewingShared) {
        const openKeys = new Set(pendingShopping.map(i => normalizeShoppingKey(i.title)));
        const missing = inventory.filter(item => {
          const f = inventoryFlags(item, today);
          return (f.out || f.low) && !openKeys.has(normalizeShoppingKey(item.name));
        });
        const now = new Date().toISOString();
        let added = 0;
        for (const inv of missing) {
          const id = crypto.randomUUID();
          await mutateSharedRow('shopping_items', id, 'upsert', {
            ...emptyShoppingDraft(),
            id,
            title: inv.name,
            householdItemId: inv.householdItemId ?? null,
            sourceInventoryItemId: inv.id,
            sourceType: 'inventory_low',
            quantityStocked: 0,
            boughtAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          });
          added++;
        }
        if (added > 0) message.success(`تمت إضافة ${added} أصناف ناقصة للمشتريات`);
        else message.info('كل النواقص موجودة بالفعل في المشتريات.');
        return;
      }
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
    if (!raw || busy || !canEditShopping) return;
    setBusy('shop-add');
    try {
      const parsed = parseShoppingTitle(raw);
      const draft = {
        ...emptyShoppingDraft(),
        title: parsed.title,
        quantityText: parsed.quantityText,
        storeContext: shopStoreFilter === 'all' ? 'supermarket' : shopStoreFilter,
        sourceType: 'manual' as const,
      };
      if (isViewingShared) {
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        await mutateSharedRow('shopping_items', id, 'upsert', {
          ...draft,
          id,
          quantityStocked: 0,
          boughtAt: null,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await saveShoppingItem(draft);
      }
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'shopping_added',
            title: 'قائمة المشتريات',
            detail: `أضاف «${parsed.title}» إلى المشتريات`,
            entityType: 'shopping',
            targetRoute: '/home/shopping',
            itemName: parsed.title,
            priority: 'normal',
          },
          activeSharedOwnerId ?? user.id
        );
      }
      setShopDraft('');
      message.success(`أُضيف «${parsed.title}» للمشتريات`);
    } catch {
      message.error('تعذر إضافة الصنف.');
    } finally {
      setBusy('');
    }
  };

  const handleToggleShop = async (item: ShoppingItem) => {
    if (busy || !canEditShopping) return;
    setBusy(item.id);
    try {
      if (isViewingShared) {
        const nextIsBought = !item.isBought;
        const now = new Date().toISOString();
        await mutateSharedRow('shopping_items', item.id, 'upsert', {
          ...item,
          isBought: nextIsBought,
          quantityPurchased: nextIsBought ? item.quantityPurchased ?? item.quantityNeeded : null,
          boughtAt: nextIsBought ? item.boughtAt ?? now : null,
          boughtByUserId: nextIsBought ? currentUserId : null,
          updatedAt: now,
        } as unknown as Record<string, unknown>);
        if (user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName: currentActorName,
              kind: 'shopping_bought',
              title: 'قائمة المشتريات',
              detail: nextIsBought ? `اشترى «${item.title}» ✓` : `أعاد «${item.title}» إلى المطلوب`,
              entityType: 'shopping',
              entityId: item.id,
              targetRoute: '/home/shopping',
              itemName: item.title,
            },
            activeSharedOwnerId ?? user.id
          );
        }
        message.success(nextIsBought ? `تم شراء «${item.title}»` : `أُعيد «${item.title}» للمطلوب`);
      } else {
        const updated = await toggleShoppingItemBought(item.id);
        if (user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName: currentActorName,
              kind: 'shopping_bought',
              title: 'قائمة المشتريات',
              detail: updated.isBought ? `اشترى «${item.title}» ✓` : `أعاد «${item.title}» إلى المطلوب`,
              entityType: 'shopping',
              entityId: item.id,
              targetRoute: '/home/shopping',
              itemName: item.title,
            },
            user.id
          );
        }
        message.success(updated.isBought ? `تم شراء «${item.title}»` : `أُعيد «${item.title}» للمطلوب`);
      }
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
    if (!title || busy || !canEditTasks) return;
    setBusy('chore-add');
    try {
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `home_task_${Date.now()}`;
      const newTask: LifeTask = {
        id,
        spaceId: 'home',
        title,
        priority: 'medium',
        status: 'TODO',
        isCompleted: false,
        dueDate: today,
        isRecurring: false,
        createdAt: new Date().toISOString(),
      };
      if (isViewingShared) {
        await mutateSharedRow('life_tasks', id, 'upsert', newTask as unknown as Record<string, unknown>);
      } else {
        await saveTask(newTask);
      }
      setChoreDraft('');
      message.success(`أُضيفت «${title}» لأعمال اليوم`);
    } catch {
      message.error('تعذر إضافة المهمة.');
    } finally {
      setBusy('');
    }
  };

  const handleToggleChore = async (task: LifeTask) => {
    if (busy || !canEditTasks) return;
    setBusy(task.id);
    try {
      const wasDone = isHomeTaskDone(task, today);
      if (isViewingShared && sharedData) {
        await toggleSharedTask(sharedData.ownerUserId, task.id, !wasDone);
      } else {
        await toggleTaskCompletion(task.id, today);
      }
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'task_toggled',
            title: 'أعمال البيت اليوم',
            detail: !wasDone ? `أنجز المهمة «${task.title}» ✓` : `أعاد فتح المهمة «${task.title}»`,
            entityType: 'task',
            entityId: task.id,
            targetRoute: '/home/tasks',
            itemName: task.title,
          },
          activeSharedOwnerId ?? user.id
        );
      }
    } catch {
      message.error('تعذر تحديث المهمة.');
    } finally {
      setBusy('');
    }
  };

  const extraSlotMenu: MenuProps = {
    items: [
      ...allMealSlots
        .filter(slot => !visibleSlots.includes(slot.id))
        .map(slot => ({
          key: slot.id,
          icon: renderMealSlotIcon(slot.id, slot.emoji, 16),
          label: `إضافة ${slot.label} لليوم`,
          onClick: () => handleAddExtraSlot(slot.id),
        })),
      ...(allMealSlots.some(slot => !visibleSlots.includes(slot.id))
        ? [{ type: 'divider' as const }]
        : []),
      {
        key: '__customize_meals__',
        icon: <SlidersHorizontal size={14} />,
        label: 'تخصيص الوجبات الدائمة…',
        onClick: () => setCustomizeOpen(true),
      },
    ],
  };

  const pickerRecipes = useMemo(() => {
    const q = normalizeShoppingKey(pickerQuery);
    const slotMeta = getMealSlotMeta(activeSlot, prefs);
    return [...recipes]
      .filter(r => !q || normalizeShoppingKey(`${r.title} ${r.ingredients.map(i => i.name).join(' ')}`).includes(q))
      .sort((a, b) => {
        const am = Number(a.mealTypes.includes(slotMeta.mealType));
        const bm = Number(b.mealTypes.includes(slotMeta.mealType));
        return bm - am || Number(b.isFavorite) - Number(a.isFavorite) || a.title.localeCompare(b.title, 'ar');
      });
  }, [recipes, pickerQuery, activeSlot, prefs]);

  const activeReadiness = activeRecipe ? getRecipeReadiness(activeRecipe) : { have: 0, total: 0 };
  const activeReadinessPct = activeReadiness.total
    ? Math.round((activeReadiness.have / activeReadiness.total) * 100)
    : 0;
  const activeCover = activeRecipe ? safeMediaUrl(activeRecipe.imageUrl) : '';
  const choresPct = todayChores.length ? Math.round((doneChoresCount / todayChores.length) * 100) : 100;

  const kpisNode =
    prefs.overviewWidgets.kpis && (canViewShopping || canViewInventory || canViewTasks) ? (
      <section
        className={`grid gap-2 sm:gap-3.5 ${
          Number(canViewShopping) + Number(canViewInventory) + Number(canViewTasks) === 3
            ? 'grid-cols-3'
            : Number(canViewShopping) + Number(canViewInventory) + Number(canViewTasks) === 2
              ? 'grid-cols-2'
              : 'grid-cols-1'
        }`}
        aria-label="ملخص اليوم"
      >
        {canViewShopping && (
        <Link
          to="/home/shopping"
          className="home-card-shadow group flex flex-col items-start gap-1.5 rounded-2xl border border-home-border bg-home-panel p-3 no-underline transition-all duration-200 hover:-translate-y-0.5 hover:border-home-accent/50 sm:flex-row sm:items-center sm:gap-3.5 sm:p-4"
        >
          <span className="grid size-8.5 shrink-0 place-items-center rounded-xl bg-rose-500/12 text-rose-500 transition-transform duration-200 group-hover:scale-105 sm:size-11 sm:rounded-2xl">
            <ShoppingBasket size={17} strokeWidth={2.1} className="sm:size-5" />
          </span>
          <div className="min-w-0 w-full flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold text-home-muted sm:text-xs">المشتريات</span>
              <ArrowLeft
                size={13}
                className="hidden text-home-muted opacity-0 transition-all group-hover:-translate-x-0.5 group-hover:text-home-accent group-hover:opacity-100 sm:block"
              />
            </div>
            <div className="mt-0.5 flex items-baseline gap-1 text-xl font-black tracking-tight tabular-nums text-home-text sm:gap-1.5 sm:text-2xl">
              <span>{pendingShopping.length}</span>
              <span className="truncate text-[10px] font-bold text-home-muted sm:text-xs">
                {pendingShopping.length ? 'مطلوب' : 'مكتملة'}
              </span>
            </div>
            <div className="mt-0.5 hidden truncate text-[11.5px] text-home-muted sm:block">
              {pendingShopping.length
                ? pendingShopping.slice(0, 2).map(i => i.title).join('، ')
                : 'كل الاحتياجات متوفرة'}
            </div>
          </div>
        </Link>
        )}

        {canViewInventory && (
        <Link
          to={urgentInventory.length ? '/home/inventory?filter=first' : '/home/inventory'}
          className="home-card-shadow group flex flex-col items-start gap-1.5 rounded-2xl border border-home-border bg-home-panel p-3 no-underline transition-all duration-200 hover:-translate-y-0.5 hover:border-home-accent/50 sm:flex-row sm:items-center sm:gap-3.5 sm:p-4"
        >
          <span
            className={`grid size-8.5 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105 sm:size-11 sm:rounded-2xl ${
              urgentInventory.length
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {urgentInventory.length ? (
              <Hourglass size={17} strokeWidth={2.1} className="sm:size-5" />
            ) : (
              <Archive size={17} strokeWidth={2.1} className="sm:size-5" />
            )}
          </span>
          <div className="min-w-0 w-full flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold text-home-muted sm:text-xs">الخزين</span>
              <ArrowLeft
                size={13}
                className="hidden text-home-muted opacity-0 transition-all group-hover:-translate-x-0.5 group-hover:text-home-accent group-hover:opacity-100 sm:block"
              />
            </div>
            <div className="mt-0.5 flex items-baseline gap-1 text-xl font-black tracking-tight tabular-nums text-home-text sm:gap-1.5 sm:text-2xl">
              <span>{urgentInventory.length || inventory.length}</span>
              <span className="truncate text-[10px] font-bold text-home-muted sm:text-xs">
                {urgentInventory.length ? 'انتباه' : 'صنف'}
              </span>
            </div>
            <div className="mt-0.5 hidden truncate text-[11.5px] text-home-muted sm:block">
              {urgentInventory.length
                ? urgentInventory.slice(0, 2).map(i => i.name).join('، ')
                : 'لا توجد صلاحيات قريبة'}
            </div>
          </div>
        </Link>
        )}

        {canViewTasks && (
        <a
          href="#home-chores-card"
          className="home-card-shadow group flex flex-col items-start gap-1.5 rounded-2xl border border-home-border bg-home-panel p-3 no-underline transition-all duration-200 hover:-translate-y-0.5 hover:border-home-accent/50 sm:flex-row sm:items-center sm:gap-3.5 sm:p-4"
        >
          <span className="hidden sm:inline-flex">
            <ProgressRing done={doneChoresCount} total={todayChores.length} />
          </span>
          <span className="grid size-8.5 shrink-0 place-items-center rounded-xl bg-space-soft text-[10.5px] font-black tabular-nums text-space-text sm:hidden">
            {choresPct}%
          </span>
          <div className="min-w-0 w-full flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-bold text-home-muted sm:text-xs">أعمال اليوم</span>
              <ArrowLeft
                size={13}
                className="hidden text-home-muted opacity-0 transition-all group-hover:-translate-x-0.5 group-hover:text-home-accent group-hover:opacity-100 sm:block"
              />
            </div>
            <div className="mt-0.5 flex items-baseline gap-1 text-xl font-black tracking-tight tabular-nums text-home-text sm:gap-1.5 sm:text-2xl">
              <span>{doneChoresCount}</span>
              <span className="truncate text-[10px] font-bold text-home-muted sm:text-xs">من {todayChores.length}</span>
            </div>
            <div className="mt-0.5 hidden truncate text-[11.5px] text-home-muted sm:block">
              {todayChores.length - doneChoresCount > 0
                ? `متبقي ${todayChores.length - doneChoresCount} مهام اليوم`
                : 'كل المهام منجزة'}
            </div>
          </div>
        </a>
        )}
      </section>
    ) : null;

  const nudgesNode =
    (canViewInventory && canEditShopping && shortageCount > 0) ||
    (canViewShopping && pendingStockCount > 0) ||
    (canViewInventory && urgentInventory.length > 0) ? (
        <section
          className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
          aria-label="إجراءات سريعة مقترحة"
        >
          {canViewInventory && canEditShopping && shortageCount > 0 && (
            <button
              type="button"
              disabled={busy === 'shortages'}
              onClick={handleImportShortages}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-warning-border bg-warning-soft px-3.5 text-xs font-bold text-warning-text transition-all active:scale-[0.98] hover:brightness-95"
            >
              <Sparkles size={13} />
              <span>{shortageCount} نواقص — أضف للمشتريات</span>
            </button>
          )}
          {canViewShopping && pendingStockCount > 0 && (
            <Link
              to="/home/shopping"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-success-border bg-success-soft px-3.5 text-xs font-bold text-success-text no-underline transition-all active:scale-[0.98] hover:brightness-95"
            >
              <PackageCheck size={13} />
              <span>{pendingStockCount} بانتظار التخزين</span>
              <ArrowLeft size={12} />
            </Link>
          )}
          {canViewInventory && urgentInventory.length > 0 && (
            <Link
              to="/home/inventory?filter=first"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border-default bg-bg-surface px-3.5 text-xs font-bold text-text-primary no-underline transition-all active:scale-[0.98] hover:border-space-border"
            >
              <Hourglass size={13} className="text-warning-base" />
              <span>استهلك أولاً: {urgentInventory.slice(0, 1).map(i => i.name).join('')}</span>
            </Link>
          )}
        </section>
    ) : null;

  const menuNode =
    prefs.overviewWidgets.menu && canViewRecipes ? (
        <section
          aria-label="منيو النهارده"
          className="home-card-shadow overflow-hidden rounded-2xl border border-home-border bg-home-panel"
        >
          {/* Header + Time-Aware Segmented Switcher */}
          <div className="border-b border-home-border px-4.5 pt-4 pb-3.5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-orange-500/12 text-orange-600 dark:text-orange-400">
                  <ChefHat size={18} strokeWidth={2.1} />
                </span>
                <div>
                  <h2 className="text-[15.5px] font-black text-home-text leading-tight">منيو النهارده</h2>
                  <p className="mt-0.5 text-[11px] font-medium text-home-muted">يتكيف تلقائياً حسب وقت اليوم</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Tooltip title="تخصيص وجبات اليوم">
                  <button
                    type="button"
                    onClick={() => setCustomizeOpen(true)}
                    aria-label="تخصيص وجبات اليوم"
                    className="grid size-8 place-items-center rounded-lg text-home-muted transition-colors hover:bg-home-raised hover:text-home-accent cursor-pointer"
                  >
                    <SlidersHorizontal size={15} />
                  </button>
                </Tooltip>
                <Link
                  to="/home/recipes"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-home-accent no-underline transition-colors hover:bg-home-selection"
                >
                  <span>الأكلات ({recipes.length})</span>
                  <ArrowLeft size={13} />
                </Link>
              </div>
            </div>

            {/* Segmented Pill Switcher + Add Extra Slot (+) */}
            <div className="flex items-center gap-1.5">
              <div
                role="tablist"
                aria-label="وجبات اليوم"
                className="flex flex-1 items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]"
              >
                {visibleSlots.map(slot => {
                  const meta = getMealSlotMeta(slot, prefs);
                  const selected = activeSlot === slot;
                  const hasMeal = Boolean(mealPlan.slots[slot]);
                  const isExtra = !prefs.enabledMealSlotIds.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveSlot(slot)}
                      className={`relative flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        selected
                          ? 'bg-home-panel text-home-text shadow-xs'
                          : 'text-home-muted hover:text-home-text'
                      }`}
                    >
                      {renderMealSlotIcon(slot, meta.emoji, 16)}
                      <span className="whitespace-nowrap">{meta.short}</span>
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

              <Dropdown menu={extraSlotMenu} trigger={['click']} placement="bottomLeft">
                <Tooltip title="إضافة وجبة لليوم أو تخصيص القائمة">
                  <button
                    type="button"
                    aria-label="إضافة وجبة إضافية لليوم"
                    className="grid size-9 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-muted transition-colors hover:border-home-accent hover:text-home-accent cursor-pointer"
                  >
                    <Plus size={16} />
                  </button>
                </Tooltip>
              </Dropdown>
            </div>
          </div>

          {/* Active Meal Slot Body */}
          <div className="p-4.5">
            {loading ? (
              <div className="flex flex-col gap-3">
                <div className="h-44 animate-pulse rounded-2xl bg-home-raised" />
                <div className="h-5 w-2/3 animate-pulse rounded-lg bg-home-raised" />
                <div className="h-9 w-full animate-pulse rounded-xl bg-home-raised" />
              </div>
            ) : activeRecipe ? (
              <div className="flex flex-col gap-3.5">
                {/* Editorial Visual Cover with Scrim */}
                <Link
                  to={`/home/recipes?recipe=${encodeURIComponent(activeRecipe.id)}`}
                  className="group relative block h-44 overflow-hidden rounded-2xl border border-home-border bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-teal-500/15 no-underline"
                >
                  {activeCover && !coverBroken ? (
                    <>
                      <img
                        src={activeCover}
                        alt={activeRecipe.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setCoverBroken(true)}
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
                      />
                    </>
                  ) : (
                    <div className="grid size-full place-items-center transition-transform duration-300 group-hover:scale-105">
                      {renderMealSlotIcon(activeSlot, activeSlotMeta.emoji, 58)}
                    </div>
                  )}
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-border-default bg-bg-surface/90 px-2.5 py-1 text-[11px] font-bold text-text-primary shadow-xs backdrop-blur-md">
                    {renderMealSlotIcon(activeSlot, activeSlotMeta.emoji, 14)} {activeSlotMeta.label}
                  </span>
                  {activeRecipe.durationMinutes && (
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border border-border-default bg-bg-surface/90 px-2.5 py-1 text-[11px] font-bold tabular-nums text-text-primary shadow-xs backdrop-blur-md">
                      <Clock3 size={12} /> {activeRecipe.durationMinutes} د
                    </span>
                  )}
                </Link>

                {/* Title + Favorite + Readiness Progress */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/home/recipes?recipe=${encodeURIComponent(activeRecipe.id)}`}
                      className="block truncate text-[16.5px] font-black text-home-text no-underline transition-colors hover:text-home-accent"
                    >
                      {activeRecipe.title}
                    </Link>
                    {activeReadiness.total > 0 && (
                      <div className="mt-2 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span
                            className={
                              activeReadiness.have === activeReadiness.total
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-home-muted'
                            }
                          >
                            {activeReadiness.have === activeReadiness.total
                              ? 'كل المكونات متوفرة في الخزين'
                              : `متوفر ${activeReadiness.have} من ${activeReadiness.total} مكونات`}
                          </span>
                          <span className="tabular-nums text-[11px] text-home-muted">{activeReadinessPct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-home-raised">
                          <div
                            className={`h-full rounded-full transition-[width] duration-400 ${
                              activeReadiness.have === activeReadiness.total
                                ? 'bg-emerald-500'
                                : activeReadinessPct >= 70
                                  ? 'bg-amber-500'
                                  : 'bg-home-accent'
                            }`}
                            style={{ width: `${activeReadinessPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleRecipeFavorite(activeRecipe.id)}
                    aria-label="المفضلة"
                    className={`grid size-9 shrink-0 place-items-center rounded-xl border transition-all ${
                      activeRecipe.isFavorite
                        ? 'border-rose-500/30 bg-rose-500/12 text-rose-500'
                        : 'border-home-border bg-home-raised text-home-muted hover:border-rose-500/30 hover:text-rose-500'
                    }`}
                  >
                    <Heart size={16} fill={activeRecipe.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <Link
                    to={`/home/recipes?recipe=${encodeURIComponent(activeRecipe.id)}`}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text no-underline shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98]"
                  >
                    عرض الوصفة
                  </Link>
                  <Tooltip title="تغيير الأكلة">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="grid size-10 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
                    >
                      <Search size={15} />
                    </button>
                  </Tooltip>
                  <Tooltip title="اقترح أكلة أخرى">
                    <button
                      type="button"
                      onClick={handleSuggestForSlot}
                      className="grid size-10 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
                    >
                      <Dices size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip title="نقل المقادير للمشتريات">
                    <button
                      type="button"
                      disabled={busy === 'ingredients' || !activeRecipe.ingredients.length}
                      onClick={() => void handleSendIngredients(activeRecipe)}
                      className="grid size-10 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-accent transition-colors hover:border-home-accent disabled:opacity-40"
                    >
                      <ShoppingBasket size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip title="إزالة من منيو اليوم">
                    <button
                      type="button"
                      onClick={handleClearSlot}
                      className="grid size-10 shrink-0 place-items-center rounded-xl border border-home-border bg-home-raised text-home-muted transition-colors hover:border-rose-500/40 hover:text-rose-500"
                    >
                      <Trash2 size={15} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            ) : (
              /* Empty Slot State — Inviting Soft Card */
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-home-border-strong bg-home-raised/45 px-5 py-9 text-center">
                <span className="grid size-14 place-items-center rounded-2xl border border-home-border bg-home-panel shadow-xs">
                  {renderMealSlotIcon(activeSlot, activeSlotMeta.emoji, 30)}
                </span>
                <div>
                  <div className="text-[15px] font-black text-home-text">
                    لم تختر {activeSlotMeta.label} اليوم بعد
                  </div>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-home-muted">
                    اختر وجبة من مكتبة البيت أو دعنا نقترح لك الأنسب حسب مكونات الخزين
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98]"
                  >
                    <Plus size={15} />
                    <span>اختر من أكلات البيت</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSuggestForSlot}
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-4 text-xs font-bold text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
                  >
                    <Dices size={15} />
                    <span>اقترح لي</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
    ) : null;

  const shoppingNode =
    prefs.overviewWidgets.shopping && canViewShopping ? (
          <section className="home-card-shadow rounded-2xl border border-home-border bg-home-panel p-4.5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-rose-500/12 text-rose-500">
                  <ShoppingBasket size={18} strokeWidth={2.1} />
                </span>
                <div>
                  <h2 className="text-[15.5px] font-black text-home-text leading-tight">
                    المشتريات السريعة
                  </h2>
                  <p className="mt-0.5 text-[11px] font-medium text-home-muted">
                    {pendingShopping.length ? `${pendingShopping.length} صنف مطلوب` : 'القائمة مكتملة'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Tooltip title="نسخ القائمة للمشاركة">
                  <button
                    type="button"
                    onClick={() => void handleCopyShoppingList()}
                    className="grid size-8.5 place-items-center rounded-xl border border-home-border bg-home-raised text-home-muted transition-colors hover:border-home-border-strong hover:text-home-text"
                  >
                    <Copy size={14} />
                  </button>
                </Tooltip>
                <Link
                  to="/home/shopping"
                  className="inline-flex h-8.5 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-home-accent no-underline transition-colors hover:bg-home-selection"
                >
                  <span>الكل</span>
                  <ArrowLeft size={13} />
                </Link>
              </div>
            </div>

            {/* Tactile Inline Quick Add */}
            {canEditShopping && (
              <form
                onSubmit={e => void handleQuickAddShop(e)}
                className="mb-3 flex items-center gap-2 rounded-xl border border-home-border bg-home-input/75 px-3 py-2 transition-colors focus-within:border-home-accent focus-within:bg-home-panel"
              >
                <Plus size={17} className="shrink-0 text-home-accent" />
                <input
                  value={shopDraft}
                  onChange={e => setShopDraft(e.target.value)}
                  maxLength={150}
                  placeholder="أضف صنفًا… مثال: 2 كيلو طماطم"
                  className="min-w-0 flex-1 bg-transparent text-sm text-home-text outline-none placeholder:text-home-muted"
                />
                {shopDraft.trim() && (
                  <button
                    type="submit"
                    disabled={busy === 'shop-add'}
                    className="rounded-lg bg-home-button px-3 py-1 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover"
                  >
                    إضافة
                  </button>
                )}
              </form>
            )}

            {/* Compact Store Filter */}
            {pendingShopping.length > 0 && (
              <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
                <button
                  type="button"
                  onClick={() => setShopStoreFilter('all')}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                    shopStoreFilter === 'all'
                      ? 'bg-home-selection text-home-selection-text'
                      : 'bg-home-raised text-home-muted hover:text-home-text'
                  }`}
                >
                  الكل
                </button>
                {visibleStores.filter(st => st.id !== 'any').slice(0, 6).map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setShopStoreFilter(st.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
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
            {loading ? (
              <div className="flex flex-col gap-2 py-2">
                <div className="h-9 animate-pulse rounded-xl bg-home-raised/70" />
                <div className="h-9 animate-pulse rounded-xl bg-home-raised/50" />
              </div>
            ) : visibleShopping.length ? (
              <>
                <ul className="divide-y divide-home-border">
                  {visibleShopping.slice(0, 6).map(item => {
                    const qty = formatShoppingQuantityBadge(item);
                    return (
                      <li
                        key={item.id}
                        className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-home-raised/50"
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleShop(item)}
                          disabled={busy === item.id || !canEditShopping}
                          aria-label={`تم شراء ${item.title}`}
                          className={`grid size-5.5 shrink-0 place-items-center rounded-full border-2 border-home-border-strong text-transparent transition-all ${
                            canEditShopping ? 'hover:scale-105 hover:border-emerald-500 hover:bg-emerald-500/10' : 'opacity-50 cursor-not-allowed'
                          }`}
                        >
                          <Check size={12} strokeWidth={3} />
                        </button>
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-home-text">
                          {item.title}
                        </span>
                        {item.priority === 'high' && (
                          <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                            ضروري
                          </span>
                        )}
                        {qty && (
                          <span className="rounded-lg bg-home-raised px-2 py-0.5 text-[11px] font-bold tabular-nums text-home-muted">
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
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-home-accent no-underline hover:underline"
                  >
                    <span>عرض {visibleShopping.length - 6} أصناف أخرى في القائمة</span>
                    <ArrowLeft size={12} />
                  </Link>
                )}
              </>
            ) : (
              <div className="rounded-xl bg-home-raised/40 py-6 text-center text-xs font-semibold text-home-muted">
                {shopStoreFilter === 'all' ? 'لا توجد نواقص حاليًا — كل شيء متوفر' : 'لا توجد أصناف لهذا المشوار'}
              </div>
            )}
          </section>
    ) : null;

  const choresNode =
    prefs.overviewWidgets.chores && canViewTasks ? (
          <section
            id="home-chores-card"
            className="home-card-shadow rounded-2xl border border-home-border bg-home-panel p-4.5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-sky-500/12 text-sky-500">
                  <ListChecks size={18} strokeWidth={2.1} />
                </span>
                <div>
                  <h2 className="text-[15.5px] font-black text-home-text leading-tight">
                    أعمال البيت اليوم
                  </h2>
                  <p className="mt-0.5 text-[11px] font-medium tabular-nums text-home-muted">
                    {doneChoresCount} من {todayChores.length} منجزة ({choresPct}%)
                  </p>
                </div>
              </div>
              <Link
                to="/home/tasks"
                className="inline-flex h-8.5 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-home-accent no-underline transition-colors hover:bg-home-selection"
              >
                <span>المهام</span>
                <ArrowLeft size={13} />
              </Link>
            </div>

            {/* Progress bar */}
            <div className="mb-3.5 h-1.5 overflow-hidden rounded-full bg-home-raised">
              <div
                className="h-full rounded-full bg-gradient-to-l from-sky-400 to-sky-600 transition-[width] duration-400"
                style={{ width: `${choresPct}%` }}
              />
            </div>

            {/* Inline Quick Add Chore */}
            {canEditTasks && (
              <form
                onSubmit={e => void handleQuickAddChore(e)}
                className="mb-3 flex items-center gap-2 rounded-xl border border-home-border bg-home-input/75 px-3 py-2 transition-colors focus-within:border-sky-500 focus-within:bg-home-panel"
              >
                <Plus size={17} className="shrink-0 text-sky-500" />
                <input
                  value={choreDraft}
                  onChange={e => setChoreDraft(e.target.value)}
                  maxLength={150}
                  placeholder="أضف مهمة لليوم…"
                  className="min-w-0 flex-1 bg-transparent text-sm text-home-text outline-none placeholder:text-home-muted"
                />
                {choreDraft.trim() && (
                  <button
                    type="submit"
                    disabled={busy === 'chore-add'}
                    className="min-h-9 rounded-xl bg-space-primary px-3.5 text-xs font-bold text-space-primary-fg transition-colors hover:bg-space-primary-hover"
                  >
                    إضافة
                  </button>
                )}
              </form>
            )}

            {loading ? (
              <div className="flex flex-col gap-2 py-2">
                <div className="h-9 animate-pulse rounded-xl bg-home-raised/70" />
                <div className="h-9 animate-pulse rounded-xl bg-home-raised/50" />
              </div>
            ) : todayChores.length ? (
              <ul className="divide-y divide-home-border">
                {todayChores.slice(0, 6).map(task => {
                  const done = isHomeTaskDone(task, today);
                  const late = !done && !!task.dueDate && task.dueDate < today;
                  return (
                    <li
                      key={task.id}
                      className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-home-raised/50"
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggleChore(task)}
                        disabled={busy === task.id || !canEditTasks}
                        aria-label={task.title}
                        className={`grid size-5.5 shrink-0 place-items-center rounded-full border-2 transition-all ${
                          done
                            ? 'border-success-base bg-success-base text-on-accent'
                            : canEditTasks
                              ? 'border-border-strong text-transparent hover:scale-105 hover:border-success-base hover:bg-success-soft'
                              : 'cursor-not-allowed border-border-subtle text-transparent opacity-60'
                        }`}
                      >
                        <Check size={12} strokeWidth={3} />
                      </button>
                      <span
                        className={`min-w-0 flex-1 truncate text-sm font-bold transition-colors ${
                          done ? 'text-home-muted line-through' : 'text-home-text'
                        }`}
                      >
                        {task.title}
                      </span>
                      {done && task.completedByUserId && (
                        <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {resolveUserName(task.completedByUserId)} ✓
                        </span>
                      )}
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
              <div className="rounded-xl bg-home-raised/40 py-6 text-center text-xs font-semibold text-home-muted">
                لا توجد مهام مستحقة اليوم
              </div>
            )}
          </section>
    ) : null;

  const widgetMap: Record<HomeOverviewWidgetKey, React.ReactNode> = {
    kpis: kpisNode,
    menu: menuNode,
    shopping: shoppingNode,
    chores: choresNode,
  };

  const orderedVisibleKeys = prefs.overviewWidgetOrder.filter(k => Boolean(widgetMap[k]));
  const nonKpiVisibleKeys = orderedVisibleKeys.filter(k => k !== 'kpis');
  const firstIsKpis = orderedVisibleKeys[0] === 'kpis';

  return (
    <div className="flex flex-col gap-5" dir="rtl">
      {!firstIsKpis && nudgesNode}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {orderedVisibleKeys.map(key => {
          if (key === 'kpis') {
            return (
              <div key={key} className="flex flex-col gap-5 lg:col-span-12">
                {widgetMap[key]}
                {firstIsKpis && nudgesNode}
              </div>
            );
          }
          const idx = nonKpiVisibleKeys.indexOf(key);
          const spanClass =
            nonKpiVisibleKeys.length === 1 || (nonKpiVisibleKeys.length === 3 && idx === 2)
              ? 'lg:col-span-12'
              : 'lg:col-span-6';
          return (
            <div key={key} className={spanClass}>
              {widgetMap[key]}
            </div>
          );
        })}
      </div>

      {/* ================= MEAL PICKER DRAWER (Responsive Bottom Sheet on Mobile) ================= */}
      <Drawer
        open={pickerOpen}
        onClose={() => {
          setPickerOpen(false);
          setPickerQuery('');
        }}
        title={`اختيار وجبة ${activeSlotMeta.label}`}
        placement={isMobile ? 'bottom' : 'left'}
        width={isMobile ? undefined : 420}
        height={isMobile ? '85dvh' : undefined}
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
                const matchesSlot = recipe.mealTypes.includes(activeSlotMeta.mealType);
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
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-home-raised">
                      <MealDuotoneIcon type={toMealIconType(MEAL_TYPES.find(t => recipe.mealTypes.includes(t.id))?.id)} size={22} />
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
                        {recipe.durationMinutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock3 size={11} /> {recipe.durationMinutes} د
                          </span>
                        )}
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

      <HomeCustomizeSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        initialTab="meals"
      />
    </div>
  );
}
