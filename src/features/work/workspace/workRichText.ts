export interface TextEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export type RichSlashCommandId =
  | 'bullet'
  | 'numbered'
  | 'checklist'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'quote'
  | 'code'
  | 'divider';

export interface RichSlashCommand {
  id: RichSlashCommandId;
  labelEn: string;
  labelAr: string;
  hint: string;
  keywords: string[];
}

export type InlineSegment =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; url: string; label: string }
  | { type: 'image_ref'; name: string }
  | { type: 'mention'; text: string }
  | { type: 'task'; taskId: string; title: string };

export type RichBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string; lineIndex: number }
  | { type: 'bullet'; text: string; depth: 0 | 1 | 2; lineIndex: number }
  | { type: 'numbered'; index: number; text: string; depth: 0 | 1 | 2; lineIndex: number }
  | { type: 'checklist'; checked: boolean; text: string; depth: 0 | 1 | 2; lineIndex: number }
  | { type: 'quote'; text: string; lineIndex: number }
  | { type: 'code'; code: string; language?: string; lineIndex: number }
  | { type: 'divider'; lineIndex: number }
  | { type: 'paragraph'; text: string; lineIndex: number };

export const BULLET_GLYPHS = ['•', '◦', '▪'] as const;

export function bulletGlyphForDepth(depth: number): string {
  const clamped = Math.max(0, Math.min(BULLET_GLYPHS.length - 1, Math.floor(depth)));
  return BULLET_GLYPHS[clamped];
}

export const RICH_SLASH_COMMANDS: RichSlashCommand[] = [
  {
    id: 'bullet',
    labelEn: 'Bulleted list',
    labelAr: 'قائمة نقطية',
    hint: '-',
    keywords: ['bullet', 'list', 'ul', 'dot', 'نقطة', 'قائمة'],
  },
  {
    id: 'numbered',
    labelEn: 'Numbered list',
    labelAr: 'قائمة مرقمة',
    hint: '1.',
    keywords: ['numbered', 'ordered', 'ol', 'number', 'رقم', 'مرقمة'],
  },
  {
    id: 'checklist',
    labelEn: 'Checklist',
    labelAr: 'قائمة تحقق',
    hint: '[]',
    keywords: ['check', 'todo', 'task', 'box', 'تحقق', 'مهام'],
  },
  {
    id: 'h1',
    labelEn: 'Heading 1',
    labelAr: 'عنوان 1',
    hint: '#',
    keywords: ['h1', 'heading', 'title', 'large', 'عنوان'],
  },
  {
    id: 'h2',
    labelEn: 'Heading 2',
    labelAr: 'عنوان 2',
    hint: '##',
    keywords: ['h2', 'heading', 'subtitle', 'medium', 'عنوان'],
  },
  {
    id: 'h3',
    labelEn: 'Heading 3',
    labelAr: 'عنوان 3',
    hint: '###',
    keywords: ['h3', 'heading', 'small', 'عنوان'],
  },
  {
    id: 'quote',
    labelEn: 'Quote',
    labelAr: 'اقتباس',
    hint: '>',
    keywords: ['quote', 'blockquote', 'cite', 'اقتباس'],
  },
  {
    id: 'code',
    labelEn: 'Code block',
    labelAr: 'مقطع كود',
    hint: '```',
    keywords: ['code', 'snippet', 'pre', 'كود'],
  },
  {
    id: 'divider',
    labelEn: 'Divider',
    labelAr: 'خط فاصل',
    hint: '---',
    keywords: ['divider', 'hr', 'line', 'rule', 'فاصل'],
  },
];

function getLineStart(text: string, pos: number): number {
  if (pos <= 0) return 0;
  const idx = text.lastIndexOf('\n', pos - 1);
  return idx === -1 ? 0 : idx + 1;
}

function getLineEnd(text: string, pos: number): number {
  const idx = text.indexOf('\n', pos);
  return idx === -1 ? text.length : idx;
}

function depthFromIndent(indent: string): 0 | 1 | 2 {
  const d = Math.floor(indent.length / 2);
  if (d <= 0) return 0;
  if (d === 1) return 1;
  return 2;
}

const BULLET_LINE_RE = /^([ ]*)([•◦▪*-]) (.*)$/;
const NUMBERED_LINE_RE = /^([ ]*)(\d+)\. (.*)$/;
const CHECKLIST_LINE_RE = /^([ ]*)(?:([☐☑])|(?:\[([ xX])\])) (.*)$/;
const QUOTE_LINE_RE = /^([ ]*)> (.*)$/;
const HEADING_LINE_RE = /^(#{1,3}) (.*)$/;

type MatchedLinePrefix =
  | { kind: 'bullet'; indent: string; prefixLen: number; content: string }
  | { kind: 'numbered'; indent: string; prefixLen: number; num: number; content: string }
  | { kind: 'checklist'; indent: string; prefixLen: number; checked: boolean; content: string }
  | { kind: 'quote'; indent: string; prefixLen: number; content: string };

function matchLinePrefix(line: string): MatchedLinePrefix | null {
  const checkMatch = CHECKLIST_LINE_RE.exec(line);
  if (checkMatch) {
    const indent = checkMatch[1];
    const unicodeBox = checkMatch[2];
    const asciiBox = checkMatch[3];
    const checked = unicodeBox ? unicodeBox === '☑' : asciiBox?.toLowerCase() === 'x';
    const content = checkMatch[4];
    const prefixLen = line.length - content.length;
    return { kind: 'checklist', indent, prefixLen, checked, content };
  }

  const bulletMatch = BULLET_LINE_RE.exec(line);
  if (bulletMatch) {
    const indent = bulletMatch[1];
    const content = bulletMatch[3];
    const prefixLen = line.length - content.length;
    return { kind: 'bullet', indent, prefixLen, content };
  }

  const numMatch = NUMBERED_LINE_RE.exec(line);
  if (numMatch) {
    const indent = numMatch[1];
    const num = Number.parseInt(numMatch[2], 10);
    const content = numMatch[3];
    const prefixLen = line.length - content.length;
    return { kind: 'numbered', indent, prefixLen, num, content };
  }

  const quoteMatch = QUOTE_LINE_RE.exec(line);
  if (quoteMatch) {
    const indent = quoteMatch[1];
    const content = quoteMatch[2];
    const prefixLen = line.length - content.length;
    return { kind: 'quote', indent, prefixLen, content };
  }

  return null;
}

/**
 * Converts Markdown-style list starters (`- `, `* `, `[] `, `[x] `) into clean
 * ClickUp-style Unicode prefixes when a single space character is typed.
 */
export function transformRichTextOnInput(
  prevValue: string,
  nextValue: string,
  nextSelectionStart: number
): TextEditResult | null {
  if (nextValue.length !== prevValue.length + 1) return null;
  if (nextSelectionStart <= 0 || nextValue[nextSelectionStart - 1] !== ' ') return null;

  const lineStart = getLineStart(nextValue, nextSelectionStart);
  const beforeCursor = nextValue.slice(lineStart, nextSelectionStart);

  // `- ` or `* ` (with optional 2-space nesting indents)
  const bulletStarter = /^([ ]*)[-*] $/.exec(beforeCursor);
  if (bulletStarter) {
    const indent = bulletStarter[1];
    const replacement = `${indent}${bulletGlyphForDepth(Math.floor(indent.length / 2))} `;
    const value = nextValue.slice(0, lineStart) + replacement + nextValue.slice(nextSelectionStart);
    const pos = lineStart + replacement.length;
    return { value, selectionStart: pos, selectionEnd: pos };
  }

  // `[] ` or `[ ] `
  const uncheckedStarter = /^([ ]*)\[\s?\] $/.exec(beforeCursor);
  if (uncheckedStarter) {
    const indent = uncheckedStarter[1];
    const replacement = `${indent}☐ `;
    const value = nextValue.slice(0, lineStart) + replacement + nextValue.slice(nextSelectionStart);
    const pos = lineStart + replacement.length;
    return { value, selectionStart: pos, selectionEnd: pos };
  }

  // `[x] ` or `[X] `
  const checkedStarter = /^([ ]*)\[[xX]\] $/.exec(beforeCursor);
  if (checkedStarter) {
    const indent = checkedStarter[1];
    const replacement = `${indent}☑ `;
    const value = nextValue.slice(0, lineStart) + replacement + nextValue.slice(nextSelectionStart);
    const pos = lineStart + replacement.length;
    return { value, selectionStart: pos, selectionEnd: pos };
  }

  return null;
}

function buildPrefixForKind(
  match: MatchedLinePrefix,
  indent: string,
  options?: { incrementNumber?: boolean; resetChecklist?: boolean }
): string {
  switch (match.kind) {
    case 'bullet':
      return `${indent}${bulletGlyphForDepth(Math.floor(indent.length / 2))} `;
    case 'numbered':
      return `${indent}${options?.incrementNumber ? match.num + 1 : match.num}. `;
    case 'checklist':
      return `${indent}${options?.resetChecklist ? '☐' : match.checked ? '☑' : '☐'} `;
    case 'quote':
      return `${indent}> `;
  }
}

/**
 * Continues bulleted/numbered/checklist/quote lines on Enter.
 * On an empty item: outdents if nested, or exits the list if at depth 0.
 */
export function handleRichTextEnter(
  value: string,
  selectionStart: number,
  selectionEnd: number
): TextEditResult | null {
  const lineStart = getLineStart(value, selectionStart);
  const lineEnd = getLineEnd(value, selectionStart);
  const line = value.slice(lineStart, lineEnd);

  const match = matchLinePrefix(line);
  if (!match) return null;

  // Only act when caret is at or after the prefix.
  if (selectionStart < lineStart + match.prefixLen) return null;

  // Empty item → outdent or exit list
  if (match.content.trim().length === 0 && selectionStart === selectionEnd) {
    if (match.indent.length >= 2) {
      const nextIndent = match.indent.slice(0, match.indent.length - 2);
      const nextPrefix = buildPrefixForKind(match, nextIndent);
      const nextValue =
        value.slice(0, lineStart) + nextPrefix + value.slice(lineStart + match.prefixLen);
      const pos = lineStart + nextPrefix.length;
      return { value: nextValue, selectionStart: pos, selectionEnd: pos };
    }
    const nextValue = value.slice(0, lineStart) + value.slice(lineStart + match.prefixLen);
    return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
  }

  // Non-empty item → insert newline with matching continuation prefix
  const continuation =
    '\n' +
    buildPrefixForKind(match, match.indent, {
      incrementNumber: true,
      resetChecklist: true,
    });
  const nextValue = value.slice(0, selectionStart) + continuation + value.slice(selectionEnd);
  const pos = selectionStart + continuation.length;
  return { value: nextValue, selectionStart: pos, selectionEnd: pos };
}

/**
 * Outdents or removes a list/quote prefix cleanly when pressing Backspace right after it.
 */
export function handleRichTextBackspace(
  value: string,
  selectionStart: number,
  selectionEnd: number
): TextEditResult | null {
  if (selectionStart !== selectionEnd) return null;

  const lineStart = getLineStart(value, selectionStart);
  const lineEnd = getLineEnd(value, selectionStart);
  const line = value.slice(lineStart, lineEnd);

  const match = matchLinePrefix(line);
  if (!match) return null;
  if (selectionStart !== lineStart + match.prefixLen) return null;

  if (match.indent.length >= 2) {
    const nextIndent = match.indent.slice(0, match.indent.length - 2);
    const nextPrefix = buildPrefixForKind(match, nextIndent);
    const nextValue = value.slice(0, lineStart) + nextPrefix + value.slice(selectionStart);
    const pos = lineStart + nextPrefix.length;
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }

  const nextValue = value.slice(0, lineStart) + value.slice(selectionStart);
  return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
}

/**
 * Indents (+2 spaces, max 4) or outdents (-2 spaces) list lines on Tab / Shift+Tab.
 * Returns null if no covered line is a list item so normal Tab focus navigation stays intact.
 */
export function handleRichTextTab(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  shiftKey: boolean
): TextEditResult | null {
  const blockStart = getLineStart(value, selectionStart);
  const effectiveEnd =
    selectionEnd > selectionStart && value[selectionEnd - 1] === '\n'
      ? selectionEnd - 1
      : selectionEnd;
  const blockEnd = getLineEnd(value, effectiveEnd);
  const lines = value.slice(blockStart, blockEnd).split('\n');

  const isListLine = (line: string): boolean => {
    const m = matchLinePrefix(line);
    return m !== null && m.kind !== 'quote';
  };

  if (!lines.some(isListLine)) return null;

  let startDelta = 0;
  let totalDelta = 0;
  let runningOffset = blockStart;

  const updatedLines = lines.map((line, idx) => {
    const lineStartAbs = runningOffset;
    runningOffset += line.length + 1;

    const match = matchLinePrefix(line);
    if (!match || match.kind === 'quote') return line;

    const nextIndent = shiftKey
      ? match.indent.length >= 2
        ? match.indent.slice(0, match.indent.length - 2)
        : ''
      : match.indent.length < 4
        ? match.indent + '  '
        : match.indent;

    const nextPrefix = buildPrefixForKind(match, nextIndent);
    const newLine = nextPrefix + match.content;
    const delta = newLine.length - line.length;

    if (idx === 0 || lineStartAbs <= selectionStart) {
      startDelta += delta;
    }
    totalDelta += delta;
    return newLine;
  });

  if (totalDelta === 0 && updatedLines.every((l, i) => l === lines[i])) {
    return null;
  }

  const nextValue = value.slice(0, blockStart) + updatedLines.join('\n') + value.slice(blockEnd);
  const nextStart = Math.max(blockStart, selectionStart + startDelta);
  const nextEnd = Math.max(nextStart, selectionEnd + totalDelta);
  return { value: nextValue, selectionStart: nextStart, selectionEnd: nextEnd };
}

function stripAnyBlockPrefix(line: string): { indent: string; content: string } {
  const m = matchLinePrefix(line);
  if (m) return { indent: m.indent, content: m.content };
  const h = HEADING_LINE_RE.exec(line);
  if (h) return { indent: '', content: h[2] };
  return { indent: '', content: line };
}

/**
 * Toggles a line prefix across all lines covered by `[selectionStart, selectionEnd]`.
 * `'heading'` cycles none → `# ` → `## ` → `### ` → none.
 */
export function toggleLinePrefix(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  kind: 'bullet' | 'numbered' | 'checklist' | 'quote' | 'heading'
): TextEditResult {
  const blockStart = getLineStart(value, selectionStart);
  const effectiveEnd =
    selectionEnd > selectionStart && value[selectionEnd - 1] === '\n'
      ? selectionEnd - 1
      : selectionEnd;
  const blockEnd = getLineEnd(value, effectiveEnd);
  const lines = value.slice(blockStart, blockEnd).split('\n');

  let updatedLines: string[];

  if (kind === 'heading') {
    updatedLines = lines.map((line) => {
      const h = HEADING_LINE_RE.exec(line);
      if (h) {
        const level = h[1].length;
        if (level === 1) return `## ${h[2]}`;
        if (level === 2) return `### ${h[2]}`;
        return h[2];
      }
      const { content } = stripAnyBlockPrefix(line);
      return `# ${content}`;
    });
  } else {
    const allHaveKind = lines.every((line) => {
      const m = matchLinePrefix(line);
      return m?.kind === kind;
    });

    updatedLines = lines.map((line, idx) => {
      const { indent, content } = stripAnyBlockPrefix(line);
      if (allHaveKind) {
        return `${indent}${content}`;
      }
      switch (kind) {
        case 'bullet':
          return `${indent}${bulletGlyphForDepth(Math.floor(indent.length / 2))} ${content}`;
        case 'numbered':
          return `${indent}${idx + 1}. ${content}`;
        case 'checklist':
          return `${indent}☐ ${content}`;
        case 'quote':
          return `${indent}> ${content}`;
      }
    });
  }

  const nextBlock = updatedLines.join('\n');
  const nextValue = value.slice(0, blockStart) + nextBlock + value.slice(blockEnd);

  if (selectionStart === selectionEnd) {
    const delta = nextBlock.length - (blockEnd - blockStart);
    const pos = Math.max(blockStart, selectionStart + delta);
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }

  return {
    value: nextValue,
    selectionStart: blockStart,
    selectionEnd: blockStart + nextBlock.length,
  };
}

/**
 * Wraps or unwraps the selected text with an inline Markdown marker.
 */
export function toggleInlineWrap(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  marker: '**' | '*' | '~~' | '`',
  placeholder = 'text'
): TextEditResult {
  const mLen = marker.length;
  const selected = value.slice(selectionStart, selectionEnd);

  // Case 1: selection already includes outer markers
  if (
    selected.length >= mLen * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker)
  ) {
    const inner = selected.slice(mLen, selected.length - mLen);
    const nextValue = value.slice(0, selectionStart) + inner + value.slice(selectionEnd);
    return {
      value: nextValue,
      selectionStart,
      selectionEnd: selectionStart + inner.length,
    };
  }

  // Case 2: markers sit immediately outside selection
  // For single `*`, avoid mistaking `**bold**` outer markers for italic markers.
  const before = value.slice(Math.max(0, selectionStart - mLen), selectionStart);
  const after = value.slice(selectionEnd, selectionEnd + mLen);
  const isBoldWrapperOnly =
    marker === '*' &&
    selectionStart >= 2 &&
    value.slice(selectionStart - 2, selectionStart) === '**' &&
    value.slice(selectionEnd, selectionEnd + 2) === '**' &&
    !(
      selectionStart >= 3 &&
      value.slice(selectionStart - 3, selectionStart) === '***' &&
      value.slice(selectionEnd, selectionEnd + 3) === '***'
    );
  if (before === marker && after === marker && selectionStart >= mLen && !isBoldWrapperOnly) {
    const nextValue =
      value.slice(0, selectionStart - mLen) + selected + value.slice(selectionEnd + mLen);
    return {
      value: nextValue,
      selectionStart: selectionStart - mLen,
      selectionEnd: selectionEnd - mLen,
    };
  }

  // Case 3: wrap selection or insert placeholder
  const inner = selected.length > 0 ? selected : placeholder;
  const wrapped = `${marker}${inner}${marker}`;
  const nextValue = value.slice(0, selectionStart) + wrapped + value.slice(selectionEnd);
  return {
    value: nextValue,
    selectionStart: selectionStart + mLen,
    selectionEnd: selectionStart + mLen + inner.length,
  };
}

/**
 * Detects an active `/` slash command query right before the caret.
 */
export function detectSlashQuery(
  value: string,
  selectionStart: number
): { startIndex: number; query: string } | null {
  if (selectionStart <= 0) return null;
  const lineStart = getLineStart(value, selectionStart);
  const before = value.slice(lineStart, selectionStart);
  const match = /(?:^|\s)(\/([^\s/]{0,20}))$/.exec(before);
  if (!match) return null;

  const token = match[1];
  const query = match[2];
  const startIndex = selectionStart - token.length;
  return { startIndex, query };
}

/**
 * Replaces the active `/query` range with the chosen block starter.
 */
export function applySlashCommand(
  value: string,
  slashStartIndex: number,
  cursorIndex: number,
  commandId: RichSlashCommandId
): TextEditResult {
  let insert = '';
  let caretOffset = 0;

  switch (commandId) {
    case 'bullet':
      insert = '• ';
      caretOffset = insert.length;
      break;
    case 'numbered':
      insert = '1. ';
      caretOffset = insert.length;
      break;
    case 'checklist':
      insert = '☐ ';
      caretOffset = insert.length;
      break;
    case 'h1':
      insert = '# ';
      caretOffset = insert.length;
      break;
    case 'h2':
      insert = '## ';
      caretOffset = insert.length;
      break;
    case 'h3':
      insert = '### ';
      caretOffset = insert.length;
      break;
    case 'quote':
      insert = '> ';
      caretOffset = insert.length;
      break;
    case 'code':
      insert = '```\n\n```';
      caretOffset = 4; // right inside the code block
      break;
    case 'divider':
      insert = '---\n';
      caretOffset = insert.length;
      break;
  }

  const nextValue = value.slice(0, slashStartIndex) + insert + value.slice(cursorIndex);
  const pos = slashStartIndex + caretOffset;
  return { value: nextValue, selectionStart: pos, selectionEnd: pos };
}

/**
 * Toggles a checklist item on the exact 0-based `lineIndex`.
 */
export function toggleChecklistAtLine(value: string, lineIndex: number): string {
  const lines = value.split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return value;

  const line = lines[lineIndex];
  if (/^([ ]*)☐ /.test(line)) {
    lines[lineIndex] = line.replace(/^([ ]*)☐ /, '$1☑ ');
  } else if (/^([ ]*)☑ /.test(line)) {
    lines[lineIndex] = line.replace(/^([ ]*)☑ /, '$1☐ ');
  } else if (/^([ ]*)- \[ \] /.test(line)) {
    lines[lineIndex] = line.replace(/^([ ]*)- \[ \] /, '$1- [x] ');
  } else if (/^([ ]*)- \[[xX]\] /.test(line)) {
    lines[lineIndex] = line.replace(/^([ ]*)- \[[xX]\] /, '$1- [ ] ');
  } else if (/^([ ]*)\[ \] /.test(line)) {
    lines[lineIndex] = line.replace(/^([ ]*)\[ \] /, '$1[x] ');
  } else if (/^([ ]*)\[[xX]\] /.test(line)) {
    lines[lineIndex] = line.replace(/^([ ]*)\[[xX]\] /, '$1[ ] ');
  } else {
    return value;
  }

  return lines.join('\n');
}

/**
 * Parses a plain-text string into typed rich blocks without losing exact line indices.
 */
export function parseRichTextBlocks(text: string): RichBlock[] {
  if (!text) return [];
  const lines = text.split('\n');
  const blocks: RichBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = /^```([^\s`]*)\s*$/.exec(line);
    if (fenceMatch) {
      const startLine = i;
      const language = fenceMatch[1] || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      blocks.push({ type: 'code', code: codeLines.join('\n'), language, lineIndex: startLine });
      continue;
    }

    // Horizontal divider
    if (/^(?:---+|\*\*\*+)\s*$/.test(line.trim())) {
      blocks.push({ type: 'divider', lineIndex: i });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = HEADING_LINE_RE.exec(line);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2],
        lineIndex: i,
      });
      i += 1;
      continue;
    }

    // Markdown checklist `- [ ] ` / `- [x] ` before bullet check
    const mdCheck = /^([ ]*)- \[([ xX])\] (.*)$/.exec(line);
    if (mdCheck) {
      blocks.push({
        type: 'checklist',
        checked: mdCheck[2].toLowerCase() === 'x',
        text: mdCheck[3],
        depth: depthFromIndent(mdCheck[1]),
        lineIndex: i,
      });
      i += 1;
      continue;
    }

    // Unicode / short checklist
    const checkMatch = CHECKLIST_LINE_RE.exec(line);
    if (checkMatch) {
      const checked = checkMatch[2]
        ? checkMatch[2] === '☑'
        : checkMatch[3]?.toLowerCase() === 'x';
      blocks.push({
        type: 'checklist',
        checked,
        text: checkMatch[4],
        depth: depthFromIndent(checkMatch[1]),
        lineIndex: i,
      });
      i += 1;
      continue;
    }

    // Bullet
    const bulletMatch = BULLET_LINE_RE.exec(line);
    if (bulletMatch) {
      blocks.push({
        type: 'bullet',
        text: bulletMatch[3],
        depth: depthFromIndent(bulletMatch[1]),
        lineIndex: i,
      });
      i += 1;
      continue;
    }

    // Numbered
    const numMatch = NUMBERED_LINE_RE.exec(line);
    if (numMatch) {
      blocks.push({
        type: 'numbered',
        index: Number.parseInt(numMatch[2], 10),
        text: numMatch[3],
        depth: depthFromIndent(numMatch[1]),
        lineIndex: i,
      });
      i += 1;
      continue;
    }

    // Quote
    const quoteMatch = QUOTE_LINE_RE.exec(line);
    if (quoteMatch) {
      blocks.push({
        type: 'quote',
        text: quoteMatch[2],
        lineIndex: i,
      });
      i += 1;
      continue;
    }

    // Empty line preserves blank spacing between blocks
    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    blocks.push({ type: 'paragraph', text: line, lineIndex: i });
    i += 1;
  }

  return blocks;
}

const INLINE_TOKEN_RE =
  /\[\[task:([^|\]]+)\|([^\]]+)\]\]|(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*(?!\s)[^*\n]+?(?<!\s)\*)|(https?:\/\/[^\s<>()]+)|(@\[([^\]\n]+)\])|(@[\w\u0600-\u06FF]+)/g;

/**
 * Splits a single line of text into safe inline formatting segments for React JSX rendering.
 */
export function parseInlineSegments(text: string): InlineSegment[] {
  if (!text) return [];
  const segments: InlineSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_TOKEN_RE.lastIndex = 0;

  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }

    if (match[1] && match[2]) {
      segments.push({ type: 'task', taskId: match[1], title: match[2] });
    } else if (match[3]) {
      segments.push({ type: 'code', text: match[3].slice(1, -1) });
    } else if (match[4]) {
      segments.push({ type: 'bold', text: match[4].slice(2, -2) });
    } else if (match[5]) {
      segments.push({ type: 'strike', text: match[5].slice(2, -2) });
    } else if (match[6]) {
      segments.push({ type: 'italic', text: match[6].slice(1, -1) });
    } else if (match[7]) {
      const url = match[7];
      segments.push({ type: 'link', url, label: url });
    } else if (match[8] && match[9]) {
      segments.push({ type: 'image_ref', name: match[9].trim() });
    } else if (match[10]) {
      segments.push({ type: 'mention', text: match[10] });
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return segments;
}

/**
 * Detects an active `@` image mention query immediately before the caret.
 * Valid only when `@` is at line start or preceded by whitespace, and the query
 * contains no newlines or brackets and is <= 40 chars.
 */
export function detectImageMentionQuery(
  text: string,
  cursorPos: number
): { startIndex: number; query: string } | null {
  const safeCaret = Math.max(0, Math.min(text.length, cursorPos));
  const lineStart = getLineStart(text, safeCaret);
  const beforeCaret = text.slice(lineStart, safeCaret);
  const atIdx = beforeCaret.lastIndexOf('@');
  if (atIdx === -1) return null;
  if (atIdx > 0 && !/\s/.test(beforeCaret[atIdx - 1])) return null;
  const query = beforeCaret.slice(atIdx + 1);
  if (query.length > 40 || /[\n[\]]/.test(query) || query.startsWith(' ')) return null;
  return { startIndex: lineStart + atIdx, query };
}

/**
 * Replaces the active `@query` span with `@[fileName] ` and places the caret after the trailing space.
 */
export function applyImageMention(
  text: string,
  startIndex: number,
  cursorPos: number,
  fileName: string
): TextEditResult {
  const cleanName = fileName.replace(/[[\]\n]/g, '').trim();
  const replacement = `@[${cleanName}] `;
  const safeStart = Math.max(0, Math.min(text.length, startIndex));
  const safeEnd = Math.max(safeStart, Math.min(text.length, cursorPos));
  const nextValue = text.slice(0, safeStart) + replacement + text.slice(safeEnd);
  const nextCaret = safeStart + replacement.length;
  return { value: nextValue, selectionStart: nextCaret, selectionEnd: nextCaret };
}

export interface CaretPopoverPositionInput {
  caretLeft: number;
  caretRight: number;
  caretTop: number;
  caretBottom: number;
  menuWidth: number;
  menuHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  isRtl: boolean;
  gap?: number;
  margin?: number;
}

export interface CaretPopoverPosition {
  left: number;
  top: number;
  maxHeight: number;
  placement: 'below' | 'above';
}

const STRONG_RTL_CHAR_RE = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const STRONG_LTR_CHAR_RE = /[A-Za-z]/;

/**
 * Determines paragraph direction on the line containing `index`, matching `dir="auto"` behavior.
 */
export function detectLineRtlAtIndex(
  text: string,
  index: number,
  fallbackRtl: boolean
): boolean {
  const safeIdx = Math.max(0, Math.min(text.length, index));
  const lineStart = getLineStart(text, safeIdx);
  const nextNl = text.indexOf('\n', lineStart);
  const line = nextNl === -1 ? text.slice(lineStart) : text.slice(lineStart, nextNl);

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (STRONG_RTL_CHAR_RE.test(ch)) return true;
    if (STRONG_LTR_CHAR_RE.test(ch)) return false;
  }
  return fallbackRtl;
}

/**
 * Computes fixed viewport coordinates for a caret-anchored popover menu,
 * clamping to viewport margins and flipping above when bottom space is tight.
 */
export function computeCaretPopoverPosition(
  input: CaretPopoverPositionInput
): CaretPopoverPosition {
  const gap = input.gap ?? 6;
  const margin = input.margin ?? 8;

  const rawLeft = input.isRtl ? input.caretRight - input.menuWidth : input.caretLeft;
  const maxLeft = Math.max(margin, input.viewportWidth - input.menuWidth - margin);
  const left = Math.round(Math.min(Math.max(margin, rawLeft), maxLeft));

  const spaceBelow = Math.max(0, input.viewportHeight - input.caretBottom - gap - margin);
  const spaceAbove = Math.max(0, input.caretTop - gap - margin);
  const placement: 'below' | 'above' =
    spaceBelow < input.menuHeight && spaceAbove > spaceBelow ? 'above' : 'below';

  const availableSpace = placement === 'above' ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(96, Math.min(240, Math.floor(availableSpace)));
  const usedHeight = Math.min(input.menuHeight, maxHeight);
  const top =
    placement === 'above'
      ? Math.round(Math.max(margin, input.caretTop - gap - usedHeight))
      : Math.round(Math.min(input.viewportHeight - margin - usedHeight, input.caretBottom + gap));

  return { left, top, maxHeight, placement };
}
