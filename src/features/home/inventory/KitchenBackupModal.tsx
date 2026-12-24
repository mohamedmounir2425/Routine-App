import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  exportInventoryCsv,
  exportKitchenBackup,
  importKitchenBackup,
  previewKitchenBackup,
  type KitchenImportMode,
  type KitchenImportPreview,
} from './kitchenBackup';

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const MODE_OPTIONS: Array<{
  value: KitchenImportMode;
  title: string;
  desc: string;
}> = [
  {
    value: 'add-missing',
    title: 'إضافة الناقص فقط (آمن — صفر Conflict)',
    desc: 'يضيف الأصناف والدفعات والوصفات غير الموجودة حاليًا بدون المساس بأي تعديل حالي.',
  },
  {
    value: 'merge-newest',
    title: 'دمج ذكي بالأحدث (Merge Newest)',
    desc: 'يضيف الناقص، وإذا وُجد نفس الصنف محليًا وفي الملف يأخذ النسخة الأحدث تاريخًا.',
  },
  {
    value: 'replace-kitchen',
    title: 'استعادة كاملة للمطبخ فقط',
    desc: 'يستبدل بيانات المطبخ الحالية بالملف (يحفظ نسخة أمان محلية تلقائيًا ولا يمس باقي المساحات).',
  },
];

export function KitchenBackupModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<KitchenImportMode>('add-missing');
  const [rawJson, setRawJson] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [preview, setPreview] = useState<KitchenImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setRawJson(null);
      setFileName('');
      setPreview(null);
      setError(null);
      setMode('add-missing');
    }
  }, [open]);

  useEffect(() => {
    if (!rawJson) return;
    let active = true;
    previewKitchenBackup(rawJson, mode)
      .then(result => {
        if (!active) return;
        setPreview(result);
        setError(null);
      })
      .catch(err => {
        if (!active) return;
        setPreview(null);
        setError(err instanceof Error ? err.message : 'تعذر قراءة الملف.');
      });
    return () => {
      active = false;
    };
  }, [rawJson, mode]);

  const handleExportJson = async () => {
    setBusy(true);
    try {
      const json = await exportKitchenBackup();
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(
        json,
        `lifeos-kitchen-backup-${date}.json`,
        'application/json;charset=utf-8'
      );
      toast.success('تم تصدير نسخة المطبخ والخزين (JSON) بنجاح.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر التصدير.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setBusy(true);
    try {
      const csv = await exportInventoryCsv();
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(csv, `lifeos-inventory-${date}.csv`, 'text/csv;charset=utf-8');
      toast.success('تم تصدير جدول الخزين (CSV/Excel) بنجاح.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تصدير الجدول.');
    } finally {
      setBusy(false);
    }
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setError('حجم الملف أكبر من الحد المسموح (25 ميجابايت).');
      return;
    }
    setFileName(file.name);
    setError(null);
    try {
      const text = await file.text();
      setRawJson(text);
    } catch {
      setError('تعذر قراءة الملف المختار.');
    }
  };

  const handleConfirmImport = async () => {
    if (!rawJson) return;
    setBusy(true);
    try {
      const result = await importKitchenBackup(rawJson, mode);
      if (result.success) {
        toast.success(result.message);
        onClose();
      } else {
        setError(result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={next => {
        if (!next && !busy) onClose();
      }}
      title="نسخ احتياطي واستيراد المطبخ"
      description="معزول للمطبخ فقط — لا يمس العبادة أو المهام أو الصحة، ويدمج بذكاء بدون تعارض."
      icon={
        <IconBadge tone="primary" size="md">
          <ShieldCheck />
        </IconBadge>
      }
      desktopClassName="max-w-xl"
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
            className="h-11"
          >
            إغلاق
          </Button>
          <Button
            type="button"
            disabled={!preview || busy}
            onClick={() => void handleConfirmImport()}
            className="h-11 flex-1 sm:flex-none sm:px-6"
          >
            <Check className="size-4" />
            <span>{busy ? 'جارٍ الاستيراد…' : 'تأكيد الاستيراد'}</span>
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* 1. EXPORT SECTION */}
        <Card className="bg-muted/35 p-4 shadow-none">
          <div className="mb-3 text-xs font-extrabold text-foreground">
            1. تصدير نسخة احتياطية الآن
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => void handleExportJson()}
              className="h-11"
            >
              <Download className="size-4" />
              <span>تصدير حزمة المطبخ (JSON)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void handleExportCsv()}
              className="h-11"
            >
              <FileSpreadsheet className="size-4 text-primary" />
              <span>تصدير الخزين لـ Excel (CSV)</span>
            </Button>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
            ملف JSON يحفظ: كتالوج الأصناف، دفعات الخزين وتاريخها، الوصفات، المشتريات، وإيصالات التوريد.
          </p>
        </Card>

        {/* 2. SMART IMPORT SECTION */}
        <Card className="p-4 shadow-none">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-foreground">
              2. استيراد ذكي بدون تعارض
            </span>
            <Button
              type="button"
              variant="soft"
              size="sm"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="h-10"
            >
              <FileUp className="size-4" />
              <span>{fileName ? 'تغيير الملف' : 'اختيار ملف JSON'}</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={e => void handleFilePick(e.target.files?.[0])}
            />
          </div>

          {fileName && (
            <div className="mb-3 flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-xs">
              <span className="text-muted-foreground">الملف المختار:</span>
              <strong className="truncate font-bold text-foreground">{fileName}</strong>
            </div>
          )}

          {/* Mode Selector */}
          <div className="flex flex-col gap-2">
            {MODE_OPTIONS.map(opt => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMode(opt.value)}
                  className={cn(
                    'flex items-start gap-3 rounded-2xl border p-3 text-start transition-all cursor-pointer',
                    active
                      ? 'border-primary bg-primary/8 shadow-2xs'
                      : 'border-border bg-muted/25 hover:border-primary/35'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-transparent'
                    )}
                  >
                    <Check className="size-3" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-foreground">{opt.title}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Dry-Run Preview */}
          {preview && (
            <div className="mt-3.5 rounded-2xl border border-border bg-muted/40 p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="size-4 text-primary" />
                  <span>معاينة قبل التطبيق</span>
                </span>
                <Badge variant="soft" className="tabular-nums">
                  +{preview.totalAdded} جديد · {preview.totalUpdated} تحديث ·{' '}
                  {preview.totalSkipped} تخطي
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs">
                {preview.tables
                  .filter(t => t.total > 0)
                  .map(t => (
                    <div
                      key={t.key}
                      className="flex items-center justify-between rounded-xl bg-card px-3 py-2"
                    >
                      <span className="font-semibold text-foreground">{t.label}</span>
                      <span className="tabular-nums text-muted-foreground">
                        الملف: {t.total} |{' '}
                        <strong className="text-primary">+{t.willAdd}</strong>
                        {t.willUpdate > 0 && (
                          <>
                            {' '}
                            | <strong className="text-warning">↻{t.willUpdate}</strong>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
              </div>

              {preview.remappedCatalogItems > 0 && (
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-primary">
                  <CheckCircle2 className="size-3.5 shrink-0" />
                  <span>
                    تم توحيد {preview.remappedCatalogItems} صنف تلقائيًا بالاسم لمنع أي تعارض في الفهرس.
                  </span>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </ResponsiveOverlay>
  );
}
