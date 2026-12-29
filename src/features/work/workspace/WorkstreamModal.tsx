import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Lock, Search, Trash2, X } from 'lucide-react';
import { WorkCompactSelect } from './WorkCompactSelect';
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
  const [color, setColor] = useState('#7b68ee');
  const [icon, setIcon] = useState('🏢');
  const [defaultPermission, setDefaultPermission] = useState<WorkDefaultPermission>('full_edit');
  const [isPrivate, setIsPrivate] = useState(false);
  const [hourlyRate, setHourlyRate] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [weeklyTargetHours, setWeeklyTargetHours] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowPicker(false);
    setIconQuery('');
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
    } else {
      setName('');
      setDescription('');
      setEngagementType('full_time');
      setColor('#7b68ee');
      setIcon('🏢');
      setDefaultPermission('full_edit');
      setIsPrivate(false);
      setHourlyRate('');
      setCurrency('EGP');
      setWeeklyTargetHours('');
      setShowAdvanced(false);
    }
  }, [isOpen, initialWorkstream]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showPicker) setShowPicker(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, showPicker]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return ICON_CATALOG;
    return ICON_CATALOG.filter(
      (entry) => entry.keywords.includes(q) || entry.icon.includes(q)
    );
  }, [iconQuery]);

  if (!isOpen || typeof document === 'undefined') return null;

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
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialWorkstream || !onDelete || saving) return;
    if (
      !window.confirm(
        'هل أنت متأكد من حذف المساحة؟ ستبقى المشاريع والمهام محفوظة بدون تصنيف.'
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await onDelete(initialWorkstream.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl overflow-visible max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[15px] font-extrabold tracking-tight">
              {initialWorkstream ? 'Edit Space' : 'Create a Space'}
            </h2>
            <p className="mt-1 text-[11.5px] text-[var(--cu-text-muted)]">
              A Space represents teams, companies, clients, or personal projects.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-5 pb-5 space-y-4 overflow-y-auto">
          {/* Icon & Name */}
          <div className="space-y-1.5 relative">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Icon &amp; name
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPicker((prev) => !prev)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-base shrink-0 border border-white/15 shadow-xs cursor-pointer hover:brightness-110 transition-all"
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
                className="h-9 px-3 rounded-lg border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] flex-1"
              />
            </div>

            {/* Searchable Icon & Color Picker Popover */}
            {showPicker && (
              <div className="mt-2 p-3 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] shadow-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">
                    Color
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPicker(false)}
                    className="text-[10.5px] font-semibold text-[#7b68ee] hover:underline cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {WORKSTREAM_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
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
                  <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={iconQuery}
                    onChange={(e) => setIconQuery(e.target.value)}
                    placeholder="Search icons..."
                    className="h-8 pl-8 pr-2.5 text-[11.5px] rounded-lg bg-[var(--cu-bg-input)] border-[var(--cu-border)]"
                  />
                </div>

                <div className="grid grid-cols-7 gap-1 max-h-32 overflow-y-auto">
                  {filteredIcons.map((entry) => (
                    <button
                      key={entry.icon}
                      type="button"
                      onClick={() => setIcon(entry.icon)}
                      className={`h-8 rounded-lg text-sm flex items-center justify-center border cursor-pointer transition-colors ${
                        icon === entry.icon
                          ? 'border-[#7b68ee] bg-[#7b68ee]/15'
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
              className="px-3 py-2 rounded-lg border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] resize-none"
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
                value={defaultPermission}
                onChange={(val) => setDefaultPermission(val as WorkDefaultPermission)}
                options={PERMISSION_OPTIONS}
                searchable={false}
                variant="bordered"
                menuWidth={160}
                align="end"
              />
            </div>
          </div>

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
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                isPrivate ? 'bg-[#7b68ee]' : 'bg-[var(--cu-border-strong)]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  isPrivate ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Collapsible Work / Billing Settings */}
          <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="w-full h-9 px-3 flex items-center justify-between text-[11.5px] font-bold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            >
              <span>Work type &amp; billing (optional)</span>
              {showAdvanced ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showAdvanced && (
              <div className="p-3 pt-1 space-y-3 border-t border-[var(--cu-border)]">
                <div className="grid grid-cols-2 gap-1.5">
                  {ENGAGEMENT_TYPES.map((type) => {
                    const active = engagementType === type.key;
                    return (
                      <button
                        key={type.key}
                        type="button"
                        onClick={() => setEngagementType(type.key)}
                        className={`h-8 px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                          active
                            ? 'border-[#7b68ee] bg-[#7b68ee]/12 text-[var(--cu-text-primary)]'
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
                      className="h-8 px-2.5 text-xs font-mono bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-[var(--cu-text-muted)]">
                      Currency
                    </label>
                    <WorkCompactSelect
                      value={currency}
                      onChange={setCurrency}
                      options={CURRENCY_PICKER_OPTIONS}
                      searchable={false}
                      variant="bordered"
                      menuWidth={120}
                      align="end"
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
                      className="h-8 px-2.5 text-xs font-mono bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div>
              {initialWorkstream && onDelete && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={saving}
                  className="h-8 px-2.5 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-500/10 flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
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
                className="h-8 px-3 rounded-lg border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim() || saving}
                className="h-8 px-4 rounded-lg bg-[#7b68ee] hover:bg-[#6c5ce7] text-white text-xs font-bold cursor-pointer disabled:opacity-45 transition-colors"
              >
                {saving ? 'Saving...' : initialWorkstream ? 'Save' : 'Create'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
