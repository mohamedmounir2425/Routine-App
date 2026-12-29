import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { TaskAttachment } from '../types/tasks';

export const TASK_ATTACHMENTS_BUCKET = 'task-attachments';
export const MAX_NON_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_QUALITY = 0.75;
const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function isImageMimeType(mime: string): boolean {
  const lower = (mime || '').toLowerCase();
  return lower.startsWith('image/') && lower !== 'image/svg+xml';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileExtension(name: string, fallback: string): string {
  const idx = name.lastIndexOf('.');
  if (idx === -1 || idx === name.length - 1) return fallback;
  const ext = name.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  return ext.slice(0, 8) || fallback;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses raster images on the client (Canvas -> WebP/JPEG, max 1280px, quality ~0.75).
 * Non-image files are returned untouched.
 */
export async function compressImageIfNeeded(
  file: File
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  if (!isImageMimeType(file.type)) {
    return {
      blob: file,
      mimeType: file.type || 'application/octet-stream',
      ext: getFileExtension(file.name, 'bin'),
    };
  }

  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource | null = null;
  let cleanup: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
      cleanup = () => bitmap.close();
    } else {
      const img = await loadImageElement(file);
      width = img.naturalWidth;
      height = img.naturalHeight;
      drawSource = img;
    }

    if (!drawSource || width <= 0 || height <= 0) {
      return {
        blob: file,
        mimeType: file.type,
        ext: getFileExtension(file.name, 'jpg'),
      };
    }

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        mimeType: file.type,
        ext: getFileExtension(file.name, 'jpg'),
      };
    }
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    // Prefer WebP; fall back to JPEG
    let compressed = await canvasToBlob(canvas, 'image/webp', IMAGE_QUALITY);
    let mimeType = 'image/webp';
    let ext = 'webp';
    if (!compressed || compressed.type !== 'image/webp') {
      compressed = await canvasToBlob(canvas, 'image/jpeg', IMAGE_QUALITY);
      mimeType = 'image/jpeg';
      ext = 'jpg';
    }

    if (!compressed || (compressed.size >= file.size && scale === 1)) {
      return {
        blob: file,
        mimeType: file.type,
        ext: getFileExtension(file.name, ext),
      };
    }

    return { blob: compressed, mimeType, ext };
  } catch {
    return {
      blob: file,
      mimeType: file.type,
      ext: getFileExtension(file.name, 'jpg'),
    };
  } finally {
    cleanup?.();
  }
}

export async function uploadTaskAttachment(
  ownerUserId: string,
  taskId: string,
  file: File
): Promise<{ attachment?: TaskAttachment; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { error: 'Cloud storage is not configured. Sign in to attach files.' };
  }
  if (!ownerUserId) {
    return { error: 'Please sign in to upload attachments.' };
  }

  const isImg = isImageMimeType(file.type);
  if (!isImg && file.size > MAX_NON_IMAGE_BYTES) {
    return { error: 'File exceeds the 5 MB limit.' };
  }

  const { blob, mimeType, ext } = await compressImageIfNeeded(file);
  if (blob.size > MAX_NON_IMAGE_BYTES) {
    return { error: 'Compressed file still exceeds the 5 MB limit.' };
  }

  const attId = `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const storagePath = `${ownerUserId}/${taskId}/${attId}.${ext}`;

  const { error } = await supabase.storage
    .from(TASK_ATTACHMENTS_BUCKET)
    .upload(storagePath, blob, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    return { error: error.message || 'Upload failed.' };
  }

  const attachment: TaskAttachment = {
    id: attId,
    name: file.name || `attachment.${ext}`,
    storagePath,
    mimeType,
    sizeBytes: blob.size,
    createdAt: new Date().toISOString(),
  };

  return { attachment };
}

export async function getAttachmentSignedUrl(storagePath: string): Promise<string | null> {
  if (!storagePath || !isSupabaseConfigured()) return null;

  const cached = signedUrlCache.get(storagePath);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  try {
    const { data, error } = await supabase.storage
      .from(TASK_ATTACHMENTS_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) return null;

    signedUrlCache.set(storagePath, {
      url: data.signedUrl,
      expiresAt: Date.now() + SIGNED_URL_CACHE_MS,
    });
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function removeTaskAttachmentFiles(storagePaths: string[]): Promise<void> {
  const unique = [...new Set(storagePaths.filter((p) => typeof p === 'string' && p.trim().length > 0))];
  if (unique.length === 0) return;

  for (const path of unique) {
    signedUrlCache.delete(path);
  }

  if (!isSupabaseConfigured()) return;

  try {
    await supabase.storage.from(TASK_ATTACHMENTS_BUCKET).remove(unique);
  } catch (err) {
    console.warn('Could not remove attachment files from storage:', err);
  }
}
