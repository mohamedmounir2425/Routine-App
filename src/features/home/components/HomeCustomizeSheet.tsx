import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  ListChecks,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import {
  ConfirmOverlay,
  ResponsiveOverlay,
} from '../../../components/ui/ResponsiveOverlay';
import { Tabs, TabsList, TabsTrigger } from '../../../components/ui/tabs';
import { cn } from '../../../lib/utils';
import {
  HOME_LIFESTYLE_PRESETS,
  addCustomCategory,
  addCustomLocation,
  addCustomMealSlot,
  addCustomStore,
  addCustomUnit,
  applyHomeLifestylePreset,
  getAllCategories,
  getAllLocations,
  getAllStores,
  getAllUnits,
  getOrderedMealSlots,
  moveMealSlot,
  moveOverviewWidget,
  removeCustomCategory,
  removeCustomLocation,
  removeCustomMealSlot,
  removeCustomStore,
  removeCustomUnit,
  resetHomePreferences,
  toggleCategoryHidden,
  toggleLocationHidden,
  toggleMealSlotEnabled,
  toggleOverviewWidget,
  toggleStoreHidden,
  toggleUnitHidden,
  updateSmartDefaults,
  useHomePreferences,
} from '../homePreferences';
import {
  HomeSegmentedControl,
  StepperPresetField,
} from './HomeFormPrimitives';
import type { HomeOverviewWidgetKey } from '../homePreferences';

const OVERVIEW_WIDGET_LABELS: Record<HomeOverviewWidgetKey, string> = {
  kpis: 'ملخص اليوم السريع (KPIs)',
  menu: 'منيو النهارده',
  shopping: 'المشتريات السريعة',
  chores: 'أعمال البيت اليوم',
};

export type HomeCustomizeTab = 'meals' | 'lists' | 'defaults';

const MEAL_EMOJI_CHOICES = ['🌙', '☕', '🎒', '🍰', '🥗', '💪', '🍲', '🧃', '🏮'] as const;
const STORE_EMOJI_CHOICES = ['📍', '🥩', '🌿', '🥖', '🐟', '🍗', '🛵', '🛍️'] as const;
const CURRENCY_CHOICES = ['ج.م', 'ر.س', 'د.إ', 'د.ك', '$'] as const;

export function HomeCustomizeSheet({
  open,
  onClose,
  initialTab = 'meals',
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: HomeCustomizeTab;
}) {
  const prefs = useHomePreferences();
  const [tab, setTab] = useState<HomeCustomizeTab>(initialTab);
  const [confirmReset, setConfirmReset] = useState(false);

  // Add Meal Slot state
  const [newMealLabel, setNewMealLabel] = useState('');
  const [newMealEmoji, setNewMealEmoji] = useState<string>('🌙');

  // Add List items state
  const [newUnitLabel, setNewUnitLabel] = useState('');
  const [newUnitStep, setNewUnitStep] = useState<'0.25' | '1' | '50'>('1');
  const [newLocationLabel, setNewLocationLabel] = useState('');
  const [newStoreLabel, setNewStoreLabel] = useState('');
  const [newStoreEmoji, setNewStoreEmoji] = useState<string>('📍');
  const [newCategoryLabel, setNewCategoryLabel] = useState('');

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const orderedMeals = getOrderedMealSlots(prefs);
  const enabledMealSet = new Set(prefs.enabledMealSlotIds);
  const allUnits = getAllUnits(prefs);
  const allLocations = getAllLocations(prefs);
  const allStores = getAllStores(prefs);
  const allCategories = getAllCategories(prefs);

  const handleAddMeal = () => {
    if (!newMealLabel.trim()) return;
    addCustomMealSlot(newMealLabel, newMealEmoji, true);
    setNewMealLabel('');
  };

  const handleAddUnit = () => {
    if (!newUnitLabel.trim()) return;
    addCustomUnit(newUnitLabel, Number(newUnitStep));
    setNewUnitLabel('');
  };

  const handleAddLocation = () => {
    if (!newLocationLabel.trim()) return;
    addCustomLocation(newLocationLabel);
    setNewLocationLabel('');
  };

  const handleAddStore = () => {
    if (!newStoreLabel.trim()) return;
    addCustomStore(newStoreLabel, newStoreEmoji);
    setNewStoreLabel('');
  };

  const handleAddCategory = () => {
    if (!newCategoryLabel.trim()) return;
    addCustomCategory(newCategoryLabel);
    setNewCategoryLabel('');
  };

  return (
    <>
      <ResponsiveOverlay
        open={open}
        kind="details"
        desktopVariant="side"
        desktopClassName="sm:max-w-lg"
        onOpenChange={next => {
          if (!next) onClose();
        }}
        title="تخصيص مساحة المنزل والأسرة"
        description="عدّل الوجبات والوحدات والأماكن والقوائم على مزاج بيتك."
        icon={
          <IconBadge tone="primary" size="md">
            <SlidersHorizontal />
          </IconBadge>
        }
        footer={
          <div dir="rtl" className="flex w-full items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmReset(true)}
              className="text-muted-foreground hover:text-destructive"
            >
              <RotateCcw className="size-3.5" />
              <span>استعادة الافتراضي</span>
            </Button>
            <Button type="button" onClick={onClose} className="h-10 px-6">
              <Check className="size-4" />
              <span>تم</span>
            </Button>
          </div>
        }
      >
        <div dir="rtl" className="flex flex-col gap-4" data-vaul-no-drag>
          <Tabs dir="rtl" value={tab} onValueChange={v => setTab(v as HomeCustomizeTab)}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="meals" className="gap-1.5 text-xs">
                <UtensilsCrossed className="size-3.5" />
                <span>الوجبات</span>
              </TabsTrigger>
              <TabsTrigger value="lists" className="gap-1.5 text-xs">
                <ListChecks className="size-3.5" />
                <span>القوائم</span>
              </TabsTrigger>
              <TabsTrigger value="defaults" className="gap-1.5 text-xs">
                <LayoutGrid className="size-3.5" />
                <span>الرئيسية</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* ================= TAB 1: MEALS & LIFESTYLE PRESETS ================= */}
          {tab === 'meals' && (
            <div className="flex flex-col gap-4">
              {/* 1-Tap Lifestyle Presets */}
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  <span>باقات نمط البيت (ضغطة واحدة)</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {HOME_LIFESTYLE_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyHomeLifestylePreset(preset.id)}
                      className="flex flex-col items-start gap-0.5 rounded-2xl border border-border bg-muted/35 p-3 text-start transition-all hover:border-primary/50 hover:bg-primary/6 active:scale-[0.98] cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                        <span>{preset.emoji}</span>
                        <span>{preset.label}</span>
                      </span>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {preset.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active / Ordered Meal Slots */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-extrabold text-foreground">
                  وجبات «منيو النهارده» الدائمة
                </span>
                <p className="text-[11px] text-muted-foreground">
                  فعّل الوجبات التي تظهر يومياً في الرئيسية وأعد ترتيبها بحرية.
                </p>

                <div className="flex shrink-0 flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                  {orderedMeals.map((slot, idx) => {
                    const enabled = enabledMealSet.has(slot.id);
                    const isLastEnabled = enabled && prefs.enabledMealSlotIds.length <= 1;
                    return (
                      <div
                        key={slot.id}
                        className="flex items-center gap-2 px-3 py-2.5"
                      >
                        <button
                          type="button"
                          disabled={isLastEnabled}
                          onClick={() => toggleMealSlotEnabled(slot.id)}
                          aria-label={enabled ? `إخفاء ${slot.label}` : `إظهار ${slot.label}`}
                          className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-xl border transition-colors disabled:opacity-40 cursor-pointer',
                            enabled
                              ? 'border-primary/40 bg-primary/12 text-primary'
                              : 'border-border bg-muted/40 text-muted-foreground'
                          )}
                        >
                          {enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                        </button>

                        <span className="text-base leading-none" aria-hidden="true">
                          {slot.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className={cn('truncate text-xs font-bold', enabled ? 'text-foreground' : 'text-muted-foreground line-through')}>
                            {slot.label}
                          </div>
                          {!slot.isBuiltIn && (
                            <div className="text-[10px] font-semibold text-primary">مخصصة</div>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveMealSlot(slot.id, 'up')}
                            aria-label="تحريك لأعلى"
                            className="grid size-7 place-items-center rounded-lg border border-border bg-muted/40 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedMeals.length - 1}
                            onClick={() => moveMealSlot(slot.id, 'down')}
                            aria-label="تحريك لأسفل"
                            className="grid size-7 place-items-center rounded-lg border border-border bg-muted/40 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                          {!slot.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => removeCustomMealSlot(slot.id)}
                              aria-label={`حذف ${slot.label}`}
                              className="grid size-7 place-items-center rounded-lg border border-border bg-muted/40 text-muted-foreground hover:border-destructive/40 hover:text-destructive cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add Custom Meal Slot */}
              <div className="flex flex-col gap-2.5 rounded-2xl border border-dashed border-border bg-muted/25 p-3.5">
                <span className="text-xs font-extrabold text-foreground">إضافة وجبة مخصصة</span>
                <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
                  {MEAL_EMOJI_CHOICES.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewMealEmoji(emoji)}
                      className={cn(
                        'grid size-8 shrink-0 place-items-center rounded-lg border text-sm transition-all cursor-pointer',
                        newMealEmoji === emoji
                          ? 'border-primary bg-primary/14 scale-105'
                          : 'border-border bg-card hover:border-primary/40'
                      )}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={newMealLabel}
                    onChange={e => setNewMealLabel(e.target.value)}
                    placeholder="مثال: سحور، لانش بوكس، قهوة العصر…"
                    className="h-10 flex-1"
                    maxLength={32}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMeal();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    disabled={!newMealLabel.trim()}
                    onClick={handleAddMeal}
                    className="h-10 shrink-0"
                  >
                    <Plus className="size-4" />
                    <span>إضافة</span>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: CUSTOM LISTS ================= */}
          {tab === 'lists' && (
            <div className="flex flex-col gap-4">
              {/* Units */}
              <section className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-foreground">وحدات القياس</span>
                  <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                    {allUnits.length - prefs.hiddenUnitIds.length} ظاهرة
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {allUnits.map(u => {
                    const hidden = prefs.hiddenUnitIds.includes(u.id);
                    return (
                      <span
                        key={u.id}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors',
                          hidden
                            ? 'border-border bg-muted/40 text-muted-foreground line-through opacity-65'
                            : 'border-primary/30 bg-primary/8 text-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleUnitHidden(u.id)}
                          className="cursor-pointer"
                          title={hidden ? 'إظهار الوحدة' : 'إخفاء الوحدة'}
                        >
                          {u.label} <span className="text-[10px] opacity-65">(±{u.step})</span>
                        </button>
                        {!u.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => removeCustomUnit(u.id)}
                            aria-label={`حذف ${u.label}`}
                            className="text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <Input
                      value={newUnitLabel}
                      onChange={e => setNewUnitLabel(e.target.value)}
                      placeholder="وحدة جديدة (ربطة، طبق، دستة…)"
                      className="h-9.5 flex-1 text-xs"
                      maxLength={40}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddUnit();
                        }
                      }}
                    />
                    <Button type="button" size="sm" disabled={!newUnitLabel.trim()} onClick={handleAddUnit} className="h-9.5">
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                  <HomeSegmentedControl
                    label="خطوة الزيادة"
                    value={newUnitStep}
                    onChange={setNewUnitStep}
                    options={[
                      { value: '1', label: '±1', tone: 'primary' },
                      { value: '0.25', label: '±¼', tone: 'primary' },
                      { value: '50', label: '±50', tone: 'primary' },
                    ]}
                  />
                </div>
              </section>

              {/* Storage Locations */}
              <section className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-3.5">
                <span className="text-xs font-extrabold text-foreground">أماكن التخزين</span>
                <div className="flex flex-wrap gap-1.5">
                  {allLocations.map(loc => {
                    const isBuiltIn = ['الثلاجة', 'الديب فريزر', 'التموين', 'غير محدد'].includes(loc);
                    const hidden = prefs.hiddenLocations.includes(loc);
                    return (
                      <span
                        key={loc}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold',
                          hidden
                            ? 'border-border bg-muted/40 text-muted-foreground line-through opacity-65'
                            : 'border-primary/30 bg-primary/8 text-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleLocationHidden(loc)}
                          className="cursor-pointer"
                        >
                          {loc}
                        </button>
                        {!isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => removeCustomLocation(loc)}
                            aria-label={`حذف ${loc}`}
                            className="text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Input
                    value={newLocationLabel}
                    onChange={e => setNewLocationLabel(e.target.value)}
                    placeholder="مكان جديد (دولاب المطبخ، البلكونة…)"
                    className="h-9.5 flex-1 text-xs"
                    maxLength={48}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddLocation();
                      }
                    }}
                  />
                  <Button type="button" size="sm" disabled={!newLocationLabel.trim()} onClick={handleAddLocation} className="h-9.5">
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              </section>

              {/* Shopping Store Contexts */}
              <section className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-3.5">
                <span className="text-xs font-extrabold text-foreground">جهات الشراء</span>
                <div className="flex flex-wrap gap-1.5">
                  {allStores.map(st => {
                    const hidden = prefs.hiddenStoreIds.includes(st.id);
                    return (
                      <span
                        key={st.id}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold',
                          hidden
                            ? 'border-border bg-muted/40 text-muted-foreground line-through opacity-65'
                            : 'border-primary/30 bg-primary/8 text-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleStoreHidden(st.id)}
                          className="cursor-pointer"
                        >
                          {st.icon} {st.label}
                        </button>
                        {!st.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => removeCustomStore(st.id)}
                            aria-label={`حذف ${st.label}`}
                            className="text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {STORE_EMOJI_CHOICES.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewStoreEmoji(emoji)}
                      className={cn(
                        'grid size-7 shrink-0 place-items-center rounded-lg border text-xs cursor-pointer',
                        newStoreEmoji === emoji ? 'border-primary bg-primary/14' : 'border-border bg-muted/30'
                      )}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={newStoreLabel}
                    onChange={e => setNewStoreLabel(e.target.value)}
                    placeholder="جهة جديدة (الجزار، العطار، الفرن…)"
                    className="h-9.5 flex-1 text-xs"
                    maxLength={48}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddStore();
                      }
                    }}
                  />
                  <Button type="button" size="sm" disabled={!newStoreLabel.trim()} onClick={handleAddStore} className="h-9.5">
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              </section>

              {/* Unified Categories */}
              <section className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-3.5">
                <span className="text-xs font-extrabold text-foreground">تصنيفات الأصناف الموحّدة</span>
                <div className="flex flex-wrap gap-1.5">
                  {allCategories.map(cat => {
                    const hidden = prefs.hiddenCategoryIds.includes(cat.id);
                    return (
                      <span
                        key={cat.id}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold',
                          hidden
                            ? 'border-border bg-muted/40 text-muted-foreground line-through opacity-65'
                            : 'border-primary/30 bg-primary/8 text-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleCategoryHidden(cat.id)}
                          className="cursor-pointer"
                        >
                          {cat.label}
                        </button>
                        {!cat.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => removeCustomCategory(cat.id)}
                            aria-label={`حذف ${cat.label}`}
                            className="text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Input
                    value={newCategoryLabel}
                    onChange={e => setNewCategoryLabel(e.target.value)}
                    placeholder="تصنيف جديد (أطفال، قهوة، حيوانات…)"
                    className="h-9.5 flex-1 text-xs"
                    maxLength={48}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      }
                    }}
                  />
                  <Button type="button" size="sm" disabled={!newCategoryLabel.trim()} onClick={handleAddCategory} className="h-9.5">
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              </section>
            </div>
          )}

          {/* ================= TAB 3: OVERVIEW WIDGETS & SMART DEFAULTS ================= */}
          {tab === 'defaults' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-extrabold text-foreground">
                  ترتيب وإظهار أقسام الرئيسية
                </span>
                <p className="text-[11px] text-muted-foreground">
                  أظهر أو أخفِ كل قسم، واستخدم الأسهم لترتيب ظهورها في الرئيسية.
                </p>
                <div className="flex shrink-0 flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                  {prefs.overviewWidgetOrder.map((key, idx) => {
                    const enabled = prefs.overviewWidgets[key];
                    return (
                      <div key={key} className="flex items-center gap-2 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleOverviewWidget(key)}
                          aria-label={enabled ? `إخفاء ${OVERVIEW_WIDGET_LABELS[key]}` : `إظهار ${OVERVIEW_WIDGET_LABELS[key]}`}
                          className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-xl border transition-colors cursor-pointer',
                            enabled
                              ? 'border-primary/40 bg-primary/12 text-primary'
                              : 'border-border bg-muted/40 text-muted-foreground'
                          )}
                        >
                          {enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                        </button>
                        <div className={cn('min-w-0 flex-1 truncate text-xs font-bold', enabled ? 'text-foreground' : 'text-muted-foreground line-through')}>
                          {OVERVIEW_WIDGET_LABELS[key]}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveOverviewWidget(key, 'up')}
                            aria-label="تحريك لأعلى"
                            className="grid size-7 place-items-center rounded-lg border border-border bg-muted/40 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === prefs.overviewWidgetOrder.length - 1}
                            onClick={() => moveOverviewWidget(key, 'down')}
                            aria-label="تحريك لأسفل"
                            className="grid size-7 place-items-center rounded-lg border border-border bg-muted/40 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-4 border-t border-border pt-4">
                <span className="text-xs font-extrabold text-foreground">الافتراضيات الذكية</span>

                {/* Currency */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-text-primary">العملة الافتراضية</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CURRENCY_CHOICES.map(cur => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => updateSmartDefaults({ currency: cur })}
                        className={cn(
                          'rounded-full border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                          prefs.smartDefaults.currency === cur
                            ? 'border-primary bg-primary/14 text-primary'
                            : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {cur}
                      </button>
                    ))}
                    <Input
                      value={prefs.smartDefaults.currency}
                      onChange={e => {
                        if (e.target.value.trim()) updateSmartDefaults({ currency: e.target.value.slice(0, 12) });
                      }}
                      className="h-9 w-24 text-center text-xs font-bold"
                      aria-label="عملة مخصصة"
                    />
                  </div>
                </div>

                {/* Default Servings */}
                <StepperPresetField
                  label="عدد أفراد الأسرة الافتراضي"
                  allowEmpty={false}
                  min={1}
                  max={50}
                  value={prefs.smartDefaults.defaultServings}
                  onChange={val => {
                    if (val !== null) updateSmartDefaults({ defaultServings: Math.max(1, Math.round(val)) });
                  }}
                  presets={[1, 2, 4, 6, 8]}
                />

                {/* Expiry Alert Days */}
                <HomeSegmentedControl
                  label="التنبيه قبل انتهاء الصلاحية"
                  value={String(prefs.smartDefaults.expiringSoonDays) as '3' | '5' | '7' | '14'}
                  onChange={val => updateSmartDefaults({ expiringSoonDays: Number(val) })}
                  options={[
                    { value: '3', label: '3 أيام', tone: 'danger' },
                    { value: '5', label: '5 أيام', tone: 'warning' },
                    { value: '7', label: '7 أيام', tone: 'primary' },
                    { value: '14', label: '14 يوماً', tone: 'info' },
                  ]}
                />

                {/* Quick Recipe Max Minutes */}
                <HomeSegmentedControl
                  label="تعريف «وصفة سريعة»"
                  value={String(prefs.smartDefaults.quickRecipeMaxMinutes) as '15' | '20' | '30' | '45'}
                  onChange={val => updateSmartDefaults({ quickRecipeMaxMinutes: Number(val) })}
                  options={[
                    { value: '15', label: '≤ 15 د', tone: 'success' },
                    { value: '20', label: '≤ 20 د', tone: 'success' },
                    { value: '30', label: '≤ 30 د', tone: 'primary' },
                    { value: '45', label: '≤ 45 د', tone: 'warning' },
                  ]}
                />
              </div>
            </div>
          )}
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmReset}
        title="استعادة الإعدادات الافتراضية؟"
        description="ستعود الوجبات والوحدات والأماكن والقوائم إلى الوضع الافتراضي. لن تُحذف أي وصفات أو أصناف محفوظة."
        confirmLabel="استعادة الافتراضي"
        cancelLabel="إلغاء"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetHomePreferences();
          setConfirmReset(false);
        }}
      />
    </>
  );
}
