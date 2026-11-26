export type NutritionDisplayMode = 'written' | 'meals';

export type NutritionAdherenceStatus = 'adhered' | 'partial' | 'not_adhered';

export type WeightUnit = 'kg' | 'lb';

export interface NutritionMealItem {
  id: string;
  text: string;
  personalQuantity?: string;
  alternatives?: string;
  recipeId?: string | null;
  recipeTitleSnapshot?: string;
}

export interface NutritionMealSlot {
  id: string;
  label: string;
  items: NutritionMealItem[];
}

export interface NutritionDailyLog {
  id: string;
  planId: string;
  date: string; // YYYY-MM-DD local date
  status: NutritionAdherenceStatus;
  note?: string;
  updatedAt: string;
}

export interface WeightLog {
  id: string;
  planId: string;
  date: string; // YYYY-MM-DD local date
  weight: number;
  unit: WeightUnit;
  note?: string;
  updatedAt: string;
}

export interface NutritionPlan {
  id: string;
  name: string;
  description?: string;
  durationText?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  displayMode: NutritionDisplayMode;
  writtenContent: string;
  rulesAndNotes: string;
  meals: NutritionMealSlot[];
  trackingEnabled: boolean;
  weightTrackingEnabled: boolean;
  isActive: boolean;
  isArchived?: boolean;
  dailyLogs: NutritionDailyLog[];
  weightLogs: WeightLog[];
  createdAt: string;
  updatedAt: string;
}

export interface LinkedRecipeSummary {
  id: string;
  title: string;
  category: string;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  servings: number;
  ingredients: Array<{
    id: string;
    name: string;
    quantity: string;
    isOptional?: boolean;
  }>;
  steps: string[];
  tags: string[];
  notes: string;
}
