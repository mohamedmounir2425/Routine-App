import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  Flame,
  History,
  MapPin,
  PackagePlus,
  Pencil,
  Scale,
  StickyNote,
  Tag,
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
  CreatableChipPicker,
  CurrencyField,
  HomeFieldLabel,
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSegmentedControl,
  HomeSummaryPill,
  HomeTogglePill,
  QuantityUnitField,
  StepperPresetField,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import {
  addCustomCategory,
  addCustomLocation,
  getVisibleCategories,
  getVisibleLocations,
  useHomePreferences,
} from '../homePreferences';
import {
  emptyInventory,
  numericInput,
  type InventoryDraft,
  type InventoryItem,
  type InventoryMode,
} from './inventoryModel';
import { deleteInventory, saveInventoryBatch } from './inventoryRepository';
import { saveHouseholdItem } from './householdItemRepository';
import type { HouseholdItem } from './householdItemModel';

const LOW_THRESHOLD_PRESETS = [0.5, 1, 2, 3, 5] as const;
const PAR_LEVEL_PRESETS = [1, 2, 3, 4, 6, 10] as const;
const PACKAGE_PRESETS = [
  { label: '250 جم', size: 250, unit: 'جرام' },
  { label: '500 جم', size: 500, unit: 'جرام' },
  { label: '1 كيلو', size: 1, unit: 'كيلو' },
  { label: '500 مل', size: 500, unit: 'مل' },
  { label: '1 لتر', size: 1, unit: 'لتر' },
] as const;

const STATE_OPTIONS = [
  { value: 'unknown', label: 'غير معروفة', tone: 'primary' },
  { value: 'available', label: 'متوفر', tone: 'success' },
  { value: 'low', label: 'قليل', tone: 'warning' },
  { value: 'out', label: 'نفد', tone: 'danger' },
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
  const prefs = useHomePreferences();
  const visibleLocations = getVisibleLocations(prefs);
  const visibleCategories = getVisibleCategories(prefs);
  const [draft, setDraft] = useState<InventoryDraft>(original ?? emptyInventory());
  const [quantity, setQuantity] = useState(original?.quantity?.toString() ?? '');
  const [catalogItem, setCatalogItem] = useState<HouseholdItem | undefined>(undefined);
  const [targetQuantityText, setTargetQuantityText] = useState('');
  const [unitPriceText, setUnitPriceText] = useState('');
  const [mode, setMode] = useState<InventoryMode>('count');
  const focus = useFormFocusSection<'qty' | 'location' | 'cat-exp' | 'limits' | 'brand' | 'notes'>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [brandSuggestions, setBrandSuggestions] = useState<string[]>([]);
  const [customPkgOpen, setCustomPkgOpen] = useState(false);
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

  useEffect(() => {
    focus.resetFocus(null);
    setCustomPkgOpen(false);
  }, [original?.id]);

  useEffect(() => {
    let active = true;
    db.inventoryItems
      .toArray()
      .then(items => {
        if (!active) return;
        const counts = new Map<string, number>();
        for (const item of items) {
          const b = item.brand?.trim();
          if (b) counts.set(b, (counts.get(b) ?? 0) + 1);
        }
        const top = [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([name]) => name);
        setBrandSuggestions(top);
      })
      .catch(() => {
        // Non-critical convenience suggestions
      });
    return () => {
      active = false;
    };
  }, []);

  const parsedCurrentQty = (() => {
    const raw = quantity.trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  })();

  const parsedParValue = (() => {
    const raw = targetQuantityText.trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  })();

  const matchesPackagePreset = (p: (typeof PACKAGE_PRESETS)[number]) =>
    draft.packageSize === p.size && draft.packageUnit.trim() === p.unit;

  const isCustomPkg =
    customPkgOpen ||
    ((draft.packageSize !== null || Boolean(draft.packageUnit.trim())) &&
      !PACKAGE_PRESETS.some(matchesPackagePreset));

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
    ...new Set([...visibleLocations, draft.location].filter(Boolean)),
  ];

  const categoryOptions = visibleCategories
    .filter(c => c.id !== 'general')
    .map(c => {
      const vis = getCategoryVisual(c.label);
      const CatIcon = vis.icon;
      return {
        value: c.label,
        label: c.label,
        icon: <CatIcon className={cn('size-3 shrink-0', draft.category !== c.label && vis.iconClass)} />,
        activeClass: vis.chipActiveClass,
      };
    });
  if (draft.category.trim() && !categoryOptions.some(o => o.value === draft.category.trim())) {
    const vis = getCategoryVisual(draft.category.trim());
    const CatIcon = vis.icon;
    categoryOptions.push({
      value: draft.category.trim(),
      label: draft.category.trim(),
      icon: <CatIcon className="size-3 shrink-0" />,
      activeClass: vis.chipActiveClass,
    });
  }

  return (
    <>
      <ResponsiveOverlay
        open
        kind="form"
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
          className="flex flex-col gap-4 [&>*]:shrink-0"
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

          {/* Primary Item Name */}
          <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
            <span className="inline-flex items-center gap-1.5">
              <span>اسم الصنف</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </span>
            <Input
              autoFocus={!original}
              required
              maxLength={160}
              value={draft.name}
              onChange={e => update('name', e.target.value)}
              placeholder="مثال: لبن، أرز، زيت زيتون…"
            />
          </label>

          {(() => {
            const hasCatExp = Boolean(draft.category.trim() || draft.expiresOn);
            const hasLimits = draft.lowThreshold !== null || Boolean(targetQuantityText.trim());
            const hasBrand = Boolean(
              draft.brand?.trim() ||
                unitPriceText.trim() ||
                draft.packageSize !== null ||
                draft.packageUnit.trim()
            );
            const hasNotes = Boolean(draft.notes.trim() || draft.useFirst || draft.approximate);

            const showCatExp = hasCatExp || focus.activeSection === 'cat-exp';
            const showLimits = hasLimits || focus.activeSection === 'limits';
            const showBrand = hasBrand || focus.activeSection === 'brand';
            const showNotes = hasNotes || focus.activeSection === 'notes';

            return (
              <>
                {/* Primary Card: Quantity & Unit */}
                <HomeFocusSection
                  title={mode === 'purchase' ? 'الكمية المشتراة والوحدة' : 'الكمية والوحدة'}
                  icon={<Scale />}
                  open={focus.isOpen('qty')}
                  onOpen={() => focus.openSection('qty')}
                  onDone={() => focus.closeSection('qty')}
                  onClear={
                    quantity.trim()
                      ? () => {
                          setQuantity('');
                          setDirty(true);
                        }
                      : undefined
                  }
                  summary={
                    quantity.trim() ? (
                      <HomeSummaryPill tone="primary">
                        {quantity.trim()} {draft.unit.trim()}
                      </HomeSummaryPill>
                    ) : (
                      <HomeSummaryPill>
                        {STATE_OPTIONS.find(s => s.value === draft.state)?.label ?? 'غير معروفة'}
                      </HomeSummaryPill>
                    )
                  }
                >
                  <QuantityUnitField
                    label={mode === 'purchase' ? 'الكمية المشتراة' : 'الكمية الموجودة'}
                    itemName={draft.name}
                    quantity={quantity}
                    unit={draft.unit}
                    allowEmpty={mode !== 'purchase'}
                    emptyLabel="غير معروفة"
                    onQuantityChange={val => {
                      setQuantity(val);
                      setDirty(true);
                    }}
                    onUnitChange={val => update('unit', val)}
                    placeholder="اتركها فارغة إن لم تُعرف"
                  />

                  {!quantity.trim() && mode !== 'purchase' && (
                    <HomeSegmentedControl
                      label="حالة التوفر"
                      options={STATE_OPTIONS}
                      value={draft.state}
                      onChange={val => update('state', val)}
                    />
                  )}
                </HomeFocusSection>

                {/* Primary Card: Storage Location */}
                <HomeFocusSection
                  title="مكان التخزين"
                  icon={<MapPin />}
                  open={focus.isOpen('location')}
                  onOpen={() => focus.openSection('location')}
                  onDone={() => focus.closeSection('location')}
                  summary={<HomeSummaryPill>{draft.location}</HomeSummaryPill>}
                >
                  <CreatableChipPicker
                    options={locationChoices.map(loc => ({ value: loc, label: loc }))}
                    value={draft.location}
                    onChange={next => {
                      if (typeof next === 'string') update('location', next);
                    }}
                    onCreateNew={raw => addCustomLocation(raw)}
                    createLabel="مكان جديد"
                    createPlaceholder="مثال: دولاب المطبخ، ضلفة التوابل…"
                  />
                </HomeFocusSection>

                {/* Optional Card: Category & Expiry */}
                {showCatExp && (
                  <HomeFocusSection
                    title="التصنيف والصلاحية"
                    icon={<Calendar />}
                    open={focus.isOpen('cat-exp')}
                    onOpen={() => focus.openSection('cat-exp')}
                    onDone={() => focus.closeSection('cat-exp')}
                    onClear={() => {
                      update('category', '');
                      update('expiresOn', null);
                    }}
                    isEmptyOptional={!hasCatExp}
                    summary={
                      <>
                        {draft.category.trim() && (
                          <HomeSummaryPill tone="primary">{draft.category.trim()}</HomeSummaryPill>
                        )}
                        {draft.expiresOn && (
                          <HomeSummaryPill tone="warning">
                            صلاحية: {draft.expiresOn}
                          </HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <div className="flex flex-col gap-2">
                      <HomeFieldLabel>التصنيف</HomeFieldLabel>
                      <CreatableChipPicker
                        options={categoryOptions}
                        value={draft.category}
                        emptyLabel="بدون"
                        onChange={next => {
                          if (typeof next === 'string') update('category', next);
                        }}
                        onCreateNew={raw => {
                          const created = addCustomCategory(raw);
                          return created?.label ?? raw;
                        }}
                        createLabel="تصنيف جديد"
                        createPlaceholder="مثال: احتياجات أطفال، قهوة…"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="size-3.5 text-text-muted" />
                        تاريخ الصلاحية
                      </span>
                      <DatePicker
                        ariaLabel="تاريخ الصلاحية"
                        presetContext="expiry"
                        value={draft.expiresOn}
                        onChange={val => update('expiresOn', val)}
                        placeholder="اختر تاريخ الصلاحية…"
                      />
                    </div>
                  </HomeFocusSection>
                )}

                {/* Optional Card: Limits */}
                {showLimits && (
                  <HomeFocusSection
                    title="التنبيه وحد الكفاية"
                    icon={<BellRing />}
                    desktopMaxWidth="max-w-lg"
                    open={focus.isOpen('limits')}
                    onOpen={() => focus.openSection('limits')}
                    onDone={() => focus.closeSection('limits')}
                    onClear={() => {
                      update('lowThreshold', null);
                      setTargetQuantityText('');
                      setDirty(true);
                    }}
                    isEmptyOptional={!hasLimits}
                    summary={
                      <>
                        {draft.lowThreshold !== null && (
                          <HomeSummaryPill tone="warning">
                            تنبيه ≤ {draft.lowThreshold}
                          </HomeSummaryPill>
                        )}
                        {targetQuantityText.trim() && (
                          <HomeSummaryPill tone="primary">
                            كفاية: {targetQuantityText.trim()}
                          </HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <StepperPresetField
                        label="التنبيه عند كمية"
                        unitSuffix={draft.unit.trim() || undefined}
                        value={draft.lowThreshold}
                        onChange={val => update('lowThreshold', val)}
                        presets={LOW_THRESHOLD_PRESETS}
                        step={draft.unit.trim() === 'كيلو' || draft.unit.trim() === 'لتر' ? 0.5 : 1}
                        placeholder="أدخل كمية التنبيه…"
                      />
                      <StepperPresetField
                        label="حد الكفاية في البيت (Par Level)"
                        value={parsedParValue}
                        onChange={val => {
                          setTargetQuantityText(val === null ? '' : String(val));
                          setDirty(true);
                        }}
                        presets={PAR_LEVEL_PRESETS}
                        extraChip={
                          parsedCurrentQty !== null
                            ? { label: `نفس الكمية (${parsedCurrentQty})`, value: parsedCurrentQty }
                            : undefined
                        }
                        placeholder="المتوافر دائمًا في البيت…"
                      />
                    </div>
                  </HomeFocusSection>
                )}

                {/* Optional Card: Brand, Price & Package */}
                {showBrand && (
                  <HomeFocusSection
                    title="الماركة والسعر وحجم العبوة"
                    icon={<Tag />}
                    desktopMaxWidth="max-w-lg"
                    open={focus.isOpen('brand')}
                    onOpen={() => focus.openSection('brand')}
                    onDone={() => focus.closeSection('brand')}
                    onClear={() => {
                      update('brand', '');
                      setUnitPriceText('');
                      update('packageSize', null);
                      update('packageUnit', '');
                      setCustomPkgOpen(false);
                      setDirty(true);
                    }}
                    isEmptyOptional={!hasBrand}
                    summary={
                      <>
                        {draft.brand?.trim() && (
                          <HomeSummaryPill>{draft.brand.trim()}</HomeSummaryPill>
                        )}
                        {unitPriceText.trim() && (
                          <HomeSummaryPill tone="success">
                            {unitPriceText.trim()} {prefs.smartDefaults.currency}
                          </HomeSummaryPill>
                        )}
                        {(draft.packageSize !== null || draft.packageUnit.trim()) && (
                          <HomeSummaryPill>
                            {draft.packageSize ?? ''} {draft.packageUnit.trim()}
                          </HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                          <span>الماركة</span>
                          <Input
                            maxLength={120}
                            value={draft.brand ?? ''}
                            onChange={e => update('brand', e.target.value)}
                            placeholder="جهينة، المراعي…"
                          />
                        </label>
                        {brandSuggestions.length > 0 && (
                          <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pt-0.5">
                            {brandSuggestions.map(b => {
                              const active = (draft.brand ?? '').trim() === b;
                              return (
                                <button
                                  key={b}
                                  type="button"
                                  onClick={() => update('brand', active ? '' : b)}
                                  className={cn(
                                    'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                                    active
                                      ? 'border-space-border bg-space-soft text-space-text'
                                      : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                                  )}
                                >
                                  {b}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <CurrencyField
                        label="السعر التقديري للوحدة"
                        value={unitPriceText}
                        onChange={val => {
                          setUnitPriceText(val);
                          setDirty(true);
                        }}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold text-text-primary">حجم العبوة</span>
                      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            update('packageSize', null);
                            update('packageUnit', '');
                            setCustomPkgOpen(false);
                          }}
                          className={cn(
                            'snap-start shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer',
                            draft.packageSize === null && !draft.packageUnit.trim() && !customPkgOpen
                              ? 'border-space-border bg-space-soft text-space-text'
                              : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                          )}
                        >
                          بدون
                        </button>
                        {PACKAGE_PRESETS.map(preset => {
                          const active = matchesPackagePreset(preset) && !customPkgOpen;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                update('packageSize', preset.size);
                                update('packageUnit', preset.unit);
                                setCustomPkgOpen(false);
                              }}
                              className={cn(
                                'snap-start shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold tabular-nums transition-colors cursor-pointer',
                                active
                                  ? 'border-space-border bg-space-soft text-space-text'
                                  : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                              )}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setCustomPkgOpen(true)}
                          className={cn(
                            'snap-start shrink-0 rounded-full border border-dashed px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer',
                            isCustomPkg
                              ? 'border-space-border bg-space-soft text-space-text'
                              : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                          )}
                        >
                          مخصص
                        </button>
                      </div>
                      {isCustomPkg && (
                        <div className="mt-1 grid grid-cols-2 gap-3">
                          <label className="flex flex-col gap-1 text-[11px] font-bold text-text-secondary">
                            <span>الرقم</span>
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
                          <label className="flex flex-col gap-1 text-[11px] font-bold text-text-secondary">
                            <span>الوحدة</span>
                            <Input
                              maxLength={120}
                              value={draft.packageUnit}
                              onChange={e => update('packageUnit', e.target.value)}
                              placeholder="كيلو، لتر…"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </HomeFocusSection>
                )}

                {/* Optional Card: Notes & Flags */}
                {showNotes && (
                  <HomeFocusSection
                    title="ملاحظات وخصائص"
                    icon={<StickyNote />}
                    open={focus.isOpen('notes')}
                    onOpen={() => focus.openSection('notes')}
                    onDone={() => focus.closeSection('notes')}
                    onClear={() => {
                      update('notes', '');
                      update('useFirst', false);
                      update('approximate', false);
                    }}
                    isEmptyOptional={!hasNotes}
                    summary={
                      <>
                        {draft.useFirst && (
                          <HomeSummaryPill tone="warning">استخدم أولًا</HomeSummaryPill>
                        )}
                        {draft.approximate && (
                          <HomeSummaryPill tone="primary">تقريبية</HomeSummaryPill>
                        )}
                        {draft.notes.trim() && (
                          <HomeSummaryPill className="max-w-[180px]">
                            {draft.notes.trim()}
                          </HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <HomeTogglePill
                        checked={draft.useFirst}
                        onChange={next => update('useFirst', next)}
                        label="استخدم أولًا"
                        icon={<Flame />}
                        tone="warning"
                      />
                      <HomeTogglePill
                        checked={draft.approximate}
                        onChange={next => update('approximate', next)}
                        label="الكمية تقريبية"
                        icon={<Check />}
                        tone="primary"
                      />
                    </div>

                    <label className="flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                      <span>ملاحظات</span>
                      <Textarea
                        rows={2}
                        maxLength={4000}
                        value={draft.notes}
                        onChange={e => update('notes', e.target.value)}
                        placeholder="أي تفاصيل إضافية عن الصنف أو التخزين…"
                      />
                    </label>
                  </HomeFocusSection>
                )}

                <HomeSectionLauncher
                  title="إضافة تفاصيل للصنف:"
                  items={[
                    ...(!showCatExp
                      ? [{ key: 'cat-exp', label: 'التصنيف والصلاحية', onOpen: () => focus.openSection('cat-exp') }]
                      : []),
                    ...(!showLimits
                      ? [{ key: 'limits', label: 'التنبيه وحد الكفاية', onOpen: () => focus.openSection('limits') }]
                      : []),
                    ...(!showBrand
                      ? [{ key: 'brand', label: 'الماركة والسعر وحجم العبوة', onOpen: () => focus.openSection('brand') }]
                      : []),
                    ...(!showNotes
                      ? [{ key: 'notes', label: 'ملاحظات وخصائص', onOpen: () => focus.openSection('notes') }]
                      : []),
                  ]}
                />
              </>
            );
          })()}

          {/* Audit History Section */}
          {original && original.history.length > 0 && (
            <div className="shrink-0 overflow-hidden rounded-2xl border border-border bg-muted/20">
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
        tone={confirmation === 'delete' ? 'danger' : 'warning'}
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
