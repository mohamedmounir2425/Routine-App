import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { App, AutoComplete, Dropdown, Input, InputNumber, Popconfirm, Select, Tooltip } from 'antd';
import {
  Archive,
  Check,
  Copy,
  Ellipsis,
  PackageCheck,
  PackagePlus,
  Plus,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { getLocalDateString } from '../../../utils/dateUtils';
import type { InventoryItem } from '../inventory/inventoryModel';
import {
  SHOPPING_STORE_CONTEXTS,
  canReceiveShoppingItem,
  deriveShoppingState,
  emptyShoppingDraft,
  formatShoppingQuantityBadge,
  normalizeShoppingKey,
  parseShoppingTitle,
  type ShoppingItem,
  type ShoppingPriority,
  type ShoppingStoreContext,
} from './shoppingModel';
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
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';

type ShoppingTab = 'needed' | 'pending_stock' | 'stocked';

const COMMON_UNITS = ['كيلو', 'جرام', 'لتر', 'كيس', 'قطعة', 'علبة', 'برطمان', 'زجاجة', 'شريط'];

export const ShoppingView: React.FC = () => {
  const { message } = App.useApp();
  const today = getLocalDateString();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const { user } = useAuth();
  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    participantProfiles,
    mutateSharedRow,
  } = useSharedHome();
  const actorName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'عضو';

  // Quick composer state
  const [titleInput, setTitleInput] = useState('');
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [qtyNum, setQtyNum] = useState<number | null>(null);
  const [unitInput, setUnitInput] = useState('');
  const [storeInput, setStoreInput] = useState<ShoppingStoreContext>('supermarket');
  const [priorityInput, setPriorityInput] = useState<ShoppingPriority>('medium');

  // Filtering state
  const [activeTab, setActiveTab] = useState<ShoppingTab>('needed');
  const [storeFilter, setStoreFilter] = useState<ShoppingStoreContext | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [receivingItem, setReceivingItem] = useState<ShoppingItem | null>(null);
  const [busyId, setBusyId] = useState('');

  // Live data
  const [localShoppingItems, setLocalShoppingItems] = useState<ShoppingItem[]>([]);
  const [localInventoryItems, setLocalInventoryItems] = useState<InventoryItem[]>([]);
  const [localLoading, setLocalLoading] = useState(true);

  useEffect(() => {
    void migrateLegacyShoppingTasks();
    const sub = liveQuery(async () => {
      const [shoppingRows, inventoryRows] = await Promise.all([
        db.shoppingItems.toArray(),
        db.inventoryItems.toArray(),
      ]);
      return {
        shoppingItems: shoppingRows
          .filter(item => !item.archivedAt)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        inventoryItems: inventoryRows,
      };
    }).subscribe({
      next: res => {
        setLocalShoppingItems(res.shoppingItems);
        setLocalInventoryItems(res.inventoryItems);
        setLocalLoading(false);
      },
      error: () => {
        message.error('تعذر تحميل قائمة المشتريات.');
        setLocalLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [message]);

  const shoppingItems = useMemo(
    () =>
      isViewingShared
        ? (sharedData?.shoppingItems ?? [])
            .filter(item => !item.archivedAt)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : localShoppingItems,
    [isViewingShared, sharedData, localShoppingItems]
  );
  const inventoryItems = isViewingShared ? (sharedData?.inventoryItems ?? []) : localInventoryItems;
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

  const filteredItems = useMemo(() => {
    const q = normalizeShoppingKey(searchQuery);
    return shoppingItems
      .filter(item => {
        if (storeFilter !== 'all' && item.storeContext !== storeFilter) return false;
        if (q && !normalizeShoppingKey(`${item.title} ${item.notes} ${item.quantityText}`).includes(q)) {
          return false;
        }
        const st = deriveShoppingState(item);
        if (activeTab === 'needed') return st === 'needed' || st === 'partially_bought';
        if (activeTab === 'pending_stock') return canReceiveShoppingItem(item);
        return st === 'stocked';
      })
      .sort(
        (a, b) =>
          ({ high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority]) ||
          b.updatedAt.localeCompare(a.updatedAt)
      );
  }, [shoppingItems, storeFilter, searchQuery, activeTab]);

  // Group items by store context when viewing all stores
  const groupedByStore = useMemo(() => {
    if (storeFilter !== 'all') {
      const st = SHOPPING_STORE_CONTEXTS.find(s => s.id === storeFilter);
      return filteredItems.length
        ? [{ id: storeFilter, label: st?.label ?? 'المشتريات', items: filteredItems }]
        : [];
    }
    return SHOPPING_STORE_CONTEXTS.map(st => ({
      id: st.id,
      label: st.label,
      items: filteredItems.filter(i => i.storeContext === st.id),
    })).filter(g => g.items.length > 0);
  }, [filteredItems, storeFilter]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = titleInput.trim();
    if (!raw || busyId) return;
    if (!canEditShopping) {
      message.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
      return;
    }
    setBusyId('add');
    try {
      const parsed = parseShoppingTitle(raw);
      const draft = {
        ...emptyShoppingDraft(),
        title: parsed.title,
        quantityText: qtyNum === null ? parsed.quantityText : '',
        quantityNeeded: qtyNum,
        unit: unitInput.trim(),
        storeContext: storeInput,
        priority: priorityInput,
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
            title: 'قائمة المشتريات',
            detail: `أضاف «${parsed.title}» إلى المشتريات`,
          },
          activeSharedOwnerId ?? user.id
        );
      }
      setTitleInput('');
      setQtyNum(null);
      setUnitInput('');
      setActiveTab('needed');
      message.success(`أُضيف «${parsed.title}» للمشتريات`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر إضافة الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleToggleBought = async (item: ShoppingItem) => {
    if (busyId) return;
    if (!canEditShopping) {
      message.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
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
            },
            activeSharedOwnerId ?? user.id
          );
        }
        message.success(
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
            },
            user.id
          );
        }
        message.success(
          updated.isBought ? `تم شراء «${item.title}» — يمكنك إدخاله للخزين` : `أُعيد «${item.title}» للمطلوب`
        );
      }
    } catch {
      message.error('تعذر تحديث الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (item: ShoppingItem) => {
    if (busyId) return;
    if (!canEditShopping) {
      message.warning('صلاحيتك على قائمة المشتريات «مشاهدة فقط».');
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
          },
          activeSharedOwnerId ?? user.id
        );
      }
      message.success(`تم حذف «${item.title}»`);
    } catch {
      message.error('تعذر حذف الصنف.');
    } finally {
      setBusyId('');
    }
  };

  const handleImportShortages = async () => {
    setBusyId('import');
    try {
      const { added } = await addShortagesFromInventoryToShopping(inventoryItems, today);
      if (added > 0) {
        setActiveTab('needed');
        message.success(`تم استيراد ${added} أصناف ناقصة من الخزين`);
      } else {
        message.info('كل نواقص الخزين موجودة بالفعل في القائمة.');
      }
    } catch {
      message.error('تعذر استيراد النواقص.');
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
      message.info('لا توجد أصناف مطلوبة للنسخ.');
      return;
    }
    const text =
      '🛒 قائمة المشتريات:\n' +
      needed
        .map(i => {
          const q = formatShoppingQuantityBadge(i);
          const store = SHOPPING_STORE_CONTEXTS.find(s => s.id === i.storeContext)?.label;
          return `• ${i.title}${q ? ` (${q})` : ''}${store && i.storeContext !== 'any' ? ` — ${store}` : ''}`;
        })
        .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      message.success('تم نسخ قائمة المشتريات');
    } catch {
      message.error('تعذر النسخ.');
    }
  };

  const handleArchiveCompleted = async () => {
    const count = await clearCompletedShoppingItems();
    if (count > 0) message.success(`تمت أرشفة ${count} صنف مكتمل`);
    else message.info('لا توجد أصناف مكتملة للأرشفة.');
  };

  return (
    <section className="flex min-w-0 flex-col gap-4 text-home-text" dir="rtl">
      {/* ================= 1. QUICK COMPOSER CARD ================= */}
      <form
        onSubmit={e => void handleQuickAdd(e)}
        className="rounded-2xl border border-home-border bg-home-panel p-3 shadow-2xs focus-within:border-home-accent"
      >
        <div className="flex items-center gap-2">
          <Plus size={19} className="shrink-0 text-home-accent" />
          <input
            value={titleInput}
            onChange={e => setTitleInput(e.target.value)}
            maxLength={160}
            placeholder="أضف صنفًا للمشتريات… مثال: 2 كيلو طماطم واضغط Enter"
            className="min-w-0 flex-1 bg-transparent text-sm text-home-text outline-none placeholder:text-home-muted"
          />
          <Tooltip title="خيارات إضافية (الجهة، الأولوية، الكمية)">
            <button
              type="button"
              onClick={() => setShowMoreOptions(v => !v)}
              aria-expanded={showMoreOptions}
              className={`grid size-8 shrink-0 place-items-center rounded-lg border transition-colors ${
                showMoreOptions
                  ? 'border-home-accent bg-home-selection text-home-selection-text'
                  : 'border-home-border bg-home-raised text-home-muted hover:text-home-text'
              }`}
            >
              <SlidersHorizontal size={14} />
            </button>
          </Tooltip>
          <button
            type="submit"
            disabled={!titleInput.trim() || busyId === 'add'}
            className="h-9 shrink-0 rounded-xl bg-home-button px-3.5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover disabled:opacity-45"
          >
            إضافة
          </button>
        </div>

        {showMoreOptions && (
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-home-border pt-3 sm:grid-cols-4">
            <InputNumber
              className="w-full!"
              min={0}
              step={0.5}
              value={qtyNum}
              onChange={v => setQtyNum(typeof v === 'number' ? v : null)}
              placeholder="الكمية (رقم)"
            />
            <AutoComplete
              className="w-full"
              value={unitInput}
              onChange={setUnitInput}
              options={COMMON_UNITS.map(value => ({ value }))}
              placeholder="الوحدة"
            />
            <Select
              className="w-full"
              value={storeInput}
              onChange={setStoreInput}
              options={SHOPPING_STORE_CONTEXTS.map(s => ({ value: s.id, label: s.label }))}
            />
            <Select
              className="w-full"
              value={priorityInput}
              onChange={setPriorityInput}
              options={[
                { value: 'medium', label: 'أولوية عادية' },
                { value: 'high', label: 'ضروري' },
                { value: 'low', label: 'غير عاجل' },
              ]}
            />
          </div>
        )}
      </form>

      {/* ================= 2. CLEAN SINGLE-ROW CONTROLS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* 3 Clear Status Tabs */}
        <div className="inline-flex items-center gap-1 rounded-xl bg-home-raised p-1">
          {(
            [
              { id: 'needed', label: 'مطلوب', count: counts.needed },
              { id: 'pending_stock', label: 'للخزين', count: counts.pendingStock },
              { id: 'stocked', label: 'تم التخزين', count: counts.stocked },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? 'bg-home-panel text-home-text shadow-2xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <span>{tab.label}</span>
              <span className="ms-1 opacity-60">{tab.count}</span>
            </button>
          ))}
        </div>

        {/* Filter & Practical Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Input
            allowClear
            prefix={<Search size={14} className="text-home-muted" />}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="بحث…"
            className="w-[140px]! sm:w-[170px]!"
          />

          <Select
            value={storeFilter}
            onChange={setStoreFilter}
            className="w-[130px]!"
            options={[
              { value: 'all', label: 'كل الجهات' },
              ...SHOPPING_STORE_CONTEXTS.map(s => ({ value: s.id, label: s.label })),
            ]}
          />

          <Tooltip title="استيراد النواقص من الخزين">
            <button
              type="button"
              disabled={busyId === 'import'}
              onClick={() => void handleImportShortages()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3 text-xs font-bold text-home-accent transition-colors hover:border-home-accent"
            >
              <PackagePlus size={15} />
              <span className="hidden sm:inline">من الخزين</span>
            </button>
          </Tooltip>

          <Dropdown
            trigger={['click']}
            placement="bottomLeft"
            menu={{
              items: [
                {
                  key: 'copy',
                  icon: <Copy size={15} />,
                  label: 'نسخ القائمة للمشاركة',
                  onClick: () => void handleCopyList(),
                },
                {
                  key: 'archive',
                  icon: <Archive size={15} />,
                  label: 'أرشفة المكتمل',
                  disabled: counts.pendingStock === 0 && counts.stocked === 0,
                  onClick: () => void handleArchiveCompleted(),
                },
              ],
            }}
          >
            <button
              type="button"
              aria-label="خيارات المشتريات"
              className="grid size-10 place-items-center rounded-xl border border-home-border bg-home-panel text-home-muted hover:border-home-accent hover:text-home-text"
            >
              <Ellipsis size={17} />
            </button>
          </Dropdown>
        </div>
      </div>

      {/* ================= 3. CLEAN GROUPED SHOPPING LIST ================= */}
      {loading ? (
        <div className="py-12 text-center text-sm text-home-muted">جارٍ تحميل المشتريات…</div>
      ) : groupedByStore.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-12 text-center">
          <span className="grid size-13 place-items-center rounded-2xl bg-rose-500/12 text-rose-500">
            <ShoppingBasket size={24} />
          </span>
          <h3 className="text-base font-extrabold text-home-text">
            {activeTab === 'needed'
              ? 'لا توجد نواقص مطلوبة حاليًا 🎉'
              : activeTab === 'pending_stock'
                ? 'لا توجد مشتريات بانتظار الإدخال للخزين'
                : 'لا توجد أصناف مخزّنة بعد'}
          </h3>
          {activeTab === 'needed' && (
            <button
              type="button"
              onClick={() => void handleImportShortages()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-4 py-2 text-xs font-bold text-home-accent hover:border-home-accent"
            >
              <PackagePlus size={15} />
              <span>استيراد نواقص الخزين</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groupedByStore.map(group => (
            <div key={group.id}>
              <div className="mb-2 flex items-center gap-2 px-1 text-xs font-extrabold text-home-muted">
                <span>{group.label}</span>
                <span className="rounded-full bg-home-raised px-2 py-0.5 text-[11px]">
                  {group.items.length}
                </span>
              </div>

              <ul className="divide-y divide-home-border overflow-hidden rounded-2xl border border-home-border bg-home-panel shadow-2xs">
                {group.items.map(item => {
                  const st = deriveShoppingState(item);
                  const checked = item.isBought || st === 'stocked';
                  const qty = formatShoppingQuantityBadge(item);
                  const receivable = canReceiveShoppingItem(item);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-home-raised/40"
                    >
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleToggleBought(item)}
                        aria-label={item.title}
                        className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                          checked
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-home-border text-transparent hover:border-emerald-500'
                        }`}
                      >
                        <Check size={12} />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-sm font-bold ${
                              checked ? 'text-home-muted line-through' : 'text-home-text'
                            }`}
                          >
                            {item.title}
                          </span>
                          {qty && (
                            <span className="rounded-md bg-home-raised px-2 py-0.5 text-[11px] font-bold text-home-muted">
                              {qty}
                            </span>
                          )}
                          {item.priority === 'high' && !checked && (
                            <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                              ضروري
                            </span>
                          )}
                          {checked && item.boughtByUserId && (
                            <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {currentUserId && item.boughtByUserId === currentUserId
                                ? 'اشتريته'
                                : `اشتراه ${participantProfiles[item.boughtByUserId] || 'عضو مشارك'}`}
                            </span>
                          )}
                        </div>
                        {item.notes && (
                          <div className="mt-0.5 truncate text-[11px] text-home-muted">{item.notes}</div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {receivable && (
                          <button
                            type="button"
                            onClick={() => setReceivingItem(item)}
                            className="inline-flex h-8 items-center gap-1 rounded-xl bg-home-selection px-2.5 text-xs font-bold text-home-selection-text transition-colors hover:brightness-95"
                          >
                            <PackageCheck size={14} />
                            <span>للخزين</span>
                          </button>
                        )}

                        <Popconfirm
                          title={`حذف «${item.title}»؟`}
                          okText="حذف"
                          cancelText="إلغاء"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => void handleDelete(item)}
                        >
                          <Tooltip title="حذف الصنف">
                            <button
                              type="button"
                              aria-label={`حذف ${item.title}`}
                              className="grid size-8 place-items-center rounded-lg text-home-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 size={15} />
                            </button>
                          </Tooltip>
                        </Popconfirm>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      {receivingItem && (
        <ShoppingReceiveModal
          item={receivingItem}
          inventoryItems={inventoryItems}
          onClose={() => setReceivingItem(null)}
          onSuccess={msg => message.success(msg)}
        />
      )}
    </section>
  );
};
