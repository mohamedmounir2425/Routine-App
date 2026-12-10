import { getLocalDateString } from '../../utils/dateUtils';
import type { MealType } from './recipes/recipeModel';

export type CoreMealSlot = 'breakfast' | 'lunch' | 'dinner';
export type MealSlotId = CoreMealSlot | 'snack' | 'sandwich';

export interface TodayMealPlan {
  /** Recipe id per meal slot */
  slots: Partial<Record<MealSlotId, string>>;
  /** Extra meal slots enabled for today (e.g., snack, sandwich) */
  extraSlots: ('snack' | 'sandwich')[];
}

export const MEAL_SLOT_META: Record<
  MealSlotId,
  { id: MealSlotId; label: string; short: string; emoji: string; mealType: MealType }
> = {
  breakfast: { id: 'breakfast', label: 'الفطار', short: 'فطار', emoji: '☀️', mealType: 'breakfast' },
  lunch: { id: 'lunch', label: 'الغداء', short: 'غداء', emoji: '🍽️', mealType: 'lunch' },
  dinner: { id: 'dinner', label: 'العشاء', short: 'عشاء', emoji: '🌙', mealType: 'dinner' },
  snack: { id: 'snack', label: 'سناكس', short: 'سناكس', emoji: '🍪', mealType: 'snack' },
  sandwich: { id: 'sandwich', label: 'سندوتشات', short: 'سندوتشات', emoji: '🥪', mealType: 'sandwich' },
};

const EVENT_NAME = 'home-meal-plan-updated';

function storageKey(date = getLocalDateString()) {
  return `home_meal_plan_${date}`;
}

/** Smart default meal slot based on current hour of the day. */
export function getCurrentMealSlot(date = new Date()): CoreMealSlot {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'breakfast';
  if (hour >= 12 && hour < 19) return 'lunch';
  return 'dinner';
}

export function loadTodayMealPlan(date = getLocalDateString()): TodayMealPlan {
  try {
    const raw = localStorage.getItem(storageKey(date));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TodayMealPlan>;
      return {
        slots: parsed.slots && typeof parsed.slots === 'object' ? parsed.slots : {},
        extraSlots: Array.isArray(parsed.extraSlots)
          ? parsed.extraSlots.filter((s): s is 'snack' | 'sandwich' => s === 'snack' || s === 'sandwich')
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
  if ((slot === 'snack' || slot === 'sandwich') && recipeId && !extraSlots.includes(slot)) {
    extraSlots.push(slot);
  }
  const next: TodayMealPlan = { slots: nextSlots, extraSlots };
  saveTodayMealPlan(next, date);
  return next;
}

export function addExtraMealSlot(slot: 'snack' | 'sandwich', date = getLocalDateString()): TodayMealPlan {
  const current = loadTodayMealPlan(date);
  if (current.extraSlots.includes(slot)) return current;
  const next: TodayMealPlan = { ...current, extraSlots: [...current.extraSlots, slot] };
  saveTodayMealPlan(next, date);
  return next;
}

export function removeExtraMealSlot(slot: 'snack' | 'sandwich', date = getLocalDateString()): TodayMealPlan {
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
