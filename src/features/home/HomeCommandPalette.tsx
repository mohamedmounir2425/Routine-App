import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Input, Modal, type InputRef } from 'antd';
import {
  Archive,
  ChefHat,
  CornerDownLeft,
  FolderKanban,
  House,
  ListChecks,
  Repeat,
  Search,
  ShoppingBasket,
  Wrench,
} from 'lucide-react';
import { db } from '../../db/database';
import { useBackClose } from '../../hooks/useBackClose';
import type { Recipe } from './recipes/recipeModel';
import type { InventoryItem } from './inventory/inventoryModel';
import {
  deriveShoppingState,
  emptyShoppingDraft,
  formatShoppingQuantityBadge,
  normalizeShoppingKey,
  parseShoppingTitle,
  type ShoppingItem,
} from './shopping/shoppingModel';
import { saveShoppingItem } from './shopping/shoppingRepository';
import { formatInventoryQuantity } from './inventory/inventoryPresentation';

interface CommandEntry {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  accent: string;
  run: () => void;
}

export function HomeCommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const inputRef = useRef<InputRef>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [shopping, setShopping] = useState<ShoppingItem[]>([]);

  useBackClose(open, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(0);
    let active = true;
    void Promise.all([
      db.recipes.toArray(),
      db.inventoryItems.toArray(),
      db.shoppingItems.toArray(),
    ]).then(([r, inv, shop]) => {
      if (!active) return;
      setRecipes(r);
      setInventory(inv);
      setShopping(shop.filter(i => !i.archivedAt));
    });
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open]);

  const entries = useMemo<CommandEntry[]>(() => {
    const q = normalizeShoppingKey(query);
    if (!q) {
      return [
        { id: 'nav-home', group: 'انتقال سريع', title: 'الرئيسية', subtitle: 'لوحة اليوم ومنيو الوجبات', icon: <House size={16} />, accent: 'bg-teal-500/15 text-teal-600 dark:text-teal-300', run: () => navigate('/home') },
        { id: 'nav-recipes', group: 'انتقال سريع', title: 'أكلات البيت', subtitle: `${recipes.length} وصفة محفوظة`, icon: <ChefHat size={16} />, accent: 'bg-orange-500/15 text-orange-600 dark:text-orange-300', run: () => navigate('/home/recipes') },
        { id: 'nav-inv', group: 'انتقال سريع', title: 'خزين البيت', subtitle: `${inventory.length} صنف`, icon: <Archive size={16} />, accent: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300', run: () => navigate('/home/inventory') },
        { id: 'nav-shop', group: 'انتقال سريع', title: 'المشتريات', subtitle: `${shopping.length} صنف`, icon: <ShoppingBasket size={16} />, accent: 'bg-rose-500/15 text-rose-600 dark:text-rose-300', run: () => navigate('/home/shopping') },
        { id: 'nav-tasks', group: 'إدارة المنزل', title: 'المهام المنزلية', icon: <ListChecks size={16} />, accent: 'bg-sky-500/15 text-sky-600 dark:text-sky-300', run: () => navigate('/home/tasks') },
        { id: 'nav-routines', group: 'إدارة المنزل', title: 'الروتين المنزلي', icon: <Repeat size={16} />, accent: 'bg-violet-500/15 text-violet-600 dark:text-violet-300', run: () => navigate('/home/routines') },
        { id: 'nav-maint', group: 'إدارة المنزل', title: 'الصيانة', icon: <Wrench size={16} />, accent: 'bg-amber-500/15 text-amber-600 dark:text-amber-300', run: () => navigate('/home/maintenance') },
        { id: 'nav-proj', group: 'إدارة المنزل', title: 'مشاريع المنزل', icon: <FolderKanban size={16} />, accent: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300', run: () => navigate('/home/projects') },
      ];
    }

    const out: CommandEntry[] = [];
    recipes
      .filter(r => normalizeShoppingKey([r.title, r.notes, ...r.ingredients.map(i => i.name)].join(' ')).includes(q))
      .slice(0, 5)
      .forEach(r => {
        out.push({
          id: `r-${r.id}`,
          group: 'أكلات البيت',
          title: r.title,
          subtitle: r.durationMinutes ? `${r.durationMinutes} دقيقة` : `${r.ingredients.length} مكونات`,
          icon: <ChefHat size={16} />,
          accent: 'bg-orange-500/15 text-orange-600 dark:text-orange-300',
          run: () => navigate(`/home/recipes?recipe=${encodeURIComponent(r.id)}`),
        });
      });

    inventory
      .filter(i => normalizeShoppingKey(`${i.name} ${i.location} ${i.category} ${i.notes}`).includes(q))
      .slice(0, 5)
      .forEach(i => {
        out.push({
          id: `inv-${i.id}`,
          group: 'خزين البيت',
          title: i.name,
          subtitle: `${i.location} · ${formatInventoryQuantity(i)}`,
          icon: <Archive size={16} />,
          accent: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
          run: () => navigate(`/home/inventory?q=${encodeURIComponent(i.name)}`),
        });
      });

    shopping
      .filter(i => normalizeShoppingKey(`${i.title} ${i.notes} ${i.quantityText}`).includes(q))
      .slice(0, 5)
      .forEach(i => {
        const badge = formatShoppingQuantityBadge(i);
        const state = deriveShoppingState(i);
        out.push({
          id: `sh-${i.id}`,
          group: 'المشتريات',
          title: i.title,
          subtitle: `${state === 'stocked' ? 'تم التخزين' : state === 'bought_pending_stock' ? 'بانتظار التخزين' : 'مطلوب'}${badge ? ` · ${badge}` : ''}`,
          icon: <ShoppingBasket size={16} />,
          accent: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
          run: () => navigate('/home/shopping'),
        });
      });

    if (!out.length && query.trim()) {
      out.push({
        id: 'quick-add-shop',
        group: 'إجراء سريع',
        title: `أضف «${query.trim()}» إلى المشتريات`,
        subtitle: 'إضافة فورية لقائمة النواقص',
        icon: <ShoppingBasket size={16} />,
        accent: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
        run: async () => {
          const parsed = parseShoppingTitle(query.trim());
          await saveShoppingItem({
            ...emptyShoppingDraft(),
            title: parsed.title,
            quantityText: parsed.quantityText,
            sourceType: 'manual',
          });
          message.success(`أُضيف «${parsed.title}» إلى المشتريات`);
        },
      });
    }

    return out;
  }, [query, recipes, inventory, shopping, navigate, message]);

  useEffect(() => {
    if (selected >= entries.length) setSelected(0);
  }, [entries.length, selected]);

  const execute = (entry: CommandEntry | undefined) => {
    if (!entry) return;
    onClose();
    entry.run();
  };

  // Group entries preserving order
  const groups = useMemo(() => {
    const map = new Map<string, { entry: CommandEntry; index: number }[]>();
    entries.forEach((entry, index) => {
      const arr = map.get(entry.group) ?? [];
      arr.push({ entry, index });
      map.set(entry.group, arr);
    });
    return [...map.entries()];
  }, [entries]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={580}
      styles={{ body: { padding: 0 } }}
      className="home-command-modal"
      centered={false}
      style={{ top: '12vh' }}
    >
      <div dir="rtl" className="overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2.5 border-b border-home-border px-4 py-3">
          <Search size={18} className="shrink-0 text-home-muted" />
          <Input
            ref={inputRef}
            variant="borderless"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected(prev => (entries.length ? (prev + 1) % entries.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected(prev => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(entries[selected]);
              }
            }}
            placeholder="ابحث في الأكلات، الخزين، المشتريات، أو انتقل لقسم…"
            className="text-[15px]!"
          />
          <kbd className="hidden rounded-md border border-home-border bg-home-raised px-1.5 py-0.5 text-[11px] font-semibold text-home-muted md:inline-block">
            Esc
          </kbd>
        </div>

        <div className="max-h-[54vh] overflow-y-auto p-2">
          {groups.map(([groupName, items]) => (
            <div key={groupName} className="mb-1.5 last:mb-0">
              <div className="px-2.5 py-1.5 text-[11px] font-bold text-home-muted">{groupName}</div>
              {items.map(({ entry, index }) => {
                const isSel = index === selected;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onMouseEnter={() => setSelected(index)}
                    onClick={() => execute(entry)}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start transition-colors ${
                      isSel ? 'bg-home-selection text-home-selection-text' : 'text-home-text hover:bg-home-raised'
                    }`}
                  >
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${entry.accent}`}>
                      {entry.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{entry.title}</span>
                      {entry.subtitle && (
                        <span className="block truncate text-xs text-home-muted">{entry.subtitle}</span>
                      )}
                    </span>
                    {isSel && <CornerDownLeft size={14} className="hidden shrink-0 opacity-70 md:block" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="hidden items-center justify-between border-t border-home-border bg-home-raised/50 px-4 py-2 text-[11px] text-home-muted md:flex">
          <div className="flex items-center gap-3">
            <span>↑↓ للتنقل</span>
            <span>Enter للفتح</span>
          </div>
          <span>بحث شامل في مساحة المنزل والأسرة</span>
        </div>
      </div>
    </Modal>
  );
}
