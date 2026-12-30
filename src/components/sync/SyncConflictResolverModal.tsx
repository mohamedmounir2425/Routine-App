import React, { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { CheckCircle2, Cloud, Loader2, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import { useAuth } from '../../context/AuthContext';
import { db, type SyncConflict } from '../../db/database';
import { resolveSyncConflict, resolveSyncConflictsBulk } from '../../db/versionedSync';
import { cn } from '../../lib/utils';
import { analyzeSyncConflict } from './syncConflictDiff';

export interface SyncConflictResolverModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dir?: 'ltr' | 'rtl';
  onResolved?: () => void;
}

export const SyncConflictResolverModal: React.FC<SyncConflictResolverModalProps> = ({
  open,
  onOpenChange,
  dir = 'rtl',
  onResolved,
}) => {
  const isRtl = dir === 'rtl';
  const { user, triggerSync } = useAuth();
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const sub = liveQuery(() => db.syncConflicts.toArray()).subscribe({
      next: (rows) => setConflicts(rows),
      error: () => setConflicts([]),
    });
    return () => sub.unsubscribe();
  }, [open]);

  const handleResolveOne = async (key: string, choice: 'local' | 'remote') => {
    if (!user || busyKey) return;
    setBusyKey(key);
    try {
      await resolveSyncConflict(db, user.id, key, choice);
      const remaining = await db.syncConflicts.count();
      void triggerSync();
      onResolved?.();
      if (remaining === 0) {
        toast.success(isRtl ? 'تم حل جميع التعارضات والمزامنة بنجاح' : 'All sync conflicts resolved');
        onOpenChange(false);
      } else {
        toast.success(
          choice === 'local'
            ? isRtl
              ? 'تم الاحتفاظ بنسخة الجهاز'
              : 'Kept local version'
            : isRtl
            ? 'تم قبول نسخة السحابة'
            : 'Accepted cloud version'
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذر حل التعارض'
          : 'Could not resolve conflict'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveAll = async (choice: 'local' | 'remote') => {
    if (!user || conflicts.length === 0 || busyKey) return;
    setBusyKey('__all__');
    try {
      const res = await resolveSyncConflictsBulk(
        db,
        user.id,
        conflicts.map((c) => c.key),
        choice
      );
      if (res.errors.length > 0) {
        toast.error(res.errors[0]);
      } else {
        toast.success(
          isRtl
            ? `تم حل ${res.resolved} تعارضات بنجاح`
            : `Resolved ${res.resolved} conflicts`
        );
      }
      void triggerSync();
      onResolved?.();
      const remaining = await db.syncConflicts.count();
      if (remaining === 0) onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : isRtl ? 'تعذر حل التعارضات' : 'Failed');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      dir={dir}
      kind="details"
      title={
        isRtl
          ? `تعارضات المزامنة (${conflicts.length})`
          : `Sync conflicts (${conflicts.length})`
      }
      description={
        isRtl
          ? 'نعرض الحقول المختلفة فقط — اختر النسخة الصحيحة لكل عنصر.'
          : 'Showing only changed fields — pick the version to keep.'
      }
      desktopClassName="max-w-xl rounded-xl border border-border-default bg-bg-surface text-text-primary shadow-xl"
      bodyClassName="py-3 space-y-3 max-h-[68dvh] overflow-y-auto"
    >
      {conflicts.length === 0 ? (
        <div className="py-8 text-center space-y-2 text-text-secondary">
          <CheckCircle2 className="w-8 h-8 text-success-text mx-auto" />
          <p className="text-sm font-semibold">
            {isRtl ? 'لا توجد تعارضات حالياً — بياناتك متزامنة.' : 'No conflicts — everything is synced.'}
          </p>
        </div>
      ) : (
        <>
          {conflicts.length > 1 && (
            <div className="flex flex-wrap items-center justify-end gap-2 pb-1 border-b border-border-default">
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => void handleResolveAll('local')}
                className="min-h-10 md:min-h-7 px-2.5 rounded-md border border-border-strong bg-bg-subtle hover:bg-bg-surface text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{isRtl ? 'الاحتفاظ بالكل (الجهاز)' : 'Keep all local'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => void handleResolveAll('remote')}
                className="min-h-10 md:min-h-7 px-2.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>{isRtl ? 'قبول الكل (السحابة)' : 'Accept all cloud'}</span>
              </button>
            </div>
          )}

          <div className="space-y-2.5">
            {conflicts.map((conflict) => {
              const analysis = analyzeSyncConflict(conflict);
              const isBusy = busyKey === conflict.key || busyKey === '__all__';
              return (
                <article
                  key={conflict.key}
                  className="rounded-lg border border-border-default bg-bg-canvas/60 p-3 space-y-2.5"
                >
                  {/* Compact Title Line */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span className="px-1.5 py-0.5 rounded bg-warning-soft text-warning-text text-[10px] font-bold shrink-0">
                        {analysis.entityLabel}
                      </span>
                      <h3 dir="auto" className="text-xs font-bold text-text-primary truncate">
                        {analysis.title}
                      </h3>
                    </div>
                    {analysis.kind === 'edit_vs_edit' && (
                      <span className="text-[10px] font-semibold text-text-muted tabular-nums shrink-0">
                        {analysis.changedFields.length === 0
                          ? isRtl
                            ? 'تطابق البيانات'
                            : 'Version mismatch'
                          : isRtl
                          ? `${analysis.changedFields.length} حقل مختلف`
                          : `${analysis.changedFields.length} changed`}
                      </span>
                    )}
                  </div>

                  {/* Diff Body: ONLY changed fields OR crisp delete status */}
                  {analysis.kind === 'local_edit_vs_remote_deleted' ? (
                    <div className="px-2.5 py-2 rounded-md border border-danger-border bg-danger-soft text-[11px] text-danger-text flex items-center gap-2">
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isRtl
                          ? 'حُذف على السحابة، لكنه ما زال محفوظاً على هذا الجهاز.'
                          : 'Deleted on cloud, still modified locally.'}
                      </span>
                    </div>
                  ) : analysis.kind === 'local_deleted_vs_remote_edit' ? (
                    <div className="px-2.5 py-2 rounded-md border border-warning-border bg-warning-soft text-[11px] text-warning-text flex items-center gap-2">
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isRtl
                          ? 'حذفته على هذا الجهاز، وتوجد نسخة معدّلة على السحابة.'
                          : 'Deleted locally, edited on cloud.'}
                      </span>
                    </div>
                  ) : analysis.changedFields.length === 0 ? (
                    <p className="text-[11px] text-text-muted px-1">
                      {isRtl
                        ? 'القيم متطابقة — اختلاف رقم النسخة فقط. اختر أي نسخة لإكمال المزامنة.'
                        : 'Values match — pick either version to finish syncing.'}
                    </p>
                  ) : (
                    <div className="rounded-md border border-border-default overflow-hidden bg-bg-surface">
                      <div className="grid grid-cols-2 text-[10px] font-bold border-b border-border-default bg-bg-subtle">
                        <div className="px-2.5 py-1 flex items-center gap-1 border-e border-border-default">
                          <Smartphone className="w-3 h-3 text-text-muted shrink-0" />
                          <span>{isRtl ? 'هذا الجهاز' : 'This device'}</span>
                          {analysis.newerSide === 'local' && (
                            <span className="ms-auto px-1 rounded bg-success-soft text-success-text text-[9px]">
                              {isRtl ? 'الأحدث' : 'Newer'}
                            </span>
                          )}
                        </div>
                        <div className="px-2.5 py-1 flex items-center gap-1">
                          <Cloud className="w-3 h-3 text-text-muted shrink-0" />
                          <span>{isRtl ? 'السحابة' : 'Cloud'}</span>
                          {analysis.newerSide === 'remote' && (
                            <span className="ms-auto px-1 rounded bg-success-soft text-success-text text-[9px]">
                              {isRtl ? 'الأحدث' : 'Newer'}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="divide-y divide-border-subtle">
                        {analysis.changedFields.map((field) => (
                          <div key={field.key} className="text-[11px]">
                            <div className="px-2.5 pt-1 text-[9.5px] font-bold text-text-muted">
                              {field.label}
                            </div>
                            <div className="grid grid-cols-2 pb-1.5">
                              <div
                                dir="auto"
                                className={cn(
                                  'px-2.5 border-e border-border-subtle break-words line-clamp-2',
                                  analysis.newerSide === 'local' && 'font-semibold text-text-primary'
                                )}
                              >
                                {field.localValue}
                              </div>
                              <div
                                dir="auto"
                                className={cn(
                                  'px-2.5 break-words line-clamp-2',
                                  analysis.newerSide === 'remote' && 'font-semibold text-text-primary'
                                )}
                              >
                                {field.remoteValue}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Per-conflict Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResolveOne(conflict.key, 'local')}
                      className="min-h-10 md:min-h-8 px-2.5 rounded-md border border-border-strong bg-bg-surface hover:bg-bg-subtle text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Smartphone className="w-3.5 h-3.5" />
                      )}
                      <span>{isRtl ? 'نسخة الجهاز' : 'Keep local'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResolveOne(conflict.key, 'remote')}
                      className="min-h-10 md:min-h-8 px-2.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5" />
                      )}
                      <span>{isRtl ? 'نسخة السحابة' : 'Use cloud'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </ResponsiveOverlay>
  );
};
