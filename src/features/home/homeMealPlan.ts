import { getLocalDateString } from '../../utils/dateUtils';
import type { MealType } from './recipes/recipeModel';
import {
  getAllMealSlots,
  getEnabledMealSlots,
  loadHomePreferences,
  type HomePreferences,
} from './homePreferences';

export type CoreMealSlot = 'breakfast' | 'lunch' | 'dinner';
export type MealSlotId = string;

export interface TodayMealPlan {
  /** Recipe id per meal slot */
  slots: Partial<Record<MealSlotId, string>>;
  /** Extra one-off meal slots enabled for today (built-in or custom_*) */
  extraSlots: string[];
}

export interface ResolvedMealSlotMeta {
  id: string;
  label: string;
  short: string;
  emoji: string;
  mealType: MealType;
  isBuiltIn: boolean;
}

export const MEAL_SLOT_META: Record<
  'breakfast' | 'lunch' | 'dinner' | 'snack' | 'sandwich',
  { id: MealSlotId; label: string; short: string; emoji: string; mealType: MealType }
> = {
  breakfast: { id: 'breakfast', label: 'الفطار', short: 'فطار', emoji: '☀️', mealType: 'breakfast' },
  lunch: { id: 'lunch', label: 'الغداء', short: 'غداء', emoji: '🍽️', mealType: 'lunch' },
  dinner: { id: 'dinner', label: 'العشاء', short: 'عشاء', emoji: '🌙', mealType: 'dinner' },
  snack: { id: 'snack', label: 'سناكس', short: 'سناكس', emoji: '🍪', mealType: 'snack' },
  sandwich: { id: 'sandwich', label: 'سندوتشات', short: 'سندوتشات', emoji: '🥪', mealType: 'sandwich' },
};

const BUILT_IN_SET = new Set(['breakfast', 'lunch', 'dinner', 'snack', 'sandwich']);

export function isBuiltInMealSlot(slotId: string): slotId is 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'sandwich' {
  return BUILT_IN_SET.has(slotId);
}

export function getMealSlotMeta(
  slotId: string,
  prefs: HomePreferences = loadHomePreferences()
): ResolvedMealSlotMeta {
  if (isBuiltInMealSlot(slotId)) {
    return { ...MEAL_SLOT_META[slotId], isBuiltIn: true };
  }
  const found = getAllMealSlots(prefs).find(s => s.id === slotId);
  if (found) {
    return {
      id: found.id,
      label: found.label,
      short: found.short,
      emoji: found.emoji,
      mealType: found.id as MealType,
      isBuiltIn: Boolean(found.isBuiltIn),
    };
  }
  return {
    id: slotId,
    label: 'وجبة',
    short: 'وجبة',
    emoji: '🍽️',
    mealType: slotId as MealType,
    isBuiltIn: false,
  };
}

const EVENT_NAME = 'home-meal-plan-updated';

function storageKey(date = getLocalDateString()) {
  return `home_meal_plan_${date}`;
}

/** Legacy smart default core meal slot based on current hour of the day. */
export function getCurrentMealSlot(date = new Date()): CoreMealSlot {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'breakfast';
  if (hour >= 12 && hour < 19) return 'lunch';
  return 'dinner';
}

function isHourInRange(hour: number, start?: number, end?: number): boolean {
  if (start === undefined || end === undefined) return false;
  if (start <= end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

/** Smart default meal slot chosen from the user's currently enabled slots. */
export function getSmartCurrentMealSlot(
  prefs: HomePreferences = loadHomePreferences(),
  date = new Date()
): string {
  const enabled = getEnabledMealSlots(prefs);
  const hour = date.getHours();
  const byHour = enabled.find(s => isHourInRange(hour, s.startHour, s.endHour));
  if (byHour) return byHour.id;
  const fallbackCore = getCurrentMealSlot(date);
  if (enabled.some(s => s.id === fallbackCore)) return fallbackCore;
  return enabled[0]?.id ?? fallbackCore;
}

export function loadTodayMealPlan(date = getLocalDateString()): TodayMealPlan {
  try {
    const raw = localStorage.getItem(storageKey(date));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TodayMealPlan>;
      return {
        slots: parsed.slots && typeof parsed.slots === 'object' ? parsed.slots : {},
        extraSlots: Array.isArray(parsed.extraSlots)
          ? parsed.extraSlots.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          : [],
      };
    }
    // Migrate legacy single pinned meal into the current meal slot if present
    const legacyPin = localStorage.getItem(`home_pinned_meal_${date}`);
    if (legacyPin) {
      return { slots: { [getCurrentMealSlot()]: legacyPin }, extraSlots: [] };
    }
  } catch {
    /* ignore storage errors */
  }
  return { slots: {}, extraSlots: [] };
}

export function saveTodayMealPlan(plan: TodayMealPlan, date = getLocalDateString()): void {
  try {
    localStorage.setItem(storageKey(date), JSON.stringify(plan));
  } catch {
    /* ignore storage errors */
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function setMealForSlot(slot: MealSlotId, recipeId: string | null, date = getLocalDateString()): TodayMealPlan {
  const current = loadTodayMealPlan(date);
  const nextSlots = { ...current.slots };
  if (recipeId) {
    nextSlots[slot] = recipeId;
  } else {
    delete nextSlots[slot];
  }
  const extraSlots = [...current.extraSlots];
  const enabledIds = new Set(loadHomePreferences().enabledMealSlotIds);
  if (recipeId && !enabledIds.has(slot) && !extraSlots.includes(slot)) {
    extraSlots.push(slot);
  }
  const next: TodayMealPlan = { slots: nextSlots, extraSlots };
  saveTodayMealPlan(next, date);
  return next;
}

export function addExtraMealSlot(slot: string, date = getLocalDateString()): TodayMealPlan {
  const current = loadTodayMealPlan(date);
  if (current.extraSlots.includes(slot)) return current;
  const next: TodayMealPlan = { ...current, extraSlots: [...current.extraSlots, slot] };
  saveTodayMealPlan(next, date);
  return next;
}

export function removeExtraMealSlot(slot: string, date = getLocalDateString()): TodayMealPlan {
  const current = loadTodayMealPlan(date);
  const nextSlots = { ...current.slots };
  delete nextSlots[slot];
  const next: TodayMealPlan = {
    slots: nextSlots,
    extraSlots: current.extraSlots.filter(s => s !== slot),
  };
  saveTodayMealPlan(next, date);
  return next;
}

export function subscribeTodayMealPlan(listener: () => void): () => void {
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener('storage', listener);
  };
}
