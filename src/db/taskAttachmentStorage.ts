import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { TaskAttachment } from '../types/tasks';

export const TASK_ATTACHMENTS_BUCKET = 'task-attachments';
export const MAX_NON_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_QUALITY = 0.75;
const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;
const SIGNED_URL_STORAGE_KEY = 'lifeos_task_att_signed_urls_v1';
const SIGNED_URL_CACHE_MAX = 200;

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();

function readSignedUrlStorage(): Record<string, CachedSignedUrl> {
  if (typeof sessionStorage === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(SIGNED_URL_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, CachedSignedUrl>;
  } catch {
    return {};
  }
}

function writeSignedUrlStorage(map: Record<string, CachedSignedUrl>): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const now = Date.now();
    const entries = Object.entries(map)
      .filter(([, entry]) => entry && typeof entry.url === 'string' && entry.expiresAt > now)
      .sort((a, b) => b[1].expiresAt - a[1].expiresAt)
      .slice(0, SIGNED_URL_CACHE_MAX);
    sessionStorage.setItem(SIGNED_URL_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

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

const GENERIC_ATTACHMENT_NAME_RE =
  /^(?:image|img|blob|pasted[_ -]?image|screenshot(?:[_ -]?\d+)?|capture)(?:\.[a-z0-9]{1,8})?$/i;

function truncateAttachmentBase(rawTitle: string, maxLen = 30): string {
  const cleaned = rawTitle
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Attachment';
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const candidate = lastSpace >= 14 ? sliced.slice(0, lastSpace) : sliced;
  return candidate.replace(/[\s\-_.,:;]+$/g, '') || 'Attachment';
}

export function resolveSmartAttachmentName(
  rawName: string,
  ext: string,
  taskTitle?: string,
  existingNames?: string[]
): string {
  const cleanExt = (ext || 'png').replace(/^\.+/, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'png';
  const trimmed = (rawName || '').trim();
  if (trimmed && !GENERIC_ATTACHMENT_NAME_RE.test(trimmed)) {
    return trimmed;
  }
  const base = truncateAttachmentBase(taskTitle || '', 30);
  const taken = new Set((existingNames ?? []).map((n) => n.trim().toLowerCase()).filter(Boolean));
  let idx = 1;
  while (taken.has(`${base} #${idx}.${cleanExt}`.toLowerCase())) {
    idx += 1;
  }
  return `${base} #${idx}.${cleanExt}`;
}

export function computeBytesFallbackHash(bytes: Uint8Array): string {
  // Pure JS dual 32-bit FNV-1a (safe on non-HTTPS LAN origins where crypto.subtle is unavailable)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= b ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv:${p1}${p2}:${bytes.length}`;
}

export async function computeFileContentHash(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.digest === 'function'
  ) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `sha256:${hex}`;
    } catch {
      return computeBytesFallbackHash(bytes);
    }
  }
  return computeBytesFallbackHash(bytes);
}

export interface UploadTaskAttachmentOptions {
  taskTitle?: string;
  existingNames?: string[];
  contentHash?: string;
}

export async function uploadTaskAttachment(
  ownerUserId: string,
  taskId: string,
  file: File,
  options?: UploadTaskAttachmentOptions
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

  const contentHash =
    options?.contentHash ?? (await computeFileContentHash(file).catch(() => undefined));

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
    const rawMsg = error.message || '';
    if (/42725|is not unique/i.test(rawMsg)) {
      return {
        error:
          'Database RLS overload error (42725) — please run supabase/migrations/20261230060000_fix_shared_work_attachments_and_dependency_rls.sql in Supabase SQL Editor.',
      };
    }
    return { error: rawMsg || 'Upload failed.' };
  }

  const attachment: TaskAttachment = {
    id: attId,
    name: resolveSmartAttachmentName(file.name, ext, options?.taskTitle, options?.existingNames),
    storagePath,
    mimeType,
    sizeBytes: blob.size,
    ...(contentHash ? { contentHash } : {}),
    createdAt: new Date().toISOString(),
  };

  return { attachment };
}

const pendingSignedUrlBatch = new Map<
  string,
  Array<(url: string | null) => void>
>();
let signedUrlBatchTimer: ReturnType<typeof setTimeout> | null = null;

function flushSignedUrlBatch(): void {
  signedUrlBatchTimer = null;
  if (pendingSignedUrlBatch.size === 0) return;

  const entries = [...pendingSignedUrlBatch.entries()];
  pendingSignedUrlBatch.clear();
  const paths = entries.map(([path]) => path);

  const resolveAll = (resolved: Map<string, string | null>) => {
    const persisted = readSignedUrlStorage();
    const expiresAt = Date.now() + SIGNED_URL_CACHE_MS;
    let dirty = false;
    for (const [path, waiters] of entries) {
      const url = resolved.get(path) ?? null;
      if (url) {
        const entry: CachedSignedUrl = { url, expiresAt };
        signedUrlCache.set(path, entry);
        persisted[path] = entry;
        dirty = true;
      }
      for (const resolve of waiters) resolve(url);
    }
    if (dirty) writeSignedUrlStorage(persisted);
  };

  const signSingleFallback = async (targetPaths: string[]) => {
    const resolved = new Map<string, string | null>();
    await Promise.all(
      targetPaths.map(async (storagePath) => {
        try {
          const { data, error } = await supabase.storage
            .from(TASK_ATTACHMENTS_BUCKET)
            .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
          if (error || !data?.signedUrl) {
            if (error) {
              console.warn('Could not sign task attachment URL:', error.message);
            }
            resolved.set(storagePath, null);
            return;
          }
          resolved.set(storagePath, data.signedUrl);
        } catch {
          resolved.set(storagePath, null);
        }
      })
    );
    return resolved;
  };

  void (async () => {
    try {
      const bucket = supabase.storage.from(TASK_ATTACHMENTS_BUCKET);
      if (paths.length > 1 && typeof bucket.createSignedUrls === 'function') {
        const { data, error } = await bucket.createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
        if (!error && Array.isArray(data)) {
          const resolved = new Map<string, string | null>();
          for (let i = 0; i < data.length; i += 1) {
            const item = data[i];
            const key = item?.path || paths[i];
            if (key) {
              resolved.set(key, item?.signedUrl ?? null);
            }
          }
          const missing = paths.filter((p) => !resolved.has(p));
          if (missing.length > 0) {
            const fallbackResolved = await signSingleFallback(missing);
            for (const [k, v] of fallbackResolved) resolved.set(k, v);
          }
          resolveAll(resolved);
          return;
        }
      }
      resolveAll(await signSingleFallback(paths));
    } catch {
      resolveAll(await signSingleFallback(paths));
    }
  })();
}

export function getCachedAttachmentSignedUrl(storagePath: string): string | null {
  if (!storagePath) return null;
  const now = Date.now();
  const cached = signedUrlCache.get(storagePath);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }
  const persisted = readSignedUrlStorage();
  const sessionEntry = persisted[storagePath];
  if (sessionEntry && typeof sessionEntry.url === 'string' && sessionEntry.expiresAt > now) {
    signedUrlCache.set(storagePath, sessionEntry);
    return sessionEntry.url;
  }
  return null;
}

export async function getAttachmentSignedUrl(storagePath: string): Promise<string | null> {
  if (!storagePath || !isSupabaseConfigured()) return null;

  const cachedUrl = getCachedAttachmentSignedUrl(storagePath);
  if (cachedUrl) return cachedUrl;

  return new Promise<string | null>((resolve) => {
    const waiters = pendingSignedUrlBatch.get(storagePath);
    if (waiters) {
      waiters.push(resolve);
    } else {
      pendingSignedUrlBatch.set(storagePath, [resolve]);
    }
    if (signedUrlBatchTimer === null) {
      signedUrlBatchTimer = setTimeout(flushSignedUrlBatch, 16);
    }
  });
}

export interface OrphanAttachmentReconcileOptions {
  dryRun?: boolean;
  allowEmptyActiveSet?: boolean;
  maxFolders?: number;
  maxFilesPerFolder?: number;
}

export interface OrphanAttachmentReconcileResult {
  scanned: number;
  orphansFound: string[];
  deletedCount: number;
  failedFolders: string[];
  truncated: boolean;
  error?: string;
  skippedReason?: 'unconfigured' | 'missing_owner' | 'empty_active_set';
}

export function collectTaskAttachmentPaths(
  tasks: Array<{ attachments?: TaskAttachment[] }>
): string[] {
  const unique = new Set<string>();
  for (const task of tasks) {
    for (const att of task.attachments ?? []) {
      if (typeof att.storagePath === 'string') {
        const trimmed = att.storagePath.trim();
        if (trimmed.length > 0) unique.add(trimmed);
      }
    }
  }
  return [...unique];
}

export async function copyTaskAttachmentFiles(params: {
  targetOwnerId: string;
  targetTaskId: string;
  sourceAttachments: TaskAttachment[];
}): Promise<{ copiedAttachments: TaskAttachment[]; failedCount: number; error?: string }> {
  const { targetOwnerId, targetTaskId, sourceAttachments } = params;
  if (sourceAttachments.length === 0) {
    return { copiedAttachments: [], failedCount: 0 };
  }
  if (!isSupabaseConfigured()) {
    return {
      copiedAttachments: [],
      failedCount: sourceAttachments.length,
      error: 'Cloud storage is not configured.',
    };
  }
  if (!targetOwnerId || !targetTaskId) {
    return {
      copiedAttachments: [],
      failedCount: sourceAttachments.length,
      error: 'Missing target owner or task ID.',
    };
  }

  const copiedAttachments: TaskAttachment[] = [];
  let failedCount = 0;
  let firstError: string | undefined;

  for (const att of sourceAttachments) {
    const dl = await supabase.storage
      .from(TASK_ATTACHMENTS_BUCKET)
      .download(att.storagePath);

    if (dl.error || !dl.data) {
      failedCount += 1;
      if (!firstError) {
        firstError = dl.error?.message || `Failed to download attachment ${att.name}`;
      }
      continue;
    }

    const ext = getFileExtension(att.storagePath, getFileExtension(att.name, 'bin'));
    const attId = `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newPath = `${targetOwnerId}/${targetTaskId}/${attId}.${ext}`;

    const up = await supabase.storage
      .from(TASK_ATTACHMENTS_BUCKET)
      .upload(newPath, dl.data, {
        contentType: att.mimeType || dl.data.type || 'application/octet-stream',
        upsert: false,
      });

    if (up.error) {
      failedCount += 1;
      if (!firstError) {
        firstError = up.error.message || `Failed to upload attachment ${att.name}`;
      }
      continue;
    }

    copiedAttachments.push({
      ...att,
      id: attId,
      storagePath: newPath,
    });
  }

  return {
    copiedAttachments,
    failedCount,
    ...(firstError ? { error: firstError } : {}),
  };
}

export async function removeTaskAttachmentFiles(
  storagePaths: string[]
): Promise<{ ok: boolean; error?: string }> {
  const unique = [...new Set(storagePaths.filter((p) => typeof p === 'string' && p.trim().length > 0))];
  if (unique.length === 0) return { ok: true };

  const persisted = readSignedUrlStorage();
  let sessionDirty = false;
  for (const path of unique) {
    signedUrlCache.delete(path);
    if (path in persisted) {
      delete persisted[path];
      sessionDirty = true;
    }
  }
  if (sessionDirty) {
    writeSignedUrlStorage(persisted);
  }

  if (!isSupabaseConfigured()) return { ok: true };

  try {
    const { error } = await supabase.storage.from(TASK_ATTACHMENTS_BUCKET).remove(unique);
    if (error) {
      console.warn('Could not remove attachment files from storage:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown storage remove error';
    console.warn('Could not remove attachment files from storage:', err);
    return { ok: false, error: message };
  }
}

/**
 * 3-Layer Orphan Attachment Cleanup Strategy (Supabase Free Tier safe):
 * 1. Client pre-delete collection via `collectTaskAttachmentPaths()` on task/project delete.
 * 2. Owner-scoped manual/periodic reconciliation via `reconcileOrphanTaskAttachments()` (dry-run by default).
 * 3. Future scale-up: server-side Edge Function / pg_cron sweeping objects omitted by `apply_sync_mutation` cascades.
 */
export async function reconcileOrphanTaskAttachments(
  ownerUserId: string,
  activeStoragePaths: Iterable<string>,
  options: OrphanAttachmentReconcileOptions = {}
): Promise<OrphanAttachmentReconcileResult> {
  if (!ownerUserId) {
    return {
      scanned: 0,
      orphansFound: [],
      deletedCount: 0,
      failedFolders: [],
      truncated: false,
      skippedReason: 'missing_owner',
    };
  }

  const activeSet = new Set<string>();
  for (const path of activeStoragePaths) {
    if (typeof path === 'string' && path.trim().length > 0) {
      activeSet.add(path.trim());
    }
  }

  // Safety guard: never wipe Storage objects on an unsynced device with an empty local task list
  if (activeSet.size === 0 && !options.allowEmptyActiveSet) {
    return {
      scanned: 0,
      orphansFound: [],
      deletedCount: 0,
      failedFolders: [],
      truncated: false,
      skippedReason: 'empty_active_set',
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      scanned: 0,
      orphansFound: [],
      deletedCount: 0,
      failedFolders: [],
      truncated: false,
      skippedReason: 'unconfigured',
    };
  }

  const dryRun = options.dryRun ?? true;
  const maxFolders = Math.max(1, options.maxFolders ?? 100);
  const maxFilesPerFolder = Math.max(1, options.maxFilesPerFolder ?? 50);

  const { data: topEntries, error: folderError } = await supabase.storage
    .from(TASK_ATTACHMENTS_BUCKET)
    .list(ownerUserId, { limit: maxFolders });

  if (folderError || !Array.isArray(topEntries)) {
    return {
      scanned: 0,
      orphansFound: [],
      deletedCount: 0,
      failedFolders: [ownerUserId],
      truncated: false,
      error: folderError?.message || 'Failed to list attachment folders',
    };
  }

  let scanned = 0;
  let truncated = topEntries.length >= maxFolders;
  const failedFolders: string[] = [];
  const orphansFound: string[] = [];

  for (const entry of topEntries) {
    if (!entry?.name || entry.name === '.emptyFolderPlaceholder') continue;
    const entryPath = `${ownerUserId}/${entry.name}`;

    // Supabase Storage returns id === null for virtual folders and a non-null id for actual objects
    if (entry.id !== null) {
      scanned += 1;
      if (!activeSet.has(entryPath)) {
        orphansFound.push(entryPath);
      }
      continue;
    }

    const { data: files, error: fileError } = await supabase.storage
      .from(TASK_ATTACHMENTS_BUCKET)
      .list(entryPath, { limit: maxFilesPerFolder });
    if (fileError || !Array.isArray(files)) {
      failedFolders.push(entryPath);
      continue;
    }
    if (files.length >= maxFilesPerFolder) {
      truncated = true;
    }

    for (const file of files) {
      if (!file?.name || file.id === null || file.name === '.emptyFolderPlaceholder') continue;
      const fullPath = `${entryPath}/${file.name}`;
      scanned += 1;
      if (!activeSet.has(fullPath)) {
        orphansFound.push(fullPath);
      }
    }
  }

  let deletedCount = 0;
  let removeError: string | undefined;
  if (!dryRun && orphansFound.length > 0) {
    for (let i = 0; i < orphansFound.length; i += 50) {
      const chunk = orphansFound.slice(i, i + 50);
      const result = await removeTaskAttachmentFiles(chunk);
      if (result.ok) {
        deletedCount += chunk.length;
      } else {
        removeError = result.error || 'Failed to delete one or more orphan batches';
      }
    }
  }

  return {
    scanned,
    orphansFound,
    deletedCount,
    failedFolders,
    truncated,
    ...(removeError ? { error: removeError } : {}),
  };
}
