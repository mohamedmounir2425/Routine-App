import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Coins,
  Hash,
  ListFilter,
  Phone,
  Plus,
  Sigma,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import type {
  LifeProject,
  WorkCustomFieldDef,
  WorkCustomFieldOption,
  WorkCustomFieldType,
  WorkFormulaConfig,
  WorkFormulaFormat,
  WorkFormulaOp,
  WorkFormulaOperand,
} from '../../../types';
import { WorkCompactSelect } from './WorkCompactSelect';
import {
  CUSTOM_FIELD_CURRENCIES,
  CUSTOM_FIELD_OPTION_COLORS,
  CUSTOM_FIELD_PRESETS,
  CUSTOM_FIELD_TYPES,
  FORMULA_BUILTIN_OPERANDS,
  FORMULA_CONSTANT_KEY,
  FORMULA_FORMAT_OPTIONS,
  FORMULA_OP_OPTIONS,
  MAX_CUSTOM_FIELDS_PER_LIST,
  describeFormulaExpression,
  detectFormulaCycle,
  type WorkCustomFieldPresetId,
} from './workCustomFields';

function FieldTypeIcon({ type, className = 'w-4 h-4' }: { type: WorkCustomFieldType; className?: string }) {
  switch (type) {
    case 'money':
      return <Coins className={className} />;
    case 'number':
      return <Hash className={className} />;
    case 'dropdown':
      return <ListFilter className={className} />;
    case 'checkbox':
      return <CheckSquare className={className} />;
    case 'phone_url':
      return <Phone className={className} />;
    case 'formula':
      return <Sigma className={className} />;
    case 'text':
    default:
      return <Type className={className} />;
  }
}

interface WorkCustomFieldModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dir?: 'ltr' | 'rtl';
  projects: LifeProject[];
  defaultProjectId?: string;
  editingField?: (WorkCustomFieldDef & { projectId: string }) | null;
  onSave: (projectId: string, field: WorkCustomFieldDef) => Promise<{ ok: boolean; error?: string }>;
  onApplyPreset?: (
    projectId: string,
    presetId: WorkCustomFieldPresetId,
    currency: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDelete?: (projectId: string, fieldId: string) => Promise<void>;
}

export const WorkCustomFieldModal: React.FC<WorkCustomFieldModalProps> = ({
  open,
  onOpenChange,
  dir = 'rtl',
  projects,
  defaultProjectId,
  editingField,
  onSave,
  onApplyPreset,
  onDelete,
}) => {
  const isRtl = dir === 'rtl';
  const activeProjects = projects.filter((p) => !p.isArchived);
  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [name, setName] = useState('');
  const [type, setType] = useState<WorkCustomFieldType>('money');
  const [currency, setCurrency] = useState<string>('ج.م');
  const [options, setOptions] = useState<WorkCustomFieldOption[]>([]);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [newOptionColor, setNewOptionColor] = useState<string>(CUSTOM_FIELD_OPTION_COLORS[0]);
  const [leftSource, setLeftSource] = useState<string>('');
  const [leftConst, setLeftConst] = useState<string>('1');
  const [formulaOp, setFormulaOp] = useState<WorkFormulaOp>('multiply');
  const [rightSource, setRightSource] = useState<string>(FORMULA_CONSTANT_KEY);
  const [rightConst, setRightConst] = useState<string>('1');
  const [formulaFormat, setFormulaFormat] = useState<WorkFormulaFormat>('money');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const targetProject = activeProjects.find((p) => p.id === targetProjectId);
  const targetFields = useMemo(() => targetProject?.customFields ?? [], [targetProject?.customFields]);
  const currentFieldCount = targetFields.length;

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setNewOptionLabel('');
    if (editingField) {
      setTargetProjectId(editingField.projectId);
      setName(editingField.name);
      setType(editingField.type);
      setCurrency(editingField.formula?.currency || editingField.currency || 'ج.م');
      setOptions(editingField.options ? editingField.options.map((o) => ({ ...o })) : []);
      if (editingField.formula) {
        setFormulaOp(editingField.formula.op);
        setFormulaFormat(editingField.formula.format);
        if (editingField.formula.left.kind === 'constant') {
          setLeftSource(FORMULA_CONSTANT_KEY);
          setLeftConst(String(editingField.formula.left.value));
        } else {
          setLeftSource(editingField.formula.left.fieldId);
          setLeftConst('1');
        }
        if (editingField.formula.right.kind === 'constant') {
          setRightSource(FORMULA_CONSTANT_KEY);
          setRightConst(String(editingField.formula.right.value));
        } else {
          setRightSource(editingField.formula.right.fieldId);
          setRightConst('1');
        }
      }
    } else {
      const initialProjId =
        defaultProjectId && activeProjects.some((p) => p.id === defaultProjectId)
          ? defaultProjectId
          : activeProjects[0]?.id ?? '';
      const projFields = activeProjects.find((p) => p.id === initialProjId)?.customFields ?? [];
      const numericFields = projFields.filter(
        (f) => f.type === 'money' || f.type === 'number' || f.type === 'formula'
      );
      setTargetProjectId(initialProjId);
      setName('');
      setType('money');
      setCurrency('ج.م');
      setOptions([]);
      setFormulaOp('multiply');
      setFormulaFormat('money');
      setLeftSource(numericFields[0]?.id || FORMULA_BUILTIN_OPERANDS[1].id);
      setLeftConst('1');
      setRightSource(numericFields[1]?.id || FORMULA_CONSTANT_KEY);
      setRightConst('1');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingField?.id, defaultProjectId]);

  const numericOperandFields = useMemo(
    () =>
      targetFields.filter(
        (f) =>
          f.id !== editingField?.id &&
          (f.type === 'money' || f.type === 'number' || f.type === 'formula')
      ),
    [targetFields, editingField?.id]
  );

  const operandSelectOptions = useMemo(
    () => [
      ...numericOperandFields.map((f) => ({
        value: f.id,
        label:
          f.type === 'formula'
            ? `fx ${f.name}`
            : f.type === 'money'
            ? `${f.name} (${f.currency || 'ج.م'})`
            : f.name,
      })),
      ...FORMULA_BUILTIN_OPERANDS.map((b) => ({
        value: b.id,
        label: isRtl ? b.labelAr : b.labelEn,
      })),
      {
        value: FORMULA_CONSTANT_KEY,
        label: isRtl ? 'رقم ثابت...' : 'Constant number...',
      },
    ],
    [numericOperandFields, isRtl]
  );

  const parseFormulaOperand = (
    source: string,
    constDraft: string
  ): WorkFormulaOperand | null => {
    if (!source) return null;
    if (source === FORMULA_CONSTANT_KEY) {
      const cleaned = constDraft.replace(/,/g, '').trim();
      if (!cleaned) return null;
      const num = Number(cleaned);
      if (!Number.isFinite(num)) return null;
      return { kind: 'constant', value: num };
    }
    return { kind: 'field', fieldId: source };
  };

  const previewFormulaConfig = useMemo<WorkFormulaConfig | null>(() => {
    if (type !== 'formula') return null;
    const left = parseFormulaOperand(leftSource, leftConst);
    const right = parseFormulaOperand(rightSource, rightConst);
    if (!left || !right) return null;
    return {
      left,
      op: formulaOp,
      right,
      format: formulaFormat,
      ...(formulaFormat === 'money' ? { currency } : {}),
    };
  }, [type, leftSource, leftConst, formulaOp, rightSource, rightConst, formulaFormat, currency]);

  const handleAddOption = () => {
    const label = newOptionLabel.trim();
    if (!label) return;
    const nextColor =
      newOptionColor || CUSTOM_FIELD_OPTION_COLORS[options.length % CUSTOM_FIELD_OPTION_COLORS.length];
    setOptions((prev) => [
      ...prev,
      { id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label, color: nextColor },
    ]);
    setNewOptionLabel('');
    setNewOptionColor(
      CUSTOM_FIELD_OPTION_COLORS[(options.length + 1) % CUSTOM_FIELD_OPTION_COLORS.length]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg(isRtl ? 'اكتب اسم الحقل أولاً' : 'Enter a field name');
      return;
    }
    if (!targetProjectId) {
      setErrorMsg(isRtl ? 'اختر القائمة أولاً' : 'Select a list first');
      return;
    }
    if (type === 'dropdown' && options.length === 0) {
      setErrorMsg(isRtl ? 'أضف خياراً واحداً على الأقل للقائمة' : 'Add at least one option');
      return;
    }

    const fieldId =
      editingField?.id || `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    let formulaConfig: WorkFormulaConfig | undefined;
    if (type === 'formula') {
      const left = parseFormulaOperand(leftSource, leftConst);
      const right = parseFormulaOperand(rightSource, rightConst);
      if (!left || !right) {
        setErrorMsg(
          isRtl
            ? 'اختر الطرفين وتأكد من صحة الأرقام الثابتة في الصيغة'
            : 'Select both operands and enter valid numbers'
        );
        return;
      }
      formulaConfig = {
        left,
        op: formulaOp,
        right,
        format: formulaFormat,
        ...(formulaFormat === 'money' ? { currency } : {}),
      };
      if (detectFormulaCycle(fieldId, formulaConfig, targetFields)) {
        setErrorMsg(
          isRtl
            ? 'الصيغة تحتوي على مرجع دائري أو تجاوزت عمق الربط المسموح (3 مستويات)'
            : 'Formula creates a circular reference or exceeds max nesting depth (3)'
        );
        return;
      }
    }

    const field: WorkCustomFieldDef = {
      id: fieldId,
      name: trimmed,
      type,
      ...(type === 'money' ? { currency } : {}),
      ...(type === 'dropdown' ? { options } : {}),
      ...(type === 'formula' && formulaConfig ? { formula: formulaConfig } : {}),
    };

    setSaving(true);
    try {
      const res = await onSave(targetProjectId, field);
      if (!res.ok) {
        setErrorMsg(res.error || (isRtl ? 'تعذر حفظ الحقل' : 'Could not save field'));
        return;
      }
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingField || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingField.projectId, editingField.id);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const handleApplyPresetClick = async (presetId: WorkCustomFieldPresetId) => {
    if (!onApplyPreset || !targetProjectId || saving) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const res = await onApplyPreset(targetProjectId, presetId, currency);
      if (!res.ok) {
        setErrorMsg(res.error || (isRtl ? 'تعذر تطبيق القالب' : 'Could not apply preset'));
        return;
      }
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      dir={dir}
      kind="form"
      title={
        editingField
          ? isRtl
            ? 'تعديل الحقل المخصص'
            : 'Edit Custom Field'
          : isRtl
          ? 'إضافة حقل مخصص'
          : 'Add Custom Field'
      }
      description={
        isRtl
          ? `متاح حتى ${MAX_CUSTOM_FIELDS_PER_LIST} حقول لكل قائمة (${currentFieldCount}/${MAX_CUSTOM_FIELDS_PER_LIST}).`
          : `Up to ${MAX_CUSTOM_FIELDS_PER_LIST} fields per list (${currentFieldCount}/${MAX_CUSTOM_FIELDS_PER_LIST}).`
      }
      desktopClassName="max-w-lg rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl"
      bodyClassName="py-3"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Target List Selector (when creating and multiple lists exist) */}
        {!editingField && activeProjects.length > 1 && (
          <div className="space-y-1.5">
            <label className="text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              {isRtl ? 'القائمة المستهدفة' : 'Target list'}
            </label>
            <WorkCompactSelect
              dir={dir}
              value={targetProjectId}
              onChange={(val) => setTargetProjectId(val)}
              options={activeProjects.map((p) => ({ value: p.id, label: p.title }))}
              placeholder={isRtl ? 'اختر قائمة...' : 'Select list...'}
              className="w-full h-9 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-2.5"
            />
          </div>
        )}

        {/* 1-Click Presets (when creating a new field) */}
        {!editingField && onApplyPreset && targetProjectId && currentFieldCount < MAX_CUSTOM_FIELDS_PER_LIST && (
          <div className="space-y-1.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-secondary)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                <span>{isRtl ? 'قوالب جاهزة بضغطة واحدة' : '1-Click Presets'}</span>
              </span>
              <div className="flex items-center gap-1">
                {CUSTOM_FIELD_CURRENCIES.slice(0, 3).map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrency(curr)}
                    className={cn(
                      'h-5 px-1.5 rounded text-[10px] font-bold cursor-pointer transition-colors border',
                      currency === curr
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'border-transparent text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                    )}
                  >
                    {curr}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {CUSTOM_FIELD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleApplyPresetClick(preset.id)}
                  title={isRtl ? preset.descAr : preset.descEn}
                  className="p-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/50 text-start transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-[var(--cu-text-primary)] truncate">
                      {isRtl ? preset.titleAr : preset.titleEn}
                    </span>
                    <span className="text-[9.5px] font-mono text-[var(--cu-accent)] shrink-0">
                      {preset.fieldsCount}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--cu-text-muted)] line-clamp-1 mt-0.5">
                    {isRtl ? preset.descAr : preset.descEn}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Field Name */}
        <div className="space-y-1.5">
          <label className="text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
            {isRtl ? 'اسم الحقل' : 'Field name'}
          </label>
          <input
            type="text"
            dir="auto"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              type === 'money'
                ? isRtl
                  ? 'مثال: السعر / المدفوع / المتبقي'
                  : 'e.g. Price / Paid / Budget'
                : type === 'number'
                ? isRtl
                  ? 'مثال: الكمية / الأمتار'
                  : 'e.g. Quantity / Units'
                : type === 'dropdown'
                ? isRtl
                  ? 'مثال: الغرفة / المورّد'
                  : 'e.g. Room / Vendor'
                : type === 'checkbox'
                ? isRtl
                  ? 'مثال: تم الدفع؟'
                  : 'e.g. Paid?'
                : type === 'phone_url'
                ? isRtl
                  ? 'مثال: رقم المقاول / رابط المنتج'
                  : 'e.g. Contractor phone / Link'
                : type === 'formula'
                ? isRtl
                  ? 'مثال: الإجمالي / المتبقي / نسبة الإنجاز'
                  : 'e.g. Total / Remaining / Progress %'
                : isRtl
                ? 'مثال: ملاحظة أو كود'
                : 'e.g. Note or code'
            }
            className="w-full h-9 px-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-sm text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
          />
        </div>

        {/* Type Picker Grid */}
        <div className="space-y-1.5">
          <label className="text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
            {isRtl ? 'نوع الحقل' : 'Field type'}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {CUSTOM_FIELD_TYPES.map((t) => {
              const active = type === t.type;
              return (
                <button
                  key={t.type}
                  type="button"
                  disabled={Boolean(editingField && editingField.type !== t.type)}
                  onClick={() => setType(t.type)}
                  className={cn(
                    'p-2 rounded-lg border text-start transition-colors flex flex-col gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                    active
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)]'
                  )}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                    <FieldTypeIcon type={t.type} className={cn('w-3.5 h-3.5', active && 'text-[var(--cu-accent)]')} />
                    <span>{isRtl ? t.labelAr : t.labelEn}</span>
                  </span>
                  <span className="text-[10px] text-[var(--cu-text-muted)] line-clamp-1">
                    {isRtl ? t.hintAr : t.hintEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Formula Builder (for Formula) */}
        {type === 'formula' && (
          <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-bold text-[var(--cu-text-secondary)] inline-flex items-center gap-1.5">
                <Sigma className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                <span>{isRtl ? 'بناء الصيغة الحسابية' : 'Formula Builder'}</span>
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold">
                fx
              </span>
            </div>

            {numericOperandFields.length === 0 && (
              <p className="text-[11px] text-[var(--cu-text-muted)]">
                {isRtl
                  ? 'ملاحظة: أضف حقول مبلغ/رقم أولاً للربط بينها، أو استخدم الوقت المتوقع/المسجّل مع رقم ثابت.'
                  : 'Tip: add Money/Number fields first to link them, or multiply Estimate/Tracked hours by a constant.'}
              </p>
            )}

            {/* Left Operand */}
            <div className="space-y-1">
              <label className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                {isRtl ? 'الطرف الأول' : 'Left operand'}
              </label>
              <div className="flex items-center gap-2">
                <WorkCompactSelect
                  dir={dir}
                  value={leftSource}
                  onChange={setLeftSource}
                  options={operandSelectOptions}
                  placeholder={isRtl ? 'اختر حقلاً أو رقماً...' : 'Select field or constant...'}
                  className="flex-1 h-9 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] px-2.5"
                />
                {leftSource === FORMULA_CONSTANT_KEY && (
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={leftConst}
                    onChange={(e) => setLeftConst(e.target.value)}
                    placeholder="1"
                    className="w-24 h-9 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono tabular-nums text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  />
                )}
              </div>
            </div>

            {/* Operator Segmented Row */}
            <div className="space-y-1">
              <label className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                {isRtl ? 'العملية الحسابية' : 'Operator'}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {FORMULA_OP_OPTIONS.map((opOpt) => {
                  const active = formulaOp === opOpt.op;
                  return (
                    <button
                      key={opOpt.op}
                      type="button"
                      onClick={() => setFormulaOp(opOpt.op)}
                      className={cn(
                        'min-h-9 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors',
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent)] text-white'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                      )}
                    >
                      <span className="font-mono text-sm leading-none">{opOpt.symbol}</span>
                      <span className="text-[10.5px]">{isRtl ? opOpt.labelAr : opOpt.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Operand */}
            <div className="space-y-1">
              <label className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                {isRtl ? 'الطرف الثاني' : 'Right operand'}
              </label>
              <div className="flex items-center gap-2">
                <WorkCompactSelect
                  dir={dir}
                  value={rightSource}
                  onChange={setRightSource}
                  options={operandSelectOptions}
                  placeholder={isRtl ? 'اختر حقلاً أو رقماً...' : 'Select field or constant...'}
                  className="flex-1 h-9 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] px-2.5"
                />
                {rightSource === FORMULA_CONSTANT_KEY && (
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={rightConst}
                    onChange={(e) => setRightConst(e.target.value)}
                    placeholder="1"
                    className="w-24 h-9 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono tabular-nums text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  />
                )}
              </div>
            </div>

            {/* Output Format */}
            <div className="space-y-1.5">
              <label className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                {isRtl ? 'تنسيق النتيجة' : 'Result format'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {FORMULA_FORMAT_OPTIONS.map((fmt) => {
                  const active = formulaFormat === fmt.format;
                  return (
                    <button
                      key={fmt.format}
                      type="button"
                      onClick={() => setFormulaFormat(fmt.format)}
                      className={cn(
                        'min-h-8 rounded-lg border text-xs font-bold cursor-pointer transition-colors',
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                      )}
                    >
                      {isRtl ? fmt.labelAr : fmt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Currency selector if Formula outputs Money */}
            {formulaFormat === 'money' && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {CUSTOM_FIELD_CURRENCIES.map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrency(curr)}
                    className={cn(
                      'min-h-8 px-2.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors',
                      currency === curr
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent)] text-white'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                    )}
                  >
                    {curr}
                  </button>
                ))}
              </div>
            )}

            {/* Live Preview Strip */}
            {previewFormulaConfig && (
              <div className="px-2.5 py-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] flex items-center gap-2 text-xs">
                <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] shrink-0">
                  fx
                </span>
                <span dir="auto" className="font-semibold text-[var(--cu-text-primary)] truncate">
                  {describeFormulaExpression(previewFormulaConfig, targetFields, dir)}
                </span>
                {formulaFormat === 'money' && (
                  <span className="ms-auto text-[10.5px] font-mono text-[var(--cu-text-muted)] shrink-0">
                    {currency}
                  </span>
                )}
                {formulaFormat === 'percent' && (
                  <span className="ms-auto text-[10.5px] font-mono text-[var(--cu-text-muted)] shrink-0">
                    %
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Currency Selector (for Money) */}
        {type === 'money' && (
          <div className="space-y-1.5">
            <label className="text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              {isRtl ? 'العملة' : 'Currency'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_FIELD_CURRENCIES.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setCurrency(curr)}
                  className={cn(
                    'min-h-9 md:min-h-8 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors',
                    currency === curr
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent)] text-white'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                  )}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Options Builder (for Dropdown) */}
        {type === 'dropdown' && (
          <div className="space-y-2">
            <label className="text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              {isRtl ? 'خيارات القائمة' : 'Dropdown options'}
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="auto"
                value={newOptionLabel}
                onChange={(e) => setNewOptionLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddOption();
                  }
                }}
                placeholder={isRtl ? 'اكتب خياراً واضغط Enter...' : 'Add option & press Enter...'}
                className="flex-1 h-9 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)]"
              />
              <button
                type="button"
                onClick={handleAddOption}
                className="h-9 px-3 rounded-lg bg-[var(--cu-accent)] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isRtl ? 'إضافة' : 'Add'}</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {CUSTOM_FIELD_OPTION_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewOptionColor(c)}
                  aria-label={c}
                  className={cn(
                    'w-5 h-5 rounded-full cursor-pointer transition-transform',
                    newOptionColor === c && 'ring-2 ring-offset-2 ring-[var(--cu-text-primary)] scale-110'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            {options.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {options.map((opt) => (
                  <span
                    key={opt.id}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-semibold text-white"
                    style={{ backgroundColor: opt.color }}
                  >
                    <span dir="auto">{opt.label}</span>
                    <button
                      type="button"
                      onClick={() => setOptions((prev) => prev.filter((o) => o.id !== opt.id))}
                      aria-label={isRtl ? 'حذف الخيار' : 'Remove option'}
                      className="hover:opacity-75 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <p className="text-xs font-semibold text-rose-500">{errorMsg}</p>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--cu-border)]">
          {editingField && onDelete ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDelete()}
              className="min-h-10 md:min-h-8 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isRtl ? 'حذف الحقل' : 'Delete'}</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="min-h-10 md:min-h-8 px-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs font-semibold text-[var(--cu-text-secondary)] cursor-pointer"
            >
              {isRtl ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-10 md:min-h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {editingField ? (isRtl ? 'حفظ التعديلات' : 'Save') : isRtl ? 'إضافة الحقل' : 'Create'}
            </button>
          </div>
        </div>
      </form>
    </ResponsiveOverlay>
  );
};
