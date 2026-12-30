import React, { useState } from 'react';
import { Check, ExternalLink, MessageCircle, Pencil, Phone, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { cn } from '../../../lib/utils';
import type { WorkCustomFieldDef, WorkCustomFieldValue } from '../../../types';
import { formatMoneyValue, formatNumberValue, parsePhoneOrUrl } from './workCustomFields';

interface WorkCustomFieldCellProps {
  field: WorkCustomFieldDef;
  value: WorkCustomFieldValue | undefined;
  dir?: 'ltr' | 'rtl';
  readOnly?: boolean;
  calculateMode?: boolean;
  isSelectedForCalc?: boolean;
  onSelectForCalc?: (e: React.MouseEvent, numericValue: number) => void;
  onChange: (nextValue: WorkCustomFieldValue) => void;
}

export const WorkCustomFieldCell: React.FC<WorkCustomFieldCellProps> = ({
  field,
  value,
  dir = 'rtl',
  readOnly = false,
  calculateMode = false,
  isSelectedForCalc = false,
  onSelectForCalc,
  onChange,
}) => {
  const isRtl = dir === 'rtl';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const startEdit = (initial: string) => {
    if (readOnly) return;
    setDraft(initial);
    setEditing(true);
  };

  if (field.type === 'checkbox') {
    const checked = value === true;
    return (
      <button
        type="button"
        disabled={readOnly}
        onClick={() => onChange(!checked)}
        aria-label={field.name}
        aria-pressed={checked}
        className="w-full h-full min-h-8 flex items-center justify-center cursor-pointer disabled:cursor-default"
      >
        <span
          className={cn(
            'w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors',
            checked
              ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
              : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
          )}
        >
          {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
        </span>
      </button>
    );
  }

  if (field.type === 'dropdown') {
    const opts = field.options ?? [];
    const selected = typeof value === 'string' ? opts.find((o) => o.id === value) : undefined;
    if (readOnly) {
      return selected ? (
        <span
          className="px-2 py-0.5 rounded text-[11px] font-semibold text-white truncate max-w-full"
          style={{ backgroundColor: selected.color }}
        >
          {selected.label}
        </span>
      ) : (
        <span className="text-xs text-[var(--cu-text-muted)]">-</span>
      );
    }

    return (
      <Popover open={dropdownOpen} onOpenChange={setDropdownOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="w-full min-h-8 px-1 rounded flex items-center justify-start hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer truncate"
          >
            {selected ? (
              <span
                dir="auto"
                className="px-2 py-0.5 rounded text-[11px] font-semibold text-white truncate max-w-full"
                style={{ backgroundColor: selected.color }}
              >
                {selected.label}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--cu-text-muted)]">-</span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          data-work-popover="true"
          dir={dir}
          align="start"
          className="w-48 p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl z-[var(--z-popover)] space-y-0.5"
        >
          {opts.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChange(opt.id);
                setDropdownOpen(false);
              }}
              className="w-full min-h-9 md:min-h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <span
                dir="auto"
                className="px-2 py-0.5 rounded text-[11px] font-semibold text-white truncate"
                style={{ backgroundColor: opt.color }}
              >
                {opt.label}
              </span>
              {selected?.id === opt.id && (
                <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
              )}
            </button>
          ))}
          {selected && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setDropdownOpen(false);
              }}
              className="w-full min-h-8 md:min-h-7 px-2 rounded-md flex items-center gap-1.5 text-[11px] text-[var(--cu-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer border-t border-[var(--cu-border)] mt-1 pt-1"
            >
              <X className="w-3 h-3" />
              <span>{isRtl ? 'مسح الاختيار' : 'Clear'}</span>
            </button>
          )}
        </PopoverContent>
      </Popover>
    );
  }

  if (field.type === 'money' || field.type === 'number') {
    const numVal = typeof value === 'number' && Number.isFinite(value) ? value : null;

    if (editing) {
      const commit = () => {
        setEditing(false);
        const cleaned = draft.replace(/,/g, '').trim();
        if (!cleaned) {
          onChange(null);
          return;
        }
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed)) onChange(parsed);
      };
      return (
        <input
          type="text"
          inputMode="decimal"
          dir="ltr"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(false);
            }
          }}
          className="w-full h-7 px-1.5 rounded border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-xs font-mono tabular-nums text-[var(--cu-text-primary)] focus:outline-none"
        />
      );
    }

    const display =
      numVal === null
        ? '-'
        : field.type === 'money'
        ? formatMoneyValue(numVal, field.currency, dir)
        : formatNumberValue(numVal);

    return (
      <button
        type="button"
        onClick={(e) => {
          if (numVal !== null && onSelectForCalc && (calculateMode || e.ctrlKey || e.metaKey || e.shiftKey)) {
            e.preventDefault();
            e.stopPropagation();
            onSelectForCalc(e, numVal);
            return;
          }
          startEdit(numVal !== null ? String(numVal) : '');
        }}
        className={cn(
          'w-full min-h-8 px-1.5 rounded flex items-center justify-end text-end text-xs font-mono tabular-nums transition-colors cursor-pointer truncate',
          isSelectedForCalc
            ? 'ring-2 ring-inset ring-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/70 font-bold text-[var(--cu-text-primary)]'
            : numVal === null
            ? 'text-[var(--cu-text-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            : 'font-semibold text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
        )}
      >
        <span className="truncate">{display}</span>
      </button>
    );
  }

  // Text or Phone / URL
  const strVal = typeof value === 'string' ? value : '';
  if (editing) {
    const commit = () => {
      setEditing(false);
      const next = draft.trim();
      onChange(next ? next : null);
    };
    return (
      <input
        type="text"
        dir={field.type === 'phone_url' ? 'ltr' : 'auto'}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setEditing(false);
          }
        }}
        className="w-full h-7 px-1.5 rounded border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] focus:outline-none"
      />
    );
  }

  if (field.type === 'phone_url' && strVal) {
    const parsed = parsePhoneOrUrl(strVal);
    return (
      <div className="w-full min-h-8 px-1 flex items-center justify-between gap-1 group/cf min-w-0">
        {parsed.href ? (
          <a
            href={parsed.href}
            target={parsed.kind === 'url' ? '_blank' : undefined}
            rel={parsed.kind === 'url' ? 'noopener noreferrer' : undefined}
            onClick={(e) => e.stopPropagation()}
            dir="ltr"
            className="flex-1 min-w-0 truncate text-xs font-medium text-[var(--cu-accent)] hover:underline inline-flex items-center gap-1"
            title={strVal}
          >
            {parsed.kind === 'url' ? (
              <ExternalLink className="w-3 h-3 shrink-0" />
            ) : (
              <Phone className="w-3 h-3 shrink-0" />
            )}
            <span className="truncate">{parsed.display}</span>
          </a>
        ) : (
          <span dir="auto" className="flex-1 min-w-0 truncate text-xs text-[var(--cu-text-primary)]">
            {parsed.display}
          </span>
        )}
        <div className="flex items-center gap-0.5 shrink-0">
          {parsed.whatsappHref && (
            <a
              href={parsed.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label="WhatsApp"
              title="WhatsApp"
              className="w-5 h-5 rounded flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
            >
              <MessageCircle className="w-3 h-3" />
            </a>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={() => startEdit(strVal)}
              aria-label={isRtl ? 'تعديل' : 'Edit'}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] opacity-0 group-hover/cf:opacity-100 hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => startEdit(strVal)}
      className={cn(
        'w-full min-h-8 px-1.5 rounded flex items-center justify-start text-start text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer truncate',
        strVal ? 'text-[var(--cu-text-primary)]' : 'text-[var(--cu-text-muted)]'
      )}
    >
      <span dir="auto" className="truncate">
        {strVal || '-'}
      </span>
    </button>
  );
};
