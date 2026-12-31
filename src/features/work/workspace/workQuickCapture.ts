/**
 * Pure helpers for Details-First Quick Capture across List, Table, Board, and Shift+N modal.
 */

const LEADING_LIST_MARKER_RE = /^(?:[-*•]+|\d+[.)])\s+/;

export function deriveQuickTaskFields(
  titleInput: string,
  descriptionInput: string,
  maxTitleLen = 64
): { title: string; description?: string } | null {
  const title = titleInput.trim();
  const description = descriptionInput.trim();

  if (!title && !description) return null;
  if (title) {
    return {
      title,
      ...(description ? { description } : {}),
    };
  }

  // Title is empty: derive a clean concise title from the first non-empty line of details
  const firstLine =
    description
      .split(/\r?\n/)
      .map((line) => line.replace(LEADING_LIST_MARKER_RE, '').trim())
      .find((line) => line.length > 0) ?? description;

  let derivedTitle = firstLine;
  if (derivedTitle.length > maxTitleLen) {
    const sliced = derivedTitle.slice(0, maxTitleLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace >= Math.floor(maxTitleLen * 0.5) ? sliced.slice(0, lastSpace) : sliced;
    derivedTitle = `${cut.replace(/[\s\-_.,:;]+$/g, '')}…`;
  }

  return {
    title: derivedTitle || 'New Task',
    description,
  };
}

export function splitMultiLinePaste(
  rawText: string
): { title: string; description: string } | null {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const nonEmptyIndices: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim().length > 0) nonEmptyIndices.push(i);
  }
  if (nonEmptyIndices.length < 2) return null;

  const firstIdx = nonEmptyIndices[0];
  const title = lines[firstIdx].replace(LEADING_LIST_MARKER_RE, '').trim().slice(0, 120);
  const rest = lines
    .slice(firstIdx + 1)
    .join('\n')
    .trim();
  if (!title || !rest) return null;

  return { title, description: rest };
}

/**
 * Supports markdown-like bullet shortcut (`- ` + Space at start of a line) inside details textareas.
 */
export function handleBulletTextareaKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  setValue: (next: string) => void
): boolean {
  if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return false;
  const el = e.currentTarget;
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;
  if (start !== end) return false;

  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const beforeCursor = value.slice(lineStart, start);
  if (beforeCursor === '-') {
    e.preventDefault();
    const next = `${value.slice(0, lineStart)}• ${value.slice(end)}`;
    setValue(next);
    requestAnimationFrame(() => {
      try {
        el.setSelectionRange(lineStart + 2, lineStart + 2);
      } catch {
        // ignore selection errors
      }
    });
    return true;
  }
  return false;
}

const IMAGE_FILE_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i;

/**
 * Accepts raster image MIME types (excluding SVG) or falls back to extension when MIME is empty.
 */
export function isStagedImageFile(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime) {
    return mime.startsWith('image/') && mime !== 'image/svg+xml';
  }
  return IMAGE_FILE_EXT_RE.test(file.name || '');
}

/**
 * Extracts pasted raster image files from a ClipboardEvent's DataTransfer,
 * falling back to `clipboardData.files` when `items` omits them.
 */
export function extractPastedImageFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const fromItems: File[] = [];
  for (const item of Array.from(clipboardData.items ?? [])) {
    if (item.kind !== 'file') continue;
    const file = item.getAsFile();
    if (!file) continue;
    if (isStagedImageFile({ type: file.type || item.type, name: file.name })) {
      fromItems.push(file);
    }
  }
  if (fromItems.length > 0) return fromItems;
  return Array.from(clipboardData.files ?? []).filter((f) => isStagedImageFile(f));
}
