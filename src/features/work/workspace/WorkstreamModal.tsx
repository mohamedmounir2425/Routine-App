import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X } from 'lucide-react';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { Input } from '../../../components/ui/input';
import type { Workstream, WorkstreamEngagementType } from '../../../types';
import {
  CURRENCY_OPTIONS,
  ENGAGEMENT_TYPES,
  WORKSTREAM_ICONS,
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
    engagementType: WorkstreamEngagementType;
    color: string;
    icon?: string;
    hourlyRate?: number;
    currency?: string;
    weeklyTargetHours?: number;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const CURRENCY_PICKER_OPTIONS = CURRENCY_OPTIONS.map((c) => ({ value: c, label: c }));

export const WorkstreamModal: React.FC<WorkstreamModalProps> = ({
  dir = 'ltr',
  isOpen,
  initialWorkstream,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [engagementType, setEngagementType] = useState<WorkstreamEngagementType>('full_time');
  const [color, setColor] = useState(WORKSTREAM_SWATCHES[1]);
  const [icon, setIcon] = useState('🏢');
  const [hourlyRate, setHourlyRate] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [weeklyTargetHours, setWeeklyTargetHours] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialWorkstream) {
      setName(initialWorkstream.name);
      setEngagementType(initialWorkstream.engagementType);
      setColor(initialWorkstream.color);
      setIcon(initialWorkstream.icon || '🏢');
      setHourlyRate(
        typeof initialWorkstream.hourlyRate === 'number' ? String(initialWorkstream.hourlyRate) : ''
      );
      setCurrency(initialWorkstream.currency || 'EGP');
      setWeeklyTargetHours(
        typeof initialWorkstream.weeklyTargetHours === 'number'
          ? String(initialWorkstream.weeklyTargetHours)
          : ''
      );
    } else {
      setName('');
      setEngagementType('full_time');
      setColor('#3b82f6');
      setIcon('🏢');
      setHourlyRate('');
      setCurrency('EGP');
      setWeeklyTargetHours('');
    }
  }, [isOpen, initialWorkstream]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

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
        engagementType,
        color,
        icon: icon.trim() || undefined,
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
    if (!window.confirm('هل أنت متأكد من حذف المساحة؟ ستبقى المشاريع والمهام محفوظة بدون تصنيف.'))
      return;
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
        className="w-full max-w-md rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 h-11 border-b border-[var(--cu-border)]">
          <div className="flex items-center gap-2">
            <span
              className="w-5 h-5 rounded-md flex items-center justify-center text-xs shrink-0"
              style={{ backgroundColor: color }}
            >
              {icon || '💼'}
            </span>
            <h2 className="text-sm font-bold">
              {initialWorkstream ? 'تعديل المساحة' : 'إضافة مساحة جديدة'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Name */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
              اسم المساحة / جهة العمل *
            </label>
            <Input
              required
              autoFocus
              dir="auto"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: الشركة الأساسية، عميل X، مشاريع خاصة"
              className="h-9 px-3 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
            />
          </div>

          {/* Engagement Type */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
              نوع التعاقد
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {ENGAGEMENT_TYPES.map((type) => {
                const active = engagementType === type.key;
                return (
                  <button
                    key={type.key}
                    type="button"
                    onClick={() => {
                      setEngagementType(type.key);
                      if (!initialWorkstream) {
                        setIcon(type.defaultIcon);
                        setColor(type.defaultColor);
                      }
                    }}
                    className={`h-8 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                      active
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <span>{type.defaultIcon}</span>
                    <span className="truncate">{type.labelAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color & Icon */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
                اللون المميز
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {WORKSTREAM_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
                      color === swatch
                        ? 'ring-2 ring-offset-2 ring-offset-[var(--cu-bg-elevated)] ring-[var(--cu-text-primary)] scale-105'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch }}
                    aria-label={swatch}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
                الأيقونة
              </label>
              <div className="flex items-center gap-1 flex-wrap">
                {WORKSTREAM_ICONS.slice(0, 6).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setIcon(em)}
                    className={`w-6 h-6 rounded-md text-xs flex items-center justify-center border cursor-pointer ${
                      icon === em
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                        : 'border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Optional Rate & Weekly Hours */}
          <div className="pt-2 border-t border-[var(--cu-border)] grid grid-cols-3 gap-2">
            <div className="space-y-1 col-span-1">
              <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                سعر الساعة (اختياري)
              </label>
              <Input
                type="number"
                min={0}
                step="any"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="0"
                className="h-8 px-2.5 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono text-[var(--cu-text-primary)]"
              />
            </div>
            <div className="space-y-1 col-span-1">
              <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                العملة
              </label>
              <FormSelectPicker
                value={currency}
                onChange={setCurrency}
                options={CURRENCY_PICKER_OPTIONS}
                title="اختر العملة"
                ariaLabel="العملة"
                className="min-h-8 h-8 px-2 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)]"
              />
            </div>
            <div className="space-y-1 col-span-1">
              <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                ساعات/أسبوع
              </label>
              <Input
                type="number"
                min={0}
                step="0.5"
                value={weeklyTargetHours}
                onChange={(e) => setWeeklyTargetHours(e.target.value)}
                placeholder="40"
                className="h-8 px-2.5 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono text-[var(--cu-text-primary)]"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--cu-border)]">
            <div>
              {initialWorkstream && onDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="h-8 px-2.5 rounded-md text-xs font-semibold text-red-400 hover:bg-red-500/10 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-md border border-[var(--cu-border)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="h-8 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                {initialWorkstream ? 'حفظ التعديلات' : 'إنشاء'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
