import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FlaskConical, Loader2, LogOut, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/**
 * DEV-only unobtrusive floating control pill for the isolated LifeOS_demo_v1 sandbox.
 * Completely tree-shaken from production builds via import.meta.env.DEV guards.
 */
export const DevDemoBanner: React.FC = () => {
  const { isDemoMode, resetDevDemoMode, exitDevDemoMode } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [resetting, setResetting] = useState(false);

  if (!import.meta.env.DEV || !isDemoMode) return null;

  const handleReset = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await resetDevDemoMode();
    } finally {
      setResetting(false);
    }
  };

  return (
    <aside
      dir="rtl"
      aria-label="أدوات وضع التجربة للتطوير"
      className="fixed bottom-3 start-3 max-md:bottom-[74px] z-[var(--z-popover)] flex items-center gap-1.5 rounded-xl border border-warning-border bg-bg-surface/95 px-2.5 py-1.5 text-xs text-text-primary shadow-lg backdrop-blur-md"
    >
      <span className="inline-flex items-center gap-1.5 font-bold text-warning-text shrink-0">
        <FlaskConical className="w-3.5 h-3.5" strokeWidth={2} />
        <span>وضع التجربة</span>
      </span>

      {!collapsed && (
        <>
          <span aria-hidden="true" className="h-4 w-px bg-border-default mx-0.5" />
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleReset()}
            className="min-h-8 px-2 rounded-md border border-border-default bg-bg-subtle hover:bg-bg-surface text-[11px] font-semibold text-text-primary inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
            title="إعادة تصفير البيانات التجريبية"
          >
            {resetting ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RotateCcw className="w-3 h-3" strokeWidth={2} />
            )}
            <span>تصفير</span>
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={exitDevDemoMode}
            className="min-h-8 px-2 rounded-md border border-danger-border bg-danger-soft hover:brightness-95 text-[11px] font-semibold text-danger-text inline-flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
            title="الخروج من وضع التجربة والعودة لشاشة الدخول"
          >
            <LogOut className="w-3 h-3" strokeWidth={2} />
            <span>خروج</span>
          </button>
        </>
      )}

      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-label={collapsed ? 'إظهار أزرار وضع التجربة' : 'تصغير شريط وضع التجربة'}
        className="w-6 h-6 rounded-md hover:bg-bg-subtle text-text-muted inline-flex items-center justify-center cursor-pointer"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>
    </aside>
  );
};
