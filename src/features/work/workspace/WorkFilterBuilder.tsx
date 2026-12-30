import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Circle,
  Coins,
  Filter,
  Flag,
  Hash,
  ListFilter,
  Phone,
  Plus,
  Search,
  Sigma,
  Tag,
  Trash2,
  Type,
  UserRound,
  X,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { WorkCustomFieldDef } from '../../../types';
import { CLICKUP_PRIORITIES } from '../design/clickupTokens';
import type { WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkCompactSelect } from './WorkCompactSelect';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import { DEFAULT_WORKSPACE_STATUSES, type WorkCustomStatus } from './workStatusConfig';
import {
  getActiveFilterCount,
  type WorkFilterOperator,
  type WorkFilterRule,
  type WorkFilterRuleField,
  type WorkFilterState,
} from './workWorkspaceEngine';

interface FilterFieldMeta {
  key: WorkFilterRuleField;
  labelEn: string;
  labelAr: string;
  icon: React.ReactNode;
  operators: WorkFilterOperator[];
}

const FILTER_FIELDS: FilterFieldMeta[] = [
  {
    key: 'status',
    labelEn: 'Status',
    labelAr: 'الحالة',
    icon: <Circle className="w-3.5 h-3.5" />,
    operators: ['is', 'is_not'],
  },
  {
    key: 'tags',
    labelEn: 'Tags',
    labelAr: 'الوسوم',
    icon: <Tag className="w-3.5 h-3.5" />,
    operators: ['is', 'is_not', 'is_set', 'is_not_set'],
  },
  {
    key: 'dueDate',
    labelEn: 'Due date',
    labelAr: 'تاريخ الاستحقاق',
    icon: <Calendar className="w-3.5 h-3.5" />,
    operators: ['is', 'is_not', 'is_set', 'is_not_set'],
  },
  {
    key: 'priority',
    labelEn: 'Priority',
    labelAr: 'الأولوية',
    icon: <Flag className="w-3.5 h-3.5" />,
    operators: ['is', 'is_not', 'is_set', 'is_not_set'],
  },
  {
    key: 'assignee',
    labelEn: 'Assignee',
    labelAr: 'المسؤول',
    icon: <UserRound className="w-3.5 h-3.5" />,
    operators: ['is', 'is_not', 'is_set', 'is_not_set'],
  },
  {
    key: 'archived',
    labelEn: 'Archived',
    labelAr: 'مؤرشفة',
    icon: <Archive className="w-3.5 h-3.5" />,
    operators: ['is', 'is_not'],
  },
];

const OPERATOR_LABELS: Record<WorkFilterOperator, { en: string; ar: string }> = {
  is: { en: 'Is', ar: 'يساوي' },
  is_not: { en: 'Is not', ar: 'لا يساوي' },
  is_set: { en: 'Is set', ar: 'محدد' },
  is_not_set: { en: 'Is not set', ar: 'غير محدد' },
  gt: { en: 'Greater than', ar: 'أكبر من' },
  lt: { en: 'Less than', ar: 'أصغر من' },
};

const DUE_PRESETS = [
  { value: 'today', en: 'Today', ar: 'اليوم' },
  { value: 'tomorrow', en: 'Tomorrow', ar: 'غداً' },
  { value: 'overdue', en: 'Overdue', ar: 'متأخرة' },
  { value: 'this_week', en: 'This week', ar: 'هذا الأسبوع' },
  { value: 'upcoming', en: 'Upcoming', ar: 'قادمة' },
];

function createWorkFilterRule(field: WorkFilterRuleField = 'tags'): WorkFilterRule {
  return {
    id: `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    field,
    operator: 'is',
    values: [],
  };
}

interface ValueOption {
  value: string;
  label: string;
  color?: string;
  icon?: React.ReactNode;
}

const RuleValueMultiSelect: React.FC<{
  dir: 'ltr' | 'rtl';
  options: ValueOption[];
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}> = ({ dir, options, values, onChange, placeholder }) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(open && !isMobile, () => setOpen(false), [triggerRef, contentRef]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const toggleVal = (val: string) => {
    if (values.includes(val)) onChange(values.filter((v) => v !== val));
    else onChange([...values, val]);
  };

  const selectedOptions = values
    .map((v) => options.find((o) => o.value === v))
    .filter((o): o is ValueOption => Boolean(o));

  const triggerButton = (
    <button
      ref={triggerRef}
      type="button"
      dir={dir}
      onClick={isMobile ? () => setOpen(true) : undefined}
      className="w-full min-h-11 md:min-h-8 md:h-auto py-1 px-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-between gap-1.5 text-start cursor-pointer transition-colors"
    >
      <span className="flex items-center flex-wrap gap-1 min-w-0 flex-1">
        {selectedOptions.length === 0 ? (
          <span className="text-xs text-[var(--cu-text-muted)] truncate">{placeholder}</span>
        ) : (
          selectedOptions.map((opt) => (
            <span
              key={opt.value}
              dir="auto"
              className="h-5 px-1.5 rounded-[var(--cu-radius-xs)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-semibold inline-flex items-center gap-1 max-w-[130px] truncate"
            >
              {opt.color && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: opt.color }}
                />
              )}
              <span className="truncate">{opt.label}</span>
            </span>
          ))
        )}
      </span>
      <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0 opacity-70" />
    </button>
  );

  const listContent = (
    <div dir={dir} className="space-y-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isRtl ? 'بحث...' : 'Search...'}
          className="w-full min-h-10 md:min-h-8 md:h-8 ps-8 pe-7 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isRtl ? 'مسح' : 'Clear'}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      <div className={cn('overflow-y-auto space-y-0.5', isMobile ? 'max-h-[45dvh]' : 'max-h-[220px]')}>
        {filtered.length === 0 ? (
          <div className="py-4 text-center text-xs text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد خيارات' : 'No options'}
          </div>
        ) : (
          filtered.map((opt) => {
            const active = values.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleVal(opt.value)}
                className={cn(
                  'w-full min-h-10 md:min-h-8 px-2 rounded-[var(--cu-radius-sm)] flex items-center justify-between gap-2 text-xs text-start cursor-pointer transition-colors',
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                    : 'text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {opt.icon ? (
                    <span className="shrink-0">{opt.icon}</span>
                  ) : opt.color ? (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                  ) : null}
                  <span dir="auto" className="truncate">{opt.label}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerButton}
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={placeholder}
          bodyClassName="py-3"
        >
          {listContent}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(''); }}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        dir={dir}
        align="start"
        data-work-popover="true"
        className="w-60 p-2 rounded-[var(--cu-radius-md)] border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[calc(var(--z-popover)+2)]"
      >
        {listContent}
      </PopoverContent>
    </Popover>
  );
};

export interface WorkFilterBuilderProps {
  dir?: 'ltr' | 'rtl';
  filters: WorkFilterState;
  onChangeFilters: (patch: Partial<WorkFilterState>) => void;
  onClearFilters: () => void;
  statusList?: WorkCustomStatus[];
  availableTags?: string[];
  assigneeOptions?: WorkAssigneeOption[];
  customFields?: WorkCustomFieldDef[];
}

function getCustomFieldFilterIcon(cf: WorkCustomFieldDef): React.ReactNode {
  switch (cf.type) {
    case 'money':
      return <Coins className="w-3.5 h-3.5" />;
    case 'number':
      return <Hash className="w-3.5 h-3.5" />;
    case 'dropdown':
      return <ListFilter className="w-3.5 h-3.5" />;
    case 'checkbox':
      return <CheckSquare className="w-3.5 h-3.5" />;
    case 'phone_url':
      return <Phone className="w-3.5 h-3.5" />;
    case 'formula':
      return <Sigma className="w-3.5 h-3.5" />;
    case 'text':
    default:
      return <Type className="w-3.5 h-3.5" />;
  }
}

export const WorkFilterBuilderBody: React.FC<WorkFilterBuilderProps> = ({
  dir = 'ltr',
  filters,
  onChangeFilters,
  onClearFilters,
  statusList = DEFAULT_WORKSPACE_STATUSES,
  availableTags = [],
  assigneeOptions = [],
  customFields = [],
}) => {
  const isRtl = dir === 'rtl';
  const [starterRule] = useState<WorkFilterRule>(() => createWorkFilterRule('tags'));
  const storedRules = filters.rules ?? [];
  const displayedRules = storedRules.length > 0 ? storedRules : [starterRule];
  const activeCount = getActiveFilterCount(filters);
  const matchMode = filters.rulesMatch === 'or' ? 'or' : 'and';

  const allFilterFields = useMemo<FilterFieldMeta[]>(() => {
    const cfMetas: FilterFieldMeta[] = customFields.map((cf) => ({
      key: `cf:${cf.id}` as WorkFilterRuleField,
      labelEn: cf.type === 'formula' ? `fx ${cf.name}` : cf.name,
      labelAr: cf.type === 'formula' ? `fx ${cf.name}` : cf.name,
      icon: getCustomFieldFilterIcon(cf),
      operators:
        cf.type === 'money' || cf.type === 'number' || cf.type === 'formula'
          ? ['gt', 'lt', 'is', 'is_not', 'is_set', 'is_not_set']
          : cf.type === 'checkbox'
          ? ['is', 'is_not']
          : ['is', 'is_not', 'is_set', 'is_not_set'],
    }));
    return [...FILTER_FIELDS, ...cfMetas];
  }, [customFields]);

  const commitRules = (next: WorkFilterRule[]) => {
    onChangeFilters({ rules: next });
  };

  const updateRule = (id: string, patch: Partial<WorkFilterRule>) => {
    const base = storedRules.length > 0 ? storedRules : [starterRule];
    commitRules(base.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRule = (id: string) => {
    if (storedRules.length <= 1) {
      commitRules([]);
      return;
    }
    commitRules(storedRules.filter((r) => r.id !== id));
  };

  const addRule = () => {
    const base = storedRules.length > 0 ? storedRules : [starterRule];
    commitRules([...base, createWorkFilterRule('status')]);
  };

  const getValueOptions = (field: WorkFilterRuleField): ValueOption[] => {
    if (field.startsWith('cf:')) {
      const cf = customFields.find((f) => f.id === field.slice(3));
      if (!cf) return [];
      if (cf.type === 'dropdown') {
        return (cf.options ?? []).map((opt) => ({
          value: opt.id,
          label: opt.label,
          color: opt.color,
        }));
      }
      if (cf.type === 'checkbox') {
        return [
          { value: 'true', label: isRtl ? 'نعم (محدد)' : 'Checked' },
          { value: 'false', label: isRtl ? 'لا (غير محدد)' : 'Unchecked' },
        ];
      }
      return [];
    }
    if (field === 'status') {
      return statusList.map((s) => ({
        value: s.id,
        label: s.label,
        color: s.color,
      }));
    }
    if (field === 'tags') {
      return availableTags.map((tag) => ({
        value: tag,
        label: tag,
        icon: <Tag className="w-3 h-3 text-[var(--cu-accent)]" />,
      }));
    }
    if (field === 'dueDate') {
      return DUE_PRESETS.map((p) => ({
        value: p.value,
        label: isRtl ? p.ar : p.en,
        icon: <Calendar className="w-3 h-3 text-[var(--cu-text-muted)]" />,
      }));
    }
    if (field === 'priority') {
      return CLICKUP_PRIORITIES.map((p) => ({
        value: p.key,
        label: isRtl ? p.labelAr : p.labelEn,
        icon: <Flag className="w-3 h-3" style={{ color: p.color, fill: p.color }} />,
      }));
    }
    if (field === 'assignee') {
      return [
        {
          value: '__unassigned__',
          label: isRtl ? 'غير مسند' : 'Unassigned',
          icon: <UserRound className="w-3 h-3 text-[var(--cu-text-muted)]" />,
        },
        ...assigneeOptions.map((a) => ({
          value: a.id,
          label: a.label,
        })),
      ];
    }
    return [
      { value: 'true', label: isRtl ? 'مؤرشفة' : 'Archived' },
      { value: 'false', label: isRtl ? 'غير مؤرشفة' : 'Not archived' },
    ];
  };

  return (
    <div dir={dir} className="space-y-2.5 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-1.5 border-b border-[var(--cu-border)]">
        <span className="text-[13px] font-bold text-[var(--cu-text-primary)]">
          {isRtl ? 'التصفية (Filters)' : 'Filters'}
        </span>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onClearFilters}
            className="min-h-8 md:min-h-6 px-2 rounded-[var(--cu-radius-sm)] text-[11px] font-semibold text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer transition-colors"
          >
            {isRtl ? 'مسح الكل' : 'Clear all'}
          </button>
        )}
      </div>

      {/* Rules list */}
      <div className="space-y-2">
        {displayedRules.map((rule, idx) => {
          const fieldMeta =
            allFilterFields.find((f) => f.key === rule.field) ?? allFilterFields[0];
          const customField = rule.field.startsWith('cf:')
            ? customFields.find((f) => f.id === rule.field.slice(3))
            : undefined;
          const isScalarCf =
            customField &&
            (customField.type === 'money' ||
              customField.type === 'number' ||
              customField.type === 'formula' ||
              customField.type === 'text' ||
              customField.type === 'phone_url');
          const needsValue =
            rule.operator === 'is' ||
            rule.operator === 'is_not' ||
            rule.operator === 'gt' ||
            rule.operator === 'lt';
          const valueOptions = getValueOptions(rule.field);

          return (
            <div key={rule.id} className="space-y-1">
              {idx > 0 && (
                <div className="flex items-center gap-1 ps-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFilters({ rulesMatch: matchMode === 'and' ? 'or' : 'and' })
                    }
                    className="h-5 px-1.5 rounded-[var(--cu-radius-xs)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[10px] font-bold uppercase text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer"
                    title={isRtl ? 'تبديل بين AND / OR' : 'Toggle AND / OR'}
                  >
                    {matchMode === 'and' ? (isRtl ? 'و (AND)' : 'AND') : isRtl ? 'أو (OR)' : 'OR'}
                  </button>
                </div>
              )}

              <div className="rounded-[var(--cu-radius-md)] border border-[var(--cu-border)] bg-[var(--cu-bg-app)] p-2 flex flex-col sm:flex-row sm:items-center gap-1.5">
                {/* Field selector */}
                <div className="w-full sm:w-[144px] shrink-0">
                  <WorkCompactSelect
                    dir={dir}
                    variant="bordered"
                    searchable
                    menuWidth={210}
                    value={rule.field}
                    onChange={(nextField) => {
                      const targetField = nextField as WorkFilterRuleField;
                      const meta = allFilterFields.find((f) => f.key === targetField);
                      const nextOp: WorkFilterOperator =
                        meta && meta.operators.includes(rule.operator)
                          ? rule.operator
                          : meta?.operators[0] ?? 'is';
                      updateRule(rule.id, {
                        field: targetField,
                        operator: nextOp,
                        values: [],
                      });
                    }}
                    options={allFilterFields.map((f) => ({
                      value: f.key,
                      label: isRtl ? f.labelAr : f.labelEn,
                      icon: f.icon,
                    }))}
                    ariaLabel={isRtl ? 'حقل الفلتر' : 'Filter field'}
                  />
                </div>

                {/* Operator selector */}
                <div className="w-full sm:w-[106px] shrink-0">
                  <WorkCompactSelect
                    dir={dir}
                    variant="bordered"
                    searchable={false}
                    menuWidth={140}
                    value={rule.operator}
                    onChange={(nextOp) =>
                      updateRule(rule.id, {
                        operator: nextOp as WorkFilterOperator,
                        values:
                          nextOp === 'is_set' || nextOp === 'is_not_set'
                            ? []
                            : rule.values,
                      })
                    }
                    options={fieldMeta.operators.map((op) => ({
                      value: op,
                      label: isRtl ? OPERATOR_LABELS[op].ar : OPERATOR_LABELS[op].en,
                    }))}
                    ariaLabel={isRtl ? 'عامل المقارنة' : 'Filter operator'}
                  />
                </div>

                {/* Value input / multi-select */}
                {needsValue && (
                  <div className="flex-1 min-w-[140px]">
                    {isScalarCf ? (
                      <input
                        type="text"
                        inputMode={
                          customField.type === 'money' ||
                          customField.type === 'number' ||
                          customField.type === 'formula'
                            ? 'decimal'
                            : 'text'
                        }
                        dir={
                          customField.type === 'money' ||
                          customField.type === 'number' ||
                          customField.type === 'formula' ||
                          customField.type === 'phone_url'
                            ? 'ltr'
                            : 'auto'
                        }
                        value={rule.values[0] ?? ''}
                        onChange={(e) =>
                          updateRule(rule.id, {
                            values: e.target.value ? [e.target.value] : [],
                          })
                        }
                        placeholder={
                          customField.type === 'money' ||
                          customField.type === 'number' ||
                          customField.type === 'formula'
                            ? isRtl
                              ? 'أدخل رقماً...'
                              : 'Enter number...'
                            : isRtl
                            ? 'ابحث بنص...'
                            : 'Contains text...'
                        }
                        className="w-full min-h-10 md:min-h-8 md:h-8 px-2.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs font-mono tabular-nums text-[var(--cu-text-primary)] placeholder:font-sans placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
                      />
                    ) : (
                      <RuleValueMultiSelect
                        dir={dir}
                        options={valueOptions}
                        values={rule.values}
                        onChange={(vals) => updateRule(rule.id, { values: vals })}
                        placeholder={isRtl ? 'اختر قيمة...' : 'Select value...'}
                      />
                    )}
                  </div>
                )}

                {/* Delete rule */}
                <button
                  type="button"
                  onClick={() => removeRule(rule.id)}
                  aria-label={isRtl ? 'حذف الشرط' : 'Remove filter'}
                  className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-[var(--cu-radius-sm)] flex items-center justify-center text-[var(--cu-text-muted)] hover:text-danger-text hover:bg-danger-soft cursor-pointer shrink-0 self-end sm:self-center transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Filter CTA */}
      <button
        type="button"
        onClick={addRule}
        className="min-h-9 md:min-h-7 px-2 rounded-[var(--cu-radius-sm)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/50 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isRtl ? 'إضافة فلتر' : 'Add filter'}</span>
      </button>
    </div>
  );
};

export const WorkFilterPopover: React.FC<WorkFilterBuilderProps> = (props) => {
  const { dir = 'ltr', filters } = props;
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const activeCount = getActiveFilterCount(filters);

  const trigger = (
    <button
      type="button"
      onClick={isMobile ? () => setOpen(true) : undefined}
      className={cn(
        'min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-[var(--cu-radius-sm)] border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
        activeCount > 0
          ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
          : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
      )}
    >
      <Filter className="w-3 h-3 shrink-0" />
      <span>
        {activeCount > 0
          ? isRtl
            ? `${activeCount} فلتر`
            : `${activeCount} Filter`
          : isRtl
          ? 'فلتر'
          : 'Filter'}
      </span>
    </button>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'تصفية المهام' : 'Filters'}
          bodyClassName="py-3"
        >
          <WorkFilterBuilderBody {...props} />
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        dir={dir}
        data-work-popover="true"
        onInteractOutside={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest('[data-work-popover="true"], [data-radix-popper-content-wrapper]')) {
            e.preventDefault();
          }
        }}
        className="w-[560px] max-w-[calc(100vw-24px)] p-3 rounded-[var(--cu-radius-lg)] border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        <WorkFilterBuilderBody {...props} />
      </PopoverContent>
    </Popover>
  );
};
