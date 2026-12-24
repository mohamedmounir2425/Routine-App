import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  Flame,
  History,
  PackagePlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { db } from '../../../db/database';
import { cn } from '../../../lib/utils';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { DatePicker } from '../../../components/ui/date-picker';
import { Input } from '../../../components/ui/input';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import {
  ConfirmOverlay,
  ResponsiveOverlay,
} from '../../../components/ui/ResponsiveOverlay';
import { Tabs, TabsList, TabsTrigger } from '../../../components/ui/tabs';
import { Textarea } from '../../../components/ui/textarea';
import { normalizeFoodText } from '../recipes/recipeModel';
import { getCategoryVisual } from '../components/HomeCategoryVisuals';
import {
  emptyInventory,
  INVENTORY_LOCATIONS,
  numericInput,
  type InventoryDraft,
  type InventoryItem,
  type InventoryMode,
} from './inventoryModel';
import { deleteInventory, saveInventoryBatch } from './inventoryRepository';
import { saveHouseholdItem } from './householdItemRepository';
import type { HouseholdItem } from './householdItemModel';

const UNIT_SUGGESTIONS = ['كيلو', 'جرام', 'لتر', 'كيس', 'قطعة', 'علبة', 'برطمان'];
const CATEGORY_SUGGESTIONS = [
  'بقالة ومؤن',
  'ألبان',
  'لحوم ودواجن',
  'خضروات وفواكه',
  'مجمدات',
  'توابل ومشروبات',
  'منظفات',
];

const STATE_OPTIONS = [
  { value: 'unknown', label: 'غير معروفة' },
  { value: 'available', label: 'متوفر' },
  { value: 'low', label: 'قليل' },
  { value: 'out', label: 'نفد' },
] as const;

export function InventoryDialog({
  original,
  onClose,
  onSaved,
}: {
  original?: InventoryItem;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const [draft, setDraft] = useState<InventoryDraft>(original ?? emptyInventory());
  const [quantity, setQuantity] = useState(original?.quantity?.toString() ?? '');
  const [catalogItem, setCatalogItem] = useState<HouseholdItem | undefined>(undefined);
  const [targetQuantityText, setTargetQuantityText] = useState('');
  const [unitPriceText, setUnitPriceText] = useState('');
  const [mode, setMode] = useState<InventoryMode>('count');
  const [showExtra, setShowExtra] = useState(Boolean(original));
  const [showHistory, setShowHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'close' | 'delete' | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      if (!original) return;
      const found = original.householdItemId
        ? await db.householdItems.get(original.householdItemId)
        : await db.householdItems
            .where('normalizedName')
            .equals(normalizeFoodText(original.name))
            .first();
      if (active && found) {
        setCatalogItem(found);
        setTargetQuantityText(
          found.targetQuantity !== null ? String(found.targetQuantity) : ''
        );
        setUnitPriceText(
          found.estimatedUnitPrice !== null ? String(found.estimatedUnitPrice) : ''
        );
      }
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, [original]);

  const update = <K extends keyof InventoryDraft>(
    key: K,
    value: InventoryDraft[K]
  ) => {
    setDraft(current => ({ ...current, [key]: value }));
    setDirty(true);
  };

  const requestClose = () => {
    if (busy) return;
    if (dirty) setConfirmation('close');
    else onClose();
  };

  const submit = async () => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const parsed = numericInput(quantity);
      const targetQuantity = targetQuantityText.trim()
        ? numericInput(targetQuantityText)
        : null;
      const estimatedUnitPrice = unitPriceText.trim()
        ? numericInput(unitPriceText)
        : null;

      const [saved] = await saveInventoryBatch([
        {
          draft: {
            ...draft,
            quantity: parsed,
            state:
              parsed === 0
                ? 'out'
                : parsed !== null
                  ? draft.state === 'low'
                    ? 'low'
                    : 'available'
                  : draft.state,
          },
          original,
          mode,
        },
      ]);

      if (saved && (targetQuantity !== null || estimatedUnitPrice !== null || catalogItem)) {
        const linked = saved.householdItemId
          ? await db.householdItems.get(saved.householdItemId)
          : catalogItem;
        if (linked) {
          await saveHouseholdItem(
            {
              name: linked.name,
              category: draft.category || linked.category,
              defaultUnit: draft.unit || linked.defaultUnit,
              lowThreshold: draft.lowThreshold ?? linked.lowThreshold,
              targetQuantity,
              estimatedUnitPrice,
            },
            linked
          );
        }
      }
      onSaved('تم حفظ الصنف وسجل التغيير.');
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر الحفظ.');
    } finally {
      setBusy(false);
    }
  };

  const locationChoices = [
    ...new Set([...INVENTORY_LOCATIONS, draft.location].filter(Boolean)),
  ];

  return (
    <>
      <ResponsiveOverlay
        open
        onOpenChange={next => {
          if (!next) requestClose();
        }}
        title={original ? 'تحديث الصنف' : 'إضافة صنف للخزين'}
        description="اترك الكمية فارغة إذا لم تكن متأكدًا الآن. لكل دفعة بصلاحية مختلفة سجل مستقل."
        icon={
          <IconBadge tone="primary" size="md">
            {original ? <Pencil /> : <PackagePlus />}
          </IconBadge>
        }
        desktopClassName="max-w-2xl"
        onKeyDown={event => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            void submit();
          }
        }}
        footer={
          <div className="flex w-full flex-col gap-2.5">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
              >
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-1 items-center gap-2">
                <Button
                  type="submit"
                  form="inventory-dialog-form"
                  disabled={busy}
                  className="h-11 flex-1 sm:flex-none sm:px-6"
                >
                  <Check className="size-4" />
                  <span>{busy ? 'جارٍ الحفظ…' : 'حفظ الصنف'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={requestClose}
                  className="h-11"
                >
                  إلغاء
                </Button>
              </div>
              {original && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setConfirmation('delete')}
                  className="h-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                  <span>حذف</span>
                </Button>
              )}
            </div>
          </div>
        }
      >
        <form
          id="inventory-dialog-form"
          className="flex flex-col gap-4"
          onSubmit={event => {
            event.preventDefault();
            void submit();
          }}
        >
          {original && (
            <div className="flex flex-col gap-2">
              <Tabs
                dir="rtl"
                value={mode}
                onValueChange={val => {
                  const next = val as InventoryMode;
                  setMode(next);
                  if (next === 'purchase') {
                    setQuantity('');
                    update('state', 'available');
                  } else {
                    setQuantity(original.quantity?.toString() ?? '');
                  }
                }}
              >
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="count">جرد الموجود</TabsTrigger>
                  <TabsTrigger value="purchase">إضافة مشتريات</TabsTrigger>
                  <TabsTrigger value="edit">تصحيح بيانات</TabsTrigger>
                </TabsList>
              </Tabs>
              <p className="text-xs text-muted-foreground">
                {mode === 'purchase'
                  ? 'الكمية المدخلة تُضاف للموجود بشرط معرفة الكمية السابقة وتطابق الوحدة.'
                  : mode === 'count'
                    ? 'الكمية المدخلة تستبدل آخر كمية مسجلة مع توثيق الجرد.'
                    : 'تصحيح البيانات يحدث الاسم أو المكان بدون تغيير تاريخ آخر جرد.'}
              </p>
            </div>
          )}

          {/* Primary Name + Brand */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
              <span>اسم الصنف *</span>
              <Input
                autoFocus
                required
                maxLength={160}
                value={draft.name}
                onChange={e => update('name', e.target.value)}
                placeholder="مثال: لبن، أرز، زيت زيتون…"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
              <span>الماركة (اختياري)</span>
              <Input
                maxLength={120}
                value={draft.brand ?? ''}
                onChange={e => update('brand', e.target.value)}
                placeholder="مثال: جهينة، المراعي…"
              />
            </label>
          </div>

          {/* Quantity + Unit with quick unit chips */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
              <span>{mode === 'purchase' ? 'الكمية المشتراة' : 'الكمية الموجودة'}</span>
              <Input
                inputMode="decimal"
                value={quantity}
                onChange={e => {
                  setQuantity(e.target.value);
                  setDirty(true);
                }}
                placeholder="اتركها فارغة إذا كانت غير معروفة"
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                <span>الوحدة</span>
                <Input
                  aria-label="وحدة الصنف"
                  value={draft.unit}
                  onChange={e => update('unit', e.target.value)}
                  placeholder="كيلو، لتر، علبة…"
                />
              </label>
              <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pt-0.5">
                {UNIT_SUGGESTIONS.map(u => {
                  const active = draft.unit.trim() === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      onClick={() => update('unit', u)}
                      className={cn(
                        'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-primary/40 bg-primary/12 text-primary'
                          : 'border-border bg-muted/50 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {u}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* State selector when quantity is left empty */}
          {!quantity.trim() && mode !== 'purchase' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-foreground">حالة التوفر</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STATE_OPTIONS.map(opt => {
                  const active = draft.state === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('state', opt.value)}
                      className={cn(
                        'min-h-11 rounded-xl border px-3 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer',
                        active
                          ? 'border-primary bg-primary/12 text-primary shadow-2xs'
                          : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Storage Location Snap Strip + Custom Location Input */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-foreground">مكان التخزين</span>
            <div className="flex items-center gap-2 overflow-x-auto snap-x no-scrollbar pb-0.5">
              {locationChoices.map(loc => {
                const active = draft.location === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => update('location', loc)}
                    className={cn(
                      'snap-start min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-bold transition-all active:scale-[0.97] cursor-pointer',
                      active
                        ? 'border-primary bg-primary/12 text-primary shadow-2xs'
                        : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Optional Details: Expiry, Par Level, Price, Notes */}
          <div className="overflow-hidden rounded-2xl border border-border bg-muted/25">
            <button
              type="button"
              onClick={() => setShowExtra(v => !v)}
              aria-expanded={showExtra}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-foreground transition-colors hover:bg-muted/50 cursor-pointer"
            >
              <span>الصلاحية وحد الكفاية والتنبيهات (اختياري)</span>
              <ChevronDown
                className={cn(
                  'size-4 text-muted-foreground transition-transform duration-200',
                  showExtra && 'rotate-180'
                )}
              />
            </button>

            {showExtra && (
              <div className="flex flex-col gap-3.5 border-t border-border/70 p-4">
                <div className="flex flex-col gap-1.5">
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span>التصنيف</span>
                    <Input
                      maxLength={120}
                      value={draft.category}
                      onChange={e => update('category', e.target.value)}
                      placeholder="ألبان، بقالة ومؤن، مجمدات…"
                    />
                  </label>
                  <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pt-0.5">
                    {CATEGORY_SUGGESTIONS.map(cat => {
                      const vis = getCategoryVisual(cat);
                      const CatIcon = vis.icon;
                      const active = draft.category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => update('category', cat)}
                          className={cn(
                            'snap-start inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                            active
                              ? vis.chipActiveClass
                              : 'border-border bg-card text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <CatIcon className={cn('size-3 shrink-0', !active && vis.iconClass)} />
                          <span>{cat}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="size-3.5 text-muted-foreground" />
                      تاريخ الصلاحية
                    </span>
                    <DatePicker
                      ariaLabel="تاريخ الصلاحية"
                      value={draft.expiresOn}
                      onChange={val => update('expiresOn', val)}
                      placeholder="اختر تاريخ الصلاحية…"
                    />
                  </div>
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span>التنبيه عند كمية</span>
                    <Input
                      inputMode="decimal"
                      value={draft.lowThreshold ?? ''}
                      onChange={e => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          update('lowThreshold', null);
                          return;
                        }
                        const num = Number(raw);
                        if (!Number.isNaN(num) && num >= 0) update('lowThreshold', num);
                      }}
                      placeholder="بنفس وحدة الصنف"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span>حد الكفاية في البيت (Par Level)</span>
                    <Input
                      inputMode="decimal"
                      value={targetQuantityText}
                      onChange={e => {
                        setTargetQuantityText(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="المفروض توافره دائمًا"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span>السعر التقديري للوحدة (ج.م)</span>
                    <Input
                      inputMode="decimal"
                      value={unitPriceText}
                      onChange={e => {
                        setUnitPriceText(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="لتقدير تكلفة النواقص"
                    />
                  </label>
                </div>

                {/* Tactile Boolean Toggles */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={draft.useFirst}
                    onClick={() => update('useFirst', !draft.useFirst)}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all cursor-pointer',
                      draft.useFirst
                        ? 'border-warning/50 bg-warning/14 text-warning'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Flame className="size-3.5" />
                    <span>استخدم أولًا</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={draft.approximate}
                    onClick={() => update('approximate', !draft.approximate)}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all cursor-pointer',
                      draft.approximate
                        ? 'border-primary/45 bg-primary/12 text-primary'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Check className="size-3.5" />
                    <span>الكمية تقريبية</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span>حجم العبوة (اختياري)</span>
                    <Input
                      type="number"
                      min={0.001}
                      step="any"
                      value={draft.packageSize ?? ''}
                      onChange={e =>
                        update(
                          'packageSize',
                          e.target.value === '' ? null : Number(e.target.value)
                        )
                      }
                      placeholder="مثال: 0.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                    <span>وحدة حجم العبوة</span>
                    <Input
                      maxLength={120}
                      value={draft.packageUnit}
                      onChange={e => update('packageUnit', e.target.value)}
                      placeholder="كيلو، لتر…"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                  <span>ملاحظات</span>
                  <Textarea
                    rows={2}
                    maxLength={4000}
                    value={draft.notes}
                    onChange={e => update('notes', e.target.value)}
                    placeholder="أي تفاصيل إضافية عن الصنف أو التخزين…"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Audit History Section */}
          {original && original.history.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-border bg-muted/20">
              <button
                type="button"
                onClick={() => setShowHistory(v => !v)}
                aria-expanded={showHistory}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-foreground hover:bg-muted/40 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <History className="size-4 text-primary" />
                  <span>سجل الجرد والتغييرات</span>
                  <Badge variant="secondary" className="tabular-nums">
                    {original.history.length}
                  </Badge>
                </span>
                <ChevronDown
                  className={cn(
                    'size-4 text-muted-foreground transition-transform duration-200',
                    showHistory && 'rotate-180'
                  )}
                />
              </button>
              {showHistory && (
                <div className="flex flex-col gap-2 border-t border-border/70 p-4">
                  <p className="text-[11px] text-muted-foreground">
                    الفروق تقديرية، ولا تثبت الاستهلاك الفعلي مع وجود مشتريات أو هدر غير مسجلين.
                  </p>
                  <ol className="flex max-h-48 flex-col gap-2 overflow-y-auto">
                    {[...original.history].reverse().map(entry => (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="soft">
                            {entry.kind === 'count'
                              ? 'جرد'
                              : entry.kind === 'purchase'
                                ? 'مشتريات'
                                : 'تصحيح'}
                          </Badge>
                          <span className="text-muted-foreground">
                            {new Date(entry.at).toLocaleString('ar-EG')}
                          </span>
                        </div>
                        <span className="font-bold tabular-nums text-foreground">
                          {entry.before ?? 'غير معروف'} ← {entry.after ?? 'غير معروف'}{' '}
                          {entry.unit}
                          {entry.delta !== null && (
                            <span className="ms-1.5 text-primary">
                              ({entry.delta > 0 ? '+' : ''}
                              {entry.delta})
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={Boolean(confirmation)}
        busy={busy}
        title={
          confirmation === 'delete' ? 'حذف الصنف وسجله؟' : 'تغييرات غير محفوظة'
        }
        description={
          confirmation === 'delete'
            ? 'سيُحذف الصنف وسجل الجرد الخاص به. يمكنك تسجيل النفاد بدلًا من الحذف للاحتفاظ بالسجل.'
            : 'لم تحفظ تغييرات هذا الصنف بعد. هل تريد تجاهل التغييرات وإغلاق النافذة؟'
        }
        confirmLabel={confirmation === 'delete' ? 'حذف الصنف' : 'تجاهل وإغلاق'}
        cancelLabel="متابعة التعديل"
        destructive
        onCancel={() => setConfirmation(null)}
        onConfirm={() => {
          if (confirmation === 'close') {
            onClose();
            return;
          }
          if (!original || busy) return;
          setBusy(true);
          deleteInventory(original)
            .then(() => {
              onSaved('تم حذف الصنف.');
              onClose();
            })
            .catch(reason => {
              setError(reason instanceof Error ? reason.message : 'تعذر الحذف.');
              setConfirmation(null);
            })
            .finally(() => setBusy(false));
        }}
      />
    </>
  );
}
