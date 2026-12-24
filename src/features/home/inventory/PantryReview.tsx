import { useRef, useState } from 'react';
import { AlertCircle, Check, ClipboardList } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { IconBadge } from '../../../components/ui/MotionPrimitives';
import {
  ConfirmOverlay,
  ResponsiveOverlay,
} from '../../../components/ui/ResponsiveOverlay';
import { numericInput, type InventoryItem } from './inventoryModel';
import { saveInventoryBatch, type InventoryChange } from './inventoryRepository';

interface Props {
  items: InventoryItem[];
  initialPlace: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function PantryReview({ items, initialPlace, onClose, onSaved }: Props) {
  // Keep the quantities seen at the start so concurrent changes are detected on save.
  const [snapshot] = useState(() =>
    [...items].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  );
  const places = [...new Set(snapshot.map(item => item.location))];
  const [place, setPlace] = useState(
    places.includes(initialPlace) ? initialPlace : places[0]
  );
  const [reviewed, setReviewed] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>({});
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const count = Object.keys(reviewed).length;
  const rows = snapshot.filter(item => item.location === place);

  const close = () => {
    if (lock.current) return;
    if (count > 0) setDiscard(true);
    else onClose();
  };

  const mark = (id: string, value?: string) => {
    setReviewed(previous => {
      const next = { ...previous };
      if (value === undefined) delete next[id];
      else next[id] = value;
      return next;
    });
    setError('');
  };

  const save = async () => {
    if (lock.current || !count) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const changes: InventoryChange[] = rows
        .filter(item => item.id in reviewed)
        .map(original => {
          const quantity = numericInput(reviewed[original.id]);
          const state =
            quantity === original.quantity
              ? original.state
              : quantity === null
                ? 'unknown'
                : quantity === 0
                  ? 'out'
                  : 'available';
          const unit = original.unit || units[original.id]?.trim() || '';
          if (quantity !== null && quantity > 0 && !unit) {
            throw new Error('حدد وحدة «' + original.name + '» قبل الحفظ.');
          }
          return {
            original,
            mode: 'count',
            draft: { ...original, quantity, unit, state },
          };
        });
      await saveInventoryBatch(changes);
      onSaved('تم حفظ جرد ' + place + ' · ' + count + ' صنف.');
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر حفظ الجرد.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open
        onOpenChange={next => {
          if (!next) close();
        }}
        title="جرد مكان تخزين"
        description="علّم الصنف إذا كانت الكمية كما هي، أو اكتب الموجود الآن. يُحفظ ما راجعته فقط."
        icon={
          <IconBadge tone="primary" size="md">
            <ClipboardList />
          </IconBadge>
        }
        desktopClassName="max-w-xl"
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
            <div className="flex items-center justify-end gap-2">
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
                disabled={busy || !count}
                onClick={() => void save()}
                className="h-11 flex-1 sm:flex-none sm:px-6"
              >
                <Check className="size-4" />
                <span>{busy ? 'جارٍ الحفظ…' : `حفظ الجرد (${count})`}</span>
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {/* Snap-scroll storage location selector */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">مكان الجرد</span>
              {count > 0 && (
                <Badge variant="soft">تمت مراجعة {count} من {rows.length}</Badge>
              )}
            </div>
            <div className="flex items-center gap-2 overflow-x-auto snap-x no-scrollbar pb-0.5">
              {places.map(p => {
                const active = place === p;
                return (
                  <button
                    key={p}
                    type="button"
                    disabled={busy || (count > 0 && !active)}
                    onClick={() => setPlace(p)}
                    className={cn(
                      'snap-start min-h-10 shrink-0 rounded-full border px-4 text-xs font-bold transition-all disabled:opacity-40 cursor-pointer',
                      active
                        ? 'border-primary bg-primary/12 text-primary shadow-2xs'
                        : 'border-border bg-muted/45 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Review Items List */}
          <div className="flex flex-col gap-2.5">
            {rows.map(item => {
              const checked = item.id in reviewed;
              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex flex-col gap-2.5 rounded-2xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between',
                    checked
                      ? 'border-primary/40 bg-primary/6'
                      : 'border-border bg-card'
                  )}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      mark(
                        item.id,
                        checked ? undefined : String(item.quantity ?? '')
                      )
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
                  >
                    <span
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl border transition-colors',
                        checked
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-muted/60 text-transparent'
                      )}
                    >
                      <Check className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <strong className="block truncate text-sm font-bold text-foreground">
                        {item.name}
                      </strong>
                      <span className="block text-xs text-muted-foreground">
                        {item.expiresOn ? `صلاحية ${item.expiresOn} · ` : ''}
                        آخر كمية: {item.quantity ?? 'غير معروفة'} {item.unit}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 sm:w-44">
                    <div className="relative flex-1">
                      <Input
                        inputMode="decimal"
                        aria-label={'الموجود الآن من ' + item.name}
                        disabled={busy}
                        placeholder="غير معروفة"
                        value={reviewed[item.id] ?? String(item.quantity ?? '')}
                        onChange={e => mark(item.id, e.target.value)}
                        className="h-10 pe-12 font-bold tabular-nums"
                      />
                      {item.unit && (
                        <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted-foreground">
                          {item.unit}
                        </span>
                      )}
                    </div>
                    {!item.unit && checked && (
                      <Input
                        aria-label={'وحدة ' + item.name}
                        placeholder="الوحدة"
                        value={units[item.id] ?? ''}
                        disabled={busy}
                        onChange={e =>
                          setUnits(prev => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="h-10 w-24"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discard}
        title="الجرد لم يُحفظ"
        description="هل تريد تجاهل الأصناف التي راجعتها وإغلاق النافذة؟"
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="متابعة الجرد"
        destructive
        onConfirm={onClose}
        onCancel={() => setDiscard(false)}
      />
    </>
  );
}
