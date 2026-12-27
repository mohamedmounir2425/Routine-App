import type { ComponentType, CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { ChevronUp, Plus } from 'lucide-react';
import { cn } from '../../lib/utils';

export type BottomNavIcon = ComponentType<{
  className?: string;
  strokeWidth?: number | string;
  size?: number | string;
}>;

export interface BottomNavTab {
  id: string;
  label: string;
  icon: BottomNavIcon;
  badge?: number;
  ariaLabel?: string;
  hasFilterMenu?: boolean;
  hasActiveFilter?: boolean;
}

export interface BottomNavBarProps {
  tabs: readonly BottomNavTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onAddTask: () => void;
  addButtonLabel?: string;
  addButtonHasDot?: boolean;
  hidden?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
  dir?: 'rtl' | 'ltr';
}

export function BottomNavBar({
  tabs,
  activeTab,
  onTabChange,
  onAddTask,
  addButtonLabel = 'إضافة جديدة',
  addButtonHasDot = false,
  hidden = false,
  ariaLabel = 'التنقل السفلي',
  className,
  style,
  dir,
}: BottomNavBarProps) {
  const startTabs = tabs.slice(0, 2);
  const endTabs = tabs.slice(2, 4);

  const renderTab = (tab: BottomNavTab) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id;
    const badgeCount = tab.badge ?? 0;

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onTabChange(tab.id)}
        aria-label={tab.ariaLabel ?? tab.label}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'group relative flex h-full min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 select-none transition-all duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset',
          isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-0 h-0.5 w-6 rounded-full bg-primary transition-all duration-150 ease-out',
            isActive ? 'scale-x-100 opacity-100' : 'scale-x-50 opacity-0'
          )}
        />
        <span className="relative flex items-center justify-center">
          <Icon
            className={cn(
              'h-6 w-6 transition-all duration-150 ease-out',
              isActive ? 'scale-105 fill-primary/15' : 'group-hover:scale-105'
            )}
            strokeWidth={isActive ? 2.35 : 1.85}
          />
          {badgeCount > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -end-2 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none tabular-nums text-destructive-foreground shadow-xs"
            >
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          ) : tab.hasActiveFilter ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -end-1.5 size-2 rounded-full bg-primary ring-2 ring-card"
            />
          ) : null}
        </span>
        <span
          className={cn(
            'inline-flex max-w-full items-center gap-0.5 truncate whitespace-nowrap text-[11px] leading-none transition-colors duration-150 ease-out',
            isActive ? 'font-semibold text-primary' : 'font-medium text-muted-foreground'
          )}
        >
          <span className="truncate">{tab.label}</span>
          {isActive && tab.hasFilterMenu && (
            <ChevronUp className="size-3 shrink-0 opacity-80" strokeWidth={2.4} aria-hidden="true" />
          )}
        </span>
      </button>
    );
  };

  return (
    <motion.nav
      aria-label={ariaLabel}
      dir={dir}
      style={style}
      initial={false}
      animate={{
        y: hidden ? 112 : 0,
        opacity: hidden ? 0 : 1,
      }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md dark:shadow-[0_-6px_24px_-4px_rgba(0,0,0,0.42)] md:hidden',
        hidden && 'pointer-events-none',
        className
      )}
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1.5">
        {startTabs.map(renderTab)}

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onAddTask}
            aria-label={addButtonLabel}
            className="relative flex size-14 -translate-y-4 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 ring-[5px] ring-background select-none transition-all duration-150 ease-out hover:brightness-105 active:scale-95 focus-visible:outline-none focus-visible:ring-[5px] focus-visible:ring-primary/35"
          >
            <Plus className="h-6 w-6" strokeWidth={2.5} />
            {addButtonHasDot && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 end-0.5 size-3 rounded-full border-2 border-card bg-destructive"
              />
            )}
          </button>
        </div>

        {endTabs.map(renderTab)}
      </div>
    </motion.nav>
  );
}
