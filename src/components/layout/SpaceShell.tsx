import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

interface SpaceShellProps {
  icon: string | React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  backTo?: string;
  backLabel?: string;
  children: React.ReactNode;
  className?: string;
}

export const SpaceShell: React.FC<SpaceShellProps> = ({
  icon,
  title,
  subtitle,
  badge,
  actions,
  backTo,
  backLabel = 'العودة إلى المساحات',
  children,
  className = '',
}) => {
  const navigate = useNavigate();

  return (
    <div className={`space-y-6 sm:space-y-8 animate-in fade-in duration-300 w-full ${backTo ? 'pt-3.5 md:pt-0' : ''} ${className}`}>
      {/* Space Identity & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {backTo && (
              <button
                type="button"
                onClick={() => navigate(backTo)}
                aria-label={backLabel}
                className="md:hidden min-h-11 min-w-11 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <ArrowRight className="size-4" strokeWidth={1.75} />
              </button>
            )}
            <span className="text-2xl shrink-0">{icon}</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] tracking-tight break-words">
              {title}
            </h1>
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-text-muted">
              {subtitle}
            </p>
          )}
        </div>

        {(badge || actions) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
            {badge}
          </div>
        )}
      </div>

      {/* Space Content Body */}
      <div className="w-full">
        {children}
      </div>
    </div>
  );
};
