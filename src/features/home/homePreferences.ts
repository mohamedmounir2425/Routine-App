import { useEffect, useState } from 'react';
import { CURRENT_WORKSPACE } from '../../db/workspaceScope';

export interface HomeUnitOption {
  id: string;
  label: string;
  step: number;
  presets: number[];
  isBuiltIn?: boolean;
}

export interface HomeStoreOption {
  id: string;
  label: string;
  icon: string;
  isBuiltIn?: boolean;
}

export interface HomeCategoryOption {
  id: string;
  label: string;
  isBuiltIn?: boolean;
}

export interface HomeMealSlotConfig {
  id: string;
  label: string;
  short: string;
  emoji: string;
  startHour?: number;
  endHour?: number;
  isBuiltIn?: boolean;
}

export interface HomeSmartDefaults {
  currency: string;
  defaultServings: number;
  expiringSoonDays: number;
  quickRecipeMaxMinutes: number;
}

export interface HomeOverviewWidgets {
  kpis: boolean;
  menu: boolean;
  shopping: boolean;
  chores: boolean;
}

export type HomeLifestylePresetId =
  | 'classic'
  | 'two_meals'
  | 'full_family'
  | 'ramadan'
  | 'kitchen_only';

export type HomeOverviewWidgetKey = keyof HomeOverviewWidgets;

export const DEFAULT_OVERVIEW_WIDGET_ORDER: HomeOverviewWidgetKey[] = [
  'kpis',
  'menu',
  'shopping',
  'chores',
];

export interface HomePreferences {
  customUnits: HomeUnitOption[];
  hiddenUnitIds: string[];
  customLocations: string[];
  hiddenLocations: string[];
  customStores: HomeStoreOption[];
  hiddenStoreIds: string[];
  customCategories: HomeCategoryOption[];
  hiddenCategoryIds: string[];
  customMealSlots: HomeMealSlotConfig[];
  mealSlotOrder: string[];
  enabledMealSlotIds: string[];
  smartDefaults: HomeSmartDefaults;
  overviewWidgets: HomeOverviewWidgets;
  overviewWidgetOrder: HomeOverviewWidgetKey[];
}

export const DEFAULT_HOME_UNITS: HomeUnitOption[] = [
  { id: 'unit_kilo', label: 'كيلو', step: 0.25, presets: [0.25, 0.5, 1, 1.5, 2, 3], isBuiltIn: true },
  { id: 'unit_gram', label: 'جرام', step: 50, presets: [100, 250, 500, 750], isBuiltIn: true },
  { id: 'unit_liter', label: 'لتر', step: 0.25, presets: [0.5, 1, 1.5, 2, 3], isBuiltIn: true },
  { id: 'unit_ml', label: 'مل', step: 50, presets: [100, 250, 500, 750], isBuiltIn: true },
  { id: 'unit_piece', label: 'قطعة', step: 1, presets: [1, 2, 3, 4, 6, 12], isBuiltIn: true },
  { id: 'unit_bag', label: 'كيس', step: 1, presets: [1, 2, 3, 4, 6], isBuiltIn: true },
  { id: 'unit_box', label: 'علبة', step: 1, presets: [1, 2, 3, 4, 6], isBuiltIn: true },
  { id: 'unit_jar', label: 'برطمان', step: 1, presets: [1, 2, 3, 4], isBuiltIn: true },
  { id: 'unit_bottle', label: 'زجاجة', step: 1, presets: [1, 2, 3, 4, 6], isBuiltIn: true },
  { id: 'unit_strip', label: 'شريط', step: 1, presets: [1, 2, 3, 4], isBuiltIn: true },
];

export const DEFAULT_HOME_LOCATIONS: string[] = [
  'الثلاجة',
  'الديب فريزر',
  'التموين',
  'غير محدد',
];

export const DEFAULT_HOME_STORES: HomeStoreOption[] = [
  { id: 'any', label: 'أي مكان', icon: '🛒', isBuiltIn: true },
  { id: 'supermarket', label: 'سوبرماركت', icon: '🏪', isBuiltIn: true },
  { id: 'greengrocer', label: 'خضار وفاكهة', icon: '🥬', isBuiltIn: true },
  { id: 'pharmacy', label: 'صيدلية', icon: '💊', isBuiltIn: true },
  { id: 'family_visit', label: 'مشوار العيلة', icon: '🏠', isBuiltIn: true },
];

export const DEFAULT_HOME_CATEGORIES: HomeCategoryOption[] = [
  { id: 'general', label: 'عام', isBuiltIn: true },
  { id: 'dairy', label: 'ألبان وجبن', isBuiltIn: true },
  { id: 'produce', label: 'خضار وفاكهة', isBuiltIn: true },
  { id: 'pantry', label: 'خزين وبقوليات', isBuiltIn: true },
  { id: 'meat', label: 'لحوم ودواجن', isBuiltIn: true },
  { id: 'bakery', label: 'مخبوزات', isBuiltIn: true },
  { id: 'frozen', label: 'مجمدات', isBuiltIn: true },
  { id: 'spices', label: 'توابل ومشروبات', isBuiltIn: true },
  { id: 'cleaning', label: 'منظفات وأدوات منزلية', isBuiltIn: true },
  { id: 'pharmacy', label: 'صيدلية وعناية', isBuiltIn: true },
];

export const DEFAULT_HOME_MEAL_SLOTS: HomeMealSlotConfig[] = [
  { id: 'breakfast', label: 'الفطار', short: 'فطار', emoji: '☀️', startHour: 5, endHour: 12, isBuiltIn: true },
  { id: 'lunch', label: 'الغداء', short: 'غداء', emoji: '🍽️', startHour: 12, endHour: 19, isBuiltIn: true },
  { id: 'dinner', label: 'العشاء', short: 'عشاء', emoji: '🌙', startHour: 19, endHour: 5, isBuiltIn: true },
  { id: 'snack', label: 'سناكس', short: 'سناكس', emoji: '🍪', startHour: 15, endHour: 18, isBuiltIn: true },
  { id: 'sandwich', label: 'سندوتشات', short: 'سندوتشات', emoji: '🥪', startHour: 10, endHour: 15, isBuiltIn: true },
];

const BUILT_IN_MEAL_IDS = DEFAULT_HOME_MEAL_SLOTS.map(s => s.id);
const DEFAULT_ENABLED_MEAL_IDS = ['breakfast', 'lunch', 'dinner'];

export const HOME_LIFESTYLE_PRESETS: Array<{
  id: HomeLifestylePresetId;
  label: string;
  description: string;
  emoji: string;
}> = [
  { id: 'classic', label: 'النظام الكلاسيكي', description: 'فطار + غداء + عشاء', emoji: '🍽️' },
  { id: 'two_meals', label: 'وجبتين في اليوم', description: 'فطار + غداء فقط', emoji: '☀️' },
  { id: 'full_family', label: 'البيت العائلي', description: 'فطار + غداء + عشاء + سناكس', emoji: '👨‍👩‍👧‍👦' },
  { id: 'ramadan', label: 'نظام رمضان', description: 'إفطار + سحور + تحلية ومشروبات', emoji: '🌙' },
  { id: 'kitchen_only', label: 'المطبخ والمشتريات', description: 'إخفاء كارت أعمال البيت مؤقتاً', emoji: '🧺' },
];

export const DEFAULT_HOME_PREFERENCES = (): HomePreferences => ({
  customUnits: [],
  hiddenUnitIds: [],
  customLocations: [],
  hiddenLocations: [],
  customStores: [],
  hiddenStoreIds: [],
  customCategories: [],
  hiddenCategoryIds: [],
  customMealSlots: [],
  mealSlotOrder: [...BUILT_IN_MEAL_IDS],
  enabledMealSlotIds: [...DEFAULT_ENABLED_MEAL_IDS],
  smartDefaults: {
    currency: 'ج.م',
    defaultServings: 4,
    expiringSoonDays: 7,
    quickRecipeMaxMinutes: 30,
  },
  overviewWidgets: {
    kpis: true,
    menu: true,
    shopping: true,
    chores: true,
  },
  overviewWidgetOrder: [...DEFAULT_OVERVIEW_WIDGET_ORDER],
});

const EVENT_NAME = 'home-preferences-updated';

function storageKey(): string {
  return `home_preferences_v1_${CURRENT_WORKSPACE}`;
}

const KNOWN_AR_SLUGS: Array<[RegExp, string]> = [
  [/سحور/, 'suhoor'],
  [/افطار|إفطار|فطار/, 'iftar'],
  [/تحليه|تحلية|حلا|حلويات/, 'dessert'],
  [/لانش/, 'lunchbox'],
  [/قهوه|قهوة|كافيه|نسكافيه/, 'coffee'],
  [/مشروبات|عصير/, 'drinks'],
  [/تمرين|رياضه|جيم|بروتين/, 'workout'],
  [/غداء|غدا/, 'lunch_extra'],
  [/عشاء|عشا/, 'dinner_extra'],
  [/جزار|لحوم/, 'butcher'],
  [/عطار|بهارات/, 'attar'],
  [/فرن|مخبز|عيش/, 'bakery'],
  [/سمك|بحريات/, 'fish'],
  [/فرارجي|دواجن|فراخ/, 'poultry'],
  [/اونلاين|طلبات/, 'online'],
];

function simpleHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

/**
 * Generates a strict ASCII slug matching:
 * - `^custom_[a-z0-9_-]{2,48}$` when prefix is `'custom_'`
 * - `^custom_store_[a-z0-9_-]{2,48}$` when prefix is `'custom_store_'`
 */
export function makeCustomSlug(prefix: 'custom_' | 'custom_store_', label: string): string {
  const cleaned = label.trim().toLowerCase();
  const ascii = cleaned
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  let base = ascii;
  if (base.length < 2) {
    const matched = KNOWN_AR_SLUGS.find(([re]) => re.test(cleaned));
    base = matched ? matched[1] : `item_${simpleHash(cleaned)}`;
  }
  const maxBody = 46 - 0;
  const body = base.slice(0, maxBody);
  return `${prefix}${body.length >= 2 ? body : `${body}x1`}`;
}

function makeUniqueSlug(
  prefix: 'custom_' | 'custom_store_',
  label: string,
  existingIds: Set<string>
): string {
  const base = makeCustomSlug(prefix, label);
  if (!existingIds.has(base)) return base;
  let i = 2;
  while (existingIds.has(`${base}_${i}`)) i++;
  return `${base}_${i}`.slice(0, prefix.length + 48);
}

function sanitizeUnitPresets(raw: unknown, fallbackStep: number): number[] {
  if (Array.isArray(raw)) {
    const nums = raw.filter(v => typeof v === 'number' && Number.isFinite(v) && v > 0);
    if (nums.length > 0) return nums.slice(0, 8);
  }
  return fallbackStep >= 50 ? [100, 250, 500, 750] : fallbackStep < 1 ? [0.25, 0.5, 1, 1.5, 2, 3] : [1, 2, 3, 4, 6];
}

function normalizePreferences(raw: Partial<HomePreferences> | null | undefined): HomePreferences {
  const base = DEFAULT_HOME_PREFERENCES();
  if (!raw || typeof raw !== 'object') return base;

  const customUnits: HomeUnitOption[] = Array.isArray(raw.customUnits)
    ? raw.customUnits
        .filter(u => u && typeof u.label === 'string' && u.label.trim().length > 0)
        .map(u => {
          const step = typeof u.step === 'number' && Number.isFinite(u.step) && u.step > 0 ? u.step : 1;
          return {
            id: typeof u.id === 'string' && u.id ? u.id : makeCustomSlug('custom_', u.label),
            label: u.label.trim().slice(0, 40),
            step,
            presets: sanitizeUnitPresets(u.presets, step),
            isBuiltIn: false,
          };
        })
    : [];

  const customStores: HomeStoreOption[] = Array.isArray(raw.customStores)
    ? raw.customStores
        .filter(s => s && typeof s.id === 'string' && /^custom_store_[a-z0-9_-]{2,48}$/.test(s.id) && typeof s.label === 'string' && s.label.trim())
        .map(s => ({
          id: s.id,
          label: s.label.trim().slice(0, 48),
          icon: typeof s.icon === 'string' && s.icon.trim() ? s.icon.trim().slice(0, 8) : '📍',
          isBuiltIn: false,
        }))
    : [];

  const customCategories: HomeCategoryOption[] = Array.isArray(raw.customCategories)
    ? raw.customCategories
        .filter(c => c && typeof c.label === 'string' && c.label.trim().length > 0)
        .map(c => ({
          id: typeof c.id === 'string' && c.id ? c.id : makeCustomSlug('custom_', c.label),
          label: c.label.trim().slice(0, 48),
          isBuiltIn: false,
        }))
    : [];

  const customMealSlots: HomeMealSlotConfig[] = Array.isArray(raw.customMealSlots)
    ? raw.customMealSlots
        .filter(m => m && typeof m.id === 'string' && /^custom_[a-z0-9_-]{2,48}$/.test(m.id) && typeof m.label === 'string' && m.label.trim())
        .map(m => ({
          id: m.id,
          label: m.label.trim().slice(0, 32),
          short: typeof m.short === 'string' && m.short.trim() ? m.short.trim().slice(0, 20) : m.label.trim().slice(0, 20),
          emoji: typeof m.emoji === 'string' && m.emoji.trim() ? m.emoji.trim().slice(0, 8) : '🍽️',
          startHour: typeof m.startHour === 'number' ? m.startHour : undefined,
          endHour: typeof m.endHour === 'number' ? m.endHour : undefined,
          isBuiltIn: false,
        }))
    : [];

  const allMealIds = new Set([...BUILT_IN_MEAL_IDS, ...customMealSlots.map(m => m.id)]);
  const mealSlotOrder = Array.isArray(raw.mealSlotOrder)
    ? [...new Set([...raw.mealSlotOrder.filter(id => allMealIds.has(id)), ...allMealIds])]
    : [...allMealIds];

  const enabledFiltered = Array.isArray(raw.enabledMealSlotIds)
    ? [...new Set(raw.enabledMealSlotIds.filter(id => allMealIds.has(id)))]
    : DEFAULT_ENABLED_MEAL_IDS;
  const enabledMealSlotIds = enabledFiltered.length > 0 ? enabledFiltered : [mealSlotOrder[0] ?? 'breakfast'];

  const sd = raw.smartDefaults;
  const ow = raw.overviewWidgets;

  return {
    customUnits,
    hiddenUnitIds: Array.isArray(raw.hiddenUnitIds) ? raw.hiddenUnitIds.filter(v => typeof v === 'string') : [],
    customLocations: Array.isArray(raw.customLocations)
      ? [...new Set(raw.customLocations.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim().slice(0, 48)))]
      : [],
    hiddenLocations: Array.isArray(raw.hiddenLocations) ? raw.hiddenLocations.filter(v => typeof v === 'string') : [],
    customStores,
    hiddenStoreIds: Array.isArray(raw.hiddenStoreIds) ? raw.hiddenStoreIds.filter(v => typeof v === 'string') : [],
    customCategories,
    hiddenCategoryIds: Array.isArray(raw.hiddenCategoryIds) ? raw.hiddenCategoryIds.filter(v => typeof v === 'string') : [],
    customMealSlots,
    mealSlotOrder,
    enabledMealSlotIds,
    smartDefaults: {
      currency:
        typeof sd?.currency === 'string' && sd.currency.trim()
          ? sd.currency.trim().slice(0, 12)
          : base.smartDefaults.currency,
      defaultServings:
        typeof sd?.defaultServings === 'number' && Number.isInteger(sd.defaultServings) && sd.defaultServings >= 1 && sd.defaultServings <= 100
          ? sd.defaultServings
          : base.smartDefaults.defaultServings,
      expiringSoonDays:
        typeof sd?.expiringSoonDays === 'number' && Number.isInteger(sd.expiringSoonDays) && sd.expiringSoonDays >= 1 && sd.expiringSoonDays <= 60
          ? sd.expiringSoonDays
          : base.smartDefaults.expiringSoonDays,
      quickRecipeMaxMinutes:
        typeof sd?.quickRecipeMaxMinutes === 'number' && Number.isInteger(sd.quickRecipeMaxMinutes) && sd.quickRecipeMaxMinutes >= 5 && sd.quickRecipeMaxMinutes <= 180
          ? sd.quickRecipeMaxMinutes
          : base.smartDefaults.quickRecipeMaxMinutes,
    },
    overviewWidgets: {
      kpis: typeof ow?.kpis === 'boolean' ? ow.kpis : true,
      menu: typeof ow?.menu === 'boolean' ? ow.menu : true,
      shopping: typeof ow?.shopping === 'boolean' ? ow.shopping : true,
      chores: typeof ow?.chores === 'boolean' ? ow.chores : true,
    },
    overviewWidgetOrder: (() => {
      const valid = new Set<HomeOverviewWidgetKey>(DEFAULT_OVERVIEW_WIDGET_ORDER);
      const rawOrder = Array.isArray(raw.overviewWidgetOrder)
        ? raw.overviewWidgetOrder.filter((k): k is HomeOverviewWidgetKey => typeof k === 'string' && valid.has(k as HomeOverviewWidgetKey))
        : [];
      return [...new Set([...rawOrder, ...DEFAULT_OVERVIEW_WIDGET_ORDER])];
    })(),
  };
}

export function loadHomePreferences(): HomePreferences {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return DEFAULT_HOME_PREFERENCES();
    return normalizePreferences(JSON.parse(raw) as Partial<HomePreferences>);
  } catch {
    return DEFAULT_HOME_PREFERENCES();
  }
}

export function saveHomePreferences(next: HomePreferences): HomePreferences {
  const normalized = normalizePreferences(next);
  try {
    localStorage.setItem(storageKey(), JSON.stringify(normalized));
  } catch {
    /* ignore storage errors */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  }
  return normalized;
}

function updateHomePreferences(updater: (current: HomePreferences) => HomePreferences): HomePreferences {
  return saveHomePreferences(updater(loadHomePreferences()));
}

export function subscribeHomePreferences(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === storageKey()) listener();
  };
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useHomePreferences(): HomePreferences {
  const [prefs, setPrefs] = useState<HomePreferences>(() => loadHomePreferences());
  useEffect(() => {
    setPrefs(loadHomePreferences());
    return subscribeHomePreferences(() => setPrefs(loadHomePreferences()));
  }, []);
  return prefs;
}

/* =========================================================================
   Derived Selectors
   ========================================================================= */

export function getAllUnits(prefs: HomePreferences): HomeUnitOption[] {
  return [...DEFAULT_HOME_UNITS, ...prefs.customUnits];
}

export function getVisibleUnits(prefs: HomePreferences): HomeUnitOption[] {
  const hidden = new Set(prefs.hiddenUnitIds);
  return getAllUnits(prefs).filter(u => !hidden.has(u.id));
}

export function getUnitMeta(
  unitLabel: string,
  prefs: HomePreferences = loadHomePreferences()
): { step: number; presets: number[] } {
  const needle = unitLabel.trim().toLowerCase();
  if (!needle) return { step: 1, presets: [1, 2, 3, 4, 6] };
  const all = getAllUnits(prefs);
  const found = all.find(
    u => u.label.trim().toLowerCase() === needle || u.id.toLowerCase() === needle
  );
  if (found) return { step: found.step, presets: found.presets };
  // Smart alias match for common Arabic spelling variants
  if (['كجم', 'كغ', 'kg'].includes(needle)) return { step: 0.25, presets: [0.25, 0.5, 1, 1.5, 2, 3] };
  if (['جم', 'g', 'غ'].includes(needle)) return { step: 50, presets: [100, 250, 500, 750] };
  if (['ملل', 'ml'].includes(needle)) return { step: 50, presets: [100, 250, 500, 750] };
  return { step: 1, presets: [1, 2, 3, 4, 6] };
}

export function getAllLocations(prefs: HomePreferences): string[] {
  return [...new Set([...DEFAULT_HOME_LOCATIONS, ...prefs.customLocations])];
}

export function getVisibleLocations(prefs: HomePreferences): string[] {
  const hidden = new Set(prefs.hiddenLocations);
  const visible = getAllLocations(prefs).filter(l => !hidden.has(l));
  return visible.length > 0 ? visible : ['غير محدد'];
}

export function getAllStores(prefs: HomePreferences): HomeStoreOption[] {
  return [...DEFAULT_HOME_STORES, ...prefs.customStores];
}

export function getVisibleStores(prefs: HomePreferences): HomeStoreOption[] {
  const hidden = new Set(prefs.hiddenStoreIds);
  const visible = getAllStores(prefs).filter(s => !hidden.has(s.id));
  return visible.length > 0 ? visible : [DEFAULT_HOME_STORES[0]];
}

export function getAllCategories(prefs: HomePreferences): HomeCategoryOption[] {
  return [...DEFAULT_HOME_CATEGORIES, ...prefs.customCategories];
}

export function getVisibleCategories(prefs: HomePreferences): HomeCategoryOption[] {
  const hidden = new Set(prefs.hiddenCategoryIds);
  const visible = getAllCategories(prefs).filter(c => !hidden.has(c.id));
  return visible.length > 0 ? visible : [DEFAULT_HOME_CATEGORIES[0]];
}

export function getAllMealSlots(prefs: HomePreferences): HomeMealSlotConfig[] {
  return [...DEFAULT_HOME_MEAL_SLOTS, ...prefs.customMealSlots];
}

export function getOrderedMealSlots(prefs: HomePreferences): HomeMealSlotConfig[] {
  const all = getAllMealSlots(prefs);
  const byId = new Map(all.map(s => [s.id, s]));
  const ordered: HomeMealSlotConfig[] = [];
  for (const id of prefs.mealSlotOrder) {
    const slot = byId.get(id);
    if (slot) {
      ordered.push(slot);
      byId.delete(id);
    }
  }
  for (const rest of byId.values()) ordered.push(rest);
  return ordered;
}

export function getEnabledMealSlots(prefs: HomePreferences): HomeMealSlotConfig[] {
  const enabled = new Set(prefs.enabledMealSlotIds);
  const ordered = getOrderedMealSlots(prefs);
  const list = ordered.filter(s => enabled.has(s.id));
  return list.length > 0 ? list : [ordered[0] ?? DEFAULT_HOME_MEAL_SLOTS[0]];
}

/* =========================================================================
   Mutation Helpers
   ========================================================================= */

export function addCustomUnit(
  label: string,
  step = 1,
  presets?: number[]
): HomeUnitOption | null {
  const trimmed = label.trim().slice(0, 40);
  if (!trimmed) return null;
  let created: HomeUnitOption | null = null;
  updateHomePreferences(cur => {
    const existing = getAllUnits(cur).find(u => u.label.trim() === trimmed);
    if (existing) {
      created = existing;
      return { ...cur, hiddenUnitIds: cur.hiddenUnitIds.filter(id => id !== existing.id) };
    }
    const existingIds = new Set(getAllUnits(cur).map(u => u.id));
    const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
    const option: HomeUnitOption = {
      id: makeUniqueSlug('custom_', trimmed, existingIds),
      label: trimmed,
      step: safeStep,
      presets: sanitizeUnitPresets(presets, safeStep),
      isBuiltIn: false,
    };
    created = option;
    return { ...cur, customUnits: [...cur.customUnits, option] };
  });
  return created;
}

export function toggleUnitHidden(unitId: string): void {
  updateHomePreferences(cur => {
    const isHidden = cur.hiddenUnitIds.includes(unitId);
    const nextHidden = isHidden
      ? cur.hiddenUnitIds.filter(id => id !== unitId)
      : [...cur.hiddenUnitIds, unitId];
    return { ...cur, hiddenUnitIds: nextHidden };
  });
}

export function removeCustomUnit(unitId: string): void {
  updateHomePreferences(cur => ({
    ...cur,
    customUnits: cur.customUnits.filter(u => u.id !== unitId),
    hiddenUnitIds: cur.hiddenUnitIds.filter(id => id !== unitId),
  }));
}

export function addCustomLocation(label: string): string | null {
  const trimmed = label.trim().slice(0, 48);
  if (!trimmed) return null;
  updateHomePreferences(cur => {
    const hiddenLocations = cur.hiddenLocations.filter(l => l !== trimmed);
    if (DEFAULT_HOME_LOCATIONS.includes(trimmed) || cur.customLocations.includes(trimmed)) {
      return { ...cur, hiddenLocations };
    }
    return { ...cur, customLocations: [...cur.customLocations, trimmed], hiddenLocations };
  });
  return trimmed;
}

export function toggleLocationHidden(location: string): void {
  updateHomePreferences(cur => {
    const isHidden = cur.hiddenLocations.includes(location);
    const nextHidden = isHidden
      ? cur.hiddenLocations.filter(l => l !== location)
      : [...cur.hiddenLocations, location];
    return { ...cur, hiddenLocations: nextHidden };
  });
}

export function removeCustomLocation(location: string): void {
  updateHomePreferences(cur => ({
    ...cur,
    customLocations: cur.customLocations.filter(l => l !== location),
    hiddenLocations: cur.hiddenLocations.filter(l => l !== location),
  }));
}

export function addCustomStore(label: string, icon = '📍'): HomeStoreOption | null {
  const trimmed = label.trim().slice(0, 48);
  if (!trimmed) return null;
  let created: HomeStoreOption | null = null;
  updateHomePreferences(cur => {
    const existing = getAllStores(cur).find(s => s.label.trim() === trimmed);
    if (existing) {
      created = existing;
      return { ...cur, hiddenStoreIds: cur.hiddenStoreIds.filter(id => id !== existing.id) };
    }
    const existingIds = new Set(getAllStores(cur).map(s => s.id));
    const store: HomeStoreOption = {
      id: makeUniqueSlug('custom_store_', trimmed, existingIds),
      label: trimmed,
      icon: icon.trim().slice(0, 8) || '📍',
      isBuiltIn: false,
    };
    created = store;
    return { ...cur, customStores: [...cur.customStores, store] };
  });
  return created;
}

export function toggleStoreHidden(storeId: string): void {
  updateHomePreferences(cur => {
    const isHidden = cur.hiddenStoreIds.includes(storeId);
    const nextHidden = isHidden
      ? cur.hiddenStoreIds.filter(id => id !== storeId)
      : [...cur.hiddenStoreIds, storeId];
    return { ...cur, hiddenStoreIds: nextHidden };
  });
}

export function removeCustomStore(storeId: string): void {
  updateHomePreferences(cur => ({
    ...cur,
    customStores: cur.customStores.filter(s => s.id !== storeId),
    hiddenStoreIds: cur.hiddenStoreIds.filter(id => id !== storeId),
  }));
}

export function addCustomCategory(label: string): HomeCategoryOption | null {
  const trimmed = label.trim().slice(0, 48);
  if (!trimmed) return null;
  let created: HomeCategoryOption | null = null;
  updateHomePreferences(cur => {
    const existing = getAllCategories(cur).find(c => c.label.trim() === trimmed);
    if (existing) {
      created = existing;
      return { ...cur, hiddenCategoryIds: cur.hiddenCategoryIds.filter(id => id !== existing.id) };
    }
    const existingIds = new Set(getAllCategories(cur).map(c => c.id));
    const cat: HomeCategoryOption = {
      id: makeUniqueSlug('custom_', trimmed, existingIds),
      label: trimmed,
      isBuiltIn: false,
    };
    created = cat;
    return { ...cur, customCategories: [...cur.customCategories, cat] };
  });
  return created;
}

export function toggleCategoryHidden(categoryId: string): void {
  updateHomePreferences(cur => {
    const isHidden = cur.hiddenCategoryIds.includes(categoryId);
    const nextHidden = isHidden
      ? cur.hiddenCategoryIds.filter(id => id !== categoryId)
      : [...cur.hiddenCategoryIds, categoryId];
    return { ...cur, hiddenCategoryIds: nextHidden };
  });
}

export function removeCustomCategory(categoryId: string): void {
  updateHomePreferences(cur => ({
    ...cur,
    customCategories: cur.customCategories.filter(c => c.id !== categoryId),
    hiddenCategoryIds: cur.hiddenCategoryIds.filter(id => id !== categoryId),
  }));
}

export function addCustomMealSlot(
  label: string,
  emoji = '🍽️',
  enableImmediately = true
): HomeMealSlotConfig | null {
  const trimmed = label.trim().slice(0, 32);
  if (!trimmed) return null;
  let created: HomeMealSlotConfig | null = null;
  updateHomePreferences(cur => {
    const existing = getAllMealSlots(cur).find(m => m.label.trim() === trimmed || m.short.trim() === trimmed);
    if (existing) {
      created = existing;
      const enabled = enableImmediately && !cur.enabledMealSlotIds.includes(existing.id)
        ? [...cur.enabledMealSlotIds, existing.id]
        : cur.enabledMealSlotIds;
      return { ...cur, enabledMealSlotIds: enabled };
    }
    const existingIds = new Set(getAllMealSlots(cur).map(m => m.id));
    const slot: HomeMealSlotConfig = {
      id: makeUniqueSlug('custom_', trimmed, existingIds),
      label: trimmed,
      short: trimmed.slice(0, 16),
      emoji: emoji.trim().slice(0, 8) || '🍽️',
      isBuiltIn: false,
    };
    created = slot;
    return {
      ...cur,
      customMealSlots: [...cur.customMealSlots, slot],
      mealSlotOrder: [...cur.mealSlotOrder, slot.id],
      enabledMealSlotIds: enableImmediately
        ? [...cur.enabledMealSlotIds, slot.id]
        : cur.enabledMealSlotIds,
    };
  });
  return created;
}

export function toggleMealSlotEnabled(slotId: string): void {
  updateHomePreferences(cur => {
    const isEnabled = cur.enabledMealSlotIds.includes(slotId);
    if (isEnabled && cur.enabledMealSlotIds.length <= 1) {
      return cur; // Keep at least 1 meal slot visible
    }
    const nextEnabled = isEnabled
      ? cur.enabledMealSlotIds.filter(id => id !== slotId)
      : [...cur.enabledMealSlotIds, slotId];
    return { ...cur, enabledMealSlotIds: nextEnabled };
  });
}

export function moveMealSlot(slotId: string, direction: 'up' | 'down'): void {
  updateHomePreferences(cur => {
    const order = getOrderedMealSlots(cur).map(s => s.id);
    const idx = order.indexOf(slotId);
    if (idx < 0) return cur;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= order.length) return cur;
    const next = [...order];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    return { ...cur, mealSlotOrder: next };
  });
}

export function removeCustomMealSlot(slotId: string): void {
  updateHomePreferences(cur => {
    const customMealSlots = cur.customMealSlots.filter(m => m.id !== slotId);
    const mealSlotOrder = cur.mealSlotOrder.filter(id => id !== slotId);
    const nextEnabled = cur.enabledMealSlotIds.filter(id => id !== slotId);
    return {
      ...cur,
      customMealSlots,
      mealSlotOrder,
      enabledMealSlotIds: nextEnabled.length > 0 ? nextEnabled : ['breakfast'],
    };
  });
}

export function applyHomeLifestylePreset(presetId: HomeLifestylePresetId): HomePreferences {
  return updateHomePreferences(cur => {
    if (presetId === 'classic') {
      return {
        ...cur,
        enabledMealSlotIds: ['breakfast', 'lunch', 'dinner'],
        overviewWidgets: { ...cur.overviewWidgets, menu: true, chores: true, shopping: true, kpis: true },
      };
    }
    if (presetId === 'two_meals') {
      return {
        ...cur,
        enabledMealSlotIds: ['breakfast', 'lunch'],
      };
    }
    if (presetId === 'full_family') {
      return {
        ...cur,
        enabledMealSlotIds: ['breakfast', 'lunch', 'dinner', 'snack'],
        overviewWidgets: { ...cur.overviewWidgets, menu: true, chores: true, shopping: true, kpis: true },
      };
    }
    if (presetId === 'ramadan') {
      const ramadanSlots: HomeMealSlotConfig[] = [
        { id: 'custom_iftar', label: 'إفطار', short: 'إفطار', emoji: '🏮', startHour: 15, endHour: 21, isBuiltIn: false },
        { id: 'custom_dessert', label: 'تحلية ومشروبات', short: 'تحلية', emoji: '☕', startHour: 21, endHour: 1, isBuiltIn: false },
        { id: 'custom_suhoor', label: 'سحور', short: 'سحور', emoji: '🌙', startHour: 1, endHour: 6, isBuiltIn: false },
      ];
      const byId = new Map(cur.customMealSlots.map(s => [s.id, s]));
      for (const s of ramadanSlots) {
        if (!byId.has(s.id)) byId.set(s.id, s);
      }
      const ramadanIds = ramadanSlots.map(s => s.id);
      const nextOrder = [...new Set([...ramadanIds, ...cur.mealSlotOrder])];
      return {
        ...cur,
        customMealSlots: [...byId.values()],
        mealSlotOrder: nextOrder,
        enabledMealSlotIds: ramadanIds,
      };
    }
    // kitchen_only
    return {
      ...cur,
      overviewWidgets: { ...cur.overviewWidgets, kpis: true, menu: true, shopping: true, chores: false },
    };
  });
}

export function updateSmartDefaults(patch: Partial<HomeSmartDefaults>): void {
  updateHomePreferences(cur => ({
    ...cur,
    smartDefaults: { ...cur.smartDefaults, ...patch },
  }));
}

export function toggleOverviewWidget(key: HomeOverviewWidgetKey): void {
  updateHomePreferences(cur => ({
    ...cur,
    overviewWidgets: {
      ...cur.overviewWidgets,
      [key]: !cur.overviewWidgets[key],
    },
  }));
}

export function moveOverviewWidget(key: HomeOverviewWidgetKey, direction: 'up' | 'down'): void {
  updateHomePreferences(cur => {
    const order = [...cur.overviewWidgetOrder];
    const idx = order.indexOf(key);
    if (idx < 0) return cur;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= order.length) return cur;
    [order[idx], order[swapIdx]] = [order[swapIdx], order[idx]];
    return { ...cur, overviewWidgetOrder: order };
  });
}

export function resetHomePreferences(): HomePreferences {
  return saveHomePreferences(DEFAULT_HOME_PREFERENCES());
}

/* =========================================================================
   Smart Context-Aware Unit Suggestions
   ========================================================================= */

interface UnitSuggestionRule {
  keywords: string[];
  recipe: string[];
  pantry: string[];
}

const SMART_UNIT_RULES: UnitSuggestionRule[] = [
  {
    keywords: ['بيض', 'بيضه', 'بيضة', 'صفار', 'بياض'],
    recipe: ['حبة', 'قطعة', 'كوب'],
    pantry: ['قطعة', 'طبق', 'كرتونة', 'علبة'],
  },
  {
    keywords: [
      'لبن', 'حليب', 'زيت', 'ماء', 'ميه', 'عصير', 'خل', 'كريمه', 'كريمة',
      'لبن رايب', 'صلصه', 'صلصة', 'صوص', 'صويا', 'عسل', 'سمن', 'شربات', 'مرقه', 'مرقة', 'شوربه', 'شوربة',
    ],
    recipe: ['كوب', 'ملعقة كبيرة', 'ملعقة صغيرة', 'مل', 'لتر'],
    pantry: ['لتر', 'مل', 'زجاجة', 'علبة', 'كيس', 'برطمان'],
  },
  {
    keywords: ['ثوم', 'توم', 'زنجبيل', 'جنزبيل'],
    recipe: ['فص', 'ملعقة صغيرة', 'ملعقة كبيرة', 'حبة'],
    pantry: ['كيلو', 'جرام', 'قطعة', 'برطمان'],
  },
  {
    keywords: [
      'ملح', 'فلفل اسود', 'فلفل ابيض', 'كمون', 'كزبره', 'كزبرة', 'بابريكا', 'كركم',
      'بهارات', 'توابل', 'قرفه', 'قرفة', 'هيل', 'حبهان', 'قرنفل', 'زعتر', 'روزماري',
      'بيكنج', 'فانيليا', 'خميره', 'خميرة', 'شطه', 'شطة', 'كاري', 'سماق', 'نسكافيه', 'قهوه', 'قهوة', 'شاي', 'كاكاو', 'نشا',
    ],
    recipe: ['رشة', 'ملعقة صغيرة', 'ملعقة كبيرة', 'جرام', 'كوب'],
    pantry: ['جرام', 'كيس', 'علبة', 'برطمان', 'كيلو'],
  },
  {
    keywords: ['بقدونس', 'شبت', 'جرجير', 'نعناع', 'كرفس', 'خس', 'ملوخيه', 'ملوخية', 'سبانخ', 'ورق عنب', 'كرنب'],
    recipe: ['حزمة', 'كوب', 'ملعقة كبيرة'],
    pantry: ['حزمة', 'ربطة', 'كيس', 'كيلو'],
  },
  {
    keywords: [
      'فراخ', 'دجاج', 'بانيه', 'صدور', 'وراك', 'لحم', 'لحمه', 'لحمة', 'مفروم',
      'سجق', 'كفته', 'كفتة', 'كبده', 'كبدة', 'سمك', 'جمبري', 'تونه', 'تونة', 'برجر', 'ستيك', 'بط', 'حمام',
    ],
    recipe: ['كيلو', 'جرام', 'قطعة', 'حبة', 'كوب'],
    pantry: ['كيلو', 'جرام', 'كيس', 'علبة', 'قطعة'],
  },
  {
    keywords: [
      'رز', 'ارز', 'مكرونه', 'مكرونة', 'شعريه', 'شعرية', 'لسان عصفور', 'دقيق', 'طحين',
      'سكر', 'عدس', 'فول', 'حمص', 'لوبيا', 'فاصوليا', 'شوفان', 'سميد', 'بقسماط', 'برغل', 'فريك', 'سمسم',
    ],
    recipe: ['كوب', 'ملعقة كبيرة', 'جرام', 'كيلو'],
    pantry: ['كيلو', 'جرام', 'كيس', 'علبة', 'برطمان'],
  },
  {
    keywords: [
      'طماطم', 'قوطه', 'قوطة', 'بصل', 'بطاطس', 'بطاطا', 'جزر', 'خيار', 'كوسه', 'كوسة',
      'باذنجان', 'فلفل', 'ليمون', 'برتقال', 'تفاح', 'موز', 'مانجو', 'فراوله', 'فراولة', 'عنب', 'خوخ', 'رمان', 'باميه', 'بامية', 'بسله', 'بسلة',
    ],
    recipe: ['حبة', 'قطعة', 'كوب', 'جرام', 'كيلو'],
    pantry: ['كيلو', 'جرام', 'قطعة', 'كيس'],
  },
  {
    keywords: ['جبن', 'جبنه', 'جبنة', 'زبده', 'زبدة', 'قشطه', 'قشطة', 'زبادي', 'مايونيز', 'كاتشب', 'طحينه', 'طحينة', 'مربي', 'مربى', 'نوتيلا', 'حلاوه', 'حلاوة'],
    recipe: ['ملعقة كبيرة', 'ملعقة صغيرة', 'كوب', 'جرام', 'قطعة'],
    pantry: ['علبة', 'برطمان', 'جرام', 'كيلو', 'قطعة'],
  },
  {
    keywords: ['عيش', 'خبز', 'توست', 'فينو', 'رقاق', 'جلاش', 'كريب', 'بسكويت', 'كيك', 'باتيه', 'كرواسون'],
    recipe: ['قطعة', 'حبة', 'كيس'],
    pantry: ['كيس', 'علبة', 'قطعة'],
  },
  {
    keywords: ['صابون', 'كلور', 'ديتول', 'مناديل', 'شامبو', 'شاور', 'معجون', 'اريال', 'تايد', 'برسيل', 'اوكسي', 'منظف', 'معطر', 'فوط', 'دواء', 'برشام', 'فيتامين', 'مسكن', 'حفاضات', 'بامبرز'],
    recipe: ['قطعة', 'مل'],
    pantry: ['زجاجة', 'علبة', 'كيس', 'قطعة', 'شريط', 'لتر', 'مل'],
  },
];

function normalizeArabicMatch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export function suggestUnitsForItem(
  itemName: string,
  allUnits: string[],
  context: 'recipe' | 'pantry' = 'pantry'
): { suggested: string[]; rest: string[]; matched: boolean } {
  const normalized = normalizeArabicMatch(itemName);
  const uniqueAll = [...new Set(allUnits.map(u => u.trim()).filter(Boolean))];
  if (!normalized || normalized.length < 2) {
    return { suggested: uniqueAll, rest: [], matched: false };
  }

  for (const rule of SMART_UNIT_RULES) {
    const hit = rule.keywords.some(kw => {
      const nkw = normalizeArabicMatch(kw);
      return normalized === nkw || normalized.includes(nkw);
    });
    if (!hit) continue;

    const preferred = rule[context];
    const suggested = [...new Set(preferred)];
    const suggestedSet = new Set(suggested);
    const rest = uniqueAll.filter(u => !suggestedSet.has(u));
    return {
      suggested,
      rest,
      matched: rest.length > 0,
    };
  }

  return { suggested: uniqueAll, rest: [], matched: false };
}
