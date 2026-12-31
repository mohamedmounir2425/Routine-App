import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  CheckSquare,
  Code,
  Heading,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Slash,
  Strikethrough,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import {
  RICH_SLASH_COMMANDS,
  applyImageMention,
  applySlashCommand,
  computeCaretPopoverPosition,
  detectImageMentionQuery,
  detectLineRtlAtIndex,
  detectSlashQuery,
  handleRichTextBackspace,
  handleRichTextEnter,
  handleRichTextTab,
  toggleInlineWrap,
  toggleLinePrefix,
  transformRichTextOnInput,
  type RichSlashCommandId,
  type TextEditResult,
} from './workRichText';

export interface WorkImageMentionOption {
  id: string;
  name: string;
  thumbnailUrl?: string | null;
  sizeLabel?: string;
}

export interface WorkSmartTextareaProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  onFocus?: () => void;
  onSelect?: (e: React.SyntheticEvent<HTMLTextAreaElement>) => void;
  onSubmit?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  dir?: 'ltr' | 'rtl';
  readOnly?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  minRows?: number;
  maxHeight?: number;
  fillHeight?: boolean;
  stickyToolbar?: boolean;
  variant?: 'borderless' | 'bordered' | 'composer';
  showToolbar?: boolean;
  enableSlashMenu?: boolean;
  imageMentions?: WorkImageMentionOption[];
  enterSubmitsOnPlainText?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  className?: string;
  textareaClassName?: string;
  ariaLabel?: string;
}

const SLASH_COMMAND_ICONS: Record<RichSlashCommandId, React.ReactNode> = {
  bullet: <List className="w-3.5 h-3.5" strokeWidth={1.75} />,
  numbered: <ListOrdered className="w-3.5 h-3.5" strokeWidth={1.75} />,
  checklist: <CheckSquare className="w-3.5 h-3.5" strokeWidth={1.75} />,
  h1: <Heading className="w-3.5 h-3.5" strokeWidth={2} />,
  h2: <Heading className="w-3.5 h-3.5" strokeWidth={1.75} />,
  h3: <Heading className="w-3 h-3" strokeWidth={1.75} />,
  quote: <Quote className="w-3.5 h-3.5" strokeWidth={1.75} />,
  code: <Code className="w-3.5 h-3.5" strokeWidth={1.75} />,
  divider: <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />,
};

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let parent = el?.parentElement ?? null;
  while (parent) {
    const style = window.getComputedStyle(parent);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      (parent.scrollHeight > parent.clientHeight || parent.scrollTop > 0)
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

interface CaretViewportRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function measureTextareaCaretViewportRect(
  textarea: HTMLTextAreaElement,
  anchorIndex: number
): CaretViewportRect {
  const computed = window.getComputedStyle(textarea);
  const taRect = textarea.getBoundingClientRect();
  const mirror = document.createElement('div');

  mirror.style.position = 'fixed';
  mirror.style.top = '0px';
  mirror.style.left = '-9999px';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.overflow = 'hidden';
  mirror.style.boxSizing = 'border-box';
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.border = '0px';

  mirror.style.fontFamily = computed.fontFamily;
  mirror.style.fontSize = computed.fontSize;
  mirror.style.fontWeight = computed.fontWeight;
  mirror.style.fontStyle = computed.fontStyle;
  mirror.style.fontVariant = computed.fontVariant;
  mirror.style.letterSpacing = computed.letterSpacing;
  mirror.style.wordSpacing = computed.wordSpacing;
  mirror.style.lineHeight = computed.lineHeight;
  mirror.style.textTransform = computed.textTransform;
  mirror.style.textIndent = computed.textIndent;
  mirror.style.textAlign = computed.textAlign;
  mirror.style.tabSize = computed.tabSize;
  mirror.style.paddingTop = computed.paddingTop;
  mirror.style.paddingRight = computed.paddingRight;
  mirror.style.paddingBottom = computed.paddingBottom;
  mirror.style.paddingLeft = computed.paddingLeft;
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.overflowWrap = 'break-word';

  // Preserve per-paragraph dir="auto" so Arabic & English lines match the textarea bidi layout
  if (textarea.dir === 'auto') {
    mirror.dir = 'auto';
    mirror.style.unicodeBidi = 'plaintext';
  } else {
    mirror.style.direction = computed.direction;
  }

  const idx = Math.max(0, Math.min(anchorIndex, textarea.value.length));
  mirror.appendChild(document.createTextNode(textarea.value.slice(0, idx)));

  const marker = document.createElement('span');
  marker.textContent = textarea.value.slice(idx, idx + 1) || '\u200b';
  mirror.appendChild(marker);

  const nextNl = textarea.value.indexOf('\n', idx + 1);
  const tailEnd = nextNl === -1 ? idx + 120 : Math.min(nextNl, idx + 120);
  const tail = textarea.value.slice(idx + 1, tailEnd);
  if (tail) {
    mirror.appendChild(document.createTextNode(tail));
  }

  document.body.appendChild(mirror);
  try {
    const mirrorRect = mirror.getBoundingClientRect();
    const markerRect = marker.getBoundingClientRect();
    const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
    const borderTop = parseFloat(computed.borderTopWidth) || 0;
    const parsedLh = parseFloat(computed.lineHeight);
    const lineHeight =
      markerRect.height > 0
        ? markerRect.height
        : Number.isFinite(parsedLh)
          ? parsedLh
          : (parseFloat(computed.fontSize) || 14) * 1.4;

    const rawLeft =
      taRect.left + borderLeft + (markerRect.left - mirrorRect.left) - textarea.scrollLeft;
    const rawTop =
      taRect.top + borderTop + (markerRect.top - mirrorRect.top) - textarea.scrollTop;

    const left = Math.min(Math.max(taRect.left, rawLeft), taRect.right);
    const maxTop = Math.max(taRect.top, taRect.bottom - lineHeight);
    const top = Math.min(Math.max(taRect.top, rawTop), maxTop);
    const right = Math.min(taRect.right, left + Math.max(markerRect.width, 8));
    const bottom = Math.min(taRect.bottom, top + lineHeight);

    return { left, right, top, bottom };
  } finally {
    mirror.remove();
  }
}

export const WorkSmartTextarea: React.FC<WorkSmartTextareaProps> = ({
  value,
  onChange,
  onBlur,
  onFocus,
  onSelect,
  onSubmit,
  onKeyDown,
  placeholder,
  dir = 'ltr',
  readOnly = false,
  autoFocus = false,
  disabled = false,
  minRows = 3,
  maxHeight = Infinity,
  fillHeight = false,
  stickyToolbar = false,
  variant = 'bordered',
  showToolbar,
  enableSlashMenu = true,
  imageMentions,
  enterSubmitsOnPlainText = false,
  textareaRef: externalRef,
  className,
  textareaClassName,
  ariaLabel,
}) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slashMenuRef = useRef<HTMLDivElement | null>(null);
  const mentionMenuRef = useRef<HTMLDivElement | null>(null);

  const [slashState, setSlashState] = useState<{ startIndex: number; query: string } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [mentionState, setMentionState] = useState<{ startIndex: number; query: string } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [popoverPos, setPopoverPos] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  } | null>(null);

  const isRtl = dir === 'rtl';
  const effectiveShowToolbar = showToolbar ?? variant !== 'composer';

  const setMergedRef = useCallback(
    (el: HTMLTextAreaElement | null) => {
      internalRef.current = el;
      if (externalRef) {
        (externalRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = el;
      }
    },
    [externalRef]
  );

  // Place caret at the end of existing text when opened with autoFocus (StrictMode-safe)
  const didAutoFocusRef = useRef(false);
  useEffect(() => {
    if (!autoFocus || didAutoFocusRef.current) return;
    const raf = requestAnimationFrame(() => {
      const el = internalRef.current;
      if (!el) return;
      didAutoFocusRef.current = true;
      const scrollParent = findScrollParent(el);
      const savedScrollTop = scrollParent ? scrollParent.scrollTop : null;
      const savedWindowScrollY = !scrollParent ? window.scrollY : null;
      el.focus({ preventScroll: true });
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // ignore detached selection errors
      }
      if (scrollParent && savedScrollTop !== null) {
        scrollParent.scrollTop = savedScrollTop;
      } else if (savedWindowScrollY !== null && window.scrollY !== savedWindowScrollY) {
        window.scrollTo(window.scrollX, savedWindowScrollY);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [autoFocus]);

  // Auto-grow height up to maxHeight without jumping the scroll container
  useLayoutEffect(() => {
    const el = internalRef.current;
    if (!el) return;
    if (fillHeight) {
      el.style.height = '';
      el.style.overflowY = '';
      return;
    }
    const scrollParent = findScrollParent(el);
    const savedScrollTop = scrollParent ? scrollParent.scrollTop : null;
    const savedWindowScrollY = !scrollParent ? window.scrollY : null;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) {
      const hasMax = Number.isFinite(maxHeight);
      const nextHeight = hasMax ? Math.min(el.scrollHeight, maxHeight) : el.scrollHeight;
      el.style.height = `${nextHeight}px`;
      el.style.overflowY = hasMax && el.scrollHeight > maxHeight ? 'auto' : 'hidden';
    }
    if (scrollParent && savedScrollTop !== null) {
      scrollParent.scrollTop = savedScrollTop;
    } else if (savedWindowScrollY !== null && window.scrollY !== savedWindowScrollY) {
      window.scrollTo(window.scrollX, savedWindowScrollY);
    }
  }, [value, maxHeight, minRows, fillHeight]);

  const filteredCommands = useMemo(() => {
    if (!slashState) return [];
    const q = slashState.query.trim().toLowerCase();
    if (!q) return RICH_SLASH_COMMANDS;
    return RICH_SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.id.includes(q) ||
        cmd.labelEn.toLowerCase().includes(q) ||
        cmd.labelAr.includes(q) ||
        cmd.hint.toLowerCase().includes(q) ||
        cmd.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  }, [slashState]);

  const filteredMentions = useMemo(() => {
    if (!mentionState || !imageMentions || imageMentions.length === 0) return [];
    const q = mentionState.query.trim().toLowerCase();
    if (!q) return imageMentions;
    return imageMentions.filter((opt) => opt.name.toLowerCase().includes(q));
  }, [mentionState, imageMentions]);

  const mentionOpen =
    !readOnly &&
    !disabled &&
    Boolean(imageMentions && imageMentions.length > 0) &&
    mentionState !== null &&
    filteredMentions.length > 0;

  const slashOpen =
    enableSlashMenu &&
    !readOnly &&
    !disabled &&
    !mentionOpen &&
    slashState !== null &&
    filteredCommands.length > 0;

  useEffect(() => {
    setSlashIndex(0);
  }, [slashState?.query]);

  useEffect(() => {
    setMentionIndex(0);
  }, [mentionState?.query]);

  // Keep active slash command option scrolled into view during arrow navigation
  useEffect(() => {
    if (!slashOpen || !slashMenuRef.current) return;
    const activeEl = slashMenuRef.current.querySelector<HTMLElement>('[aria-selected="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [slashOpen, slashIndex]);

  useEffect(() => {
    if (!mentionOpen || !mentionMenuRef.current) return;
    const activeEl = mentionMenuRef.current.querySelector<HTMLElement>('[aria-selected="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [mentionOpen, mentionIndex]);

  // Position caret-anchored floating menu right at the active @ or / token
  const updatePopoverPosition = useCallback(() => {
    const el = internalRef.current;
    const anchorIndex = mentionOpen
      ? mentionState?.startIndex ?? null
      : slashOpen
        ? slashState?.startIndex ?? null
        : null;

    if ((!mentionOpen && !slashOpen) || anchorIndex === null || !el) {
      setPopoverPos(null);
      return;
    }

    const caret = measureTextareaCaretViewportRect(el, anchorIndex);
    const activeMenuEl = mentionOpen ? mentionMenuRef.current : slashMenuRef.current;
    const fallbackWidth = Math.min(mentionOpen ? 288 : 240, window.innerWidth - 16);
    const itemCount = mentionOpen ? filteredMentions.length : filteredCommands.length;
    const menuWidth = activeMenuEl?.offsetWidth || fallbackWidth;
    const menuHeight = activeMenuEl?.offsetHeight || Math.min(240, itemCount * 38 + 34);
    const lineIsRtl = detectLineRtlAtIndex(el.value, anchorIndex, isRtl);

    const pos = computeCaretPopoverPosition({
      caretLeft: caret.left,
      caretRight: caret.right,
      caretTop: caret.top,
      caretBottom: caret.bottom,
      menuWidth,
      menuHeight,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      isRtl: lineIsRtl,
    });
    setPopoverPos({ left: pos.left, top: pos.top, maxHeight: pos.maxHeight });
  }, [
    mentionOpen,
    slashOpen,
    mentionState?.startIndex,
    slashState?.startIndex,
    filteredMentions.length,
    filteredCommands.length,
    isRtl,
  ]);

  useLayoutEffect(() => {
    updatePopoverPosition();
  }, [updatePopoverPosition, value]);

  useEffect(() => {
    if (!mentionOpen && !slashOpen) return;
    const el = internalRef.current;
    window.addEventListener('scroll', updatePopoverPosition, true);
    window.addEventListener('resize', updatePopoverPosition);
    el?.addEventListener('scroll', updatePopoverPosition);
    return () => {
      window.removeEventListener('scroll', updatePopoverPosition, true);
      window.removeEventListener('resize', updatePopoverPosition);
      el?.removeEventListener('scroll', updatePopoverPosition);
    };
  }, [mentionOpen, slashOpen, updatePopoverPosition]);

  const closeSlashMenu = useCallback(() => {
    setSlashState(null);
  }, []);

  const closeMentionMenu = useCallback(() => {
    setMentionState(null);
  }, []);

  useWorkPopoverDismiss(slashOpen, closeSlashMenu, [slashMenuRef, containerRef]);
  useWorkPopoverDismiss(mentionOpen, closeMentionMenu, [mentionMenuRef, containerRef]);

  const applyEdit = useCallback(
    (result: TextEditResult) => {
      onChange(result.value);
      requestAnimationFrame(() => {
        const el = internalRef.current;
        if (!el) return;
        el.focus({ preventScroll: true });
        try {
          el.setSelectionRange(result.selectionStart, result.selectionEnd);
        } catch {
          // ignore selection errors on detached inputs
        }
      });
    },
    [onChange]
  );

  const updateSlashDetection = useCallback(
    (nextValue: string, caret: number) => {
      if (readOnly || disabled) {
        setSlashState(null);
        setMentionState(null);
        return;
      }
      if (imageMentions && imageMentions.length > 0) {
        const nextMention = detectImageMentionQuery(nextValue, caret);
        if (nextMention) {
          setMentionState(nextMention);
          setSlashState(null);
          return;
        }
      }
      setMentionState(null);
      if (!enableSlashMenu) {
        setSlashState(null);
        return;
      }
      setSlashState(detectSlashQuery(nextValue, caret));
    },
    [enableSlashMenu, imageMentions, readOnly, disabled]
  );

  const handleSelectImageMention = useCallback(
    (option: WorkImageMentionOption) => {
      const el = internalRef.current;
      const startIndex = mentionState ? mentionState.startIndex : (el?.selectionStart ?? value.length);
      const cursorIndex = Math.max(startIndex, el?.selectionEnd ?? startIndex);
      const result = applyImageMention(value, startIndex, cursorIndex, option.name);
      setMentionState(null);
      applyEdit(result);
    },
    [mentionState, value, applyEdit]
  );

  const handleSelectSlashCommand = useCallback(
    (commandId: RichSlashCommandId) => {
      const el = internalRef.current;
      const startIndex = slashState ? slashState.startIndex : (el?.selectionStart ?? value.length);
      const cursorIndex = Math.max(startIndex, el?.selectionEnd ?? startIndex);
      const result = applySlashCommand(value, startIndex, cursorIndex, commandId);
      setSlashState(null);
      applyEdit(result);
    },
    [slashState, value, applyEdit]
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = e.target.value;
    const nextCaret = e.target.selectionStart ?? nextValue.length;
    const native = e.nativeEvent as InputEvent | undefined;
    const isComposing = Boolean(native?.isComposing);

    if (!isComposing && !readOnly && !disabled) {
      const transformed = transformRichTextOnInput(value, nextValue, nextCaret);
      if (transformed) {
        setSlashState(null);
        applyEdit(transformed);
        return;
      }
    }

    onChange(nextValue);
    if (!isComposing) {
      updateSlashDetection(nextValue, nextCaret);
    }
  };

  const runToolbarPrefix = (kind: 'bullet' | 'numbered' | 'checklist' | 'quote' | 'heading') => {
    const el = internalRef.current;
    if (!el || readOnly || disabled) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    setSlashState(null);
    applyEdit(toggleLinePrefix(value, start, end, kind));
  };

  const runToolbarInline = (marker: '**' | '*' | '~~' | '`', placeholderText: string) => {
    const el = internalRef.current;
    if (!el || readOnly || disabled) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    setSlashState(null);
    applyEdit(toggleInlineWrap(value, start, end, marker, placeholderText));
  };

  const handleTriggerSlashFromToolbar = () => {
    const el = internalRef.current;
    if (!el || readOnly || disabled) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const beforeChar = start > 0 ? value[start - 1] : '';
    const needsPrefixSpace = beforeChar !== '' && beforeChar !== '\n' && beforeChar !== ' ';
    const insert = needsPrefixSpace ? ' /' : '/';
    const nextValue = value.slice(0, start) + insert + value.slice(end);
    const nextCaret = start + insert.length;
    onChange(nextValue);
    setSlashState({ startIndex: nextCaret - 1, query: '' });
    requestAnimationFrame(() => {
      internalRef.current?.focus({ preventScroll: true });
      try {
        internalRef.current?.setSelectionRange(nextCaret, nextCaret);
      } catch {
        // ignore
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const isComposing = e.nativeEvent.isComposing;

    // 0. Active @image mention menu keyboard navigation
    if (mentionOpen && !isComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((prev) => (prev - 1 + filteredMentions.length) % filteredMentions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = filteredMentions[mentionIndex] ?? filteredMentions[0];
        if (chosen) handleSelectImageMention(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMentionState(null);
        return;
      }
    }

    // 1. Active slash command menu keyboard navigation
    if (slashOpen && !isComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % filteredCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = filteredCommands[slashIndex] ?? filteredCommands[0];
        if (chosen) handleSelectSlashCommand(chosen.id);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setSlashState(null);
        return;
      }
    }

    // 2. Submit shortcut (Ctrl/Cmd+Enter)
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && onSubmit && !isComposing) {
      e.preventDefault();
      onSubmit();
      return;
    }

    // 3. Formatting keyboard shortcuts
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !isComposing && !readOnly && !disabled) {
      const k = e.key.toLowerCase();
      if (!e.shiftKey && k === 'b') {
        e.preventDefault();
        runToolbarInline('**', 'bold');
        return;
      }
      if (!e.shiftKey && k === 'i') {
        e.preventDefault();
        runToolbarInline('*', 'italic');
        return;
      }
      if (!e.shiftKey && k === 'e') {
        e.preventDefault();
        runToolbarInline('`', 'code');
        return;
      }
      if (e.shiftKey && k === 'x') {
        e.preventDefault();
        runToolbarInline('~~', 'text');
        return;
      }
      if (e.shiftKey && (e.key === '8' || e.key === '*')) {
        e.preventDefault();
        runToolbarPrefix('bullet');
        return;
      }
      if (e.shiftKey && (e.key === '7' || e.key === '&')) {
        e.preventDefault();
        runToolbarPrefix('numbered');
        return;
      }
      if (e.shiftKey && (e.key === '9' || e.key === '(')) {
        e.preventDefault();
        runToolbarPrefix('checklist');
        return;
      }
    }

    // 4. Smart Enter continuation / outdent / exit
    if (e.key === 'Enter' && !e.shiftKey && !isComposing && !readOnly && !disabled) {
      const enterResult = handleRichTextEnter(value, start, end);
      if (enterResult) {
        e.preventDefault();
        setSlashState(null);
        applyEdit(enterResult);
        return;
      }
      if (enterSubmitsOnPlainText && onSubmit) {
        e.preventDefault();
        onSubmit();
        return;
      }
    }

    // 5. Smart Backspace prefix removal / outdent
    if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey && !isComposing && !readOnly && !disabled) {
      const bsResult = handleRichTextBackspace(value, start, end);
      if (bsResult) {
        e.preventDefault();
        setSlashState(null);
        applyEdit(bsResult);
        return;
      }
    }

    // 6. Smart Tab / Shift+Tab nesting for list lines
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && !isComposing && !readOnly && !disabled) {
      const tabResult = handleRichTextTab(value, start, end, e.shiftKey);
      if (tabResult) {
        e.preventDefault();
        applyEdit(tabResult);
        return;
      }
    }

    onKeyDown?.(e);
  };

  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (
      nextTarget &&
      (containerRef.current?.contains(nextTarget) ||
        mentionMenuRef.current?.contains(nextTarget) ||
        slashMenuRef.current?.contains(nextTarget))
    ) {
      return;
    }
    setSlashState(null);
    setMentionState(null);
    onBlur?.();
  };

  const keepFocus = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  };

  const toolbarBtnClass =
    'min-h-11 min-w-11 md:min-h-7 md:min-w-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0 disabled:opacity-40';

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      className={cn(
        'relative',
        fillHeight && 'flex flex-col min-h-0',
        variant === 'bordered' &&
          'rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] focus-within:border-[var(--cu-accent)] transition-colors',
        variant === 'borderless' &&
          'rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] focus-within:border-[var(--cu-accent)] transition-colors',
        variant === 'composer' && 'w-full',
        className
      )}
    >
      <textarea
        ref={setMergedRef}
        dir={value ? 'auto' : dir}
        rows={minRows}
        value={value}
        readOnly={readOnly}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onFocus={onFocus}
        onSelect={onSelect}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onClick={(e) => {
          const el = e.currentTarget;
          updateSlashDetection(el.value, el.selectionStart ?? el.value.length);
        }}
        className={cn(
          'block w-full bg-transparent text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none resize-none leading-relaxed',
          fillHeight && 'flex-1 min-h-0 h-full overflow-y-auto',
          variant === 'composer'
            ? 'px-2.5 pt-2 pb-1 text-[13px] leading-snug'
            : variant === 'borderless'
              ? 'px-2.5 py-2 text-[13px]'
              : 'px-3 py-2 text-xs',
          textareaClassName
        )}
      />

      {effectiveShowToolbar && !readOnly && !disabled && (
        <div
          role="toolbar"
          aria-label={isRtl ? 'أدوات التنسيق' : 'Formatting toolbar'}
          className={cn(
            'flex items-center gap-0.5 px-1.5 py-1 border-t border-[var(--cu-border)] overflow-x-auto no-scrollbar shrink-0',
            stickyToolbar && 'sticky bottom-0 z-10 bg-[var(--cu-bg-input)] rounded-b-md'
          )}
        >
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarPrefix('bullet')}
            className={toolbarBtnClass}
            title={isRtl ? 'قائمة نقطية (- + مسافة)' : 'Bulleted list (- + space)'}
            aria-label={isRtl ? 'قائمة نقطية' : 'Bulleted list'}
          >
            <List className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarPrefix('numbered')}
            className={toolbarBtnClass}
            title={isRtl ? 'قائمة مرقمة (1. + مسافة)' : 'Numbered list (Ctrl+Shift+7)'}
            aria-label={isRtl ? 'قائمة مرقمة' : 'Numbered list'}
          >
            <ListOrdered className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarPrefix('checklist')}
            className={toolbarBtnClass}
            title={isRtl ? 'قائمة تحقق ([] + مسافة)' : 'Checklist (Ctrl+Shift+9)'}
            aria-label={isRtl ? 'قائمة تحقق' : 'Checklist'}
          >
            <CheckSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          <span aria-hidden="true" className="w-px h-4 bg-[var(--cu-border)] mx-0.5 shrink-0" />

          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarPrefix('heading')}
            className={toolbarBtnClass}
            title={isRtl ? 'عنوان (H1 / H2 / H3)' : 'Cycle Heading (H1 / H2 / H3)'}
            aria-label={isRtl ? 'عنوان' : 'Heading'}
          >
            <Heading className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarInline('**', 'bold')}
            className={toolbarBtnClass}
            title={isRtl ? 'عريض (Ctrl+B)' : 'Bold (Ctrl+B)'}
            aria-label={isRtl ? 'خط عريض' : 'Bold'}
          >
            <Bold className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarInline('*', 'italic')}
            className={toolbarBtnClass}
            title={isRtl ? 'مائل (Ctrl+I)' : 'Italic (Ctrl+I)'}
            aria-label={isRtl ? 'خط مائل' : 'Italic'}
          >
            <Italic className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarInline('~~', 'text')}
            className={toolbarBtnClass}
            title={isRtl ? 'يتوسطه خط (Ctrl+Shift+X)' : 'Strikethrough (Ctrl+Shift+X)'}
            aria-label={isRtl ? 'يتوسطه خط' : 'Strikethrough'}
          >
            <Strikethrough className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarInline('`', 'code')}
            className={toolbarBtnClass}
            title={isRtl ? 'كود (Ctrl+E)' : 'Inline code (Ctrl+E)'}
            aria-label={isRtl ? 'كود' : 'Inline code'}
          >
            <Code className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={() => runToolbarPrefix('quote')}
            className={toolbarBtnClass}
            title={isRtl ? 'اقتباس' : 'Quote'}
            aria-label={isRtl ? 'اقتباس' : 'Quote'}
          >
            <Quote className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          {enableSlashMenu && (
            <>
              <span aria-hidden="true" className="w-px h-4 bg-[var(--cu-border)] mx-0.5 shrink-0" />
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={keepFocus}
                onClick={handleTriggerSlashFromToolbar}
                className={toolbarBtnClass}
                title={isRtl ? 'أوامر سريعة (/)' : 'Slash commands (/)'}
                aria-label={isRtl ? 'أوامر سريعة' : 'Slash commands'}
              >
                <Slash className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </>
          )}

          <span className="ms-auto ps-2 text-[10px] text-[var(--cu-text-muted)] hidden sm:inline shrink-0 select-none">
            {imageMentions && imageMentions.length > 0
              ? isRtl
                ? '- قائمة • / أوامر • @ صور'
                : '- bullet · / commands · @ images'
              : isRtl
              ? '- قائمة • / أوامر'
              : '- bullet · / commands'}
          </span>
        </div>
      )}

      {mentionOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={mentionMenuRef}
            data-work-popover="true"
            role="listbox"
            aria-label={isRtl ? 'اختيار صورة من المرفقات' : 'Attach image reference'}
            style={
              popoverPos
                ? {
                    left: popoverPos.left,
                    top: popoverPos.top,
                    maxHeight: popoverPos.maxHeight,
                  }
                : { left: -9999, top: -9999, visibility: 'hidden' }
            }
            className="fixed z-[var(--z-popover)] w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg p-1 overflow-y-auto"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--cu-text-muted)]">
              {isRtl ? 'صور المهمة (@)' : 'Task images (@)'}
            </div>
            {filteredMentions.map((opt, idx) => {
              const active = idx === mentionIndex;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={keepFocus}
                  onMouseEnter={() => setMentionIndex(idx)}
                  onClick={() => handleSelectImageMention(opt)}
                  className={cn(
                    'w-full min-h-11 md:min-h-9 px-2 py-1 rounded-md flex items-center justify-between gap-2 text-[12px] cursor-pointer transition-colors text-start',
                    active
                      ? 'bg-black/[0.06] dark:bg-white/[0.09] text-[var(--cu-text-primary)]'
                      : 'text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {opt.thumbnailUrl ? (
                      <img
                        src={opt.thumbnailUrl}
                        alt=""
                        className="w-6 h-6 rounded object-cover border border-[var(--cu-border)] shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
                        <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </span>
                    )}
                    <span dir="auto" className="truncate font-medium">
                      {opt.name}
                    </span>
                  </span>
                  {opt.sizeLabel && (
                    <span className="text-[10px] text-[var(--cu-text-muted)] tabular-nums shrink-0">
                      {opt.sizeLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}

      {slashOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={slashMenuRef}
            data-work-popover="true"
            role="listbox"
            aria-label={isRtl ? 'أوامر التنسيق السريع' : 'Slash commands'}
            style={
              popoverPos
                ? {
                    left: popoverPos.left,
                    top: popoverPos.top,
                    maxHeight: popoverPos.maxHeight,
                  }
                : { left: -9999, top: -9999, visibility: 'hidden' }
            }
            className="fixed z-[var(--z-popover)] w-60 max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg p-1 overflow-y-auto"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--cu-text-muted)]">
              {isRtl ? 'تنسيق سريع' : 'Basic blocks'}
            </div>
            {filteredCommands.map((cmd, idx) => {
              const active = idx === slashIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={keepFocus}
                  onMouseEnter={() => setSlashIndex(idx)}
                  onClick={() => handleSelectSlashCommand(cmd.id)}
                  className={cn(
                    'w-full min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-[12.5px] cursor-pointer transition-colors text-start',
                    active
                      ? 'bg-black/[0.06] dark:bg-white/[0.09] text-[var(--cu-text-primary)]'
                      : 'text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-[var(--cu-text-muted)] shrink-0">
                      {SLASH_COMMAND_ICONS[cmd.id]}
                    </span>
                    <span className="truncate">{isRtl ? cmd.labelAr : cmd.labelEn}</span>
                  </span>
                  <span
                    dir="ltr"
                    className="text-[10.5px] font-mono text-[var(--cu-text-muted)] shrink-0"
                  >
                    {cmd.hint}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
};
