import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Search, Trash2 } from 'lucide-react';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import type {
  WorkDefaultPermission,
  Workstream,
  WorkstreamEngagementType,
} from '../../../types';
import {
  CURRENCY_OPTIONS,
  ENGAGEMENT_TYPES,
  WORKSTREAM_SWATCHES,
} from '../design/clickupTokens';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkStatusesEditor } from './WorkStatusesEditor';
import {
  DEFAULT_WORKSPACE_STATUSES,
  cloneStatuses,
  getNodeStatusConfig,
  makeNodeKey,
  saveNodeStatusConfig,
  type WorkNodeStatusConfig,
} from './workStatusConfig';

interface WorkstreamModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  initialWorkstream?: Workstream | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    description?: string;
    engagementType: WorkstreamEngagementType;
    color: string;
    icon?: string;
    defaultPermission?: WorkDefaultPermission;
    isPrivate?: boolean;
    hourlyRate?: number;
    currency?: string;
    weeklyTargetHours?: number;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const CURRENCY_PICKER_OPTIONS = CURRENCY_OPTIONS.map((c) => ({ value: c, label: c }));

const PERMISSION_OPTIONS: Array<{ value: WorkDefaultPermission; label: string }> = [
  { value: 'full_edit', label: 'Full edit' },
  { value: 'edit', label: 'Edit' },
  { value: 'view', label: 'View only' },
];

const ICON_CATALOG: Array<{ icon: string; keywords: string }> = [
  { icon: '🏢', keywords: 'company office building work corp' },
  { icon: '💼', keywords: 'briefcase business job client' },
  { icon: '🚀', keywords: 'rocket launch startup ship project' },
  { icon: '💻', keywords: 'laptop code dev software engineering' },
  { icon: '⚡', keywords: 'bolt fast sprint energy quick' },
  { icon: '⏱️', keywords: 'timer clock part time hours' },
  { icon: '🎯', keywords: 'target goal focus okr' },
  { icon: '🛠️', keywords: 'tools fix maintenance ops infra' },
  { icon: '📦', keywords: 'box product package release' },
  { icon: '🎨', keywords: 'art design ui ux creative' },
  { icon: '📊', keywords: 'chart analytics data metrics bi' },
  { icon: '🧠', keywords: 'brain ai research study learning' },
  { icon: '📝', keywords: 'note docs writing content blog' },
  { icon: '📣', keywords: 'megaphone marketing growth sales' },
  { icon: '🤝', keywords: 'handshake client partner freelance' },
  { icon: '💰', keywords: 'money billing finance invoice' },
  { icon: '🏠', keywords: 'home house personal family' },
  { icon: '🌐', keywords: 'globe web remote internet cloud' },
  { icon: '🔒', keywords: 'lock security private admin' },
  { icon: '⚙️', keywords: 'gear settings system config' },
  { icon: '📱', keywords: 'phone mobile app ios android' },
  { icon: '🧪', keywords: 'lab test qa experiment' },
  { icon: '📚', keywords: 'books library wiki docs' },
  { icon: '🌟', keywords: 'star featured favorite top' },
  { icon: '🧩', keywords: 'puzzle plugin integration api' },
  { icon: '🔥', keywords: 'fire urgent hot priority' },
  { icon: '🗂️', keywords: 'folder archive organize index' },
  { icon: '🎧', keywords: 'support audio podcast helpdesk' },
];

export const WorkstreamModal: React.FC<WorkstreamModalProps> = ({
  dir = 'ltr',
  isOpen,
  initialWorkstream,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [engagementType, setEngagementType] = useState<WorkstreamEngagementType>('full_time');
  const [color, setColor] = useState(WORKSTREAM_SWATCHES[0]);
  const [icon, setIcon] = useState('🏢');
  const [defaultPermission, setDefaultPermission] = useState<WorkDefaultPermission>('full_edit');
  const [isPrivate, setIsPrivate] = useState(false);
  const [hourlyRate, setHourlyRate] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [weeklyTargetHours, setWeeklyTargetHours] = useState('');
  const [showStatuses, setShowStatuses] = useState(false);
  const [statusConfig, setStatusConfig] = useState<WorkNodeStatusConfig>({
    mode: 'inherit',
    statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES),
  });
  const [showPicker, setShowPicker] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowPicker(false);
    setIconQuery('');
    setConfirmDeleteOpen(false);
    if (initialWorkstream) {
      setName(initialWorkstream.name);
      setDescription(initialWorkstream.description || '');
      setEngagementType(initialWorkstream.engagementType);
      setColor(initialWorkstream.color);
      setIcon(initialWorkstream.icon || '🏢');
      setDefaultPermission(initialWorkstream.defaultPermission || 'full_edit');
      setIsPrivate(Boolean(initialWorkstream.isPrivate));
      setHourlyRate(
        typeof initialWorkstream.hourlyRate === 'number' ? String(initialWorkstream.hourlyRate) : ''
      );
      setCurrency(initialWorkstream.currency || 'EGP');
      setWeeklyTargetHours(
        typeof initialWorkstream.weeklyTargetHours === 'number'
          ? String(initialWorkstream.weeklyTargetHours)
          : ''
      );
      setShowAdvanced(
        Boolean(initialWorkstream.hourlyRate || initialWorkstream.weeklyTargetHours)
      );
      setShowStatuses(false);
      const savedStatus = getNodeStatusConfig(makeNodeKey('workstream', initialWorkstream.id));
      setStatusConfig(
        savedStatus ?? { mode: 'inherit', statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES) }
      );
    } else {
      setName('');
      setDescription('');
      setEngagementType('full_time');
      setColor(WORKSTREAM_SWATCHES[0]);
      setIcon('🏢');
      setDefaultPermission('full_edit');
      setIsPrivate(false);
      setHourlyRate('');
      setCurrency('EGP');
      setWeeklyTargetHours('');
      setShowAdvanced(false);
      setShowStatuses(false);
      setStatusConfig({ mode: 'inherit', statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES) });
    }
  }, [isOpen, initialWorkstream]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return ICON_CATALOG;
    return ICON_CATALOG.filter(
      (entry) => entry.keywords.includes(q) || entry.icon.includes(q)
    );
  }, [iconQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const parsedRate = hourlyRate.trim() ? Number(hourlyRate.trim()) : undefined;
      const parsedWeekly = weeklyTargetHours.trim() ? Number(weeklyTargetHours.trim()) : undefined;
      await onSave({
        id: initialWorkstream?.id,
        name: name.trim(),
        description: description.trim() || undefined,
        engagementType,
        color,
        icon: icon.trim() || undefined,
        defaultPermission,
        isPrivate,
        hourlyRate:
          parsedRate !== undefined && Number.isFinite(parsedRate) && parsedRate >= 0
            ? parsedRate
            : undefined,
        currency: parsedRate !== undefined && parsedRate > 0 ? currency : undefined,
        weeklyTargetHours:
          parsedWeekly !== undefined && Number.isFinite(parsedWeekly) && parsedWeekly > 0
            ? parsedWeekly
            : undefined,
      });
      if (initialWorkstream?.id) {
        saveNodeStatusConfig(makeNodeKey('workstream', initialWorkstream.id), statusConfig);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialWorkstream || !onDelete || saving) return;
    setSaving(true);
    try {
      await onDelete(initialWorkstream.id);
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open={isOpen}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        dir={dir}
        kind="form"
        title={initialWorkstream ? 'Edit Space' : 'Create a Space'}
        description="A Space represents teams, companies, clients, or personal projects."
        desktopClassName="max-w-md rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
        bodyClassName="py-4"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              {initialWorkstream && onDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={saving}
                  className="min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md text-xs font-semibold text-danger-text hover:bg-danger-soft flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 md:min-h-8 md:h-8 px-3 rounded-md border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="work-space-form"
                disabled={!name.trim() || saving}
                className="min-h-11 md:min-h-8 md:h-8 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45 transition-colors"
              >
                {saving ? 'Saving...' : initialWorkstream ? 'Save' : 'Create'}
              </button>
            </div>
          </div>
        }
      >
        <form id="work-space-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Icon & Name */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Icon &amp; name
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPicker((prev) => !prev)}
                className="min-w-11 min-h-11 md:min-w-9 md:min-h-9 md:w-9 md:h-9 rounded-lg flex items-center justify-center text-base shrink-0 border border-white/15 shadow-xs cursor-pointer hover:brightness-110 transition-all"
                style={{ backgroundColor: color }}
                title="Choose icon and color"
                aria-label="Choose icon and color"
              >
                {icon || '💼'}
              </button>
              <Input
                required
                autoFocus
                dir="auto"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Company, Freelance, Side Projects"
                className="min-h-11 md:min-h-9 md:h-9 px-3 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] flex-1"
              />
            </div>

            {/* Inline Searchable Icon & Color Picker */}
            {showPicker && (
              <div className="mt-2 p-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">
                    Color
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPicker(false)}
                    className="text-[11px] font-semibold text-[var(--cu-accent)] hover:underline cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {WORKSTREAM_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      className={`min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-full cursor-pointer transition-transform ${
                        color === swatch
                          ? 'ring-2 ring-offset-2 ring-offset-[var(--cu-bg-surface)] ring-[var(--cu-text-primary)] scale-105'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch }}
                      aria-label={swatch}
                    />
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    dir="auto"
                    value={iconQuery}
                    onChange={(e) => setIconQuery(e.target.value)}
                    placeholder="Search icons..."
                    className="min-h-11 md:min-h-8 md:h-8 ps-8 pe-2.5 text-[11.5px] rounded-md bg-[var(--cu-bg-input)] border-[var(--cu-border)] focus-visible:border-[var(--cu-accent)]"
                  />
                </div>

                <div className="grid grid-cols-7 gap-1 max-h-36 overflow-y-auto">
                  {filteredIcons.map((entry) => (
                    <button
                      key={entry.icon}
                      type="button"
                      onClick={() => setIcon(entry.icon)}
                      className={`min-h-10 md:min-h-8 md:h-8 rounded-md text-sm flex items-center justify-center border cursor-pointer transition-colors ${
                        icon === entry.icon
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                          : 'border-transparent hover:bg-[var(--cu-bg-surface-hover)]'
                      }`}
                      title={entry.keywords}
                    >
                      {entry.icon}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Description{' '}
              <span className="font-normal text-[var(--cu-text-muted)]">(optional)</span>
            </label>
            <Textarea
              dir="auto"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What kind of work lives in this Space?"
              className="px-3 py-2 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] resize-none"
            />
          </div>

          {/* Default Permission */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--cu-text-primary)]">
                Default permission
              </div>
              <p className="text-[10.5px] text-[var(--cu-text-muted)] mt-0.5">
                Access level when sharing this Space
              </p>
            </div>
            <div className="w-32 shrink-0">
              <WorkCompactSelect
                dir={dir}
                value={defaultPermission}
                onChange={(val) => setDefaultPermission(val as WorkDefaultPermission)}
                options={PERMISSION_OPTIONS}
                searchable={false}
                variant="bordered"
                menuWidth={160}
                align="end"
                className="min-h-11 md:min-h-8"
              />
            </div>
          </div>

          {/* Statuses (Space defaults vs Custom) */}
          {initialWorkstream && (
            <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowStatuses((v) => !v)}
                className="w-full min-h-11 md:min-h-9 px-3 flex items-center justify-between text-xs font-bold text-[var(--cu-text-primary)] cursor-pointer hover:bg-[var(--cu-bg-surface-hover)]"
              >
                <span>{dir === 'rtl' ? 'حالات المهام' : 'Task statuses'}</span>
                <span className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                  {statusConfig.mode === 'custom' ? (dir === 'rtl' ? 'مخصصة' : 'Custom') : (dir === 'rtl' ? 'افتراضية' : 'Default')}
                </span>
              </button>
              {showStatuses && (
                <div className="p-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)]">
                  <WorkStatusesEditor
                    dir={dir}
                    inheritLabel={dir === 'rtl' ? 'استخدام الحالات الافتراضية' : 'Use Workspace defaults'}
                    value={statusConfig}
                    onChange={setStatusConfig}
                  />
                </div>
              )}
            </div>
          )}

          {/* Make Private toggle */}
          <div className="pt-2 border-t border-[var(--cu-border)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>Make Private</span>
              </div>
              <p className="text-[10.5px] text-[var(--cu-text-muted)] mt-0.5">
                Only you and invited members have access
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isPrivate}
              aria-label="Make Private"
              onClick={() => setIsPrivate((prev) => !prev)}
              className={`w-11 h-6 md:w-9 md:h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                isPrivate ? 'bg-[var(--cu-accent)] justify-end' : 'bg-[var(--cu-border-strong)] justify-start'
              }`}
            >
              <span className="w-5 h-5 md:w-4 md:h-4 rounded-full bg-white shadow-xs block" />
            </button>
          </div>

          {/* Collapsible Work / Billing Settings */}
          <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="w-full min-h-11 md:min-h-9 md:h-9 px-3 flex items-center justify-between text-[11.5px] font-bold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            >
              <span>Work type &amp; billing (optional)</span>
              {showAdvanced ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showAdvanced && (
              <div className="p-3 pt-2 space-y-3 border-t border-[var(--cu-border)]">
                <div className="grid grid-cols-2 gap-1.5">
                  {ENGAGEMENT_TYPES.map((type) => {
                    const active = engagementType === type.key;
                    return (
                      <button
                        key={type.key}
                        type="button"
                        onClick={() => setEngagementType(type.key)}
                        className={`min-h-11 md:min-h-8 md:h-8 px-2 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                            : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                        }`}
                      >
                        <span>{type.defaultIcon}</span>
                        <span className="truncate">{type.labelAr}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-[var(--cu-text-muted)]">
                      Hourly rate
                    </label>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                      placeholder="0"
                      className="min-h-11 md:min-h-8 md:h-8 px-2.5 text-xs font-mono bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-[var(--cu-text-muted)]">
                      Currency
                    </label>
                    <WorkCompactSelect
                      dir={dir}
                      value={currency}
                      onChange={setCurrency}
                      options={CURRENCY_PICKER_OPTIONS}
                      searchable={false}
                      variant="bordered"
                      menuWidth={120}
                      align="end"
                      className="min-h-11 md:min-h-8"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-[var(--cu-text-muted)]">
                      Weekly hrs
                    </label>
                    <Input
                      type="number"
                      min={0}
                      step="0.5"
                      value={weeklyTargetHours}
                      onChange={(e) => setWeeklyTargetHours(e.target.value)}
                      placeholder="40"
                      className="min-h-11 md:min-h-8 md:h-8 px-2.5 text-xs font-mono bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDeleteOpen}
        dir={dir}
        title={`Delete "${initialWorkstream?.name ?? 'Space'}"?`}
        description="Projects and tasks inside this Space will be preserved as unassigned."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="danger"
        busy={saving}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
