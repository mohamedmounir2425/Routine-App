import { Dropdown, Tooltip } from 'antd';
import { Ellipsis, Pencil, ShoppingBasket, PackageX } from 'lucide-react';
import { HomeButton } from '../components/HomeButton';
import { inventoryFlags, type InventoryItem } from './inventoryModel';

export function InventoryStatus({ item, today }: { item: InventoryItem; today: string }) {
  const flags = inventoryFlags(item, today);
  const normal = !flags.out && !flags.low && !flags.expired && !flags.expiring && !flags.useFirst;
  const pill = 'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap';

  return (
    <div className="flex flex-wrap items-center gap-1" aria-label="حالة الصنف">
      {flags.out && (
        <span className={`${pill} bg-rose-500/14 text-rose-600 dark:text-rose-300`}>
          نفد
        </span>
      )}
      {flags.low && (
        <span className={`${pill} bg-amber-500/15 text-amber-700 dark:text-amber-300`}>
          كمية قليلة
        </span>
      )}
      {flags.expired && (
        <span className={`${pill} bg-rose-500/16 text-rose-600 dark:text-rose-300`}>
          منتهي الصلاحية
        </span>
      )}
      {flags.expiring && (
        <span className={`${pill} bg-amber-500/15 text-amber-700 dark:text-amber-300`}>
          {flags.days === 0 ? 'تنتهي اليوم' : `خلال ${flags.days} أيام`}
        </span>
      )}
      {flags.useFirst && (
        <span className={`${pill} bg-orange-500/14 text-orange-700 dark:text-orange-300`}>
          استخدم أولًا
        </span>
      )}
      {normal && (
        <span
          className={`${pill} ${
            item.quantity === null && item.state === 'unknown'
              ? 'bg-home-raised text-home-muted'
              : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {item.quantity === null && item.state === 'unknown' ? 'غير محدد' : 'متاح'}
        </span>
      )}
    </div>
  );
}

export interface InventoryActionProps {
  item: InventoryItem;
  onOpen: (item: InventoryItem) => void;
  onShopping: (item: InventoryItem) => void;
  onMarkOut: (item: InventoryItem) => void;
  busy?: boolean;
  inline?: boolean;
}

export function InventoryActions({ item, onOpen, onShopping, onMarkOut, busy, inline = false }: InventoryActionProps) {
  if (inline) return <div className="flex items-center gap-1" role="group" aria-label={'إجراءات ' + item.name}>
    <Tooltip title="التفاصيل وسجل الجرد">
      <HomeButton aria-label={'تفاصيل ' + item.name} icon={<Pencil size={17} />} onClick={() => onOpen(item)} />
    </Tooltip>
    <Tooltip title="إضافة للمشتريات">
      <HomeButton aria-label={'إضافة للمشتريات: ' + item.name} icon={<ShoppingBasket size={17} />} disabled={busy} onClick={() => onShopping(item)} />
    </Tooltip>
    {item.quantity !== 0 && item.state !== 'out' && <Tooltip title="تسجيل النفاد">
      <HomeButton aria-label={'تسجيل نفاد: ' + item.name} icon={<PackageX size={17} />} disabled={busy} onClick={() => onMarkOut(item)} />
    </Tooltip>}
  </div>;
  return <Dropdown trigger={['click']} menu={{ items: [
    { key: 'edit', icon: <Pencil size={15} />, label: 'التفاصيل وسجل الجرد', onClick: () => onOpen(item) },
    { key: 'shopping', icon: <ShoppingBasket size={15} />, label: 'إضافة للمشتريات', disabled: busy, onClick: () => onShopping(item) },
    ...((item.quantity === 0 || item.state === 'out') ? [] : [{ key: 'out', label: 'تسجيل النفاد', disabled: busy, onClick: () => onMarkOut(item) }]),
  ] }}>
    <HomeButton className="shrink-0" aria-label={'إجراءات ' + item.name} icon={<Ellipsis size={18} />} />
  </Dropdown>;
}
