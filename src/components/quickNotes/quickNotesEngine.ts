import type {
  LifeTask,
  QuickNote,
  QuickNoteChecklistItem,
  QuickNoteColor,
  QuickNoteSpaceId,
  TaskAttachment,
  TaskSubtask,
} from '../../types';

export const MAX_QUICK_NOTE_IMAGES = 10;
export const QUICK_NOTE_IMAGE_MAX_DIM = 1024;
export const QUICK_NOTE_IMAGE_QUALITY = 0.7;

export interface QuickNoteColorMeta {
  id: QuickNoteColor;
  labelAr: string;
  labelEn: string;
  swatch: string;
  cardClass: string;
}

export const QUICK_NOTE_COLORS: readonly QuickNoteColorMeta[] = [
  {
    id: 'default',
    labelAr: 'محايد',
    labelEn: 'Neutral',
    swatch: '#94a3b8',
    cardClass: 'bg-bg-surface border-border-default',
  },
  {
    id: 'amber',
    labelAr: 'دافئ',
    labelEn: 'Warm',
    swatch: '#f59e0b',
    cardClass: 'bg-amber-50/85 border-amber-200/80 dark:bg-amber-500/[0.09] dark:border-amber-400/25',
  },
  {
    id: 'emerald',
    labelAr: 'هادئ',
    labelEn: 'Sage',
    swatch: '#10b981',
    cardClass: 'bg-emerald-50/85 border-emerald-200/80 dark:bg-emerald-500/[0.09] dark:border-emerald-400/25',
  },
  {
    id: 'sky',
    labelAr: 'سماوي',
    labelEn: 'Sky',
    swatch: '#0ea5e9',
    cardClass: 'bg-sky-50/85 border-sky-200/80 dark:bg-sky-500/[0.09] dark:border-sky-400/25',
  },
  {
    id: 'violet',
    labelAr: 'بنفسجي',
    labelEn: 'Violet',
    swatch: '#8b5cf6',
    cardClass: 'bg-violet-50/85 border-violet-200/80 dark:bg-violet-500/[0.09] dark:border-violet-400/25',
  },
  {
    id: 'rose',
    labelAr: 'وردي',
    labelEn: 'Rose',
    swatch: '#f43f5e',
    cardClass: 'bg-rose-50/85 border-rose-200/80 dark:bg-rose-500/[0.09] dark:border-rose-400/25',
  },
] as const;

export function getQuickNoteColorMeta(color: QuickNoteColor | undefined): QuickNoteColorMeta {
  return QUICK_NOTE_COLORS.find((c) => c.id === color) ?? QUICK_NOTE_COLORS[0];
}

export interface QuickNoteSpaceMeta {
  id: QuickNoteSpaceId;
  labelAr: string;
  labelEn: string;
}

export const QUICK_NOTE_SPACE_OPTIONS: readonly QuickNoteSpaceMeta[] = [
  { id: 'work', labelAr: 'العمل', labelEn: 'Work' },
  { id: 'home', labelAr: 'المنزل', labelEn: 'Home' },
  { id: 'health', labelAr: 'الصحة', labelEn: 'Health' },
  { id: 'worship', labelAr: 'العبادة', labelEn: 'Worship' },
  { id: 'plans', labelAr: 'الخطط', labelEn: 'Plans' },
  { id: 'finance', labelAr: 'الماليات', labelEn: 'Finance' },
  { id: 'marsa', labelAr: 'مِرسى', labelEn: 'Marsa' },
  { id: 'today', labelAr: 'اليوم', labelEn: 'Today' },
  { id: 'calendar', labelAr: 'التقويم', labelEn: 'Calendar' },
  { id: 'progress', labelAr: 'الإنجاز', labelEn: 'Progress' },
] as const;

const SPACE_META_MAP = new Map<QuickNoteSpaceId, QuickNoteSpaceMeta>(
  QUICK_NOTE_SPACE_OPTIONS.map((item) => [item.id, item])
);

export function resolveFriendlySpaceFromPathname(pathname: string): QuickNoteSpaceId | undefined {
  const firstSegment = (pathname || '').split('/').filter(Boolean)[0]?.toLowerCase() ?? '';
  switch (firstSegment) {
    case 'work':
      return 'work';
    case 'home':
      return 'home';
    case 'health':
    case 'exercises':
    case 'planner':
      return 'health';
    case 'worship':
      return 'worship';
    case 'plans':
      return 'plans';
    case 'finance':
      return 'finance';
    case 'marsa':
      return 'marsa';
    case 'today':
    case '':
      return 'today';
    case 'calendar':
      return 'calendar';
    case 'progress':
    case 'stats':
      return 'progress';
    default:
      return undefined;
  }
}

export function getFriendlySpaceLabel(
  spaceId: QuickNoteSpaceId | undefined,
  lang: 'ar' | 'en' = 'ar'
): string | null {
  if (!spaceId) return null;
  const meta = SPACE_META_MAP.get(spaceId);
  if (!meta) return null;
  return lang === 'en' ? meta.labelEn : meta.labelAr;
}

export function filterAndSortQuickNotes(
  notes: QuickNote[],
  opts: { tab: 'active' | 'archived'; query?: string; lang?: 'ar' | 'en' }
): QuickNote[] {
  const wantArchived = opts.tab === 'archived';
  const q = (opts.query ?? '').trim().toLowerCase();

  const filtered = notes.filter((note) => {
    if (Boolean(note.isArchived) !== wantArchived) return false;
    if (!q) return true;
    const arSpace = getFriendlySpaceLabel(note.spaceId, 'ar') ?? '';
    const enSpace = getFriendlySpaceLabel(note.spaceId, 'en') ?? '';
    if (note.title.toLowerCase().includes(q)) return true;
    if (note.content.toLowerCase().includes(q)) return true;
    if (arSpace.toLowerCase().includes(q) || enSpace.toLowerCase().includes(q)) return true;
    return note.checklist.some((item) => item.text.toLowerCase().includes(q));
  });

  return filtered.sort((a, b) => {
    if (!wantArchived && a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function isQuickNoteEmpty(
  note: Pick<QuickNote, 'title' | 'content' | 'checklist' | 'imageIds'>
): boolean {
  const hasTitle = note.title.trim().length > 0;
  const hasContent = note.content.trim().length > 0;
  const hasChecklist = note.checklist.some((item) => item.text.trim().length > 0);
  const hasImages = note.imageIds.length > 0;
  return !hasTitle && !hasContent && !hasChecklist && !hasImages;
}

function stripLeadingMarkdownPrefix(rawLine: string): string {
  return rawLine
    .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*•]\s*\[[ xX]\]\s+|\[[ xX]\]\s+|[-*•]\s+|\d+[.)]\s+)/, '')
    .trim();
}

export function extractSubtasksFromMarkdownContent(
  content: string
): Array<{ title: string; isCompleted: boolean }> {
  const lines = content.split(/\r?\n/);
  const checklistMatches: Array<{ title: string; isCompleted: boolean }> = [];
  const bulletMatches: Array<{ title: string; isCompleted: boolean }> = [];
  let hasProseLine = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const checkMatch = rawLine.match(/^\s*(?:[-*•]\s*)?\[([ xX])\]\s+(.+)$/);
    if (checkMatch) {
      const title = checkMatch[2].trim();
      if (title) {
        checklistMatches.push({
          title,
          isCompleted: checkMatch[1].toLowerCase() === 'x',
        });
      }
      continue;
    }

    const bulletMatch = rawLine.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      const title = bulletMatch[1].trim();
      if (title) {
        bulletMatches.push({ title, isCompleted: false });
      }
      continue;
    }

    hasProseLine = true;
  }

  if (checklistMatches.length > 0) {
    return checklistMatches;
  }
  if (bulletMatches.length >= 2 || (bulletMatches.length >= 1 && hasProseLine)) {
    return bulletMatches;
  }
  return [];
}

export function extractActionableLinesFromText(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const bulletOrCheckLines: string[] = [];
  const allNonEmptyLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^[-_*]{3,}$/.test(trimmed)) continue;

    const isListLine = /^\s*(?:[-*•]\s*\[[ xX]\]\s+|\[[ xX]\]\s+|[-*•]\s+|\d+[.)]\s+)/.test(rawLine);
    const cleaned = stripLeadingMarkdownPrefix(rawLine);
    if (!cleaned) continue;

    allNonEmptyLines.push(cleaned);
    if (isListLine) {
      bulletOrCheckLines.push(cleaned);
    }
  }

  return bulletOrCheckLines.length > 0 ? bulletOrCheckLines : allNonEmptyLines;
}

export interface QuickNoteDestination {
  spaceId: 'work' | 'home';
  sharedOwnerId?: string;
  workstreamId?: string;
  projectId?: string;
}

export function encodeQuickNoteDest(dest: QuickNoteDestination): string {
  if (dest.spaceId === 'home') return 'home::';
  if (dest.sharedOwnerId) {
    return `shared:${dest.sharedOwnerId}:${dest.workstreamId ?? ''}:${dest.projectId ?? ''}`;
  }
  return `work:${dest.workstreamId ?? ''}:${dest.projectId ?? ''}`;
}

export function decodeQuickNoteDest(value: string): QuickNoteDestination {
  if (!value || value.startsWith('home:')) {
    return { spaceId: 'home' };
  }
  if (value.startsWith('shared:')) {
    const parts = value.split(':');
    return {
      spaceId: 'work',
      sharedOwnerId: parts[1] || undefined,
      workstreamId: parts[2] || undefined,
      projectId: parts[3] || undefined,
    };
  }
  const parts = value.split(':');
  return {
    spaceId: 'work',
    workstreamId: parts[1] || undefined,
    projectId: parts[2] || undefined,
  };
}

export function formatQuickNotePlain(note: QuickNote): string {
  const parts: string[] = [];
  const title = note.title.trim();
  const normalizedContent = note.content
    .trim()
    .replace(/^(\s*)(?:[-*•]\s*)?\[[xX]\]\s+/gm, '$1☑ ')
    .replace(/^(\s*)(?:[-*•]\s*)?\[\s\]\s+/gm, '$1☐ ');
  const checklistLines = note.checklist
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => item.text.length > 0)
    .map((item) => `${item.isDone ? '☑' : '☐'} ${item.text}`);

  if (title) parts.push(title);
  if (normalizedContent) parts.push(normalizedContent);
  if (checklistLines.length > 0) parts.push(checklistLines.join('\n'));
  return parts.join('\n\n').trim();
}

export function formatQuickNoteMarkdown(
  note: QuickNote,
  options?: { imageCount?: number; lang?: 'ar' | 'en' }
): string {
  const lang = options?.lang ?? 'ar';
  const parts: string[] = [];
  const title = note.title.trim();
  const content = note.content.trim();
  const spaceLabel = getFriendlySpaceLabel(note.spaceId, lang);

  if (title) parts.push(`## ${title}`);
  if (spaceLabel) {
    parts.push(lang === 'en' ? `> Space: ${spaceLabel}` : `> المساحة: ${spaceLabel}`);
  }
  if (content) parts.push(content);

  const checklistLines = note.checklist
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => item.text.length > 0)
    .map((item) => `- [${item.isDone ? 'x' : ' '}] ${item.text}`);

  if (checklistLines.length > 0) parts.push(checklistLines.join('\n'));

  const imgCount = options?.imageCount ?? note.imageIds.length;
  if (imgCount > 0) {
    parts.push(
      lang === 'en'
        ? `_${imgCount} attached image${imgCount === 1 ? '' : 's'}_`
        : `_(${imgCount} صورة مرفقة)_`
    );
  }

  return parts.join('\n\n').trim();
}

function makeChecklistId(index: number): string {
  return `qci_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`;
}

export function textLinesToChecklist(content: string): QuickNoteChecklistItem[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\[[ xX]\]|[☐☑✓])\s*/, '').trim())
    .filter((line) => line.length > 0)
    .map((text, idx) => ({
      id: makeChecklistId(idx),
      text,
      isDone: false,
    }));
}

export function checklistToTextLines(items: QuickNoteChecklistItem[]): string {
  return items
    .map((item) => item.text.trim())
    .filter((text) => text.length > 0)
    .join('\n');
}

function truncateTaskTitle(raw: string, maxLen = 90): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const candidate = lastSpace >= 30 ? sliced.slice(0, lastSpace) : sliced;
  return `${candidate.replace(/[\s\-_.,:;]+$/g, '')}…`;
}

export function deriveTaskFromQuickNote(
  note: QuickNote,
  opts: {
    id?: string;
    titleOverride?: string;
    spaceId: 'work' | 'home';
    workstreamId?: string;
    projectId?: string;
    attachments?: TaskAttachment[];
    nowIso?: string;
  }
): LifeTask {
  const nowIso = opts.nowIso ?? new Date().toISOString();
  const explicitTitle = opts.titleOverride?.trim() || note.title.trim();
  const firstContentLineRaw =
    note.content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0) ?? '';
  const firstContentLine = stripLeadingMarkdownPrefix(firstContentLineRaw);
  const firstChecklistText =
    note.checklist.map((i) => i.text.trim()).find((t) => t.length > 0) ?? '';

  const title = truncateTaskTitle(
    explicitTitle || firstContentLine || firstChecklistText || 'ملاحظة سريعة'
  );

  const description = note.content.trim() || undefined;
  const seenSubtasks = new Set<string>();
  const subtasks: TaskSubtask[] = [];

  const mdSubtasks = extractSubtasksFromMarkdownContent(note.content);
  for (const item of mdSubtasks) {
    const key = item.title.trim().toLowerCase();
    if (!key || seenSubtasks.has(key)) continue;
    seenSubtasks.add(key);
    subtasks.push({
      id: `sub_${Date.now()}_${subtasks.length}_${Math.random().toString(36).slice(2, 6)}`,
      title: item.title,
      isCompleted: item.isCompleted,
      order: subtasks.length,
    });
  }

  for (const item of note.checklist) {
    const text = item.text.trim();
    const key = text.toLowerCase();
    if (!text || seenSubtasks.has(key)) continue;
    seenSubtasks.add(key);
    subtasks.push({
      id: `sub_${Date.now()}_${subtasks.length}_${Math.random().toString(36).slice(2, 6)}`,
      title: text,
      isCompleted: Boolean(item.isDone),
      order: subtasks.length,
    });
  }

  const taskId =
    opts.id || `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const task: LifeTask = {
    id: taskId,
    spaceId: opts.spaceId,
    title,
    description,
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    sourceType: opts.spaceId === 'work' && opts.projectId ? 'project' : 'manual',
    ...(opts.spaceId === 'work' && opts.workstreamId ? { workstreamId: opts.workstreamId } : {}),
    ...(opts.spaceId === 'work' && opts.projectId ? { projectId: opts.projectId } : {}),
    ...(subtasks.length > 0 ? { subtasks } : {}),
    ...(opts.attachments && opts.attachments.length > 0 ? { attachments: opts.attachments } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return task;
}

export function deriveTaskFromSelection(
  selectedText: string,
  opts: {
    id?: string;
    spaceId: 'work' | 'home';
    workstreamId?: string;
    projectId?: string;
    attachments?: TaskAttachment[];
    nowIso?: string;
  }
): LifeTask {
  const nowIso = opts.nowIso ?? new Date().toISOString();
  const trimmed = selectedText.trim();
  const nonEmptyLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const firstCleaned = stripLeadingMarkdownPrefix(nonEmptyLines[0] ?? '');
  const title = truncateTaskTitle(firstCleaned || trimmed || 'ملاحظة سريعة');
  const isMultiLine = nonEmptyLines.length > 1;
  const extractedSubtasks = isMultiLine ? extractSubtasksFromMarkdownContent(trimmed) : [];
  const subtasks: TaskSubtask[] = extractedSubtasks.map((item, idx) => ({
    id: `sub_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    title: item.title,
    isCompleted: item.isCompleted,
    order: idx,
  }));

  const taskId =
    opts.id || `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  return {
    id: taskId,
    spaceId: opts.spaceId,
    title,
    ...(isMultiLine ? { description: trimmed } : {}),
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    sourceType: opts.spaceId === 'work' && opts.projectId ? 'project' : 'manual',
    ...(opts.spaceId === 'work' && opts.workstreamId ? { workstreamId: opts.workstreamId } : {}),
    ...(opts.spaceId === 'work' && opts.projectId ? { projectId: opts.projectId } : {}),
    ...(subtasks.length > 0 ? { subtasks } : {}),
    ...(opts.attachments && opts.attachments.length > 0 ? { attachments: opts.attachments } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
