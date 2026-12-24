import { useState } from 'react';
import { AutoComplete, InputNumber, Popover } from 'antd';
import { Check, Minus, Pencil, Plus, X } from 'lucide-react';
import type { InventoryItem } from './inventoryModel';
import { formatInventoryQuantity } from './inventoryPresentation';

const COMMON_UNITS = ['كيلو', 'جرام', 'لتر', 'كيس', 'قطعة', 'علبة', 'برطمان', 'زجاجة', 'شريط'];

export function getStepSize(item: InventoryItem): number {
  if (
    ['كيلو', 'لتر'].includes(item.unit) &&
    item.quantity !== null &&
    (item.quantity % 1 !== 0 || item.quantity < 3)
  ) {
    return 0.25;
  }
  return 1;
}

interface HybridQuantityStepperProps {
  item: InventoryItem;
  busy?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  onCommit: (nextQty: number | null, nextUnit: string) => Promise<void> | void;
}

/**
 * Hybrid Stepper:
 * - `-` / `+` buttons for 1-click adjustment
 * - Click the center number/unit to edit quantity & unit directly inline (Enter to save)
 */
export function HybridQuantityStepper({
  item,
  busy = false,
  disabled = false,
  size = 'sm',
  onCommit,
}: HybridQuantityStepperProps) {
  const [editing, setEditing] = useState(false);
  const [qtyDraft, setQtyDraft] = useState<number | null>(item.quantity);
  const [unitDraft, setUnitDraft] = useState(item.unit);

  const openEditor = () => {
    setQtyDraft(item.quantity);
    setUnitDraft(item.unit);
    setEditing(true);
  };

  const saveEdit = async () => {
    setEditing(false);
    const trimmedUnit = unitDraft.trim();
    if (qtyDraft === item.quantity && trimmedUnit === item.unit) return;
    await onCommit(qtyDraft, trimmedUnit);
  };

  const step = async (delta: -1 | 1) => {
    if (busy || item.quantity === null) return;
    const stepSize = getStepSize(item);
    const next = Math.max(0, Math.round((item.quantity + delta * stepSize) * 1000) / 1000);
    if (next === item.quantity) return;
    await onCommit(next, item.unit);
  };

  const editorPopover = (
    <div
      dir="rtl"
      className="home-theme flex w-[228px] flex-col gap-2.5 rounded-2xl border border-home-border bg-home-panel p-3 text-home-text shadow-xl"
      onClick={e => e.stopPropagation()}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setEditing(false);
        }
      }}
    >
      <div className="text-[11px] font-extrabold text-home-muted">تعديل كمية «{item.name}»</div>
      <div className="grid grid-cols-2 gap-2">
        <InputNumber
          autoFocus
          size="middle"
          min={0}
          step={0.25}
          value={qtyDraft}
          onChange={v => setQtyDraft(typeof v === 'number' ? v : null)}
          onPressEnter={() => void saveEdit()}
          placeholder="الكمية"
          className="w-full!"
          aria-label="الكمية"
        />
        <AutoComplete
          size="middle"
          value={unitDraft}
          onChange={setUnitDraft}
          options={COMMON_UNITS.map(value => ({ value }))}
          placeholder="الوحدة"
          className="w-full!"
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void saveEdit();
            }
          }}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void saveEdit()}
          aria-label="حفظ الكمية"
          className="inline-flex h-8.5 flex-1 items-center justify-center gap-1 rounded-xl bg-home-button text-xs font-bold text-home-button-text hover:bg-home-button-hover"
        >
          <Check size={14} />
          <span>حفظ</span>
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          aria-label="إلغاء"
          className="inline-flex h-8.5 items-center justify-center rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-muted hover:text-home-text"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );

  if (disabled) {
    return (
      <span className="inline-flex h-8 items-center rounded-xl border border-home-border bg-home-raised/60 px-3 text-xs font-extrabold tabular-nums text-home-text">
        {formatInventoryQuantity(item)}
      </span>
    );
  }

  if (item.quantity === null) {
    return (
      <Popover
        open={editing}
        onOpenChange={next => (next ? openEditor() : setEditing(false))}
        trigger="click"
        placement="bottom"
        arrow={false}
        autoAdjustOverflow
        zIndex={1400}
        styles={{ container: { padding: 0, background: 'transparent', boxShadow: 'none' } }}
        content={editorPopover}
      >
        <button
          type="button"
          onClick={e => e.stopPropagation()}
          className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-dashed border-home-border-strong bg-home-raised/60 px-2.5 text-xs font-bold text-home-muted transition-colors hover:border-home-accent hover:text-home-accent"
          title="اضغط لتحديد الكمية والوحدة"
        >
          <span>{formatInventoryQuantity(item)}</span>
          <Pencil size={11} />
        </button>
      </Popover>
    );
  }

  const hClass = size === 'md' ? 'h-10' : 'h-9';
  const btnSize = size === 'md' ? 'size-8' : 'size-7';

  return (
    <div
      className={`inline-flex ${hClass} items-center gap-1 rounded-xl border border-home-border bg-home-raised/70 p-1 shadow-2xs`}
      role="group"
      aria-label={`كمية ${item.name}`}
      onClick={e => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={busy || item.quantity <= 0}
        onClick={() => void step(-1)}
        aria-label="إنقاص"
        className={`grid ${btnSize} shrink-0 place-items-center rounded-lg bg-rose-500/14 text-rose-600 transition-all hover:bg-rose-500/22 active:scale-95 disabled:opacity-35 dark:text-rose-400`}
      >
        <Minus size={14} strokeWidth={2.5} />
      </button>

      <Popover
        open={editing}
        onOpenChange={next => (next ? openEditor() : setEditing(false))}
        trigger="click"
        placement="bottom"
        arrow={false}
        autoAdjustOverflow
        zIndex={1400}
        styles={{ container: { padding: 0, background: 'transparent', boxShadow: 'none' } }}
        content={editorPopover}
      >
        <button
          type="button"
          title="اضغط لتعديل الرقم والوحدة يدويًا"
          className="flex h-full min-w-[54px] items-center justify-center rounded-lg border border-home-border/80 bg-home-panel px-2 text-xs font-black tabular-nums text-home-text shadow-2xs transition-colors hover:border-home-accent hover:text-home-accent sm:min-w-[64px]"
        >
          {formatInventoryQuantity(item)}
        </button>
      </Popover>

      <button
        type="button"
        disabled={busy}
        onClick={() => void step(1)}
        aria-label="زيادة"
        className={`grid ${btnSize} shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-700 transition-all hover:bg-emerald-500/24 active:scale-95 disabled:opacity-35 dark:text-emerald-400`}
      >
        <Plus size={14} strokeWidth={2.5} />
      </button>
    </div>
  );
}
