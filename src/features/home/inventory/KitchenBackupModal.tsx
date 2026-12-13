import { useEffect, useRef, useState } from 'react';
import { App } from 'antd';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { HomeModal } from '../components/HomeModal';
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
    desc: 'يضيف الأصناف والدفعات والوصفات غير الموجودة حالياً بدون المساس بأي تعديل حالي.',
  },
  {
    value: 'merge-newest',
    title: 'دمج ذكي بالأحدث (Merge Newest)',
    desc: 'يضيف الناقص، وإذا وُجد نفس الصنف محلياً وفي الملف يأخذ النسخة الأحدث تاريخاً.',
  },
  {
    value: 'replace-kitchen',
    title: 'استعادة كاملة للمطبخ فقط',
    desc: 'يستبدل بيانات المطبخ الحالية بالملف (يحفظ نسخة أمان محلية تلقائياً ولا يلمس باقي المساحات).',
  },
];

export function KitchenBackupModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { message } = App.useApp();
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
      downloadFile(json, `lifeos-kitchen-backup-${date}.json`, 'application/json;charset=utf-8');
      message.success('تم تصدير نسخة المطبخ والخزين (JSON) بنجاح.');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر التصدير.');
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
      message.success('تم تصدير جدول الخزين (CSV/Excel) بنجاح.');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تصدير الجدول.');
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
        message.success(result.message);
        onClose();
      } else {
        setError(result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <HomeModal open={open} onClose={onClose} title="نسخ احتياطي واستيراد المطبخ" width={580}>
      <header className="flex items-center justify-between border-b border-home-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-home-accent/15 text-home-accent">
            <ShieldCheck size={18} />
          </span>
          <div>
            <h2 className="text-sm font-bold text-home-text">نسخ احتياطي واستيراد المطبخ والخزين</h2>
            <p className="text-[11px] text-home-muted">
              معزول للمطبخ فقط — لا يمس العبادة أو المهام أو الصحة، ويدمج بذكاء بدون Conflict
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="grid size-8 place-items-center rounded-lg text-home-muted hover:bg-home-raised hover:text-home-text"
        >
          <X size={16} />
        </button>
      </header>

      <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
        {/* 1. EXPORT SECTION */}
        <section className="rounded-xl border border-home-border bg-home-raised/60 p-3.5">
          <div className="mb-2.5 text-xs font-bold text-home-text">1. تصدير نسخة احتياطية الآن</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportJson()}
              className="flex items-center justify-center gap-2 rounded-xl bg-home-button px-3.5 py-2.5 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover disabled:opacity-50"
            >
              <Download size={15} />
              <span>تصدير حزمة المطبخ (JSON)</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportCsv()}
              className="flex items-center justify-center gap-2 rounded-xl border border-home-border bg-home-panel px-3.5 py-2.5 text-xs font-bold text-home-text transition-colors hover:border-home-accent disabled:opacity-50"
            >
              <FileSpreadsheet size={15} />
              <span>تصدير الخزين لـ Excel (CSV)</span>
            </button>
          </div>
          <p className="mt-2 text-[11px] text-home-muted">
            ملف JSON يحفظ: كتالوج الأصناف، دفعات الخزين وتاريخها، الوصفات، المشتريات، وإيصالات التوريد.
          </p>
        </section>

        {/* 2. SMART IMPORT SECTION */}
        <section className="rounded-xl border border-home-border bg-home-panel p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-home-text">2. استيراد ذكي بدون تعارض</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-home-accent/50 bg-home-accent/10 px-3 py-1.5 text-xs font-bold text-home-accent hover:bg-home-accent/20"
            >
              <FileUp size={14} />
              <span>{fileName ? 'تغيير الملف' : 'اختيار ملف JSON'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={e => void handleFilePick(e.target.files?.[0])}
            />
          </div>

          {fileName && (
            <div className="mb-3 rounded-lg bg-home-raised px-3 py-1.5 text-[11px] text-home-muted">
              الملف المختار: <strong className="text-home-text">{fileName}</strong>
            </div>
          )}

          {/* Mode selector */}
          <div className="flex flex-col gap-1.5">
            {MODE_OPTIONS.map(opt => (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition-colors ${
                  mode === opt.value
                    ? 'border-home-accent bg-home-accent/10'
                    : 'border-home-border bg-home-raised/40 hover:border-home-accent/40'
                }`}
              >
                <input
                  type="radio"
                  name="kitchen-import-mode"
                  checked={mode === opt.value}
                  onChange={() => setMode(opt.value)}
                  className="mt-0.5 accent-[var(--home-accent)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-home-text">{opt.title}</div>
                  <div className="text-[11px] text-home-muted">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>

          {error && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          {/* Dry-Run Preview */}
          {preview && (
            <div className="mt-3 rounded-xl border border-home-border bg-home-raised/70 p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-home-text">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={14} className="text-home-accent" />
                  معاينة قبل التطبيق
                </span>
                <span className="text-[11px] font-normal text-home-muted">
                  +{preview.totalAdded} جديد · {preview.totalUpdated} تحديث · {preview.totalSkipped} تخطي
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1 text-[11px]">
                {preview.tables
                  .filter(t => t.total > 0)
                  .map(t => (
                    <div
                      key={t.key}
                      className="flex items-center justify-between rounded-lg bg-home-panel px-2.5 py-1.5"
                    >
                      <span className="font-semibold text-home-text">{t.label}</span>
                      <span className="text-home-muted">
                        الملف: {t.total} |{' '}
                        <strong className="text-emerald-400">+{t.willAdd}</strong>
                        {t.willUpdate > 0 && (
                          <>
                            {' '}
                            | <strong className="text-amber-400">↻{t.willUpdate}</strong>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
              </div>

              {preview.remappedCatalogItems > 0 && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <CheckCircle2 size={13} />
                  <span>
                    تم توحيد {preview.remappedCatalogItems} صنف تلقائياً بالاسم لمنع أي تعارض في الفهرس.
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <footer className="flex items-center justify-end gap-2 border-t border-home-border px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-home-border bg-home-panel px-4 py-2 text-xs font-bold text-home-muted hover:text-home-text"
        >
          إغلاق
        </button>
        <button
          type="button"
          disabled={!preview || busy}
          onClick={() => void handleConfirmImport()}
          className="rounded-xl bg-home-button px-4 py-2 text-xs font-bold text-home-button-text transition-colors hover:bg-home-button-hover disabled:opacity-40"
        >
          {busy ? 'جارٍ الاستيراد…' : 'تأكيد الاستيراد'}
        </button>
      </footer>
    </HomeModal>
  );
}
