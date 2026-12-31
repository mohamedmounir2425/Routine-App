import type { LifeSpaceId } from './spaces';

export type QuickNoteColor = 'default' | 'amber' | 'emerald' | 'sky' | 'violet' | 'rose';

export type QuickNoteSpaceId = LifeSpaceId | 'today' | 'calendar' | 'progress' | 'settings';

export interface QuickNoteChecklistItem {
  id: string;
  text: string;
  isDone: boolean;
}

export interface QuickNoteImageMeta {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  createdAt: string;
}

export interface QuickNote {
  id: string;
  title: string;
  content: string;
  checklist: QuickNoteChecklistItem[];
  imageIds: string[];
  images?: QuickNoteImageMeta[];
  color: QuickNoteColor;
  isPinned: boolean;
  isArchived: boolean;
  spaceId?: QuickNoteSpaceId;
  createdAt: string;
  updatedAt: string;
}

export interface QuickNoteImageRecord {
  id: string;
  noteId: string;
  blob: Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storagePath?: string;
  width?: number;
  height?: number;
  createdAt: string;
}
