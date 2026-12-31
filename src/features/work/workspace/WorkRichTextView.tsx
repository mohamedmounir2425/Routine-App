import React, { useMemo } from 'react';
import { Check, Hash, Image as ImageIcon } from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  parseInlineSegments,
  parseRichTextBlocks,
  type InlineSegment,
  type RichBlock,
} from './workRichText';

export interface WorkRichTextViewProps {
  text: string;
  dir?: 'ltr' | 'rtl';
  compact?: boolean;
  className?: string;
  onToggleChecklistLine?: (lineIndex: number) => void;
  onSelectTask?: (taskId: string) => void;
  onOpenImageByName?: (name: string) => void;
  readOnly?: boolean;
}

function depthMarginClass(depth: 0 | 1 | 2): string {
  if (depth === 1) return 'ms-4';
  if (depth >= 2) return 'ms-8';
  return '';
}

function renderInlineSegments(
  segments: InlineSegment[],
  keyPrefix: string,
  onSelectTask?: (taskId: string) => void,
  onOpenImageByName?: (name: string) => void
): React.ReactNode {
  return segments.map((seg, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (seg.type) {
      case 'text':
        return <React.Fragment key={key}>{seg.text}</React.Fragment>;
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-[var(--cu-text-primary)]">
            {seg.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {seg.text}
          </em>
        );
      case 'strike':
        return (
          <del key={key} className="line-through opacity-75">
            {seg.text}
          </del>
        );
      case 'code':
        return (
          <code
            key={key}
            dir="ltr"
            className="px-1 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] font-mono text-[0.9em] text-[var(--cu-text-primary)]"
          >
            {seg.text}
          </code>
        );
      case 'link':
        return (
          <a
            key={key}
            href={seg.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-[var(--cu-accent)] hover:underline break-all"
          >
            {seg.label}
          </a>
        );
      case 'image_ref':
        return (
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenImageByName?.(seg.name);
            }}
            className={cn(
              'inline-flex items-center gap-1 px-1.5 py-0 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium mx-0.5 align-baseline',
              onOpenImageByName ? 'hover:bg-amber-500/20 cursor-pointer' : 'cursor-default'
            )}
            title={seg.name}
          >
            <ImageIcon className="w-3 h-3 shrink-0" strokeWidth={1.75} />
            <span dir="auto" className="truncate max-w-[200px]">
              {seg.name}
            </span>
          </button>
        );
      case 'mention':
        return (
          <span key={key} className="text-[var(--cu-accent)] font-semibold">
            {seg.text}
          </span>
        );
      case 'task':
        return (
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectTask?.(seg.taskId);
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold hover:underline cursor-pointer mx-0.5 align-baseline"
          >
            <Hash className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
            <span dir="auto" className="truncate max-w-[160px]">
              {seg.title}
            </span>
          </button>
        );
    }
  });
}

function renderBulletMarker(depth: 0 | 1 | 2): React.ReactNode {
  if (depth === 0) {
    return (
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full bg-[var(--cu-text-secondary)] shrink-0"
      />
    );
  }
  if (depth === 1) {
    return (
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full border border-[var(--cu-text-secondary)] shrink-0"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="w-1.5 h-1.5 rounded-[1px] bg-[var(--cu-text-secondary)] shrink-0"
    />
  );
}

export const WorkRichTextView: React.FC<WorkRichTextViewProps> = ({
  text,
  dir = 'ltr',
  compact = false,
  className,
  onToggleChecklistLine,
  onSelectTask,
  onOpenImageByName,
  readOnly = false,
}) => {
  const isRtl = dir === 'rtl';
  const blocks = useMemo<RichBlock[]>(() => parseRichTextBlocks(text), [text]);

  if (blocks.length === 0) return null;

  return (
    <div
      className={cn(
        'text-start break-words',
        compact ? 'text-[12px] leading-snug space-y-1' : 'text-[13px] leading-relaxed space-y-1.5',
        className
      )}
    >
      {blocks.map((block, bIdx) => {
        const key = `${block.type}-${block.lineIndex}-${bIdx}`;
        switch (block.type) {
          case 'heading': {
            const cls =
              block.level === 1
                ? compact
                  ? 'text-[14px] font-bold text-[var(--cu-text-primary)]'
                  : 'text-[18px] font-bold text-[var(--cu-text-primary)] pt-1'
                : block.level === 2
                  ? compact
                    ? 'text-[13px] font-bold text-[var(--cu-text-primary)]'
                    : 'text-[15.5px] font-bold text-[var(--cu-text-primary)] pt-0.5'
                  : compact
                    ? 'text-[12.5px] font-semibold text-[var(--cu-text-primary)]'
                    : 'text-[14px] font-semibold text-[var(--cu-text-primary)]';
            return (
              <div key={key} dir="auto" className={cls}>
                {renderInlineSegments(parseInlineSegments(block.text), key, onSelectTask, onOpenImageByName)}
              </div>
            );
          }

          case 'bullet':
            return (
              <div
                key={key}
                dir="auto"
                className={cn('flex items-start gap-2', depthMarginClass(block.depth))}
              >
                <span className={cn('flex items-center shrink-0', compact ? 'h-[1.25em]' : 'h-[1.55em]')}>
                  {renderBulletMarker(block.depth)}
                </span>
                <span className="min-w-0 flex-1 text-[var(--cu-text-primary)]">
                  {renderInlineSegments(parseInlineSegments(block.text), key, onSelectTask, onOpenImageByName)}
                </span>
              </div>
            );

          case 'numbered':
            return (
              <div
                key={key}
                dir="auto"
                className={cn('flex items-start gap-2', depthMarginClass(block.depth))}
              >
                <span className="min-w-[1.25rem] text-end text-[var(--cu-text-muted)] font-medium tabular-nums shrink-0">
                  {block.index}.
                </span>
                <span className="min-w-0 flex-1 text-[var(--cu-text-primary)]">
                  {renderInlineSegments(parseInlineSegments(block.text), key, onSelectTask, onOpenImageByName)}
                </span>
              </div>
            );

          case 'checklist': {
            const canToggle = !readOnly && Boolean(onToggleChecklistLine);
            return (
              <div
                key={key}
                dir="auto"
                className={cn('flex items-start gap-2', depthMarginClass(block.depth))}
              >
                <button
                  type="button"
                  disabled={!canToggle}
                  aria-label={
                    block.checked
                      ? isRtl
                        ? 'إلغاء تحديد العنصر'
                        : 'Mark unchecked'
                      : isRtl
                        ? 'تحديد العنصر كمكتمل'
                        : 'Mark checked'
                  }
                  aria-pressed={block.checked}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleChecklistLine?.(block.lineIndex);
                  }}
                  className={cn(
                    "relative mt-[2px] w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors after:content-[''] after:absolute after:-inset-2 md:after:inset-0",
                    canToggle ? 'cursor-pointer' : 'cursor-default',
                    block.checked
                      ? 'bg-[var(--cu-accent)] border-[var(--cu-accent)] text-white'
                      : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] bg-transparent'
                  )}
                >
                  {block.checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                </button>
                <span
                  className={cn(
                    'min-w-0 flex-1 transition-colors',
                    block.checked
                      ? 'line-through text-[var(--cu-text-muted)]'
                      : 'text-[var(--cu-text-primary)]'
                  )}
                >
                  {renderInlineSegments(parseInlineSegments(block.text), key, onSelectTask, onOpenImageByName)}
                </span>
              </div>
            );
          }

          case 'quote':
            return (
              <blockquote
                key={key}
                dir="auto"
                className="border-s-2 border-[var(--cu-accent-border)] ps-3 py-0.5 text-[var(--cu-text-secondary)] italic"
              >
                {renderInlineSegments(parseInlineSegments(block.text), key, onSelectTask, onOpenImageByName)}
              </blockquote>
            );

          case 'code':
            return (
              <pre
                key={key}
                dir="ltr"
                className="overflow-x-auto rounded-md border border-[var(--cu-border)] bg-black/[0.04] dark:bg-white/[0.05] px-2.5 py-2 font-mono text-[11.5px] leading-relaxed text-[var(--cu-text-primary)]"
              >
                <code>{block.code}</code>
              </pre>
            );

          case 'divider':
            return <hr key={key} className="my-2 border-t border-[var(--cu-border)]" />;

          case 'paragraph':
            return (
              <p key={key} dir="auto" className="text-[var(--cu-text-primary)] whitespace-pre-wrap">
                {renderInlineSegments(parseInlineSegments(block.text), key, onSelectTask, onOpenImageByName)}
              </p>
            );
        }
      })}
    </div>
  );
};
