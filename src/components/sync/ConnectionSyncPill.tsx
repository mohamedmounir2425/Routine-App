import React, { useEffect, useState } from 'react';
import { AlertTriangle, CloudOff, RefreshCw, WifiOff } from 'lucide-react';
import { useAuth, useSyncStatus } from '../../context/AuthContext';

/**
 * Compact global status pill that stays completely hidden during healthy online synced state.
 * Surfaces on ALL routes (including /work and /plans where the global Navbar is hidden)
 * whenever offline, syncing with pending changes, errored, or holding unresolved conflicts.
 */
export const ConnectionSyncPill: React.FC = () => {
  const { user, isConfigured, isDemoMode, triggerSync } = useAuth();
  const { syncStatus, syncError, pendingCount, conflictCount } = useSyncStatus();
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isDemoMode) return null;

  const showOffline = !online;
  const showConflict = conflictCount > 0;
  const showError = Boolean(isConfigured && user && syncStatus === 'error');
  const showPending = Boolean(isConfigured && user && pendingCount > 0);

  if (!showOffline && !showConflict && !showError && !showPending) {
    return null;
  }

  let toneClass = 'border-border-default bg-bg-surface-elevated text-text-primary';
  let Icon = CloudOff;
  let label = '';

  if (showOffline) {
    toneClass = 'border-warning-border bg-warning-soft text-warning-text';
    Icon = WifiOff;
    label = pendingCount > 0 ? `غير متصل · ${pendingCount} تعديل محفوظ محلياً` : 'غير متصل بالإنترنت · محفوظ محلياً';
  } else if (showConflict) {
    toneClass = 'border-danger-border bg-danger-soft text-danger-text';
    Icon = AlertTriangle;
    label = `تعارض مزامنة (${conflictCount}) — راجعه من الإعدادات`;
  } else if (showError) {
    toneClass = 'border-danger-border bg-danger-soft text-danger-text';
    Icon = AlertTriangle;
    label = syncError ? `تعذرت المزامنة: ${syncError.slice(0, 48)}` : 'تعذرت المزامنة — اضغط للمحاولة';
  } else {
    toneClass = 'border-info-border bg-info-soft text-info-text';
    Icon = RefreshCw;
    label = `جارٍ حفظ ${pendingCount} تعديل`;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      dir="rtl"
      className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-4 start-4 z-[85] max-w-[92vw]"
    >
      <button
        type="button"
        onClick={() => {
          if (online && isConfigured && user) void triggerSync();
        }}
        className={`min-h-10 px-3.5 py-1.5 rounded-full border shadow-[var(--shadow-card)] backdrop-blur-md text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${toneClass}`}
      >
        <Icon className={`size-3.5 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
        <span className="truncate">{label}</span>
      </button>
    </div>
  );
};
