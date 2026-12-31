import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  ChevronDown,
  Copy,
  Download,
  EyeOff,
  FileCode2,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutPanelLeft,
  ListTodo,
  Loader2,
  MoreHorizontal,
  Palette,
  PanelRightClose,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Drawer, DrawerContent } from '../ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { ConfirmOverlay } from '../ui/ResponsiveOverlay';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { db } from '../../db/database';
import {
  addQuickNoteImage,
  convertLinesToTasksBatch,
  convertQuickNoteToTask,
  convertSelectionToTask,
  countQuickNoteImages,
  createQuickNote,
  deleteQuickNote,
  deleteQuickNoteImage,
  emptyArchivedQuickNotes,
  getQuickNoteImagesByIds,
  listQuickNotes,
  pruneEmptyQuickNotes,
  updateQuickNote,
} from '../../db/quickNoteQueries';
import { hydrateMissingQuickNoteImages } from '../../db/quickNoteStorage';
import { formatFileSize, isImageMimeType } from '../../db/taskAttachmentStorage';
import { workspaceStorage } from '../../db/workspaceScope';
import { isSupabaseConfigured } from '../../lib/supabase';
import { fetchWorkSharingState, type SharedWorkBundle } from '../../features/work/public';
import {
  WorkCompactSelect,
  WorkSmartTextarea,
  type WorkCompactSelectOption,
} from '../../features/work/ui';
import { useIsMobile } from '../../hooks/useIsMobile';
import { appFeedback } from '../../shared/ui/appFeedback';
import { cn } from '../../lib/utils';
import type {
  HomeProject,
  QuickNote,
  QuickNoteChecklistItem,
  QuickNoteColor,
  QuickNoteImageRecord,
  WorkFolder,
  Workstream,
} from '../../types';
import {
  MAX_QUICK_NOTE_IMAGES,
  QUICK_NOTE_COLORS,
  decodeQuickNoteDest,
  encodeQuickNoteDest,
  extractActionableLinesFromText,
  filterAndSortQuickNotes,
  formatQuickNoteMarkdown,
  formatQuickNotePlain,
  getQuickNoteColorMeta,
  isQuickNoteEmpty,
  resolveFriendlySpaceFromPathname,
} from './quickNotesEngine';
import { updateQuickNotesBubblePrefs } from './quickNotesBubblePrefs';
import {
  QUICK_NOTES_DOCK_DEFAULT_W,
  clampDockWidth,
  clampFloatingRect,
  computeDefaultFloatingRect,
  computeQuickNotesSnapRect,
  resolveQuickNotesArrowShortcut,
  type QuickNotesFloatingRect,
  type QuickNotesSnapDirection,
  type QuickNotesSnapMode,
  type QuickNotesWindowMode,
  type QuickNotesWindowPrefs,
} from './quickNotesWindowPrefs';

export interface QuickNotesPanelProps {
  open: boolean;
  onClose: () => void;
  currentPathname: string;
  enabledSpaces?: string[];
  dir: 'rtl' | 'ltr';
  language: 'ar' | 'en';
  userId?: string | null;
  windowPrefs: QuickNotesWindowPrefs;
  onChangeWindowPrefs: (next: QuickNotesWindowPrefs) => void;
  onResizingChange?: (isResizing: boolean) => void;
  onActiveCountChange?: (count: number) => void;
}

type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const FLOAT_RESIZE_HANDLES: Array<{ edge: ResizeEdge; className: string }> = [
  { edge: 'n', className: 'top-0 inset-x-3 h-1.5 cursor-ns-resize' },
  { edge: 's', className: 'bottom-0 inset-x-3 h-1.5 cursor-ns-resize' },
  { edge: 'e', className: 'right-0 inset-y-3 w-1.5 cursor-ew-resize' },
  { edge: 'w', className: 'left-0 inset-y-3 w-1.5 cursor-ew-resize' },
  { edge: 'ne', className: 'top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize' },
  { edge: 'nw', className: 'top-0 left-0 w-3.5 h-3.5 cursor-nwse-resize' },
  { edge: 'se', className: 'bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize' },
  { edge: 'sw', className: 'bottom-0 left-0 w-3.5 h-3.5 cursor-nwse-resize' },
];

type AfterConvertMode = 'archive' | 'keep' | 'delete';

interface NoteDraft {
  id: string | null;
  title: string;
  content: string;
  checklist: QuickNoteChecklistItem[];
  imageIds: string[];
  color: QuickNoteColor;
  isPinned: boolean;
  isArchived: boolean;
  spaceId?: QuickNote['spaceId'];
}

const PREF_LAST_DEST_KEY = 'quick_notes_last_dest_v1';
const PREF_ADD_DAILY_KEY = 'quick_notes_add_daily_v1';
const PREF_AFTER_CONVERT_KEY = 'quick_notes_after_convert_v1';

function makeBlankDraft(pathname: string): NoteDraft {
  return {
    id: null,
    title: '',
    content: '',
    checklist: [],
    imageIds: [],
    color: 'default',
    isPinned: false,
    isArchived: false,
    spaceId: resolveFriendlySpaceFromPathname(pathname),
  };
}

function noteToDraft(note: QuickNote): NoteDraft {
  return {
    id: note.id,
    title: note.title,
    content: note.content,
    checklist: note.checklist,
    imageIds: note.imageIds,
    color: note.color,
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    spaceId: note.spaceId,
  };
}

function draftToQuickNote(draft: NoteDraft): QuickNote {
  const now = new Date().toISOString();
  return {
    id: draft.id ?? '__draft__',
    title: draft.title,
    content: draft.content,
    checklist: draft.checklist,
    imageIds: draft.imageIds,
    color: draft.color,
    isPinned: draft.isPinned,
    isArchived: draft.isArchived,
    ...(draft.spaceId ? { spaceId: draft.spaceId } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

function readPref(key: string): string | null {
  try {
    return workspaceStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePref(key: string, value: string): void {
  try {
    workspaceStorage.setItem(key, value);
  } catch {
    // ignore quota errors
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

async function blobToPngBlob(blob: Blob): Promise<Blob | null> {
  if (blob.type === 'image/png') return blob;
  try {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Decode failed'));
        el.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1;
      canvas.height = img.naturalHeight || 1;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      return await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((res) => resolve(res), 'image/png')
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

async function copyImageBlobToClipboard(record: QuickNoteImageRecord): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return false;
  }
  try {
    const pngBlob = await blobToPngBlob(record.blob);
    if (!pngBlob) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  } catch {
    return false;
  }
}

function downloadImageRecord(record: QuickNoteImageRecord): void {
  const url = URL.createObjectURL(record.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.name || 'quick-note-image.webp';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const QuickNotesPanel: React.FC<QuickNotesPanelProps> = ({
  open,
  onClose,
  currentPathname,
  enabledSpaces,
  dir,
  language,
  userId,
  windowPrefs,
  onChangeWindowPrefs,
  onResizingChange,
  onActiveCountChange,
}) => {
  const isMobile = useIsMobile();
  const ar = language === 'ar';
  const workEnabled = !enabledSpaces || enabledSpaces.length === 0 || enabledSpaces.includes('work');
  const homeEnabled = !enabledSpaces || enabledSpaces.length === 0 || enabledSpaces.includes('home');

  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [draft, setDraft] = useState<NoteDraft>(() => makeBlankDraft(currentPathname));
  const [viewMode, setViewMode] = useState<'editor' | 'list'>('editor');
  const [listTab, setListTab] = useState<'active' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [totalImageCount, setTotalImageCount] = useState(0);
  const [layoutPopoverOpen, setLayoutPopoverOpen] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingTask, setSavingTask] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [includeImagesOnSelection, setIncludeImagesOnSelection] = useState(false);
  const [confirmEmptyArchive, setConfirmEmptyArchive] = useState(false);
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<QuickNote | null>(null);
  const [imageRecordsById, setImageRecordsById] = useState<Record<string, QuickNoteImageRecord>>({});
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [hydrationVersion, setHydrationVersion] = useState(0);

  // Destination bar state (persisted locally)
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [folders, setFolders] = useState<WorkFolder[]>([]);
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [sharedBundles, setSharedBundles] = useState<SharedWorkBundle[]>([]);
  const [viewportSize, setViewportSize] = useState<{ vw: number; vh: number }>(() =>
    typeof window === 'undefined'
      ? { vw: 1280, vh: 800 }
      : { vw: window.innerWidth || 1280, vh: window.innerHeight || 800 }
  );
  const [destValue, setDestValue] = useState<string>(() => {
    const saved = readPref(PREF_LAST_DEST_KEY);
    if (saved) return saved;
    return workEnabled ? 'work::' : 'home::';
  });
  const [addToDailyPlan, setAddToDailyPlan] = useState<boolean>(() => {
    const saved = readPref(PREF_ADD_DAILY_KEY);
    return saved !== '0';
  });
  const [afterConvert, setAfterConvert] = useState<AfterConvertMode>(() => {
    const saved = readPref(PREF_AFTER_CONVERT_KEY);
    return saved === 'keep' || saved === 'delete' || saved === 'archive' ? saved : 'archive';
  });

  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUrlsRef = useRef<Record<string, string>>({});
  const draftRef = useRef<NoteDraft>(draft);
  const saveTimerRef = useRef<number | null>(null);
  const creatingPromiseRef = useRef<Promise<QuickNote> | null>(null);
  const wasOpenRef = useRef(false);
  const windowPrefsRef = useRef(windowPrefs);
  windowPrefsRef.current = windowPrefs;
  const onChangeWindowPrefsRef = useRef(onChangeWindowPrefs);
  onChangeWindowPrefsRef.current = onChangeWindowPrefs;
  const onResizingChangeRef = useRef(onResizingChange);
  onResizingChangeRef.current = onResizingChange;
  const layoutHoverTimerRef = useRef<number | null>(null);
  const dockResizeRef = useRef<{
    pointerId: number;
    side: 'left' | 'right';
    startX: number;
    startWidth: number;
  } | null>(null);
  const floatDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originRect: QuickNotesFloatingRect;
  } | null>(null);
  const floatResizeRef = useRef<{
    pointerId: number;
    edge: ResizeEdge;
    startX: number;
    startY: number;
    originRect: QuickNotesFloatingRect;
  } | null>(null);

  draftRef.current = draft;

  const openLayoutPopoverOnHover = useCallback(() => {
    if (layoutHoverTimerRef.current !== null) {
      window.clearTimeout(layoutHoverTimerRef.current);
      layoutHoverTimerRef.current = null;
    }
    setLayoutPopoverOpen(true);
  }, []);

  const scheduleLayoutPopoverClose = useCallback(() => {
    if (layoutHoverTimerRef.current !== null) {
      window.clearTimeout(layoutHoverTimerRef.current);
    }
    layoutHoverTimerRef.current = window.setTimeout(() => {
      setLayoutPopoverOpen(false);
      layoutHoverTimerRef.current = null;
    }, 160);
  }, []);

  useEffect(() => {
    return () => {
      if (layoutHoverTimerRef.current !== null) {
        window.clearTimeout(layoutHoverTimerRef.current);
      }
    };
  }, []);

  // Re-clamp floating rect and dock width on viewport resize
  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewportSize({ vw, vh });
      const cur = windowPrefsRef.current;
      const nextDockW = clampDockWidth(cur.dockWidth, vw);
      const nextRect = clampFloatingRect(cur.floatingRect, vw, vh);
      if (
        nextDockW !== cur.dockWidth ||
        nextRect.x !== cur.floatingRect.x ||
        nextRect.y !== cur.floatingRect.y ||
        nextRect.width !== cur.floatingRect.width ||
        nextRect.height !== cur.floatingRect.height
      ) {
        onChangeWindowPrefsRef.current({
          ...cur,
          dockWidth: nextDockW,
          floatingRect: nextRect,
        });
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Desktop keyboard shortcut: Alt + Shift + Arrows to snap/move Quick Notes (no collision with Alt+Arrows task windows)
  useEffect(() => {
    if (!open || isMobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      let direction: QuickNotesSnapDirection | null = null;
      if (e.code === 'ArrowLeft') direction = 'left';
      else if (e.code === 'ArrowRight') direction = 'right';
      else if (e.code === 'ArrowUp') direction = 'up';
      else if (e.code === 'ArrowDown') direction = 'down';
      if (!direction) return;
      e.preventDefault();
      e.stopPropagation();
      onChangeWindowPrefsRef.current(
        resolveQuickNotesArrowShortcut(windowPrefsRef.current, direction)
      );
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [open, isMobile]);

  // Smooth pointer drag & resize handlers (docked split width + floating drag & 8-edge resize)
  useEffect(() => {
    const restoreSelection = () => {
      if (typeof document !== 'undefined') {
        document.body.style.userSelect = '';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const dockResize = dockResizeRef.current;
      if (dockResize && e.pointerId === dockResize.pointerId) {
        const dx = e.clientX - dockResize.startX;
        const rawWidth =
          dockResize.side === 'right'
            ? dockResize.startWidth - dx
            : dockResize.startWidth + dx;
        const nextWidth = clampDockWidth(rawWidth, window.innerWidth);
        onChangeWindowPrefsRef.current({
          ...windowPrefsRef.current,
          dockWidth: nextWidth,
        });
        return;
      }

      const drag = floatDragRef.current;
      if (drag && e.pointerId === drag.pointerId) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        const nextRect = clampFloatingRect(
          {
            ...drag.originRect,
            x: drag.originRect.x + dx,
            y: drag.originRect.y + dy,
          },
          window.innerWidth,
          window.innerHeight
        );
        onChangeWindowPrefsRef.current({
          ...windowPrefsRef.current,
          mode: 'floating',
          snapMode: 'floating',
          floatingRect: nextRect,
        });
        return;
      }

      const fResize = floatResizeRef.current;
      if (fResize && e.pointerId === fResize.pointerId) {
        const dx = e.clientX - fResize.startX;
        const dy = e.clientY - fResize.startY;
        const o = fResize.originRect;
        let nextX = o.x;
        let nextY = o.y;
        let nextW = o.width;
        let nextH = o.height;

        if (fResize.edge.includes('e')) nextW = o.width + dx;
        if (fResize.edge.includes('s')) nextH = o.height + dy;
        if (fResize.edge.includes('w')) {
          nextW = o.width - dx;
          nextX = o.x + dx;
        }
        if (fResize.edge.includes('n')) {
          nextH = o.height - dy;
          nextY = o.y + dy;
        }

        const clamped = clampFloatingRect(
          { x: nextX, y: nextY, width: nextW, height: nextH },
          window.innerWidth,
          window.innerHeight
        );
        // Keep opposite edge pinned when clamping hits minimum size on w/n edges
        if (fResize.edge.includes('w') && clamped.width !== Math.round(nextW)) {
          clamped.x = o.x + (o.width - clamped.width);
        }
        if (fResize.edge.includes('n') && clamped.height !== Math.round(nextH)) {
          clamped.y = o.y + (o.height - clamped.height);
        }
        onChangeWindowPrefsRef.current({
          ...windowPrefsRef.current,
          mode: 'floating',
          snapMode: 'floating',
          floatingRect: clamped,
        });
      }
    };

    const endInteraction = (e: PointerEvent) => {
      if (dockResizeRef.current && e.pointerId === dockResizeRef.current.pointerId) {
        dockResizeRef.current = null;
        onResizingChangeRef.current?.(false);
        restoreSelection();
      }
      if (floatDragRef.current && e.pointerId === floatDragRef.current.pointerId) {
        floatDragRef.current = null;
        restoreSelection();
      }
      if (floatResizeRef.current && e.pointerId === floatResizeRef.current.pointerId) {
        floatResizeRef.current = null;
        restoreSelection();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endInteraction);
    window.addEventListener('pointercancel', endInteraction);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endInteraction);
      window.removeEventListener('pointercancel', endInteraction);
      onResizingChangeRef.current?.(false);
      restoreSelection();
    };
  }, []);

  const handleSetWindowMode = (mode: QuickNotesWindowMode) => {
    const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    onChangeWindowPrefs({
      ...windowPrefs,
      mode,
      ...(mode === 'floating' ? { snapMode: 'floating' as QuickNotesSnapMode } : {}),
      dockWidth: clampDockWidth(windowPrefs.dockWidth, vw),
      floatingRect: clampFloatingRect(windowPrefs.floatingRect, vw, vh),
    });
    setLayoutPopoverOpen(false);
  };

  const handleSetFloatingSnap = (snapMode: QuickNotesSnapMode) => {
    const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    onChangeWindowPrefs({
      ...windowPrefs,
      mode: 'floating',
      snapMode,
      floatingRect: clampFloatingRect(windowPrefs.floatingRect, vw, vh),
    });
    setLayoutPopoverOpen(false);
  };

  const handleResetWindowSize = () => {
    const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    if (windowPrefs.mode === 'floating') {
      onChangeWindowPrefs({
        ...windowPrefs,
        snapMode: 'floating',
        floatingRect: computeDefaultFloatingRect(vw, vh),
      });
    } else {
      onChangeWindowPrefs({
        ...windowPrefs,
        dockWidth: clampDockWidth(QUICK_NOTES_DOCK_DEFAULT_W, vw),
      });
    }
    setLayoutPopoverOpen(false);
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile || windowPrefs.mode !== 'floating') return;
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-no-drag="true"]')) return;
    e.preventDefault();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let originRect = windowPrefs.floatingRect;
    if (windowPrefs.snapMode !== 'floating') {
      const restored = clampFloatingRect(windowPrefs.floatingRect, vw, vh);
      originRect = clampFloatingRect(
        {
          ...restored,
          x: Math.round(e.clientX - restored.width / 2),
          y: Math.max(12, e.clientY - 20),
        },
        vw,
        vh
      );
      onChangeWindowPrefs({
        ...windowPrefs,
        mode: 'floating',
        snapMode: 'floating',
        floatingRect: originRect,
      });
    }
    floatDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originRect,
    };
    document.body.style.userSelect = 'none';
  };

  const updateActiveBadge = useCallback(
    (rows: QuickNote[]) => {
      onActiveCountChange?.(rows.filter((n) => !n.isArchived && !isQuickNoteEmpty(n)).length);
    },
    [onActiveCountChange]
  );

  const loadDestinations = useCallback(async () => {
    try {
      const [wsRows, folderRows, projRows] = await Promise.all([
        db.workstreams.toArray(),
        db.workFolders.toArray(),
        db.projects.toArray(),
      ]);
      const activeWs = wsRows
        .filter((w) => !w.isArchived)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const activeFolders = folderRows.filter((f) => !f.isArchived);
      const activeProj = projRows.filter((p) => !p.isArchived && p.spaceId === 'work');
      setWorkstreams(activeWs);
      setFolders(activeFolders);
      setProjects(activeProj);
    } catch {
      // ignore read errors
    }

    if (userId && isSupabaseConfigured()) {
      try {
        const sharing = await fetchWorkSharingState();
        setSharedBundles(
          (sharing.sharedBundles ?? []).filter((b) => b.grant.permission === 'edit')
        );
      } catch {
        // Non-fatal when offline or sharing unavailable
      }
    } else {
      setSharedBundles([]);
    }
  }, [userId]);

  const refreshNotesFromDb = useCallback(async () => {
    const [all, imgCount] = await Promise.all([listQuickNotes(), countQuickNoteImages()]);
    setNotes(all);
    setTotalImageCount(imgCount);
    updateActiveBadge(all);
    return all;
  }, [updateActiveBadge]);

  const clearSaveTimer = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  };

  /**
   * Ensures a real Dexie record exists for the current draft (guarded against concurrent calls).
   */
  const ensurePersistedNoteId = useCallback(
    async (target: NoteDraft): Promise<string> => {
      if (target.id) return target.id;
      if (creatingPromiseRef.current) {
        const existing = await creatingPromiseRef.current;
        return existing.id;
      }
      const promise = createQuickNote({
        title: target.title,
        content: target.content,
        checklist: target.checklist,
        color: target.color,
        spaceId: target.spaceId ?? resolveFriendlySpaceFromPathname(currentPathname),
        isPinned: target.isPinned,
      });
      creatingPromiseRef.current = promise;
      try {
        const created = await promise;
        setDraft((prev) => (prev.id === null ? { ...prev, id: created.id } : prev));
        setNotes((prev) => {
          const next = [created, ...prev.filter((n) => n.id !== created.id)];
          updateActiveBadge(next);
          return next;
        });
        return created.id;
      } finally {
        creatingPromiseRef.current = null;
      }
    },
    [currentPathname, updateActiveBadge]
  );

  /**
   * Immediately flushes current draft to Dexie (or deletes it if it was persisted and emptied).
   */
  const flushDraft = useCallback(
    async (target?: NoteDraft) => {
      clearSaveTimer();
      const d = target ?? draftRef.current;

      if (creatingPromiseRef.current) {
        await creatingPromiseRef.current;
      }

      const empty = isQuickNoteEmpty(d);
      if (empty) {
        if (d.id) {
          await deleteQuickNote(d.id);
          await refreshNotesFromDb();
        }
        return;
      }

      if (!d.id) {
        await ensurePersistedNoteId(d);
        await refreshNotesFromDb();
        return;
      }

      const updated = await updateQuickNote(d.id, {
        title: d.title,
        content: d.content,
        checklist: d.checklist,
        color: d.color,
        isPinned: d.isPinned,
        isArchived: d.isArchived,
        ...(d.spaceId ? { spaceId: d.spaceId } : {}),
      });
      if (updated) {
        setNotes((prev) => {
          const next = prev.some((n) => n.id === updated.id)
            ? prev.map((n) => (n.id === updated.id ? updated : n))
            : [updated, ...prev];
          updateActiveBadge(next);
          return next;
        });
      }
    },
    [ensurePersistedNoteId, refreshNotesFromDb, updateActiveBadge]
  );

  const scheduleDraftSave = useCallback(
    (nextDraft: NoteDraft) => {
      clearSaveTimer();
      if (nextDraft.id === null && isQuickNoteEmpty(nextDraft)) {
        // Strictly Draft-First: never write blank drafts to Dexie
        return;
      }
      saveTimerRef.current = window.setTimeout(() => {
        void flushDraft(nextDraft);
      }, 220);
    },
    [flushDraft]
  );

  const applyDraftPatch = useCallback(
    (patch: Partial<NoteDraft>) => {
      setDraft((prev) => {
        const next: NoteDraft = { ...prev, ...patch };
        scheduleDraftSave(next);
        return next;
      });
    },
    [scheduleDraftSave]
  );

  // Open lifecycle: prune empty leftovers, load destinations, open directly into latest active note or fresh blank draft
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      setViewMode('editor');
      setSelectedText('');
      setIncludeImagesOnSelection(false);
      void (async () => {
        await pruneEmptyQuickNotes();
        await loadDestinations();
        const all = await refreshNotesFromDb();
        const latestActive = filterAndSortQuickNotes(all, { tab: 'active', lang: language })[0];
        if (latestActive) {
          setDraft(noteToDraft(latestActive));
        } else {
          setDraft(makeBlankDraft(currentPathname));
        }
      })();
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      void flushDraft();
    }
  }, [open, currentPathname, language, loadDestinations, refreshNotesFromDb, flushDraft]);

  // Live refresh after cloud sync or background image hydration
  useEffect(() => {
    const handleSyncPulled = () => {
      void refreshNotesFromDb().then((all) => {
        const cur = draftRef.current;
        if (!cur.id || saveTimerRef.current !== null) return;
        const fresh = all.find((n) => n.id === cur.id);
        if (!fresh) {
          setDraft(makeBlankDraft(currentPathname));
          return;
        }
        const changed =
          fresh.title !== cur.title ||
          fresh.content !== cur.content ||
          fresh.color !== cur.color ||
          fresh.isPinned !== cur.isPinned ||
          fresh.isArchived !== cur.isArchived ||
          fresh.imageIds.join(',') !== cur.imageIds.join(',');
        if (changed) {
          setDraft(noteToDraft(fresh));
        }
      });
    };
    const handleImagesHydrated = () => {
      setHydrationVersion((v) => v + 1);
      void refreshNotesFromDb();
    };
    window.addEventListener('lifeos:sync-pulled', handleSyncPulled);
    window.addEventListener('lifeos:quick-notes-images-hydrated', handleImagesHydrated);
    return () => {
      window.removeEventListener('lifeos:sync-pulled', handleSyncPulled);
      window.removeEventListener('lifeos:quick-notes-images-hydrated', handleImagesHydrated);
    };
  }, [currentPathname, refreshNotesFromDb]);

  // Flush pending draft on unmount
  useEffect(() => {
    return () => {
      clearSaveTimer();
    };
  }, []);

  // Synchronize Object URLs for referenced images and strictly revoke unused ones
  const allReferencedImageIdsKey = useMemo(() => {
    const ids = new Set<string>(draft.imageIds);
    for (const n of notes) {
      for (const id of n.imageIds) ids.add(id);
    }
    return [...ids].sort().join(',');
  }, [notes, draft.imageIds]);

  const notesRef = useRef(notes);
  notesRef.current = notes;

  useEffect(() => {
    if (!open) return;
    const neededIds = allReferencedImageIdsKey
      ? allReferencedImageIdsKey.split(',').filter(Boolean)
      : [];
    let cancelled = false;

    void getQuickNoteImagesByIds(neededIds).then((records) => {
      if (cancelled) return;
      const nextRecords: Record<string, QuickNoteImageRecord> = {};
      const nextUrls: Record<string, string> = {};
      const prevUrls = activeUrlsRef.current;

      for (const rec of records) {
        nextRecords[rec.id] = rec;
        nextUrls[rec.id] = prevUrls[rec.id] ?? URL.createObjectURL(rec.blob);
      }

      for (const [oldId, oldUrl] of Object.entries(prevUrls)) {
        if (!nextUrls[oldId]) {
          URL.revokeObjectURL(oldUrl);
        }
      }

      activeUrlsRef.current = nextUrls;
      setImageRecordsById(nextRecords);
      setImageUrls(nextUrls);

      if (isSupabaseConfigured()) {
        const foundIds = new Set(records.map((r) => r.id));
        const hasRemoteMissing = neededIds.some(
          (id) =>
            !foundIds.has(id) &&
            notesRef.current.some((n) =>
              n.images?.some((m) => m.id === id && Boolean(m.storagePath?.trim()))
            )
        );
        if (hasRemoteMissing) {
          void hydrateMissingQuickNoteImages(db);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, allReferencedImageIdsKey, hydrationVersion]);

  useEffect(() => {
    return () => {
      for (const url of Object.values(activeUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      activeUrlsRef.current = {};
    };
  }, []);

  const handleClose = async () => {
    await flushDraft();
    onClose();
  };

  const handleStartNewSheet = async () => {
    await flushDraft();
    setSelectedText('');
    setIncludeImagesOnSelection(false);
    setDraft(makeBlankDraft(currentPathname));
    setViewMode('editor');
    requestAnimationFrame(() => editorTextareaRef.current?.focus());
  };

  const handleOpenNote = async (note: QuickNote) => {
    if (draftRef.current.id !== note.id) {
      await flushDraft();
    }
    setSelectedText('');
    setIncludeImagesOnSelection(false);
    setDraft(noteToDraft(note));
    setViewMode('editor');
  };

  const handleToggleListView = async () => {
    if (viewMode === 'editor') {
      await flushDraft();
      await refreshNotesFromDb();
      setViewMode('list');
    } else {
      setViewMode('editor');
    }
  };

  const handleEditorSelectionChange = useCallback(() => {
    const el = editorTextareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) {
      const slice = el.value.slice(start, end).trim();
      setSelectedText(slice);
    } else {
      setSelectedText('');
    }
  }, []);

  const handleChangeDest = (nextVal: string) => {
    setDestValue(nextVal);
    writePref(PREF_LAST_DEST_KEY, nextVal);
  };

  const handleToggleDaily = () => {
    setAddToDailyPlan((prev) => {
      const next = !prev;
      writePref(PREF_ADD_DAILY_KEY, next ? '1' : '0');
      return next;
    });
  };

  const handleChangeAfterConvert = (mode: AfterConvertMode) => {
    setAfterConvert(mode);
    writePref(PREF_AFTER_CONVERT_KEY, mode);
  };

  const destinationOptions = useMemo<WorkCompactSelectOption[]>(() => {
    const opts: WorkCompactSelectOption[] = [];
    if (workEnabled) {
      opts.push({
        value: 'work::',
        label: ar ? 'العمل (بدون قائمة)' : 'Work (No List)',
        icon: <Briefcase className="size-3.5 text-sky-500" />,
        group: ar ? 'العمل' : 'Work',
      });
      const wsMap = new Map(workstreams.map((w) => [w.id, w]));
      const folderMap = new Map(folders.map((f) => [f.id, f]));
      for (const ws of workstreams) {
        opts.push({
          value: encodeQuickNoteDest({ spaceId: 'work', workstreamId: ws.id }),
          label: ws.name,
          color: ws.color,
          group: ar ? 'مساحات العمل' : 'Work Spaces',
        });
      }
      for (const proj of projects) {
        const ws = proj.workstreamId ? wsMap.get(proj.workstreamId) : undefined;
        const fld = proj.folderId ? folderMap.get(proj.folderId) : undefined;
        const sublabel = [ws?.name, fld?.name].filter(Boolean).join(' › ') || undefined;
        opts.push({
          value: encodeQuickNoteDest({
            spaceId: 'work',
            workstreamId: proj.workstreamId,
            projectId: proj.id,
          }),
          label: proj.title,
          sublabel,
          color: proj.color || ws?.color || '#5e6ad2',
          group: ar ? 'قوائم ومشاريع' : 'Lists & Projects',
        });
      }

      // Deduplicated editable shared Work Spaces & Lists
      const seenShared = new Set<string>();
      const sharedGroupLabel = ar ? 'مشتركة معي (تعديل)' : 'Shared with me (Edit)';
      for (const bundle of sharedBundles) {
        const ownerId = bundle.grant.invitedByUserId;
        const ownerName = bundle.ownerName?.trim() || (ar ? 'شريك' : 'Partner');
        const bWsMap = new Map(bundle.workstreams.map((w) => [w.id, w]));
        const bFolderMap = new Map(bundle.folders.map((f) => [f.id, f]));

        for (const ws of bundle.workstreams) {
          if (ws.isArchived) continue;
          const key = `ws:${ownerId}:${ws.id}`;
          if (seenShared.has(key)) continue;
          seenShared.add(key);
          opts.push({
            value: encodeQuickNoteDest({
              spaceId: 'work',
              sharedOwnerId: ownerId,
              workstreamId: ws.id,
            }),
            label: `${ownerName} · ${ws.name}`,
            sublabel: ar ? 'مساحة مشتركة' : 'Shared Space',
            icon: <Users className="size-3.5 text-violet-500" />,
            group: sharedGroupLabel,
          });
        }

        for (const proj of bundle.projects) {
          if (proj.isArchived) continue;
          const key = `proj:${ownerId}:${proj.id}`;
          if (seenShared.has(key)) continue;
          seenShared.add(key);
          const ws = proj.workstreamId ? bWsMap.get(proj.workstreamId) : undefined;
          const fld = proj.folderId ? bFolderMap.get(proj.folderId) : undefined;
          const loc = [ws?.name, fld?.name].filter(Boolean).join(' › ');
          opts.push({
            value: encodeQuickNoteDest({
              spaceId: 'work',
              sharedOwnerId: ownerId,
              workstreamId: proj.workstreamId,
              projectId: proj.id,
            }),
            label: `${ownerName} · ${proj.title}`,
            sublabel: loc || (ar ? 'قائمة مشتركة' : 'Shared List'),
            icon: <Users className="size-3.5 text-violet-500" />,
            group: sharedGroupLabel,
          });
        }
      }
    }
    if (homeEnabled) {
      opts.push({
        value: 'home::',
        label: ar ? 'مساحة المنزل' : 'Home Space',
        icon: <Home className="size-3.5 text-amber-500" />,
        group: ar ? 'أخرى' : 'Other',
      });
    }
    return opts;
  }, [workEnabled, homeEnabled, workstreams, folders, projects, sharedBundles, ar]);

  const effectiveDestValue = useMemo(() => {
    if (destinationOptions.some((o) => o.value === destValue)) return destValue;
    return destinationOptions[0]?.value ?? (workEnabled ? 'work::' : 'home::');
  }, [destinationOptions, destValue, workEnabled]);

  const effectiveDest = useMemo(
    () => decodeQuickNoteDest(effectiveDestValue),
    [effectiveDestValue]
  );

  // Image handling (paste, drop, upload, delete)
  const handleAddFiles = async (fileList: File[]) => {
    const imageFiles = fileList.filter((f) => isImageMimeType(f.type));
    if (imageFiles.length === 0) return;

    setUploadingImages(true);
    let added = 0;
    let lastError: string | null = null;
    try {
      const targetNoteId = await ensurePersistedNoteId(draftRef.current);
      const nextImageIds = [...draftRef.current.imageIds];
      for (const file of imageFiles) {
        try {
          const rec = await addQuickNoteImage(targetNoteId, file, file.name);
          if (!nextImageIds.includes(rec.id)) nextImageIds.push(rec.id);
          added += 1;
        } catch (err) {
          lastError =
            err instanceof Error ? err.message : ar ? 'تعذر حفظ الصورة' : 'Could not save image';
          break;
        }
      }
      setDraft((prev) => ({ ...prev, id: targetNoteId, imageIds: nextImageIds }));
      await refreshNotesFromDb();
      if (added > 0) {
        appFeedback.success(ar ? `تمت إضافة ${added} صورة` : `Added ${added} image(s)`);
      }
      if (lastError) appFeedback.error(lastError);
    } finally {
      setUploadingImages(false);
    }
  };

  const handlePasteInEditor = (e: React.ClipboardEvent<HTMLElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.kind === 'file' && isImageMimeType(item.type)) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleAddFiles(imageFiles);
    }
  };

  const handleDropInEditor = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length > 0) {
      void handleAddFiles(files);
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    const noteId = draftRef.current.id;
    if (!noteId) return;
    await deleteQuickNoteImage(noteId, imageId);
    setDraft((prev) => ({
      ...prev,
      imageIds: prev.imageIds.filter((id) => id !== imageId),
    }));
    if (previewImageId === imageId) setPreviewImageId(null);
    await refreshNotesFromDb();
    appFeedback.success(ar ? 'تم حذف الصورة وتحرير المساحة' : 'Image deleted');
  };

  // One-click copy plain text
  const handleCopyPlain = async (target?: QuickNote) => {
    const source = target ?? draftToQuickNote(draftRef.current);
    const text = formatQuickNotePlain(source);
    if (!text) {
      appFeedback.error(ar ? 'الورقة فارغة' : 'Note is empty');
      return;
    }
    const ok = await copyTextToClipboard(text);
    if (ok) appFeedback.success(ar ? 'تم نسخ النص بنجاح' : 'Copied cleanly');
    else appFeedback.error(ar ? 'تعذر النسخ' : 'Copy failed');
  };

  const handleCopyMarkdown = async (target?: QuickNote) => {
    const source = target ?? draftToQuickNote(draftRef.current);
    const md = formatQuickNoteMarkdown(source, { lang: language });
    if (!md) {
      appFeedback.error(ar ? 'الورقة فارغة' : 'Note is empty');
      return;
    }
    const ok = await copyTextToClipboard(md);
    if (ok) appFeedback.success(ar ? 'تم النسخ بصيغة Markdown / AI' : 'Copied as Markdown / AI');
    else appFeedback.error(ar ? 'تعذر النسخ' : 'Copy failed');
  };

  // One-click Save as Task (or Selection as Task)
  const handleSaveAsTask = async () => {
    if (savingTask) return;
    const current = draftRef.current;
    const hasSelection = selectedText.trim().length > 0;

    if (!hasSelection && isQuickNoteEmpty(current)) {
      appFeedback.error(ar ? 'اكتب فكرة أو الصق صورة أولاً' : 'Write something first');
      editorTextareaRef.current?.focus();
      return;
    }

    setSavingTask(true);
    try {
      const daily = effectiveDest.spaceId === 'work' && addToDailyPlan;
      const sharedTarget = effectiveDest.sharedOwnerId
        ? {
            ownerId: effectiveDest.sharedOwnerId,
            workstreamId: effectiveDest.workstreamId,
            projectId: effectiveDest.projectId,
          }
        : undefined;

      if (hasSelection) {
        const res = await convertSelectionToTask({
          note: draftToQuickNote(current),
          selectedText,
          includeImages: includeImagesOnSelection,
          spaceId: effectiveDest.spaceId,
          workstreamId: effectiveDest.workstreamId,
          projectId: effectiveDest.projectId,
          sharedTarget,
          addToDailyPlan: daily,
          ownerUserId: userId,
        });
        setSelectedText('');
        if (res.skippedAttachmentCount > 0) {
          appFeedback.success(
            ar
              ? `تم حفظ المحدد كمهمة (تعذر رفع ${res.skippedAttachmentCount} صورة بدون تسجيل دخول)`
              : `Selection saved as task (${res.skippedAttachmentCount} image(s) skipped)`
          );
        } else {
          appFeedback.success(
            daily
              ? ar
                ? 'تم حفظ النص المحدد كمهمة وإضافته لقائمة اليوم'
                : "Selection saved as task & added to Today's List"
              : ar
              ? 'تم حفظ النص المحدد كمهمة'
              : 'Selection saved as task'
          );
        }
        return;
      }

      // Whole-note conversion: persist first so images/content exist in Dexie
      await flushDraft(current);
      const persistedId = draftRef.current.id;
      const freshNote = persistedId
        ? notes.find((n) => n.id === persistedId) ?? draftToQuickNote({ ...current, id: persistedId })
        : draftToQuickNote(current);

      const res = await convertQuickNoteToTask({
        note: freshNote,
        spaceId: effectiveDest.spaceId,
        workstreamId: effectiveDest.workstreamId,
        projectId: effectiveDest.projectId,
        sharedTarget,
        addToDailyPlan: daily,
        afterConvert,
        ownerUserId: userId,
      });

      await refreshNotesFromDb();
      if (afterConvert !== 'keep') {
        setDraft(makeBlankDraft(currentPathname));
      }

      if (res.skippedAttachmentCount > 0) {
        appFeedback.success(
          ar
            ? `تم إنشاء المهمة، وتخطي ${res.skippedAttachmentCount} صورة (سجّل الدخول لرفع المرفقات)`
            : `Task created (${res.skippedAttachmentCount} image(s) skipped)`
        );
      } else {
        appFeedback.success(
          daily
            ? ar
              ? 'تم حفظ الورقة كمهمة وإضافتها لقائمة اليوم'
              : "Saved as task & added to Today's List"
            : ar
            ? 'تم حفظ الورقة كمهمة بنجاح'
            : 'Saved as task'
        );
      }
    } catch (err) {
      appFeedback.error(
        err instanceof Error
          ? err.message
          : ar
          ? 'تعذر حفظ المهمة'
          : 'Could not save task'
      );
    } finally {
      setSavingTask(false);
    }
  };

  // Batch convert each bullet/line into its own task
  const handleBatchConvertLines = async () => {
    if (savingTask) return;
    const current = draftRef.current;
    const hasSelection = selectedText.trim().length > 0;
    const sourceText = hasSelection ? selectedText : current.content;
    const actionableCount = extractActionableLinesFromText(sourceText).length;
    if (actionableCount === 0) {
      appFeedback.error(
        ar ? 'لا توجد نقاط أو أسطر لتحويلها لمهام' : 'No bullets or lines found'
      );
      return;
    }

    setSavingTask(true);
    try {
      const daily = effectiveDest.spaceId === 'work' && addToDailyPlan;
      if (!hasSelection && !isQuickNoteEmpty(current)) {
        await flushDraft(current);
      }
      const res = await convertLinesToTasksBatch({
        note: draftToQuickNote(draftRef.current),
        sourceText: hasSelection ? selectedText : undefined,
        spaceId: effectiveDest.spaceId,
        workstreamId: effectiveDest.workstreamId,
        projectId: effectiveDest.projectId,
        sharedTarget: effectiveDest.sharedOwnerId
          ? {
              ownerId: effectiveDest.sharedOwnerId,
              workstreamId: effectiveDest.workstreamId,
              projectId: effectiveDest.projectId,
            }
          : undefined,
        addToDailyPlan: daily,
        afterConvert: hasSelection ? 'keep' : afterConvert,
      });

      await refreshNotesFromDb();
      if (!hasSelection && afterConvert !== 'keep') {
        setDraft(makeBlankDraft(currentPathname));
      }
      setSelectedText('');
      appFeedback.success(
        daily
          ? ar
            ? `تم إنشاء ${res.count} مهام وإضافتها لقائمة اليوم`
            : `Created ${res.count} tasks & added to Today's List`
          : ar
          ? `تم إنشاء ${res.count} مهام بنجاح`
          : `Created ${res.count} tasks`
      );
    } catch (err) {
      appFeedback.error(
        err instanceof Error ? err.message : ar ? 'تعذر تحويل النقاط' : 'Could not convert lines'
      );
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteNoteConfirmed = async (note: QuickNote) => {
    await deleteQuickNote(note.id);
    if (draftRef.current.id === note.id) {
      setDraft(makeBlankDraft(currentPathname));
    }
    await refreshNotesFromDb();
    appFeedback.success(ar ? 'تم حذف الملاحظة وصورها' : 'Note and images deleted');
  };

  const handleEmptyArchiveConfirmed = async () => {
    const res = await emptyArchivedQuickNotes();
    setConfirmEmptyArchive(false);
    const remaining = await refreshNotesFromDb();
    if (draftRef.current.id && !remaining.some((n) => n.id === draftRef.current.id)) {
      setDraft(makeBlankDraft(currentPathname));
    }
    appFeedback.success(
      ar
        ? `تم تفريغ الأرشيف (${res.deletedNotes} ملاحظة، ${res.deletedImages} صورة)`
        : `Archive emptied (${res.deletedNotes} notes, ${res.deletedImages} images)`
    );
  };

  const activeNotesCount = useMemo(
    () => notes.filter((n) => !n.isArchived && !isQuickNoteEmpty(n)).length,
    [notes]
  );
  const archivedNotesCount = useMemo(
    () => notes.filter((n) => n.isArchived).length,
    [notes]
  );
  const visibleNotes = useMemo(
    () => filterAndSortQuickNotes(notes, { tab: listTab, query: searchQuery, lang: language }),
    [notes, listTab, searchQuery, language]
  );
  const pinnedNotes = useMemo(
    () => (listTab === 'active' ? visibleNotes.filter((n) => n.isPinned) : []),
    [visibleNotes, listTab]
  );
  const otherNotes = useMemo(
    () => (listTab === 'active' ? visibleNotes.filter((n) => !n.isPinned) : visibleNotes),
    [visibleNotes, listTab]
  );

  const activeColorMeta = getQuickNoteColorMeta(draft.color);
  const actionablePreviewCount = useMemo(
    () => extractActionableLinesFromText(selectedText.trim() || draft.content).length,
    [selectedText, draft.content]
  );
  const afterConvertLabel =
    afterConvert === 'archive'
      ? ar
        ? 'أرشفة الملاحظة'
        : 'Archive note'
      : afterConvert === 'delete'
      ? ar
        ? 'حذف وصورها'
        : 'Delete note'
      : ar
      ? 'إبقاء الملاحظة'
      : 'Keep note';

  const renderNoteListCard = (note: QuickNote) => {
    const colorMeta = getQuickNoteColorMeta(note.color);
    const isCurrent = draft.id === note.id;
    const firstLine =
      note.title.trim() ||
      note.content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 0) ||
      (note.imageIds.length > 0 ? (ar ? 'ملاحظة مصوّرة' : 'Image note') : ar ? 'ملاحظة' : 'Note');
    const bodyPreview = note.title.trim() ? note.content.trim() : '';

    return (
      <div
        key={note.id}
        onClick={() => void handleOpenNote(note)}
        className={cn(
          'group rounded-xl border p-2.5 space-y-1.5 cursor-pointer transition-all hover:shadow-sm',
          colorMeta.cardClass,
          isCurrent && 'ring-1 ring-[var(--cu-accent)] border-[var(--cu-accent)]'
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p dir="auto" className="m-0 text-xs font-extrabold text-text-primary leading-snug line-clamp-1 flex-1 min-w-0">
            {firstLine}
          </p>
          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {!note.isArchived && (
              <button
                type="button"
                onClick={() => {
                  void updateQuickNote(note.id, { isPinned: !note.isPinned }).then(() =>
                    refreshNotesFromDb()
                  );
                }}
                aria-label={note.isPinned ? (ar ? 'إلغاء التثبيت' : 'Unpin') : ar ? 'تثبيت' : 'Pin'}
                className={cn(
                  'size-6 rounded flex items-center justify-center cursor-pointer',
                  note.isPinned
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12'
                    : 'text-text-muted hover:text-text-primary hover:bg-bg-subtle'
                )}
              >
                <Pin className={cn('size-3', note.isPinned && 'fill-current')} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void updateQuickNote(note.id, {
                  isArchived: !note.isArchived,
                  isPinned: note.isArchived ? note.isPinned : false,
                }).then(() => refreshNotesFromDb());
              }}
              aria-label={note.isArchived ? (ar ? 'استعادة' : 'Restore') : ar ? 'أرشفة' : 'Archive'}
              className="size-6 rounded flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
            >
              {note.isArchived ? <ArchiveRestore className="size-3" /> : <Archive className="size-3" />}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteNote(note)}
              aria-label={ar ? 'حذف' : 'Delete'}
              className="size-6 rounded flex items-center justify-center text-text-muted hover:text-danger-text hover:bg-danger-soft cursor-pointer"
            >
              <Trash2 className="size-3" />
            </button>
          </div>
        </div>

        {bodyPreview && (
          <p dir="auto" className="m-0 text-[11.5px] text-text-secondary line-clamp-2 whitespace-pre-wrap leading-snug">
            {bodyPreview}
          </p>
        )}

        <div className="flex items-center gap-2 text-[10px] text-text-muted">
          {note.imageIds.length > 0 && (
            <span className="inline-flex items-center gap-0.5 font-mono">
              <ImageIcon className="size-2.5" />
              {note.imageIds.length}
            </span>
          )}
          <span>{new Date(note.updatedAt).toLocaleDateString(ar ? 'ar-EG' : 'en-US')}</span>
        </div>
      </div>
    );
  };

  const panelBody = (
    <div dir={dir} className="flex flex-col h-full min-h-0 bg-bg-surface text-text-primary">
      {/* Compact Header (draggable in Floating mode) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className={cn(
          'px-3 py-2 border-b border-border-default flex items-center justify-between gap-1.5 shrink-0 bg-bg-surface-elevated',
          !isMobile && windowPrefs.mode === 'floating' && 'cursor-grab active:cursor-grabbing select-none'
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="size-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <StickyNote className="size-3.5" />
          </span>
          <button
            type="button"
            onClick={() => void handleToggleListView()}
            className={cn(
              'min-h-7 px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0',
              viewMode === 'list'
                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
            )}
            title={ar ? 'عرض كل الملاحظات والأرشيف' : 'Switch notes / Archive'}
          >
            <Layers className="size-3" />
            <span>
              {ar ? `الملاحظات (${activeNotesCount})` : `Notes (${activeNotesCount})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleStartNewSheet()}
            aria-label={ar ? 'ورقة جديدة' : 'New blank sheet'}
            title={ar ? 'ورقة جديدة (مسودة فورية)' : 'New blank sheet'}
            className="size-7 rounded-lg border border-border-default bg-bg-canvas hover:bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer shrink-0"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            title={ar ? 'الصور المحفوظة محلياً' : 'Local image quota'}
            className={cn(
              'px-1.5 py-0.5 rounded-full border text-[10px] font-mono font-bold tabular-nums inline-flex items-center gap-0.5',
              totalImageCount >= MAX_QUICK_NOTE_IMAGES
                ? 'border-danger-border bg-danger-soft text-danger-text'
                : 'border-border-default bg-bg-subtle text-text-muted'
            )}
          >
            <ImageIcon className="size-2.5" />
            <span>{totalImageCount}/{MAX_QUICK_NOTE_IMAGES}</span>
          </span>
          {!isMobile && (
            <Popover open={layoutPopoverOpen} onOpenChange={setLayoutPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  onMouseEnter={openLayoutPopoverOnHover}
                  onMouseLeave={scheduleLayoutPopoverClose}
                  aria-label={ar ? 'وضع وتقسيم النافذة' : 'Window layout'}
                  title={ar ? 'وضع وتقسيم النافذة' : 'Window layout'}
                  className="size-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
                >
                  <LayoutPanelLeft className="size-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={6}
                dir={dir}
                onMouseEnter={openLayoutPopoverOnHover}
                onMouseLeave={scheduleLayoutPopoverClose}
                className="w-64 p-2 rounded-xl shadow-xl space-y-2.5 z-[140]"
              >
                {/* Section 1: Split / Docked */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-text-secondary">
                      {ar ? 'تقسيم الشاشة (Split)' : 'Split screen (Docked)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5" dir="ltr">
                    {(
                      [
                        {
                          mode: 'dock-left' as QuickNotesWindowMode,
                          label: ar ? 'تقسيم شمال' : 'Split Left',
                          box: 'inset-y-0 left-0 w-2/5',
                        },
                        {
                          mode: 'dock-right' as QuickNotesWindowMode,
                          label: ar ? 'تقسيم يمين' : 'Split Right',
                          box: 'inset-y-0 right-0 w-2/5',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = windowPrefs.mode === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => handleSetWindowMode(opt.mode)}
                          className={cn(
                            'p-1.5 rounded-lg border flex flex-col items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors',
                            active
                              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'border-border-default bg-bg-canvas hover:bg-bg-subtle text-text-secondary'
                          )}
                        >
                          <span className="relative w-9 h-5 rounded-[3px] border border-current/45 overflow-hidden block">
                            <span className={cn('absolute bg-current/70', opt.box)} />
                          </span>
                          <span className="leading-tight text-center">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Floating Window Snap Grid */}
                <div className="space-y-1.5 pt-2 border-t border-border-subtle">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-text-secondary">
                      {ar ? 'تثبيت النافذة الحرة' : 'Floating snap layouts'}
                    </span>
                    <button
                      type="button"
                      onClick={handleResetWindowSize}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--cu-accent)] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="size-2.5" />
                      <span>{ar ? 'استعادة' : 'Reset'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1" dir="ltr">
                    {(
                      [
                        { mode: 'left' as QuickNotesSnapMode, label: ar ? 'شمال ½' : 'Left ½', box: 'inset-y-0 left-0 w-1/2' },
                        { mode: 'maximized' as QuickNotesSnapMode, label: ar ? 'ملء الشاشة' : 'Full', box: 'inset-0' },
                        { mode: 'right' as QuickNotesSnapMode, label: ar ? 'يمين ½' : 'Right ½', box: 'inset-y-0 right-0 w-1/2' },
                        { mode: 'top-left' as QuickNotesSnapMode, label: ar ? 'فوق شمال' : 'Top L', box: 'top-0 left-0 w-1/2 h-1/2' },
                        { mode: 'top-right' as QuickNotesSnapMode, label: ar ? 'فوق يمين' : 'Top R', box: 'top-0 right-0 w-1/2 h-1/2' },
                        { mode: 'bottom-left' as QuickNotesSnapMode, label: ar ? 'تحت شمال' : 'Bot L', box: 'bottom-0 left-0 w-1/2 h-1/2' },
                      ] as const
                    ).map((opt) => {
                      const active = windowPrefs.mode === 'floating' && windowPrefs.snapMode === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => handleSetFloatingSnap(opt.mode)}
                          className={cn(
                            'p-1.5 rounded-md border flex flex-col items-center gap-1 text-[10px] font-semibold cursor-pointer transition-colors',
                            active
                              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'border-border-default bg-bg-canvas hover:bg-bg-subtle text-text-secondary'
                          )}
                        >
                          <span className="relative w-7 h-4 rounded-[3px] border border-current/40 overflow-hidden block">
                            <span className={cn('absolute bg-current/70', opt.box)} />
                          </span>
                          <span className="leading-tight text-center">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-1" dir="ltr">
                    <button
                      type="button"
                      onClick={() => handleSetFloatingSnap('bottom-right')}
                      className={cn(
                        'py-1 px-2 rounded-md border flex items-center justify-center gap-1.5 text-[10px] font-semibold cursor-pointer transition-colors',
                        windowPrefs.mode === 'floating' && windowPrefs.snapMode === 'bottom-right'
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-border-default bg-bg-canvas hover:bg-bg-subtle text-text-secondary'
                      )}
                    >
                      <span className="relative w-5 h-3.5 rounded-[2px] border border-current/40 overflow-hidden block shrink-0">
                        <span className="absolute bg-current/70 bottom-0 right-0 w-1/2 h-1/2" />
                      </span>
                      <span>{ar ? 'تحت يمين' : 'Bot R'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetFloatingSnap('floating')}
                      className={cn(
                        'py-1 px-2 rounded-md border flex items-center justify-center gap-1.5 text-[10px] font-semibold cursor-pointer transition-colors',
                        windowPrefs.mode === 'floating' && windowPrefs.snapMode === 'floating'
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-border-default bg-bg-canvas hover:bg-bg-subtle text-text-secondary'
                      )}
                    >
                      <span className="relative w-5 h-3.5 rounded-[2px] border border-current/40 overflow-hidden block shrink-0">
                        <span className="absolute bg-current/70 inset-1 rounded-[1px]" />
                      </span>
                      <span>{ar ? 'عائمة حرة' : 'Free'}</span>
                    </button>
                  </div>
                </div>

                <div className="text-[10px] text-text-muted text-center pt-1.5 border-t border-border-subtle">
                  {ar ? 'اختصار: Alt + Shift + الأسهم' : 'Shortcut: Alt + Shift + Arrows'}
                </div>
              </PopoverContent>
            </Popover>
          )}
          <button
            type="button"
            onClick={() => void handleClose()}
            aria-label={ar ? 'إغلاق المفكرة السريعة' : 'Close Quick Notes'}
            className="size-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {viewMode === 'list' ? (
        /* Switcher List View (only when user clicks الملاحظات) */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-border-subtle shrink-0">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setViewMode('editor')}
                className="min-h-7 px-2 rounded-md text-xs font-bold text-text-secondary hover:text-text-primary hover:bg-bg-subtle inline-flex items-center gap-1 cursor-pointer"
              >
                {dir === 'rtl' ? <ArrowRight className="size-3.5" /> : <ArrowLeft className="size-3.5" />}
                <span>{ar ? 'العودة للكتابة' : 'Back to editor'}</span>
              </button>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded border border-border-default bg-bg-subtle text-[9.5px] font-mono text-text-muted">
                Alt+N
              </kbd>
            </div>

            <div className="relative">
              <Search className="size-3.5 text-text-muted absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                dir="auto"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={ar ? 'ابحث في ملاحظاتك…' : 'Search notes…'}
                className="w-full min-h-9 ps-8 pe-7 rounded-lg border border-border-default bg-bg-canvas text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-[var(--cu-accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="size-6 rounded flex items-center justify-center text-text-muted hover:text-text-primary absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg border border-border-default bg-bg-subtle">
                <button
                  type="button"
                  onClick={() => setListTab('active')}
                  className={cn(
                    'min-h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer',
                    listTab === 'active' ? 'bg-bg-surface text-text-primary shadow-xs' : 'text-text-muted'
                  )}
                >
                  {ar ? `النشطة (${activeNotesCount})` : `Active (${activeNotesCount})`}
                </button>
                <button
                  type="button"
                  onClick={() => setListTab('archived')}
                  className={cn(
                    'min-h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer',
                    listTab === 'archived' ? 'bg-bg-surface text-text-primary shadow-xs' : 'text-text-muted'
                  )}
                >
                  {ar ? `الأرشيف (${archivedNotesCount})` : `Archive (${archivedNotesCount})`}
                </button>
              </div>
              {listTab === 'archived' && archivedNotesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyArchive(true)}
                  className="min-h-7 px-2 rounded-md border border-danger-border bg-danger-soft text-danger-text text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="size-3" />
                  <span>{ar ? 'تفريغ الأرشيف' : 'Empty'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
            {visibleNotes.length === 0 ? (
              <p className="m-0 py-10 text-center text-xs text-text-muted">
                {listTab === 'archived'
                  ? ar
                    ? 'الأرشيف فارغ'
                    : 'Archive is empty'
                  : ar
                  ? 'لا توجد ملاحظات محفوظة بعد'
                  : 'No saved notes yet'}
              </p>
            ) : (
              <>
                {pinnedNotes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 px-1 inline-flex items-center gap-1">
                      <Pin className="size-3 fill-current" />
                      <span>{ar ? 'مثبّتة' : 'Pinned'}</span>
                    </div>
                    {pinnedNotes.map(renderNoteListCard)}
                  </div>
                )}
                {otherNotes.length > 0 && (
                  <div className="space-y-1.5">
                    {pinnedNotes.length > 0 && (
                      <div className="text-[10px] font-bold text-text-muted px-1 pt-1">
                        {ar ? 'أخرى' : 'Others'}
                      </div>
                    )}
                    {otherNotes.map(renderNoteListCard)}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* Live Direct Notepad Editor View */
        <div
          className={cn('flex-1 min-h-0 flex flex-col overflow-hidden', activeColorMeta.cardClass)}
          onPaste={handlePasteInEditor}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingImage(true);
          }}
          onDragLeave={() => setIsDraggingImage(false)}
          onDrop={handleDropInEditor}
        >
          {/* Subtle utility row */}
          <div className="px-3 pt-2 pb-1 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[10.5px] font-medium text-text-muted truncate">
              {draft.id === null
                ? ar
                  ? 'مسودة جديدة — تُحفظ تلقائياً عند الكتابة'
                  : 'Draft — auto-saves when you type'
                : userId && isSupabaseConfigured()
                ? ar
                  ? 'محفوظة ومتزامنة تلقائياً'
                  : 'Auto-saved & synced'
                : ar
                ? 'محفوظة محلياً تلقائياً'
                : 'Auto-saved locally'}
            </span>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => applyDraftPatch({ isPinned: !draft.isPinned })}
                title={draft.isPinned ? (ar ? 'إلغاء التثبيت' : 'Unpin') : ar ? 'تثبيت' : 'Pin'}
                className={cn(
                  'size-7 rounded-md flex items-center justify-center cursor-pointer transition-colors',
                  draft.isPinned
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/15'
                    : 'text-text-muted hover:text-text-primary hover:bg-bg-subtle'
                )}
              >
                {draft.isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
              </button>

              <DropdownMenu dir={dir}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    title={ar ? 'لون الورقة' : 'Paper color'}
                    className="size-7 rounded-md flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
                  >
                    <Palette className="size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto p-2 z-[140]">
                  <div className="flex items-center gap-1.5">
                    {QUICK_NOTE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={ar ? c.labelAr : c.labelEn}
                        onClick={() => applyDraftPatch({ color: c.id as QuickNoteColor })}
                        className={cn(
                          'size-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110',
                          draft.color === c.id ? 'border-text-primary scale-110' : 'border-transparent'
                        )}
                        style={{ backgroundColor: c.swatch }}
                      />
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu dir={dir}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={ar ? 'خيارات إضافية' : 'More options'}
                    className="size-7 rounded-md flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
                  >
                    <MoreHorizontal className="size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 z-[140]">
                  <DropdownMenuItem onClick={() => void handleCopyMarkdown()}>
                    <FileCode2 className="size-3.5 me-2" />
                    <span>{ar ? 'نسخ منسّق (Markdown / AI)' : 'Copy Markdown / AI'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      updateQuickNotesBubblePrefs({ visible: true, isEdgeHidden: true });
                      appFeedback.success(
                        ar
                          ? 'تم إخفاء الأيقونة عند الحافة — اضغط اللسان الجانبي لإظهارها'
                          : 'Button tucked to edge — tap the edge tab to show it again'
                      );
                    }}
                  >
                    <PanelRightClose className="size-3.5 me-2" />
                    <span>{ar ? 'إخفاء الأيقونة عند الحافة' : 'Tuck button to edge'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      updateQuickNotesBubblePrefs({ visible: false });
                      appFeedback.success(
                        ar
                          ? 'تم إخفاء الأيقونة العائمة — يمكنك إظهارها من الإعدادات أو فتحها بـ Alt+N'
                          : 'Floating button hidden — restore in Settings or press Alt+N'
                      );
                    }}
                  >
                    <EyeOff className="size-3.5 me-2" />
                    <span>{ar ? 'إخفاء الأيقونة العائمة' : 'Hide floating button'}</span>
                  </DropdownMenuItem>
                  {draft.id && (
                    <>
                      <DropdownMenuItem
                        onClick={() => {
                          void updateQuickNote(draft.id!, {
                            isArchived: !draft.isArchived,
                            isPinned: draft.isArchived ? draft.isPinned : false,
                          }).then(async () => {
                            await refreshNotesFromDb();
                            setDraft(makeBlankDraft(currentPathname));
                          });
                        }}
                      >
                        {draft.isArchived ? (
                          <>
                            <ArchiveRestore className="size-3.5 me-2" />
                            <span>{ar ? 'استعادة من الأرشيف' : 'Restore'}</span>
                          </>
                        ) : (
                          <>
                            <Archive className="size-3.5 me-2" />
                            <span>{ar ? 'أرشفة الورقة' : 'Archive sheet'}</span>
                          </>
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-danger-text focus:text-danger-text"
                        onClick={() => setConfirmDeleteNote(draftToQuickNote(draft))}
                      >
                        <Trash2 className="size-3.5 me-2" />
                        <span>{ar ? 'حذف الورقة وصورها' : 'Delete sheet'}</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {isDraggingImage && (
            <div className="mx-3 mb-1.5 rounded-lg border-2 border-dashed border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] px-3 py-2 text-center text-xs font-bold text-[var(--cu-accent)]">
              {ar ? 'أفلت الصور هنا لإضافتها للورقة' : 'Drop images here to attach'}
            </div>
          )}

          {/* Framed Paper Area (Full flexible height) */}
          <div className="flex-1 min-h-0 flex flex-col px-3 pb-2 gap-2 overflow-hidden">
            <input
              type="text"
              dir="auto"
              value={draft.title}
              onChange={(e) => applyDraftPatch({ title: e.target.value })}
              placeholder={ar ? 'عنوان اختياري…' : 'Optional title…'}
              className="shrink-0 w-full rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] px-3 py-2 text-[13.5px] font-extrabold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] transition-colors"
            />

            <WorkSmartTextarea
              value={draft.content}
              onChange={(nextVal) => applyDraftPatch({ content: nextVal })}
              onSelect={handleEditorSelectionChange}
              onBlur={() => void flushDraft()}
              dir={dir}
              variant="bordered"
              showToolbar
              enableSlashMenu
              fillHeight
              textareaRef={editorTextareaRef}
              ariaLabel={ar ? 'محرر المفكرة السريعة' : 'Quick Notes editor'}
              placeholder={
                ar
                  ? 'اكتب أفكارك هنا… استخدم شريط التنسيق أو / أو الصق صورك بـ Ctrl+V'
                  : 'Write your thoughts… use the toolbar, /, or paste images (Ctrl+V)'
              }
              className="flex-1 min-h-0 rounded-lg shadow-xs"
              textareaClassName="text-[13px] leading-relaxed"
            />

            {/* Compact Image Strip under editor */}
            <div className="shrink-0 space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={uploadingImages || totalImageCount >= MAX_QUICK_NOTE_IMAGES}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-7 px-2 rounded-md border border-border-default bg-bg-canvas hover:bg-bg-subtle text-[11px] font-bold text-text-secondary inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Upload className="size-3" />
                  <span>
                    {uploadingImages
                      ? ar
                        ? 'جاري الضغط…'
                        : 'Compressing…'
                      : ar
                      ? 'إضافة صورة'
                      : 'Add image'}
                  </span>
                </button>
                <span className="text-[10px] text-text-muted">
                  {ar ? 'Ctrl+V للصق الصور مباشرة' : 'Ctrl+V to paste images'}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (files.length > 0) void handleAddFiles(files);
                  }}
                />
              </div>

              {draft.imageIds.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {draft.imageIds.map((imgId) => {
                    const rec = imageRecordsById[imgId];
                    const url = imageUrls[imgId];
                    return (
                      <div
                        key={imgId}
                        className="group/img relative w-[92px] h-[72px] rounded-lg border border-border-default bg-bg-subtle overflow-hidden shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewImageId(imgId)}
                          className="size-full block cursor-pointer"
                          title={rec ? `${rec.name} (${formatFileSize(rec.sizeBytes)})` : undefined}
                        >
                          {url ? (
                            <img src={url} alt={rec?.name || ''} className="size-full object-cover" />
                          ) : (
                            <ImageIcon className="size-4 text-text-muted mx-auto" />
                          )}
                        </button>
                        <div className="absolute inset-x-0 bottom-0 p-1 bg-slate-950/65 flex items-center justify-center gap-1 md:opacity-0 md:group-hover/img:opacity-100 focus-within:opacity-100 transition-opacity">
                          {rec && (
                            <>
                              <button
                                type="button"
                                title={ar ? 'نسخ الصورة' : 'Copy image'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void copyImageBlobToClipboard(rec).then((ok) => {
                                    if (ok) appFeedback.success(ar ? 'تم نسخ الصورة' : 'Image copied');
                                    else
                                      appFeedback.error(
                                        ar
                                          ? 'استخدم التحميل — المتصفح لا يدعم نسخ هذا النوع'
                                          : 'Use download instead'
                                      );
                                  });
                                }}
                                className="size-6 rounded bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                              >
                                <Copy className="size-3" />
                              </button>
                              <button
                                type="button"
                                title={ar ? 'تحميل الصورة' : 'Download'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  downloadImageRecord(rec);
                                }}
                                className="size-6 rounded bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                              >
                                <Download className="size-3" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            title={ar ? 'حذف الصورة' : 'Delete image'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteImage(imgId);
                            }}
                            className="size-6 rounded bg-rose-500/80 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* One-Click Bottom Action Bar (Zero Modal!) */}
          <div className="px-3 py-2.5 border-t border-border-default bg-bg-surface-elevated space-y-2 shrink-0">
            {/* Row 1: Destination Picker + Today toggle + Selection image toggle */}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <WorkCompactSelect
                  value={effectiveDestValue}
                  onChange={handleChangeDest}
                  options={destinationOptions}
                  variant="bordered"
                  dir={dir}
                  align="start"
                  menuWidth={290}
                  searchable
                  ariaLabel={ar ? 'وجهة حفظ المهمة' : 'Task destination'}
                  className="h-8 text-[11.5px]"
                />
              </div>

              {effectiveDest.spaceId === 'work' && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleToggleDaily}
                  aria-pressed={addToDailyPlan}
                  title={ar ? 'إضافة المهمة مباشرة لقائمة اليوم' : "Add directly to Today's List"}
                  className={cn(
                    'h-8 px-2 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors',
                    addToDailyPlan
                      ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                  )}
                >
                  <Sun className="size-3.5 shrink-0" />
                  <span>{ar ? 'لليوم' : 'Today'}</span>
                </button>
              )}

              {selectedText.length > 0 && draft.imageIds.length > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setIncludeImagesOnSelection((v) => !v)}
                  aria-pressed={includeImagesOnSelection}
                  className={cn(
                    'h-8 px-2 rounded-md border text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors',
                    includeImagesOnSelection
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[var(--cu-text-muted)]'
                  )}
                >
                  <ImageIcon className="size-3" />
                  <span>{draft.imageIds.length}</span>
                </button>
              )}
            </div>

            {/* Row 2: 1-Click Split Save Button + Quick Copy */}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0 flex items-stretch rounded-lg overflow-hidden shadow-xs">
                <button
                  type="button"
                  disabled={savingTask}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void handleSaveAsTask()}
                  className="flex-1 min-w-0 min-h-9 px-3 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 transition-colors"
                >
                  {savingTask ? (
                    <Loader2 className="size-3.5 animate-spin shrink-0" />
                  ) : (
                    <ListTodo className="size-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {selectedText.trim().length > 0
                      ? ar
                        ? '+ حفظ المحدد كمهمة'
                        : '+ Save Selection'
                      : ar
                      ? '+ حفظ كمهمة'
                      : '+ Save as Task'}
                  </span>
                </button>

                <DropdownMenu dir={dir}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      disabled={savingTask}
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label={ar ? 'خيارات تحويل إضافية' : 'More save options'}
                      className="w-8 min-h-9 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white border-s border-white/20 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-55"
                    >
                      <ChevronDown className="size-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60 z-[140]">
                    <DropdownMenuItem
                      disabled={actionablePreviewCount === 0}
                      onClick={() => void handleBatchConvertLines()}
                    >
                      <ListTodo className="size-3.5 me-2" />
                      <span>
                        {ar
                          ? `تحويل كل نقطة لمهمة مستقلة (${actionablePreviewCount})`
                          : `Each bullet → separate task (${actionablePreviewCount})`}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <div className="px-2 py-1 text-[10px] font-bold text-text-muted">
                      {ar ? `بعد حفظ الورقة كاملة: ${afterConvertLabel}` : `After full save: ${afterConvertLabel}`}
                    </div>
                    {(
                      [
                        { id: 'archive' as const, label: ar ? 'أرشفة الملاحظة' : 'Archive note' },
                        { id: 'keep' as const, label: ar ? 'إبقاء الملاحظة' : 'Keep note' },
                        { id: 'delete' as const, label: ar ? 'حذف الملاحظة وصورها' : 'Delete note & images' },
                      ] as const
                    ).map((opt) => (
                      <DropdownMenuItem
                        key={opt.id}
                        onClick={() => handleChangeAfterConvert(opt.id)}
                        className={cn(afterConvert === opt.id && 'font-extrabold text-[var(--cu-accent)]')}
                      >
                        <span className="me-2">{afterConvert === opt.id ? '●' : '○'}</span>
                        <span>{opt.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleCopyPlain()}
                title={ar ? 'نسخ النص النظيف جاهز لواتساب أو الإيميل' : 'Copy clean text'}
                className="min-h-9 px-3 rounded-lg border border-border-default bg-bg-canvas hover:bg-bg-subtle text-xs font-bold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                <Copy className="size-3.5" />
                <span>{ar ? 'نسخ' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox preview */}
      {previewImageId && imageUrls[previewImageId] && (
        <div
          className="fixed inset-0 z-[160] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImageId(null)}
        >
          <div
            className="relative max-w-3xl max-h-[85dvh] rounded-xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={imageUrls[previewImageId]}
              alt=""
              className="max-w-full max-h-[78dvh] object-contain block"
            />
            <div className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-900/95 text-white text-xs">
              <span className="truncate font-medium">
                {imageRecordsById[previewImageId]?.name ?? ''}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {imageRecordsById[previewImageId] && (
                  <button
                    type="button"
                    onClick={() => downloadImageRecord(imageRecordsById[previewImageId])}
                    className="min-h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    <span>{ar ? 'تحميل' : 'Download'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewImageId(null)}
                  className="size-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmOverlay
        open={Boolean(confirmDeleteNote)}
        dir={dir}
        destructive
        title={ar ? 'حذف الملاحظة نهائياً' : 'Delete note permanently'}
        description={
          ar
            ? 'سيتم حذف الملاحظة وجميع صورها المرفقة من الجهاز فوراً.'
            : 'This note and all attached local images will be deleted immediately.'
        }
        confirmLabel={ar ? 'حذف' : 'Delete'}
        cancelLabel={ar ? 'إلغاء' : 'Cancel'}
        onCancel={() => setConfirmDeleteNote(null)}
        onConfirm={() => {
          const target = confirmDeleteNote;
          setConfirmDeleteNote(null);
          if (target) void handleDeleteNoteConfirmed(target);
        }}
      />

      <ConfirmOverlay
        open={confirmEmptyArchive}
        dir={dir}
        destructive
        title={ar ? 'تفريغ الأرشيف بالكامل' : 'Empty Archive'}
        description={
          ar
            ? `سيتم حذف ${archivedNotesCount} ملاحظة مؤرشفة وجميع صورها من الجهاز فوراً.`
            : `All ${archivedNotesCount} archived notes and their images will be deleted.`
        }
        confirmLabel={ar ? 'تفريغ الآن' : 'Empty now'}
        cancelLabel={ar ? 'إلغاء' : 'Cancel'}
        onCancel={() => setConfirmEmptyArchive(false)}
        onConfirm={() => void handleEmptyArchiveConfirmed()}
      />
    </div>
  );

  if (!open) return null;

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={(next) => {
          if (!next) void handleClose();
        }}
      >
        <DrawerContent className="h-[88dvh] p-0 overflow-hidden rounded-t-2xl border-border-default bg-bg-surface">
          {panelBody}
        </DrawerContent>
      </Drawer>
    );
  }

  if (windowPrefs.mode === 'dock-right' || windowPrefs.mode === 'dock-left') {
    const side = windowPrefs.mode === 'dock-right' ? 'right' : 'left';
    return (
      <aside
        role="complementary"
        aria-label={ar ? 'المفكرة السريعة' : 'Quick Notes'}
        style={{ width: windowPrefs.dockWidth }}
        className={cn(
          'fixed inset-y-0 z-[95] bg-bg-surface border-border-strong shadow-2xl flex flex-col overflow-hidden',
          side === 'right' ? 'right-0 border-l' : 'left-0 border-r'
        )}
      >
        {/* Split Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={ar ? 'تغيير عرض المفكرة السريعة' : 'Resize Quick Notes'}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            dockResizeRef.current = {
              pointerId: e.pointerId,
              side,
              startX: e.clientX,
              startWidth: windowPrefs.dockWidth,
            };
            onResizingChangeRef.current?.(true);
            document.body.style.userSelect = 'none';
          }}
          className={cn(
            'absolute inset-y-0 w-1.5 z-20 cursor-ew-resize hover:bg-[var(--cu-accent)]/45 active:bg-[var(--cu-accent)] transition-colors',
            side === 'right' ? 'left-0' : 'right-0'
          )}
        />
        {panelBody}
      </aside>
    );
  }

  const fRect = computeQuickNotesSnapRect(
    windowPrefs.snapMode,
    viewportSize.vw,
    viewportSize.vh,
    windowPrefs.floatingRect
  );
  const isSnapped = windowPrefs.snapMode !== 'floating';
  return (
    <aside
      role="complementary"
      aria-label={ar ? 'المفكرة السريعة' : 'Quick Notes'}
      style={{
        left: fRect.x,
        top: fRect.y,
        width: fRect.width,
        height: fRect.height,
      }}
      className={cn(
        'fixed z-[95] border border-border-strong bg-bg-surface shadow-2xl overflow-hidden flex flex-col',
        isSnapped ? 'rounded-none' : 'rounded-2xl'
      )}
    >
      {FLOAT_RESIZE_HANDLES.map((h) => (
        <div
          key={h.edge}
          aria-hidden="true"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            floatResizeRef.current = {
              pointerId: e.pointerId,
              edge: h.edge,
              startX: e.clientX,
              startY: e.clientY,
              originRect: fRect,
            };
            document.body.style.userSelect = 'none';
          }}
          className={cn('absolute z-20', h.className)}
        />
      ))}
      {panelBody}
    </aside>
  );
};
