import { db, type RoutineDatabase } from './database';

export interface HomeRecipeLinkTarget {
  id: string;
  title: string;
  mealTypes: string[];
  ingredients: Array<{ name: string; quantity: string }>;
  steps: string[];
  notes: string;
  imageUrl: string;
  videoUrl: string;
  durationMinutes: number | null;
  servings: number | null;
  isFavorite: boolean;
  isLight: boolean;
}

/**
 * Shared read-only adapter over `db.recipes` so the Health Nutrition feature
 * can link to and preview Home recipes without importing from `src/features/home`.
 */
export async function listLinkableHomeRecipes(database: RoutineDatabase = db): Promise<HomeRecipeLinkTarget[]> {
  const rows = await database.recipes.toArray();
  return rows
    .map((r) => ({
      id: r.id,
      title: r.title,
      mealTypes: Array.isArray(r.mealTypes) ? [...r.mealTypes] : [],
      ingredients: Array.isArray(r.ingredients) ? r.ingredients.map((i) => ({ name: i.name, quantity: i.quantity })) : [],
      steps: Array.isArray(r.steps) ? [...r.steps] : [],
      notes: r.notes || '',
      imageUrl: r.imageUrl || '',
      videoUrl: r.videoUrl || '',
      durationMinutes: r.durationMinutes ?? null,
      servings: r.servings ?? null,
      isFavorite: Boolean(r.isFavorite),
      isLight: Boolean(r.isLight),
    }))
    .sort((a, b) => a.title.localeCompare(b.title, 'ar'));
}

export async function getLinkableHomeRecipeById(
  recipeId: string | null | undefined,
  database: RoutineDatabase = db
): Promise<HomeRecipeLinkTarget | null> {
  if (!recipeId) return null;
  const r = await database.recipes.get(recipeId);
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    mealTypes: Array.isArray(r.mealTypes) ? [...r.mealTypes] : [],
    ingredients: Array.isArray(r.ingredients) ? r.ingredients.map((i) => ({ name: i.name, quantity: i.quantity })) : [],
    steps: Array.isArray(r.steps) ? [...r.steps] : [],
    notes: r.notes || '',
    imageUrl: r.imageUrl || '',
    videoUrl: r.videoUrl || '',
    durationMinutes: r.durationMinutes ?? null,
    servings: r.servings ?? null,
    isFavorite: Boolean(r.isFavorite),
    isLight: Boolean(r.isLight),
  };
}
