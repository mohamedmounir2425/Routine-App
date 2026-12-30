import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { appFeedback } from '../../../shared/ui/appFeedback';
import {
  Check,
  ChevronDown,
  Droplet,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { WorkStatusIcon } from './WorkStatusIcon';
import {
  STATUS_COLOR_PALETTE,
  STATUS_TEMPLATES,
  categoryToCoreStatus,
  cloneStatuses,
  deleteCustomStatusTemplate,
  getAllStatusTemplates,
  renameCustomStatusTemplate,
  saveCustomStatusTemplate,
  type WorkCustomStatus,
  type WorkNodeStatusConfig,
  type WorkStatusCategory,
  type WorkStatusTemplate,
} from './workStatusConfig';

interface WorkStatusesEditorProps {
  dir?: 'ltr' | 'rtl';
  inheritLabel: string;
  value: WorkNodeStatusConfig;
  onChange: (next: WorkNodeStatusConfig) => void;
  templateVersion?: number;
  onTemplatesChanged?: () => void;
}

const CATEGORIES: Array<{ key: WorkStatusCategory; labelEn: string; labelAr: string }> = [
  { key: 'not_started', labelEn: 'Not started', labelAr: 'لم تبدأ' },
  { key: 'active', labelEn: 'Active', labelAr: 'نشطة' },
  { key: 'closed', labelEn: 'Closed', labelAr: 'مكتملة' },
];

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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [showColorInMenu, setShowColorInMenu] = useState(false);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: status.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
    zIndex: isDragging ? 20 : undefined,
  };

  const handleRenameClick = () => {
    setMenuOpen(false);
    setShowColorInMenu(false);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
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
        className="min-w-7 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-grab active:cursor-grabbing touch-none shrink-0"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      {/* Quick Color Swatch Popover on Status Icon */}
      <Popover open={colorOpen} onOpenChange={setColorOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={isRtl ? 'اختيار لون الحالة' : 'Pick status color'}
            className="min-w-7 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <WorkStatusIcon category={status.category} color={status.color} size="sm" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          data-work-popover="true"
          className="w-48 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
        >
          <div className="text-[10.5px] font-bold text-[var(--cu-text-muted)] mb-1.5 px-0.5">
            {isRtl ? 'لون الحالة' : 'Status color'}
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {STATUS_COLOR_PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => {
                  onUpdate(status.id, { color: swatch });
                  setColorOpen(false);
                }}
                className={cn(
                  'w-6 h-6 rounded-md cursor-pointer transition-transform flex items-center justify-center',
                  status.color === swatch &&
                    'ring-2 ring-offset-1 ring-[var(--cu-accent)] scale-105'
                )}
                style={{ backgroundColor: swatch }}
                aria-label={swatch}
              >
                {status.color === swatch && <Check className="w-3 h-3 text-white stroke-[3]" />}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <Input
        ref={inputRef}
        dir="auto"
        value={status.label}
        onChange={(e) => onUpdate(status.id, { label: e.target.value })}
        className="h-8 md:h-7 px-1.5 py-0 text-xs font-medium flex-1 min-w-0 border-0 bg-transparent focus-visible:ring-1"
      />

      {/* ClickUp-style '⋯' Menu: Rename, Change Color, Delete Status */}
      <Popover
        open={menuOpen}
        onOpenChange={(next) => {
          setMenuOpen(next);
          if (!next) setShowColorInMenu(false);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={isRtl ? 'خيارات الحالة' : 'Status options'}
            className="min-w-8 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0 transition-colors"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          dir={isRtl ? 'rtl' : 'ltr'}
          data-work-popover="true"
          className="w-48 p-1 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)] space-y-0.5"
        >
          <button
            type="button"
            onClick={handleRenameClick}
            className="w-full min-h-10 md:min-h-8 px-2.5 rounded-md flex items-center gap-2 text-xs font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
          >
            <Pencil className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
            <span>{isRtl ? 'إعادة تسمية' : 'Rename'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowColorInMenu((prev) => !prev)}
            className="w-full min-h-10 md:min-h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-xs font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
          >
            <span className="flex items-center gap-2">
              <Droplet className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
              <span>{isRtl ? 'تغيير اللون' : 'Change Color'}</span>
            </span>
            <span
              className="w-3 h-3 rounded-full shrink-0 border border-black/10"
              style={{ backgroundColor: status.color }}
            />
          </button>

          {showColorInMenu && (
            <div className="px-2 py-2 border-t border-b border-[var(--cu-border)]">
              <div className="grid grid-cols-6 gap-1.5">
                {STATUS_COLOR_PALETTE.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => {
                      onUpdate(status.id, { color: swatch });
                      setMenuOpen(false);
                      setShowColorInMenu(false);
                    }}
                    className={cn(
                      'w-5.5 h-5.5 rounded-md cursor-pointer transition-transform flex items-center justify-center',
                      status.color === swatch &&
                        'ring-2 ring-offset-1 ring-[var(--cu-accent)] scale-105'
                    )}
                    style={{ backgroundColor: swatch }}
                    aria-label={swatch}
                  >
                    {status.color === swatch && <Check className="w-3 h-3 text-white stroke-[3]" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onRemove(status);
              }}
              className="w-full min-h-10 md:min-h-8 px-2.5 rounded-md flex items-center gap-2 text-xs font-medium text-danger-text hover:bg-danger-soft cursor-pointer text-start"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isRtl ? 'حذف الحالة' : 'Delete Status'}</span>
            </button>
          )}
        </PopoverContent>
      </Popover>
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
          className="w-7 h-7 md:w-6 md:h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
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
        className="w-full min-h-10 md:min-h-8 md:h-8 px-2.5 rounded-[var(--cu-radius-md)] border border-dashed border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/40 text-xs font-medium text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isRtl ? 'إضافة حالة' : 'Add status'}</span>
      </button>
    </div>
  );
};

interface StatusTemplatePickerProps {
  dir: 'ltr' | 'rtl';
  disabled: boolean;
  activeTemplateId?: string;
  currentStatuses: WorkCustomStatus[];
  templateVersion: number;
  onSelectTemplate: (tpl: WorkStatusTemplate) => void;
  onTemplatesChanged: () => void;
}

const StatusTemplatePicker: React.FC<StatusTemplatePickerProps> = ({
  dir,
  disabled,
  activeTemplateId,
  currentStatuses,
  templateVersion,
  onSelectTemplate,
  onTemplatesChanged,
}) => {
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const templates = useMemo(
    () => getAllStatusTemplates(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [templateVersion, open]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => t.label.toLowerCase().includes(q));
  }, [templates, query]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === activeTemplateId),
    [templates, activeTemplateId]
  );

  const triggerLabel = activeTemplate
    ? activeTemplate.label
    : activeTemplateId === 'custom'
    ? isRtl
      ? 'مخصص'
      : 'Custom'
    : isRtl
    ? 'الافتراضي'
    : 'Default';

  const handleCreateTemplate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const saved = saveCustomStatusTemplate(trimmed, currentStatuses);
    onTemplatesChanged();
    onSelectTemplate(saved);
    setNewName('');
    setCreating(false);
    setOpen(false);
    appFeedback.success(isRtl ? `تم حفظ القالب "${saved.label}"` : `Saved template "${saved.label}"`);
  };

  const handleRenameSubmit = (id: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      renameCustomStatusTemplate(id, trimmed);
      onTemplatesChanged();
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleDeleteTemplate = (tpl: WorkStatusTemplate) => {
    deleteCustomStatusTemplate(tpl.id);
    onTemplatesChanged();
    appFeedback.success(isRtl ? `تم حذف القالب "${tpl.label}"` : `Deleted template "${tpl.label}"`);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (disabled) return;
        setOpen(next);
        if (!next) {
          setQuery('');
          setCreating(false);
          setNewName('');
          setRenamingId(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={isRtl ? 'قالب الحالات' : 'Status template'}
          className="w-full min-h-10 md:min-h-8 md:h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-55 disabled:cursor-default text-[12.5px] font-medium text-[var(--cu-text-primary)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
        >
          <span dir="auto" className="truncate">
            {triggerLabel}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        dir={dir}
        data-work-popover="true"
        className="w-60 p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)] space-y-1"
      >
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="auto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isRtl ? 'بحث في القوالب...' : 'Search templates...'}
            className="w-full h-8 ps-8 pe-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={isRtl ? 'مسح' : 'Clear'}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto space-y-0.5 py-0.5">
          {filtered.length === 0 ? (
            <div className="py-4 text-center text-[11.5px] text-[var(--cu-text-muted)]">
              {isRtl ? 'لا توجد قوالب مطابقة' : 'No matching templates'}
            </div>
          ) : (
            filtered.map((tpl) => {
              const isSelected = tpl.id === activeTemplateId;
              if (renamingId === tpl.id) {
                return (
                  <div key={tpl.id} className="flex items-center gap-1 px-1 py-0.5">
                    <input
                      type="text"
                      dir="auto"
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit(tpl.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="flex-1 min-w-0 h-7 px-2 rounded border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(tpl.id)}
                      className="h-7 px-2 rounded bg-[var(--cu-accent)] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isRtl ? 'حفظ' : 'Save'}
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={tpl.id}
                  className={cn(
                    'group flex items-center gap-1 rounded-md px-1 transition-colors',
                    isSelected
                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-primary)]'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTemplate(tpl);
                      setOpen(false);
                    }}
                    className="flex-1 min-w-0 min-h-9 md:min-h-8 px-1.5 flex items-center gap-2 text-start text-xs font-medium cursor-pointer"
                  >
                    <span className="w-3.5 shrink-0 flex items-center justify-center">
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.25]" />}
                    </span>
                    <span dir="auto" className="truncate flex-1">
                      {tpl.label}
                    </span>
                    <span className="text-[10px] text-[var(--cu-text-muted)] tabular-nums shrink-0">
                      {tpl.statuses.length}
                    </span>
                  </button>

                  {!tpl.builtIn && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          aria-label={isRtl ? 'خيارات القالب' : 'Template options'}
                          className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        dir={dir}
                        data-work-popover="true"
                        className="w-36 p-1 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[calc(var(--z-popover)+2)] space-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(tpl.id);
                            setRenameDraft(tpl.label);
                          }}
                          className="w-full h-8 px-2 rounded-md flex items-center gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
                        >
                          <Pencil className="w-3 h-3 text-[var(--cu-text-muted)]" />
                          <span>{isRtl ? 'إعادة تسمية' : 'Rename'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl)}
                          className="w-full h-8 px-2 rounded-md flex items-center gap-2 text-xs text-danger-text hover:bg-danger-soft cursor-pointer text-start"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{isRtl ? 'حذف' : 'Delete'}</span>
                        </button>
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="pt-1 border-t border-[var(--cu-border)]">
          {creating ? (
            <div className="flex items-center gap-1 px-0.5">
              <input
                type="text"
                dir="auto"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateTemplate();
                  if (e.key === 'Escape') {
                    setCreating(false);
                    setNewName('');
                  }
                }}
                placeholder={isRtl ? 'اسم القالب الجديد...' : 'Template name...'}
                className="flex-1 min-w-0 h-8 px-2 rounded-md border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={!newName.trim()}
                onClick={handleCreateTemplate}
                className="h-8 px-2.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer shrink-0"
              >
                {isRtl ? 'حفظ' : 'Save'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="w-full min-h-9 md:min-h-8 px-2 rounded-md flex items-center gap-2 text-xs font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/60 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRtl ? 'قالب جديد' : 'New template'}</span>
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export const WorkStatusesEditor: React.FC<WorkStatusesEditorProps> = ({
  dir = 'ltr',
  inheritLabel,
  value,
  onChange,
  templateVersion = 0,
  onTemplatesChanged,
}) => {
  const isRtl = dir === 'rtl';
  const [localVersion, setLocalVersion] = useState(0);
  const bumpTemplates = () => {
    setLocalVersion((v) => v + 1);
    onTemplatesChanged?.();
  };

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

  const handleSelectTemplate = (tpl: WorkStatusTemplate) => {
    onChange({
      mode: 'custom',
      template: tpl.id,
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
      const updated = nextList[oldIndex];
      nextList = [...nextList.slice(0, oldIndex), ...nextList.slice(oldIndex + 1), updated];
    }

    onChange({
      ...value,
      template: 'custom',
      statuses: nextList,
    });
  };

  return (
    <div dir={dir} className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-4 text-xs">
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
              className="w-full min-h-10 md:min-h-7 px-1 rounded-md flex items-center gap-2 text-start cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors"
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
              className="w-full min-h-10 md:min-h-7 px-1 rounded-md flex items-center gap-2 text-start cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors"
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
          <StatusTemplatePicker
            dir={dir}
            disabled={value.mode === 'inherit'}
            activeTemplateId={value.template}
            currentStatuses={value.statuses}
            templateVersion={templateVersion + localVersion}
            onSelectTemplate={handleSelectTemplate}
            onTemplatesChanged={bumpTemplates}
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
                        <WorkStatusIcon category={st.category} color={st.color} size="sm" />
                        <span
                          dir="auto"
                          className="text-xs font-medium text-[var(--cu-text-primary)] truncate"
                        >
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
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [saveTplName, setSaveTplName] = useState('');
  const [templateVersion, setTemplateVersion] = useState(0);
  const wasOpenRef = useRef(false);

  // Only seed draft when opening (prevents inline parent object literals from resetting template selection)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDraft({
        mode: initialConfig.mode,
        template: initialConfig.template,
        statuses: cloneStatuses(initialConfig.statuses),
      });
      setSaveTplOpen(false);
      setSaveTplName('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialConfig]);

  const handleSaveAsTemplate = () => {
    const trimmed = saveTplName.trim();
    if (!trimmed) return;
    const saved = saveCustomStatusTemplate(trimmed, draft.statuses);
    setDraft((prev) => ({ ...prev, mode: 'custom', template: saved.id }));
    setTemplateVersion((v) => v + 1);
    setSaveTplName('');
    setSaveTplOpen(false);
    appFeedback.success(isRtl ? `تم حفظ القالب "${saved.label}"` : `Saved template "${saved.label}"`);
  };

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
        <div className="flex w-full items-center justify-between gap-2 flex-wrap">
          <Popover open={saveTplOpen} onOpenChange={setSaveTplOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={draft.mode === 'inherit' || draft.statuses.length === 0}
                className="min-h-11 md:min-h-8 md:h-8 px-3 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-45 disabled:cursor-default cursor-pointer transition-colors"
              >
                {isRtl ? 'حفظ كقالب' : 'Save template'}
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              dir={dir}
              data-work-popover="true"
              className="w-64 p-2.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)] space-y-2"
            >
              <div className="text-[11px] font-bold text-[var(--cu-text-secondary)]">
                {isRtl ? 'حفظ الحالات الحالية كقالب جديد' : 'Save current statuses as template'}
              </div>
              <input
                type="text"
                dir="auto"
                autoFocus
                value={saveTplName}
                onChange={(e) => setSaveTplName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveAsTemplate();
                }}
                placeholder={isRtl ? 'مثال: خطة تسويق...' : 'e.g. Agency workflow...'}
                className="w-full h-8 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)]"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setSaveTplOpen(false)}
                  className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-secondary)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={!saveTplName.trim()}
                  onClick={handleSaveAsTemplate}
                  className="h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer"
                >
                  {isRtl ? 'حفظ' : 'Save'}
                </button>
              </div>
            </PopoverContent>
          </Popover>

          <div className="flex items-center gap-2">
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
        </div>
      }
    >
      <WorkStatusesEditor
        dir={dir}
        inheritLabel={inheritLabel}
        value={draft}
        onChange={setDraft}
        templateVersion={templateVersion}
        onTemplatesChanged={() => setTemplateVersion((v) => v + 1)}
      />
    </ResponsiveOverlay>
  );
};
