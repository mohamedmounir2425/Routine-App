import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, ShoppingBasket, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { numericInput } from '../inventory/inventoryModel';
import { emptyHouseholdItem, type HouseholdItem } from '../inventory/householdItemModel';
import { saveHouseholdItem } from '../inventory/householdItemRepository';

interface HouseholdPriceCatalogDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogItems: HouseholdItem[];
  currency: string;
  canEdit: boolean;
  onQuickAddToShopping?: (item: HouseholdItem) => void;
}

export const HouseholdPriceCatalogDrawer: React.FC<HouseholdPriceCatalogDrawerProps> = ({
  open,
  onOpenChange,
  catalogItems,
  currency,
  canEdit,
  onQuickAddToShopping,
}) => {
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUnit, setEditUnit] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('ar');
    const sorted = [...catalogItems].sort((a, b) => {
      const aPriced = a.estimatedUnitPrice !== null ? 0 : 1;
      const bPriced = b.estimatedUnitPrice !== null ? 0 : 1;
      if (aPriced !== bPriced) return aPriced - bPriced;
      return a.name.localeCompare(b.name, 'ar');
    });
    if (!q) return sorted;
    return sorted.filter(
      item =>
        item.name.toLocaleLowerCase('ar').includes(q) ||
        item.defaultUnit.toLocaleLowerCase('ar').includes(q)
    );
  }, [catalogItems, search]);

  const pricedCount = useMemo(
    () => catalogItems.filter(i => i.estimatedUnitPrice !== null && i.estimatedUnitPrice > 0).length,
    [catalogItems]
  );

  const handleAddNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name || adding) return;
    setAdding(true);
    try {
      const priceVal = newPrice.trim() ? numericInput(newPrice) : null;
      await saveHouseholdItem({
        ...emptyHouseholdItem(),
        name,
        defaultUnit: newUnit.trim() || 'قطعة',
        estimatedUnitPrice: priceVal,
      });
      setNewName('');
      setNewUnit('');
      setNewPrice('');
      toast.success(`تم حفظ «${name}» في دليل الأصناف`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حفظ الصنف');
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (item: HouseholdItem) => {
    setEditingId(item.id);
    setEditUnit(item.defaultUnit || '');
    setEditPrice(
      item.estimatedUnitPrice !== null && item.estimatedUnitPrice !== undefined
        ? String(item.estimatedUnitPrice)
        : ''
    );
  };

  const handleSaveEdit = async (item: HouseholdItem) => {
    if (savingId) return;
    setSavingId(item.id);
    try {
      const priceVal = editPrice.trim() ? numericInput(editPrice) : null;
      await saveHouseholdItem(
        {
          name: item.name,
          category: item.category,
          defaultUnit: editUnit.trim(),
          lowThreshold: item.lowThreshold,
          targetQuantity: item.targetQuantity,
          estimatedUnitPrice: priceVal,
        },
        item
      );
      setEditingId(null);
      toast.success(`تم تحديث سعر «${item.name}»`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحديث السعر');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      kind="details"
      desktopVariant="side"
      title="دليل الأصناف والأسعار"
      description={`${catalogItems.length} صنف (${pricedCount} بسعر محفوظ) — يُسحب السعر تلقائيًا عند الإضافة للمشتريات`}
      icon={
        <div className="grid size-10 place-items-center rounded-2xl bg-primary/14 text-primary">
          <Tag className="size-5" />
        </div>
      }
    >
      <div dir="rtl" className="flex flex-col gap-3.5">
        {canEdit && (
          <form
            onSubmit={e => void handleAddNew(e)}
            className="flex flex-col gap-2 rounded-2xl border border-primary/25 bg-primary/5 p-3"
          >
            <div className="text-xs font-extrabold text-foreground">إضافة صنف جديد بسعره</div>
            <Input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="اسم الصنف (مثال: لبن، بيض، زيت)…"
              maxLength={120}
              className="h-9.5 bg-background text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={newPrice}
                onChange={e => setNewPrice(e.target.value)}
                inputMode="decimal"
                placeholder={`سعر الوحدة (${currency})`}
                className="h-9.5 bg-background text-sm"
              />
              <Input
                value={newUnit}
                onChange={e => setNewUnit(e.target.value)}
                placeholder="الوحدة (كيلو، لتر، طبق…)"
                maxLength={60}
                className="h-9.5 bg-background text-sm"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={adding || !newName.trim()}
              className="h-9 w-full gap-1.5 text-xs font-bold"
            >
              <Plus className="size-3.5" />
              <span>حفظ في الدليل</span>
            </Button>
          </form>
        )}

        <div className="flex h-9.5 items-center gap-2 rounded-xl border border-input bg-background px-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ابحث في دليل الأصناف…"
            className="input-bare min-w-0 flex-1 bg-transparent text-xs font-medium text-foreground placeholder:text-muted-foreground"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="مسح البحث"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
            {search.trim()
              ? 'لا توجد أصناف مطابقة للبحث.'
              : 'لم تُضف أصناف بعد. أضف أصناف البيت وأسعارها بالأعلى ليتم سحبها تلقائيًا في المشتريات.'}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map(item => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-border/75 bg-card/90 p-3 transition-colors"
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-foreground">{item.name}</span>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-label="إلغاء التعديل"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          value={editPrice}
                          onChange={e => setEditPrice(e.target.value)}
                          inputMode="decimal"
                          placeholder={`السعر (${currency})`}
                          className="h-9 bg-background text-sm"
                          autoFocus
                        />
                        <Input
                          value={editUnit}
                          onChange={e => setEditUnit(e.target.value)}
                          placeholder="الوحدة (كيلو، لتر…)"
                          className="h-9 bg-background text-sm"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingId(null)}
                          className="h-8 text-xs"
                        >
                          إلغاء
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingId === item.id}
                          onClick={() => void handleSaveEdit(item)}
                          className="h-8 gap-1 text-xs"
                        >
                          <Check className="size-3.5" />
                          <span>حفظ السعر</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-foreground">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                          {item.estimatedUnitPrice !== null && item.estimatedUnitPrice > 0 ? (
                            <span className="rounded-md bg-primary/12 px-1.5 py-0.5 font-extrabold tabular-nums text-primary">
                              {item.estimatedUnitPrice.toLocaleString('ar-EG')} {currency}
                              {item.defaultUnit ? ` / ${item.defaultUnit}` : ''}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/75">بدون سعر بعد</span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {onQuickAddToShopping && canEdit && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            title="إضافة للمشتريات"
                            aria-label={`إضافة ${item.name} للمشتريات`}
                            onClick={() => onQuickAddToShopping(item)}
                            className="size-8"
                          >
                            <ShoppingBasket className="size-3.5 text-primary" />
                          </Button>
                        )}
                        {canEdit && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            title="تعديل السعر"
                            aria-label={`تعديل سعر ${item.name}`}
                            onClick={() => startEdit(item)}
                            className="size-8"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ResponsiveOverlay>
  );
};
