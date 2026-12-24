import { isSupabaseConfigured, supabase } from '../../../lib/supabase';
import { extractYouTubeVideoId } from './recipeModel';

export const RECIPE_IMAGES_BUCKET = 'recipe-images';

const MAX_UPLOAD_SOURCE_BYTES = 15 * 1024 * 1024;

export interface CompressedRecipeImage {
  blob: Blob;
  contentType: string;
  ext: 'webp' | 'jpg';
  sizeKb: number;
}

export async function fetchYouTubeTitle(videoUrl: string): Promise<string | null> {
  if (!extractYouTubeVideoId(videoUrl)) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl.trim())}&format=json`;
    const response = await fetch(endpoint, { signal: controller.signal });
    if (!response.ok) return null;
    const data = (await response.json()) as { title?: unknown };
    if (typeof data?.title !== 'string') return null;
    const title = data.title.trim().slice(0, 160);
    return title || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadImageSource(file: Blob): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      element.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), type, quality);
  });
}

export async function compressRecipeImage(
  file: Blob,
  maxWidth = 800,
  quality = 0.75
): Promise<CompressedRecipeImage> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('اختر ملف صورة صحيح (JPG / PNG / WebP).');
  }
  if (file.size > MAX_UPLOAD_SOURCE_BYTES) {
    throw new Error('حجم الصورة كبير جداً (الحد الأقصى 15 ميجابايت).');
  }

  const source = await loadImageSource(file);
  try {
    const scale = source.width > maxWidth ? maxWidth / source.width : 1;
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('المتصفح لا يدعم ضغط الصور حالياً.');
    }
    source.draw(ctx, width, height);

    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    let contentType = 'image/webp';
    let ext: 'webp' | 'jpg' = 'webp';

    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.78);
      contentType = 'image/jpeg';
      ext = 'jpg';
    }

    if (!blob) {
      throw new Error('تعذر ضغط الصورة. جرّب صورة أخرى.');
    }

    return {
      blob,
      contentType,
      ext,
      sizeKb: Math.max(1, Math.round(blob.size / 1024)),
    };
  } finally {
    source.cleanup();
  }
}

export async function uploadRecipeImage(
  file: Blob,
  userId: string | null | undefined
): Promise<{ publicUrl: string; sizeKb: number }> {
  if (!isSupabaseConfigured() || !userId) {
    throw new Error('سجّل الدخول أولاً لرفع صور الأكلات سحابياً.');
  }

  const { blob, contentType, ext, sizeKb } = await compressRecipeImage(file);
  const path = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${ext}`;

  const { error } = await supabase.storage.from(RECIPE_IMAGES_BUCKET).upload(path, blob, {
    contentType,
    cacheControl: '31536000',
    upsert: false,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('bucket') || msg.includes('not found') || msg.includes('policy') || msg.includes('rls')) {
      throw new Error('تعذر رفع الصورة: تأكد من تفعيل مخزن الصور (recipe-images) في Supabase أولاً.');
    }
    throw new Error(`تعذر رفع الصورة: ${error.message}`);
  }

  const { data } = supabase.storage.from(RECIPE_IMAGES_BUCKET).getPublicUrl(path);
  return {
    publicUrl: data.publicUrl,
    sizeKb,
  };
}

export interface RecipeLinkPreview {
  title: string;
  imageUrl: string;
  resolvedUrl: string;
  mirrored: boolean;
  blockedByLogin?: boolean;
}

export async function fetchRecipeLinkPreview(targetUrl: string): Promise<RecipeLinkPreview | null> {
  const cleaned = targetUrl.trim();
  if (!isSupabaseConfigured() || !cleaned) return null;
  try {
    const { data, error } = await supabase.functions.invoke('fetch-recipe-preview', {
      body: { url: cleaned },
    });
    if (error || !data || typeof data !== 'object') return null;
    const payload = data as Partial<RecipeLinkPreview>;
    return {
      title: typeof payload.title === 'string' ? payload.title.trim().slice(0, 160) : '',
      imageUrl: typeof payload.imageUrl === 'string' ? payload.imageUrl.trim() : '',
      resolvedUrl: typeof payload.resolvedUrl === 'string' ? payload.resolvedUrl.trim() : cleaned,
      mirrored: Boolean(payload.mirrored),
      blockedByLogin: Boolean(payload.blockedByLogin),
    };
  } catch {
    return null;
  }
}
