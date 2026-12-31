import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from './database';
import { addItemsToDayPlan, buildTaskRefKey } from './dayPlanQueries';
import { saveTask, saveTasksBatch } from './taskQueries';
import { isImageMimeType, uploadTaskAttachment } from './taskAttachmentStorage';
import {
  attachUploadedPathToLocalQuickNote,
  collectQuickNoteImagePaths,
  hydrateMissingQuickNoteImages,
  removeQuickNoteImageFiles,
  uploadQuickNoteImageBlob,
} from './quickNoteStorage';
import { CURRENT_WORKSPACE, isUserWorkspaceScope } from './workspaceScope';
import { syncSingleQuickNote, syncSingleQuickNoteDelete } from './syncEngine';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { getLocalDateString } from '../utils/dateUtils';
import { batchUpsertSharedWorkTasks, saveSharedWorkTask } from '../features/work/public';
import {
  MAX_QUICK_NOTE_IMAGES,
  QUICK_NOTE_IMAGE_MAX_DIM,
  QUICK_NOTE_IMAGE_QUALITY,
  deriveTaskFromQuickNote,
  deriveTaskFromSelection,
  extractActionableLinesFromText,
  isQuickNoteEmpty,
} from '../components/quickNotes/quickNotesEngine';
import type {
  LifeTask,
  QuickNote,
  QuickNoteChecklistItem,
  QuickNoteColor,
  QuickNoteImageMeta,
  QuickNoteImageRecord,
  QuickNoteSpaceId,
  TaskAttachment,
} from '../types';

function makeNoteId(): string {
  return `qnote_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeImageId(): string {
  return `qimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function extFromMime(mimeType: string, fallback = 'webp'): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('png')) return 'png';
  if (lower.includes('gif')) return 'gif';
  return fallback;
}

function sanitizeImageFilename(rawName: string | undefined, mimeType: string): string {
  const ext = extFromMime(mimeType, 'webp');
  const trimmed = (rawName || '').trim();
  if (!trimmed) return `note-image.${ext}`;
  const base = trimmed.replace(/\.[a-z0-9]{1,8}$/i, '').trim() || 'note-image';
  return `${base}.${ext}`;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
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

export interface CompressedQuickNoteImage {
  blob: Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
}

export async function compressQuickNoteImage(
  file: Blob | File,
  rawName?: string
): Promise<CompressedQuickNoteImage> {
  const inputMime = file.type || 'image/png';
  if (!isImageMimeType(inputMime)) {
    throw new Error('نوع الملف غير مدعوم — يُسمح بالصور فقط (PNG / JPG / WebP).');
  }

  const inputName = rawName || (file instanceof File ? file.name : undefined);

  // Non-DOM runtime fallback (e.g. Node unit tests with fake-indexeddb)
  if (typeof document === 'undefined') {
    return {
      blob: file,
      name: sanitizeImageFilename(inputName, inputMime),
      mimeType: inputMime,
      sizeBytes: file.size,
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
        name: sanitizeImageFilename(inputName, inputMime),
        mimeType: inputMime,
        sizeBytes: file.size,
      };
    }

    const scale = Math.min(1, QUICK_NOTE_IMAGE_MAX_DIM / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        name: sanitizeImageFilename(inputName, inputMime),
        mimeType: inputMime,
        sizeBytes: file.size,
        width,
        height,
      };
    }

    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    let compressed = await canvasToBlob(canvas, 'image/webp', QUICK_NOTE_IMAGE_QUALITY);
    let mimeType = 'image/webp';
    if (!compressed || compressed.type !== 'image/webp') {
      compressed = await canvasToBlob(canvas, 'image/jpeg', QUICK_NOTE_IMAGE_QUALITY);
      mimeType = 'image/jpeg';
    }

    if (!compressed || (compressed.size >= file.size && scale === 1)) {
      return {
        blob: file,
        name: sanitizeImageFilename(inputName, inputMime),
        mimeType: inputMime,
        sizeBytes: file.size,
        width,
        height,
      };
    }

    return {
      blob: compressed,
      name: sanitizeImageFilename(inputName, mimeType),
      mimeType,
      sizeBytes: compressed.size,
      width: targetW,
      height: targetH,
    };
  } catch {
    return {
      blob: file,
      name: sanitizeImageFilename(inputName, inputMime),
      mimeType: inputMime,
      sizeBytes: file.size,
    };
  } finally {
    cleanup?.();
  }
}

function isMatchingUserWorkspace(userId: string): boolean {
  return Boolean(userId && isUserWorkspaceScope(CURRENT_WORKSPACE) && CURRENT_WORKSPACE.slice(5) === userId);
}

function syncQuickNoteInBackground(note: QuickNote): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid || !isMatchingUserWorkspace(uid)) return;
      await syncSingleQuickNote(uid, note);
    })
    .catch((err) => console.warn('Background quick note sync could not start:', err));
}

function syncQuickNoteDeleteInBackground(noteId: string): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid || !isMatchingUserWorkspace(uid)) return;
      await syncSingleQuickNoteDelete(uid, noteId);
    })
    .catch((err) => console.warn('Background quick note delete sync could not start:', err));
}

function uploadQuickNoteImageInBackground(
  noteId: string,
  imageRecord: QuickNoteImageRecord
): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid || !isMatchingUserWorkspace(uid)) return;
      const uploadRes = await uploadQuickNoteImageBlob({
        userId: uid,
        noteId,
        imageId: imageRecord.id,
        blob: imageRecord.blob,
        mimeType: imageRecord.mimeType || imageRecord.blob.type || 'image/webp',
        name: imageRecord.name,
      });
      if (!uploadRes.storagePath) return;
      const updatedNote = await attachUploadedPathToLocalQuickNote(
        db,
        noteId,
        imageRecord.id,
        uploadRes.storagePath
      );
      if (updatedNote) {
        await syncSingleQuickNote(uid, updatedNote);
      }
    })
    .catch((err) => console.warn('Background quick note image upload failed:', err));
}

export async function listQuickNotes(): Promise<QuickNote[]> {
  return db.quickNotes.toArray();
}

export async function getQuickNoteById(id: string): Promise<QuickNote | undefined> {
  return db.quickNotes.get(id);
}

async function countUniqueQuickNoteImagesInTx(): Promise<number> {
  const [localKeys, notes] = await Promise.all([
    db.quickNoteImages.toCollection().primaryKeys(),
    db.quickNotes.toArray(),
  ]);
  const ids = new Set<string>(localKeys.map(String));
  for (const note of notes) {
    for (const id of note.imageIds ?? []) {
      if (id) ids.add(id);
    }
    for (const meta of note.images ?? []) {
      if (meta.id) ids.add(meta.id);
    }
  }
  return ids.size;
}

export async function countQuickNoteImages(): Promise<number> {
  return countUniqueQuickNoteImagesInTx();
}

export async function getQuickNoteImagesForNote(noteId: string): Promise<QuickNoteImageRecord[]> {
  const rows = await db.quickNoteImages.where('noteId').equals(noteId).toArray();
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getQuickNoteImagesByIds(ids: string[]): Promise<QuickNoteImageRecord[]> {
  if (ids.length === 0) return [];
  const rows = await db.quickNoteImages.bulkGet(ids);
  return rows.filter((row): row is QuickNoteImageRecord => Boolean(row));
}

export interface CreateQuickNoteInput {
  title?: string;
  content?: string;
  checklist?: QuickNoteChecklistItem[];
  color?: QuickNoteColor;
  spaceId?: QuickNoteSpaceId;
  isPinned?: boolean;
}

export async function createQuickNote(input: CreateQuickNoteInput = {}): Promise<QuickNote> {
  const nowIso = new Date().toISOString();
  const note: QuickNote = {
    id: makeNoteId(),
    title: input.title ?? '',
    content: input.content ?? '',
    checklist: Array.isArray(input.checklist) ? input.checklist : [],
    imageIds: [],
    color: input.color ?? 'default',
    isPinned: Boolean(input.isPinned),
    isArchived: false,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.quickNotes.put(note);
  syncQuickNoteInBackground(note);
  return note;
}

export async function updateQuickNote(
  id: string,
  patch: Partial<Omit<QuickNote, 'id' | 'createdAt'>>
): Promise<QuickNote | null> {
  const existing = await db.quickNotes.get(id);
  if (!existing) return null;
  const updated: QuickNote = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: patch.updatedAt ?? new Date().toISOString(),
  };
  await db.quickNotes.put(updated);
  syncQuickNoteInBackground(updated);
  return updated;
}

export async function addQuickNoteImage(
  noteId: string,
  file: Blob | File,
  rawName?: string
): Promise<QuickNoteImageRecord> {
  const currentTotal = await countUniqueQuickNoteImagesInTx();
  if (currentTotal >= MAX_QUICK_NOTE_IMAGES) {
    throw new Error(
      `وصلت للحد الأقصى (${MAX_QUICK_NOTE_IMAGES}/${MAX_QUICK_NOTE_IMAGES} صور) في المفكرة. امسح صورة قديمة أو فرّغ الأرشيف.`
    );
  }

  const compressed = await compressQuickNoteImage(file, rawName);
  const nowIso = new Date().toISOString();
  const imageRecord: QuickNoteImageRecord = {
    id: makeImageId(),
    noteId,
    blob: compressed.blob,
    name: compressed.name,
    mimeType: compressed.mimeType,
    sizeBytes: compressed.sizeBytes,
    storagePath: '',
    width: compressed.width,
    height: compressed.height,
    createdAt: nowIso,
  };

  let updatedNote: QuickNote | null = null;
  await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const total = await countUniqueQuickNoteImagesInTx();
    if (total >= MAX_QUICK_NOTE_IMAGES) {
      throw new Error(
        `وصلت للحد الأقصى (${MAX_QUICK_NOTE_IMAGES}/${MAX_QUICK_NOTE_IMAGES} صور) في المفكرة. امسح صورة قديمة أو فرّغ الأرشيف.`
      );
    }
    const note = await db.quickNotes.get(noteId);
    if (!note) {
      throw new Error('الملاحظة غير موجودة.');
    }
    await db.quickNoteImages.put(imageRecord);
    const nextIds = note.imageIds.includes(imageRecord.id)
      ? note.imageIds
      : [...note.imageIds, imageRecord.id];
    const imageMeta: QuickNoteImageMeta = {
      id: imageRecord.id,
      name: imageRecord.name,
      storagePath: '',
      mimeType: imageRecord.mimeType,
      sizeBytes: imageRecord.sizeBytes,
      ...(imageRecord.width ? { width: imageRecord.width } : {}),
      ...(imageRecord.height ? { height: imageRecord.height } : {}),
      createdAt: imageRecord.createdAt,
    };
    const nextImages = [...(note.images ?? []).filter((m) => m.id !== imageRecord.id), imageMeta];
    updatedNote = {
      ...note,
      imageIds: nextIds,
      images: nextImages,
      updatedAt: nowIso,
    };
    await db.quickNotes.put(updatedNote);
  });

  if (updatedNote) {
    syncQuickNoteInBackground(updatedNote);
  }
  uploadQuickNoteImageInBackground(noteId, imageRecord);

  return imageRecord;
}

export interface QuickNoteStorageOptions {
  storageClient?: SupabaseClient;
}

export async function deleteQuickNoteImage(
  noteId: string,
  imageId: string,
  options?: QuickNoteStorageOptions
): Promise<void> {
  const nowIso = new Date().toISOString();
  let pathsToRemove: string[] = [];
  let updatedNote: QuickNote | null = null;

  await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const [existingImg, note] = await Promise.all([
      db.quickNoteImages.get(imageId),
      db.quickNotes.get(noteId),
    ]);
    const collected = new Set<string>();
    if (existingImg?.storagePath?.trim()) collected.add(existingImg.storagePath.trim());
    if (note?.images) {
      for (const m of note.images) {
        if (m.id === imageId && m.storagePath?.trim()) collected.add(m.storagePath.trim());
      }
    }
    pathsToRemove = [...collected];

    await db.quickNoteImages.delete(imageId);
    if (note) {
      const nextImages = (note.images ?? []).filter((m) => m.id !== imageId);
      const nextNote: QuickNote = {
        ...note,
        imageIds: note.imageIds.filter((id) => id !== imageId),
        ...(nextImages.length > 0 ? { images: nextImages } : { images: undefined }),
        updatedAt: nowIso,
      };
      if (nextImages.length === 0) delete nextNote.images;
      await db.quickNotes.put(nextNote);
      updatedNote = nextNote;
    }
  });

  if (pathsToRemove.length > 0) {
    if (options?.storageClient) {
      await removeQuickNoteImageFiles(pathsToRemove, options.storageClient);
    } else {
      void removeQuickNoteImageFiles(pathsToRemove);
    }
  }
  if (updatedNote) {
    syncQuickNoteInBackground(updatedNote);
  }
}

export async function deleteQuickNote(
  noteId: string,
  options?: QuickNoteStorageOptions
): Promise<number> {
  let pathsToRemove: string[] = [];
  const deletedImages = await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const [note, localImgs] = await Promise.all([
      db.quickNotes.get(noteId),
      db.quickNoteImages.where('noteId').equals(noteId).toArray(),
    ]);
    pathsToRemove = collectQuickNoteImagePaths(note ? [note] : [], localImgs);
    const count = await db.quickNoteImages.where('noteId').equals(noteId).delete();
    await db.quickNotes.delete(noteId);
    return count;
  });

  if (pathsToRemove.length > 0) {
    if (options?.storageClient) {
      await removeQuickNoteImageFiles(pathsToRemove, options.storageClient);
    } else {
      void removeQuickNoteImageFiles(pathsToRemove);
    }
  }
  syncQuickNoteDeleteInBackground(noteId);
  return deletedImages;
}

export async function emptyArchivedQuickNotes(
  options?: QuickNoteStorageOptions
): Promise<{
  deletedNotes: number;
  deletedImages: number;
}> {
  let pathsToRemove: string[] = [];
  let deletedNoteIds: string[] = [];

  const result = await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const allNotes = await db.quickNotes.toArray();
    const archivedNotes = allNotes.filter((n) => n.isArchived);
    const archivedIds = archivedNotes.map((n) => n.id);
    if (archivedIds.length === 0) {
      return { deletedNotes: 0, deletedImages: 0 };
    }
    const archivedImgs = await db.quickNoteImages.where('noteId').anyOf(archivedIds).toArray();
    pathsToRemove = collectQuickNoteImagePaths(archivedNotes, archivedImgs);
    deletedNoteIds = archivedIds;
    const deletedImages = await db.quickNoteImages.where('noteId').anyOf(archivedIds).delete();
    await db.quickNotes.bulkDelete(archivedIds);
    return { deletedNotes: archivedIds.length, deletedImages };
  });

  if (pathsToRemove.length > 0) {
    if (options?.storageClient) {
      await removeQuickNoteImageFiles(pathsToRemove, options.storageClient);
    } else {
      void removeQuickNoteImageFiles(pathsToRemove);
    }
  }
  for (const id of deletedNoteIds) {
    syncQuickNoteDeleteInBackground(id);
  }
  return result;
}

export async function pruneEmptyQuickNotes(): Promise<number> {
  let deletedIds: string[] = [];
  const count = await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const allNotes = await db.quickNotes.toArray();
    const candidates = allNotes.filter((n) => isQuickNoteEmpty(n));
    if (candidates.length === 0) return 0;

    const toDelete: string[] = [];
    for (const note of candidates) {
      const imgCount = await db.quickNoteImages.where('noteId').equals(note.id).count();
      if (imgCount === 0) {
        toDelete.push(note.id);
      }
    }
    if (toDelete.length > 0) {
      await db.quickNotes.bulkDelete(toDelete);
      deletedIds = toDelete;
    }
    return toDelete.length;
  });
  for (const id of deletedIds) {
    syncQuickNoteDeleteInBackground(id);
  }
  return count;
}

export interface QuickNoteSharedTarget {
  ownerId: string;
  workstreamId?: string;
  projectId?: string;
}

export interface ConvertQuickNoteToTaskParams {
  note: QuickNote;
  titleOverride?: string;
  spaceId: 'work' | 'home';
  workstreamId?: string;
  projectId?: string;
  sharedTarget?: QuickNoteSharedTarget;
  addToDailyPlan?: boolean;
  afterConvert: 'archive' | 'delete' | 'keep';
  ownerUserId?: string | null;
}

export interface ConvertQuickNoteToTaskResult {
  task: LifeTask;
  uploadedAttachmentCount: number;
  skippedAttachmentCount: number;
}

async function uploadNoteImagesForTask(params: {
  images: QuickNoteImageRecord[];
  ownerId: string;
  taskId: string;
  baseTitle: string;
}): Promise<{ uploaded: TaskAttachment[]; skipped: number }> {
  const { images, ownerId, taskId, baseTitle } = params;
  if (images.length === 0) return { uploaded: [], skipped: 0 };
  if (!ownerId || !isSupabaseConfigured()) {
    return { uploaded: [], skipped: images.length };
  }
  const uploaded: TaskAttachment[] = [];
  const existingNames: string[] = [];
  let skipped = 0;
  for (const img of images) {
    const file = new File([img.blob], img.name, {
      type: img.mimeType || img.blob.type || 'image/webp',
    });
    const res = await uploadTaskAttachment(ownerId, taskId, file, {
      taskTitle: baseTitle,
      existingNames,
    });
    if (res.attachment) {
      uploaded.push(res.attachment);
      existingNames.push(res.attachment.name);
    } else {
      skipped += 1;
    }
  }
  return { uploaded, skipped };
}

export async function convertQuickNoteToTask(
  params: ConvertQuickNoteToTaskParams
): Promise<ConvertQuickNoteToTaskResult> {
  const {
    note,
    titleOverride,
    spaceId,
    workstreamId,
    projectId,
    sharedTarget,
    addToDailyPlan = false,
    afterConvert,
    ownerUserId,
  } = params;

  const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let images = await getQuickNoteImagesForNote(note.id);
  if (
    note.images?.some((img) => img.storagePath) &&
    images.length < note.images.length
  ) {
    await hydrateMissingQuickNoteImages(db, [note.id]).catch(() => {});
    images = await getQuickNoteImagesForNote(note.id);
  }
  const baseTitle = titleOverride?.trim() || note.title.trim() || 'ملاحظة سريعة';
  let finalTask: LifeTask;
  let uploadedAttachmentCount = 0;
  let skippedAttachmentCount = 0;

  if (sharedTarget) {
    // RLS-safe order for shared tasks: create task row under owner first, then upload attachments under ownerId, then patch task
    const baseSharedTask = deriveTaskFromQuickNote(note, {
      id: taskId,
      titleOverride,
      spaceId: 'work',
      workstreamId: sharedTarget.workstreamId,
      projectId: sharedTarget.projectId,
      attachments: [],
    });
    const created = await saveSharedWorkTask(sharedTarget.ownerId, baseSharedTask);
    if (!created.success) {
      throw new Error(created.error || 'تعذر حفظ المهمة في المساحة المشتركة.');
    }
    finalTask = created.task ?? baseSharedTask;

    if (images.length > 0) {
      const attRes = await uploadNoteImagesForTask({
        images,
        ownerId: sharedTarget.ownerId,
        taskId: finalTask.id,
        baseTitle,
      });
      uploadedAttachmentCount = attRes.uploaded.length;
      skippedAttachmentCount = attRes.skipped;
      if (attRes.uploaded.length > 0) {
        const patched = await saveSharedWorkTask(sharedTarget.ownerId, {
          ...finalTask,
          attachments: attRes.uploaded,
        });
        if (patched.task) finalTask = patched.task;
      }
    }
  } else {
    const attRes = await uploadNoteImagesForTask({
      images,
      ownerId: ownerUserId ?? '',
      taskId,
      baseTitle,
    });
    uploadedAttachmentCount = attRes.uploaded.length;
    skippedAttachmentCount = attRes.skipped;
    finalTask = deriveTaskFromQuickNote(note, {
      id: taskId,
      titleOverride,
      spaceId,
      workstreamId,
      projectId,
      attachments: attRes.uploaded,
    });
    await saveTask(finalTask);
  }

  if ((sharedTarget || spaceId === 'work') && addToDailyPlan) {
    await addItemsToDayPlan(getLocalDateString(), [
      {
        refKey: buildTaskRefKey(finalTask.id),
        sourceType: 'task',
        taskId: finalTask.id,
      },
    ]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('lifeos:sync-pulled', {
        detail: {
          source: sharedTarget ? 'quick-notes-shared' : 'quick-notes',
          taskId: finalTask.id,
          sharedChanged: Boolean(sharedTarget),
        },
      })
    );
  }

  if (afterConvert === 'delete') {
    await deleteQuickNote(note.id);
  } else if (afterConvert === 'archive') {
    await updateQuickNote(note.id, { isArchived: true, isPinned: false });
  }

  return {
    task: finalTask,
    uploadedAttachmentCount,
    skippedAttachmentCount,
  };
}

export interface ConvertSelectionToTaskParams {
  note: QuickNote;
  selectedText: string;
  includeImages?: boolean;
  spaceId: 'work' | 'home';
  workstreamId?: string;
  projectId?: string;
  sharedTarget?: QuickNoteSharedTarget;
  addToDailyPlan?: boolean;
  ownerUserId?: string | null;
}

export async function convertSelectionToTask(
  params: ConvertSelectionToTaskParams
): Promise<ConvertQuickNoteToTaskResult> {
  const {
    note,
    selectedText,
    includeImages = false,
    spaceId,
    workstreamId,
    projectId,
    sharedTarget,
    addToDailyPlan = false,
    ownerUserId,
  } = params;

  const trimmed = selectedText.trim();
  if (!trimmed) {
    throw new Error('لم يتم تحديد أي نص لتحويله لمهمة.');
  }

  const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let images: QuickNoteImageRecord[] = [];
  if (includeImages && (note.imageIds.length > 0 || (note.images?.length ?? 0) > 0)) {
    images = await getQuickNoteImagesForNote(note.id);
    if (
      note.images?.some((img) => img.storagePath) &&
      images.length < note.images.length
    ) {
      await hydrateMissingQuickNoteImages(db, [note.id]).catch(() => {});
      images = await getQuickNoteImagesForNote(note.id);
    }
  }
  let finalTask: LifeTask;
  let uploadedAttachmentCount = 0;
  let skippedAttachmentCount = 0;

  if (sharedTarget) {
    const baseSharedTask = deriveTaskFromSelection(trimmed, {
      id: taskId,
      spaceId: 'work',
      workstreamId: sharedTarget.workstreamId,
      projectId: sharedTarget.projectId,
      attachments: [],
    });
    const created = await saveSharedWorkTask(sharedTarget.ownerId, baseSharedTask);
    if (!created.success) {
      throw new Error(created.error || 'تعذر حفظ المهمة في المساحة المشتركة.');
    }
    finalTask = created.task ?? baseSharedTask;

    if (images.length > 0) {
      const attRes = await uploadNoteImagesForTask({
        images,
        ownerId: sharedTarget.ownerId,
        taskId: finalTask.id,
        baseTitle: trimmed.slice(0, 40),
      });
      uploadedAttachmentCount = attRes.uploaded.length;
      skippedAttachmentCount = attRes.skipped;
      if (attRes.uploaded.length > 0) {
        const patched = await saveSharedWorkTask(sharedTarget.ownerId, {
          ...finalTask,
          attachments: attRes.uploaded,
        });
        if (patched.task) finalTask = patched.task;
      }
    }
  } else {
    const attRes = await uploadNoteImagesForTask({
      images,
      ownerId: ownerUserId ?? '',
      taskId,
      baseTitle: trimmed.slice(0, 40),
    });
    uploadedAttachmentCount = attRes.uploaded.length;
    skippedAttachmentCount = attRes.skipped;
    finalTask = deriveTaskFromSelection(trimmed, {
      id: taskId,
      spaceId,
      workstreamId,
      projectId,
      attachments: attRes.uploaded,
    });
    await saveTask(finalTask);
  }

  if ((sharedTarget || spaceId === 'work') && addToDailyPlan) {
    await addItemsToDayPlan(getLocalDateString(), [
      {
        refKey: buildTaskRefKey(finalTask.id),
        sourceType: 'task',
        taskId: finalTask.id,
      },
    ]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('lifeos:sync-pulled', {
        detail: {
          source: sharedTarget ? 'quick-notes-shared' : 'quick-notes',
          taskId: finalTask.id,
          sharedChanged: Boolean(sharedTarget),
        },
      })
    );
  }

  return {
    task: finalTask,
    uploadedAttachmentCount,
    skippedAttachmentCount,
  };
}

export interface ConvertLinesToTasksBatchParams {
  note: QuickNote;
  sourceText?: string;
  spaceId: 'work' | 'home';
  workstreamId?: string;
  projectId?: string;
  sharedTarget?: QuickNoteSharedTarget;
  addToDailyPlan?: boolean;
  afterConvert?: 'archive' | 'delete' | 'keep';
}

export async function convertLinesToTasksBatch(
  params: ConvertLinesToTasksBatchParams
): Promise<{ tasks: LifeTask[]; count: number }> {
  const {
    note,
    sourceText,
    spaceId,
    workstreamId,
    projectId,
    sharedTarget,
    addToDailyPlan = false,
    afterConvert = 'keep',
  } = params;

  const isPartial = typeof sourceText === 'string' && sourceText.trim().length > 0;
  const rawText = isPartial ? sourceText : note.content;
  const lines = extractActionableLinesFromText(rawText);
  if (lines.length === 0) {
    throw new Error('لا توجد نقاط أو أسطر لتحويلها إلى مهام.');
  }

  const nowIso = new Date().toISOString();
  const baseStamp = Date.now();
  const effectiveSpace: 'work' | 'home' = sharedTarget ? 'work' : spaceId;
  const effectiveWs = sharedTarget ? sharedTarget.workstreamId : workstreamId;
  const effectiveProj = sharedTarget ? sharedTarget.projectId : projectId;

  const tasks: LifeTask[] = lines.map((line, idx) => ({
    id: `task_${baseStamp + idx}_${Math.random().toString(36).substring(2, 7)}`,
    spaceId: effectiveSpace,
    title: line.slice(0, 120),
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    sourceType: effectiveSpace === 'work' && effectiveProj ? 'project' : 'manual',
    ...(effectiveSpace === 'work' && effectiveWs ? { workstreamId: effectiveWs } : {}),
    ...(effectiveSpace === 'work' && effectiveProj ? { projectId: effectiveProj } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  if (sharedTarget) {
    const batchRes = await batchUpsertSharedWorkTasks(sharedTarget.ownerId, tasks);
    if (!batchRes.success) {
      throw new Error(batchRes.error || 'تعذر حفظ المهام في المساحة المشتركة.');
    }
  } else {
    await saveTasksBatch(tasks);
  }

  if (effectiveSpace === 'work' && addToDailyPlan) {
    await addItemsToDayPlan(
      getLocalDateString(),
      tasks.map((t) => ({
        refKey: buildTaskRefKey(t.id),
        sourceType: 'task' as const,
        taskId: t.id,
      }))
    );
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('lifeos:sync-pulled', {
        detail: {
          source: sharedTarget ? 'quick-notes-shared-batch' : 'quick-notes-batch',
          count: tasks.length,
          sharedChanged: Boolean(sharedTarget),
        },
      })
    );
  }

  if (!isPartial && note.id) {
    if (afterConvert === 'delete') {
      await deleteQuickNote(note.id);
    } else if (afterConvert === 'archive') {
      await updateQuickNote(note.id, { isArchived: true, isPinned: false });
    }
  }

  return { tasks, count: tasks.length };
}
