import type { SupabaseClient } from '@supabase/supabase-js';
import type { RoutineDatabase } from './database';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { QuickNote, QuickNoteImageMeta, QuickNoteImageRecord } from '../types';

export const QUICK_NOTE_IMAGES_BUCKET = 'quick-note-images';
export const MAX_QUICK_NOTE_IMAGE_BYTES = 2 * 1024 * 1024;
const REMOVE_CHUNK_SIZE = 50;

function validatePathSegment(value: string, label: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    throw new Error(`Invalid storage path segment for ${label}.`);
  }
  return trimmed;
}

function extForQuickNoteImage(mimeType: string, name?: string): string {
  const lowerMime = (mimeType || '').toLowerCase();
  if (lowerMime.includes('webp')) return 'webp';
  if (lowerMime.includes('jpeg') || lowerMime.includes('jpg')) return 'jpg';
  if (lowerMime.includes('png')) return 'png';
  if (lowerMime.includes('gif')) return 'gif';
  if (name) {
    const idx = name.lastIndexOf('.');
    if (idx !== -1 && idx < name.length - 1) {
      const ext = name.slice(idx + 1).toLowerCase();
      if (ext === 'webp' || ext === 'png' || ext === 'gif') return ext;
      if (ext === 'jpg' || ext === 'jpeg') return 'jpg';
    }
  }
  return 'webp';
}

export function buildQuickNoteImageStoragePath(
  userId: string,
  noteId: string,
  imageId: string,
  mimeType: string,
  name?: string
): string {
  const safeUser = validatePathSegment(userId, 'userId');
  const safeNote = validatePathSegment(noteId, 'noteId');
  const safeImage = validatePathSegment(imageId, 'imageId');
  const ext = extForQuickNoteImage(mimeType, name);
  return `${safeUser}/${safeNote}/${safeImage}.${ext}`;
}

export function collectQuickNoteImagePaths(
  notes: Array<Pick<QuickNote, 'images'>>,
  localRecords?: Array<Pick<QuickNoteImageRecord, 'storagePath'>>
): string[] {
  const unique = new Set<string>();
  for (const note of notes) {
    for (const img of note.images ?? []) {
      const p = typeof img.storagePath === 'string' ? img.storagePath.trim() : '';
      if (p) unique.add(p);
    }
  }
  if (localRecords) {
    for (const rec of localRecords) {
      const p = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
      if (p) unique.add(p);
    }
  }
  return [...unique];
}

function canUseClient(client?: SupabaseClient): client is SupabaseClient {
  if (client) return true;
  return isSupabaseConfigured();
}

export interface UploadQuickNoteImageParams {
  userId: string;
  noteId: string;
  imageId: string;
  blob: Blob;
  mimeType: string;
  name?: string;
}

export async function uploadQuickNoteImageBlob(
  params: UploadQuickNoteImageParams,
  client?: SupabaseClient
): Promise<{ storagePath?: string; error?: string }> {
  if (!canUseClient(client)) {
    return { error: 'Cloud storage is not configured.' };
  }
  const resolvedClient = client ?? supabase;

  if (params.blob.size > MAX_QUICK_NOTE_IMAGE_BYTES) {
    return { error: 'Image exceeds the 2 MB storage limit.' };
  }

  let storagePath: string;
  try {
    storagePath = buildQuickNoteImageStoragePath(
      params.userId,
      params.noteId,
      params.imageId,
      params.mimeType,
      params.name
    );
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Invalid storage path.' };
  }

  try {
    const contentType = params.mimeType || params.blob.type || 'image/webp';
    const { error } = await resolvedClient.storage
      .from(QUICK_NOTE_IMAGES_BUCKET)
      .upload(storagePath, params.blob, {
        contentType,
        upsert: true,
      });

    if (error) {
      return { error: error.message || 'Image upload failed.' };
    }
    return { storagePath };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Image upload failed.' };
  }
}

export async function downloadQuickNoteImageBlob(
  storagePath: string,
  client?: SupabaseClient
): Promise<{ blob?: Blob; error?: string }> {
  const trimmed = (storagePath || '').trim();
  if (!trimmed) {
    return { error: 'Storage path is required.' };
  }
  if (!canUseClient(client)) {
    return { error: 'Cloud storage is not configured.' };
  }
  const resolvedClient = client ?? supabase;

  try {
    const { data, error } = await resolvedClient.storage
      .from(QUICK_NOTE_IMAGES_BUCKET)
      .download(trimmed);

    if (error || !data) {
      return { error: error?.message || 'Image download failed.' };
    }
    return { blob: data };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Image download failed.' };
  }
}

export async function removeQuickNoteImageFiles(
  storagePaths: string[],
  client?: SupabaseClient
): Promise<{ ok: boolean; removedCount: number; error?: string }> {
  const unique = [
    ...new Set(storagePaths.filter((p) => typeof p === 'string' && p.trim().length > 0).map((p) => p.trim())),
  ];
  if (unique.length === 0) {
    return { ok: true, removedCount: 0 };
  }
  if (!canUseClient(client)) {
    return { ok: true, removedCount: 0 };
  }
  const resolvedClient = client ?? supabase;

  let removedCount = 0;
  let firstError: string | undefined;

  for (let i = 0; i < unique.length; i += REMOVE_CHUNK_SIZE) {
    const chunk = unique.slice(i, i + REMOVE_CHUNK_SIZE);
    try {
      const { error } = await resolvedClient.storage
        .from(QUICK_NOTE_IMAGES_BUCKET)
        .remove(chunk);
      if (error) {
        if (!firstError) firstError = error.message || 'Failed to remove quick note images.';
      } else {
        removedCount += chunk.length;
      }
    } catch (err) {
      if (!firstError) {
        firstError = err instanceof Error ? err.message : 'Failed to remove quick note images.';
      }
    }
  }

  return {
    ok: !firstError,
    removedCount,
    ...(firstError ? { error: firstError } : {}),
  };
}

function upsertImageMeta(
  existingImages: QuickNoteImageMeta[] | undefined,
  rec: QuickNoteImageRecord,
  storagePath: string
): QuickNoteImageMeta[] {
  const nextMeta: QuickNoteImageMeta = {
    id: rec.id,
    name: rec.name,
    storagePath,
    mimeType: rec.mimeType,
    sizeBytes: rec.sizeBytes,
    ...(rec.width ? { width: rec.width } : {}),
    ...(rec.height ? { height: rec.height } : {}),
    createdAt: rec.createdAt,
  };
  const list = Array.isArray(existingImages) ? [...existingImages] : [];
  const idx = list.findIndex((item) => item.id === rec.id);
  if (idx >= 0) {
    list[idx] = nextMeta;
  } else {
    list.push(nextMeta);
  }
  return list;
}

export async function attachUploadedPathToLocalQuickNote(
  database: RoutineDatabase,
  noteId: string,
  imageId: string,
  storagePath: string,
  client?: SupabaseClient
): Promise<QuickNote | null> {
  let deletedMidUpload = false;
  let updatedNote: QuickNote | null = null;

  await database.transaction('rw', [database.quickNotes, database.quickNoteImages], async () => {
    const [note, rec] = await Promise.all([
      database.quickNotes.get(noteId),
      database.quickNoteImages.get(imageId),
    ]);
    if (!note || !rec || !note.imageIds.includes(imageId)) {
      deletedMidUpload = true;
      return;
    }
    const nextRec: QuickNoteImageRecord = { ...rec, storagePath };
    await database.quickNoteImages.put(nextRec);
    const nextImages = upsertImageMeta(note.images, nextRec, storagePath);
    const nextNote: QuickNote = {
      ...note,
      images: nextImages,
      updatedAt: new Date().toISOString(),
    };
    await database.quickNotes.put(nextNote);
    updatedNote = nextNote;
  });

  if (deletedMidUpload) {
    await removeQuickNoteImageFiles([storagePath], client);
    return null;
  }

  return updatedNote;
}

export async function uploadPendingQuickNoteImages(
  database: RoutineDatabase,
  userId: string,
  client?: SupabaseClient
): Promise<{ uploadedCount: number; failedCount: number }> {
  if (!userId || !canUseClient(client)) {
    return { uploadedCount: 0, failedCount: 0 };
  }

  const [allNotes, allImages] = await Promise.all([
    database.quickNotes.toArray(),
    database.quickNoteImages.toArray(),
  ]);
  const noteMap = new Map(allNotes.map((n) => [n.id, n]));
  const ownerPrefix = `${userId}/`;

  const pending = allImages.filter((rec) => {
    const note = noteMap.get(rec.noteId);
    if (!note || !note.imageIds.includes(rec.id)) return false;
    const storedPath = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
    const metaPath = note.images?.find((m) => m.id === rec.id)?.storagePath?.trim() ?? '';
    return !storedPath || !storedPath.startsWith(ownerPrefix) || !metaPath || !metaPath.startsWith(ownerPrefix);
  });

  let uploadedCount = 0;
  let failedCount = 0;

  for (const rec of pending) {
    const storedPath = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
    if (storedPath && storedPath.startsWith(ownerPrefix)) {
      // Already uploaded under this user, just missing metadata on parent note
      const patched = await attachUploadedPathToLocalQuickNote(
        database,
        rec.noteId,
        rec.id,
        storedPath,
        client
      );
      if (patched) uploadedCount += 1;
      continue;
    }

    const res = await uploadQuickNoteImageBlob(
      {
        userId,
        noteId: rec.noteId,
        imageId: rec.id,
        blob: rec.blob,
        mimeType: rec.mimeType || rec.blob.type || 'image/webp',
        name: rec.name,
      },
      client
    );

    if (!res.storagePath) {
      failedCount += 1;
      continue;
    }

    const patched = await attachUploadedPathToLocalQuickNote(
      database,
      rec.noteId,
      rec.id,
      res.storagePath,
      client
    );
    if (patched) {
      uploadedCount += 1;
    }
  }

  return { uploadedCount, failedCount };
}

export async function pruneOrphanLocalQuickNoteImages(
  database: RoutineDatabase
): Promise<number> {
  return database.transaction('rw', [database.quickNotes, database.quickNoteImages], async () => {
    const [allNotes, allImages] = await Promise.all([
      database.quickNotes.toArray(),
      database.quickNoteImages.toArray(),
    ]);
    if (allImages.length === 0) return 0;

    const validByNote = new Map<string, Set<string>>();
    for (const note of allNotes) {
      const ids = new Set<string>(note.imageIds ?? []);
      for (const img of note.images ?? []) {
        if (img.id) ids.add(img.id);
      }
      validByNote.set(note.id, ids);
    }

    const orphanIds: string[] = [];
    for (const rec of allImages) {
      const validIds = validByNote.get(rec.noteId);
      if (!validIds || !validIds.has(rec.id)) {
        orphanIds.push(rec.id);
      }
    }

    if (orphanIds.length > 0) {
      await database.quickNoteImages.bulkDelete(orphanIds);
    }
    return orphanIds.length;
  });
}

export async function hydrateMissingQuickNoteImages(
  database: RoutineDatabase,
  noteIds?: string[],
  client?: SupabaseClient
): Promise<{ downloadedCount: number; failedCount: number }> {
  if (!canUseClient(client)) {
    return { downloadedCount: 0, failedCount: 0 };
  }

  const targetNotes = noteIds
    ? (await database.quickNotes.bulkGet(noteIds)).filter((n): n is QuickNote => Boolean(n))
    : await database.quickNotes.toArray();

  if (targetNotes.length === 0) {
    return { downloadedCount: 0, failedCount: 0 };
  }

  const existingIds = new Set<string>(
    (await database.quickNoteImages.toCollection().primaryKeys()).map(String)
  );

  const missing: Array<{ noteId: string; meta: QuickNoteImageMeta }> = [];
  const queuedIds = new Set<string>();
  for (const note of targetNotes) {
    for (const meta of note.images ?? []) {
      const path = typeof meta.storagePath === 'string' ? meta.storagePath.trim() : '';
      if (!meta.id || !path || existingIds.has(meta.id) || queuedIds.has(meta.id)) continue;
      queuedIds.add(meta.id);
      missing.push({ noteId: note.id, meta });
    }
  }

  let downloadedCount = 0;
  let failedCount = 0;

  for (const item of missing) {
    const dl = await downloadQuickNoteImageBlob(item.meta.storagePath, client);
    if (!dl.blob) {
      failedCount += 1;
      continue;
    }

    let saved = false;
    await database.transaction('rw', [database.quickNotes, database.quickNoteImages], async () => {
      const note = await database.quickNotes.get(item.noteId);
      if (!note) return;
      const stillReferenced =
        note.imageIds.includes(item.meta.id) ||
        Boolean(note.images?.some((m) => m.id === item.meta.id));
      if (!stillReferenced) return;
      const record: QuickNoteImageRecord = {
        id: item.meta.id,
        noteId: item.noteId,
        blob: dl.blob!,
        name: item.meta.name,
        mimeType: item.meta.mimeType || dl.blob!.type || 'image/webp',
        sizeBytes: item.meta.sizeBytes || dl.blob!.size,
        storagePath: item.meta.storagePath,
        ...(item.meta.width ? { width: item.meta.width } : {}),
        ...(item.meta.height ? { height: item.meta.height } : {}),
        createdAt: item.meta.createdAt,
      };
      await database.quickNoteImages.put(record);
      saved = true;
    });

    if (saved) {
      downloadedCount += 1;
    }
  }

  if (downloadedCount > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('lifeos:quick-notes-images-hydrated', {
        detail: { count: downloadedCount },
      })
    );
  }

  return { downloadedCount, failedCount };
}
