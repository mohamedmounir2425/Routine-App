import React from 'react';

export interface WorkspaceBootSkeletonProps {
  variant?: 'auto' | 'work' | 'app';
  label?: string;
  compact?: boolean;
}

const BOARD_COLUMNS = [
  { key: 'todo', bg: 'var(--cu-col-todo-bg)', pill: 'var(--cu-status-todo)', cards: 3 },
  { key: 'progress', bg: 'var(--cu-col-in-progress-bg)', pill: 'var(--cu-status-in-progress)', cards: 2 },
  { key: 'review', bg: 'var(--cu-col-in-review-bg)', pill: 'var(--cu-status-in-review)', cards: 2 },
  { key: 'done', bg: 'var(--cu-col-done-bg)', pill: 'var(--cu-status-done)', cards: 3 },
] as const;

export const WorkspaceBootSkeleton: React.FC<WorkspaceBootSkeletonProps> = ({
  variant = 'auto',
  label,
  compact = false,
}) => {
  const isWork =
    variant === 'work' ||
    (variant === 'auto' &&
      typeof window !== 'undefined' &&
      window.location.pathname.startsWith('/work'));

  const statusText = label ?? (isWork ? 'جارٍ تجهيز مساحة العمل…' : 'جارٍ تجهيز يومك…');

  if (isWork) {
    return (
      <div
        className={`${
          compact ? 'min-h-[65dvh] rounded-xl overflow-hidden border border-[var(--cu-border)]' : 'min-h-[100dvh]'
        } w-full flex bg-[var(--cu-bg-app)] text-[var(--cu-text-primary)] relative`}
        aria-busy="true"
      >
        {/* Desktop Sidebar Skeleton */}
        <aside className="hidden md:flex w-[248px] shrink-0 flex-col bg-[var(--cu-bg-sidebar)] border-e border-[var(--cu-border)] p-3 gap-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="h-5 w-24 rounded-md cu-skeleton-shimmer" />
            <div className="h-6 w-6 rounded-md cu-skeleton-shimmer" />
          </div>

          <div className="h-8 w-full rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/70 cu-skeleton-shimmer" />

          <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-[var(--cu-accent-soft)]">
            <div className="h-4 w-4 rounded-sm cu-skeleton-shimmer shrink-0" />
            <div className="h-3.5 w-20 rounded cu-skeleton-shimmer" />
            <div className="ms-auto h-3.5 w-5 rounded cu-skeleton-shimmer" />
          </div>

          <div className="space-y-3 pt-1">
            {[0, 1].map((spaceIdx) => (
              <div key={spaceIdx} className="space-y-1.5">
                <div className="flex items-center gap-2 px-1.5 py-1">
                  <div
                    className="h-5 w-5 rounded-[5px] shrink-0 opacity-75"
                    style={{
                      backgroundColor:
                        spaceIdx === 0 ? 'var(--cu-status-in-progress)' : 'var(--cu-status-in-review)',
                    }}
                  />
                  <div className="h-3.5 flex-1 max-w-[120px] rounded cu-skeleton-shimmer" />
                </div>
                <div className="ps-5 space-y-1.5">
                  {[0, 1, 2].map((listIdx) => (
                    <div key={listIdx} className="flex items-center gap-2 py-1 px-1.5">
                      <div className="h-2.5 w-2.5 rounded-sm cu-skeleton-shimmer shrink-0" />
                      <div
                        className="h-3 rounded cu-skeleton-shimmer"
                        style={{ width: `${55 + ((spaceIdx + listIdx) % 3) * 14}%` }}
                      />
                      <div className="ms-auto h-3 w-4 rounded cu-skeleton-shimmer" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Workspace Skeleton */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="h-12 px-3 sm:px-4 border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-5 w-5 rounded-[5px] cu-skeleton-shimmer shrink-0" />
              <div className="h-4 w-20 sm:w-28 rounded cu-skeleton-shimmer" />
              <div className="h-3 w-3 rounded-full cu-skeleton-shimmer hidden sm:block" />
              <div className="h-4 w-28 sm:w-36 rounded cu-skeleton-shimmer hidden sm:block" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="h-7 w-16 rounded-md cu-skeleton-shimmer hidden sm:block" />
              <div className="h-6 w-6 rounded-full cu-skeleton-shimmer" />
              <div className="h-7 w-7 rounded-full cu-skeleton-shimmer" />
            </div>
          </header>

          {/* View Tabs + Toolbar */}
          <div className="h-10 px-3 sm:px-4 border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/80 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3 overflow-hidden">
              {['w-12', 'w-14', 'w-12', 'w-16', 'w-12'].map((w, idx) => (
                <div key={idx} className="relative h-full flex items-center py-2.5 shrink-0">
                  <div className={`h-3.5 ${w} rounded cu-skeleton-shimmer`} />
                  {idx === 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-0 h-0.5 rounded-full bg-[var(--cu-accent)]"
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <div className="h-7 w-16 rounded-md cu-skeleton-shimmer" />
              <div className="h-7 w-7 rounded-md cu-skeleton-shimmer" />
              <div className="h-7 w-20 rounded-md bg-[var(--cu-accent)]/75" />
            </div>
          </div>

          {/* Desktop Board Columns Skeleton */}
          <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-4 gap-3 p-4 flex-1 overflow-hidden">
            {BOARD_COLUMNS.map((col, colIdx) => (
              <div
                key={col.key}
                className={`rounded-lg border border-[var(--cu-border)] p-2.5 flex flex-col gap-2.5 ${
                  colIdx === 3 ? 'md:hidden lg:flex' : 'flex'
                }`}
                style={{ backgroundColor: col.bg }}
              >
                <div className="flex items-center gap-2 px-0.5 py-0.5">
                  <div
                    className="h-5 w-20 rounded-[4px] opacity-80"
                    style={{ backgroundColor: col.pill }}
                  />
                  <div className="h-3.5 w-4 rounded cu-skeleton-shimmer" />
                  <div className="ms-auto h-4 w-4 rounded cu-skeleton-shimmer" />
                </div>

                <div className="space-y-2">
                  {Array.from({ length: col.cards }).map((_, cardIdx) => (
                    <div
                      key={cardIdx}
                      className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-2.5"
                    >
                      <div className="space-y-1.5">
                        <div
                          className="h-3.5 rounded cu-skeleton-shimmer"
                          style={{ width: `${68 + ((colIdx + cardIdx) % 3) * 12}%` }}
                        />
                        {cardIdx === 0 && (
                          <div className="h-3 w-1/2 rounded cu-skeleton-shimmer" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <div className="h-5 w-5 rounded-full cu-skeleton-shimmer" />
                        <div className="h-5 w-14 rounded-md cu-skeleton-shimmer" />
                        <div className="h-5 w-10 rounded-md cu-skeleton-shimmer" />
                        <div className="ms-auto h-4 w-4 rounded cu-skeleton-shimmer" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Mobile Stacked Cards Skeleton */}
          <div className="flex md:hidden flex-col gap-2.5 p-3 pb-24 flex-1">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <div className="h-3.5 w-3.5 rounded-full cu-skeleton-shimmer shrink-0" />
                  <div
                    className="h-3.5 rounded cu-skeleton-shimmer"
                    style={{ width: `${55 + (idx % 3) * 16}%` }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-5 w-16 rounded-md cu-skeleton-shimmer" />
                  <div className="h-5 w-12 rounded-md cu-skeleton-shimmer" />
                  <div className="ms-auto h-5 w-5 rounded-full cu-skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>

          {/* Mobile Bottom Nav Skeleton */}
          {!compact && (
            <div className="flex md:hidden fixed bottom-0 inset-x-0 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/95 backdrop-blur-md px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] items-center justify-around">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div className="h-5 w-5 rounded-md cu-skeleton-shimmer" />
                  <div className="h-2.5 w-9 rounded cu-skeleton-shimmer" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Floating Subtle Status Pill */}
        <div
          role="status"
          aria-live="polite"
          dir="rtl"
          className="fixed bottom-20 md:bottom-5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-[var(--z-toast)] inline-flex items-center gap-2 rounded-full border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-md px-3.5 py-1.5 shadow-md text-xs font-medium text-[var(--cu-text-secondary)]"
        >
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-full border-2 border-[var(--cu-accent)]/25 border-t-[var(--cu-accent)] animate-spin shrink-0"
          />
          <span>{statusText}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      aria-busy="true"
      className={`${
        compact ? 'min-h-[60dvh] rounded-xl' : 'min-h-[100dvh]'
      } w-full bg-bg-canvas text-text-primary p-4 sm:p-6 flex flex-col gap-4 relative`}
    >
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-4 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="h-6 w-36 rounded-md cu-skeleton-shimmer" />
            <div className="h-3.5 w-52 rounded cu-skeleton-shimmer" />
          </div>
          <div className="h-9 w-9 rounded-full cu-skeleton-shimmer shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-border-default bg-bg-surface p-4 space-y-2.5"
            >
              <div className="h-3.5 w-20 rounded cu-skeleton-shimmer" />
              <div className="h-7 w-16 rounded-md cu-skeleton-shimmer" />
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-border-default bg-bg-surface p-4 space-y-3">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center gap-3 py-1">
              <div className="h-5 w-5 rounded-md cu-skeleton-shimmer shrink-0" />
              <div
                className="h-4 rounded cu-skeleton-shimmer"
                style={{ width: `${45 + (idx % 3) * 18}%` }}
              />
              <div className="ms-auto h-5 w-14 rounded-md cu-skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 start-1/2 translate-x-1/2 ltr:-translate-x-1/2 z-[var(--z-toast)] inline-flex items-center gap-2 rounded-full border border-border-default bg-bg-surface-elevated/95 backdrop-blur-md px-3.5 py-1.5 shadow-md text-xs font-medium text-text-secondary"
      >
        <span
          aria-hidden="true"
          className="w-3.5 h-3.5 rounded-full border-2 border-primary/25 border-t-primary animate-spin shrink-0"
        />
        <span>{statusText}</span>
      </div>
    </div>
  );
};
