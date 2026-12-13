import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useSearchParams } from 'react-router-dom';
import { App, Drawer, Dropdown, Input, Popconfirm, Tooltip, type InputRef } from 'antd';
import {
  AlertTriangle,
  Archive,
  ChevronLeft,
  ClipboardList,
  Download,
  Ellipsis,
  PackageX,
  Pencil,
  Plus,
  Search,
  ShoppingBasket,
  Table2,
  Trash2,
} from 'lucide-react';
import { db } from '../../../db/database';
import { getLocalDateString } from '../../../utils/dateUtils';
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
} from './inventoryPresentation';
import { InventoryStatus } from './InventoryItemUI';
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
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';
import './inventory.css';

function parseQuickInventory(raw: string): { name: string; quantity: number | null; unit: string } {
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
  if (f.expired || f.out) return 'bg-rose-500';
  if (f.expiring || f.low || f.useFirst) return 'bg-amber-500';
  if (item.quantity === null && item.state === 'unknown') return 'bg-home-border';
  return 'bg-emerald-500';
}

export function InventoryLibrary() {
  const { message: antMessage } = App.useApp();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    mutateSharedRow,
    adjustSharedInventoryDelta,
  } = useSharedHome();
  const actorName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'عضو';

  const [localItems, setLocalItems] = useState<InventoryItem[]>([]);
  const [localCatalog, setLocalCatalog] = useState<HouseholdItem[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [place, setPlace] = useState('all');
  const [onlyUrgent, setOnlyUrgent] = useState(() => Boolean(params.get('filter')));

  const [drawerItemId, setDrawerItemId] = useState<string | null>(null);
  const [selection, setSelection] = useState<InventoryItem | 'new' | null>(() =>
    params.get('new') === '1' ? 'new' : null
  );
  const [review, setReview] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [quickDraft, setQuickDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const searchRef = useRef<InputRef>(null);
  const today = getLocalDateString();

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
    if (qParam !== null) setQuery(qParam);
    if (params.get('filter')) setOnlyUrgent(true);
  }, [params, setParams]);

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
        antMessage.error('تعذر تحميل خزين البيت.');
        setLocalLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [antMessage]);

  const items = isViewingShared ? (sharedData?.inventoryItems ?? []) : localItems;
  const catalog = isViewingShared ? (sharedData?.householdItems ?? []) : localCatalog;
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;
  const canEditInventory = !isViewingShared || sharedData?.permissions.kitchen_inventory === 'edit';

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

  const placeItems = useMemo(
    () => items.filter(i => place === 'all' || i.location === place),
    [items, place]
  );

  const urgentCount = useMemo(
    () => placeItems.filter(i => inventoryNeedsAttention(inventoryFlags(i, today))).length,
    [placeItems, today]
  );

  const shortagesCount = useMemo(
    () => Math.max(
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
      if (onlyUrgent && !inventoryNeedsAttention(inventoryFlags(item, today))) return false;
      return true;
    });
    return sortInventory(filtered, 'attention', today, 'asc');
  }, [placeItems, query, onlyUrgent, today]);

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
      antMessage.error(reason instanceof Error ? reason.message : 'تعذر حفظ التغيير.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickDraft.trim();
    if (!raw || busy) return;
    if (!canEditInventory) {
      antMessage.warning('صلاحيتك على هذا الخزين «مشاهدة فقط».');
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
        await mutateSharedRow('inventory_items', id, 'upsert', row as unknown as Record<string, unknown>);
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
          },
          activeSharedOwnerId ?? user.id
        );
      }
      antMessage.success(`أُضيف «${parsed.name}» إلى ${targetLocation}`);
    });
  };

  const handleInlineQtyCommit = async (
    item: InventoryItem,
    nextQty: number | null,
    nextUnit: string
  ) => {
    if (!canEditInventory) {
      antMessage.warning('صلاحيتك على هذا الخزين «مشاهدة فقط».');
      return;
    }
    await run(async () => {
      const unit = nextUnit || item.unit;
      if (isViewingShared) {
        if (item.quantity !== null && nextQty !== null && unit === item.unit && nextQty !== item.quantity) {
          await adjustSharedInventoryDelta(item.id, Number((nextQty - item.quantity).toFixed(6)));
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
          await mutateSharedRow('inventory_items', item.id, 'upsert', updated as unknown as Record<string, unknown>);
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
            title: 'تعديل كمية في الخزين',
            detail:
              nextQty === 0
                ? `سجّل نفاد «${item.name}»`
                : `حدّث كمية «${item.name}» إلى ${nextQty ?? 'غير محدد'} ${unit}`.trim(),
          },
          activeSharedOwnerId ?? user.id
        );
      }
      antMessage.success(nextQty === 0 ? `تم تسجيل نفاد «${item.name}»` : `تم تحديث «${item.name}»`);
    });
  };

  const handleDelete = (item: InventoryItem) =>
    run(async () => {
      await deleteInventory(item);
      if (drawerItemId === item.id) setDrawerItemId(null);
      antMessage.success(`تم حذف «${item.name}»`);
    });

  const handleAddToShopping = (item: InventoryItem) =>
    run(async () => {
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
          const deficit = Math.round((item.lowThreshold - (item.quantity ?? 0)) * 1000) / 1000;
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
          priority: item.state === 'out' || item.quantity === 0 ? 'high' : 'medium',
          sourceType: 'inventory_low',
          sourceInventoryItemId: item.id,
          notes: `من الخزين (${item.location})`,
        });
      }
      antMessage.success(exists ? 'موجود بالفعل في المشتريات.' : `أُضيف «${item.name}» للمشتريات`);
    });

  const handleMarkOut = (item: InventoryItem) =>
    run(async () => {
      await saveInventoryBatch([
        { original: item, mode: 'count', draft: { ...item, quantity: 0, state: 'out' } },
      ]);
      antMessage.success(`تم تسجيل نفاد «${item.name}»`);
    });

  const handleAddAllShortages = () =>
    run(async () => {
      if (shortagesCount === 0) {
        antMessage.info('لا توجد نواقص حاليًا.');
        return;
      }
      const { added } = await addShortagesFromInventoryToShopping(items, today);
      antMessage.success(
        added > 0 ? `تم نقل ${added} أصناف ناقصة للمشتريات` : 'كل النواقص موجودة بالفعل في المشتريات.'
      );
    });

  return (
    <section className="flex min-w-0 flex-col gap-3.5 text-home-text" dir="rtl">
      {/* ================= 1. SIMPLE SINGLE-ROW TOOLBAR ================= */}
      <div className="flex items-center gap-2">
        <Input
          ref={searchRef}
          allowClear
          prefix={<Search size={15} className="text-home-muted" />}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="ابحث في الخزين…"
          className="min-w-0 flex-1"
        />

        <button
          type="button"
          onClick={() => setSelection('new')}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover"
        >
          <Plus size={16} />
          <span>إضافة</span>
        </button>

        <Dropdown
          trigger={['click']}
          placement="bottomLeft"
          menu={{
            items: [
              {
                key: 'review',
                icon: <ClipboardList size={15} />,
                label: 'جرد مكان كامل',
                disabled: !items.length,
                onClick: () => setReview(true),
              },
              {
                key: 'bulk',
                icon: <Table2 size={15} />,
                label: 'إدخال جماعي / Excel',
                onClick: () => setBulk(true),
              },
              {
                key: 'shortages',
                icon: <ShoppingBasket size={15} />,
                label: `نقل النواقص للمشتريات (${shortagesCount})`,
                disabled: busy || shortagesCount === 0,
                onClick: () => void handleAddAllShortages(),
              },
              { type: 'divider' as const },
              {
                key: 'backup',
                icon: <Download size={15} />,
                label: 'تصدير / استيراد نسخة المطبخ',
                onClick: () => setBackupOpen(true),
              },
            ],
          }}
        >
          <button
            type="button"
            aria-label="خيارات الجرد والإدخال الجماعي"
            className="grid size-10 shrink-0 place-items-center rounded-xl border border-home-border bg-home-panel text-home-muted hover:border-home-accent hover:text-home-text"
          >
            <Ellipsis size={17} />
          </button>
        </Dropdown>
      </div>

      {/* ================= 2. PLACES + ONE-CLICK URGENT TOGGLE ================= */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => setPlace('all')}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                place === 'all'
                  ? 'bg-home-panel text-home-text shadow-2xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              الكل <span className="ms-1 opacity-60">{items.length}</span>
            </button>
            {places.map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setPlace(p)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  place === p
                    ? 'bg-home-panel text-home-text shadow-2xs'
                    : 'text-home-muted hover:text-home-text'
                }`}
              >
                {p} <span className="ms-1 opacity-60">{items.filter(i => i.location === p).length}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyUrgent(v => !v)}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${
              onlyUrgent
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-home-border bg-home-panel text-home-muted hover:text-home-text'
            }`}
          >
            <AlertTriangle size={13} />
            <span>النواقص والعاجل فقط ({urgentCount})</span>
          </button>
        </div>
      )}

      {/* ================= 2B. PAR LEVEL & ESTIMATED SHORTAGE COST BANNER ================= */}
      {(catalogOverview.parShortageCount > 0 || catalogOverview.totalEstimatedShortageCost > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
              حد الكفاية (Par Level): {catalogOverview.parShortageCount} أصناف أقل من المطلوب
            </span>
            {catalogOverview.totalEstimatedShortageCost > 0 && (
              <span className="rounded-full bg-home-panel px-2.5 py-0.5 font-bold text-home-text shadow-2xs">
                التكلفة التقديرية للنواقص: {catalogOverview.totalEstimatedShortageCost.toLocaleString('ar-EG')} ج.م
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAddAllShortages()}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-home-button px-3 text-xs font-bold text-home-button-text hover:bg-home-button-hover disabled:opacity-50"
          >
            <ShoppingBasket size={14} />
            <span>نقل النواقص للمشتريات</span>
          </button>
        </div>
      )}

      {/* ================= 3. QUICK INLINE ADD BAR ================= */}
      <form
        onSubmit={e => void handleQuickAdd(e)}
        className="flex items-center gap-2 rounded-2xl border border-home-border bg-home-panel px-3.5 py-2 shadow-2xs focus-within:border-home-accent"
      >
        <Plus size={18} className="shrink-0 text-home-accent" />
        <input
          value={quickDraft}
          onChange={e => setQuickDraft(e.target.value)}
          maxLength={160}
          placeholder={`إضافة سريعة في ${place === 'all' ? 'التموين' : place}… مثال: أرز 3 كيلو واضغط Enter`}
          className="min-w-0 flex-1 bg-transparent text-sm text-home-text outline-none placeholder:text-home-muted"
        />
        {quickDraft.trim() ? (
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-home-button px-3 py-1 text-xs font-bold text-home-button-text"
          >
            إضافة
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setBulk(true)}
            className="hidden shrink-0 rounded-lg border border-home-border bg-home-raised px-2.5 py-1 text-[11px] font-bold text-home-muted hover:border-home-accent hover:text-home-text sm:inline-flex"
          >
            إدخال جماعي
          </button>
        )}
      </form>

      {/* ================= 4. CLEAN PANTRY LIST ================= */}
      {loading ? (
        <div className="py-12 text-center text-sm text-home-muted">جارٍ تحميل خزين البيت…</div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-12 text-center">
          <span className="grid size-13 place-items-center rounded-2xl bg-home-selection text-home-accent">
            <Archive size={24} />
          </span>
          <h3 className="text-base font-extrabold text-home-text">خزين البيت فاضي حاليًا</h3>
          <p className="max-w-xs text-xs text-home-muted">
            اكتب الصنف والكمية في الشريط فوق، أو استخدم الإدخال الجماعي لإضافة الجرد كله مرة واحدة.
          </p>
          <button
            type="button"
            onClick={() => setBulk(true)}
            className="rounded-xl border border-home-border bg-home-raised px-4 py-2 text-xs font-bold text-home-text"
          >
            إدخال جماعي / Excel
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-home-border bg-home-panel px-6 py-10 text-center">
          <p className="text-sm font-bold text-home-text">
            {onlyUrgent ? 'مفيش نواقص أو حاجات قربت تنتهي 🎉' : 'لا توجد أصناف مطابقة للبحث'}
          </p>
          {(query || onlyUrgent || place !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setOnlyUrgent(false);
                setPlace('all');
              }}
              className="rounded-xl border border-home-border bg-home-raised px-3.5 py-1.5 text-xs font-bold text-home-text"
            >
              عرض كل الخزين
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs">
          <div className="divide-y divide-home-border">
            {visible.map(item => {
              const flags = inventoryFlags(item, today);
              const catSummary =
                (item.householdItemId ? summaryByItemId.get(item.householdItemId) : undefined) ??
                summaryByItemId.get(`name:${normalizeFoodText(item.name)}`);
              return (
                <div
                  key={item.id}
                  className="group relative flex flex-wrap items-center justify-between gap-2.5 py-3 ps-4 pe-3 transition-colors hover:bg-home-raised/50 sm:flex-nowrap"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-2.5 right-0 w-1 rounded-l-full ${getEdgeColor(item, today)}`}
                  />

                  {/* Name & compact info */}
                  <button
                    type="button"
                    onClick={() => setDrawerItemId(item.id)}
                    className="min-w-0 flex-1 text-start"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-home-text group-hover:text-home-accent">
                        {item.name}
                      </span>
                      {item.brand && (
                        <span className="rounded-md bg-home-raised px-1.5 py-0.5 text-[10px] font-bold text-home-muted">
                          {item.brand}
                        </span>
                      )}
                      {catSummary?.item.targetQuantity !== null && catSummary?.item.targetQuantity !== undefined && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            catSummary.isBelowPar
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {catSummary.isBelowPar
                            ? `ناقص ${catSummary.deficit} من ${catSummary.item.targetQuantity}`
                            : `كفاية ${catSummary.totalQuantity}/${catSummary.item.targetQuantity}`}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-home-muted">
                      <span>{item.location || 'غير محدد'}</span>
                      {item.expiresOn && (
                        <span className={flags.expired ? 'font-bold text-rose-500' : ''}>
                          · ينتهي {new Date(item.expiresOn + 'T12:00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}
                        </span>
                      )}
                      {catSummary?.estimatedRestockCost !== null && catSummary?.estimatedRestockCost !== undefined && (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          · ~{catSummary.estimatedRestockCost} ج.م
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Hybrid Stepper (- / click to edit number & unit / +) */}
                  <div className="shrink-0">
                    <HybridQuantityStepper
                      item={item}
                      busy={busy}
                      onCommit={(q, u) => handleInlineQtyCommit(item, q, u)}
                    />
                  </div>

                  {/* Status pill (desktop) */}
                  <div className="hidden min-w-[96px] justify-end md:flex">
                    <InventoryStatus item={item} today={today} />
                  </div>

                  {/* Clear Row Actions: Add to Shopping + Delete + Details */}
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Tooltip title="أضف للمشتريات">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAddToShopping(item)}
                        aria-label={`أضف ${item.name} للمشتريات`}
                        className="grid size-8 place-items-center rounded-lg text-home-muted transition-colors hover:bg-home-raised hover:text-home-accent"
                      >
                        <ShoppingBasket size={15} />
                      </button>
                    </Tooltip>

                    <Popconfirm
                      title={`حذف «${item.name}»؟`}
                      description="سيُحذف الصنف نهائيًا من الخزين."
                      okText="حذف"
                      cancelText="إلغاء"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => void handleDelete(item)}
                    >
                      <Tooltip title="حذف الصنف">
                        <button
                          type="button"
                          aria-label={`حذف ${item.name}`}
                          className="grid size-8 place-items-center rounded-lg text-home-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={15} />
                        </button>
                      </Tooltip>
                    </Popconfirm>

                    <Tooltip title="التفاصيل والتعديل">
                      <button
                        type="button"
                        onClick={() => setDrawerItemId(item.id)}
                        aria-label={`تفاصيل ${item.name}`}
                        className="grid size-8 place-items-center rounded-lg text-home-muted transition-colors hover:bg-home-raised hover:text-home-text"
                      >
                        <ChevronLeft size={16} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= SIDE DRAWER FOR DETAILS ================= */}
      <Drawer
        open={Boolean(drawerItem)}
        onClose={() => setDrawerItemId(null)}
        title={drawerItem?.name ?? ''}
        placement="left"
        width={420}
        destroyOnHidden
        footer={
          drawerItem && (
            <div dir="rtl" className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = drawerItem;
                  setDrawerItemId(null);
                  setSelection(target);
                }}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-home-button px-3 text-xs font-bold text-home-button-text"
              >
                <Pencil size={14} />
                <span>تعديل</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddToShopping(drawerItem)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-text hover:border-home-accent"
              >
                <ShoppingBasket size={15} />
                <span>للمشتريات</span>
              </button>
              {!inventoryFlags(drawerItem, today).out && (
                <Tooltip title="تسجيل النفاد">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleMarkOut(drawerItem)}
                    className="grid size-9 place-items-center rounded-xl border border-home-border bg-home-raised text-amber-600 hover:border-amber-500/40"
                  >
                    <PackageX size={16} />
                  </button>
                </Tooltip>
              )}
              <Popconfirm
                title={`حذف «${drawerItem.name}»؟`}
                okText="حذف"
                cancelText="إلغاء"
                okButtonProps={{ danger: true }}
                onConfirm={() => void handleDelete(drawerItem)}
              >
                <Tooltip title="حذف الصنف">
                  <button
                    type="button"
                    className="grid size-9 place-items-center rounded-xl border border-home-border bg-home-raised text-rose-500 hover:border-rose-500/40"
                  >
                    <Trash2 size={15} />
                  </button>
                </Tooltip>
              </Popconfirm>
            </div>
          )
        }
      >
        {drawerItem && (
          <div dir="rtl" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-home-border bg-home-raised/40 p-3.5">
              <div>
                <div className="text-[11px] font-semibold text-home-muted">الكمية الحالية</div>
                <div className="text-base font-extrabold text-home-text">
                  {formatInventoryQuantity(drawerItem)}
                </div>
              </div>
              <HybridQuantityStepper
                item={drawerItem}
                busy={busy}
                size="md"
                onCommit={(q, u) => handleInlineQtyCommit(drawerItem, q, u)}
              />
            </div>

            <InventoryStatus item={drawerItem} today={today} />

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-home-raised p-3">
                <span className="block text-[11px] text-home-muted">المكان</span>
                <strong className="text-sm font-bold text-home-text">{drawerItem.location || 'غير محدد'}</strong>
              </div>
              <div className="rounded-xl bg-home-raised p-3">
                <span className="block text-[11px] text-home-muted">الصلاحية</span>
                <strong className="text-sm font-bold text-home-text">
                  {drawerItem.expiresOn
                    ? new Date(drawerItem.expiresOn + 'T12:00:00').toLocaleDateString('ar-EG')
                    : '—'}
                </strong>
              </div>
              <div className="rounded-xl bg-home-raised p-3">
                <span className="block text-[11px] text-home-muted">التصنيف</span>
                <strong className="text-sm font-bold text-home-text">{drawerItem.category || '—'}</strong>
              </div>
              <div className="rounded-xl bg-home-raised p-3">
                <span className="block text-[11px] text-home-muted">التنبيه عند</span>
                <strong className="text-sm font-bold text-home-text">
                  {drawerItem.lowThreshold !== null ? `${drawerItem.lowThreshold} ${drawerItem.unit}` : '—'}
                </strong>
              </div>
            </div>

            {drawerItem.notes && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-home-text">
                {drawerItem.notes}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {selection && (
        <InventoryDialog
          key={selection === 'new' ? 'new' : selection.id}
          original={selection === 'new' ? undefined : selection}
          onClose={() => setSelection(null)}
          onSaved={msg => antMessage.success(msg)}
        />
      )}
      {review && (
        <PantryReview
          items={items}
          initialPlace={place}
          onClose={() => setReview(false)}
          onSaved={msg => antMessage.success(msg)}
        />
      )}
      {bulk && (
        <InventoryBulkDialog
          initialTab={items.length ? 'grid' : 'paste'}
          items={items}
          onClose={() => setBulk(false)}
          onSaved={msg => antMessage.success(msg)}
        />
      )}
      <KitchenBackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
    </section>
  );
}
