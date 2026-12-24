import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) => {
  return (
    <div
      className={`w-full bg-bg-surface rounded-3xl p-8 sm:p-12 text-center flex flex-col items-center justify-center border border-border-default shadow-[var(--shadow-card)] font-['Tajawal'] ${className}`}
    >
      {icon && (
        <div className="w-14 h-14 rounded-2xl bg-bg-subtle border border-border-default flex items-center justify-center text-2xl sm:text-3xl mb-4 text-text-secondary shadow-inner">
          {icon}
        </div>
      )}

      <h3 className="text-base sm:text-lg font-black text-text-primary mb-1.5">
        {title}
      </h3>

      {description && (
        <p className="text-xs sm:text-sm text-text-muted max-w-sm mx-auto leading-relaxed mb-5">
          {description}
        </p>
      )}

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-11 px-5 py-2.5 rounded-2xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs sm:text-sm active:scale-95 transition-all shadow-lg cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
