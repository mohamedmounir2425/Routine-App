import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Copy,
  Folder,
  List,
  Loader2,
  Paperclip,
  Users,
} from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import type {
  WorkTransferDestination,
  WorkTransferMode,
  WorkTransferRequest,
  WorkTransferStep,
} from '../sharing/workTransferService';
import { WorkCompactSelect, type WorkCompactSelectOption } from './WorkCompactSelect';

interface WorkTransferModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dir: 'ltr' | 'rtl';
  request: WorkTransferRequest | null;
  destinations: WorkTransferDestination[];
  onConfirm: (params: {
    mode: WorkTransferMode;
    target: WorkTransferDestination;
    onProgress: (step: WorkTransferStep) => void;
  }) => Promise<{ success: boolean; error?: string }>;
}

function getStepLabel(step: WorkTransferStep | null, dir: 'ltr' | 'rtl'): string {
  const isRtl = dir === 'rtl';
  switch (step) {
    case 'syncing_source':
      return isRtl ? 'جارٍ مزامنة التغييرات المحلية قبل النقل...' : 'Syncing local changes before transfer...';
    case 'copying_records':
      return isRtl ? '1/3 جارٍ نسخ القائمة والمهام إلى الوجهة...' : '1/3 Copying records to destination...';
    case 'copying_attachments':
      return isRtl ? '2/3 جارٍ نسخ المرفقات بأمان إلى مسار المالك الجديد...' : '2/3 Copying attachments to destination storage...';
    case 'cleaning_source':
      return isRtl ? '3/3 جارٍ تنظيف المصدر وحذف النسخة القديمة...' : '3/3 Cleaning up source records...';
    case 'refreshing':
      return isRtl ? 'جارٍ تحديث المساحة...' : 'Refreshing workspace...';
    case 'done':
      return isRtl ? 'تم بنجاح!' : 'Done!';
    default:
      return '';
  }
}

export const WorkTransferModal: React.FC<WorkTransferModalProps> = ({
  open,
  onOpenChange,
  dir,
  request,
  destinations,
  onConfirm,
}) => {
  const isRtl = dir === 'rtl';
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [mode, setMode] = useState<WorkTransferMode>('move');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<WorkTransferStep | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !request) return;
    setErrorMsg(null);
    setStep(null);
    setBusy(false);
    setMode(request.canMoveSource ? 'move' : 'copy');
    if (request.initialTarget) {
      setSelectedKey(request.initialTarget.key);
    } else {
      const firstOther = destinations.find(
        (d) =>
          !(
            d.ownerId === request.sourceOwnerId &&
            d.folderId === (request.entityKind === 'folder' ? request.sourceId : null)
          )
      );
      setSelectedKey(firstOther?.key ?? destinations[0]?.key ?? '');
    }
  }, [open, request, destinations]);

  const selectedTarget = useMemo(
    () =>
      destinations.find((d) => d.key === selectedKey) ??
      (request?.initialTarget?.key === selectedKey ? request.initialTarget : undefined),
    [destinations, selectedKey, request]
  );

  const selectOptions = useMemo<WorkCompactSelectOption[]>(
    () =>
      destinations.map((dest) => ({
        value: dest.key,
        label: dest.label,
        sublabel: dest.sublabel,
        color: dest.color,
        icon: dest.isFolder ? (
          <Folder className="w-3.5 h-3.5" style={{ color: dest.color }} />
        ) : dest.isShared ? (
          <Users className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
        ) : undefined,
        group: dest.isShared
          ? isRtl
            ? 'المساحات المشتركة'
            : 'Shared Spaces'
          : isRtl
          ? 'مساحاتي'
          : 'My Spaces',
      })),
    [destinations, isRtl]
  );

  if (!request) return null;

  const isCrossOwner = Boolean(selectedTarget && selectedTarget.ownerId !== request.sourceOwnerId);
  const entityLabel =
    request.entityKind === 'folder'
      ? isRtl ? 'المجلد' : 'Folder'
      : isRtl ? 'القائمة' : 'List';

  const handleSubmit = async () => {
    if (!selectedTarget || busy) return;
    setBusy(true);
    setErrorMsg(null);
    setStep('syncing_source');
    try {
      const res = await onConfirm({
        mode,
        target: selectedTarget,
        onProgress: (nextStep) => setStep(nextStep),
      });
      if (!res.success) {
        setErrorMsg(res.error || (isRtl ? 'تعذر تنفيذ العملية.' : 'Operation failed.'));
        setStep(null);
        return;
      }
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      dir={dir}
      kind="details"
      title={
        isRtl
          ? `نقل أو نسخ ${entityLabel} عبر المساحات`
          : `Move or Copy ${entityLabel}`
      }
      bodyClassName="py-3 space-y-4"
    >
      {/* Source summary */}
      <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center justify-center shrink-0">
            {request.entityKind === 'folder' ? (
              <Folder className="w-4 h-4" />
            ) : (
              <List className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <div dir="auto" className="text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
              {request.sourceTitle}
            </div>
            <div className="text-[11px] text-[var(--cu-text-muted)] flex flex-wrap items-center gap-1.5">
              <span>{request.sourceOwnerName}</span>
              <span>·</span>
              <span className="tabular-nums">
                {request.taskCount} {isRtl ? 'مهمة' : request.taskCount === 1 ? 'task' : 'tasks'}
              </span>
              {request.attachmentCount > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                    <Paperclip className="w-3 h-3" />
                    {request.attachmentCount}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Destination picker */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-[var(--cu-text-secondary)] block">
          {isRtl ? 'الوجهة (المساحة أو المجلد)' : 'Destination Space or Folder'}
        </label>
        <WorkCompactSelect
          dir={dir}
          variant="bordered"
          value={selectedKey}
          onChange={setSelectedKey}
          options={selectOptions}
          searchable
          disabled={busy}
          menuWidth={320}
          placeholder={isRtl ? 'اختر الوجهة...' : 'Choose destination...'}
          className="w-full min-h-10"
        />
      </div>

      {/* Mode cards */}
      <div className="space-y-2">
        <span className="text-xs font-bold text-[var(--cu-text-secondary)] block">
          {isRtl ? 'نوع العملية' : 'Action'}
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy || !request.canMoveSource}
            onClick={() => setMode('move')}
            className={cn(
              'p-3 rounded-lg border text-start transition-colors space-y-1',
              !request.canMoveSource
                ? 'border-[var(--cu-border)] opacity-50 cursor-not-allowed'
                : mode === 'move'
                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] cursor-pointer'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)] cursor-pointer'
            )}
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--cu-text-primary)]">
              <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
              <span>{isRtl ? 'نقل (تحويل الملكية)' : 'Move (Transfer)'}</span>
            </div>
            <p className="m-0 text-[11px] leading-snug text-[var(--cu-text-muted)]">
              {!request.canMoveSource
                ? isRtl
                  ? 'غير متاح — صلاحيتك على المصدر للعرض فقط.'
                  : 'Unavailable — source is view-only.'
                : isRtl
                ? 'ينسخ كل البيانات والمرفقات للوجهة ثم يحذف المصدر بأمان.'
                : 'Transfers everything & attachments to destination, then removes source.'}
            </p>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setMode('copy')}
            className={cn(
              'p-3 rounded-lg border text-start transition-colors space-y-1 cursor-pointer',
              mode === 'copy'
                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)]'
            )}
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--cu-text-primary)]">
              <Copy className="w-3.5 h-3.5 text-emerald-500" />
              <span>{isRtl ? 'نسخ إلى هناك' : 'Copy to Space'}</span>
            </div>
            <p className="m-0 text-[11px] leading-snug text-[var(--cu-text-muted)]">
              {isRtl
                ? 'تبقى النسخة الأصلية كما هي وتُنشأ نسخة مستقلة كاملة في الوجهة.'
                : 'Keeps the original intact and creates an independent copy in the destination.'}
            </p>
          </button>
        </div>
      </div>

      {/* Ownership warning for cross-owner Move */}
      {mode === 'move' && isCrossOwner && selectedTarget && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 flex items-start gap-2 text-[11.5px] text-amber-800 dark:text-amber-200 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <span>
            {isRtl
              ? `ستنتقل ملكية ${entityLabel} ومهامها إلى «${selectedTarget.label}» (${selectedTarget.ownerName}) وتظهر لأعضاء المساحة. لن يُحذف المصدر إلا بعد اكتمال نسخ المرفقات بنجاح.`
              : `Ownership of this ${entityLabel.toLowerCase()} and its tasks will transfer to "${selectedTarget.label}" (${selectedTarget.ownerName}). Source is only deleted after all attachments copy safely.`}
          </span>
        </div>
      )}

      {/* Live step progress */}
      {busy && step && (
        <div className="rounded-lg border border-[var(--cu-accent)]/35 bg-[var(--cu-accent-soft)] px-3 py-2 flex items-center gap-2 text-xs font-bold text-[var(--cu-accent)]">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{getStepLabel(step, dir)}</span>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11.5px] font-medium text-rose-700 dark:text-rose-300 leading-relaxed break-words">
          {errorMsg}
        </div>
      )}

      {/* Footer actions */}
      <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--cu-border)]">
        <button
          type="button"
          disabled={busy}
          onClick={() => onOpenChange(false)}
          className="min-h-9 px-3.5 rounded-lg border border-[var(--cu-border)] text-xs font-bold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer disabled:opacity-50"
        >
          {isRtl ? 'إلغاء' : 'Cancel'}
        </button>
        <button
          type="button"
          data-preserve-white
          disabled={busy || !selectedTarget}
          onClick={() => void handleSubmit()}
          className="min-h-9 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            {mode === 'move'
              ? isRtl ? 'تأكيد النقل' : 'Confirm Move'
              : isRtl ? 'تأكيد النسخ' : 'Confirm Copy'}
          </span>
        </button>
      </div>
    </ResponsiveOverlay>
  );
};
