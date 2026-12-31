import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { StickyNote } from 'lucide-react';
import { db } from '../../db/database';
import { useIsMobile } from '../../hooks/useIsMobile';
import { isQuickNoteEmpty } from './quickNotesEngine';
import {
  loadQuickNotesWindowPrefs,
  saveQuickNotesWindowPrefs,
  type QuickNotesDockLayout,
  type QuickNotesWindowPrefs,
} from './quickNotesWindowPrefs';

const QuickNotesPanel = lazy(() =>
  import('./QuickNotesPanel').then((m) => ({ default: m.QuickNotesPanel }))
);

export interface QuickNotesGlobalWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPathname: string;
  enabledSpaces?: string[];
  language: 'ar' | 'en';
  userId?: string | null;
  hidden?: boolean;
  onDockLayoutChange?: (layout: QuickNotesDockLayout) => void;
}

export const QuickNotesGlobalWidget: React.FC<QuickNotesGlobalWidgetProps> = ({
  open,
  onOpenChange,
  currentPathname,
  enabledSpaces,
  language,
  userId,
  hidden = false,
  onDockLayoutChange,
}) => {
  const isMobile = useIsMobile();
  const ar = language === 'ar';
  const dir = ar ? 'rtl' : 'ltr';
  const [hasBeenOpened, setHasBeenOpened] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [isResizing, setIsResizing] = useState(false);
  const [windowPrefs, setWindowPrefs] = useState<QuickNotesWindowPrefs>(() =>
    loadQuickNotesWindowPrefs(ar ? 'dock-left' : 'dock-right')
  );

  const handleChangeWindowPrefs = useCallback((next: QuickNotesWindowPrefs) => {
    setWindowPrefs(next);
    saveQuickNotesWindowPrefs(next);
  }, []);

  useEffect(() => {
    if (open) setHasBeenOpened(true);
  }, [open]);

  useEffect(() => {
    let active = true;
    const refreshBadge = () => {
      void db.quickNotes
        .toArray()
        .then((rows) => {
          if (!active) return;
          setActiveCount(rows.filter((n) => !n.isArchived && !isQuickNoteEmpty(n)).length);
        })
        .catch(() => {
          // Non-fatal on initial boot
        });
    };
    refreshBadge();
    window.addEventListener('lifeos:sync-pulled', refreshBadge);
    return () => {
      active = false;
      window.removeEventListener('lifeos:sync-pulled', refreshBadge);
    };
  }, []);

  useEffect(() => {
    if (!onDockLayoutChange) return;
    if (
      open &&
      !hidden &&
      !isMobile &&
      (windowPrefs.mode === 'dock-right' || windowPrefs.mode === 'dock-left')
    ) {
      onDockLayoutChange({
        side: windowPrefs.mode === 'dock-right' ? 'right' : 'left',
        width: windowPrefs.dockWidth,
        isResizing,
      });
    } else {
      onDockLayoutChange(null);
    }
    return () => {
      onDockLayoutChange(null);
    };
  }, [open, hidden, isMobile, windowPrefs.mode, windowPrefs.dockWidth, isResizing, onDockLayoutChange]);

  if (hidden) return null;

  const isDockedDesktop = !isMobile && open && windowPrefs.mode !== 'floating';
  const hideTrigger = (isMobile && open) || isDockedDesktop;

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-pressed={open}
          aria-label={
            open
              ? ar ? 'إغلاق المفكرة السريعة' : 'Close Quick Notes'
              : ar ? 'فتح المفكرة السريعة (Alt+N)' : 'Open Quick Notes (Alt+N)'
          }
          title={ar ? 'المفكرة السريعة (Alt+N)' : 'Quick Notes (Alt+N)'}
          className={`fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 md:bottom-16 md:right-5 z-[90] size-11 rounded-full border shadow-lg backdrop-blur-md flex items-center justify-center cursor-pointer transition-all hover:scale-105 active:scale-95 ${
            open
              ? 'border-amber-500 bg-amber-500 text-white'
              : 'border-border-strong bg-bg-surface-elevated/95 text-amber-600 dark:text-amber-400 hover:border-amber-500/60'
          }`}
        >
          <StickyNote className="size-5" />
          {!open && activeCount > 0 && (
            <span className="absolute -top-1 -start-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-mono font-extrabold leading-none flex items-center justify-center shadow-sm">
              {activeCount > 99 ? '99+' : activeCount}
            </span>
          )}
        </button>
      )}

      {hasBeenOpened && (
        <Suspense fallback={null}>
          <QuickNotesPanel
            open={open}
            onClose={() => onOpenChange(false)}
            currentPathname={currentPathname}
            enabledSpaces={enabledSpaces}
            dir={dir}
            language={language}
            userId={userId}
            windowPrefs={windowPrefs}
            onChangeWindowPrefs={handleChangeWindowPrefs}
            onResizingChange={setIsResizing}
            onActiveCountChange={setActiveCount}
          />
        </Suspense>
      )}
    </>
  );
};
