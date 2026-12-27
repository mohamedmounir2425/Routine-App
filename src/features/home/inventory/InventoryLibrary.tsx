import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Archive,
  ArrowUpDown,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Ellipsis,
  Flame,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  Package,
  PackageCheck,
  PackagePlus,
  PackageX,
  Pencil,
  Plus,
  Refrigerator,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Table2,
  Tag,
  Trash2,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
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
import {
  emptyInventory,
  INVENTORY_LOCATIONS,
  inventoryFlags,
  numericInput,
  type InventoryItem,
} from './inventoryModel';
import {
  summarizeHouseholdCatalog,
  type HouseholdItem,
} from './householdItemModel';
import { normalizeFoodText } from '../recipes/recipeModel';
import { deleteInventory, saveInventoryBatch } from './inventoryRepository';
import {
  formatInventoryQuantity,
  inventoryNeedsAttention,
  matchesInventorySearch,
  sortInventory,
  type InventorySort,
} from './inventoryPresentation';
import { InventoryStatus } from './InventoryItemUI';
import {
  CategoryIconTile,
  getCategoryVisual,
  INVENTORY_SORT_ICONS,
} from '../components/HomeCategoryVisuals';
import { HybridQuantityStepper } from './HybridQuantityStepper';
import { InventoryDialog } from './InventoryDialog';
import { InventoryBulkDialog } from './InventoryBulkDialog';
import { KitchenBackupModal } from './KitchenBackupModal';
import { PantryReview } from './PantryReview';
import {
  deriveShoppingState,
  emptyShoppingDraft,
  normalizeShoppingKey,
} from '../shopping/shoppingModel';
import {
  addShortagesFromInventoryToShopping,
  saveShoppingItem,
} from '../shopping/shoppingRepository';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';
import './inventory.css';

type StatusFilter = 'all' | 'available' | 'expiring' | 'shortage' | 'useFirst';
type ViewMode = 'cards' | 'list';

const VIEW_STORAGE_KEY = 'lifeos_inventory_view_v1';
const PAGE_SIZE = 24;

const SORT_OPTIONS: Array<{ value: InventorySort; label: string }> = [
  { value: 'attention', label: 'الأهم أولاً' },
  { value: 'expiry', label: 'الأقرب انتهاءً' },
  { value: 'name', label: 'الأبجدي (أ-ي)' },
  { value: 'quantity', label: 'الأقل كمية' },
  { value: 'recent', label: 'الأحدث تحديثاً' },
];

function parseQuickInventory(raw: string): {
  name: string;
  quantity: number | null;
  unit: string;
} {
  const s = raw.trim();
  const numPattern = '([0-9٠-٩۰-۹]+(?:[.,٫][0-9٠-٩۰-۹]+)?)';
  let m = s.match(new RegExp(`^${numPattern}\\s+(\\S+)\\s+(.+)$`));
  if (m) {
    try {
      return { name: m[3].trim(), quantity: numericInput(m[1]), unit: m[2].trim() };
    } catch {
      /* fallback */
    }
  }
  m = s.match(new RegExp(`^(.+?)\\s+${numPattern}\\s+(\\S+)$`));
  if (m) {
    try {
      return { name: m[1].trim(), quantity: numericInput(m[2]), unit: m[3].trim() };
    } catch {
      /* fallback */
    }
  }
  return { name: s, quantity: null, unit: '' };
}

function getEdgeColor(item: InventoryItem, today: string): string {
  const f = inventoryFlags(item, today);
  if (f.expired || f.out) return 'bg-destructive';
  if (f.expiring || f.low || f.useFirst) return 'bg-warning';
  if (item.quantity === null && item.state === 'unknown') return 'bg-border';
  return 'bg-primary';
}

function getLocationMeta(location: string): {
  icon: ReactNode;
  tone: 'primary' | 'secondary' | 'muted' | 'warning';
} {
  if (location.includes('ثلاجة')) {
    return { icon: <Refrigerator />, tone: 'secondary' };
  }
  if (location.includes('فريزر') || location.includes('مجمد')) {
    return { icon: <Snowflake />, tone: 'secondary' };
  }
  if (location.includes('مطبخ') || location.includes('توابل')) {
    return { icon: <Utensils />, tone: 'warning' };
  }
  if (location.includes('منظف')) {
    return { icon: <Sparkles />, tone: 'primary' };
  }
  return { icon: <Package />, tone: 'primary' };
}

function InventorySkeleton() {
  return (
    <div className="flex flex-col gap-3.5" aria-busy="true" aria-label="جارٍ تحميل خزين البيت">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map(i => (
          <Card key={i} className="flex flex-col gap-2 p-3">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-6 w-10" />
          </Card>
        ))}
      </div>
      <div className="flex items-center gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4].map(i => (
          <Skeleton key={i} className="h-9 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map(i => (
          <Card key={i} className="flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-xl" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="flex items-center justify-between pt-1">
              <Skeleton className="h-9 w-28 rounded-xl" />
              <Skeleton className="size-9 rounded-xl" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function PantryEmptyIllustration() {
  return (
    <div className="relative mx-auto flex size-24 items-center justify-center">
      <div className="absolute inset-0 rounded-3xl bg-primary/10 blur-xl" />
      <svg
        viewBox="0 0 96 96"
        fill="none"
        className="relative size-22 text-primary"
        aria-hidden="true"
      >
        <rect
          x="14"
          y="16"
          width="68"
          height="64"
          rx="16"
          className="fill-card stroke-border"
          strokeWidth="2"
        />
        <line
          x1="22"
          y1="48"
          x2="74"
          y2="48"
          className="stroke-border"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect
          x="26"
          y="26"
          width="14"
          height="18"
          rx="4"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <rect
          x="45"
          y="30"
          width="12"
          height="14"
          rx="3.5"
          className="fill-secondary-accent/20 stroke-secondary-accent"
          strokeWidth="1.75"
        />
        <circle
          cx="66"
          cy="37"
          r="6"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <rect
          x="28"
          y="56"
          width="20"
          height="14"
          rx="4"
          className="fill-secondary-accent/15 stroke-secondary-accent"
          strokeWidth="1.75"
        />
        <rect
          x="54"
          y="54"
          width="14"
          height="16"
          rx="4"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.75"
        />
      </svg>
    </div>
  );
}

export function InventoryLibrary() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    currentActorName,
    sectionPermission,
    resolveUserName,
    mutateSharedRow,
    adjustSharedInventoryDelta,
  } = useSharedHome();
  const actorName = currentActorName;
  const canEditShopping = !isViewingShared || sectionPermission('shopping') === 'edit';

  const [localItems, setLocalItems] = useState<InventoryItem[]>([]);
  const [localCatalog, setLocalCatalog] = useState<HouseholdItem[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const lastUrlQRef = useRef<string | null>(params.get('q'));
  const [place, setPlace] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    params.get('filter') ? 'shortage' : 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<InventorySort>('attention');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const [drawerItemId, setDrawerItemId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [selection, setSelection] = useState<InventoryItem | 'new' | null>(() =>
    params.get('new') === '1' ? 'new' : null
  );
  const [review, setReview] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [quickDraft, setQuickDraft] = useState('');
  const [showMobileQuickAdd, setShowMobileQuickAdd] = useState(false);
  const [busy, setBusy] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const today = getLocalDateString();

  // Persist user's preferred view mode (cards vs compact list)
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
    } catch {
      /* ignore */
    }
  }, [viewMode]);

  // Sync URL query params only when ?q= externally changes (never clobber active typing)
  useEffect(() => {
    if (params.get('new') === '1') {
      setSelection('new');
      setParams(
        curr => {
          const next = new URLSearchParams(curr);
          next.delete('new');
          return next;
        },
        { replace: true }
      );
    }
    const qParam = params.get('q');
    if (qParam !== lastUrlQRef.current) {
      lastUrlQRef.current = qParam;
      setQuery(qParam ?? '');
    }
    if (params.get('filter')) setStatusFilter('shortage');
  }, [params, setParams]);

  // Reset pagination whenever filters/search/sort change
  useEffect(() => {
    setPage(1);
    setShowAll(false);
  }, [query, place, statusFilter, categoryFilter, sortBy]);

  useEffect(() => {
    const sub = liveQuery(async () => ({
      items: await db.inventoryItems.toArray(),
      catalog: await db.householdItems.toArray(),
    })).subscribe({
      next: data => {
        setLocalItems(data.items);
        setLocalCatalog(data.catalog);
        setLocalLoading(false);
      },
      error: () => {
        toast.error('تعذر تحميل خزين البيت.');
        setLocalLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, []);

  const items = useMemo(
    () => (isViewingShared ? (sharedData?.inventoryItems ?? []) : localItems),
    [isViewingShared, sharedData?.inventoryItems, localItems]
  );
  const catalog = useMemo(
    () => (isViewingShared ? (sharedData?.householdItems ?? []) : localCatalog),
    [isViewingShared, sharedData?.householdItems, localCatalog]
  );
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;
  const canEditInventory =
    !isViewingShared || sharedData?.permissions.kitchen_inventory === 'edit';

  const catalogOverview = useMemo(
    () => summarizeHouseholdCatalog(catalog, items, today),
    [catalog, items, today]
  );

  const summaryByItemId = useMemo(() => {
    const map = new Map<string, (typeof catalogOverview.summaries)[number]>();
    for (const s of catalogOverview.summaries) {
      map.set(s.item.id, s);
      map.set(`name:${s.item.normalizedName}`, s);
    }
    return map;
  }, [catalogOverview]);

  const places = useMemo(() => {
    const used = new Set(items.map(i => i.location).filter(Boolean));
    return [...new Set([...INVENTORY_LOCATIONS.filter(l => used.has(l)), ...used])];
  }, [items]);

  const placeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const key = item.location || '';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  const placeItems = useMemo(
    () => items.filter(i => place === 'all' || i.location === place),
    [items, place]
  );

  // Dynamic category counts scoped to active storage place
  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of placeItems) {
      const cat = item.category.trim();
      if (!cat) continue;
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'));
  }, [placeItems]);

  // Interactive 3-KPI counts scoped to active place
  const kpiCounts = useMemo(() => {
    let available = 0;
    let expiring = 0;
    let shortage = 0;
    let useFirst = 0;
    for (const item of placeItems) {
      const f = inventoryFlags(item, today);
      if (f.expired || f.expiring) expiring += 1;
      if (f.out || f.low || f.useFirst) shortage += 1;
      if (f.useFirst) useFirst += 1;
      if (!inventoryNeedsAttention(f)) available += 1;
    }
    return { available, expiring, shortage, useFirst };
  }, [placeItems, today]);

  const totalShortagesCount = useMemo(
    () =>
      Math.max(
        catalogOverview.lowOrOutCount,
        items.filter(i => {
          const f = inventoryFlags(i, today);
          return f.low || f.out;
        }).length
      ),
    [catalogOverview.lowOrOutCount, items, today]
  );

  const visible = useMemo(() => {
    const filtered = placeItems.filter(item => {
      if (!matchesInventorySearch(item, query, 'all')) return false;
      if (categoryFilter !== 'all' && item.category.trim() !== categoryFilter) return false;
      if (statusFilter !== 'all') {
        const f = inventoryFlags(item, today);
        if (statusFilter === 'available' && inventoryNeedsAttention(f)) return false;
        if (statusFilter === 'expiring' && !(f.expired || f.expiring)) return false;
        if (statusFilter === 'shortage' && !(f.out || f.low || f.useFirst)) return false;
        if (statusFilter === 'useFirst' && !f.useFirst) return false;
      }
      return true;
    });
    return sortInventory(filtered, sortBy, today, 'asc');
  }, [placeItems, query, categoryFilter, statusFilter, sortBy, today]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    if (showAll || visible.length <= PAGE_SIZE) return visible;
    const start = (safePage - 1) * PAGE_SIZE;
    return visible.slice(start, start + PAGE_SIZE);
  }, [visible, safePage, showAll]);

  const rangeStart = visible.length === 0 ? 0 : showAll ? 1 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = showAll
    ? visible.length
    : Math.min(safePage * PAGE_SIZE, visible.length);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    place !== 'all' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    sortBy !== 'attention';

  const clearSheetFilters = () => {
    setPlace('all');
    setCategoryFilter('all');
    setSortBy('attention');
    if (statusFilter === 'useFirst') setStatusFilter('all');
  };

  const clearAllFilters = () => {
    setQuery('');
    setPlace('all');
    setStatusFilter('all');
    setCategoryFilter('all');
    setSortBy('attention');
    lastUrlQRef.current = null;
    if (params.get('q') || params.get('filter')) {
      setParams(
        curr => {
          const next = new URLSearchParams(curr);
          next.delete('q');
          next.delete('filter');
          return next;
        },
        { replace: true }
      );
    }
  };

  const handleSearchChange = (val: string) => {
    setQuery(val);
    const nextParam = val ? val : null;
    lastUrlQRef.current = nextParam;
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

  const sheetFilterCount =
    (place !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (statusFilter === 'useFirst' ? 1 : 0) +
    (sortBy !== 'attention' ? 1 : 0);

  // Publish live filter count to HomeSpace floating search pill & handle open-filters event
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

  const drawerItem = useMemo(
    () => (drawerItemId ? items.find(i => i.id === drawerItemId) ?? null : null),
    [drawerItemId, items]
  );

  const run = async (callback: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await callback();
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : 'تعذر حفظ التغيير.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickDraft.trim();
    if (!raw || busy) return;
    if (!canEditInventory) {
      toast.warning('صلاحيتك على هذا الخزين «مشاهدة فقط».');
      return;
    }
    await run(async () => {
      const parsed = parseQuickInventory(raw);
      const targetLocation = place !== 'all' ? place : 'التموين';
      if (isViewingShared) {
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        const row: InventoryItem = {
          ...emptyInventory(),
          id,
          name: parsed.name,
          quantity: parsed.quantity,
          unit: parsed.unit,
          location: targetLocation,
          state: parsed.quantity === 0 ? 'out' : 'available',
          lastCountedAt: now,
          history: [
            {
              id: crypto.randomUUID(),
              at: now,
              kind: 'count',
              before: null,
              after: parsed.quantity,
              unit: parsed.unit,
              delta: null,
              note: '',
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        await mutateSharedRow(
          'inventory_items',
          id,
          'upsert',
          row as unknown as Record<string, unknown>
        );
      } else {
        await saveInventoryBatch([
          {
            mode: 'count',
            draft: {
              ...emptyInventory(),
              name: parsed.name,
              quantity: parsed.quantity,
              unit: parsed.unit,
              location: targetLocation,
              state: parsed.quantity === 0 ? 'out' : 'available',
            },
          },
        ]);
      }
      setQuickDraft('');
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName,
            kind: 'inventory_added',
            title: 'تحديث الخزين',
            detail: `أضاف «${parsed.name}»${parsed.quantity !== null ? ` (${parsed.quantity} ${parsed.unit})` : ''} إلى ${targetLocation}`,
            entityType: 'inventory',
            targetRoute: '/home/inventory',
            itemName: parsed.name,
            locationName: targetLocation,
            isOutOfStock: parsed.quantity === 0,
          },
          activeSharedOwnerId ?? user.id
        );
      }
      toast.success(`أُضيف «${parsed.name}» إلى ${targetLocation}`);
    });
  };

  const handleInlineQtyCommit = async (
    item: InventoryItem,
    nextQty: number | null,
    nextUnit: string
  ) => {
    if (!canEditInventory) {
      toast.warning('صلاحيتك على هذا الخزين «مشاهدة فقط».');
      return;
    }
    await run(async () => {
      const unit = nextUnit || item.unit;
      if (isViewingShared) {
        if (
          item.quantity !== null &&
          nextQty !== null &&
          unit === item.unit &&
          nextQty !== item.quantity
        ) {
          await adjustSharedInventoryDelta(
            item.id,
            Number((nextQty - item.quantity).toFixed(6))
          );
        } else {
          const now = new Date().toISOString();
          const updated: InventoryItem = {
            ...item,
            quantity: nextQty,
            unit,
            state:
              nextQty === 0
                ? 'out'
                : nextQty !== null
                  ? item.state === 'out' || item.state === 'unknown'
                    ? 'available'
                    : item.state
                  : 'unknown',
            lastCountedAt: now,
            updatedAt: now,
          };
          await mutateSharedRow(
            'inventory_items',
            item.id,
            'upsert',
            updated as unknown as Record<string, unknown>
          );
        }
      } else {
        await saveInventoryBatch([
          {
            original: item,
            mode: 'count',
            draft: {
              ...item,
              quantity: nextQty,
              unit,
              state:
                nextQty === 0
                  ? 'out'
                  : nextQty !== null
                    ? item.state === 'out' || item.state === 'unknown'
                      ? 'available'
                      : item.state
                    : 'unknown',
            },
          },
        ]);
      }
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName,
            kind: 'inventory_updated',
            title: nextQty === 0 ? 'نفاد صنف من الخزين' : 'تعديل كمية في الخزين',
            detail:
              nextQty === 0
                ? `سجّل نفاد «${item.name}»`
                : `حدّث كمية «${item.name}» إلى ${nextQty ?? 'غير محدد'} ${unit}`.trim(),
            entityType: 'inventory',
            entityId: item.id,
            targetRoute: '/home/inventory',
            itemName: item.name,
            isOutOfStock: nextQty === 0,
            priority: nextQty === 0 ? 'urgent' : 'normal',
          },
          activeSharedOwnerId ?? user.id
        );
      }
      toast.success(
        nextQty === 0 ? `تم تسجيل نفاد «${item.name}»` : `تم تحديث «${item.name}»`
      );
    });
  };

  const handleDelete = (item: InventoryItem) =>
    run(async () => {
      await deleteInventory(item);
      if (drawerItemId === item.id) setDrawerItemId(null);
      setDeleteTarget(null);
      toast.success(`تم حذف «${item.name}»`);
    });

  const handleAddToShopping = (item: InventoryItem) =>
    run(async () => {
      if (!canEditShopping) {
        toast.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
        return;
      }
      const isOut = item.state === 'out' || item.quantity === 0;
      if (isViewingShared) {
        const activeShopping = (sharedData?.shoppingItems ?? []).filter(
          row => !row.archivedAt && deriveShoppingState(row) !== 'stocked'
        );
        const exists = activeShopping.some(
          row =>
            row.sourceInventoryItemId === item.id ||
            normalizeShoppingKey(row.title) === normalizeShoppingKey(item.name)
        );
        if (!exists) {
          const now = new Date().toISOString();
          const id = crypto.randomUUID();
          await mutateSharedRow('shopping_items', id, 'upsert', {
            ...emptyShoppingDraft(),
            id,
            title: item.name,
            category: item.category || 'pantry',
            storeContext: 'supermarket',
            unit: item.unit || '',
            priority: isOut ? 'high' : 'medium',
            sourceType: 'inventory_low',
            sourceInventoryItemId: item.id,
            notes: `من الخزين (${item.location})`,
            quantityStocked: 0,
            boughtAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          });
          if (user?.id) {
            emitHomeCollabEvent(
              {
                actorUserId: user.id,
                actorName,
                kind: 'shopping_added',
                title: isOut ? 'طلب عاجل في المشتريات' : 'قائمة المشتريات',
                detail: `أضاف «${item.name}» من الخزين للمشتريات`,
                entityType: 'shopping',
                entityId: id,
                targetRoute: '/home/shopping',
                itemName: item.name,
                priority: isOut ? 'urgent' : 'normal',
              },
              activeSharedOwnerId ?? user.id
            );
          }
        }
        toast.success(
          exists ? 'موجود بالفعل في المشتريات.' : `أُضيف «${item.name}» للمشتريات`
        );
        return;
      }
      const activeShopping = (await db.shoppingItems.toArray()).filter(
        row => !row.archivedAt && deriveShoppingState(row) !== 'stocked'
      );
      const exists = activeShopping.some(
        row =>
          row.sourceInventoryItemId === item.id ||
          normalizeShoppingKey(row.title) === normalizeShoppingKey(item.name)
      );
      if (!exists) {
        let quantityNeeded: number | null = null;
        if (item.lowThreshold !== null && item.lowThreshold > 0) {
          const deficit =
            Math.round((item.lowThreshold - (item.quantity ?? 0)) * 1000) / 1000;
          quantityNeeded = deficit > 0 ? deficit : item.lowThreshold;
        }
        await saveShoppingItem({
          ...emptyShoppingDraft(),
          title: item.name,
          category: item.category || 'pantry',
          storeContext: 'supermarket',
          quantityNeeded,
          unit: item.unit || '',
          quantityText:
            quantityNeeded === null && item.packageSize && item.packageUnit
              ? `عبوة ${item.packageSize} ${item.packageUnit}`
              : '',
          priority: isOut ? 'high' : 'medium',
          sourceType: 'inventory_low',
          sourceInventoryItemId: item.id,
          notes: `من الخزين (${item.location})`,
        });
      }
      toast.success(
        exists ? 'موجود بالفعل في المشتريات.' : `أُضيف «${item.name}» للمشتريات`
      );
    });

  const handleMarkOut = (item: InventoryItem) =>
    run(async () => {
      if (!canEditInventory) return;
      if (isViewingShared) {
        if (item.quantity !== null && item.quantity > 0) {
          await adjustSharedInventoryDelta(item.id, -item.quantity, 'تسجيل نفاد');
        } else {
          const now = new Date().toISOString();
          await mutateSharedRow('inventory_items', item.id, 'upsert', {
            ...item,
            quantity: 0,
            state: 'out',
            lastCountedAt: now,
            updatedAt: now,
          } as unknown as Record<string, unknown>);
        }
      } else {
        await saveInventoryBatch([
          {
            original: item,
            mode: 'count',
            draft: { ...item, quantity: 0, state: 'out' },
          },
        ]);
      }
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName,
            kind: 'inventory_updated',
            title: 'نفاد صنف من الخزين',
            detail: `سجّل نفاد «${item.name}»`,
            entityType: 'inventory',
            entityId: item.id,
            targetRoute: '/home/inventory',
            itemName: item.name,
            isOutOfStock: true,
            priority: 'urgent',
          },
          activeSharedOwnerId ?? user.id
        );
      }
      toast.success(`تم تسجيل نفاد «${item.name}»`);
    });

  const handleAddAllShortages = () =>
    run(async () => {
      if (totalShortagesCount === 0) {
        toast.info('لا توجد نواقص حاليًا.');
        return;
      }
      const { added } = await addShortagesFromInventoryToShopping(items, today);
      toast.success(
        added > 0
          ? `تم نقل ${added} أصناف ناقصة للمشتريات`
          : 'كل النواقص موجودة بالفعل في المشتريات.'
      );
    });

  const toggleStatusFilter = (target: StatusFilter) => {
    setStatusFilter(curr => (curr === target ? 'all' : target));
  };

  const activeSortLabel =
    SORT_OPTIONS.find(o => o.value === sortBy)?.label ?? 'ترتيب';

  return (
    <SharedSectionGate section="kitchen_inventory" title="خزين البيت">
      <section className="flex min-w-0 flex-col gap-3 text-foreground" dir="rtl">
        {!canEditInventory && <ReadOnlyBanner sectionLabel="خزين البيت" />}

        {/* ================= 1. COMPACT PROPORTIONAL HERO HEADER ================= */}
        <FadeIn direction="up" distance={8}>
          <Card className="relative overflow-hidden p-3.5 md:p-5">
            <AmbientPattern variant="hero" tone="mixed" />

            <div className="relative z-10 flex flex-col gap-3">
              {/* Row 1: Title + Proportional Compact Actions */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <IconBadge tone="primary" size="md" className="shadow-2xs">
                    <Archive />
                  </IconBadge>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h1 className="truncate text-base font-black tracking-tight text-foreground sm:text-lg">
                        خزين البيت
                      </h1>
                      {items.length > 0 && (
                        <Badge variant="soft" className="px-2 py-0 text-[11px] tabular-nums">
                          {items.length}
                        </Badge>
                      )}
                      {isViewingShared && (
                        <Badge variant="accent" className="px-2 py-0 text-[10px]">
                          مشترك
                        </Badge>
                      )}
                    </div>
                    <p className="hidden text-xs text-muted-foreground sm:block">
                      {places.length > 0
                        ? `موزّع على ${places.length} أماكن تخزين · متابعة فورية للكميات والصلاحية`
                        : 'نظّم الثلاجة والفريزر والتموين وتابع النواقص تلقائيًا'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {canEditInventory && (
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

                  {!isViewingShared && canEditInventory && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setSelection('new')}
                      className="h-9 rounded-xl px-3 text-xs font-bold"
                    >
                      <Plus className="size-3.5" />
                      <span>إضافة</span>
                    </Button>
                  )}

                  {!isViewingShared && (
                    <DropdownMenu dir="rtl">
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-9 rounded-xl"
                          aria-label="خيارات الجرد والإدخال الجماعي"
                        >
                          <Ellipsis className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60">
                        <DropdownMenuLabel>أدوات الخزين والجرد</DropdownMenuLabel>
                        <DropdownMenuItem
                          disabled={!items.length}
                          onSelect={() => setReview(true)}
                        >
                          <ClipboardList className="text-primary" />
                          <span>جرد مكان كامل</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setBulk(true)}>
                          <Table2 className="text-secondary-accent" />
                          <span>إدخال جماعي / Excel</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={busy || totalShortagesCount === 0}
                          onSelect={() => void handleAddAllShortages()}
                        >
                          <ShoppingBasket className="text-warning" />
                          <span>نقل النواقص للمشتريات ({totalShortagesCount})</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => setBackupOpen(true)}>
                          <Download className="text-muted-foreground" />
                          <span>نسخ احتياطي / استيراد المطبخ</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>

              {/* Row 2: Noon-Style Unified Search Bar with Embedded Filter Toggle + Quick Add */}
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
                <div className="flex h-10.5 items-center gap-1.5 rounded-xl border border-input bg-background/90 px-2.5 shadow-2xs transition-colors lg:col-span-6">
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    type="text"
                    enterKeyHint="search"
                    value={query}
                    onChange={e => handleSearchChange(e.target.value)}
                    placeholder="ابحث بالاسم أو الماركة أو التصنيف…"
                    aria-label="ابحث في الخزين"
                    className="input-bare min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground"
                  />
                  {query && (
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
                    aria-label="إظهار الفلاتر والأماكن والترتيب"
                    title="أماكن التخزين والتصنيفات والترتيب"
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

                {canEditInventory && (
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
                        value={quickDraft}
                        onChange={e => setQuickDraft(e.target.value)}
                        maxLength={160}
                        placeholder={`إضافة سريعة في «${place === 'all' ? 'التموين' : place}»… مثال: أرز 3 كيلو`}
                        className="h-10.5 bg-background/85 ps-9.5 text-sm backdrop-blur-xs"
                      />
                    </div>
                    {quickDraft.trim() ? (
                      <Button type="submit" disabled={busy} className="h-10.5 shrink-0 px-3.5 text-xs">
                        حفظ
                      </Button>
                    ) : (
                      !isViewingShared && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setBulk(true)}
                          className="hidden h-10.5 shrink-0 text-xs sm:inline-flex"
                        >
                          <Table2 className="size-4 text-secondary-accent" />
                          <span>Excel</span>
                        </Button>
                      )
                    )}
                  </form>
                )}
              </div>
            </div>
          </Card>
        </FadeIn>

        {/* ================= 2. COMPACT SINGLE-ROW 3-COLUMN INTERACTIVE KPI STRIP ================= */}
        {!loading && items.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                aria-pressed={statusFilter === 'available'}
                onClick={() => toggleStatusFilter('available')}
                className={cn(
                  'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                  statusFilter === 'available'
                    ? 'border-primary/50 bg-primary/10 shadow-2xs ring-1 ring-primary/25'
                    : 'border-border bg-card hover:border-primary/30'
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary sm:size-7">
                    <PackageCheck className="size-3.5" />
                  </span>
                  <span className="truncate text-[11px] font-bold text-muted-foreground sm:text-xs">
                    متوفر
                  </span>
                </span>
                <strong className="shrink-0 text-sm font-black tabular-nums text-foreground sm:text-base">
                  {kpiCounts.available}
                </strong>
              </button>

              <button
                type="button"
                aria-pressed={statusFilter === 'expiring'}
                onClick={() => toggleStatusFilter('expiring')}
                className={cn(
                  'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                  statusFilter === 'expiring'
                    ? 'border-destructive/45 bg-destructive/10 shadow-2xs ring-1 ring-destructive/20'
                    : 'border-border bg-card hover:border-destructive/30'
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-lg sm:size-7',
                      kpiCounts.expiring > 0
                        ? 'bg-destructive/12 text-destructive'
                        : 'bg-muted text-muted-foreground'
                    )}
                  >
                    <Clock className="size-3.5" />
                  </span>
                  <span className="truncate text-[11px] font-bold text-muted-foreground sm:text-xs">
                    صلاحية
                  </span>
                </span>
                <strong className="shrink-0 text-sm font-black tabular-nums text-foreground sm:text-base">
                  {kpiCounts.expiring}
                </strong>
              </button>

              <button
                type="button"
                aria-pressed={statusFilter === 'shortage'}
                onClick={() => toggleStatusFilter('shortage')}
                className={cn(
                  'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-start transition-all active:scale-[0.98] cursor-pointer',
                  statusFilter === 'shortage'
                    ? 'border-warning/50 bg-warning/12 shadow-2xs ring-1 ring-warning/25'
                    : 'border-border bg-card hover:border-warning/35'
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-lg sm:size-7',
                      kpiCounts.shortage > 0
                        ? 'bg-warning/15 text-warning'
                        : 'bg-muted text-muted-foreground'
                    )}
                  >
                    <AlertTriangle className="size-3.5" />
                  </span>
                  <span className="truncate text-[11px] font-bold text-muted-foreground sm:text-xs">
                    نواقص
                  </span>
                </span>
                <strong className="shrink-0 text-sm font-black tabular-nums text-foreground sm:text-base">
                  {kpiCounts.shortage}
                </strong>
              </button>
            </div>

            {/* Slim Par-Level Cost & 1-Tap Restock Banner (only when applicable) */}
            {(catalogOverview.parShortageCount > 0 ||
              catalogOverview.totalEstimatedShortageCost > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-secondary-accent/25 bg-secondary-accent/8 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Wallet className="size-4 shrink-0 text-secondary-accent" />
                  <span className="font-bold text-foreground">
                    {catalogOverview.parShortageCount > 0
                      ? `${catalogOverview.parShortageCount} أصناف أقل من حد الكفاية`
                      : 'تكلفة النواقص المقدّرة'}
                  </span>
                  {catalogOverview.totalEstimatedShortageCost > 0 && (
                    <Badge variant="soft" className="tabular-nums">
                      ~{catalogOverview.totalEstimatedShortageCost.toLocaleString('ar-EG')} ج.م
                    </Badge>
                  )}
                </div>
                {!isViewingShared && canEditShopping && (
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleAddAllShortages()}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ShoppingBasket className="size-3.5" />
                    <span>نقل للمشتريات</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= 3. RESULTS COUNTER + REMOVABLE ACTIVE CHIPS + VIEW SWITCHER ================= */}
        {!loading && items.length > 0 && visible.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-semibold">
                عرض{' '}
                <strong className="tabular-nums text-foreground">
                  {rangeStart}–{rangeEnd}
                </strong>{' '}
                من{' '}
                <strong className="tabular-nums text-foreground">
                  {visible.length}
                </strong>{' '}
                صنف
                {!showAll && totalPages > 1 && (
                  <span className="ms-1.5 opacity-80">
                    (صفحة {safePage}/{totalPages})
                  </span>
                )}
              </span>
              {place !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setPlace('all');
                    setCategoryFilter('all');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary cursor-pointer"
                >
                  <span className="[&_svg]:size-3">{getLocationMeta(place).icon}</span>
                  <span>{place}</span>
                  <X className="size-3" />
                </button>
              )}
              {categoryFilter !== 'all' && (() => {
                const catVis = getCategoryVisual(categoryFilter);
                const CatIcon = catVis.icon;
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
                    <span>{categoryFilter}</span>
                    <X className="size-3" />
                  </button>
                );
              })()}
              {statusFilter === 'useFirst' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/12 px-2.5 py-0.5 text-[11px] font-bold text-warning cursor-pointer"
                >
                  <Flame className="size-3" />
                  <span>استخدم أولاً</span>
                  <X className="size-3" />
                </button>
              )}
              {sortBy !== 'attention' && (() => {
                const sortVis = INVENTORY_SORT_ICONS[sortBy];
                const SortIcon = sortVis.icon;
                return (
                  <button
                    type="button"
                    onClick={() => setSortBy('attention')}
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
                  <span>مسح الفلاتر</span>
                </button>
              )}
            </div>

            <div
              className="inline-flex items-center gap-0.5 rounded-xl border border-border bg-muted/60 p-0.5"
              role="group"
              aria-label="طريقة عرض الخزين"
            >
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
                <span className="hidden xs:inline sm:inline">كروت</span>
              </button>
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
                <span className="hidden xs:inline sm:inline">قائمة</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= 5. SKELETON / EMPTY STATES / CARDS OR COMPACT LIST ================= */}
        {loading ? (
          <InventorySkeleton />
        ) : items.length === 0 ? (
          <FadeIn direction="up">
            <Card className="relative flex flex-col items-center gap-4 overflow-hidden px-6 py-12 text-center md:py-16">
              <AmbientPattern variant="dots" tone="primary" />
              <div className="relative z-10 flex max-w-sm flex-col items-center gap-3">
                <PantryEmptyIllustration />
                <h2 className="text-lg font-black text-foreground">
                  خزين البيت فارغ حاليًا
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  ابدأ بإضافة الأصناف الموجودة في الثلاجة والفريزر والتموين، أو استورد جرد البيت كله دفعة واحدة من Excel.
                </p>
                {canEditInventory && !isViewingShared && (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      onClick={() => setSelection('new')}
                      className="h-10 px-4 text-xs"
                    >
                      <Plus className="size-4" />
                      <span>إضافة أول صنف</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setBulk(true)}
                      className="h-10 px-4 text-xs"
                    >
                      <Table2 className="size-4 text-secondary-accent" />
                      <span>إدخال جماعي / Excel</span>
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          </FadeIn>
        ) : visible.length === 0 ? (
          <FadeIn direction="up">
            <Card className="relative flex flex-col items-center gap-3 overflow-hidden px-6 py-12 text-center">
              <AmbientPattern variant="dots" tone="secondary" />
              <div className="relative z-10 flex max-w-sm flex-col items-center gap-3">
                <IconBadge tone="secondary" size="lg">
                  <Search />
                </IconBadge>
                <h3 className="text-base font-extrabold text-foreground">
                  {statusFilter === 'expiring'
                    ? 'رائع! لا توجد أصناف قريبة الانتهاء هنا'
                    : statusFilter === 'shortage'
                      ? 'لا توجد نواقص في هذا القسم'
                      : 'لا توجد أصناف مطابقة للفلاتر الحالية'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  جرّب البحث بكلمة أخرى أو اعرض كل أماكن التخزين والتصنيفات.
                </p>
                {place !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setPlace('all');
                    setCategoryFilter('all');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary cursor-pointer"
                >
                  <span className="[&_svg]:size-3">{getLocationMeta(place).icon}</span>
                  <span>{place}</span>
                  <X className="size-3" />
                </button>
              )}
              {categoryFilter !== 'all' && (() => {
                const catVis = getCategoryVisual(categoryFilter);
                const CatIcon = catVis.icon;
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
                    <span>{categoryFilter}</span>
                    <X className="size-3" />
                  </button>
                );
              })()}
              {statusFilter === 'useFirst' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/12 px-2.5 py-0.5 text-[11px] font-bold text-warning cursor-pointer"
                >
                  <Flame className="size-3" />
                  <span>استخدم أولاً</span>
                  <X className="size-3" />
                </button>
              )}
              {sortBy !== 'attention' && (() => {
                const sortVis = INVENTORY_SORT_ICONS[sortBy];
                const SortIcon = sortVis.icon;
                return (
                  <button
                    type="button"
                    onClick={() => setSortBy('attention')}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-bold text-foreground cursor-pointer"
                  >
                    <SortIcon className={cn('size-3', sortVis.colorClass)} />
                    <span>{activeSortLabel}</span>
                    <X className="size-3" />
                  </button>
                );
              })()}
              {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearAllFilters}
                    className="mt-1 h-10 px-5 text-xs"
                  >
                    عرض كل الخزين ({items.length})
                  </Button>
                )}
              </div>
            </Card>
          </FadeIn>
        ) : viewMode === 'list' ? (
          /* High-Density Compact List View (Ideal for 100+ items) */
          <Card className="overflow-hidden">
            <div className="divide-y divide-border">
              {paginatedItems.map(item => {
                const flags = inventoryFlags(item, today);
                const catVisual = getCategoryVisual(item.category, item.name, item.location);
                const locMeta = getLocationMeta(item.location || '');
                return (
                  <div
                    key={item.id}
                    onClick={() => setDrawerItemId(item.id)}
                    className="group relative flex items-center justify-between gap-2.5 py-2.5 ps-3.5 pe-2 transition-colors hover:bg-muted/35 sm:gap-3 sm:px-4 cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute inset-y-2 right-0 w-1 rounded-l-full',
                        getEdgeColor(item, today)
                      )}
                    />

                    <CategoryIconTile
                      visual={catVisual}
                      size="sm"
                      title={item.category || catVisual.label}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-foreground group-hover:text-primary">
                          {item.name}
                        </span>
                        {item.brand && (
                          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            {item.brand}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <span className="[&_svg]:size-3 opacity-80">{locMeta.icon}</span>
                          <span>{item.location || 'غير محدد'}</span>
                        </span>
                        {item.category && <span>· {item.category}</span>}
                        {item.expiresOn && (
                          <span
                            className={cn(
                              flags.expired && 'font-bold text-destructive',
                              flags.expiring && !flags.expired && 'font-semibold text-warning'
                            )}
                          >
                            · {new Date(item.expiresOn + 'T12:00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="hidden shrink-0 md:block">
                      <InventoryStatus item={item} today={today} />
                    </div>

                    <div className="shrink-0" onClick={e => e.stopPropagation()}>
                      <HybridQuantityStepper
                        item={item}
                        busy={busy}
                        disabled={!canEditInventory}
                        onCommit={(q, u) => handleInlineQtyCommit(item, q, u)}
                      />
                    </div>

                    <div
                      className="hidden shrink-0 items-center gap-0.5 sm:flex"
                      onClick={e => e.stopPropagation()}
                    >
                      {canEditShopping && (
                        <Button
                          type="button"
                          variant={flags.out || flags.low ? 'soft' : 'ghost'}
                          size="icon"
                          disabled={busy}
                          onClick={() => void handleAddToShopping(item)}
                          aria-label={`أضف ${item.name} للمشتريات`}
                          className="size-8.5"
                        >
                          <ShoppingBasket className="size-4" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDrawerItemId(item.id)}
                        aria-label={`تفاصيل ${item.name}`}
                        className="size-8.5 text-muted-foreground"
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ) : (
          /* Bento Cards Grid View */
          <StaggerContainer
            key={`${place}-${statusFilter}-${categoryFilter}-${sortBy}-${safePage}-${showAll ? 'all' : 'paged'}`}
            className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
          >
            {paginatedItems.map(item => {
              const flags = inventoryFlags(item, today);
              const catSummary =
                (item.householdItemId
                  ? summaryByItemId.get(item.householdItemId)
                  : undefined) ??
                summaryByItemId.get(`name:${normalizeFoodText(item.name)}`);
              const locMeta = getLocationMeta(item.location || '');
              const catVisual = getCategoryVisual(item.category, item.name, item.location);
              const hasParTarget =
                catSummary?.item.targetQuantity !== null &&
                catSummary?.item.targetQuantity !== undefined &&
                catSummary.item.targetQuantity > 0;
              const parRatio = hasParTarget
                ? Math.min(
                    100,
                    Math.round(
                      ((catSummary?.totalQuantity ?? 0) /
                        (catSummary?.item.targetQuantity ?? 1)) *
                        100
                    )
                  )
                : null;

              return (
                <StaggerItem key={item.id}>
                  <motion.article
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setDrawerItemId(item.id)}
                    className="group relative flex h-full flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-border bg-card p-3.5 text-card-foreground shadow-[var(--shadow-card)] transition-all hover:border-primary/35 cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute inset-y-3 right-0 w-1 rounded-l-full',
                        getEdgeColor(item, today)
                      )}
                    />

                    {/* Top Row: Category Icon + Name/Brand + Status Pill */}
                    <div className="flex items-start justify-between gap-2 ps-1.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <CategoryIconTile
                          visual={catVisual}
                          size="md"
                          className="mt-0.5"
                          title={item.category || catVisual.label}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-sm font-extrabold text-foreground transition-colors group-hover:text-primary sm:text-[15px]">
                              {item.name}
                            </h3>
                            {item.brand && (
                              <Badge variant="secondary" className="px-2 py-0 text-[10px]">
                                {item.brand}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <span className="[&_svg]:size-3 opacity-80">{locMeta.icon}</span>
                              {item.location || 'غير محدد'}
                            </span>
                            {item.category && (
                              <span className="inline-flex items-center gap-1">
                                · {item.category}
                              </span>
                            )}
                            {item.expiresOn && (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1',
                                  flags.expired && 'font-bold text-destructive',
                                  flags.expiring && !flags.expired && 'font-semibold text-warning'
                                )}
                              >
                                · <Calendar className="size-3" />
                                {new Date(item.expiresOn + 'T12:00:00').toLocaleDateString(
                                  'ar-EG',
                                  { day: 'numeric', month: 'short' }
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        <InventoryStatus item={item} today={today} />
                      </div>
                    </div>

                    {/* Optional Par-Level Progress */}
                    {hasParTarget && catSummary && (
                      <div className="rounded-xl bg-muted/55 px-3 py-2 ps-3.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span
                            className={
                              catSummary.isBelowPar ? 'text-warning' : 'text-primary'
                            }
                          >
                            {catSummary.isBelowPar
                              ? `ناقص ${catSummary.deficit} من ${catSummary.item.targetQuantity}`
                              : `كفاية (${catSummary.totalQuantity}/${catSummary.item.targetQuantity})`}
                          </span>
                          {catSummary.estimatedRestockCost !== null &&
                            catSummary.estimatedRestockCost !== undefined && (
                              <span className="tabular-nums text-foreground">
                                ~{catSummary.estimatedRestockCost} ج.م
                              </span>
                            )}
                        </div>
                        {parRatio !== null && (
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border/70">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                catSummary.isBelowPar ? 'bg-warning' : 'bg-primary'
                              )}
                              style={{ width: `${parRatio}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bottom Control Row */}
                    <div
                      className="flex items-center justify-between gap-2 border-t border-border/60 pt-2 ps-1.5"
                      onClick={e => e.stopPropagation()}
                    >
                      <HybridQuantityStepper
                        item={item}
                        busy={busy}
                        disabled={!canEditInventory}
                        onCommit={(q, u) => handleInlineQtyCommit(item, q, u)}
                      />

                      <div className="flex shrink-0 items-center gap-0.5">
                        {canEditShopping && (
                          <Button
                            type="button"
                            variant={flags.out || flags.low ? 'soft' : 'ghost'}
                            size="icon"
                            disabled={busy}
                            onClick={() => void handleAddToShopping(item)}
                            aria-label={`أضف ${item.name} للمشتريات`}
                            title="أضف للمشتريات"
                            className="size-9"
                          >
                            <ShoppingBasket className="size-4" />
                          </Button>
                        )}

                        {!isViewingShared && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`حذف ${item.name}`}
                            title="حذف الصنف"
                            className="hidden size-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:inline-flex"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDrawerItemId(item.id)}
                          aria-label={`تفاصيل ${item.name}`}
                          title="التفاصيل"
                          className="size-9 text-muted-foreground hover:text-foreground"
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

        {/* ================= 6. PAGINATION BAR (For 24+ items) ================= */}
        {!loading && visible.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5">
            {showAll ? (
              <>
                <span className="text-xs font-semibold text-muted-foreground">
                  يُعرض الآن كل الأصناف ({visible.length})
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
                  عرض الكل ({visible.length})
                </Button>
              </>
            )}
          </div>
        )}

        {/* ================= 7. ITEM DETAILS: MOBILE BOTTOM DRAWER (INLINE STEPPER) / DESKTOP SHEET ================= */}
        <ResponsiveOverlay
          open={Boolean(drawerItem)}
          kind="details"
          onOpenChange={next => {
            if (!next) setDrawerItemId(null);
          }}
          desktopVariant="side"
          title={drawerItem?.name ?? ''}
          description={
            drawerItem
              ? [drawerItem.brand, drawerItem.location || 'غير محدد']
                  .filter(Boolean)
                  .join(' · ')
              : undefined
          }
          icon={
            drawerItem ? (
              <CategoryIconTile
                visual={getCategoryVisual(drawerItem.category, drawerItem.name, drawerItem.location)}
                size="md"
              />
            ) : undefined
          }
          footer={
            drawerItem && (canEditInventory || canEditShopping) ? (
              <div dir="rtl" className="flex flex-wrap items-center gap-2">
                {!isViewingShared && canEditInventory && (
                  <Button
                    type="button"
                    onClick={() => {
                      const target = drawerItem;
                      setDrawerItemId(null);
                      setSelection(target);
                    }}
                    className="h-10 flex-1"
                  >
                    <Pencil className="size-4" />
                    <span>تعديل البيانات</span>
                  </Button>
                )}
                {canEditShopping && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleAddToShopping(drawerItem)}
                    className="h-10"
                  >
                    <ShoppingBasket className="size-4 text-primary" />
                    <span>للمشتريات</span>
                  </Button>
                )}
                {canEditInventory && !inventoryFlags(drawerItem, today).out && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={busy}
                    title="تسجيل النفاد"
                    aria-label="تسجيل النفاد"
                    onClick={() => void handleMarkOut(drawerItem)}
                    className="size-10 text-warning hover:text-warning"
                  >
                    <PackageX className="size-4" />
                  </Button>
                )}
                {!isViewingShared && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={busy}
                    title="حذف الصنف"
                    aria-label="حذف الصنف"
                    onClick={() => setDeleteTarget(drawerItem)}
                    className="size-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            ) : undefined
          }
        >
          {drawerItem && (
            <div dir="rtl" className="flex flex-col gap-3.5" data-vaul-no-drag>
              <div className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/45 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground">
                      الكمية الحالية
                    </div>
                    <div className="mt-0.5 text-lg font-black tabular-nums text-foreground">
                      {formatInventoryQuantity(drawerItem)}
                    </div>
                  </div>
                  <InventoryStatus item={drawerItem} today={today} />
                </div>

                {/* Inline mode prevents nested portal conflict inside `vaul` bottom drawer */}
                <HybridQuantityStepper
                  item={drawerItem}
                  busy={busy}
                  disabled={!canEditInventory}
                  size="md"
                  editorMode="inline"
                  onCommit={(q, u) => handleInlineQtyCommit(drawerItem, q, u)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground">
                    المكان
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-foreground">
                    {drawerItem.location || 'غير محدد'}
                  </strong>
                </div>
                <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground">
                    الصلاحية
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-foreground">
                    {drawerItem.expiresOn
                      ? new Date(drawerItem.expiresOn + 'T12:00:00').toLocaleDateString(
                          'ar-EG'
                        )
                      : '—'}
                  </strong>
                </div>
                <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground">
                    التصنيف
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-foreground">
                    {drawerItem.category || '—'}
                  </strong>
                </div>
                <div className="rounded-2xl border border-border/70 bg-muted/35 p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground">
                    التنبيه عند
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-foreground">
                    {drawerItem.lowThreshold !== null
                      ? `${drawerItem.lowThreshold} ${drawerItem.unit}`
                      : '—'}
                  </strong>
                </div>
              </div>

              {drawerItem.notes && (
                <div className="rounded-2xl border border-warning/25 bg-warning/10 p-3 text-xs leading-relaxed text-foreground">
                  {drawerItem.notes}
                </div>
              )}

              {drawerItem.history.length > 0 &&
                (() => {
                  const latest = drawerItem.history[drawerItem.history.length - 1];
                  const actorLabel = latest.performedByUserId
                    ? resolveUserName(latest.performedByUserId)
                    : null;
                  return (
                    <div className="rounded-2xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                      <span className="font-bold text-foreground">آخر تحديث: </span>
                      {actorLabel && <span>{actorLabel} · </span>}
                      <span>
                        {new Date(latest.at).toLocaleDateString('ar-EG', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                      {latest.note ? <span> — {latest.note}</span> : null}
                    </div>
                  );
                })()}
            </div>
          )}
        </ResponsiveOverlay>

        {/* Delete Confirmation */}
        <ConfirmOverlay
          open={Boolean(deleteTarget)}
          title={deleteTarget ? `حذف «${deleteTarget.name}»؟` : 'حذف الصنف'}
          description="سيُحذف الصنف نهائيًا من الخزين مع سجل الجرد الخاص به."
          confirmLabel="حذف نهائيًا"
          cancelLabel="تراجع"
          destructive
          busy={busy}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget) void handleDelete(deleteTarget);
          }}
        />

        {selection && (
          <InventoryDialog
            key={selection === 'new' ? 'new' : selection.id}
            original={selection === 'new' ? undefined : selection}
            onClose={() => setSelection(null)}
            onSaved={msg => toast.success(msg)}
          />
        )}
        {review && (
          <PantryReview
            items={items}
            initialPlace={place}
            onClose={() => setReview(false)}
            onSaved={msg => toast.success(msg)}
          />
        )}
        {bulk && (
          <InventoryBulkDialog
            initialTab={items.length ? 'grid' : 'paste'}
            items={items}
            onClose={() => setBulk(false)}
            onSaved={msg => toast.success(msg)}
          />
        )}
        {/* ================= UNIFIED FILTER & SORT BOTTOM SHEET (Matches + Hub UX) ================= */}
        <ResponsiveOverlay
          open={filtersOpen}
          kind="details"
          onOpenChange={setFiltersOpen}
          title="تصفية وترتيب الخزين"
          description="اختر مكان التخزين أو التصنيف أو طريقة الترتيب"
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
                عرض النتائج ({visible.length} صنف)
              </Button>
            </div>
          }
        >
          <div dir="rtl" className="flex flex-col gap-5" data-vaul-no-drag>
            {/* Section 1: Storage Locations (2-column tactile grid) */}
            <div className="flex flex-col gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                <MapPin className="size-3.5 text-primary" />
                <span>أماكن التخزين</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['all', ...places] as const).map(loc => {
                  const active = place === loc;
                  const count = loc === 'all' ? items.length : (placeCounts.get(loc) ?? 0);
                  const label = loc === 'all' ? 'كل الأماكن' : loc;
                  return (
                    <button
                      key={loc}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPlace(loc);
                        setCategoryFilter('all');
                      }}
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
                            active ? 'bg-primary/15 text-primary' : 'bg-card text-muted-foreground'
                          )}
                        >
                          {loc === 'all' ? <Layers /> : getLocationMeta(loc).icon}
                        </span>
                        <span className="truncate text-xs font-bold">{label}</span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums',
                          active ? 'bg-primary/15 text-primary' : 'bg-card text-muted-foreground'
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Quick Categories + Use First */}
            {(categories.length > 0 || kpiCounts.useFirst > 0) && (
              <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                  <Tag className="size-3.5 text-secondary-accent" />
                  <span>التصنيفات السريعة</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={categoryFilter === 'all' && statusFilter !== 'useFirst'}
                    onClick={() => {
                      setCategoryFilter('all');
                      if (statusFilter === 'useFirst') setStatusFilter('all');
                    }}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-bold transition-colors cursor-pointer',
                      categoryFilter === 'all' && statusFilter !== 'useFirst'
                        ? 'border-secondary-accent/50 bg-secondary-accent/14 text-secondary-accent'
                        : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    الكل
                  </button>

                  {kpiCounts.useFirst > 0 && (
                    <button
                      type="button"
                      aria-pressed={statusFilter === 'useFirst'}
                      onClick={() => toggleStatusFilter('useFirst')}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors cursor-pointer',
                        statusFilter === 'useFirst'
                          ? 'border-warning/50 bg-warning/14 text-warning'
                          : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <Flame className="size-3.5" />
                      <span>استخدم أولاً ({kpiCounts.useFirst})</span>
                    </button>
                  )}

                  {categories.map(([cat, count]) => {
                    const active = categoryFilter === cat;
                    const catVis = getCategoryVisual(cat);
                    const CatIcon = catVis.icon;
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
                        <CatIcon
                          className={cn('size-3.5 shrink-0', !active && catVis.iconClass)}
                        />
                        <span>{cat}</span>
                        <span className="tabular-nums opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section 3: Sort Options */}
            <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                <ArrowUpDown className="size-3.5 text-primary" />
                <span>ترتيب الأصناف</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {SORT_OPTIONS.map(opt => {
                  const active = sortBy === opt.value;
                  const sortVis = INVENTORY_SORT_ICONS[opt.value];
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

        <KitchenBackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
      </section>
    </SharedSectionGate>
  );
}
