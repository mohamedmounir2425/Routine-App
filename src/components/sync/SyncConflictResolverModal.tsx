import React, { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { Check, CheckCircle2, Cloud, GitMerge, Loader2, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import { useAuth } from '../../context/AuthContext';
import { db, type SyncConflict } from '../../db/database';
import {
  resolveSyncConflict,
  resolveSyncConflictMerged,
  resolveSyncConflictsBulk,
} from '../../db/versionedSync';
import type { SyncSide } from '../../db/syncMerge';
import { cn } from '../../lib/utils';
import {
  analyzeSyncConflict,
  buildDefaultMergeChoices,
  formatConflictTimestamp,
  type ConflictAnalysis,
} from './syncConflictDiff';

export interface SyncConflictResolverModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dir?: 'ltr' | 'rtl';
  userNames?: Record<string, string>;
  onResolved?: () => void;
}

export const SyncConflictResolverModal: React.FC<SyncConflictResolverModalProps> = ({
  open,
  onOpenChange,
  dir = 'rtl',
  userNames,
  onResolved,
}) => {
  const isRtl = dir === 'rtl';
  const { user, triggerSync } = useAuth();
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [mergingKey, setMergingKey] = useState<string | null>(null);
  const [mergeChoices, setMergeChoices] = useState<Record<string, SyncSide>>({});

  useEffect(() => {
    if (!open) {
      setMergingKey(null);
      setMergeChoices({});
      return;
    }
    const sub = liveQuery(() => db.syncConflicts.toArray()).subscribe({
      next: (rows) => setConflicts(rows),
      error: () => setConflicts([]),
    });
    return () => sub.unsubscribe();
  }, [open]);

  const startMerge = (key: string, analysis: ConflictAnalysis) => {
    setMergingKey(key);
    setMergeChoices(buildDefaultMergeChoices(analysis.changedFields, analysis.newerSide));
  };

  const cancelMerge = () => {
    setMergingKey(null);
    setMergeChoices({});
  };

  const handleSaveMerge = async (key: string) => {
    if (!user || busyKey) return;
    setBusyKey(key);
    try {
      await resolveSyncConflictMerged(db, user.id, key, mergeChoices);
      setMergingKey(null);
      setMergeChoices({});
      const remaining = await db.syncConflicts.count();
      void triggerSync();
      onResolved?.();
      if (remaining === 0) {
        toast.success(
          isRtl ? 'تم دمج النسختين وحل جميع التعارضات بنجاح' : 'Merged and resolved all conflicts'
        );
        onOpenChange(false);
      } else {
        toast.success(isRtl ? 'تم دمج النسختين وحفظهما بنجاح' : 'Both versions merged and saved');
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذر دمج النسختين'
          : 'Could not merge versions'
      );
    } finally {
      setBusyKey(null);
    }
  };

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

  const analyzed = conflicts.map((conflict) => ({
    conflict,
    analysis: analyzeSyncConflict(conflict, { currentUserId: user?.id, userNames }),
  }));
  const noiseOnlyConflicts = analyzed.filter(
    ({ analysis }) => analysis.kind === 'edit_vs_edit' && analysis.changedFields.length === 0
  );

  const handleAutoResolveNoise = async () => {
    if (!user || noiseOnlyConflicts.length === 0 || busyKey) return;
    setBusyKey('__noise__');
    try {
      const localNewer = noiseOnlyConflicts
        .filter(({ analysis }) => analysis.newerSide === 'local')
        .map(({ conflict }) => conflict.key);
      const remoteOrEqual = noiseOnlyConflicts
        .filter(({ analysis }) => analysis.newerSide !== 'local')
        .map(({ conflict }) => conflict.key);
      let resolvedCount = 0;
      const allErrors: string[] = [];
      if (localNewer.length > 0) {
        const res = await resolveSyncConflictsBulk(db, user.id, localNewer, 'local');
        resolvedCount += res.resolved;
        allErrors.push(...res.errors);
      }
      if (remoteOrEqual.length > 0) {
        const res = await resolveSyncConflictsBulk(db, user.id, remoteOrEqual, 'remote');
        resolvedCount += res.resolved;
        allErrors.push(...res.errors);
      }
      if (allErrors.length > 0) {
        toast.error(allErrors[0]);
      } else {
        toast.success(
          isRtl
            ? `تمت التسوية التلقائية لـ ${resolvedCount} عناصر`
            : `Auto-resolved ${resolvedCount} items`
        );
      }
      void triggerSync();
      onResolved?.();
      const remaining = await db.syncConflicts.count();
      if (remaining === 0) onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : isRtl ? 'تعذرت التسوية' : 'Failed');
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
              {noiseOnlyConflicts.length > 0 && (
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => void handleAutoResolveNoise()}
                  className="min-h-10 md:min-h-7 px-2.5 rounded-md border border-success-border bg-success-soft text-success-text text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 me-auto"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isRtl
                      ? `تسوية التلقائيات (${noiseOnlyConflicts.length})`
                      : `Auto-resolve safe (${noiseOnlyConflicts.length})`}
                  </span>
                </button>
              )}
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
            {analyzed.map(({ conflict, analysis }) => {
              const isBusy = busyKey === conflict.key || busyKey === '__all__' || busyKey === '__noise__';
              const isNoiseOnly = analysis.kind === 'edit_vs_edit' && analysis.changedFields.length === 0;
              const canMerge = analysis.kind === 'edit_vs_edit' && analysis.changedFields.length >= 2;
              const isMerging = canMerge && mergingKey === conflict.key;
              const autoChoice = analysis.newerSide === 'local' ? 'local' : 'remote';
              const localSelectedCount = isMerging
                ? analysis.changedFields.filter((f) => (mergeChoices[f.key] ?? 'remote') === 'local').length
                : 0;
              const remoteSelectedCount = isMerging
                ? analysis.changedFields.length - localSelectedCount
                : 0;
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
                      <span
                        className={cn(
                          'text-[10px] font-semibold tabular-nums shrink-0 px-1.5 py-0.5 rounded',
                          isNoiseOnly
                            ? 'bg-success-soft text-success-text'
                            : 'text-text-muted'
                        )}
                      >
                        {isNoiseOnly
                          ? isRtl
                            ? 'بدون فرق فعلي'
                            : 'No real diff'
                          : isRtl
                          ? `${analysis.changedFields.length} فرق`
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
                  ) : isNoiseOnly ? (
                    <div className="px-2.5 py-2 rounded-md border border-success-border bg-success-soft text-[11px] text-success-text flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{analysis.summaryAr}</span>
                    </div>
                  ) : (
                    <>
                      <p className="text-[11px] text-text-secondary leading-relaxed">
                        {isMerging
                          ? isRtl
                            ? 'اضغط على القيمة التي تريد الاحتفاظ بها في كل حقل:'
                            : 'Tap the value you want to keep for each field:'
                          : analysis.summaryAr}
                      </p>
                      <div className="rounded-md border border-border-default overflow-hidden bg-bg-surface">
                        <div className="grid grid-cols-2 text-[10px] font-bold border-b border-border-default bg-bg-subtle">
                          <div className="px-2.5 py-1.5 flex items-center gap-1 border-e border-border-default min-w-0">
                            <Smartphone className="w-3 h-3 text-text-muted shrink-0" />
                            <span className="truncate">
                              {isRtl ? 'هذا الجهاز' : 'This device'}
                              {analysis.localUpdatedAt ? ` · ${formatConflictTimestamp(analysis.localUpdatedAt)}` : ''}
                            </span>
                            {analysis.newerSide === 'local' && (
                              <span className="ms-auto px-1 rounded bg-success-soft text-success-text text-[9px] shrink-0">
                                {isRtl ? 'الأحدث' : 'Newer'}
                              </span>
                            )}
                          </div>
                          <div className="px-2.5 py-1.5 flex items-center gap-1 min-w-0">
                            <Cloud className="w-3 h-3 text-text-muted shrink-0" />
                            <span className="truncate">
                              {isRtl ? 'السحابة' : 'Cloud'}
                              {analysis.remoteUpdatedAt ? ` · ${formatConflictTimestamp(analysis.remoteUpdatedAt)}` : ''}
                            </span>
                            {analysis.newerSide === 'remote' && (
                              <span className="ms-auto px-1 rounded bg-success-soft text-success-text text-[9px] shrink-0">
                                {isRtl ? 'الأحدث' : 'Newer'}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="divide-y divide-border-subtle">
                          {analysis.changedFields.map((field) => {
                            const localEmpty = field.localValue === 'غير محدد';
                            const remoteEmpty = field.remoteValue === 'غير محدد';
                            const pickedSide: SyncSide = mergeChoices[field.key] ?? 'remote';
                            if (isMerging) {
                              return (
                                <div key={field.key} className="text-[11px]" role="radiogroup" aria-label={field.label}>
                                  <div className="px-2.5 pt-1 text-[9.5px] font-bold text-text-muted">
                                    {field.label}
                                  </div>
                                  <div className="grid grid-cols-2">
                                    <button
                                      type="button"
                                      role="radio"
                                      aria-checked={pickedSide === 'local'}
                                      onClick={() =>
                                        setMergeChoices((prev) => ({ ...prev, [field.key]: 'local' }))
                                      }
                                      className={cn(
                                        'min-h-11 md:min-h-9 px-2.5 py-1.5 border-e border-border-subtle flex items-center gap-1.5 text-start transition-colors cursor-pointer',
                                        pickedSide === 'local'
                                          ? 'bg-primary/10 ring-1 ring-inset ring-primary/60 text-text-primary'
                                          : 'hover:bg-bg-subtle/70 text-text-secondary'
                                      )}
                                    >
                                      <Check
                                        className={cn(
                                          'w-3.5 h-3.5 shrink-0',
                                          pickedSide === 'local' ? 'text-primary opacity-100' : 'opacity-20'
                                        )}
                                      />
                                      <span
                                        dir="auto"
                                        className={cn(
                                          'break-words line-clamp-2 flex-1 min-w-0',
                                          localEmpty ? 'text-text-muted italic' : 'font-semibold'
                                        )}
                                      >
                                        {field.localValue}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      role="radio"
                                      aria-checked={pickedSide === 'remote'}
                                      onClick={() =>
                                        setMergeChoices((prev) => ({ ...prev, [field.key]: 'remote' }))
                                      }
                                      className={cn(
                                        'min-h-11 md:min-h-9 px-2.5 py-1.5 flex items-center gap-1.5 text-start transition-colors cursor-pointer',
                                        pickedSide === 'remote'
                                          ? 'bg-primary/10 ring-1 ring-inset ring-primary/60 text-text-primary'
                                          : 'hover:bg-bg-subtle/70 text-text-secondary'
                                      )}
                                    >
                                      <Check
                                        className={cn(
                                          'w-3.5 h-3.5 shrink-0',
                                          pickedSide === 'remote' ? 'text-primary opacity-100' : 'opacity-20'
                                        )}
                                      />
                                      <span
                                        dir="auto"
                                        className={cn(
                                          'break-words line-clamp-2 flex-1 min-w-0',
                                          remoteEmpty ? 'text-text-muted italic' : 'font-semibold'
                                        )}
                                      >
                                        {field.remoteValue}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div key={field.key} className="text-[11px]">
                                <div className="px-2.5 pt-1 text-[9.5px] font-bold text-text-muted">
                                  {field.label}
                                </div>
                                <div className="grid grid-cols-2 pb-1.5">
                                  <div
                                    dir="auto"
                                    className={cn(
                                      'px-2.5 border-e border-border-subtle break-words line-clamp-2',
                                      localEmpty
                                        ? 'text-text-muted italic'
                                        : 'font-semibold text-text-primary'
                                    )}
                                  >
                                    {field.localValue}
                                  </div>
                                  <div
                                    dir="auto"
                                    className={cn(
                                      'px-2.5 break-words line-clamp-2',
                                      remoteEmpty
                                        ? 'text-text-muted italic'
                                        : 'font-semibold text-text-primary'
                                    )}
                                  >
                                    {field.remoteValue}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Per-conflict Actions */}
                  {isNoiseOnly ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResolveOne(conflict.key, autoChoice)}
                      className="w-full min-h-10 md:min-h-8 px-3 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isRtl
                          ? `تسوية تلقائية (${autoChoice === 'local' ? 'نسخة الجهاز الأحدث' : 'نسخة السحابة الأحدث'})`
                          : `Auto-resolve (${autoChoice === 'local' ? 'newer local' : 'newer cloud'})`}
                      </span>
                    </button>
                  ) : isMerging ? (
                    <div className="grid grid-cols-3 gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={cancelMerge}
                        className="min-h-10 md:min-h-8 px-2.5 rounded-md border border-border-strong bg-bg-surface hover:bg-bg-subtle text-[11px] font-bold inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        {isRtl ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveMerge(conflict.key)}
                        className="col-span-2 min-h-10 md:min-h-8 px-2.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <GitMerge className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isRtl
                            ? `حفظ الدمج (${localSelectedCount} جهاز · ${remoteSelectedCount} سحابة)`
                            : `Save merge (${localSelectedCount} local · ${remoteSelectedCount} cloud)`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-0.5">
                      <div className="grid grid-cols-2 gap-2">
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
                      {canMerge && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startMerge(conflict.key, analysis)}
                          className="w-full min-h-10 md:min-h-8 px-2.5 rounded-md border border-primary/40 bg-primary/5 hover:bg-primary/10 text-primary text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          <span>{isRtl ? 'دمج النسختين' : 'Merge both'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </ResponsiveOverlay>
  );
};
