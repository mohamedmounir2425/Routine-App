import { useRef, useState, type ClipboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Table2,
  X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { DatePicker } from '../../../components/ui/date-picker';
import { Input } from '../../../components/ui/input';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import {
  ConfirmOverlay,
  ResponsiveOverlay,
} from '../../../components/ui/ResponsiveOverlay';
import { Tabs, TabsList, TabsTrigger } from '../../../components/ui/tabs';
import { Textarea } from '../../../components/ui/textarea';
import {
  INVENTORY_COLUMNS,
  inventoryDraftsToCells,
  inventoryRows,
  parseDelimited,
} from './inventoryImport';
import {
  INVENTORY_LOCATIONS,
  inventoryIdentity,
  type InventoryDraft,
  type InventoryItem,
  type InventoryMode,
} from './inventoryModel';
import { saveInventoryBatch, type InventoryChange } from './inventoryRepository';

const blankRow = (defaultLocation = 'غير محدد') => [
  '',
  '',
  '',
  defaultLocation,
  '',
  '',
  '',
];

export function InventoryBulkDialog({
  items,
  initialTab = 'grid',
  onClose,
  onSaved,
}: {
  initialTab?: 'paste' | 'grid';
  items: InventoryItem[];
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [beforeImport, setBeforeImport] = useState<string[][] | null>(null);
  const [importHint, setImportHint] = useState('');
  const [rows, setRows] = useState<string[][]>([blankRow()]);
  const [expandedRows, setExpandedRows] = useState<Record<number, boolean>>({});
  const [tab, setTab] = useState<'grid' | 'paste' | 'text'>(initialTab);
  const [text, setText] = useState('');
  const [location, setLocation] = useState('غير محدد');
  const [mode, setMode] = useState<InventoryMode>('count');
  const [full, setFull] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [plan, setPlan] = useState<InventoryChange[] | null>(null);
  const [omitted, setOmitted] = useState<InventoryItem[]>([]);
  const [confirmMissing, setConfirmMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [discard, setDiscard] = useState(false);

  const places = [
    ...new Set([...INVENTORY_LOCATIONS, ...items.map(item => item.location)].filter(Boolean)),
  ];

  const close = () => {
    if (busy) return;
    if (
      plan ||
      text.trim() ||
      rows.some(row => row.some((cell, index) => index !== 3 && cell.trim()))
    ) {
      setDiscard(true);
    } else {
      onClose();
    }
  };

  const preview = (drafts: InventoryDraft[]) => {
    const identities = new Set<string>();
    const changes = drafts.map(draft => {
      const key = inventoryIdentity(draft);
      if (identities.has(key)) {
        throw new Error(
          `الصنف «${draft.name}» مكرر بنفس المكان والصلاحية. ادمج الصفوف أو حدد دفعة مختلفة.`
        );
      }
      identities.add(key);
      const matches = items.filter(item => inventoryIdentity(item) === key);
      if (matches.length > 1) {
        throw new Error(
          `يوجد أكثر من سجل للصنف «${draft.name}»؛ حدّث كل دفعة من قائمتها لتجنب دمج غير مقصود.`
        );
      }
      const original = matches[0];
      if (
        mode === 'purchase' &&
        (draft.quantity === null ||
          draft.quantity <= 0 ||
          (original && (original.quantity === null || original.unit !== draft.unit)))
      ) {
        throw new Error(
          `مشتريات «${draft.name}» تحتاج كمية موجبة ووحدة مطابقة وكمية سابقة معروفة. استخدم الجرد عند عدم المعرفة.`
        );
      }
      return {
        draft: original
          ? {
              ...draft,
              category: draft.category || original.category,
              notes: draft.notes || original.notes,
              useFirst: original.useFirst,
              lowThreshold: original.lowThreshold,
              packageSize: original.packageSize,
              packageUnit: original.packageUnit,
            }
          : draft,
        original,
        mode,
      };
    });
    if (
      full &&
      mode === 'count' &&
      changes.some(change => change.draft.location !== location)
    ) {
      throw new Error('الجرد الكامل يجب أن يحتوي أصناف المكان المختار فقط.');
    }
    setOmitted(
      full && mode === 'count'
        ? items.filter(
            item =>
              item.location === location &&
              item.state !== 'out' &&
              !changes.some(change => change.original?.id === item.id)
          )
        : []
    );
    setPlan(changes);
    setConfirmMissing(false);
    setError('');
  };

  const importRows = (drafts: InventoryDraft[]) => {
    const existing = rows.filter(row =>
      row.some((cell, index) => index !== 3 && cell.trim())
    );
    if (existing.length + drafts.length > 500) {
      throw new Error('الحد الأقصى ٥٠٠ صنف. قسّم الإدخال إلى دفعات.');
    }
    setBeforeImport(rows.map(row => [...row]));
    setRows([...existing, ...inventoryDraftsToCells(drafts, location)]);
    setTab('grid');
    setText('');
    setPlan(null);
    setError('');
    setImportHint('أُضيف ' + drafts.length + ' صنف للجدول. يمكنك تعديلها قبل الحفظ.');
  };

  const makePreview = () => {
    try {
      const source =
        tab === 'grid'
          ? rows.filter(row => row.some((value, index) => index !== 3 && value.trim()))
          : tab === 'paste'
            ? parseDelimited(text)
            : text
                .split('\n')
                .filter(line => line.trim())
                .map(line => {
                  const match = line
                    .trim()
                    .match(
                      /^(.+?)\s+([0-9٠-٩۰-۹]+(?:[.٫,][0-9٠-٩۰-۹]+)?)\s+(.+)$/
                    );
                  return match
                    ? [match[1], match[2], match[3], location]
                    : [line.trim(), '', '', location];
                });
      if (tab === 'grid') preview(inventoryRows(source));
      else importRows(inventoryRows(source));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'راجع البيانات.');
    }
  };

  const handleFile = async (upload: File) => {
    if (upload.size > 2 * 1024 * 1024) {
      setError('الحد الأقصى للملف ٢ ميجابايت.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (/\.xlsx$/i.test(upload.name)) {
        const { readSheet } = await import('read-excel-file/browser');
        importRows(inventoryRows(await readSheet(upload)));
      } else if (/\.(csv|tsv)$/i.test(upload.name)) {
        importRows(inventoryRows(parseDelimited(await upload.text())));
      } else {
        throw new Error(
          'اختر XLSX أو CSV أو TSV. احفظ ملفات XLS القديمة بصيغة XLSX أولًا.'
        );
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر قراءة الملف.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!plan || busy || (omitted.length > 0 && !confirmMissing)) return;
    setBusy(true);
    setError('');
    try {
      await saveInventoryBatch([
        ...plan,
        ...omitted.map(original => ({
          original,
          mode: 'count' as const,
          draft: { ...original, state: 'out' as const, quantity: 0 },
        })),
      ]);
      onSaved(
        `تم حفظ ${plan.length} صنف${
          omitted.length ? ` وتسجيل نفاد ${omitted.length} صنف` : ''
        }.`
      );
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر الحفظ.');
    } finally {
      setBusy(false);
    }
  };

  const updateCell = (row: number, column: number, value: string) => {
    setBeforeImport(null);
    setRows(current =>
      current.map((cells, i) =>
        i === row ? cells.map((cell, j) => (j === column ? value : cell)) : cells
      )
    );
  };

  const pasteGrid = (event: ClipboardEvent<HTMLDivElement>) => {
    const pasted = event.clipboardData.getData('text/plain');
    if (!pasted.includes('\t') && !pasted.includes('\n')) return;
    event.preventDefault();
    try {
      const imported = inventoryRows(parseDelimited(pasted));
      importRows(imported);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'راجع عناوين الأعمدة.');
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open
        kind="form"
        onOpenChange={next => {
          if (!next) close();
        }}
        title="الإدخال الجماعي واستيراد Excel"
        description={
          mode === 'count'
            ? 'الكمية المدخلة تستبدل آخر مسجل. الأصناف غير المذكورة لا تتغير.'
            : 'الكمية المدخلة تُضاف للموجود؛ يلزم معرفة الكمية السابقة وتطابق الوحدة.'
        }
        icon={
          <IconBadge tone="secondary" size="md">
            <Table2 />
          </IconBadge>
        }
        desktopClassName="max-w-4xl"
        footer={
          <div className="flex w-full flex-col gap-2.5">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
              >
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {plan ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setPlan(null)}
                    className="h-11"
                  >
                    <ArrowRight className="size-4" />
                    <span>رجوع للتعديل</span>
                  </Button>
                  <Button
                    type="button"
                    disabled={busy || (omitted.length > 0 && !confirmMissing)}
                    onClick={() => void save()}
                    className="h-11 flex-1 sm:flex-none sm:px-6"
                  >
                    <Check className="size-4" />
                    <span>
                      {busy ? 'جارٍ الحفظ…' : `تأكيد حفظ ${plan.length} صنف`}
                    </span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={close}
                    className="h-11"
                  >
                    إلغاء
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={makePreview}
                    className="h-11 flex-1 sm:flex-none sm:px-6"
                  >
                    <span>
                      {tab === 'grid' ? 'معاينة البيانات' : 'إضافة إلى الجدول'}
                    </span>
                  </Button>
                </>
              )}
            </div>
          </div>
        }
      >
        {!plan ? (
          <div className="flex flex-col gap-4">
            {/* Mode Switcher + Default Location Strip */}
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/30 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Tabs
                  dir="rtl"
                  value={mode}
                  onValueChange={val => {
                    setMode(val as InventoryMode);
                    setFull(false);
                  }}
                >
                  <TabsList>
                    <TabsTrigger value="count">جرد الموجود</TabsTrigger>
                    <TabsTrigger value="purchase">إضافة مشتريات</TabsTrigger>
                  </TabsList>
                </Tabs>
                <Badge variant="secondary" className="tabular-nums">
                  {rows.length} صف
                </Badge>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold text-muted-foreground">
                  المكان الافتراضي للأصناف الجديدة
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
                  {places.map(p => {
                    const active = location === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setBeforeImport(null);
                          setLocation(p);
                          setRows(current =>
                            current.map(row =>
                              row[3] === location || row[3] === 'غير محدد'
                                ? row.map((cell, i) => (i === 3 ? p : cell))
                                : row
                            )
                          );
                        }}
                        className={cn(
                          'snap-start min-h-9 shrink-0 rounded-full border px-3 text-xs font-bold transition-all cursor-pointer',
                          active
                            ? 'border-primary bg-primary/12 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Input Method Tabs */}
            <Tabs
              dir="rtl"
              value={tab}
              onValueChange={val => setTab(val as typeof tab)}
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="grid">جدول الأصناف</TabsTrigger>
                <TabsTrigger value="paste">Excel / ملف</TabsTrigger>
                <TabsTrigger value="text">نص سريع</TabsTrigger>
              </TabsList>
            </Tabs>

            {importHint && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs font-semibold text-primary">
                <span>{importHint}</span>
                {beforeImport && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRows(beforeImport);
                      setBeforeImport(null);
                      setImportHint('تم التراجع عن آخر استيراد.');
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    <span>تراجع</span>
                  </Button>
                )}
              </div>
            )}

            {tab === 'grid' ? (
              <div className="flex flex-col gap-3" onPaste={pasteGrid}>
                <p className="rounded-xl bg-muted/45 px-3 py-2 text-xs text-muted-foreground">
                  نصيحة: يمكنك لصق خلايا Excel مباشرة داخل أي خانة في الجدول بالأسفل.
                </p>

                <div className="flex flex-col gap-2.5">
                  {rows.map((cells, rowIndex) => {
                    const isExpanded = Boolean(expandedRows[rowIndex]);
                    return (
                      <Card key={rowIndex} className="p-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                          <div className="sm:col-span-4">
                            <Input
                              aria-label="اسم الصنف"
                              value={cells[0]}
                              placeholder={`اسم الصنف ${rowIndex + 1}…`}
                              onChange={e => updateCell(rowIndex, 0, e.target.value)}
                              className="h-10"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:col-span-4">
                            <Input
                              aria-label="الكمية"
                              inputMode="decimal"
                              value={cells[1]}
                              placeholder="الكمية"
                              onChange={e => updateCell(rowIndex, 1, e.target.value)}
                              className="h-10"
                            />
                            <Input
                              aria-label="الوحدة"
                              value={cells[2]}
                              placeholder="الوحدة"
                              onChange={e => updateCell(rowIndex, 2, e.target.value)}
                              className="h-10"
                            />
                          </div>
                          <div className="flex items-center gap-1.5 sm:col-span-4">
                            <select
                              aria-label="المكان"
                              value={cells[3]}
                              onChange={e => updateCell(rowIndex, 3, e.target.value)}
                              className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-card px-2.5 text-xs font-semibold text-foreground focus-visible:border-primary focus-visible:outline-none"
                            >
                              {places.map(p => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="تفاصيل إضافية"
                              aria-label="تفاصيل إضافية"
                              onClick={() =>
                                setExpandedRows(prev => ({
                                  ...prev,
                                  [rowIndex]: !prev[rowIndex],
                                }))
                              }
                              className="size-10 shrink-0"
                            >
                              <ChevronDown
                                className={cn(
                                  'size-4 transition-transform',
                                  isExpanded && 'rotate-180'
                                )}
                              />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="حذف الصف"
                              disabled={rows.length === 1 && !cells[0]}
                              onClick={() => {
                                setBeforeImport(null);
                                setRows(current =>
                                  current.length === 1
                                    ? [blankRow(location)]
                                    : current.filter((_, i) => i !== rowIndex)
                                );
                              }}
                              className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-border/60 pt-2.5 sm:grid-cols-3">
                            {[4, 5, 6].map(colIdx => (
                              <div
                                key={colIdx}
                                className="flex flex-col gap-1 text-[11px] font-bold text-muted-foreground"
                              >
                                <span>{INVENTORY_COLUMNS[colIdx]}</span>
                                {colIdx === 5 ? (
                                  <DatePicker
                                    ariaLabel={INVENTORY_COLUMNS[colIdx]}
                                    value={cells[colIdx] || null}
                                    onChange={val => updateCell(rowIndex, colIdx, val ?? '')}
                                    placeholder="تاريخ الصلاحية"
                                    className="h-9 text-xs"
                                  />
                                ) : (
                                  <Input
                                    type="text"
                                    aria-label={INVENTORY_COLUMNS[colIdx]}
                                    value={cells[colIdx]}
                                    onChange={e =>
                                      updateCell(rowIndex, colIdx, e.target.value)
                                    }
                                    className="h-9 text-xs"
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>

                <div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={rows.length >= 500}
                    onClick={() => {
                      setBeforeImport(null);
                      setRows(current => [...current, blankRow(location)]);
                    }}
                    className="h-11"
                  >
                    <Plus className="size-4" />
                    <span>إضافة صف جديد</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  {tab === 'paste'
                    ? 'انسخ الجدول من Excel والصقه هنا، أو ارفع ملف XLSX / CSV / TSV مباشرة.'
                    : 'اكتب كل صنف في سطر مستقل، مثال: بانيه 3.5 كيلو (أو الاسم فقط).'}
                </p>
                <Textarea
                  rows={6}
                  value={text}
                  onChange={e => setText(e.target.value)}
                  placeholder={
                    tab === 'paste'
                      ? INVENTORY_COLUMNS.join('\t')
                      : 'بانيه ٣٫٥ كيلو\nحليب ٩ أكياس\nأرز بسمتي ٢ كيلو'
                  }
                />
                {tab === 'paste' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-border bg-muted/30 p-4">
                    <div className="text-xs text-muted-foreground">
                      يدعم ملفات <strong className="text-foreground">XLSX و CSV و TSV</strong> (الورقة الأولى · حتى ٢ ميجابايت)
                    </div>
                    <Button
                      type="button"
                      variant="soft"
                      disabled={busy}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-11"
                    >
                      <FileSpreadsheet className="size-4" />
                      <span>اختيار ملف Excel / CSV</span>
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.csv,.tsv"
                      disabled={busy}
                      className="hidden"
                      onChange={e => {
                        const upload = e.target.files?.[0];
                        if (upload) void handleFile(upload);
                        e.target.value = '';
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Advanced Audit Options */}
            <div className="shrink-0 overflow-hidden rounded-2xl border border-border bg-muted/20">
              <button
                type="button"
                onClick={() => setShowAdvanced(v => !v)}
                aria-expanded={showAdvanced}
                className="flex min-h-11 w-full items-center justify-between px-4 py-2 text-start text-xs font-bold text-foreground hover:bg-muted/40 cursor-pointer"
              >
                <span>خيارات الجرد الكامل وترتيب الأعمدة</span>
                <ChevronDown
                  className={cn(
                    'size-4 text-muted-foreground transition-transform',
                    showAdvanced && 'rotate-180'
                  )}
                />
              </button>
              {showAdvanced && (
                <div className="flex flex-col gap-2.5 border-t border-border/70 p-4 text-xs">
                  {mode === 'count' && (
                    <button
                      type="button"
                      onClick={() => setFull(v => !v)}
                      className="flex items-center gap-2.5 text-start font-semibold text-foreground cursor-pointer"
                    >
                      <span
                        className={cn(
                          'grid size-6 shrink-0 place-items-center rounded-lg border transition-colors',
                          full
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card text-transparent'
                        )}
                      >
                        <Check className="size-3.5" />
                      </span>
                      <span>
                        جرد كامل لـ«{location}» مع مراجعة الأصناف الغائبة قبل تسجيل نفادها.
                      </span>
                    </button>
                  )}
                  <p className="text-muted-foreground">
                    الترتيب الافتراضي بدون عناوين: {INVENTORY_COLUMNS.join('، ')}. صيغة الصلاحية YYYY-MM-DD.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Preview Step Before Saving */
          <div className="flex flex-col gap-3.5">
            <div className="rounded-2xl border border-primary/25 bg-primary/8 px-4 py-3 text-xs font-bold text-primary">
              معاينة {plan.length} صنف قبل التطبيق — راجع الكمية السابقة والكمية بعد الحفظ
            </div>

            <div className="flex flex-col gap-2">
              {plan.map((change, idx) => {
                const afterQty =
                  mode === 'purchase' && change.original
                    ? change.original.quantity! + change.draft.quantity!
                    : (change.draft.quantity ?? 'غير معروف');
                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <strong className="text-sm font-bold text-foreground">
                        {change.draft.name}
                      </strong>
                      <Badge variant="secondary">{change.draft.location}</Badge>
                    </div>
                    <div className="font-bold tabular-nums text-muted-foreground">
                      <span>{change.original?.quantity ?? 'جديد'}</span>
                      <span className="mx-1.5 text-primary">←</span>
                      <strong className="text-foreground">
                        {String(afterQty)} {change.draft.unit}
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>

            {omitted.length > 0 && (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-xs">
                <div className="flex items-center gap-2 font-bold text-warning">
                  <AlertTriangle className="size-4" />
                  <span>أصناف غائبة عن الجرد الكامل ({omitted.length})</span>
                </div>
                <p className="text-foreground">
                  {omitted.map(item => item.name).join('، ')}
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmMissing(v => !v)}
                  className="mt-1 flex items-center gap-2.5 text-start font-bold text-foreground cursor-pointer"
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-lg border',
                      confirmMissing
                        ? 'border-warning bg-warning text-warning-foreground'
                        : 'border-border bg-card text-transparent'
                    )}
                  >
                    <Check className="size-3.5" />
                  </span>
                  <span>أؤكد أنها نفدت وأريد تسجيل كميتها صفرًا.</span>
                </button>
              </div>
            )}
          </div>
        )}
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discard}
        title="الجرد لم يُحفظ بعد"
        description="لديك صفوف أو تعديلات غير محفوظة. هل تريد تجاهل البيانات وإغلاق النافذة؟"
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="متابعة الإدخال"
        destructive
        onConfirm={onClose}
        onCancel={() => setDiscard(false)}
      />
    </>
  );
}
