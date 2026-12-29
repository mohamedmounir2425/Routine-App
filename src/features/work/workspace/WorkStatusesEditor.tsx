import React, { useEffect, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CheckCircle2, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { WorkCompactSelect } from './WorkCompactSelect';
import {
  STATUS_COLOR_PALETTE,
  STATUS_TEMPLATES,
  categoryToCoreStatus,
  cloneStatuses,
  type WorkCustomStatus,
  type WorkNodeStatusConfig,
  type WorkStatusCategory,
} from './workStatusConfig';

interface WorkStatusesEditorProps {
  dir?: 'ltr' | 'rtl';
  inheritLabel: string;
  value: WorkNodeStatusConfig;
  onChange: (next: WorkNodeStatusConfig) => void;
}

const CATEGORIES: Array<{ key: WorkStatusCategory; labelEn: string; labelAr: string }> = [
  { key: 'not_started', labelEn: 'Not started', labelAr: 'لم تبدأ' },
  { key: 'active', labelEn: 'Active', labelAr: 'نشطة' },
  { key: 'closed', labelEn: 'Closed', labelAr: 'مكتملة' },
];

const StatusIndicatorIcon: React.FC<{ category: WorkStatusCategory; color: string }> = ({
  category,
  color,
}) => {
  if (category === 'closed') {
    return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
  }
  if (category === 'not_started') {
    return (
      <span
        className="w-3.5 h-3.5 rounded-full border-2 border-dashed block shrink-0"
        style={{ borderColor: color }}
      />
    );
  }
  return (
    <span
      className="w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0"
      style={{ borderColor: color }}
    >
      <span className="w-1.5 h-1.5 rounded-full block" style={{ backgroundColor: color }} />
    </span>
  );
};

interface SortableStatusRowProps {
  status: WorkCustomStatus;
  canDelete: boolean;
  isRtl: boolean;
  onUpdate: (id: string, patch: Partial<WorkCustomStatus>) => void;
  onRemove: (status: WorkCustomStatus) => void;
}

const SortableStatusRow: React.FC<SortableStatusRowProps> = ({
  status,
  canDelete,
  isRtl,
  onUpdate,
  onRemove,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: status.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-center gap-1.5 px-1.5 py-1 rounded-[var(--cu-radius-md)] border bg-[var(--cu-bg-surface)] transition-shadow',
        isDragging
          ? 'border-[var(--cu-accent)] shadow-md'
          : 'border-[var(--cu-border)] hover:border-[var(--cu-border-strong)]'
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={isRtl ? 'إعادة ترتيب الحالة' : 'Reorder status'}
        className="w-6 h-7 md:h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-grab active:cursor-grabbing touch-none shrink-0"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={isRtl ? 'اختيار لون الحالة' : 'Pick status color'}
            className="w-6 h-7 md:h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <StatusIndicatorIcon category={status.category} color={status.color} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          data-work-popover="true"
          className="w-44 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
        >
          <div className="grid grid-cols-5 gap-1.5">
            {STATUS_COLOR_PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => onUpdate(status.id, { color: swatch })}
                className={cn(
                  'w-6 h-6 rounded-md cursor-pointer transition-transform',
                  status.color === swatch &&
                    'ring-2 ring-offset-1 ring-[var(--cu-accent)] scale-105'
                )}
                style={{ backgroundColor: swatch }}
                aria-label={swatch}
              />
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <Input
        dir="auto"
        value={status.label}
        onChange={(e) => onUpdate(status.id, { label: e.target.value })}
        className="h-7 px-1.5 py-0 text-xs font-medium flex-1 min-w-0 border-0 bg-transparent focus-visible:ring-1"
      />

      {canDelete && (
        <button
          type="button"
          onClick={() => onRemove(status)}
          aria-label={isRtl ? 'حذف الحالة' : 'Remove status'}
          className="w-7 h-7 md:w-6 md:h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-danger-text hover:bg-danger-soft cursor-pointer shrink-0 transition-colors"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

interface CategoryDropZoneProps {
  category: WorkStatusCategory;
  label: string;
  items: WorkCustomStatus[];
  isRtl: boolean;
  onAdd: (category: WorkStatusCategory) => void;
  onUpdate: (id: string, patch: Partial<WorkCustomStatus>) => void;
  onRemove: (status: WorkCustomStatus) => void;
}

const CategoryDropZone: React.FC<CategoryDropZoneProps> = ({
  category,
  label,
  items,
  isRtl,
  onAdd,
  onUpdate,
  onRemove,
}) => {
  const { setNodeRef, isOver } = useDroppable({ id: `cat:${category}` });
  const canDelete = category === 'active' || items.length > 1;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'space-y-1.5 rounded-lg p-1 -m-1 transition-colors',
        isOver && 'bg-[var(--cu-accent-soft)]/50 ring-1 ring-[var(--cu-accent)]/40'
      )}
    >
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">{label}</span>
        <button
          type="button"
          onClick={() => onAdd(category)}
          aria-label={`${isRtl ? 'إضافة في' : 'Add in'} ${label}`}
          className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <SortableContext items={items.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
          {items.map((st) => (
            <SortableStatusRow
              key={st.id}
              status={st}
              canDelete={canDelete}
              isRtl={isRtl}
              onUpdate={onUpdate}
              onRemove={onRemove}
            />
          ))}
        </div>
      </SortableContext>

      <button
        type="button"
        onClick={() => onAdd(category)}
        className="w-full h-8 px-2.5 rounded-[var(--cu-radius-md)] border border-dashed border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/40 text-xs font-medium text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isRtl ? 'إضافة حالة' : 'Add status'}</span>
      </button>
    </div>
  );
};

export const WorkStatusesEditor: React.FC<WorkStatusesEditorProps> = ({
  dir = 'ltr',
  inheritLabel,
  value,
  onChange,
}) => {
  const isRtl = dir === 'rtl';

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleMode = (mode: 'inherit' | 'custom') => {
    if (mode === 'inherit') {
      onChange({ ...value, mode: 'inherit' });
    } else {
      onChange({
        mode: 'custom',
        template: value.template || 'default',
        statuses:
          value.statuses.length > 0
            ? cloneStatuses(value.statuses)
            : cloneStatuses(STATUS_TEMPLATES.default.statuses),
      });
    }
  };

  const handleTemplate = (tplKey: string) => {
    const tpl = STATUS_TEMPLATES[tplKey];
    if (!tpl) return;
    onChange({
      mode: 'custom',
      template: tplKey,
      statuses: cloneStatuses(tpl.statuses),
    });
  };

  const handleUpdate = (id: string, patch: Partial<WorkCustomStatus>) => {
    onChange({
      ...value,
      template: 'custom',
      statuses: value.statuses.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const handleAdd = (category: WorkStatusCategory) => {
    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultColor =
      category === 'not_started' ? '#8c92a4' : category === 'closed' ? '#00b87c' : '#2b7fff';
    onChange({
      ...value,
      mode: 'custom',
      template: 'custom',
      statuses: [
        ...value.statuses,
        {
          id,
          label: isRtl ? 'حالة جديدة' : 'New status',
          color: defaultColor,
          category,
          coreStatus: categoryToCoreStatus(category),
        },
      ],
    });
  };

  const handleRemove = (status: WorkCustomStatus) => {
    const sameCatCount = value.statuses.filter((s) => s.category === status.category).length;
    if ((status.category === 'not_started' || status.category === 'closed') && sameCatCount <= 1) {
      return;
    }
    onChange({
      ...value,
      template: 'custom',
      statuses: value.statuses.filter((s) => s.id !== status.id),
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    const oldIndex = value.statuses.findIndex((s) => s.id === activeId);
    if (oldIndex < 0) return;
    const movingItem = value.statuses[oldIndex];

    const targetCategory: WorkStatusCategory = overId.startsWith('cat:')
      ? (overId.slice(4) as WorkStatusCategory)
      : value.statuses.find((s) => s.id === overId)?.category ?? movingItem.category;

    // Prevent leaving not_started or closed empty
    if (targetCategory !== movingItem.category) {
      const sourceCount = value.statuses.filter((s) => s.category === movingItem.category).length;
      if (
        (movingItem.category === 'not_started' || movingItem.category === 'closed') &&
        sourceCount <= 1
      ) {
        return;
      }
    }

    let nextList = value.statuses.map((s) =>
      s.id === activeId
        ? {
            ...s,
            category: targetCategory,
            coreStatus: categoryToCoreStatus(targetCategory),
          }
        : s
    );

    if (!overId.startsWith('cat:')) {
      const newIndex = nextList.findIndex((s) => s.id === overId);
      if (newIndex >= 0 && newIndex !== oldIndex) {
        nextList = arrayMove(nextList, oldIndex, newIndex);
      }
    } else {
      // Dropped onto category zone header/empty area — move to end
      const updated = nextList[oldIndex];
      nextList = [...nextList.slice(0, oldIndex), ...nextList.slice(oldIndex + 1), updated];
    }

    onChange({
      ...value,
      template: 'custom',
      statuses: nextList,
    });
  };

  const templateOptions = Object.entries(STATUS_TEMPLATES).map(([key, tpl]) => ({
    value: key,
    label: tpl.label,
  }));

  return (
    <div
      dir={dir}
      className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-4 text-xs"
    >
      {/* Left column: Status type & template */}
      <div className="space-y-4 md:border-e md:border-[var(--cu-border)] md:pe-4">
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-[var(--cu-text-secondary)]">
            {isRtl ? 'نوع الحالات' : 'Status type'}
          </div>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => handleMode('inherit')}
              className="w-full min-h-9 md:min-h-7 px-1 rounded-md flex items-center gap-2 text-start cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors"
            >
              <span
                className={cn(
                  'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                  value.mode === 'inherit'
                    ? 'border-[var(--cu-accent)]'
                    : 'border-[var(--cu-border-strong)]'
                )}
              >
                {value.mode === 'inherit' && (
                  <span className="w-2 h-2 rounded-full bg-[var(--cu-accent)]" />
                )}
              </span>
              <span
                className={cn(
                  'truncate',
                  value.mode === 'inherit'
                    ? 'text-[var(--cu-text-primary)] font-semibold'
                    : 'text-[var(--cu-text-secondary)]'
                )}
              >
                {inheritLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleMode('custom')}
              className="w-full min-h-9 md:min-h-7 px-1 rounded-md flex items-center gap-2 text-start cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors"
            >
              <span
                className={cn(
                  'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                  value.mode === 'custom'
                    ? 'border-[var(--cu-accent)]'
                    : 'border-[var(--cu-border-strong)]'
                )}
              >
                {value.mode === 'custom' && (
                  <span className="w-2 h-2 rounded-full bg-[var(--cu-accent)]" />
                )}
              </span>
              <span
                className={cn(
                  'truncate',
                  value.mode === 'custom'
                    ? 'text-[var(--cu-text-primary)] font-semibold'
                    : 'text-[var(--cu-text-secondary)]'
                )}
              >
                {isRtl ? 'استخدام حالات مخصصة' : 'Use custom statuses'}
              </span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[var(--cu-text-secondary)]">
            {isRtl ? 'قالب الحالات' : 'Status template'}
          </div>
          <WorkCompactSelect
            dir={dir}
            variant="bordered"
            searchable={false}
            disabled={value.mode === 'inherit'}
            value={
              value.template && value.template in STATUS_TEMPLATES ? value.template : 'default'
            }
            onChange={handleTemplate}
            options={templateOptions}
            ariaLabel="Status template"
          />
        </div>
      </div>

      {/* Right column: Grouped statuses (sortable via @dnd-kit) */}
      <div className="space-y-4 min-w-0">
        {value.mode === 'inherit' ? (
          <div className="space-y-3 opacity-85">
            {CATEGORIES.map((cat) => {
              const items = value.statuses.filter((s) => s.category === cat.key);
              if (items.length === 0) return null;
              return (
                <div key={cat.key} className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">
                    {isRtl ? cat.labelAr : cat.labelEn}
                  </span>
                  <div className="space-y-1">
                    {items.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center gap-2 px-2.5 h-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]"
                      >
                        <StatusIndicatorIcon category={st.category} color={st.color} />
                        <span dir="auto" className="text-xs font-medium text-[var(--cu-text-primary)] truncate">
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <div className="space-y-4">
              {CATEGORIES.map((cat) => (
                <CategoryDropZone
                  key={cat.key}
                  category={cat.key}
                  label={isRtl ? cat.labelAr : cat.labelEn}
                  items={value.statuses.filter((s) => s.category === cat.key)}
                  isRtl={isRtl}
                  onAdd={handleAdd}
                  onUpdate={handleUpdate}
                  onRemove={handleRemove}
                />
              ))}
            </div>
          </DndContext>
        )}
      </div>
    </div>
  );
};

interface WorkStatusesModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  title: string;
  inheritLabel: string;
  initialConfig: WorkNodeStatusConfig;
  onClose: () => void;
  onSave: (cfg: WorkNodeStatusConfig) => void;
}

export const WorkStatusesModal: React.FC<WorkStatusesModalProps> = ({
  dir = 'ltr',
  isOpen,
  title,
  inheritLabel,
  initialConfig,
  onClose,
  onSave,
}) => {
  const isRtl = dir === 'rtl';
  const [draft, setDraft] = useState<WorkNodeStatusConfig>(initialConfig);

  useEffect(() => {
    if (isOpen) {
      setDraft({
        mode: initialConfig.mode,
        template: initialConfig.template,
        statuses: cloneStatuses(initialConfig.statuses),
      });
    }
  }, [isOpen, initialConfig]);

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      dir={dir}
      kind="form"
      title={title}
      desktopClassName="max-w-2xl rounded-[var(--cu-radius-xl)] border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      bodyClassName="py-4"
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 md:min-h-8 md:h-8 px-3 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          >
            {isRtl ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            data-preserve-white
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="min-h-11 md:min-h-8 md:h-8 px-4 rounded-[var(--cu-radius-sm)] bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold cursor-pointer transition-colors"
          >
            {isRtl ? 'تطبيق التغييرات' : 'Apply changes'}
          </button>
        </div>
      }
    >
      <WorkStatusesEditor
        dir={dir}
        inheritLabel={inheritLabel}
        value={draft}
        onChange={setDraft}
      />
    </ResponsiveOverlay>
  );
};
