import { useState } from 'react';
import { Check, Minus, Pencil, Plus, X } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../../components/ui/popover';
import { cn } from '../../../lib/utils';
import { numericInput, type InventoryItem } from './inventoryModel';
import { formatInventoryQuantity } from './inventoryPresentation';
import {
  addCustomUnit,
  getUnitMeta,
  getVisibleUnits,
  useHomePreferences,
} from '../homePreferences';

export interface HybridQuantityStepperProps {
  item: InventoryItem;
  busy?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  /**
   * - `popover` (default): Opens a compact Popover editor next to the pill (for cards/list rows).
   * - `inline`: Renders the editor directly below inside flow (ZERO nested portals inside `vaul` Drawers).
   */
  editorMode?: 'popover' | 'inline';
  onCommit: (nextQty: number | null, nextUnit: string) => Promise<void> | void;
}

/**
 * Tactile Hybrid Stepper built with `shadcn/ui` primitives:
 * - Soft rose `-` / soft emerald `+` buttons inspired by modern consumer apps
 * - Center crisp pill to edit exact quantity & unit (inline inside Drawers, Popover on lists/cards)
 */
export function HybridQuantityStepper({
  item,
  busy = false,
  disabled = false,
  size = 'sm',
  editorMode = 'popover',
  onCommit,
}: HybridQuantityStepperProps) {
  const prefs = useHomePreferences();
  const visibleUnits = getVisibleUnits(prefs);
  const [editing, setEditing] = useState(false);
  const [qtyText, setQtyText] = useState<string>(
    item.quantity !== null ? String(item.quantity) : ''
  );
  const [unitDraft, setUnitDraft] = useState(item.unit);
  const [newUnitOpen, setNewUnitOpen] = useState(false);
  const [newUnitText, setNewUnitText] = useState('');
  const [localError, setLocalError] = useState('');

  const openEditor = () => {
    setQtyText(item.quantity !== null ? String(item.quantity) : '');
    setUnitDraft(item.unit);
    setLocalError('');
    setEditing(true);
  };

  const toggleInline = () => {
    if (editing) setEditing(false);
    else openEditor();
  };

  const saveEdit = async () => {
    try {
      const parsed = qtyText.trim() === '' ? null : numericInput(qtyText);
      const trimmedUnit = unitDraft.trim();
      setLocalError('');
      setEditing(false);
      if (parsed === item.quantity && trimmedUnit === item.unit) return;
      await onCommit(parsed, trimmedUnit);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'أدخل رقمًا صحيحًا.');
    }
  };

  const step = async (delta: -1 | 1) => {
    if (busy || item.quantity === null) return;
    const { step: baseStep } = getUnitMeta(item.unit, prefs);
    const stepSize =
      ['كيلو', 'لتر', 'كجم', 'كغ'].includes(item.unit.trim()) &&
      item.quantity % 1 === 0 &&
      item.quantity >= 3
        ? 1
        : baseStep;
    const next = Math.max(0, Math.round((item.quantity + delta * stepSize) * 1000) / 1000);
    if (next === item.quantity) return;
    await onCommit(next, item.unit);
  };

  const editorForm = (
    <form
      dir="rtl"
      data-vaul-no-drag
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
      className="flex flex-col gap-2.5"
      onSubmit={e => {
        e.preventDefault();
        void saveEdit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-bold text-foreground">
          كمية «{item.name}»
        </span>
        <span className="text-[11px] text-muted-foreground">الرقم والوحدة</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Input
          autoFocus
          inputMode="decimal"
          value={qtyText}
          onChange={e => setQtyText(e.target.value)}
          placeholder="الكمية"
          aria-label="الكمية"
          className="h-9.5 text-center font-bold tabular-nums"
        />
        <Input
          value={unitDraft}
          onChange={e => setUnitDraft(e.target.value)}
          placeholder="الوحدة"
          aria-label="الوحدة"
          className="h-9.5"
        />
      </div>

      {/* Snap-scroll quick unit pills for effortless mobile selection */}
      <div
        data-vaul-no-drag
        className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5"
      >
        {visibleUnits.map(u => {
          const active = unitDraft.trim() === u.label;
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => setUnitDraft(u.label)}
              className={cn(
                'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                active
                  ? 'border-primary/40 bg-primary/12 text-primary'
                  : 'border-border bg-muted/60 text-muted-foreground hover:text-foreground'
              )}
            >
              {u.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setNewUnitOpen(v => !v)}
          className="snap-start shrink-0 rounded-full border border-dashed border-border bg-transparent px-2.5 py-1 text-[11px] font-bold text-muted-foreground hover:border-primary/40 hover:text-primary cursor-pointer"
        >
          + وحدة
        </button>
      </div>

      {newUnitOpen && (
        <div className="flex items-center gap-1.5">
          <Input
            value={newUnitText}
            onChange={e => setNewUnitText(e.target.value)}
            placeholder="مثال: ربطة، طبق…"
            className="h-8.5 flex-1 text-xs"
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const created = addCustomUnit(newUnitText, 1);
                if (created) {
                  setUnitDraft(created.label);
                  setNewUnitText('');
                  setNewUnitOpen(false);
                }
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            className="h-8.5 px-2.5"
            onClick={() => {
              const created = addCustomUnit(newUnitText, 1);
              if (created) {
                setUnitDraft(created.label);
                setNewUnitText('');
                setNewUnitOpen(false);
              }
            }}
          >
            إضافة
          </Button>
        </div>
      )}

      {localError && (
        <p role="alert" className="text-[11px] font-semibold text-destructive">
          {localError}
        </p>
      )}

      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={busy} className="h-9 flex-1">
          <Check className="size-3.5" />
          <span>حفظ</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setEditing(false)}
          aria-label="إلغاء"
          className="h-9 px-3"
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </form>
  );

  if (disabled) {
    return (
      <span className="inline-flex h-9 items-center rounded-xl border border-border bg-muted/50 px-3 text-xs font-bold tabular-nums text-foreground">
        {formatInventoryQuantity(item)}
      </span>
    );
  }

  const containerHeight = size === 'md' ? 'h-10' : 'h-9';
  const stepBtnSize = size === 'md' ? 'size-8' : 'size-7';

  const stepperControl =
    item.quantity === null ? (
      editorMode === 'inline' ? (
        <Button
          type="button"
          variant="outline"
          data-vaul-no-drag
          onPointerDown={e => e.stopPropagation()}
          onClick={e => {
            e.stopPropagation();
            toggleInline();
          }}
          className={cn(
            'gap-1.5 border-dashed border-border px-3 text-xs font-bold text-muted-foreground hover:border-primary/50 hover:text-primary',
            containerHeight
          )}
          title="اضغط لتحديد الكمية والوحدة"
        >
          <span>{formatInventoryQuantity(item)}</span>
          <Pencil className="size-3.5" />
        </Button>
      ) : (
        <Popover
          open={editing}
          onOpenChange={next => (next ? openEditor() : setEditing(false))}
        >
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              onClick={e => e.stopPropagation()}
              className={cn(
                'gap-1.5 border-dashed border-border px-3 text-xs font-bold text-muted-foreground hover:border-primary/50 hover:text-primary',
                containerHeight
              )}
              title="اضغط لتحديد الكمية والوحدة"
            >
              <span>{formatInventoryQuantity(item)}</span>
              <Pencil className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            dir="rtl"
            align="center"
            collisionPadding={16}
            className="w-72 p-3.5"
            onClick={e => e.stopPropagation()}
          >
            {editorForm}
          </PopoverContent>
        </Popover>
      )
    ) : (
      <div
        data-vaul-no-drag
        onPointerDown={e => e.stopPropagation()}
        onClick={e => e.stopPropagation()}
        className={cn(
          'inline-flex items-center gap-1 rounded-xl border border-border/90 bg-muted/65 p-1 shadow-2xs',
          containerHeight
        )}
        role="group"
        aria-label={`كمية ${item.name}`}
      >
        <button
          type="button"
          disabled={busy || item.quantity <= 0}
          onClick={() => void step(-1)}
          aria-label="إنقاص الكمية"
          className={cn(
            'grid shrink-0 place-items-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400 transition-all hover:bg-rose-500/20 active:scale-90 disabled:pointer-events-none disabled:opacity-35 cursor-pointer',
            stepBtnSize
          )}
        >
          <Minus className="size-3.5" strokeWidth={2.6} />
        </button>

        {editorMode === 'inline' ? (
          <button
            type="button"
            title="اضغط لتعديل الرقم والوحدة يدويًا"
            onClick={toggleInline}
            className={cn(
              'flex h-full min-w-[58px] items-center justify-center rounded-lg border bg-card px-2 text-xs font-extrabold tabular-nums text-card-foreground shadow-2xs transition-colors hover:border-primary/45 hover:text-primary sm:min-w-[66px] cursor-pointer',
              editing ? 'border-primary text-primary' : 'border-border/80'
            )}
          >
            {formatInventoryQuantity(item)}
          </button>
        ) : (
          <Popover
            open={editing}
            onOpenChange={next => (next ? openEditor() : setEditing(false))}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                title="اضغط لتعديل الرقم والوحدة يدويًا"
                className="flex h-full min-w-[56px] items-center justify-center rounded-lg border border-border/80 bg-card px-2 text-xs font-extrabold tabular-nums text-card-foreground shadow-2xs transition-colors hover:border-primary/45 hover:text-primary sm:min-w-[64px] cursor-pointer"
              >
                {formatInventoryQuantity(item)}
              </button>
            </PopoverTrigger>
            <PopoverContent
              dir="rtl"
              align="center"
              collisionPadding={16}
              className="w-72 p-3.5"
              onClick={e => e.stopPropagation()}
            >
              {editorForm}
            </PopoverContent>
          </Popover>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => void step(1)}
          aria-label="زيادة الكمية"
          className={cn(
            'grid shrink-0 place-items-center rounded-lg bg-emerald-500/14 text-emerald-700 dark:text-emerald-400 transition-all hover:bg-emerald-500/22 active:scale-90 disabled:pointer-events-none disabled:opacity-35 cursor-pointer',
            stepBtnSize
          )}
        >
          <Plus className="size-3.5" strokeWidth={2.6} />
        </button>
      </div>
    );

  if (editorMode === 'inline') {
    return (
      <div className="flex w-full flex-col gap-2.5" data-vaul-no-drag>
        <div className="flex justify-end">{stepperControl}</div>
        {editing && (
          <div className="w-full rounded-2xl border border-primary/30 bg-card p-3.5 shadow-sm">
            {editorForm}
          </div>
        )}
      </div>
    );
  }

  return stepperControl;
}
