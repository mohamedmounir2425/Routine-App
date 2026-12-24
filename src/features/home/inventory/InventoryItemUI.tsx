import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Clock,
  Ellipsis,
  Flame,
  PackageX,
  Pencil,
  ShoppingBasket,
} from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { inventoryFlags, type InventoryItem } from './inventoryModel';

export function InventoryStatus({ item, today }: { item: InventoryItem; today: string }) {
  const flags = inventoryFlags(item, today);
  const normal =
    !flags.out && !flags.low && !flags.expired && !flags.expiring && !flags.useFirst;

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="حالة الصنف">
      {flags.out && (
        <Badge variant="destructive" className="gap-1">
          <PackageX className="size-3" />
          <span>نفد</span>
        </Badge>
      )}
      {flags.expired && (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="size-3" />
          <span>منتهي الصلاحية</span>
        </Badge>
      )}
      {flags.low && (
        <Badge
          variant="outline"
          className="gap-1 border-warning/30 bg-warning/12 text-warning"
        >
          <AlertTriangle className="size-3" />
          <span>كمية قليلة</span>
        </Badge>
      )}
      {flags.expiring && (
        <Badge
          variant="outline"
          className="gap-1 border-warning/30 bg-warning/12 text-warning"
        >
          <Clock className="size-3" />
          <span>{flags.days === 0 ? 'تنتهي اليوم' : `خلال ${flags.days} أيام`}</span>
        </Badge>
      )}
      {flags.useFirst && (
        <Badge variant="accent" className="gap-1">
          <Flame className="size-3" />
          <span>استخدم أولًا</span>
        </Badge>
      )}
      {normal &&
        (item.quantity === null && item.state === 'unknown' ? (
          <Badge variant="secondary" className="gap-1 text-muted-foreground">
            <CircleHelp className="size-3" />
            <span>غير محدد</span>
          </Badge>
        ) : (
          <Badge variant="soft" className="gap-1">
            <CheckCircle2 className="size-3" />
            <span>متاح</span>
          </Badge>
        ))}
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

export function InventoryActions({
  item,
  onOpen,
  onShopping,
  onMarkOut,
  busy,
  inline = false,
}: InventoryActionProps) {
  if (inline) {
    return (
      <div
        className="flex items-center gap-1"
        role="group"
        aria-label={'إجراءات ' + item.name}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 sm:size-9"
          title="التفاصيل وسجل الجرد"
          aria-label={'تفاصيل ' + item.name}
          onClick={() => onOpen(item)}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 sm:size-9"
          title="إضافة للمشتريات"
          aria-label={'إضافة للمشتريات: ' + item.name}
          disabled={busy}
          onClick={() => onShopping(item)}
        >
          <ShoppingBasket className="size-4" />
        </Button>
        {item.quantity !== 0 && item.state !== 'out' && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 sm:size-9 text-warning hover:text-warning"
            title="تسجيل النفاد"
            aria-label={'تسجيل نفاد: ' + item.name}
            disabled={busy}
            onClick={() => onMarkOut(item)}
          >
            <PackageX className="size-4" />
          </Button>
        )}
      </div>
    );
  }

  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 sm:size-9 shrink-0"
          aria-label={'إجراءات ' + item.name}
        >
          <Ellipsis className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onOpen(item)}>
          <Pencil className="size-4" />
          <span>التفاصيل وسجل الجرد</span>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={busy} onSelect={() => onShopping(item)}>
          <ShoppingBasket className="size-4" />
          <span>إضافة للمشتريات</span>
        </DropdownMenuItem>
        {item.quantity !== 0 && item.state !== 'out' && (
          <DropdownMenuItem
            disabled={busy}
            onSelect={() => onMarkOut(item)}
            className="text-warning focus:text-warning"
          >
            <PackageX className="size-4" />
            <span>تسجيل النفاد</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
