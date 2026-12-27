export const MEAL_TYPES = [
  { id: 'breakfast', label: 'الإفطار', icon: '🍳' },
  { id: 'lunch', label: 'الغداء', icon: '🍲' },
  { id: 'dinner', label: 'العشاء', icon: '🥗' },
  { id: 'snack', label: 'الوجبات الخفيفة', icon: '🍿' },
  { id: 'sandwich', label: 'السندويشات', icon: '🥪' },
] as const;
export const CUSTOM_MEAL_TYPE_RE = /^custom_[a-z0-9_-]{2,48}$/;
export type BuiltInMealType = typeof MEAL_TYPES[number]['id'];
export type MealType = BuiltInMealType | (string & {});
export function isValidMealType(id: string): boolean {
  return MEAL_TYPES.some(item => item.id === id) || CUSTOM_MEAL_TYPE_RE.test(id);
}
export interface RecipeIngredient {
  name: string;
  quantity: string;
  /** Optional link to HouseholdItem.id for exact inventory matching */
  householdItemId?: string | null;
  /** Whether this ingredient is essential for cooking the recipe (default true) */
  isEssential?: boolean;
}
export interface Recipe {
  id: string;
  title: string;
  mealTypes: MealType[];
  ingredients: RecipeIngredient[];
  steps: string[];
  notes: string;
  imageUrl: string;
  videoUrl: string;
  durationMinutes: number | null;
  servings: number | null;
  isFavorite: boolean;
  isLight: boolean;
  createdAt: string;
  updatedAt: string;
}
export type RecipeDraft = Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>;
export const emptyRecipe = (): RecipeDraft => ({ title: '', mealTypes: [], ingredients: [], steps: [], notes: '', imageUrl: '', videoUrl: '', durationMinutes: null, servings: null, isFavorite: false, isLight: false });

export function normalizeFoodText(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
}
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const FACEBOOK_HOSTS = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch', 'www.fb.watch']);
const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']);
const TIKTOK_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com']);
const ALLOWED_VIDEO_HOSTS = new Set([
  ...YOUTUBE_HOSTS,
  ...FACEBOOK_HOSTS,
  ...INSTAGRAM_HOSTS,
  ...TIKTOK_HOSTS,
]);

export function safeMediaUrl(value: string, video = false): string {
  if (!value.trim()) return '';
  try {
    const url = new URL(value.trim());
    if (value.trim().length > 2048 || url.protocol !== 'https:' || url.username || url.password) throw new Error();
    if (video && !ALLOWED_VIDEO_HOSTS.has(url.hostname.toLowerCase())) throw new Error();
    return url.href;
  } catch { throw new Error(video ? 'اكتب رابط فيديو صحيح من YouTube أو Facebook أو Instagram أو TikTok يبدأ بـ https://' : 'اكتب رابط صورة صحيح يبدأ بـ https://'); }
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;
    let id = '';
    if (host === 'youtu.be') {
      id = url.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
    } else if (url.pathname === '/watch') {
      id = url.searchParams.get('v') ?? '';
    } else {
      const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);
      id = match?.[1] ?? '';
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function isExpiringSocialImageUrl(rawUrl: string): boolean {
  if (!rawUrl.trim()) return false;
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return (
      host === 'fbcdn.net' ||
      host.endsWith('.fbcdn.net') ||
      host === 'cdninstagram.com' ||
      host.endsWith('.cdninstagram.com') ||
      host === 'fbsbx.com' ||
      host.endsWith('.fbsbx.com')
    );
  } catch {
    return false;
  }
}

export function getVideoSourceLabel(rawUrl: string): string {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    if (YOUTUBE_HOSTS.has(host)) return 'YouTube';
    if (FACEBOOK_HOSTS.has(host)) return 'Facebook';
    if (INSTAGRAM_HOSTS.has(host)) return 'Instagram';
    if (TIKTOK_HOSTS.has(host)) return 'TikTok';
  } catch {
    // Fallback below
  }
  return 'المصدر';
}

export function extractFirstUrl(text: string): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s<>"'()]+/i);
  if (!match) return null;
  return match[0].replace(/[.,،)\]!؛؟]+$/, '').trim() || null;
}

export interface SharedRecipePayload {
  title: string;
  videoUrl: string;
  notes: string;
  sourceUrl: string;
}

const SHARE_NOISE_PATTERNS = [
  /شاهد هذا الفيديو على فيسبوك/gi,
  /شاهد هذا المقطع على فيسبوك/gi,
  /watch this video on facebook/gi,
  /watch this reel on instagram/gi,
  /check out .+ on tiktok/gi,
];

export function parseSharedRecipeInput(input: {
  title?: string | null;
  text?: string | null;
  url?: string | null;
}): SharedRecipePayload {
  const rawTitle = input.title?.trim() ?? '';
  const rawText = input.text?.trim() ?? '';
  const rawUrl = input.url?.trim() ?? '';

  const candidateUrl =
    (rawUrl && /^https?:\/\//i.test(rawUrl) ? extractFirstUrl(rawUrl) ?? rawUrl : null) ??
    extractFirstUrl(rawText) ??
    extractFirstUrl(rawTitle) ??
    '';

  let videoUrl = '';
  let notes = '';
  if (candidateUrl) {
    try {
      videoUrl = safeMediaUrl(candidateUrl, true);
    } catch {
      if (/^https:\/\//i.test(candidateUrl)) {
        notes = `المصدر: ${candidateUrl}`;
      }
    }
  }

  let title = rawTitle || rawText.replace(candidateUrl, '');
  for (const pattern of SHARE_NOISE_PATTERNS) {
    title = title.replace(pattern, '');
  }
  title = title
    .replace(candidateUrl, '')
    .replace(/^[\s|•\-–—:!.,،؛؟]+|[\s|•\-–—:!.,،؛؟]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  return {
    title,
    videoUrl,
    notes,
    sourceUrl: candidateUrl,
  };
}
export function cleanRecipeDraft(draft: RecipeDraft): RecipeDraft {
  const title = draft.title.trim();
  if (!title || title.length > 160) throw new Error('اسم الأكلة مطلوب، بحد أقصى ١٦٠ حرف.');
  if (draft.mealTypes.some(type => !isValidMealType(type))) throw new Error('تصنيف الوجبة غير صحيح.');
  if (draft.ingredients.length > 100 || draft.steps.length > 100) throw new Error('الحد الأقصى ١٠٠ مكون و١٠٠ خطوة.');
  if (draft.ingredients.some(item => !item.name.trim() && item.quantity.trim())) throw new Error('اكتب اسم المكون بجانب كميته.');
  if (draft.ingredients.some(item => item.name.length > 160 || item.quantity.length > 120) || draft.steps.some(step => step.length > 4000) || draft.notes.length > 8000) throw new Error('التفاصيل أطول من الحد المسموح.');
  for (const [value, max] of [[draft.durationMinutes, 1440], [draft.servings, 100]] as const) if (value !== null && (!Number.isInteger(value) || value < 1 || value > max)) throw new Error('راجع المدة وعدد الأفراد؛ استخدم أرقامًا صحيحة موجبة.');
  return {
    ...draft,
    title,
    mealTypes: [...new Set(draft.mealTypes)],
    ingredients: draft.ingredients
      .filter(item => item.name.trim())
      .map(item => ({
        name: item.name.trim(),
        quantity: item.quantity.trim(),
        ...(item.householdItemId ? { householdItemId: item.householdItemId.trim() } : {}),
        ...(item.isEssential === false ? { isEssential: false } : {}),
      })),
    steps: draft.steps.map(step => step.trim()).filter(Boolean),
    notes: draft.notes.trim(),
    imageUrl: safeMediaUrl(draft.imageUrl),
    videoUrl: safeMediaUrl(draft.videoUrl, true),
  };
}
export function validateRecipeRecord(value: unknown): asserts value is Recipe {
  if (!value || typeof value !== 'object') throw new Error('بيانات الأكلة غير صحيحة.');
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id.trim() || row.id.length > 512 || typeof row.title !== 'string' || !Array.isArray(row.mealTypes) || row.mealTypes.some(v => typeof v !== 'string') || !Array.isArray(row.ingredients) || row.ingredients.some(v => !v || typeof v !== 'object' || typeof v.name !== 'string' || typeof v.quantity !== 'string') || !Array.isArray(row.steps) || row.steps.some(v => typeof v !== 'string') || typeof row.notes !== 'string' || typeof row.imageUrl !== 'string' || typeof row.videoUrl !== 'string' || typeof row.isFavorite !== 'boolean' || typeof row.isLight !== 'boolean' || !['createdAt', 'updatedAt'].every(key => typeof row[key] === 'string' && Number.isFinite(Date.parse(row[key] as string)))) throw new Error('بيانات الأكلة غير مكتملة أو غير صحيحة.');
  cleanRecipeDraft(value as Recipe);
}
export interface RecipeFilters { meal: MealType | 'all'; query: string; ingredients: string; favorites: boolean; light: boolean; quick: boolean; sort: 'recent' | 'title' | 'duration' }
export const defaultRecipeFilters: RecipeFilters = { meal: 'all', query: '', ingredients: '', favorites: false, light: false, quick: false, sort: 'recent' };
export function filterRecipes(recipes: Recipe[], filter: RecipeFilters, quickMaxMinutes = 30): Recipe[] {
  const query = normalizeFoodText(filter.query);
  const wanted = filter.ingredients.split(/[,،\n]+/).map(normalizeFoodText).filter(Boolean);
  return recipes.filter(recipe => (filter.meal === 'all' || recipe.mealTypes.includes(filter.meal))
    && (!filter.favorites || recipe.isFavorite) && (!filter.light || recipe.isLight)
    && (!filter.quick || recipe.durationMinutes !== null && recipe.durationMinutes <= quickMaxMinutes)
    && (!query || normalizeFoodText([recipe.title, recipe.notes, ...recipe.ingredients.map(item => item.name)].join(' ')).includes(query))
    && wanted.every(term => recipe.ingredients.some(item => normalizeFoodText(item.name).includes(term))))
    .sort((a, b) => filter.sort === 'title' ? a.title.localeCompare(b.title, 'ar') : filter.sort === 'duration' ? (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity) || a.title.localeCompare(b.title, 'ar') : b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title, 'ar'));
}

export interface RecipeMatchIngredientStatus {
  ingredient: RecipeIngredient;
  available: boolean;
  isEssential: boolean;
  matchedBy: 'catalog_id' | 'name' | 'none';
}

export interface RecipeMatchResult {
  totalCount: number;
  matchedCount: number;
  matchPercent: number;
  essentialTotal: number;
  essentialMatched: number;
  essentialPercent: number;
  ingredients: RecipeMatchIngredientStatus[];
  missingIngredients: RecipeIngredient[];
  missingEssential: RecipeIngredient[];
  /** True when >= 70% of ingredients are available in the pantry */
  isReady70Plus: boolean;
  isFullMatch: boolean;
}

export interface MatchableBatch {
  householdItemId?: string | null;
  name: string;
  quantity: number | null;
  state: 'available' | 'low' | 'out' | 'unknown';
  expiresOn: string | null;
}

export interface MatchableCatalogItem {
  id: string;
  name: string;
  normalizedName: string;
}

/**
 * Evaluates recipe readiness against actual inventory batches & household catalog.
 * Prefers explicit `ingredient.householdItemId` link, falling back to normalized name match.
 */
export function evaluateRecipeMatch(
  recipe: Recipe,
  batches: MatchableBatch[],
  catalog: MatchableCatalogItem[] = [],
  today?: string
): RecipeMatchResult {
  const availableItemIds = new Set<string>();
  const availableNames = new Set<string>();

  const catalogById = new Map(catalog.map(c => [c.id, c]));

  for (const batch of batches) {
    const isOut = batch.quantity === 0 || batch.state === 'out';
    const isExpired = Boolean(today && batch.expiresOn && batch.expiresOn < today);
    if (isOut || isExpired) continue;

    if (batch.householdItemId) {
      availableItemIds.add(batch.householdItemId);
      const cat = catalogById.get(batch.householdItemId);
      if (cat?.normalizedName) availableNames.add(cat.normalizedName);
    }
    const norm = normalizeFoodText(batch.name);
    if (norm) availableNames.add(norm);
  }

  const availableNameList = [...availableNames];

  const statuses: RecipeMatchIngredientStatus[] = recipe.ingredients.map(ingredient => {
    const isEssential = ingredient.isEssential !== false;
    if (ingredient.householdItemId && availableItemIds.has(ingredient.householdItemId)) {
      return { ingredient, available: true, isEssential, matchedBy: 'catalog_id' };
    }
    const normIng = normalizeFoodText(ingredient.name);
    if (
      normIng &&
      availableNameList.some(
        pantryName => pantryName === normIng || pantryName.includes(normIng) || normIng.includes(pantryName)
      )
    ) {
      return { ingredient, available: true, isEssential, matchedBy: 'name' };
    }
    return { ingredient, available: false, isEssential, matchedBy: 'none' };
  });

  const totalCount = statuses.length;
  const matchedCount = statuses.filter(s => s.available).length;
  const matchPercent = totalCount > 0 ? Math.round((matchedCount / totalCount) * 100) : 0;

  const essentialList = statuses.filter(s => s.isEssential);
  const essentialTotal = essentialList.length;
  const essentialMatched = essentialList.filter(s => s.available).length;
  const essentialPercent = essentialTotal > 0 ? Math.round((essentialMatched / essentialTotal) * 100) : matchPercent;

  const missingIngredients = statuses.filter(s => !s.available).map(s => s.ingredient);
  const missingEssential = essentialList.filter(s => !s.available).map(s => s.ingredient);

  return {
    totalCount,
    matchedCount,
    matchPercent,
    essentialTotal,
    essentialMatched,
    essentialPercent,
    ingredients: statuses,
    missingIngredients,
    missingEssential,
    isReady70Plus: totalCount > 0 && matchPercent >= 70,
    isFullMatch: totalCount > 0 && missingIngredients.length === 0,
  };
}
