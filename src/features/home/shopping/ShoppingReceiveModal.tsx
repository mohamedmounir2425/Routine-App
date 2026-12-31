import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Layers,
  MapPin,
  PackageCheck,
  StickyNote,
  Tag,
} from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { DatePicker } from '../../../components/ui/date-picker';
import { Input } from '../../../components/ui/input';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  numericInput,
  type InventoryItem,
} from '../inventory/inventoryModel';
import {
  CreatableChipPicker,
  CurrencyField,
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSummaryPill,
  HomeToggleCard,
  QuantityUnitField,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import {
  addCustomLocation,
  getVisibleLocations,
  useHomePreferences,
} from '../homePreferences';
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
  initialEstimatedCost?: number | null;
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
  initialEstimatedCost,
  onClose,
  onSuccess,
}) => {
  const prefs = useHomePreferences();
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
  const [totalCostInput, setTotalCostInput] = useState(() => {
    const pre = initialEstimatedCost ?? item.estimatedPrice ?? null;
    return pre !== null && Number.isFinite(pre) && pre > 0 ? String(pre) : '';
  });
  const [createNewBatch, setCreateNewBatch] = useState(
    !linkedBatch || linkedBatch.quantity === null
  );
  const [note, setNote] = useState('');
  const focus = useFormFocusSection<'qty' | 'location' | 'expiry' | 'brand' | 'batch'>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    focus.resetFocus(null);
  }, [item.id]);

  const locationChoices = useMemo(
    () => [...new Set([...getVisibleLocations(prefs), location].filter(Boolean))],
    [prefs, location]
  );

  const unitCostEstimate = useMemo(() => {
    const qty = Number(quantityInput.trim().replace(/[٫,]/g, '.'));
    const cost = Number(totalCostInput.trim().replace(/[٫,]/g, '.'));
    if (Number.isFinite(qty) && qty > 0 && Number.isFinite(cost) && cost > 0) {
      return Math.round((cost / qty) * 100) / 100;
    }
    return null;
  }, [quantityInput, totalCostInput]);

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
      <form id="shopping-receive-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0" data-vaul-no-drag>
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

        {(() => {
          const hasExpiry = Boolean(expiresOn);
          const hasBrand = Boolean(brand.trim() || totalCostInput.trim());
          const hasBatch = Boolean(
            note.trim() ||
              (linkedBatch && !batchHasUnknownBaseline && !batchHasUnitMismatch && createNewBatch)
          );

          const showExpiry = hasExpiry || focus.activeSection === 'expiry';
          const showBrand = hasBrand || focus.activeSection === 'brand';
          const showBatch = hasBatch || focus.activeSection === 'batch';

          return (
            <>
              <HomeFocusSection
                title="الكمية والوحدة"
                icon={<PackageCheck />}
                open={focus.isOpen('qty')}
                onOpen={() => focus.openSection('qty')}
                onDone={() => focus.closeSection('qty')}
                summary={
                  <HomeSummaryPill tone="primary">
                    {quantityInput.trim() || '—'} {unit.trim()}
                  </HomeSummaryPill>
                }
              >
                <QuantityUnitField
                  label="الكمية والوحدة"
                  itemName={item.title}
                  required
                  allowEmpty={false}
                  quantity={quantityInput}
                  unit={unit}
                  onQuantityChange={setQuantityInput}
                  onUnitChange={setUnit}
                  placeholder="مثال: 2"
                />
              </HomeFocusSection>

              <HomeFocusSection
                title="مكان التخزين"
                icon={<MapPin />}
                open={focus.isOpen('location')}
                onOpen={() => focus.openSection('location')}
                onDone={() => focus.closeSection('location')}
                summary={<HomeSummaryPill>{location}</HomeSummaryPill>}
              >
                <CreatableChipPicker
                  options={locationChoices.map(loc => ({ value: loc, label: loc }))}
                  value={location}
                  onChange={next => {
                    if (typeof next === 'string') setLocation(next);
                  }}
                  onCreateNew={raw => addCustomLocation(raw)}
                  createLabel="مكان جديد"
                  createPlaceholder="مثال: دولاب المطبخ، ضلفة التوابل…"
                />
              </HomeFocusSection>

              {showExpiry && (
                <HomeFocusSection
                  title="تاريخ الصلاحية"
                  icon={<Calendar />}
                  open={focus.isOpen('expiry')}
                  onOpen={() => focus.openSection('expiry')}
                  onDone={() => focus.closeSection('expiry')}
                  onClear={() => setExpiresOn(null)}
                  isEmptyOptional={!hasExpiry}
                  summary={
                    expiresOn ? (
                      <HomeSummaryPill tone="warning">{expiresOn}</HomeSummaryPill>
                    ) : undefined
                  }
                >
                  <DatePicker
                    ariaLabel="تاريخ الصلاحية"
                    presetContext="expiry"
                    value={expiresOn}
                    onChange={setExpiresOn}
                    placeholder="اختر تاريخ الصلاحية…"
                  />
                </HomeFocusSection>
              )}

              {showBrand && (
                <HomeFocusSection
                  title="الماركة والتكلفة"
                  icon={<Tag />}
                  desktopMaxWidth="max-w-lg"
                  open={focus.isOpen('brand')}
                  onOpen={() => focus.openSection('brand')}
                  onDone={() => focus.closeSection('brand')}
                  onClear={() => {
                    setBrand('');
                    setTotalCostInput('');
                  }}
                  isEmptyOptional={!hasBrand}
                  summary={
                    <>
                      {brand.trim() && <HomeSummaryPill>{brand.trim()}</HomeSummaryPill>}
                      {totalCostInput.trim() && (
                        <HomeSummaryPill tone="success">
                          {totalCostInput.trim()} {prefs.smartDefaults.currency}
                        </HomeSummaryPill>
                      )}
                    </>
                  }
                >
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                      <span>الماركة</span>
                      <Input
                        value={brand}
                        onChange={e => setBrand(e.target.value)}
                        placeholder="جهينة، المراعي…"
                        maxLength={120}
                      />
                    </label>
                    <CurrencyField
                      label="التكلفة الإجمالية"
                      value={totalCostInput}
                      onChange={setTotalCostInput}
                      helperText={
                        unitCostEstimate !== null && unit.trim() ? (
                          <span className="font-bold text-space-text tabular-nums">
                            ≈ {unitCostEstimate} {prefs.smartDefaults.currency} / {unit.trim()}
                          </span>
                        ) : undefined
                      }
                    />
                  </div>
                </HomeFocusSection>
              )}

              {showBatch && (
                <HomeFocusSection
                  title="دفعة منفصلة وملاحظة"
                  icon={<StickyNote />}
                  open={focus.isOpen('batch')}
                  onOpen={() => focus.openSection('batch')}
                  onDone={() => focus.closeSection('batch')}
                  onClear={() => {
                    setNote('');
                    setCreateNewBatch(false);
                  }}
                  isEmptyOptional={!hasBatch}
                  summary={
                    <>
                      {linkedBatch && !batchHasUnknownBaseline && !batchHasUnitMismatch && createNewBatch && (
                        <HomeSummaryPill tone="primary">دفعة منفصلة</HomeSummaryPill>
                      )}
                      {note.trim() && (
                        <HomeSummaryPill className="max-w-[180px]">{note.trim()}</HomeSummaryPill>
                      )}
                    </>
                  }
                >
                  {linkedBatch && !batchHasUnknownBaseline && !batchHasUnitMismatch && (
                    <HomeToggleCard
                      checked={createNewBatch}
                      onChange={setCreateNewBatch}
                      label="إنشاء دفعة منفصلة في الخزين"
                      description="بدلاً من الإضافة إلى الرصيد الحالي لنفس الصنف"
                      icon={<Layers />}
                    />
                  )}

                  <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                    <span>ملاحظة الجرد</span>
                    <Input
                      value={note}
                      onChange={e => setNote(e.target.value)}
                      placeholder="مثال: عبوة عرض العيلة"
                    />
                  </label>
                </HomeFocusSection>
              )}

              <HomeSectionLauncher
                title="إضافة تفاصيل الاستلام:"
                items={[
                  ...(!showExpiry
                    ? [{ key: 'expiry', label: 'تاريخ الصلاحية', onOpen: () => focus.openSection('expiry') }]
                    : []),
                  ...(!showBrand
                    ? [{ key: 'brand', label: 'الماركة والتكلفة', onOpen: () => focus.openSection('brand') }]
                    : []),
                  ...(!showBatch
                    ? [{ key: 'batch', label: 'دفعة منفصلة وملاحظة', onOpen: () => focus.openSection('batch') }]
                    : []),
                ]}
              />
            </>
          );
        })()}
      </form>
    </ResponsiveOverlay>
  );
};
