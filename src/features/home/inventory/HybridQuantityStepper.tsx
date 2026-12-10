import { useState } from 'react';
import { AutoComplete, InputNumber } from 'antd';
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

  if (editing) {
    return (
      <div
        className="inline-flex flex-wrap items-center gap-1"
        onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            setEditing(false);
          }
        }}
      >
        <InputNumber
          autoFocus
          size="small"
          min={0}
          step={0.25}
          value={qtyDraft}
          onChange={v => setQtyDraft(typeof v === 'number' ? v : null)}
          onPressEnter={() => void saveEdit()}
          placeholder="الكمية"
          className="w-[74px]!"
          aria-label="الكمية"
        />
        <AutoComplete
          size="small"
          value={unitDraft}
          onChange={setUnitDraft}
          options={COMMON_UNITS.map(value => ({ value }))}
          placeholder="الوحدة"
          className="w-[78px]!"
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void saveEdit();
            }
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void saveEdit()}
          aria-label="حفظ الكمية"
          className="grid size-7 place-items-center rounded-lg bg-home-button text-home-button-text hover:bg-home-button-hover"
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          aria-label="إلغاء"
          className="grid size-7 place-items-center rounded-lg border border-home-border bg-home-raised text-home-muted hover:text-home-text"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  if (item.quantity === null) {
    return (
      <button
        type="button"
        onClick={e => {
          e.stopPropagation();
          openEditor();
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-home-border bg-home-raised/60 px-2.5 text-xs font-bold text-home-muted transition-colors hover:border-home-accent hover:text-home-accent"
        title="اضغط لتحديد الكمية والوحدة"
      >
        <span>{formatInventoryQuantity(item)}</span>
        <Pencil size={12} />
      </button>
    );
  }

  const hClass = size === 'md' ? 'h-10' : 'h-8';
  const btnW = size === 'md' ? 'w-9' : 'w-7';

  return (
    <div
      className={`inline-flex ${hClass} items-center overflow-hidden rounded-xl border border-home-border bg-home-panel shadow-2xs`}
      role="group"
      aria-label={`كمية ${item.name}`}
      onClick={e => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={busy || item.quantity <= 0}
        onClick={() => void step(-1)}
        aria-label="إنقاص"
        className={`grid ${btnW} h-full place-items-center text-home-muted transition-colors hover:bg-home-raised hover:text-home-accent disabled:opacity-35`}
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        onClick={openEditor}
        title="اضغط لتعديل الرقم والوحدة يدويًا"
        className="group flex h-full min-w-[66px] items-center justify-center gap-1 border-x border-home-border px-2 text-xs font-extrabold text-home-text transition-colors hover:bg-home-selection hover:text-home-selection-text"
      >
        <span className="tabular-nums">{formatInventoryQuantity(item)}</span>
        <Pencil size={11} className="opacity-0 transition-opacity group-hover:opacity-70" />
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => void step(1)}
        aria-label="زيادة"
        className={`grid ${btnW} h-full place-items-center text-home-muted transition-colors hover:bg-home-raised hover:text-home-accent disabled:opacity-35`}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
