import React, { useMemo, useState } from 'react';
import { AutoComplete, Checkbox, DatePicker, Input, Select } from 'antd';
import dayjs from 'dayjs';
import { PackageCheck, X, AlertCircle, Layers } from 'lucide-react';
import {
  INVENTORY_LOCATIONS,
  numericInput,
  type InventoryItem,
} from '../inventory/inventoryModel';
import {
  normalizeShoppingKey,
  pendingStockQuantity,
  type ShoppingItem,
} from './shoppingModel';
import { receiveShoppingToInventory } from './shoppingRepository';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';

interface ShoppingReceiveModalProps {
  item: ShoppingItem;
  inventoryItems: InventoryItem[];
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

const makeOperationId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const ShoppingReceiveModal: React.FC<ShoppingReceiveModalProps> = ({
  item,
  inventoryItems,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const { isViewingShared, activeSharedOwnerId, currentActorName, mutateSharedRow } = useSharedHome();
  const linkedBatch = useMemo(() => {
    if (item.sourceInventoryItemId) {
      const byId = inventoryItems.find(inv => inv.id === item.sourceInventoryItemId);
      if (byId) return byId;
    }
    const key = normalizeShoppingKey(item.title);
    return inventoryItems.find(inv => normalizeShoppingKey(inv.name) === key) ?? null;
  }, [item, inventoryItems]);

  const defaultQty = useMemo(() => {
    const pending = pendingStockQuantity(item);
    if (pending !== null && pending > 0) return String(pending);
    return '1';
  }, [item]);

  const [operationId] = useState(makeOperationId);
  const [quantityInput, setQuantityInput] = useState(defaultQty);
  const [unit, setUnit] = useState(item.unit || linkedBatch?.unit || 'قطعة');
  const [location, setLocation] = useState(linkedBatch?.location || 'التموين');
  const [expiresOn, setExpiresOn] = useState(linkedBatch?.expiresOn || '');
  const [brand, setBrand] = useState(linkedBatch?.brand || '');
  const [totalCostInput, setTotalCostInput] = useState('');
  const [createNewBatch, setCreateNewBatch] = useState(
    !linkedBatch || linkedBatch.quantity === null
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const batchWillSplitAutomatically = useMemo(() => {
    if (!linkedBatch || createNewBatch) return false;
    const normExp = expiresOn.trim() || null;
    return (
      linkedBatch.location.trim() !== location.trim() ||
      (linkedBatch.expiresOn ?? null) !== normExp
    );
  }, [linkedBatch, createNewBatch, location, expiresOn]);

  const batchHasUnknownBaseline = Boolean(linkedBatch && linkedBatch.quantity === null);
  const batchHasUnitMismatch = Boolean(
    linkedBatch &&
      linkedBatch.unit.trim() &&
      unit.trim() &&
      normalizeShoppingKey(linkedBatch.unit) !== normalizeShoppingKey(unit)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsedQty = numericInput(quantityInput);
      if (parsedQty === null || parsedQty <= 0) {
        setError('أدخل كمية رقمية موجبة لإدخالها للمخزون.');
        return;
      }
      if (!unit.trim()) {
        setError('حدد وحدة الكمية (مثل: كجم، لتر، عبوة، قطعة).');
        return;
      }
      const parsedCost = totalCostInput.trim() ? numericInput(totalCostInput) : null;
      setSubmitting(true);

      if (isViewingShared) {
        const now = new Date().toISOString();
        const normExp = expiresOn.trim() || null;
        const shouldCreateNew =
          !linkedBatch ||
          createNewBatch ||
          batchHasUnknownBaseline ||
          batchHasUnitMismatch ||
          batchWillSplitAutomatically;
        const targetBatchId = shouldCreateNew ? makeOperationId() : linkedBatch!.id;
        const nextQty = shouldCreateNew
          ? parsedQty
          : Number(((linkedBatch!.quantity ?? 0) + parsedQty).toFixed(6));
        const nextState =
          nextQty === 0
            ? 'out'
            : linkedBatch?.lowThreshold !== null &&
                linkedBatch?.lowThreshold !== undefined &&
                nextQty <= linkedBatch.lowThreshold
              ? 'low'
              : 'available';

        const nextBatch: InventoryItem = shouldCreateNew
          ? {
              id: targetBatchId,
              householdItemId: item.householdItemId ?? linkedBatch?.householdItemId ?? null,
              brand: brand.trim() || '',
              name: item.title,
              category: item.category || linkedBatch?.category || '',
              location: location.trim() || 'غير محدد',
              quantity: nextQty,
              unit: unit.trim(),
              state: nextState,
              approximate: false,
              packageSize: null,
              packageUnit: '',
              expiresOn: normExp,
              useFirst: false,
              lowThreshold: linkedBatch?.lowThreshold ?? null,
              notes: note.trim(),
              lastCountedAt: now,
              history: [
                {
                  id: makeOperationId(),
                  at: now,
                  kind: 'purchase',
                  before: null,
                  after: nextQty,
                  unit: unit.trim(),
                  delta: parsedQty,
                  note: note.trim(),
                  performedByUserId: currentUserId,
                },
              ],
              createdAt: now,
              updatedAt: now,
            }
          : {
              ...linkedBatch!,
              brand: brand.trim() || linkedBatch!.brand || '',
              quantity: nextQty,
              state: nextState,
              lastCountedAt: now,
              history: [
                ...linkedBatch!.history,
                {
                  id: makeOperationId(),
                  at: now,
                  kind: 'purchase',
                  before: linkedBatch!.quantity,
                  after: nextQty,
                  unit: unit.trim(),
                  delta: parsedQty,
                  note: note.trim(),
                  performedByUserId: currentUserId,
                },
              ],
              updatedAt: now,
            };

        const receiptId = makeOperationId();
        const nextStocked = Number(((item.quantityStocked ?? 0) + parsedQty).toFixed(6));
        const nextShopping: ShoppingItem = {
          ...item,
          isBought: true,
          quantityPurchased: item.quantityPurchased ?? nextStocked,
          quantityStocked: nextStocked,
          boughtAt: item.boughtAt ?? now,
          boughtByUserId: item.boughtByUserId ?? currentUserId,
          updatedAt: now,
        };

        await mutateSharedRow('inventory_items', targetBatchId, 'upsert', nextBatch as unknown as Record<string, unknown>);
        await mutateSharedRow('shopping_items', item.id, 'upsert', nextShopping as unknown as Record<string, unknown>);
        await mutateSharedRow('stock_receipts', receiptId, 'upsert', {
          id: receiptId,
          shoppingItemId: item.id,
          inventoryItemId: targetBatchId,
          operationId,
          quantityAdded: parsedQty,
          unit: unit.trim(),
          location: location.trim() || 'غير محدد',
          expiresOn: normExp,
          totalCost: parsedCost,
          receivedByUserId: currentUserId,
          createdAt: now,
        });

        if (user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName: currentActorName,
              kind: 'shopping_stocked',
              title: 'تم التخزين في الخزين',
              detail: `أدخل ${parsedQty} ${unit.trim()} من «${item.title}» إلى ${location.trim() || 'الخزين'}`,
              entityType: 'inventory',
              entityId: targetBatchId,
              targetRoute: '/home/inventory',
              itemName: item.title,
              locationName: location.trim() || 'الخزين',
            },
            activeSharedOwnerId ?? user.id
          );
        }

        onSuccess?.(`تم إدخال ${parsedQty} ${unit.trim()} من «${item.title}» إلى ${nextBatch.location}`);
        onClose();
        return;
      }

      const result = await receiveShoppingToInventory({
        shoppingItemId: item.id,
        operationId,
        quantityAdded: parsedQty,
        unit: unit.trim(),
        location: location.trim() || 'غير محدد',
        expiresOn: expiresOn.trim() || null,
        brand: brand.trim() || undefined,
        totalCost: parsedCost,
        targetInventoryItemId: linkedBatch?.id ?? null,
        createNewBatch:
          createNewBatch || batchHasUnknownBaseline || batchHasUnitMismatch,
        note: note.trim() || undefined,
      });
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'shopping_stocked',
            title: 'تم التخزين في الخزين',
            detail: `أدخل ${result.receipt.quantityAdded} ${result.receipt.unit} من «${item.title}» إلى ${result.inventoryItem.location}`,
            entityType: 'inventory',
            entityId: result.inventoryItem.id,
            targetRoute: '/home/inventory',
            itemName: item.title,
            locationName: result.inventoryItem.location,
          },
          user.id
        );
      }
      onSuccess?.(
        `تم إدخال ${result.receipt.quantityAdded} ${result.receipt.unit} من «${item.title}» إلى ${result.inventoryItem.location}`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إدخال الصنف للمخزون');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <PackageCheck size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                إدخال للمخزون: {item.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مراجعة الكمية الفعلية ومكان التخزين وتاريخ الصلاحية قبل تحديث الخزين
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {linkedBatch ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200">
                <span>دفعة موجودة في الخزين: {linkedBatch.name}</span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] dark:bg-slate-700">
                  {linkedBatch.location}
                </span>
              </div>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                الرصيد الحالي:{' '}
                {linkedBatch.quantity === null
                  ? 'غير محدد (سيتم إنشاء دفعة جديدة بأرقام مؤكدة)'
                  : `${linkedBatch.quantity} ${linkedBatch.unit}`}
                {linkedBatch.expiresOn ? ` • صلاحية: ${linkedBatch.expiresOn}` : ''}
              </p>
              {batchWillSplitAutomatically && (
                <p className="mt-1.5 flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                  <Layers size={13} />
                  نظراً لاختلاف المكان أو تاريخ الصلاحية، سيتم إنشاء دفعة مستقلة تلقائياً.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
              سيتم إنشاء دفعة جديدة لهذا الصنف في الخزين وتسجيل عملية الاستلام تلقائياً.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-home-muted">
                الكمية المشتراة للمخزون *
              </label>
              <Input
                inputMode="decimal"
                value={quantityInput}
                onChange={e => setQuantityInput(e.target.value)}
                placeholder="مثال: 2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-home-muted">
                الوحدة *
              </label>
              <AutoComplete
                className="w-full"
                value={unit}
                onChange={setUnit}
                options={['كيلو', 'جرام', 'لتر', 'كيس', 'قطعة', 'علبة', 'برطمان', 'زجاجة'].map(value => ({ value }))}
                placeholder="كجم / لتر / علبة / كيس"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-home-muted">
                مكان التخزين
              </label>
              <Select
                className="w-full"
                value={location}
                onChange={setLocation}
                options={[...new Set([...INVENTORY_LOCATIONS, location])].map(loc => ({
                  value: loc,
                  label: loc,
                }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-home-muted">
                تاريخ الصلاحية (اختياري)
              </label>
              <DatePicker
                className="w-full"
                format="YYYY-MM-DD"
                placeholder="اختر التاريخ"
                value={expiresOn ? dayjs(expiresOn, 'YYYY-MM-DD') : null}
                onChange={d => setExpiresOn(d ? d.format('YYYY-MM-DD') : '')}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-home-muted">
                الماركة (اختياري)
              </label>
              <Input
                value={brand}
                onChange={e => setBrand(e.target.value)}
                placeholder="مثال: جهينة، المراعي…"
                maxLength={120}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-home-muted">
                التكلفة الإجمالية (ج.م — اختياري)
              </label>
              <Input
                inputMode="decimal"
                value={totalCostInput}
                onChange={e => setTotalCostInput(e.target.value)}
                placeholder="مثال: 85"
              />
            </div>
          </div>

          {linkedBatch && !batchHasUnknownBaseline && !batchHasUnitMismatch && (
            <Checkbox
              checked={createNewBatch}
              onChange={e => setCreateNewBatch(e.target.checked)}
              className="text-xs!"
            >
              إنشاء دفعة منفصلة في الخزين بدلاً من الإضافة للدفعة الحالية
            </Checkbox>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-home-muted">
              ملاحظة الجرد (اختياري)
            </label>
            <Input
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="مثال: عبوة عرض العيلة"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              <PackageCheck size={15} />
              <span>{submitting ? 'جارٍ الإدخال...' : 'تأكيد الإدخال للمخزون'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
