import { workspaceStorage } from '../../../db/workspaceScope';

export type TaskActivityKind = 'note' | 'event';

export interface TaskActivityAttachmentRef {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
}

export interface TaskActivityEntry {
  id: string;
  taskId: string;
  kind: TaskActivityKind;
  message: string;
  attachments?: TaskActivityAttachmentRef[];
  createdAt: string;
}

const STORAGE_KEY = 'work_task_activity_v1';
const MAX_ENTRIES_PER_TASK = 80;

type ActivityStoreMap = Record<string, TaskActivityEntry[]>;

function readStore(): ActivityStoreMap {
  try {
    const raw = workspaceStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as ActivityStoreMap;
  } catch {
    return {};
  }
}

function writeStore(store: ActivityStoreMap): void {
  try {
    workspaceStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function getTaskActivity(taskId: string): TaskActivityEntry[] {
  const store = readStore();
  const list = store[taskId];
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function appendEntry(
  taskId: string,
  kind: TaskActivityKind,
  message: string,
  attachments?: TaskActivityAttachmentRef[]
): TaskActivityEntry | null {
  const trimmed = message.trim();
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  if ((!trimmed && !hasAttachments) || !taskId) return null;
  const entry: TaskActivityEntry = {
    id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    taskId,
    kind,
    message: trimmed,
    attachments: hasAttachments ? attachments : undefined,
    createdAt: new Date().toISOString(),
  };
  const store = readStore();
  const existing = Array.isArray(store[taskId]) ? store[taskId] : [];
  store[taskId] = [...existing, entry].slice(-MAX_ENTRIES_PER_TASK);
  writeStore(store);
  return entry;
}

export function addTaskNote(
  taskId: string,
  message: string,
  attachments?: TaskActivityAttachmentRef[]
): TaskActivityEntry | null {
  return appendEntry(taskId, 'note', message, attachments);
}

export function logTaskEvent(taskId: string, message: string): TaskActivityEntry | null {
  return appendEntry(taskId, 'event', message);
}

export function deleteTaskActivityEntry(taskId: string, entryId: string): void {
  const store = readStore();
  const existing = store[taskId];
  if (!Array.isArray(existing)) return;
  const next = existing.filter((item) => item.id !== entryId);
  if (next.length > 0) {
    store[taskId] = next;
  } else {
    delete store[taskId];
  }
  writeStore(store);
}
