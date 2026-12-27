import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  Layers,
  PackageCheck,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { DatePicker } from '../../../components/ui/date-picker';
import { Input } from '../../../components/ui/input';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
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

const COMMON_UNITS = ['كيلو', 'جرام', 'لتر', 'كيس', 'قطعة', 'علبة', 'برطمان', 'زجاجة'];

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
  const [expiresOn, setExpiresOn] = useState<string | null>(linkedBatch?.expiresOn || null);
  const [brand, setBrand] = useState(linkedBatch?.brand || '');
  const [totalCostInput, setTotalCostInput] = useState('');
  const [createNewBatch, setCreateNewBatch] = useState(
    !linkedBatch || linkedBatch.quantity === null
  );
  const [note, setNote] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setShowExtra(false);
  }, [item.id]);

  const optionalFilledCount = [
    expiresOn,
    brand.trim(),
    totalCostInput.trim(),
    note.trim(),
  ].filter(Boolean).length;

  const locationChoices = useMemo(
    () => [...new Set([...INVENTORY_LOCATIONS, location].filter(Boolean))],
    [location]
  );

  const batchWillSplitAutomatically = useMemo(() => {
    if (!linkedBatch || createNewBatch) return false;
    const normExp = expiresOn?.trim() || null;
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
        setError('حدد وحدة الكمية (مثل: كيلو، لتر، علبة، كيس).');
        return;
      }
      const parsedCost = totalCostInput.trim() ? numericInput(totalCostInput) : null;
      setSubmitting(true);

      if (isViewingShared) {
        const now = new Date().toISOString();
        const normExp = expiresOn?.trim() || null;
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
        expiresOn: expiresOn?.trim() || null,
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
    <ResponsiveOverlay
      open
      kind="form"
      onOpenChange={next => {
        if (!next && !submitting) onClose();
      }}
      title={`إدخال للخزين: ${item.title}`}
      description="راجع الكمية ومكان التخزين وتاريخ الصلاحية قبل تحديث خزين البيت."
      icon={
        <IconBadge tone="primary" size="md">
          <PackageCheck />
        </IconBadge>
      }
      desktopClassName="max-w-xl"
      footer={
        <div dir="rtl" className="flex w-full flex-col gap-2.5">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={onClose}
              className="h-11"
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              form="shopping-receive-form"
              disabled={submitting}
              className="h-11 flex-1 sm:flex-none sm:px-6"
            >
              <PackageCheck className="size-4" />
              <span>{submitting ? 'جارٍ الإدخال…' : 'تأكيد الإدخال للخزين'}</span>
            </Button>
          </div>
        </div>
      }
    >
      <form id="shopping-receive-form" onSubmit={handleSubmit} className="flex flex-col gap-4" data-vaul-no-drag>
        {linkedBatch ? (
          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-foreground">
              <span>دفعة موجودة في الخزين: {linkedBatch.name}</span>
              <Badge variant="secondary">{linkedBatch.location}</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              الرصيد الحالي:{' '}
              {linkedBatch.quantity === null
                ? 'غير محدد (سيتم إنشاء دفعة جديدة بأرقام مؤكدة)'
                : `${linkedBatch.quantity} ${linkedBatch.unit}`}
              {linkedBatch.expiresOn ? ` · صلاحية: ${linkedBatch.expiresOn}` : ''}
            </p>
            {batchWillSplitAutomatically && (
              <p className="mt-1.5 flex items-center gap-1.5 font-semibold text-warning">
                <Layers className="size-3.5 shrink-0" />
                <span>نظرًا لاختلاف المكان أو تاريخ الصلاحية، سيتم إنشاء دفعة مستقلة تلقائيًا.</span>
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-primary/25 bg-primary/8 px-3.5 py-3 text-xs font-semibold text-primary">
            سيتم إنشاء دفعة جديدة لهذا الصنف في الخزين وتسجيل عملية الاستلام تلقائيًا.
          </div>
        )}

        {/* Compact 2-Column Quantity & Unit (even on mobile) */}
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
              <span className="inline-flex items-center gap-1">
                <span>الكمية</span>
                <span className="font-bold text-danger-base" aria-hidden="true">*</span>
                <span className="rounded-full bg-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
              </span>
              <Input
                inputMode="decimal"
                value={quantityInput}
                onChange={e => setQuantityInput(e.target.value)}
                placeholder="مثال: 2"
                required
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
              <span className="inline-flex items-center gap-1">
                <span>الوحدة</span>
                <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              </span>
              <Input
                value={unit}
                onChange={e => setUnit(e.target.value)}
                placeholder="كيلو / لتر / علبة"
              />
            </label>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pt-0.5">
            {COMMON_UNITS.map(u => {
              const active = unit.trim() === u;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={cn(
                    'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                  )}
                >
                  {u}
                </button>
              );
            })}
          </div>
        </div>

        {/* Storage Location Chips */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-text-primary">مكان التخزين</span>
          <div className="flex items-center gap-2 overflow-x-auto snap-x no-scrollbar pb-0.5">
            {locationChoices.map(loc => {
              const active = location === loc;
              return (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocation(loc)}
                  className={cn(
                    'snap-start min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-bold transition-all active:scale-[0.97] cursor-pointer',
                    active
                      ? 'border-space-border bg-space-soft text-space-text shadow-2xs'
                      : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                  )}
                >
                  {loc}
                </button>
              );
            })}
          </div>
        </div>

        {/* Collapsible Optional Details */}
        <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
          <button
            type="button"
            onClick={() => setShowExtra(v => !v)}
            aria-expanded={showExtra}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <span>تفاصيل إضافية (اختياري)</span>
              {optionalFilledCount > 0 && (
                <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                  {optionalFilledCount}
                </span>
              )}
            </span>
            <ChevronDown
              className={cn(
                'size-4 text-text-muted transition-transform duration-200',
                showExtra && 'rotate-180'
              )}
            />
          </button>

          {showExtra && (
            <div className="flex flex-col gap-3.5 border-t border-border-default p-4">
              {/* Expiry Arabic DatePicker */}
              <div className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-text-muted" />
                  تاريخ الصلاحية
                </span>
                <DatePicker
                  ariaLabel="تاريخ الصلاحية"
                  value={expiresOn}
                  onChange={setExpiresOn}
                  placeholder="اختر تاريخ الصلاحية…"
                />
              </div>

              {/* Brand & Cost */}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                  <span>الماركة</span>
                  <Input
                    value={brand}
                    onChange={e => setBrand(e.target.value)}
                    placeholder="جهينة، المراعي…"
                    maxLength={120}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                  <span>التكلفة الإجمالية (ج.م)</span>
                  <Input
                    inputMode="decimal"
                    value={totalCostInput}
                    onChange={e => setTotalCostInput(e.target.value)}
                    placeholder="مثال: 85"
                  />
                </label>
              </div>

              {linkedBatch && !batchHasUnknownBaseline && !batchHasUnitMismatch && (
                <button
                  type="button"
                  onClick={() => setCreateNewBatch(v => !v)}
                  className="flex min-h-11 items-center gap-2.5 rounded-2xl border border-border-default bg-bg-surface px-3.5 py-2.5 text-start text-xs font-semibold text-text-primary transition-colors hover:border-space-border cursor-pointer"
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-lg border transition-colors',
                      createNewBatch
                        ? 'border-space-primary bg-space-primary text-space-primary-fg'
                        : 'border-border-default bg-bg-surface text-transparent'
                    )}
                  >
                    <Check className="size-3.5" />
                  </span>
                  <span>إنشاء دفعة منفصلة في الخزين بدلاً من الإضافة للدفعة الحالية</span>
                </button>
              )}

              <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                <span>ملاحظة الجرد</span>
                <Input
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="مثال: عبوة عرض العيلة"
                />
              </label>
            </div>
          )}
        </div>
      </form>
    </ResponsiveOverlay>
  );
};
