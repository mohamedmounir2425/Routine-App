import { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  GitCompareArrows,
  GitMerge,
  HeartPulse,
  Home,
  Laptop,
  Layers,
  Loader2,
  MoonStar,
  Settings2,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import { db, type SyncConflict } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import {
  resolveSyncConflict,
  resolveSyncConflictMerged,
  resolveSyncConflictsBulk,
} from '../../../db/versionedSync';
import type { SyncSide } from '../../../db/syncMerge';
import { useAuth } from '../../../context/AuthContext';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import {
  analyzeSyncConflict,
  buildDefaultMergeChoices,
  formatConflictTimestamp,
  type ConflictAnalysis,
  type ConflictEntityCategory,
} from './syncConflictDiff';

function EntityCategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: ConflictEntityCategory;
  className?: string;
}) {
  switch (category) {
    case 'work':
      return <Layers className={className} strokeWidth={1.9} />;
    case 'settings':
      return <Settings2 className={className} strokeWidth={1.9} />;
    case 'plans':
      return <Target className={className} strokeWidth={1.9} />;
    case 'home':
      return <Home className={className} strokeWidth={1.9} />;
    case 'finance':
      return <Wallet className={className} strokeWidth={1.9} />;
    case 'worship':
      return <MoonStar className={className} strokeWidth={1.9} />;
    case 'health':
      return <HeartPulse className={className} strokeWidth={1.9} />;
    default:
      return <GitCompareArrows className={className} strokeWidth={1.9} />;
  }
}

export function SyncConflictsSettings() {
  const [items, setItems] = useState<SyncConflict[]>([]);
  const [busyKey, setBusyKey] = useState<string>('');
  const [expandedUnchanged, setExpandedUnchanged] = useState<Record<string, boolean>>({});
  const [bulkConfirm, setBulkConfirm] = useState<'local' | 'remote' | null>(null);
  const [mergingKey, setMergingKey] = useState<string | null>(null);
  const [mergeChoices, setMergeChoices] = useState<Record<string, SyncSide>>({});
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    tone: 'success' | 'warning' | 'danger';
  } | null>(null);
  const { triggerSync } = useAuth();

  useEffect(() => {
    const subscription = liveQuery(() => db.syncConflicts.toArray()).subscribe({
      next: (rows) => setItems(rows),
      error: () =>
        setStatusMessage({
          text: 'تعذر تحميل تعارضات المزامنة. أعد فتح الإعدادات.',
          tone: 'danger',
        }),
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (bulkConfirm !== null && busyKey !== '__bulk__' && items.length < 2) {
      setBulkConfirm(null);
    }
  }, [items.length, bulkConfirm, busyKey]);

  const analyzedItems = useMemo(
    () =>
      items.map((item) => ({
        item,
        analysis: analyzeSyncConflict(item),
      })),
    [items]
  );

  const choose = async (item: SyncConflict, choice: 'local' | 'remote') => {
    if (!CURRENT_WORKSPACE.startsWith('user:') || busyKey) return;
    setBusyKey(item.key);
    setStatusMessage(null);
    try {
      await resolveSyncConflict(db, CURRENT_WORKSPACE.slice(5), item.key, choice);
      const syncResult = await triggerSync();
      if (syncResult.status === 'synced') {
        setStatusMessage({
          text:
            choice === 'local'
              ? 'تم اعتماد نسخة هذا الجهاز ومزامنتها مع السحابة بنجاح.'
              : 'تم اعتماد نسخة السحابة وتحديث هذا الجهاز بنجاح.',
          tone: 'success',
        });
      } else if (syncResult.status === 'skipped') {
        setStatusMessage({
          text: 'تم حفظ اختيارك على هذا الجهاز، وسيُرفع تلقائياً عند توفر الاتصال أو انتهاء المزامنة الحالية.',
          tone: 'warning',
        });
      } else {
        setStatusMessage({
          text: syncResult.error || 'تم حفظ اختيارك محلياً، لكن تعذرت المزامنة مع السحابة. أعد المحاولة.',
          tone: 'warning',
        });
      }
    } catch (error) {
      setStatusMessage({
        text: error instanceof Error ? error.message : 'تعذر حفظ الاختيار',
        tone: 'danger',
      });
    } finally {
      setBusyKey('');
    }
  };

  const startMerge = (key: string, analysis: ConflictAnalysis) => {
    setMergingKey(key);
    setMergeChoices(buildDefaultMergeChoices(analysis.changedFields, analysis.newerSide));
  };

  const cancelMerge = () => {
    setMergingKey(null);
    setMergeChoices({});
  };

  const saveMerge = async (item: SyncConflict) => {
    if (!CURRENT_WORKSPACE.startsWith('user:') || busyKey) return;
    setBusyKey(item.key);
    setStatusMessage(null);
    try {
      await resolveSyncConflictMerged(db, CURRENT_WORKSPACE.slice(5), item.key, mergeChoices);
      setMergingKey(null);
      setMergeChoices({});
      const syncResult = await triggerSync();
      if (syncResult.status === 'synced') {
        setStatusMessage({
          text: 'تم دمج النسختين وحفظهما ومزامنتهما مع السحابة بنجاح.',
          tone: 'success',
        });
      } else if (syncResult.status === 'skipped') {
        setStatusMessage({
          text: 'تم حفظ الدمج على هذا الجهاز، وسيُرفع تلقائياً عند توفر الاتصال.',
          tone: 'warning',
        });
      } else {
        setStatusMessage({
          text: syncResult.error || 'تم حفظ الدمج محلياً، لكن تعذرت المزامنة. أعد المحاولة.',
          tone: 'warning',
        });
      }
    } catch (error) {
      setStatusMessage({
        text: error instanceof Error ? error.message : 'تعذر دمج النسختين',
        tone: 'danger',
      });
    } finally {
      setBusyKey('');
    }
  };

  const resolveAll = async (choice: 'local' | 'remote') => {
    if (!CURRENT_WORKSPACE.startsWith('user:') || busyKey || items.length === 0) return;
    setBusyKey('__bulk__');
    setStatusMessage(null);
    const uid = CURRENT_WORKSPACE.slice(5);
    const targetKeys = items.map((item) => item.key);
    try {
      const { resolved, errors } = await resolveSyncConflictsBulk(db, uid, targetKeys, choice);
      const syncResult = await triggerSync();
      if (errors.length > 0) {
        setStatusMessage({
          text: `تم حل ${resolved} من ${targetKeys.length} تعارضات. ${errors[0]}`,
          tone: 'warning',
        });
      } else if (syncResult.status === 'synced') {
        setStatusMessage({
          text:
            choice === 'local'
              ? `تم اعتماد نسخة هذا الجهاز لعدد ${resolved} تعارضات ومزامنتها بنجاح.`
              : `تم اعتماد نسخة السحابة لعدد ${resolved} تعارضات وتحديث هذا الجهاز بنجاح.`,
          tone: 'success',
        });
      } else if (syncResult.status === 'skipped') {
        setStatusMessage({
          text: `تم حفظ اختيارك لعدد ${resolved} تعارضات محلياً، وستُرفع تلقائياً عند توفر الاتصال.`,
          tone: 'warning',
        });
      } else {
        setStatusMessage({
          text: syncResult.error || `تم حفظ اختيارك لعدد ${resolved} تعارضات محلياً، لكن تعذرت المزامنة.`,
          tone: 'warning',
        });
      }
    } catch (error) {
      setStatusMessage({
        text: error instanceof Error ? error.message : 'تعذر حفظ الاختيارات',
        tone: 'danger',
      });
    } finally {
      setBusyKey('');
      setBulkConfirm(null);
    }
  };

  const downloadConflictJson = (item: SyncConflict) => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `lifeos-conflict-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (items.length === 0 && !statusMessage) return null;

  return (
    <section
      id="sync-conflicts-section"
      dir="rtl"
      className="rounded-xl border border-warning-border bg-bg-surface shadow-sm overflow-hidden scroll-mt-20"
    >
      {/* Top Header Bar */}
      <div className="p-4 sm:p-5 border-b border-border-default bg-warning-soft/40 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-warning-soft border border-warning-border text-warning-text flex items-center justify-center shrink-0">
            <GitCompareArrows className="w-4.5 h-4.5" strokeWidth={2} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-text-primary leading-tight">
                تعارضات المزامنة
              </h3>
              {items.length > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-warning-soft border border-warning-border text-warning-text text-xs font-bold tabular-nums">
                  {items.length}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              النظام حفظ النسختين بدون حذف أي تعديل. قارن الاختلافات المظلّلة واختر النسخة التي تريد اعتمادها.
            </p>
          </div>
        </div>

        {items.length > 1 && (
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => setBulkConfirm('remote')}
              className="min-h-11 md:min-h-9 px-3 rounded-lg border border-border-default bg-bg-surface hover:bg-bg-subtle text-xs font-semibold text-text-primary inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-space-text shrink-0" strokeWidth={1.9} />
              <span>اعتماد السحابة للكل</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => setBulkConfirm('local')}
              className="min-h-11 md:min-h-9 px-3 rounded-lg border border-border-default bg-bg-surface hover:bg-bg-subtle text-xs font-semibold text-text-primary inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Laptop className="w-3.5 h-3.5 text-info-text shrink-0" strokeWidth={1.9} />
              <span>اعتماد الجهاز للكل</span>
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          role="status"
          className={cn(
            'mx-4 sm:mx-5 mt-4 px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm flex items-center gap-2',
            statusMessage.tone === 'success' &&
              'bg-success-soft border-success-border text-success-text',
            statusMessage.tone === 'warning' &&
              'bg-warning-soft border-warning-border text-warning-text',
            statusMessage.tone === 'danger' &&
              'bg-danger-soft border-danger-border text-danger-text'
          )}
        >
          {statusMessage.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2} />
          )}
          <span className="leading-relaxed">{statusMessage.text}</span>
        </div>
      )}

      {/* Conflict Cards List */}
      {analyzedItems.length > 0 && (
        <div className="p-4 sm:p-5 space-y-4">
          {analyzedItems.map(({ item, analysis }) => {
            const isItemBusy = busyKey === item.key || busyKey === '__bulk__';
            const isUnchangedOpen = Boolean(expandedUnchanged[item.key]);
            const isDeleteConflict = analysis.kind !== 'edit_vs_edit';
            const canMerge = analysis.kind === 'edit_vs_edit' && analysis.changedFields.length >= 2;
            const isMerging = canMerge && mergingKey === item.key;
            const localSelectedCount = isMerging
              ? analysis.changedFields.filter((f) => (mergeChoices[f.key] ?? 'remote') === 'local').length
              : 0;
            const remoteSelectedCount = isMerging
              ? analysis.changedFields.length - localSelectedCount
              : 0;

            return (
              <article
                key={item.key}
                className="rounded-xl border border-border-default bg-bg-subtle/40 overflow-hidden"
              >
                {/* Card Header */}
                <div className="px-3.5 py-3 sm:px-4 border-b border-border-subtle bg-bg-surface flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-bg-subtle border border-border-subtle text-text-secondary flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                      <EntityCategoryIcon category={analysis.entityCategory} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded-md border border-border-subtle bg-bg-subtle text-[11px] font-semibold text-text-secondary">
                          {analysis.entityLabel}
                        </span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1',
                            isDeleteConflict
                              ? 'bg-danger-soft border-danger-border text-danger-text'
                              : 'bg-warning-soft border-warning-border text-warning-text'
                          )}
                        >
                          {analysis.kind === 'local_edit_vs_remote_deleted'
                            ? 'محذوفة على السحابة'
                            : analysis.kind === 'local_deleted_vs_remote_edit'
                            ? 'محذوفة على هذا الجهاز'
                            : 'تعديل متزامن'}
                        </span>
                        {analysis.kind === 'edit_vs_edit' && analysis.changedFields.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-bg-subtle border border-border-subtle text-[11px] font-medium text-text-muted tabular-nums">
                            {analysis.changedFields.length === 1
                              ? 'اختلاف واحد'
                              : `${analysis.changedFields.length} اختلافات`}
                          </span>
                        )}
                      </div>
                      <h4
                        dir="auto"
                        className="text-sm sm:text-base font-bold text-text-primary break-words text-start"
                      >
                        {analysis.title}
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => downloadConflictJson(item)}
                    className="min-h-11 md:min-h-8 px-2.5 rounded-md border border-border-subtle bg-bg-surface hover:bg-bg-subtle text-xs font-medium text-text-secondary hover:text-text-primary inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer self-stretch sm:self-center"
                    title="تنزيل نسخة احتياطية للنسختين بصيغة JSON"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
                    <span>تنزيل JSON</span>
                  </button>
                </div>

                {/* Plain-Arabic Summary & Timestamp Strip */}
                <div className="px-3.5 py-2.5 sm:px-4 border-b border-border-subtle bg-bg-subtle/60 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {analysis.summaryAr}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted tabular-nums shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-bg-surface border border-border-subtle">
                      <Laptop className="w-3 h-3 text-info-text shrink-0" strokeWidth={2} />
                      <span>جهازك: {formatConflictTimestamp(analysis.localUpdatedAt)}</span>
                      {analysis.newerSide === 'local' && (
                        <span className="px-1.5 py-px rounded-md bg-success-soft text-success-text font-bold text-[10px]">
                          الأحدث
                        </span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-bg-surface border border-border-subtle">
                      <Cloud className="w-3 h-3 text-space-text shrink-0" strokeWidth={2} />
                      <span>السحابة: {formatConflictTimestamp(analysis.remoteUpdatedAt)}</span>
                      {analysis.newerSide === 'remote' && (
                        <span className="px-1.5 py-px rounded-md bg-success-soft text-success-text font-bold text-[10px]">
                          الأحدث
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Diff Body */}
                <div className="p-3.5 sm:p-4 space-y-3">
                  {analysis.kind === 'edit_vs_edit' ? (
                    analysis.changedFields.length > 0 ? (
                      <>
                        {isMerging && (
                          <p className="text-xs font-semibold text-primary">
                            اضغط على القيمة التي تريد الاحتفاظ بها في كل حقل:
                          </p>
                        )}
                        {/* Desktop: GitHub-style 3-column diff table */}
                        <div className="hidden sm:block rounded-lg border border-border-default bg-bg-surface overflow-hidden">
                          <table className="w-full table-fixed text-start border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-border-default bg-bg-subtle/80 text-text-secondary">
                                <th className="py-2 px-3 font-semibold text-start w-1/4">الحقل</th>
                                <th className="py-2 px-3 font-semibold text-start w-[37.5%] border-s border-border-subtle">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Laptop className="w-3.5 h-3.5 text-info-text" strokeWidth={2} />
                                    نسخة هذا الجهاز
                                  </span>
                                </th>
                                <th className="py-2 px-3 font-semibold text-start w-[37.5%] border-s border-border-subtle">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Cloud className="w-3.5 h-3.5 text-space-text" strokeWidth={2} />
                                    نسخة السحابة
                                  </span>
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle">
                              {analysis.changedFields.map((field) => {
                                const pickedSide: SyncSide = mergeChoices[field.key] ?? 'remote';
                                return (
                                  <tr key={field.key} className="align-top">
                                    <td className="py-2.5 px-3 font-semibold text-text-primary break-words">
                                      {field.label}
                                    </td>
                                    <td
                                      className={cn(
                                        'border-s border-border-subtle text-text-primary',
                                        isMerging ? 'p-0' : 'py-2.5 px-3 bg-info-soft/45'
                                      )}
                                    >
                                      {isMerging ? (
                                        <button
                                          type="button"
                                          role="radio"
                                          aria-checked={pickedSide === 'local'}
                                          onClick={() =>
                                            setMergeChoices((prev) => ({ ...prev, [field.key]: 'local' }))
                                          }
                                          className={cn(
                                            'w-full min-h-10 py-2.5 px-3 flex items-start gap-2 text-start transition-colors cursor-pointer',
                                            pickedSide === 'local'
                                              ? 'bg-primary/10 ring-1 ring-inset ring-primary/60'
                                              : 'bg-info-soft/20 hover:bg-bg-subtle/70 text-text-secondary'
                                          )}
                                        >
                                          <Check
                                            className={cn(
                                              'w-3.5 h-3.5 shrink-0 mt-0.5',
                                              pickedSide === 'local' ? 'text-primary opacity-100' : 'opacity-20'
                                            )}
                                          />
                                          <span dir="auto" className="block break-words [overflow-wrap:anywhere] text-start leading-relaxed flex-1 min-w-0">
                                            {field.localValue}
                                          </span>
                                        </button>
                                      ) : (
                                        <span dir="auto" className="block break-words [overflow-wrap:anywhere] text-start leading-relaxed">
                                          {field.localValue}
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className={cn(
                                        'border-s border-border-subtle text-text-primary',
                                        isMerging ? 'p-0' : 'py-2.5 px-3 bg-space-soft/45'
                                      )}
                                    >
                                      {isMerging ? (
                                        <button
                                          type="button"
                                          role="radio"
                                          aria-checked={pickedSide === 'remote'}
                                          onClick={() =>
                                            setMergeChoices((prev) => ({ ...prev, [field.key]: 'remote' }))
                                          }
                                          className={cn(
                                            'w-full min-h-10 py-2.5 px-3 flex items-start gap-2 text-start transition-colors cursor-pointer',
                                            pickedSide === 'remote'
                                              ? 'bg-primary/10 ring-1 ring-inset ring-primary/60'
                                              : 'bg-space-soft/20 hover:bg-bg-subtle/70 text-text-secondary'
                                          )}
                                        >
                                          <Check
                                            className={cn(
                                              'w-3.5 h-3.5 shrink-0 mt-0.5',
                                              pickedSide === 'remote' ? 'text-primary opacity-100' : 'opacity-20'
                                            )}
                                          />
                                          <span dir="auto" className="block break-words [overflow-wrap:anywhere] text-start leading-relaxed flex-1 min-w-0">
                                            {field.remoteValue}
                                          </span>
                                        </button>
                                      ) : (
                                        <span dir="auto" className="block break-words [overflow-wrap:anywhere] text-start leading-relaxed">
                                          {field.remoteValue}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile: Stacked per-field diff cards (zero horizontal scrolling) */}
                        <div className="sm:hidden space-y-2.5">
                          {analysis.changedFields.map((field) => {
                            const pickedSide: SyncSide = mergeChoices[field.key] ?? 'remote';
                            return (
                              <div
                                key={field.key}
                                className="rounded-lg border border-border-default bg-bg-surface overflow-hidden"
                                role={isMerging ? 'radiogroup' : undefined}
                                aria-label={isMerging ? field.label : undefined}
                              >
                                <div className="px-3 py-1.5 border-b border-border-subtle bg-bg-subtle/70 text-xs font-bold text-text-primary">
                                  {field.label}
                                </div>
                                <div className="divide-y divide-border-subtle">
                                  {isMerging ? (
                                    <>
                                      <button
                                        type="button"
                                        role="radio"
                                        aria-checked={pickedSide === 'local'}
                                        onClick={() =>
                                          setMergeChoices((prev) => ({ ...prev, [field.key]: 'local' }))
                                        }
                                        className={cn(
                                          'w-full min-h-11 px-3 py-2 text-start space-y-0.5 transition-colors cursor-pointer',
                                          pickedSide === 'local'
                                            ? 'bg-primary/10 ring-1 ring-inset ring-primary/60'
                                            : 'bg-info-soft/20'
                                        )}
                                      >
                                        <span className="text-[11px] font-semibold text-info-text inline-flex items-center gap-1">
                                          <Check className={cn('w-3 h-3', pickedSide === 'local' ? 'text-primary opacity-100' : 'opacity-20')} />
                                          <Laptop className="w-3 h-3" strokeWidth={2} />
                                          هذا الجهاز
                                        </span>
                                        <p dir="auto" className="text-xs text-text-primary break-words text-start leading-relaxed">
                                          {field.localValue}
                                        </p>
                                      </button>
                                      <button
                                        type="button"
                                        role="radio"
                                        aria-checked={pickedSide === 'remote'}
                                        onClick={() =>
                                          setMergeChoices((prev) => ({ ...prev, [field.key]: 'remote' }))
                                        }
                                        className={cn(
                                          'w-full min-h-11 px-3 py-2 text-start space-y-0.5 transition-colors cursor-pointer',
                                          pickedSide === 'remote'
                                            ? 'bg-primary/10 ring-1 ring-inset ring-primary/60'
                                            : 'bg-space-soft/20'
                                        )}
                                      >
                                        <span className="text-[11px] font-semibold text-space-text inline-flex items-center gap-1">
                                          <Check className={cn('w-3 h-3', pickedSide === 'remote' ? 'text-primary opacity-100' : 'opacity-20')} />
                                          <Cloud className="w-3 h-3" strokeWidth={2} />
                                          السحابة
                                        </span>
                                        <p dir="auto" className="text-xs text-text-primary break-words text-start leading-relaxed">
                                          {field.remoteValue}
                                        </p>
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <div className="px-3 py-2 bg-info-soft/45 space-y-0.5">
                                        <span className="text-[11px] font-semibold text-info-text inline-flex items-center gap-1">
                                          <Laptop className="w-3 h-3" strokeWidth={2} />
                                          هذا الجهاز
                                        </span>
                                        <p dir="auto" className="text-xs text-text-primary break-words text-start leading-relaxed">
                                          {field.localValue}
                                        </p>
                                      </div>
                                      <div className="px-3 py-2 bg-space-soft/45 space-y-0.5">
                                        <span className="text-[11px] font-semibold text-space-text inline-flex items-center gap-1">
                                          <Cloud className="w-3 h-3" strokeWidth={2} />
                                          السحابة
                                        </span>
                                        <p dir="auto" className="text-xs text-text-primary break-words text-start leading-relaxed">
                                          {field.remoteValue}
                                        </p>
                                      </div>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="rounded-lg border border-info-border bg-info-soft/40 px-3.5 py-2.5 text-xs text-info-text leading-relaxed">
                        البيانات الظاهرة متطابقة بين النسختين؛ يمكنك اعتماد نسخة السحابة لإنهاء التعارض بأمان.
                      </div>
                    )
                  ) : (
                    /* Delete vs Edit Conflict Cards */
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['local', 'remote'] as const).map((side) => {
                        const isDeleted =
                          side === 'local'
                            ? analysis.kind === 'local_deleted_vs_remote_edit'
                            : analysis.kind === 'local_edit_vs_remote_deleted';
                        return (
                          <div
                            key={side}
                            className={cn(
                              'rounded-lg border p-3.5 space-y-2.5',
                              isDeleted
                                ? 'bg-danger-soft/45 border-danger-border'
                                : 'bg-bg-surface border-border-default'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-text-primary inline-flex items-center gap-1.5">
                                {side === 'local' ? (
                                  <Laptop className="w-3.5 h-3.5 text-info-text" strokeWidth={2} />
                                ) : (
                                  <Cloud className="w-3.5 h-3.5 text-space-text" strokeWidth={2} />
                                )}
                                {side === 'local' ? 'نسخة هذا الجهاز' : 'نسخة السحابة'}
                              </span>
                              {analysis.newerSide === side && !isDeleted && (
                                <span className="px-1.5 py-0.5 rounded-md bg-success-soft text-success-text text-[10px] font-bold">
                                  الأحدث
                                </span>
                              )}
                            </div>

                            {isDeleted ? (
                              <div className="flex items-start gap-2 text-xs text-danger-text leading-relaxed">
                                <Trash2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.9} />
                                <span>
                                  {side === 'local'
                                    ? 'تم حذف هذا العنصر من هذا الجهاز.'
                                    : 'تم حذف هذا العنصر من السحابة (من جهاز آخر).'}
                                </span>
                              </div>
                            ) : (
                              <dl className="space-y-1.5 text-xs">
                                {analysis.previewFields.length > 0 ? (
                                  analysis.previewFields.map((f) => (
                                    <div key={f.key} className="flex items-start gap-1.5">
                                      <dt className="text-text-muted shrink-0">{f.label}:</dt>
                                      <dd dir="auto" className="text-text-primary break-words text-start min-w-0">
                                        {f.value}
                                      </dd>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-text-secondary">العنصر موجود ومحتفظ ببياناته.</p>
                                )}
                              </dl>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Collapsible Unchanged Fields */}
                  {analysis.kind === 'edit_vs_edit' && analysis.unchangedFields.length > 0 && (
                    <div className="rounded-lg border border-border-subtle bg-bg-surface/60 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedUnchanged((prev) => ({
                            ...prev,
                            [item.key]: !prev[item.key],
                          }))
                        }
                        className="w-full min-h-11 md:min-h-9 px-3 flex items-center justify-between gap-2 text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-bg-subtle/60 transition-colors cursor-pointer"
                      >
                        <span className="tabular-nums">
                          عرض الحقول المتطابقة ({analysis.unchangedFields.length})
                        </span>
                        {isUnchangedOpen ? (
                          <ChevronUp className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" />
                        )}
                      </button>
                      {isUnchangedOpen && (
                        <div className="px-3 pb-3 pt-1 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                          {analysis.unchangedFields.map((field) => (
                            <div key={field.key} className="flex items-start gap-1.5 py-0.5 min-w-0">
                              <span className="text-text-muted shrink-0">{field.label}:</span>
                              <span dir="auto" className="text-text-secondary break-words text-start min-w-0">
                                {field.localValue}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Decision Footer */}
                  {isMerging ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={cancelMerge}
                        className="min-h-11 px-4 py-2.5 rounded-lg border border-border-strong bg-bg-surface hover:bg-bg-subtle text-xs sm:text-sm font-bold text-text-primary inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void saveMerge(item)}
                        className="sm:col-span-2 min-h-11 px-4 py-2.5 rounded-lg bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isItemBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <GitMerge className="w-4 h-4 shrink-0" strokeWidth={2} />
                        )}
                        <span>
                          {`حفظ الدمج (${localSelectedCount} جهاز · ${remoteSelectedCount} سحابة)`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => void choose(item, 'local')}
                          className={cn(
                            'min-h-11 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer border',
                            item.local
                              ? analysis.newerSide === 'local'
                                ? 'bg-space-primary hover:bg-space-primary-hover text-space-primary-fg border-transparent'
                                : 'bg-bg-surface hover:bg-bg-subtle text-text-primary border-border-strong'
                              : 'bg-danger-soft hover:bg-danger-soft/80 text-danger-text border-danger-border'
                          )}
                        >
                          {isItemBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          ) : item.local ? (
                            <Laptop className="w-4 h-4 shrink-0" strokeWidth={2} />
                          ) : (
                            <Trash2 className="w-4 h-4 shrink-0" strokeWidth={2} />
                          )}
                          <span>
                            {item.local ? 'الاحتفاظ بنسخة هذا الجهاز' : 'اعتماد الحذف من الجهاز'}
                          </span>
                          {item.local && analysis.newerSide === 'local' && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-bg-overlay/20 text-[10px] font-bold">
                              <Check className="w-3 h-3" strokeWidth={2.5} />
                              الأحدث
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => void choose(item, 'remote')}
                          className={cn(
                            'min-h-11 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer border',
                            item.remote && !item.remoteDeleted
                              ? analysis.newerSide === 'remote'
                                ? 'bg-space-primary hover:bg-space-primary-hover text-space-primary-fg border-transparent'
                                : 'bg-bg-surface hover:bg-bg-subtle text-text-primary border-border-strong'
                              : 'bg-danger-soft hover:bg-danger-soft/80 text-danger-text border-danger-border'
                          )}
                        >
                          {isItemBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          ) : item.remote && !item.remoteDeleted ? (
                            <Cloud className="w-4 h-4 shrink-0" strokeWidth={2} />
                          ) : (
                            <Trash2 className="w-4 h-4 shrink-0" strokeWidth={2} />
                          )}
                          <span>
                            {item.remote && !item.remoteDeleted
                              ? 'اعتماد نسخة السحابة'
                              : 'حذفها من هذا الجهاز أيضاً'}
                          </span>
                          {item.remote && !item.remoteDeleted && analysis.newerSide === 'remote' && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-bg-overlay/20 text-[10px] font-bold">
                              <Check className="w-3 h-3" strokeWidth={2.5} />
                              الأحدث
                            </span>
                          )}
                        </button>
                      </div>
                      {canMerge && (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => startMerge(item.key, analysis)}
                          className="w-full min-h-11 px-4 py-2 rounded-lg border border-primary/40 bg-primary/5 hover:bg-primary/10 text-primary text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <GitMerge className="w-4 h-4 shrink-0" strokeWidth={2} />
                          <span>دمج النسختين</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmOverlay
        open={bulkConfirm !== null}
        dir="rtl"
        tone={bulkConfirm === 'remote' ? 'warning' : 'primary'}
        busy={busyKey === '__bulk__'}
        title={
          bulkConfirm === 'remote'
            ? `اعتماد نسخة السحابة لـ ${items.length} تعارضات؟`
            : `اعتماد نسخة هذا الجهاز لـ ${items.length} تعارضات؟`
        }
        description={
          bulkConfirm === 'remote'
            ? 'سيتم استبدال تعديلات هذا الجهاز (أو حذف العناصر المحذوفة على السحابة) لكل التعارضات الحالية.'
            : 'سيتم رفع نسخ هذا الجهاز فوق نسخ السحابة لكل التعارضات الحالية.'
        }
        confirmLabel={
          bulkConfirm === 'remote' ? 'نعم، اعتماد السحابة للكل' : 'نعم، اعتماد الجهاز للكل'
        }
        cancelLabel="إلغاء"
        onConfirm={() => {
          if (bulkConfirm) void resolveAll(bulkConfirm);
        }}
        onCancel={() => setBulkConfirm(null)}
      />
    </section>
  );
}
