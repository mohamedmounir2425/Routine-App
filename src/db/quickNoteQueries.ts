import { db } from './database';
import { addItemsToDayPlan, buildTaskRefKey } from './dayPlanQueries';
import { saveTask, saveTasksBatch } from './taskQueries';
import { isImageMimeType, uploadTaskAttachment } from './taskAttachmentStorage';
import { isSupabaseConfigured } from '../lib/supabase';
import { getLocalDateString } from '../utils/dateUtils';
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

export async function listQuickNotes(): Promise<QuickNote[]> {
  return db.quickNotes.toArray();
}

export async function getQuickNoteById(id: string): Promise<QuickNote | undefined> {
  return db.quickNotes.get(id);
}

export async function countQuickNoteImages(): Promise<number> {
  return db.quickNoteImages.count();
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
  return updated;
}

export async function addQuickNoteImage(
  noteId: string,
  file: Blob | File,
  rawName?: string
): Promise<QuickNoteImageRecord> {
  const currentTotal = await db.quickNoteImages.count();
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
    width: compressed.width,
    height: compressed.height,
    createdAt: nowIso,
  };

  await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const total = await db.quickNoteImages.count();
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
    await db.quickNotes.put({
      ...note,
      imageIds: nextIds,
      updatedAt: nowIso,
    });
  });

  return imageRecord;
}

export async function deleteQuickNoteImage(noteId: string, imageId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    await db.quickNoteImages.delete(imageId);
    const note = await db.quickNotes.get(noteId);
    if (note) {
      await db.quickNotes.put({
        ...note,
        imageIds: note.imageIds.filter((id) => id !== imageId),
        updatedAt: nowIso,
      });
    }
  });
}

export async function deleteQuickNote(noteId: string): Promise<number> {
  return db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const deletedImages = await db.quickNoteImages.where('noteId').equals(noteId).delete();
    await db.quickNotes.delete(noteId);
    return deletedImages;
  });
}

export async function emptyArchivedQuickNotes(): Promise<{
  deletedNotes: number;
  deletedImages: number;
}> {
  return db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
    const allNotes = await db.quickNotes.toArray();
    const archivedIds = allNotes.filter((n) => n.isArchived).map((n) => n.id);
    if (archivedIds.length === 0) {
      return { deletedNotes: 0, deletedImages: 0 };
    }
    const deletedImages = await db.quickNoteImages.where('noteId').anyOf(archivedIds).delete();
    await db.quickNotes.bulkDelete(archivedIds);
    return { deletedNotes: archivedIds.length, deletedImages };
  });
}

export async function pruneEmptyQuickNotes(): Promise<number> {
  return db.transaction('rw', [db.quickNotes, db.quickNoteImages], async () => {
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
    }
    return toDelete.length;
  });
}

export interface ConvertQuickNoteToTaskParams {
  note: QuickNote;
  titleOverride?: string;
  spaceId: 'work' | 'home';
  workstreamId?: string;
  projectId?: string;
  addToDailyPlan?: boolean;
  afterConvert: 'archive' | 'delete' | 'keep';
  ownerUserId?: string | null;
}

export interface ConvertQuickNoteToTaskResult {
  task: LifeTask;
  uploadedAttachmentCount: number;
  skippedAttachmentCount: number;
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
    addToDailyPlan = false,
    afterConvert,
    ownerUserId,
  } = params;

  const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const images = await getQuickNoteImagesForNote(note.id);
  const uploadedAttachments: TaskAttachment[] = [];
  let skippedAttachmentCount = 0;

  if (images.length > 0) {
    if (ownerUserId && isSupabaseConfigured()) {
      const existingNames: string[] = [];
      const baseTitle = titleOverride?.trim() || note.title.trim() || 'ملاحظة سريعة';
      for (const img of images) {
        const file = new File([img.blob], img.name, {
          type: img.mimeType || img.blob.type || 'image/webp',
        });
        const uploaded = await uploadTaskAttachment(ownerUserId, taskId, file, {
          taskTitle: baseTitle,
          existingNames,
        });
        if (uploaded.attachment) {
          uploadedAttachments.push(uploaded.attachment);
          existingNames.push(uploaded.attachment.name);
        } else {
          skippedAttachmentCount += 1;
        }
      }
    } else {
      skippedAttachmentCount = images.length;
    }
  }

  const task = deriveTaskFromQuickNote(note, {
    id: taskId,
    titleOverride,
    spaceId,
    workstreamId,
    projectId,
    attachments: uploadedAttachments,
  });

  await saveTask(task);

  if (spaceId === 'work' && addToDailyPlan) {
    await addItemsToDayPlan(getLocalDateString(), [
      {
        refKey: buildTaskRefKey(task.id),
        sourceType: 'task',
        taskId: task.id,
      },
    ]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('lifeos:sync-pulled', {
        detail: { source: 'quick-notes', taskId: task.id },
      })
    );
  }

  if (afterConvert === 'delete') {
    await deleteQuickNote(note.id);
  } else if (afterConvert === 'archive') {
    await updateQuickNote(note.id, { isArchived: true, isPinned: false });
  }

  return {
    task,
    uploadedAttachmentCount: uploadedAttachments.length,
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
    addToDailyPlan = false,
    ownerUserId,
  } = params;

  const trimmed = selectedText.trim();
  if (!trimmed) {
    throw new Error('لم يتم تحديد أي نص لتحويله لمهمة.');
  }

  const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const uploadedAttachments: TaskAttachment[] = [];
  let skippedAttachmentCount = 0;

  if (includeImages && note.imageIds.length > 0) {
    const images = await getQuickNoteImagesForNote(note.id);
    if (images.length > 0) {
      if (ownerUserId && isSupabaseConfigured()) {
        const existingNames: string[] = [];
        for (const img of images) {
          const file = new File([img.blob], img.name, {
            type: img.mimeType || img.blob.type || 'image/webp',
          });
          const uploaded = await uploadTaskAttachment(ownerUserId, taskId, file, {
            taskTitle: trimmed.slice(0, 40),
            existingNames,
          });
          if (uploaded.attachment) {
            uploadedAttachments.push(uploaded.attachment);
            existingNames.push(uploaded.attachment.name);
          } else {
            skippedAttachmentCount += 1;
          }
        }
      } else {
        skippedAttachmentCount = images.length;
      }
    }
  }

  const task = deriveTaskFromSelection(trimmed, {
    id: taskId,
    spaceId,
    workstreamId,
    projectId,
    attachments: uploadedAttachments,
  });

  await saveTask(task);

  if (spaceId === 'work' && addToDailyPlan) {
    await addItemsToDayPlan(getLocalDateString(), [
      {
        refKey: buildTaskRefKey(task.id),
        sourceType: 'task',
        taskId: task.id,
      },
    ]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('lifeos:sync-pulled', {
        detail: { source: 'quick-notes', taskId: task.id },
      })
    );
  }

  return {
    task,
    uploadedAttachmentCount: uploadedAttachments.length,
    skippedAttachmentCount,
  };
}

export interface ConvertLinesToTasksBatchParams {
  note: QuickNote;
  sourceText?: string;
  spaceId: 'work' | 'home';
  workstreamId?: string;
  projectId?: string;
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
  const tasks: LifeTask[] = lines.map((line, idx) => ({
    id: `task_${baseStamp + idx}_${Math.random().toString(36).substring(2, 7)}`,
    spaceId,
    title: line.slice(0, 120),
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    sourceType: spaceId === 'work' && projectId ? 'project' : 'manual',
    ...(spaceId === 'work' && workstreamId ? { workstreamId } : {}),
    ...(spaceId === 'work' && projectId ? { projectId } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  await saveTasksBatch(tasks);

  if (spaceId === 'work' && addToDailyPlan) {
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
        detail: { source: 'quick-notes-batch', count: tasks.length },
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
