import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowUpDown,
  Carrot,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Ellipsis,
  Flag,
  Home,
  LayoutGrid,
  List,
  PackageCheck,
  PackagePlus,
  Pencil,
  Pill,
  Plus,
  Search,
  Share2,
  ShoppingBasket,
  ShoppingCart,
  SlidersHorizontal,
  StickyNote,
  Store,
  Tag,
  Trash2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';
import { AmbientPattern } from '../../../components/ui/AmbientPattern';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { Input } from '../../../components/ui/input';
import {
  FadeIn,
  IconBadge,
  StaggerContainer,
  StaggerItem,
} from '../../../components/ui/MotionPrimitives';
import {
  ConfirmOverlay,
  ResponsiveOverlay,
} from '../../../components/ui/ResponsiveOverlay';
import { Skeleton } from '../../../components/ui/skeleton';
import { Textarea } from '../../../components/ui/textarea';
import { inventoryFlags, numericInput, type InventoryItem } from '../inventory/inventoryModel';
import {
  canReceiveShoppingItem,
  deriveShoppingState,
  emptyShoppingDraft,
  formatShoppingQuantityBadge,
  normalizeShoppingKey,
  parseShoppingTitle,
  resolveShoppingItemPrice,
  summarizeShoppingBudget,
  type ShoppingItem,
  type ShoppingPriority,
  type ShoppingStoreContext,
} from './shoppingModel';
import {
  emptyHouseholdItem,
  type HouseholdItem,
} from '../inventory/householdItemModel';
import { saveHouseholdItem } from '../inventory/householdItemRepository';
import {
  readCurrentFinanceBudgetStatus,
  type FinanceBudgetStatus,
} from '../../../db/financeBridge';
import { HouseholdPriceCatalogDrawer } from './HouseholdPriceCatalogDrawer';
import {
  CreatableChipPicker,
  HomeFieldLabel,
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSegmentedControl,
  HomeSummaryPill,
  QuantityUnitField,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import {
  DEFAULT_HOME_STORES,
  loadHomePreferences,
  addCustomCategory,
  addCustomStore,
  getAllStores,
  getVisibleCategories,
  getVisibleStores,
  useHomePreferences,
} from '../homePreferences';
import {
  CategoryIconTile,
  getCategoryDisplayLabel,
  getCategoryVisual,
  inferShoppingCategoryId,
  SHOPPING_PRIORITY_ICONS,
  SHOPPING_SORT_ICONS,
} from '../components/HomeCategoryVisuals';
import {
  addShortagesFromInventoryToShopping,
  clearCompletedShoppingItems,
  deleteShoppingItem,
  migrateLegacyShoppingTasks,
  saveShoppingItem,
  toggleShoppingItemBought,
} from './shoppingRepository';
import { ShoppingReceiveModal } from './ShoppingReceiveModal';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';

type ShoppingTab = 'needed' | 'pending_stock' | 'stocked';
type ShoppingSort = 'priority' | 'recent' | 'name';
type PriorityFilter = 'all' | ShoppingPriority;
type ViewMode = 'list' | 'cards';

const VIEW_STORAGE_KEY = 'lifeos_shopping_view_v1';
const PAGE_SIZE = 24;
const SORT_OPTIONS: Array<{ value: ShoppingSort; label: string }> = [
  { value: 'priority', label: 'الأولوية والأحدث' },
  { value: 'recent', label: 'الأحدث إضافة' },
  { value: 'name', label: 'الأبجدي (أ-ي)' },
];

const PRIORITY_OPTIONS: Array<{ value: ShoppingPriority; label: string }> = [
  { value: 'high', label: 'ضروري' },
  { value: 'medium', label: 'عادي' },
  { value: 'low', label: 'غير عاجل' },
];

function getStoreMeta(storeId: ShoppingStoreContext): {
  icon: ReactNode;
  tone: 'primary' | 'secondary' | 'warning' | 'muted';
} {
  switch (storeId) {
    case 'supermarket':
      return { icon: <Store />, tone: 'primary' };
    case 'greengrocer':
      return { icon: <Carrot />, tone: 'warning' };
    case 'pharmacy':
      return { icon: <Pill />, tone: 'secondary' };
    case 'family_visit':
      return { icon: <Home />, tone: 'secondary' };
    case 'any':
    default:
      return { icon: <ShoppingCart />, tone: 'muted' };
  }
}

function getStoreLabel(storeId: ShoppingStoreContext): string {
  const all = getAllStores(loadHomePreferences());
  return (
    all.find(s => s.id === storeId)?.label ??
    DEFAULT_HOME_STORES.find(s => s.id === storeId)?.label ??
    'المشتريات'
  );
}

function ShoppingSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="جارٍ تحميل المشتريات">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map(i => (
          <Card key={i} className="flex items-center justify-between px-3 py-2.5">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-5 w-7" />
          </Card>
        ))}
      </div>
      <Card className="divide-y divide-border overflow-hidden">
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <Skeleton className="size-6 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-8 w-16 rounded-xl" />
          </div>
        ))}
      </Card>
    </div>
  );
}

function ShoppingEmptyIllustration() {
  return (
    <div className="relative mx-auto flex size-24 items-center justify-center">
      <div className="absolute inset-0 rounded-3xl bg-primary/10 blur-xl" />
      <svg
        viewBox="0 0 96 96"
        fill="none"
        className="relative size-22 text-primary"
        aria-hidden="true"
      >
        <path
          d="M22 38H74L68 74C67.5 77.3 64.7 79.8 61.3 79.8H34.7C31.3 79.8 28.5 77.3 28 74L22 38Z"
          className="fill-card stroke-border"
          strokeWidth="2"
        />
        <path
          d="M34 38L42 22M62 38L54 22"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect
          x="16"
          y="33"
          width="64"
          height="10"
          rx="5"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <rect
          x="36"
          y="52"
          width="24"
          height="6"
          rx="3"
          className="fill-secondary-accent/35"
        />
        <rect
          x="40"
          y="63"
          width="16"
          height="6"
          rx="3"
          fill="currentColor"
          fillOpacity="0.3"
        />
      </svg>
    </div>
  );
}

export const ShoppingView: React.FC = () => {
  const prefs = useHomePreferences();
  const allStores = useMemo(() => getAllStores(prefs), [prefs]);
  const visibleStores = useMemo(() => getVisibleStores(prefs), [prefs]);
  const visibleCategories = useMemo(() => getVisibleCategories(prefs), [prefs]);
  const resolveStoreLabel = (storeId: ShoppingStoreContext): string =>
    allStores.find(s => s.id === storeId)?.label ?? getStoreLabel(storeId);
  const [params, setParams] = useSearchParams();
  const today = getLocalDateString();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const { user } = useAuth();
  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    participantProfiles,
    currentActorName,
    sectionPermission,
    openQuickShare,
    mutateSharedRow,
  } = useSharedHome();
  const actorName = currentActorName;
  const canEditInventory = !isViewingShared || sectionPermission('kitchen_inventory') === 'edit';

  // Quick composer state
  const [quickTitle, setQuickTitle] = useState('');
  const [showMobileQuickAdd, setShowMobileQuickAdd] = useState(false);

  // Add Item Sheet state
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addSheetDiscardOpen, setAddSheetDiscardOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftQty, setDraftQty] = useState('');
  const [draftUnit, setDraftUnit] = useState('');
  const [draftStore, setDraftStore] = useState<ShoppingStoreContext>('supermarket');
  const [draftCategory, setDraftCategory] = useState<string>('general');
  const [draftPriority, setDraftPriority] = useState<ShoppingPriority>('medium');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftSaveCatalogPrice, setDraftSaveCatalogPrice] = useState(true);
  const addFocus = useFormFocusSection<'qty' | 'store' | 'cat-prio' | 'notes'>(null);

  // Catalog Drawer + Details Edit state
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editStore, setEditStore] = useState<ShoppingStoreContext>('supermarket');
  const [editCategory, setEditCategory] = useState<string>('general');
  const [editPriority, setEditPriority] = useState<ShoppingPriority>('medium');
  const [editPrice, setEditPrice] = useState('');
  const [editSaveCatalogPrice, setEditSaveCatalogPrice] = useState(false);
  const [editNotes, setEditNotes] = useState('');

  // Filtering, Sorting, View & Pagination
  const [activeTab, setActiveTab] = useState<ShoppingTab>('needed');
  const [storeFilter, setStoreFilter] = useState<ShoppingStoreContext | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [sortBy, setSortBy] = useState<ShoppingSort>('priority');
  const [searchQuery, setSearchQuery] = useState(() => params.get('q') ?? '');
  const lastUrlQRef = useRef<string | null>(params.get('q'));
  const searchRef = useRef<HTMLInputElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_STORAGE_KEY) === 'cards' ? 'cards' : 'list';
    } catch {
      return 'list';
    }
  });
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  // Overlays state
  const [receivingItem, setReceivingItem] = useState<ShoppingItem | null>(null);
  const [detailsItemId, setDetailsItemId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShoppingItem | null>(null);
  const [busyId, setBusyId] = useState('');

  // Live data
  const [localShoppingItems, setLocalShoppingItems] = useState<ShoppingItem[]>([]);
  const [localInventoryItems, setLocalInventoryItems] = useState<InventoryItem[]>([]);
  const [catalogItems, setCatalogItems] = useState<HouseholdItem[]>([]);
  const [financeBudget, setFinanceBudget] = useState<FinanceBudgetStatus | null>(null);
  const [localLoading, setLocalLoading] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
    } catch {
      /* ignore */
    }
  }, [viewMode]);

  // Sync URL ?q= externally (never clobber active typing)
  useEffect(() => {
    const qParam = params.get('q');
    if (qParam !== lastUrlQRef.current) {
      lastUrlQRef.current = qParam;
      setSearchQuery(qParam ?? '');
    }
  }, [params]);

  useEffect(() => {
    setPage(1);
    setShowAll(false);
  }, [activeTab, storeFilter, categoryFilter, priorityFilter, sortBy, searchQuery]);

  useEffect(() => {
    void migrateLegacyShoppingTasks();
    const sub = liveQuery(async () => {
      const [shoppingRows, inventoryRows, catalogRows, budget] = await Promise.all([
        db.shoppingItems.toArray(),
        db.inventoryItems.toArray(),
        db.householdItems.toArray(),
        readCurrentFinanceBudgetStatus(today),
      ]);
      return {
        shoppingItems: shoppingRows
          .filter(item => !item.archivedAt)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        inventoryItems: inventoryRows,
        catalogItems: catalogRows,
        financeBudget: budget,
      };
    }).subscribe({
      next: res => {
        setLocalShoppingItems(res.shoppingItems);
        setLocalInventoryItems(res.inventoryItems);
        setCatalogItems(res.catalogItems);
        setFinanceBudget(res.financeBudget);
        setLocalLoading(false);
      },
      error: () => {
        toast.error('تعذر تحميل قائمة المشتريات.');
        setLocalLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [today]);

  const shoppingItems = useMemo(
    () =>
      isViewingShared
        ? (sharedData?.shoppingItems ?? [])
            .filter(item => !item.archivedAt)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : localShoppingItems,
    [isViewingShared, sharedData, localShoppingItems]
  );
  const inventoryItems = useMemo(
    () => (isViewingShared ? (sharedData?.inventoryItems ?? []) : localInventoryItems),
    [isViewingShared, sharedData?.inventoryItems, localInventoryItems]
  );
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;
  const canEditShopping = !isViewingShared || sharedData?.permissions.shopping === 'edit';

  const counts = useMemo(() => {
    let needed = 0;
    let pendingStock = 0;
    let stocked = 0;
    for (const item of shoppingItems) {
      const st = deriveShoppingState(item);
      if (st === 'needed' || st === 'partially_bought') needed++;
      if (canReceiveShoppingItem(item)) pendingStock++;
      if (st === 'stocked') stocked++;
    }
    return { needed, pendingStock, stocked };
  }, [shoppingItems]);

  const tabItems = useMemo(
    () =>
      shoppingItems.filter(item => {
        const st = deriveShoppingState(item);
        if (activeTab === 'needed') return st === 'needed' || st === 'partially_bought';
        if (activeTab === 'pending_stock') return canReceiveShoppingItem(item);
        return st === 'stocked';
      }),
    [shoppingItems, activeTab]
  );

  const storeCounts = useMemo(() => {
    const map = new Map<ShoppingStoreContext, number>();
    for (const item of tabItems) {
      map.set(item.storeContext, (map.get(item.storeContext) ?? 0) + 1);
    }
    return map;
  }, [tabItems]);

  const categoryOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of tabItems) {
      const effectiveCat =
        item.category && item.category !== 'general' && item.category !== 'عام'
          ? item.category
          : inferShoppingCategoryId(item.title, item.storeContext);
      if (effectiveCat && effectiveCat !== 'general') {
        map.set(effectiveCat, (map.get(effectiveCat) ?? 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [tabItems]);

  const filteredItems = useMemo(() => {
    const q = normalizeShoppingKey(searchQuery);
    const list = tabItems.filter(item => {
      if (storeFilter !== 'all' && item.storeContext !== storeFilter) return false;
      if (categoryFilter !== 'all') {
        const effectiveCat =
          item.category && item.category !== 'general' && item.category !== 'عام'
            ? item.category
            : inferShoppingCategoryId(item.title, item.storeContext);
        if (effectiveCat !== categoryFilter) return false;
      }
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
      if (
        q &&
        !normalizeShoppingKey(`${item.title} ${item.notes} ${item.quantityText}`).includes(q)
      ) {
        return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title, 'ar');
      if (sortBy === 'recent') return b.updatedAt.localeCompare(a.updatedAt);
      const prDiff =
        { high: 0, medium: 1, low: 2 }[a.priority] -
        { high: 0, medium: 1, low: 2 }[b.priority];
      return prDiff || b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [tabItems, storeFilter, categoryFilter, priorityFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    if (showAll || filteredItems.length <= PAGE_SIZE) return filteredItems;
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage, showAll]);

  const rangeStart = filteredItems.length === 0 ? 0 : showAll ? 1 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = showAll
    ? filteredItems.length
    : Math.min(safePage * PAGE_SIZE, filteredItems.length);

  // Group paginated items by store context for compact list view
  const groupedByStore = useMemo(() => {
    if (storeFilter !== 'all') {
      return paginatedItems.length
        ? [{ id: storeFilter, label: resolveStoreLabel(storeFilter), items: paginatedItems }]
        : [];
    }
    const groups = allStores.map(st => ({
      id: st.id,
      label: st.label,
      items: paginatedItems.filter(i => i.storeContext === st.id),
    }));
    const knownIds = new Set(allStores.map(s => s.id));
    const orphans = paginatedItems.filter(i => !knownIds.has(i.storeContext));
    if (orphans.length > 0) {
      groups.push({ id: 'any', label: 'أخرى', items: orphans });
    }
    return groups.filter(g => g.items.length > 0);
  }, [paginatedItems, storeFilter, allStores]);

  const sheetFilterCount =
    (storeFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'priority' ? 1 : 0);

  const hasActiveFilters = Boolean(searchQuery.trim()) || sheetFilterCount > 0;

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
    setSearchQuery(val);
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
    setStoreFilter('all');
    setCategoryFilter('all');
    setPriorityFilter('all');
    setSortBy('priority');
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    lastUrlQRef.current = null;
    clearSheetFilters();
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

  const detailsItem = useMemo(
    () => (detailsItemId ? shoppingItems.find(i => i.id === detailsItemId) ?? null : null),
    [detailsItemId, shoppingItems]
  );

  const shoppingBudget = useMemo(
    () => summarizeShoppingBudget(shoppingItems, catalogItems),
    [shoppingItems, catalogItems]
  );
  const currency = financeBudget?.currency || 'ج.م';

  const draftCatalogSuggestions = useMemo(() => {
    const q = normalizeShoppingKey(draftTitle);
    if (!q) return [];
    return catalogItems
      .filter(c => normalizeShoppingKey(c.name).includes(q))
      .slice(0, 5);
  }, [draftTitle, catalogItems]);

  const matchedDraftCatalog = useMemo(() => {
    const q = normalizeShoppingKey(draftTitle);
    if (!q) return null;
    return catalogItems.find(c => normalizeShoppingKey(c.name) === q) ?? null;
  }, [draftTitle, catalogItems]);

  const startEditingDetails = (item: ShoppingItem) => {
    const resolved = resolveShoppingItemPrice(item, catalogItems);
    setEditTitle(item.title);
    setEditQty(item.quantityNeeded !== null ? String(item.quantityNeeded) : '');
    setEditUnit(item.unit || '');
    setEditStore(item.storeContext);
    setEditCategory(item.category || 'general');
    setEditPriority(item.priority);
    setEditPrice(
      item.estimatedPrice !== null && item.estimatedPrice !== undefined
        ? String(item.estimatedPrice)
        : resolved.total !== null
          ? String(resolved.total)
          : ''
    );
    setEditSaveCatalogPrice(false);
    setEditNotes(item.notes || '');
    setIsEditingDetails(true);
  };

  const handleSaveDetailsEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailsItem || busyId) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      toast.error('اسم الصنف مطلوب');
      return;
    }
    setBusyId(detailsItem.id);
    try {
      const parsedQty = editQty.trim() ? numericInput(editQty) : null;
      const parsedPrice = editPrice.trim() ? numericInput(editPrice) : null;
      const normKey = normalizeShoppingKey(cleanTitle);
      const matchedCatalog =
        (detailsItem.householdItemId
          ? catalogItems.find(c => c.id === detailsItem.householdItemId) ?? null
          : null) ??
        catalogItems.find(c => normalizeShoppingKey(c.name) === normKey) ??
        null;

      let householdItemId = matchedCatalog?.id ?? detailsItem.householdItemId ?? null;
      if (editSaveCatalogPrice && parsedPrice !== null && parsedPrice >= 0 && !isViewingShared) {
        const unitPrice =
          parsedQty !== null && parsedQty > 0
            ? Math.round((parsedPrice / parsedQty) * 100) / 100
            : parsedPrice;
        const savedCat = await saveHouseholdItem(
          matchedCatalog
            ? {
                name: matchedCatalog.name,
                category: matchedCatalog.category || editCategory,
                defaultUnit: editUnit.trim() || matchedCatalog.defaultUnit,
                lowThreshold: matchedCatalog.lowThreshold,
                targetQuantity: matchedCatalog.targetQuantity,
                estimatedUnitPrice: unitPrice,
              }
            : {
                ...emptyHouseholdItem(),
                name: cleanTitle,
                category: editCategory,
                defaultUnit: editUnit.trim(),
                estimatedUnitPrice: unitPrice,
              },
          matchedCatalog ?? undefined
        );
        householdItemId = savedCat.id;
      }

      const updatedDraft = {
        title: cleanTitle,
        category: editCategory,
        storeContext: editStore,
        quantityNeeded: parsedQty,
        unit: editUnit.trim(),
        quantityText: parsedQty === null ? detailsItem.quantityText : '',
        quantityPurchased: detailsItem.quantityPurchased,
        isBought: detailsItem.isBought,
        boughtByUserId: detailsItem.boughtByUserId ?? null,
        priority: editPriority,
        sourceType: detailsItem.sourceType,
        sourceInventoryItemId: detailsItem.sourceInventoryItemId,
        householdItemId,
        sourceRecipeId: detailsItem.sourceRecipeId ?? null,
        legacyTaskId: detailsItem.legacyTaskId,
        notes: editNotes.trim(),
        estimatedPrice: parsedPrice,
      };

      if (isViewingShared) {
        const now = new Date().toISOString();
        const updatedRow: ShoppingItem = {
          ...detailsItem,
          ...updatedDraft,
          updatedAt: now,
        };
        await mutateSharedRow(
          'shopping_items',
          detailsItem.id,
          'upsert',
          updatedRow as unknown as Record<string, unknown>
        );
      } else {
        await saveShoppingItem(updatedDraft, detailsItem);
      }

      setIsEditingDetails(false);
      toast.success(`تم حفظ تعديلات «${cleanTitle}»`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
    } finally {
      setBusyId('');
    }
  };

  const activeSortLabel = SORT_OPTIONS.find(o => o.value === sortBy)?.label ?? 'ترتيب';
  const activePriorityLabel =
    PRIORITY_OPTIONS.find(o => o.value === priorityFilter)?.label ?? '';

  const createShoppingItem = async (payload: {
    rawTitle: string;
    qtyNumber: number | null;
    unit: string;
    store: ShoppingStoreContext;
    category?: string;
    priority: ShoppingPriority;
    notes?: string;
    estimatedPrice?: number | null;
    savePriceToCatalog?: boolean;
    householdItemId?: string | null;
  }) => {
    const parsed = parseShoppingTitle(payload.rawTitle);
    const normKey = normalizeShoppingKey(parsed.title);
    const matchedCatalog =
      (payload.householdItemId
        ? catalogItems.find(c => c.id === payload.householdItemId) ?? null
        : null) ??
      catalogItems.find(c => normalizeShoppingKey(c.name) === normKey) ??
      null;

    const resolvedCategory =
      payload.category && payload.category !== 'general'
        ? payload.category
        : matchedCatalog?.category || inferShoppingCategoryId(parsed.title, payload.store);
    const resolvedUnit = payload.unit.trim() || matchedCatalog?.defaultUnit || '';

    let resolvedHouseholdId = matchedCatalog?.id ?? payload.householdItemId ?? null;
    if (
      payload.savePriceToCatalog &&
      payload.estimatedPrice !== undefined &&
      payload.estimatedPrice !== null &&
      payload.estimatedPrice >= 0 &&
      !isViewingShared
    ) {
      const unitPrice =
        payload.qtyNumber !== null && payload.qtyNumber > 0
          ? Math.round((payload.estimatedPrice / payload.qtyNumber) * 100) / 100
          : payload.estimatedPrice;
      try {
        const savedCat = await saveHouseholdItem(
          matchedCatalog
            ? {
                name: matchedCatalog.name,
                category: matchedCatalog.category || resolvedCategory,
                defaultUnit: resolvedUnit || matchedCatalog.defaultUnit,
                lowThreshold: matchedCatalog.lowThreshold,
                targetQuantity: matchedCatalog.targetQuantity,
                estimatedUnitPrice: unitPrice,
              }
            : {
                ...emptyHouseholdItem(),
                name: parsed.title,
                category: resolvedCategory,
                defaultUnit: resolvedUnit,
                estimatedUnitPrice: unitPrice,
              },
          matchedCatalog ?? undefined
        );
        resolvedHouseholdId = savedCat.id;
      } catch {
        // Non-blocking: still add the shopping item even if catalog upsert fails
      }
    }

    const draft = {
      ...emptyShoppingDraft(),
      title: parsed.title,
      category: resolvedCategory,
      quantityText: payload.qtyNumber === null ? parsed.quantityText : '',
      quantityNeeded: payload.qtyNumber,
      unit: resolvedUnit,
      storeContext: payload.store,
      priority: payload.priority,
      householdItemId: resolvedHouseholdId,
      estimatedPrice: payload.estimatedPrice ?? null,
      notes: (payload.notes ?? '').trim(),
      sourceType: 'manual' as const,
    };
    if (isViewingShared) {
      const now = new Date().toISOString();
      const id = crypto.randomUUID();
      const row: ShoppingItem = {
        ...draft,
        id,
        quantityStocked: 0,
        boughtAt: null,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await mutateSharedRow('shopping_items', id, 'upsert', row as unknown as Record<string, unknown>);
    } else {
      await saveShoppingItem(draft);
    }
    if (user?.id) {
      emitHomeCollabEvent(
        {
          actorUserId: user.id,
          actorName,
          kind: 'shopping_added',
          title: payload.priority === 'high' ? 'طلب عاجل في المشتريات' : 'قائمة المشتريات',
          detail:
            payload.priority === 'high'
              ? `أضاف طلبًا عاجلًا «${parsed.title}» إلى المشتريات`
              : `أضاف «${parsed.title}» إلى المشتريات`,
          entityType: 'shopping',
          targetRoute: '/home/shopping',
          itemName: parsed.title,
          priority: payload.priority === 'high' ? 'urgent' : 'normal',
        },
        activeSharedOwnerId ?? user.id
      );
    }
    setActiveTab('needed');
    toast.success(`أُضيف «${parsed.title}» للمشتريات`);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickTitle.trim();
    if (!raw || busyId) return;
    if (!canEditShopping) {
      toast.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
      return;
    }
    setBusyId('add');
    try {
      await createShoppingItem({
        rawTitle: raw,
        qtyNumber: null,
        unit: '',
        store: storeFilter !== 'all' ? storeFilter : 'supermarket',
        priority: 'medium',
      });
      setQuickTitle('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إضافة الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleAddSheetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = draftTitle.trim();
    if (!raw || busyId) return;
    if (!canEditShopping) {
      toast.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
      return;
    }
    setBusyId('sheet-add');
    try {
      const parsedQty = draftQty.trim() ? numericInput(draftQty) : null;
      const parsedPrice = draftPrice.trim() ? numericInput(draftPrice) : null;
      await createShoppingItem({
        rawTitle: raw,
        qtyNumber: parsedQty,
        unit: draftUnit,
        store: draftStore,
        category: draftCategory,
        priority: draftPriority,
        notes: draftNotes,
        estimatedPrice: parsedPrice,
        savePriceToCatalog: draftSaveCatalogPrice && parsedPrice !== null,
      });
      setDraftTitle('');
      setDraftQty('');
      setDraftUnit('');
      setDraftNotes('');
      setDraftPrice('');
      setDraftSaveCatalogPrice(true);
      setDraftCategory('general');
      setDraftPriority('medium');
      addFocus.resetFocus(null);
      setAddSheetOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إضافة الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleToggleBought = async (item: ShoppingItem) => {
    if (busyId) return;
    if (!canEditShopping) {
      toast.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
      return;
    }
    setBusyId(item.id);
    try {
      if (isViewingShared) {
        const nextIsBought = !item.isBought;
        const now = new Date().toISOString();
        const updated: ShoppingItem = {
          ...item,
          isBought: nextIsBought,
          quantityPurchased: nextIsBought ? item.quantityPurchased ?? item.quantityNeeded : null,
          boughtAt: nextIsBought ? item.boughtAt ?? now : null,
          boughtByUserId: nextIsBought ? currentUserId : null,
          updatedAt: now,
        };
        await mutateSharedRow('shopping_items', item.id, 'upsert', updated as unknown as Record<string, unknown>);
        if (user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName,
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
        toast.success(
          nextIsBought ? `تم شراء «${item.title}»` : `أُعيد «${item.title}» للمطلوب`
        );
      } else {
        const updated = await toggleShoppingItemBought(item.id);
        if (user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName,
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
        toast.success(
          updated.isBought ? `تم شراء «${item.title}» — يمكنك إدخاله للخزين` : `أُعيد «${item.title}» للمطلوب`
        );
      }
    } catch {
      toast.error('تعذر تحديث الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (item: ShoppingItem) => {
    if (busyId) return;
    if (!canEditShopping) {
      toast.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
      return;
    }
    setBusyId(item.id);
    try {
      if (isViewingShared) {
        await mutateSharedRow('shopping_items', item.id, 'delete', null);
      } else {
        await deleteShoppingItem(item);
      }
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName,
            kind: 'shopping_deleted',
            title: 'قائمة المشتريات',
            detail: `حذف «${item.title}» من القائمة`,
            entityType: 'shopping',
            entityId: item.id,
            targetRoute: '/home/shopping',
            itemName: item.title,
          },
          activeSharedOwnerId ?? user.id
        );
      }
      if (detailsItemId === item.id) setDetailsItemId(null);
      setDeleteTarget(null);
      toast.success(`تم حذف «${item.title}»`);
    } catch {
      toast.error('تعذر حذف الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleImportShortages = async () => {
    if (!canEditShopping) return;
    setBusyId('import');
    try {
      if (isViewingShared) {
        const openKeys = new Set(
          shoppingItems
            .filter(i => {
              const st = deriveShoppingState(i);
              return st === 'needed' || st === 'partially_bought';
            })
            .map(i => normalizeShoppingKey(i.title))
        );
        const missing = inventoryItems.filter(inv => {
          const f = inventoryFlags(inv, today);
          return (f.out || f.low) && !openKeys.has(normalizeShoppingKey(inv.name));
        });
        let added = 0;
        const now = new Date().toISOString();
        for (const inv of missing) {
          const id = crypto.randomUUID();
          await mutateSharedRow('shopping_items', id, 'upsert', {
            ...emptyShoppingDraft(),
            id,
            title: inv.name,
            householdItemId: inv.householdItemId ?? null,
            sourceInventoryItemId: inv.id,
            sourceType: 'inventory',
            quantityStocked: 0,
            boughtAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          });
          added++;
        }
        if (added > 0) {
          setActiveTab('needed');
          toast.success(`تم استيراد ${added} أصناف ناقصة من الخزين`);
        } else {
          toast.info('كل نواقص الخزين موجودة بالفعل في القائمة.');
        }
        return;
      }
      const { added } = await addShortagesFromInventoryToShopping(inventoryItems, today);
      if (added > 0) {
        setActiveTab('needed');
        toast.success(`تم استيراد ${added} أصناف ناقصة من الخزين`);
      } else {
        toast.info('كل نواقص الخزين موجودة بالفعل في القائمة.');
      }
    } catch {
      toast.error('تعذر استيراد النواقص.');
    } finally {
      setBusyId('');
    }
  };

  const handleCopyList = async () => {
    const needed = shoppingItems.filter(i => {
      const st = deriveShoppingState(i);
      return st === 'needed' || st === 'partially_bought';
    });
    if (!needed.length) {
      toast.info('لا توجد أصناف مطلوبة للنسخ.');
      return;
    }
    const text =
      'قائمة المشتريات:\n' +
      needed
        .map(i => {
          const q = formatShoppingQuantityBadge(i);
          const store = resolveStoreLabel(i.storeContext);
          return `• ${i.title}${q ? ` (${q})` : ''}${store && i.storeContext !== 'any' ? ` — ${store}` : ''}`;
        })
        .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('تم نسخ قائمة المشتريات');
    } catch {
      toast.error('تعذر النسخ.');
    }
  };

  const handleArchiveCompleted = async () => {
    if (!canEditShopping) return;
    if (isViewingShared) {
      const done = shoppingItems.filter(i => i.isBought || deriveShoppingState(i) === 'stocked');
      if (!done.length) {
        toast.info('لا توجد أصناف مكتملة للأرشفة.');
        return;
      }
      const now = new Date().toISOString();
      for (const item of done) {
        await mutateSharedRow('shopping_items', item.id, 'upsert', {
          ...item,
          archivedAt: now,
          updatedAt: now,
        } as unknown as Record<string, unknown>);
      }
      toast.success(`تمت أرشفة ${done.length} صنف مكتمل`);
      return;
    }
    const count = await clearCompletedShoppingItems();
    if (count > 0) toast.success(`تمت أرشفة ${count} صنف مكتمل`);
    else toast.info('لا توجد أصناف مكتملة للأرشفة.');
  };

  const progressTotal = shoppingItems.length;
  const progressDone = progressTotal - counts.needed;
  const progressPct = progressTotal ? Math.round((progressDone / progressTotal) * 100) : 0;

  return (
    <SharedSectionGate section="shopping" title="قائمة المشتريات">
      <section className="flex min-w-0 flex-col gap-3 text-foreground" dir="rtl">
        {!canEditShopping && <ReadOnlyBanner sectionLabel="قائمة المشتريات" />}

        {/* ================= 1. COMPACT PROPORTIONAL HERO HEADER ================= */}
        <FadeIn direction="up" distance={8}>
          <Card className="relative overflow-hidden p-3.5 md:p-5">
            <AmbientPattern variant="hero" tone="mixed" />

            <div className="relative z-10 flex flex-col gap-3">
              {/* Row 1: Title + Proportional Compact Actions */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <IconBadge tone="primary" size="md" className="shadow-2xs">
                    <ShoppingBasket />
                  </IconBadge>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h1 className="truncate text-base font-black tracking-tight text-foreground sm:text-lg">
                        قائمة المشتريات
                      </h1>
                      {shoppingItems.length > 0 && (
                        <Badge variant="soft" className="px-2 py-0 text-[11px] tabular-nums">
                          {shoppingItems.length}
                        </Badge>
                      )}
                      {isViewingShared && (
                        <Badge variant="accent" className="px-2 py-0 text-[10px]">
                          مشترك
                        </Badge>
                      )}
                    </div>
                    <p className="hidden text-xs text-muted-foreground sm:block">
                      {counts.needed === 0
                        ? 'القائمة مكتملة — أضف احتياجاتك أو استورد النواقص من الخزين'
                        : `متبقي ${counts.needed} صنف للشراء · نظّمها حسب الجهة وانقلها للخزين بلمسة`}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {canEditShopping && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setShowMobileQuickAdd(v => !v)}
                      aria-expanded={showMobileQuickAdd}
                      aria-label="إضافة سريعة"
                      title="إضافة سريعة بالنص"
                      className={cn(
                        'size-9 rounded-xl md:hidden',
                        showMobileQuickAdd && 'border-primary/40 bg-primary/10 text-primary'
                      )}
                    >
                      <PackagePlus className="size-4" />
                    </Button>
                  )}

                  {!isViewingShared && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCatalogOpen(true)}
                      className="h-9 rounded-xl px-2.5 text-xs font-bold"
                      title="دليل الأصناف والأسعار"
                    >
                      <Tag className="size-3.5 text-primary" />
                      <span className="hidden sm:inline">دليل الأسعار</span>
                    </Button>
                  )}

                  {canEditShopping && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setAddSheetOpen(true)}
                      className="h-9 rounded-xl px-3 text-xs font-bold"
                    >
                      <Plus className="size-3.5" />
                      <span>إضافة</span>
                    </Button>
                  )}

                  <DropdownMenu dir="rtl">
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-9 rounded-xl"
                        aria-label="خيارات المشتريات"
                      >
                        <Ellipsis className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      <DropdownMenuLabel>أدوات المشتريات</DropdownMenuLabel>
                      {canEditShopping && (
                        <DropdownMenuItem
                          disabled={busyId === 'import'}
                          onSelect={() => void handleImportShortages()}
                        >
                          <PackagePlus className="text-primary" />
                          <span>استيراد نواقص الخزين</span>
                        </DropdownMenuItem>
                      )}
                      {!isViewingShared && (
                        <DropdownMenuItem
                          onSelect={() => openQuickShare({ preselectedScope: 'shopping' })}
                        >
                          <Share2 className="text-secondary-accent" />
                          <span>مشاركة قائمة المشتريات</span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => void handleCopyList()}>
                        <Copy className="text-muted-foreground" />
                        <span>نسخ القائمة للمشاركة</span>
                      </DropdownMenuItem>
                      {canEditShopping && (
                        <DropdownMenuItem
                          disabled={counts.pendingStock === 0 && counts.stocked === 0}
                          onSelect={() => void handleArchiveCompleted()}
                        >
                          <Archive className="text-muted-foreground" />
                          <span>أرشفة المكتمل</span>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Row 2: Noon-Style Unified Search Bar with Embedded Filter Icon + Quick Add */}
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
                <div className="flex h-10.5 items-center gap-1.5 rounded-xl border border-input bg-background/90 px-2.5 shadow-2xs transition-colors lg:col-span-6">
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    type="text"
                    enterKeyHint="search"
                    value={searchQuery}
                    onChange={e => handleSearchChange(e.target.value)}
                    placeholder="ابحث في قائمة المشتريات…"
                    aria-label="ابحث في المشتريات"
                    className="input-bare min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSearchChange('');
                        searchRef.current?.focus();
                      }}
                      aria-label="مسح البحث"
                      className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(true)}
                    aria-expanded={filtersOpen}
                    aria-label="إظهار الفلاتر والجهات والترتيب"
                    title="جهات الشراء والأولوية والترتيب"
                    className={cn(
                      'relative grid size-8 shrink-0 place-items-center rounded-lg border transition-colors cursor-pointer',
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

                {canEditShopping && (
                  <form
                    onSubmit={e => void handleQuickAdd(e)}
                    className={cn(
                      'items-center gap-2 lg:col-span-6',
                      showMobileQuickAdd ? 'flex' : 'hidden md:flex'
                    )}
                  >
                    <div className="relative min-w-0 flex-1">
                      <PackagePlus className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
                      <Input
                        value={quickTitle}
                        onChange={e => setQuickTitle(e.target.value)}
                        maxLength={160}
                        placeholder="أضف سريعًا… مثال: 2 كيلو طماطم"
                        className="h-10.5 bg-background/85 ps-9.5 text-sm backdrop-blur-xs"
                      />
                    </div>
                    {quickTitle.trim() && (
                      <Button
                        type="submit"
                        disabled={busyId === 'add'}
                        className="h-10.5 shrink-0 px-3.5 text-xs"
                      >
                        إضافة
                      </Button>
                    )}
                  </form>
                )}
              </div>

              {/* Slim Progress Bar inside Hero */}
              {shoppingItems.length > 0 && (
                <div className="flex items-center gap-3 pt-0.5">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-muted-foreground">
                        {counts.needed === 0
                          ? 'تم شراء كل المطلوب'
                          : `متبقي ${counts.needed} للشراء`}
                      </span>
                      <span className="font-extrabold tabular-nums text-primary">
                        {progressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                  {counts.pendingStock > 0 && activeTab !== 'pending_stock' && (
                    <Button
                      type="button"
                      variant="soft"
                      size="sm"
                      onClick={() => setActiveTab('pending_stock')}
                      className="h-7.5 shrink-0 rounded-full px-2.5 text-[11px]"
                    >
                      <span>تخزين ({counts.pendingStock})</span>
                      <ArrowLeft className="size-3" />
                    </Button>
                  )}
                </div>
              )}

              {/* Budget & Finance Comparison Strip */}
              {!isViewingShared && shoppingItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/75 bg-background/75 px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-foreground">
                      <Wallet className="size-3.5 text-primary" />
                      <span>المطلوب للشراء:</span>
                      <span className="tabular-nums text-primary">
                        {shoppingBudget.neededTotal.toLocaleString('ar-EG')} {currency}
                      </span>
                    </span>
                    {shoppingBudget.neededUnpricedCount > 0 && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                        +{shoppingBudget.neededUnpricedCount} بدون سعر
                      </span>
                    )}
                    {shoppingBudget.boughtTotal > 0 && (
                      <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                        · تم شراء {shoppingBudget.boughtTotal.toLocaleString('ar-EG')} {currency}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {financeBudget?.isConfigured ? (
                      shoppingBudget.neededTotal === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
                          المتاح بالماليات: {financeBudget.safeToSpend.toLocaleString('ar-EG')} {currency}
                        </span>
                      ) : financeBudget.safeToSpend >= shoppingBudget.neededTotal ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          <CheckCircle2 className="size-3.5" />
                          <span>
                            يكفي · هيتبقى{' '}
                            {(financeBudget.safeToSpend - shoppingBudget.neededTotal).toLocaleString(
                              'ar-EG'
                            )}{' '}
                            {currency}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-bold text-destructive tabular-nums">
                          <AlertTriangle className="size-3.5" />
                          <span>
                            عجز{' '}
                            {(shoppingBudget.neededTotal - financeBudget.safeToSpend).toLocaleString(
                              'ar-EG'
                            )}{' '}
                            {currency} (المتاح {financeBudget.safeToSpend.toLocaleString('ar-EG')})
                          </span>
                        </span>
                      )
                    ) : (
                      <Link
                        to="/finance"
                        className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary hover:bg-primary/15"
                      >
                        <Wallet className="size-3" />
                        <span>فعّل ميزانيتك في الماليات</span>
                      </Link>
                    )}

                    {financeBudget?.isConfigured && (
                      <Link
                        to="/finance"
                        className="text-[11px] font-bold text-primary underline-offset-2 hover:underline"
                      >
                        الماليات
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Card>
        </FadeIn>

        {/* ================= 2. COMPACT SINGLE-ROW 3-COLUMN INTERACTIVE KPI TABS ================= */}
        {!loading && shoppingItems.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2" role="tablist" aria-label="حالة المشتريات">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'needed'}
              onClick={() => setActiveTab('needed')}
              className={cn(
                'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                activeTab === 'needed'
                  ? 'border-primary/50 bg-primary/10 shadow-2xs ring-1 ring-primary/25'
                  : 'border-border bg-card hover:border-primary/30'
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary sm:size-7">
                  <ShoppingBasket className="size-3.5" />
                </span>
                <span className="truncate text-[11px] font-bold text-muted-foreground sm:text-xs">
                  مطلوب
                </span>
              </span>
              <strong className="shrink-0 text-sm font-black tabular-nums text-foreground sm:text-base">
                {counts.needed}
              </strong>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pending_stock'}
              onClick={() => setActiveTab('pending_stock')}
              className={cn(
                'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                activeTab === 'pending_stock'
                  ? 'border-warning/50 bg-warning/12 shadow-2xs ring-1 ring-warning/25'
                  : 'border-border bg-card hover:border-warning/35'
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-lg sm:size-7',
                    counts.pendingStock > 0
                      ? 'bg-warning/15 text-warning'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  <PackageCheck className="size-3.5" />
                </span>
                <span className="truncate text-[11px] font-bold text-muted-foreground sm:text-xs">
                  للخزين
                </span>
              </span>
              <strong className="shrink-0 text-sm font-black tabular-nums text-foreground sm:text-base">
                {counts.pendingStock}
              </strong>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stocked'}
              onClick={() => setActiveTab('stocked')}
              className={cn(
                'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                activeTab === 'stocked'
                  ? 'border-secondary-accent/50 bg-secondary-accent/12 shadow-2xs ring-1 ring-secondary-accent/25'
                  : 'border-border bg-card hover:border-secondary-accent/35'
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-secondary-accent/12 text-secondary-accent sm:size-7">
                  <CheckCircle2 className="size-3.5" />
                </span>
                <span className="truncate text-[11px] font-bold text-muted-foreground sm:text-xs">
                  مُخزَّن
                </span>
              </span>
              <strong className="shrink-0 text-sm font-black tabular-nums text-foreground sm:text-base">
                {counts.stocked}
              </strong>
            </button>
          </div>
        )}

        {/* ================= 3. RESULTS COUNTER + REMOVABLE CHIPS + VIEW SWITCHER ================= */}
        {!loading && shoppingItems.length > 0 && filteredItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-semibold">
                عرض{' '}
                <strong className="tabular-nums text-foreground">
                  {rangeStart}–{rangeEnd}
                </strong>{' '}
                من{' '}
                <strong className="tabular-nums text-foreground">
                  {filteredItems.length}
                </strong>{' '}
                صنف
                {!showAll && totalPages > 1 && (
                  <span className="ms-1 opacity-80">
                    (صفحة {safePage}/{totalPages})
                  </span>
                )}
              </span>

              {storeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setStoreFilter('all')}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary cursor-pointer"
                >
                  <span className="[&_svg]:size-3">{getStoreMeta(storeFilter).icon}</span>
                  <span>{getStoreLabel(storeFilter)}</span>
                  <X className="size-3" />
                </button>
              )}

              {categoryFilter !== 'all' && (() => {
                const catVis = getCategoryVisual(categoryFilter);
                const CatIcon = catVis.icon;
                const catLabel = getCategoryDisplayLabel(categoryFilter) || catVis.label;
                return (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer',
                      catVis.chipActiveClass
                    )}
                  >
                    <CatIcon className="size-3" />
                    <span>{catLabel}</span>
                    <X className="size-3" />
                  </button>
                );
              })()}

              {priorityFilter !== 'all' && (() => {
                const prVis = SHOPPING_PRIORITY_ICONS[priorityFilter];
                const PrIcon = prVis.icon;
                return (
                  <button
                    type="button"
                    onClick={() => setPriorityFilter('all')}
                    className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/12 px-2.5 py-0.5 text-[11px] font-bold text-warning cursor-pointer"
                  >
                    <PrIcon className={cn('size-3', prVis.colorClass)} />
                    <span>{activePriorityLabel}</span>
                    <X className="size-3" />
                  </button>
                );
              })()}

              {sortBy !== 'priority' && (() => {
                const sortVis = SHOPPING_SORT_ICONS[sortBy];
                const SortIcon = sortVis.icon;
                return (
                  <button
                    type="button"
                    onClick={() => setSortBy('priority')}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-bold text-foreground cursor-pointer"
                  >
                    <SortIcon className={cn('size-3', sortVis.colorClass)} />
                    <span>{activeSortLabel}</span>
                    <X className="size-3" />
                  </button>
                );
              })()}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-foreground hover:bg-primary/12 hover:text-primary cursor-pointer"
                >
                  <X className="size-3" />
                  <span>مسح</span>
                </button>
              )}
            </div>

            <div
              className="inline-flex items-center gap-0.5 rounded-xl border border-border bg-muted/60 p-0.5"
              role="group"
              aria-label="طريقة عرض المشتريات"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-bold transition-all cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="عرض قائمة مدمجة"
              >
                <List className="size-3.5" />
                <span className="hidden sm:inline">قائمة</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-bold transition-all cursor-pointer',
                  viewMode === 'cards'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="عرض الكروت"
              >
                <LayoutGrid className="size-3.5" />
                <span className="hidden sm:inline">كروت</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= 4. SKELETON / EMPTY STATE / LIST OR CARDS ================= */}
        {loading ? (
          <ShoppingSkeleton />
        ) : filteredItems.length === 0 ? (
          <FadeIn direction="up">
            <Card className="relative flex flex-col items-center gap-4 overflow-hidden px-6 py-12 text-center md:py-16">
              <AmbientPattern variant="dots" tone={hasActiveFilters ? 'secondary' : 'primary'} />
              <div className="relative z-10 flex max-w-sm flex-col items-center gap-3">
                {hasActiveFilters ? (
                  <IconBadge tone="secondary" size="lg">
                    <Search />
                  </IconBadge>
                ) : (
                  <ShoppingEmptyIllustration />
                )}
                <h2 className="text-lg font-black text-foreground">
                  {hasActiveFilters
                    ? 'لا توجد أصناف مطابقة للبحث أو الفلاتر'
                    : activeTab === 'needed'
                      ? 'لا توجد نواقص مطلوبة حاليًا'
                      : activeTab === 'pending_stock'
                        ? 'لا توجد مشتريات بانتظار التخزين'
                        : 'لا توجد أصناف مُخزّنة بعد'}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {hasActiveFilters
                    ? 'جرّب تغيير كلمة البحث أو مسح الفلاتر لعرض القائمة كاملة.'
                    : activeTab === 'needed'
                      ? 'أضف أول صنف أو استورد نواقص خزين البيت تلقائيًا بضغطة واحدة.'
                      : 'الأصناف التي تشتريها تظهر هنا لنقلها إلى خزين البيت بضغطة زر.'}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  {hasActiveFilters ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={clearAllFilters}
                      className="h-10 px-5 text-xs"
                    >
                      مسح الفلاتر
                    </Button>
                  ) : (
                    activeTab === 'needed' &&
                    canEditShopping && (
                      <>
                        <Button
                          type="button"
                          onClick={() => setAddSheetOpen(true)}
                          className="h-10 px-4 text-xs"
                        >
                          <Plus className="size-4" />
                          <span>إضافة صنف</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void handleImportShortages()}
                          className="h-10 px-4 text-xs"
                        >
                          <PackagePlus className="size-4 text-primary" />
                          <span>استيراد نواقص الخزين</span>
                        </Button>
                      </>
                    )
                  )}
                </div>
              </div>
            </Card>
          </FadeIn>
        ) : viewMode === 'list' ? (
          /* High-Density Grouped Compact List View */
          <div className="flex flex-col gap-4">
            {groupedByStore.map(group => {
              const storeMeta = getStoreMeta(group.id);
              return (
                <div key={group.id}>
                  <div className="mb-2 flex items-center gap-2 px-1 text-xs font-extrabold text-muted-foreground">
                    <span className="[&_svg]:size-3.5 text-primary">{storeMeta.icon}</span>
                    <span>{group.label}</span>
                    <Badge variant="secondary" className="px-2 py-0 text-[10.5px] tabular-nums">
                      {group.items.length}
                    </Badge>
                  </div>

                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-border">
                      {group.items.map(item => {
                        const st = deriveShoppingState(item);
                        const checked = item.isBought || st === 'stocked';
                        const qty = formatShoppingQuantityBadge(item);
                        const priceInfo = resolveShoppingItemPrice(item, catalogItems);
                        const receivable = canReceiveShoppingItem(item);
                        const catVisual = getCategoryVisual(item.category, item.title, item.storeContext);
                        const catLabel = getCategoryDisplayLabel(item.category) || (catVisual.key !== 'default' ? catVisual.label : '');
                        return (
                          <li
                            key={item.id}
                            onClick={() => setDetailsItemId(item.id)}
                            className="flex items-center gap-2.5 px-3.5 py-3 transition-colors hover:bg-muted/35 sm:gap-3 sm:px-4 cursor-pointer"
                          >
                            <button
                              type="button"
                              disabled={busyId === item.id || !canEditShopping}
                              onClick={e => {
                                e.stopPropagation();
                                void handleToggleBought(item);
                              }}
                              aria-label={item.title}
                              className={cn(
                                'grid size-7 shrink-0 place-items-center rounded-full border-2 transition-all active:scale-90 cursor-pointer',
                                checked
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : canEditShopping
                                    ? 'border-input text-transparent hover:border-primary hover:bg-primary/10'
                                    : 'cursor-not-allowed border-border text-transparent opacity-50'
                              )}
                            >
                              <Check className="size-3.5" strokeWidth={3} />
                            </button>

                            <CategoryIconTile
                              visual={catVisual}
                              size="sm"
                              title={catLabel || catVisual.label}
                              className={cn(checked && 'opacity-55')}
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    'text-sm font-bold',
                                    checked
                                      ? 'text-muted-foreground line-through'
                                      : 'text-foreground'
                                  )}
                                >
                                  {item.title}
                                </span>
                                {qty && (
                                  <Badge variant="secondary" className="px-2 py-0 text-[10.5px] tabular-nums">
                                    {qty}
                                  </Badge>
                                )}
                                {priceInfo.total !== null && priceInfo.total > 0 && (
                                  <Badge
                                    variant="soft"
                                    className="px-2 py-0 text-[10.5px] font-bold tabular-nums"
                                    title={
                                      priceInfo.source === 'catalog'
                                        ? 'محسوب تلقائيًا من دليل الأسعار'
                                        : 'سعر محدد للصنف'
                                    }
                                  >
                                    {priceInfo.total.toLocaleString('ar-EG')} {currency}
                                  </Badge>
                                )}
                                {item.priority === 'high' && !checked && (
                                  <Badge variant="destructive" className="gap-1 px-2 py-0 text-[10px]">
                                    <Zap className="size-3" />
                                    <span>ضروري</span>
                                  </Badge>
                                )}
                                {checked && item.boughtByUserId && (
                                  <Badge variant="soft" className="px-2 py-0 text-[10px]">
                                    {currentUserId && item.boughtByUserId === currentUserId
                                      ? 'اشتريته'
                                      : `اشتراه ${participantProfiles[item.boughtByUserId] || 'عضو مشارك'}`}
                                  </Badge>
                                )}
                              </div>
                              {(catLabel || item.notes) && (
                                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                  {[catLabel, item.notes].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>

                            <div
                              className="flex shrink-0 items-center gap-1"
                              onClick={e => e.stopPropagation()}
                            >
                              {receivable && canEditShopping && canEditInventory && (
                                <Button
                                  type="button"
                                  variant="soft"
                                  size="sm"
                                  onClick={() => setReceivingItem(item)}
                                  className="h-8.5 px-2.5 text-xs"
                                >
                                  <PackageCheck className="size-3.5" />
                                  <span>للخزين</span>
                                </Button>
                              )}
                              {canEditShopping && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteTarget(item)}
                                  aria-label={`حذف ${item.title}`}
                                  className="hidden size-8.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:inline-flex"
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setDetailsItemId(item.id)}
                                aria-label={`تفاصيل ${item.title}`}
                                className="size-8.5 text-muted-foreground"
                              >
                                <ChevronLeft className="size-4" />
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                </div>
              );
            })}
          </div>
        ) : (
          /* Bento Cards Grid View */
          <StaggerContainer
            key={`${activeTab}-${storeFilter}-${categoryFilter}-${priorityFilter}-${sortBy}-${safePage}-${showAll ? 'all' : 'paged'}`}
            className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
          >
            {paginatedItems.map(item => {
              const st = deriveShoppingState(item);
              const checked = item.isBought || st === 'stocked';
              const qty = formatShoppingQuantityBadge(item);
              const priceInfo = resolveShoppingItemPrice(item, catalogItems);
              const receivable = canReceiveShoppingItem(item);
              const storeMeta = getStoreMeta(item.storeContext);
              const catVisual = getCategoryVisual(item.category, item.title, item.storeContext);
              const catLabel = getCategoryDisplayLabel(item.category) || (catVisual.key !== 'default' ? catVisual.label : '');

              return (
                <StaggerItem key={item.id}>
                  <motion.article
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setDetailsItemId(item.id)}
                    className="group relative flex h-full flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-border bg-card p-3.5 text-card-foreground shadow-[var(--shadow-card)] transition-all hover:border-primary/35 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2">
                        <button
                          type="button"
                          disabled={busyId === item.id || !canEditShopping}
                          onClick={e => {
                            e.stopPropagation();
                            void handleToggleBought(item);
                          }}
                          aria-label={item.title}
                          className={cn(
                            'mt-1 grid size-7 shrink-0 place-items-center rounded-full border-2 transition-all active:scale-90 cursor-pointer',
                            checked
                              ? 'border-primary bg-primary text-primary-foreground'
                              : canEditShopping
                                ? 'border-input text-transparent hover:border-primary hover:bg-primary/10'
                                : 'cursor-not-allowed border-border text-transparent opacity-50'
                          )}
                        >
                          <Check className="size-3.5" strokeWidth={3} />
                        </button>
                        <CategoryIconTile
                          visual={catVisual}
                          size="sm"
                          title={catLabel || catVisual.label}
                          className={cn('mt-0.5', checked && 'opacity-55')}
                        />
                        <div className="min-w-0">
                          <h3
                            className={cn(
                              'truncate text-sm font-extrabold sm:text-[15px]',
                              checked
                                ? 'text-muted-foreground line-through'
                                : 'text-foreground group-hover:text-primary'
                            )}
                          >
                            {item.title}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1 [&_svg]:size-3">
                              {storeMeta.icon}
                              <span>{getStoreLabel(item.storeContext)}</span>
                            </span>
                            {catLabel && <span>· {catLabel}</span>}
                            {qty && (
                              <Badge variant="secondary" className="px-2 py-0 text-[10.5px] tabular-nums">
                                {qty}
                              </Badge>
                            )}
                            {priceInfo.total !== null && priceInfo.total > 0 && (
                              <Badge variant="soft" className="px-2 py-0 text-[10.5px] font-bold tabular-nums">
                                {priceInfo.total.toLocaleString('ar-EG')} {currency}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      {item.priority === 'high' && !checked && (
                        <Badge variant="destructive" className="shrink-0 gap-1 text-[10px]">
                          <Zap className="size-3" />
                          <span>ضروري</span>
                        </Badge>
                      )}
                    </div>

                    {item.notes && (
                      <p className="line-clamp-2 rounded-xl bg-muted/45 px-3 py-2 text-xs text-muted-foreground">
                        {item.notes}
                      </p>
                    )}

                    <div
                      className="flex items-center justify-between gap-2 border-t border-border/60 pt-2"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        {receivable && canEditShopping && canEditInventory ? (
                          <Button
                            type="button"
                            variant="soft"
                            size="sm"
                            onClick={() => setReceivingItem(item)}
                            className="h-8.5 px-3 text-xs"
                          >
                            <PackageCheck className="size-3.5" />
                            <span>إدخال للخزين</span>
                          </Button>
                        ) : (
                          <Badge variant={checked ? 'soft' : 'outline'} className="text-[10.5px]">
                            {checked ? 'تم الشراء' : 'مطلوب'}
                          </Badge>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        {canEditShopping && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`حذف ${item.title}`}
                            className="size-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDetailsItemId(item.id)}
                          aria-label={`تفاصيل ${item.title}`}
                          className="size-9 text-muted-foreground"
                        >
                          <ChevronLeft className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </motion.article>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        )}

        {/* ================= 5. PAGINATION BAR ================= */}
        {!loading && filteredItems.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5">
            {showAll ? (
              <>
                <span className="text-xs font-semibold text-muted-foreground">
                  يُعرض الآن كل الأصناف ({filteredItems.length})
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAll(false)}
                  className="h-8 text-xs"
                >
                  عرض على صفحات
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage(p => Math.max(1, p - 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ChevronRight className="size-3.5" />
                    <span>السابق</span>
                  </Button>
                  <span className="px-2 text-xs font-bold tabular-nums text-foreground">
                    {safePage} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage(p => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    <span>التالي</span>
                    <ChevronLeft className="size-3.5" />
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAll(true)}
                  className="h-8 text-xs font-bold text-primary"
                >
                  عرض الكل ({filteredItems.length})
                </Button>
              </>
            )}
          </div>
        )}

        {/* ================= 6. UNIFIED FILTER & SORT BOTTOM SHEET ================= */}
        <ResponsiveOverlay
          open={filtersOpen}
          kind="details"
          onOpenChange={setFiltersOpen}
          title="تصفية وترتيب المشتريات"
          description="اختر جهة الشراء أو الأولوية أو طريقة الترتيب"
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
                عرض النتائج ({filteredItems.length} صنف)
              </Button>
            </div>
          }
        >
          <div dir="rtl" className="flex flex-col gap-5" data-vaul-no-drag>
            {/* Store Context Grid */}
            <div className="flex flex-col gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                <Store className="size-3.5 text-primary" />
                <span>جهة الشراء</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={storeFilter === 'all'}
                  onClick={() => setStoreFilter('all')}
                  className={cn(
                    'flex min-h-12 items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                    storeFilter === 'all'
                      ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                      : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'grid size-8 shrink-0 place-items-center rounded-xl [&_svg]:size-4',
                        storeFilter === 'all'
                          ? 'bg-primary/15 text-primary'
                          : 'bg-card text-muted-foreground'
                      )}
                    >
                      <ShoppingBasket />
                    </span>
                    <span className="truncate text-xs font-bold">كل الجهات</span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums',
                      storeFilter === 'all'
                        ? 'bg-primary/15 text-primary'
                        : 'bg-card text-muted-foreground'
                    )}
                  >
                    {tabItems.length}
                  </span>
                </button>

                {allStores.filter(st => !prefs.hiddenStoreIds.includes(st.id) || (storeCounts.get(st.id) ?? 0) > 0).map(st => {
                  const active = storeFilter === st.id;
                  const count = storeCounts.get(st.id) ?? 0;
                  const meta = getStoreMeta(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStoreFilter(st.id)}
                      className={cn(
                        'flex min-h-12 items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                        active
                          ? 'border-primary/50 bg-primary/10 text-primary shadow-2xs'
                          : 'border-border bg-muted/35 text-foreground hover:border-primary/30'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-xl [&_svg]:size-4',
                            active
                              ? 'bg-primary/15 text-primary'
                              : 'bg-card text-muted-foreground'
                          )}
                        >
                          {meta.icon}
                        </span>
                        <span className="truncate text-xs font-bold">{st.label}</span>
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

            {/* Quick Categories Filter */}
            {categoryOptions.length > 0 && (
              <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                  <Tag className="size-3.5 text-secondary-accent" />
                  <span>التصنيفات السريعة</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={categoryFilter === 'all'}
                    onClick={() => setCategoryFilter('all')}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-bold transition-colors cursor-pointer',
                      categoryFilter === 'all'
                        ? 'border-secondary-accent/50 bg-secondary-accent/14 text-secondary-accent'
                        : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    الكل
                  </button>
                  {categoryOptions.map(([cat, count]) => {
                    const active = categoryFilter === cat;
                    const catVis = getCategoryVisual(cat);
                    const CatIcon = catVis.icon;
                    const label = getCategoryDisplayLabel(cat) || catVis.label;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategoryFilter(active ? 'all' : cat)}
                        className={cn(
                          'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? catVis.chipActiveClass
                            : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <CatIcon className={cn('size-3.5 shrink-0', !active && catVis.iconClass)} />
                        <span>{label}</span>
                        <span className="tabular-nums opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Priority Filter */}
            <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                <Flag className="size-3.5 text-warning" />
                <span>الأولوية</span>
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={priorityFilter === 'all'}
                  onClick={() => setPriorityFilter('all')}
                  className={cn(
                    'inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-bold transition-colors cursor-pointer',
                    priorityFilter === 'all'
                      ? 'border-warning/50 bg-warning/14 text-warning'
                      : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                  )}
                >
                  الكل
                </button>
                {PRIORITY_OPTIONS.map(opt => {
                  const active = priorityFilter === opt.value;
                  const prVis = SHOPPING_PRIORITY_ICONS[opt.value];
                  const PrIcon = prVis.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriorityFilter(opt.value)}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors cursor-pointer',
                        active
                          ? 'border-warning/50 bg-warning/14 text-warning'
                          : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <PrIcon className={cn('size-3.5 shrink-0', !active && prVis.colorClass)} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sort Options */}
            <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                <ArrowUpDown className="size-3.5 text-primary" />
                <span>ترتيب القائمة</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {SORT_OPTIONS.map(opt => {
                  const active = sortBy === opt.value;
                  const sortVis = SHOPPING_SORT_ICONS[opt.value];
                  const SortIcon = sortVis.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSortBy(opt.value)}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors cursor-pointer',
                        active
                          ? 'border-primary/50 bg-primary/14 text-primary'
                          : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <SortIcon
                        className={cn('size-3.5 shrink-0', active ? 'text-primary' : sortVis.colorClass)}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ResponsiveOverlay>

        {/* ================= 7. ADD SHOPPING ITEM BOTTOM SHEET ================= */}
        <ResponsiveOverlay
          open={addSheetOpen}
          kind="form"
          onOpenChange={next => {
            if (!next && busyId !== 'sheet-add') {
              if (draftTitle.trim() || draftQty.trim() || draftNotes.trim()) {
                setAddSheetDiscardOpen(true);
              } else {
                setAddSheetOpen(false);
              }
            }
          }}
          title="إضافة صنف للمشتريات"
          description="أضف الاسم والكمية والجهة والأولوية بسرعة."
          icon={
            <IconBadge tone="primary" size="md">
              <Plus />
            </IconBadge>
          }
          desktopClassName="max-w-lg"
          footer={
            <div dir="rtl" className="flex w-full items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busyId === 'sheet-add'}
                onClick={() => {
                  if (draftTitle.trim() || draftQty.trim() || draftNotes.trim()) {
                    setAddSheetDiscardOpen(true);
                  } else {
                    setAddSheetOpen(false);
                  }
                }}
                className="h-11"
              >
                إلغاء
              </Button>
              <Button
                type="submit"
                form="shopping-add-sheet-form"
                disabled={!draftTitle.trim() || busyId === 'sheet-add'}
                className="h-11 flex-1"
              >
                <Check className="size-4" />
                <span>{busyId === 'sheet-add' ? 'جارٍ الإضافة…' : 'إضافة للقائمة'}</span>
              </Button>
            </div>
          }
        >
          <form
            id="shopping-add-sheet-form"
            onSubmit={e => void handleAddSheetSubmit(e)}
            className="flex flex-col gap-4 [&>*]:shrink-0"
            data-vaul-no-drag
          >
            <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
              <span>اسم الصنف *</span>
              <Input
                autoFocus
                required
                maxLength={160}
                value={draftTitle}
                onChange={e => setDraftTitle(e.target.value)}
                placeholder="مثال: طماطم، لبن، جبنة شيدر…"
              />
            </label>

            {draftCatalogSuggestions.length > 0 && !matchedDraftCatalog && (
              <div className="flex flex-wrap items-center gap-1.5 -mt-2">
                {draftCatalogSuggestions.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setDraftTitle(cat.name);
                      if (cat.defaultUnit && !draftUnit.trim()) setDraftUnit(cat.defaultUnit);
                      if (cat.category && draftCategory === 'general') setDraftCategory(cat.category);
                      if (cat.estimatedUnitPrice !== null && !draftPrice.trim()) {
                        const qty = draftQty.trim() ? numericInput(draftQty) : 1;
                        const total = Math.round(cat.estimatedUnitPrice * (qty ?? 1) * 100) / 100;
                        setDraftPrice(String(total));
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/8 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/15 cursor-pointer"
                  >
                    <span>{cat.name}</span>
                    {cat.estimatedUnitPrice !== null && cat.estimatedUnitPrice > 0 && (
                      <span className="opacity-80 tabular-nums">
                        ({cat.estimatedUnitPrice} {currency}
                        {cat.defaultUnit ? `/${cat.defaultUnit}` : ''})
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-1.5 rounded-2xl border border-border/75 bg-muted/25 p-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="shopping-draft-price"
                  className="text-xs font-bold text-foreground"
                >
                  السعر التقديري / الفعلي ({currency}) — اختياري
                </label>
                {matchedDraftCatalog?.estimatedUnitPrice !== null &&
                  matchedDraftCatalog?.estimatedUnitPrice !== undefined && (
                    <span className="text-[11px] font-bold text-primary tabular-nums">
                      سعر الدليل: {matchedDraftCatalog.estimatedUnitPrice} {currency}
                      {matchedDraftCatalog.defaultUnit ? `/${matchedDraftCatalog.defaultUnit}` : ''}
                    </span>
                  )}
              </div>
              <Input
                id="shopping-draft-price"
                inputMode="decimal"
                value={draftPrice}
                onChange={e => setDraftPrice(e.target.value)}
                placeholder={
                  matchedDraftCatalog?.estimatedUnitPrice
                    ? `يُحسب تلقائيًا من الدليل (${matchedDraftCatalog.estimatedUnitPrice} ${currency})`
                    : `مثال: 120`
                }
              />
              {!isViewingShared && draftPrice.trim() && (
                <label className="mt-1 inline-flex items-center gap-2 text-[11.5px] font-semibold text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftSaveCatalogPrice}
                    onChange={e => setDraftSaveCatalogPrice(e.target.checked)}
                    className="size-4 rounded border-border accent-primary"
                  />
                  <span>حفظ سعر الوحدة في دليل الأصناف للمرات القادمة</span>
                </label>
              )}
            </div>

            {(() => {
              const hasCatPrio = draftCategory !== 'general' || draftPriority !== 'medium';
              const hasNotes = Boolean(draftNotes.trim());
              const showCatPrio = hasCatPrio || addFocus.activeSection === 'cat-prio';
              const showNotes = hasNotes || addFocus.activeSection === 'notes';
              const selectedStore = visibleStores.find(st => st.id === draftStore);
              const selectedCat = visibleCategories.find(c => c.id === draftCategory);
              const selectedPrio = PRIORITY_OPTIONS.find(p => p.value === draftPriority);

              return (
                <>
                  <HomeFocusSection
                    title="الكمية والوحدة"
                    icon={<PackagePlus />}
                    open={addFocus.isOpen('qty')}
                    onOpen={() => addFocus.openSection('qty')}
                    onDone={() => addFocus.closeSection('qty')}
                    onClear={draftQty.trim() ? () => setDraftQty('') : undefined}
                    emptySummary="بدون كمية"
                    summary={
                      draftQty.trim() ? (
                        <HomeSummaryPill tone="primary">
                          {draftQty.trim()} {draftUnit.trim()}
                        </HomeSummaryPill>
                      ) : undefined
                    }
                  >
                    <QuantityUnitField
                      label="الكمية والوحدة"
                      itemName={draftTitle}
                      allowEmpty
                      emptyLabel="بدون كمية"
                      quantity={draftQty}
                      unit={draftUnit}
                      onQuantityChange={setDraftQty}
                      onUnitChange={setDraftUnit}
                      placeholder="مثال: 2"
                    />
                  </HomeFocusSection>

                  <HomeFocusSection
                    title="جهة الشراء"
                    icon={<Store />}
                    open={addFocus.isOpen('store')}
                    onOpen={() => addFocus.openSection('store')}
                    onDone={() => addFocus.closeSection('store')}
                    summary={
                      <HomeSummaryPill>
                        {selectedStore?.label ?? draftStore}
                      </HomeSummaryPill>
                    }
                  >
                    <CreatableChipPicker
                      options={visibleStores.map(st => {
                        const meta = getStoreMeta(st.id);
                        return {
                          value: st.id,
                          label: st.label,
                          icon: st.isBuiltIn ? meta.icon : <span>{st.icon}</span>,
                        };
                      })}
                      value={draftStore}
                      onChange={next => {
                        if (typeof next === 'string') setDraftStore(next);
                      }}
                      onCreateNew={raw => {
                        const created = addCustomStore(raw, '📍');
                        return created?.id ?? null;
                      }}
                      createLabel="جهة جديدة"
                      createPlaceholder="مثال: الجزار، العطار، الفرن…"
                    />
                  </HomeFocusSection>

                  {showCatPrio && (
                    <HomeFocusSection
                      title="التصنيف والأولوية"
                      icon={<Tag />}
                      open={addFocus.isOpen('cat-prio')}
                      onOpen={() => addFocus.openSection('cat-prio')}
                      onDone={() => addFocus.closeSection('cat-prio')}
                      onClear={() => {
                        setDraftCategory('general');
                        setDraftPriority('medium');
                      }}
                      isEmptyOptional={!hasCatPrio}
                      summary={
                        <>
                          {draftCategory !== 'general' && (
                            <HomeSummaryPill tone="primary">
                              {selectedCat?.label ?? draftCategory}
                            </HomeSummaryPill>
                          )}
                          {draftPriority !== 'medium' && (
                            <HomeSummaryPill
                              tone={draftPriority === 'high' ? 'danger' : 'neutral'}
                            >
                              {selectedPrio?.label ?? draftPriority}
                            </HomeSummaryPill>
                          )}
                        </>
                      }
                    >
                      <div className="flex flex-col gap-2">
                        <HomeFieldLabel>التصنيف</HomeFieldLabel>
                        <CreatableChipPicker
                          options={visibleCategories.map(cat => {
                            const vis = getCategoryVisual(cat.id);
                            const CatIcon = vis.icon;
                            return {
                              value: cat.id,
                              label: cat.label,
                              icon: <CatIcon className={cn('size-3.5 shrink-0', draftCategory !== cat.id && vis.iconClass)} />,
                              activeClass: vis.chipActiveClass,
                            };
                          })}
                          value={draftCategory}
                          onChange={next => {
                            if (typeof next === 'string') setDraftCategory(next);
                          }}
                          onCreateNew={raw => {
                            const created = addCustomCategory(raw);
                            return created?.id ?? null;
                          }}
                          createLabel="تصنيف جديد"
                          createPlaceholder="مثال: قهوة، احتياجات أطفال…"
                        />
                      </div>

                      <HomeSegmentedControl
                        label="الأولوية"
                        value={draftPriority}
                        onChange={setDraftPriority}
                        options={PRIORITY_OPTIONS.map(opt => {
                          const prVis = SHOPPING_PRIORITY_ICONS[opt.value];
                          const PrIcon = prVis.icon;
                          return {
                            value: opt.value,
                            label: opt.label,
                            icon: <PrIcon />,
                            tone: opt.value === 'high' ? 'danger' : opt.value === 'medium' ? 'warning' : 'primary',
                          };
                        })}
                      />
                    </HomeFocusSection>
                  )}

                  {showNotes && (
                    <HomeFocusSection
                      title="ملاحظات"
                      icon={<StickyNote />}
                      open={addFocus.isOpen('notes')}
                      onOpen={() => addFocus.openSection('notes')}
                      onDone={() => addFocus.closeSection('notes')}
                      onClear={() => setDraftNotes('')}
                      isEmptyOptional={!hasNotes}
                      summary={
                        <HomeSummaryPill className="max-w-[220px]">
                          {draftNotes.trim()}
                        </HomeSummaryPill>
                      }
                    >
                      <Textarea
                        rows={2}
                        maxLength={2000}
                        value={draftNotes}
                        onChange={e => setDraftNotes(e.target.value)}
                        placeholder="ماركة مفضلة أو تفاصيل إضافية…"
                      />
                    </HomeFocusSection>
                  )}

                  <HomeSectionLauncher
                    title="إضافة تفاصيل للصنف:"
                    items={[
                      ...(!showCatPrio
                        ? [{ key: 'cat-prio', label: 'التصنيف والأولوية', onOpen: () => addFocus.openSection('cat-prio') }]
                        : []),
                      ...(!showNotes
                        ? [{ key: 'notes', label: 'ملاحظات', onOpen: () => addFocus.openSection('notes') }]
                        : []),
                    ]}
                  />
                </>
              );
            })()}
          </form>
        </ResponsiveOverlay>

        {/* ================= 8. ITEM DETAILS / EDIT DRAWER ================= */}
        <ResponsiveOverlay
          open={Boolean(detailsItem)}
          kind={isEditingDetails ? 'form' : 'details'}
          onOpenChange={next => {
            if (!next) {
              setIsEditingDetails(false);
              setDetailsItemId(null);
            }
          }}
          desktopVariant="side"
          title={isEditingDetails ? 'تعديل صنف المشتريات' : (detailsItem?.title ?? '')}
          description={
            isEditingDetails
              ? 'عدّل البيانات والكمية والسعر وسيتم التحديث فورًا'
              : detailsItem
                ? resolveStoreLabel(detailsItem.storeContext)
                : undefined
          }
          icon={
            detailsItem ? (
              <CategoryIconTile
                visual={getCategoryVisual(
                  detailsItem.category,
                  detailsItem.title,
                  detailsItem.storeContext
                )}
                size="md"
              />
            ) : undefined
          }
          footer={
            detailsItem && canEditShopping ? (
              isEditingDetails ? (
                <div dir="rtl" className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsEditingDetails(false)}
                    className="h-10 px-4"
                  >
                    إلغاء
                  </Button>
                  <Button
                    type="submit"
                    form="shopping-edit-details-form"
                    disabled={!editTitle.trim() || busyId === detailsItem.id}
                    className="h-10 flex-1"
                  >
                    <Check className="size-4" />
                    <span>{busyId === detailsItem.id ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}</span>
                  </Button>
                </div>
              ) : (
                <div dir="rtl" className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={busyId === detailsItem.id}
                    onClick={() => void handleToggleBought(detailsItem)}
                    className="h-10 flex-1"
                  >
                    <Check className="size-4" />
                    <span>
                      {detailsItem.isBought || deriveShoppingState(detailsItem) === 'stocked'
                        ? 'إعادة للمطلوب'
                        : 'تحديد كمُشترى'}
                    </span>
                  </Button>
                  {canReceiveShoppingItem(detailsItem) && canEditInventory && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const target = detailsItem;
                        setIsEditingDetails(false);
                        setDetailsItemId(null);
                        setReceivingItem(target);
                      }}
                      className="h-10"
                    >
                      <PackageCheck className="size-4 text-primary" />
                      <span>للخزين</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => startEditingDetails(detailsItem)}
                    aria-label="تعديل الصنف"
                    title="تعديل الصنف"
                    className="size-10"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setDeleteTarget(detailsItem)}
                    aria-label="حذف الصنف"
                    className="size-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              )
            ) : undefined
          }
        >
          {detailsItem &&
            (isEditingDetails ? (
              <form
                id="shopping-edit-details-form"
                dir="rtl"
                onSubmit={e => void handleSaveDetailsEdit(e)}
                className="flex flex-col gap-3.5"
                data-vaul-no-drag
              >
                <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                  <span>اسم الصنف *</span>
                  <Input
                    required
                    maxLength={160}
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                  />
                </label>

                <QuantityUnitField
                  label="الكمية والوحدة"
                  itemName={editTitle}
                  allowEmpty
                  emptyLabel="بدون كمية"
                  quantity={editQty}
                  unit={editUnit}
                  onQuantityChange={setEditQty}
                  onUnitChange={setEditUnit}
                  placeholder="مثال: 2"
                />

                <div className="flex flex-col gap-1.5 rounded-2xl border border-border/75 bg-muted/25 p-3">
                  <label htmlFor="shopping-edit-price" className="text-xs font-bold text-foreground">
                    السعر ({currency})
                  </label>
                  <Input
                    id="shopping-edit-price"
                    inputMode="decimal"
                    value={editPrice}
                    onChange={e => setEditPrice(e.target.value)}
                    placeholder="اتركه فارغًا لحسابه من الدليل أو بدون سعر"
                  />
                  {!isViewingShared && editPrice.trim() && (
                    <label className="mt-1 inline-flex items-center gap-2 text-[11.5px] font-semibold text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editSaveCatalogPrice}
                        onChange={e => setEditSaveCatalogPrice(e.target.checked)}
                        className="size-4 rounded border-border accent-primary"
                      />
                      <span>تحديث سعر الوحدة في دليل الأصناف</span>
                    </label>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <HomeFieldLabel>جهة الشراء</HomeFieldLabel>
                  <CreatableChipPicker
                    options={visibleStores.map(st => {
                      const meta = getStoreMeta(st.id);
                      return {
                        value: st.id,
                        label: st.label,
                        icon: <span className="[&_svg]:size-3.5">{meta.icon}</span>,
                      };
                    })}
                    value={editStore}
                    onChange={next => {
                      if (typeof next === 'string') setEditStore(next);
                    }}
                    onCreateNew={raw => {
                      const created = addCustomStore(raw, '📍');
                      return created?.id ?? null;
                    }}
                    createLabel="جهة جديدة"
                    createPlaceholder="مثال: الجزار، العطار…"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <HomeFieldLabel>التصنيف</HomeFieldLabel>
                  <CreatableChipPicker
                    options={visibleCategories.map(cat => {
                      const vis = getCategoryVisual(cat.id);
                      const CatIcon = vis.icon;
                      return {
                        value: cat.id,
                        label: cat.label,
                        icon: (
                          <CatIcon
                            className={cn(
                              'size-3.5 shrink-0',
                              editCategory !== cat.id && vis.iconClass
                            )}
                          />
                        ),
                        activeClass: vis.chipActiveClass,
                      };
                    })}
                    value={editCategory}
                    onChange={next => {
                      if (typeof next === 'string') setEditCategory(next);
                    }}
                    onCreateNew={raw => {
                      const created = addCustomCategory(raw);
                      return created?.id ?? null;
                    }}
                    createLabel="تصنيف جديد"
                    createPlaceholder="مثال: قهوة، أطفال…"
                  />
                </div>

                <HomeSegmentedControl
                  label="الأولوية"
                  value={editPriority}
                  onChange={setEditPriority}
                  options={PRIORITY_OPTIONS.map(opt => {
                    const prVis = SHOPPING_PRIORITY_ICONS[opt.value];
                    const PrIcon = prVis.icon;
                    return {
                      value: opt.value,
                      label: opt.label,
                      icon: <PrIcon />,
                      tone:
                        opt.value === 'high'
                          ? 'danger'
                          : opt.value === 'medium'
                            ? 'warning'
                            : 'primary',
                    };
                  })}
                />

                <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                  <span>ملاحظات</span>
                  <Textarea
                    rows={2}
                    maxLength={2000}
                    value={editNotes}
                    onChange={e => setEditNotes(e.target.value)}
                    placeholder="ماركة مفضلة أو تفاصيل إضافية…"
                  />
                </label>
              </form>
            ) : (() => {
              const st = deriveShoppingState(detailsItem);
              const qty = formatShoppingQuantityBadge(detailsItem);
              const priceInfo = resolveShoppingItemPrice(detailsItem, catalogItems);
              const prLabel =
                PRIORITY_OPTIONS.find(p => p.value === detailsItem.priority)?.label ?? 'عادي';
              return (
                <div dir="rtl" className="flex flex-col gap-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={detailsItem.isBought || st === 'stocked' ? 'soft' : 'outline'}>
                      {st === 'stocked'
                        ? 'تم التخزين'
                        : detailsItem.isBought
                          ? 'تم الشراء (بانتظار التخزين)'
                          : 'مطلوب للشراء'}
                    </Badge>
                    {detailsItem.priority === 'high' && (
                      <Badge variant="destructive" className="gap-1">
                        <Zap className="size-3" />
                        <span>ضروري</span>
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                      <span className="block text-[11px] font-semibold text-muted-foreground">
                        الكمية
                      </span>
                      <strong className="mt-0.5 block text-sm font-bold text-foreground">
                        {qty || '—'}
                      </strong>
                    </div>
                    <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                      <span className="block text-[11px] font-semibold text-muted-foreground">
                        السعر التقديري
                      </span>
                      <strong className="mt-0.5 block text-sm font-bold tabular-nums text-foreground">
                        {priceInfo.total !== null && priceInfo.total > 0
                          ? `${priceInfo.total.toLocaleString('ar-EG')} ${currency}`
                          : '—'}
                      </strong>
                      {priceInfo.source === 'catalog' && priceInfo.unitPrice !== null && (
                        <span className="text-[10px] font-semibold text-primary">
                          من دليل الأسعار ({priceInfo.unitPrice} {currency}/وحدة)
                        </span>
                      )}
                    </div>
                    <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                      <span className="block text-[11px] font-semibold text-muted-foreground">
                        جهة الشراء
                      </span>
                      <strong className="mt-0.5 block text-sm font-bold text-foreground">
                        {resolveStoreLabel(detailsItem.storeContext)}
                      </strong>
                    </div>
                    <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                      <span className="block text-[11px] font-semibold text-muted-foreground">
                        الأولوية
                      </span>
                      <strong className="mt-0.5 block text-sm font-bold text-foreground">
                        {prLabel}
                      </strong>
                    </div>
                    <div className="col-span-2 rounded-2xl border border-border/70 bg-muted/35 p-3">
                      <span className="block text-[11px] font-semibold text-muted-foreground">
                        حالة التخزين
                      </span>
                      <strong className="mt-0.5 block text-sm font-bold tabular-nums text-foreground">
                        {detailsItem.quantityStocked > 0
                          ? `تم إدخال ${detailsItem.quantityStocked} ${detailsItem.unit}`
                          : 'لم يُخزَّن بعد'}
                      </strong>
                    </div>
                  </div>

                  {detailsItem.boughtByUserId && (
                    <div className="rounded-2xl border border-primary/20 bg-primary/8 px-3.5 py-2.5 text-xs font-semibold text-primary">
                      {currentUserId && detailsItem.boughtByUserId === currentUserId
                        ? 'تم شراؤه بواسطتك'
                        : `اشتراه ${participantProfiles[detailsItem.boughtByUserId] || 'عضو مشارك'}`}
                    </div>
                  )}

                  {detailsItem.notes && (
                    <div className="rounded-2xl border border-warning/25 bg-warning/10 p-3 text-xs leading-relaxed text-foreground">
                      {detailsItem.notes}
                    </div>
                  )}
                </div>
              );
            })())}
        </ResponsiveOverlay>

        {/* Discard Confirmation for Add Item Sheet */}
        <ConfirmOverlay
          open={addSheetDiscardOpen}
          title="تغييرات غير محفوظة"
          description="لديك بيانات لم تُضف إلى قائمة المشتريات بعد. هل تريد تجاهلها وإغلاق النافذة؟"
          confirmLabel="تجاهل وإغلاق"
          cancelLabel="متابعة الإضافة"
          tone="warning"
          onCancel={() => setAddSheetDiscardOpen(false)}
          onConfirm={() => {
            setAddSheetDiscardOpen(false);
            setDraftTitle('');
            setDraftQty('');
            setDraftUnit('');
            setDraftNotes('');
            setDraftCategory('general');
            setDraftPriority('medium');
            addFocus.resetFocus(null);
            setAddSheetOpen(false);
          }}
        />

        {/* Delete Confirmation */}
        <ConfirmOverlay
          open={Boolean(deleteTarget)}
          title={deleteTarget ? `حذف «${deleteTarget.title}»؟` : 'حذف الصنف'}
          description="سيُحذف الصنف نهائيًا من قائمة المشتريات."
          confirmLabel="حذف نهائيًا"
          cancelLabel="تراجع"
          tone="danger"
          destructive
          busy={Boolean(busyId)}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget) void handleDelete(deleteTarget);
          }}
        />

        {receivingItem && (
          <ShoppingReceiveModal
            item={receivingItem}
            inventoryItems={inventoryItems}
            initialEstimatedCost={resolveShoppingItemPrice(receivingItem, catalogItems).total}
            onClose={() => setReceivingItem(null)}
            onSuccess={msg => toast.success(msg)}
          />
        )}

        <HouseholdPriceCatalogDrawer
          open={catalogOpen}
          onOpenChange={setCatalogOpen}
          catalogItems={catalogItems}
          currency={currency}
          canEdit={canEditShopping && !isViewingShared}
          onQuickAddToShopping={catItem => {
            void createShoppingItem({
              rawTitle: catItem.name,
              qtyNumber: 1,
              unit: catItem.defaultUnit || '',
              store: storeFilter !== 'all' ? storeFilter : 'supermarket',
              category: catItem.category || 'general',
              priority: 'medium',
              householdItemId: catItem.id,
            });
          }}
        />
      </section>
    </SharedSectionGate>
  );
};
