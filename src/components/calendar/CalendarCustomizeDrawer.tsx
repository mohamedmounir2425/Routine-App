import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Copy,
  Pin,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '../ui/drawer';
import type {
  CalendarColorBy,
  CalendarContextLayers,
  CalendarMonthRowHeight,
  CalendarTimeFormat,
  CalendarViewConfig,
  CalendarVisibleFields,
  CalendarWeekStart,
} from '../../shared/calendar/calendarTypes';

interface CalendarCustomizeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: CalendarViewConfig;
  onUpdateConfig: (patch: Partial<CalendarViewConfig>) => void;
  onResetDefaults: () => void;
}

const WEEKEND_PRESETS: Array<{ label: string; value: number[] }> = [
  { label: 'الجمعة والسبت', value: [5, 6] },
  { label: 'السبت والأحد', value: [6, 0] },
  { label: 'الجمعة فقط', value: [5] },
];

function isSameDays(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

const SwitchRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer select-none">
    <div className="min-w-0">
      <div className="text-xs font-bold text-[var(--cu-text-primary)]">{label}</div>
      {description && (
        <div className="text-[10px] text-[var(--cu-text-muted)]">{description}</div>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
        checked ? 'bg-[var(--cu-accent)] justify-end' : 'bg-[var(--cu-border-strong)] justify-start'
      }`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
    </button>
  </label>
);

export const CalendarCustomizeDrawer: React.FC<CalendarCustomizeDrawerProps> = ({
  open,
  onOpenChange,
  config,
  onUpdateConfig,
  onResetDefaults,
}) => {
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!open || isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isMobile, onOpenChange]);

  const toggleField = (field: keyof CalendarVisibleFields) => {
    onUpdateConfig({
      visibleFields: {
        ...config.visibleFields,
        [field]: !config.visibleFields[field],
      },
    });
  };

  const handleCopyLink = () => {
    const url = window.location.href;
    void navigator.clipboard
      ?.writeText(url)
      .then(() => toast.success('تم نسخ رابط التقويم'))
      .catch(() => toast.error('تعذر نسخ الرابط'));
  };

  const bodyContent = (
    <div className="overflow-y-auto px-4 sm:px-5 py-3 space-y-4 flex-1">
            {/* Week starts on */}
            <section>
              <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
                بداية الأسبوع (Week starts on)
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 6 as CalendarWeekStart, label: 'السبت (Saturday)' },
                    { value: 0 as CalendarWeekStart, label: 'الأحد (Sunday)' },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateConfig({ weekStartsOn: opt.value })}
                    className={`h-9 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      config.weekStartsOn === opt.value
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Weekend days */}
            <section>
              <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
                أيام الإجازة (Weekend days)
              </h4>
              <div className="grid grid-cols-3 gap-2">
                {WEEKEND_PRESETS.map((preset) => {
                  const active = isSameDays(config.weekendDays, preset.value);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onUpdateConfig({ weekendDays: preset.value })}
                      className={`h-9 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Color tasks by */}
            <section>
              <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
                تلوين المهام حسب (Color tasks by)
              </h4>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'status' as CalendarColorBy, label: 'حالة المهمة' },
                    { value: 'priority' as CalendarColorBy, label: 'الأولوية' },
                    { value: 'space' as CalendarColorBy, label: 'المساحة' },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateConfig({ colorBy: opt.value })}
                    className={`h-9 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      config.colorBy === opt.value
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Time format & Month row height */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <section>
                <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
                  صيغة الوقت (Time format)
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {(['12h', '24h'] as CalendarTimeFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => onUpdateConfig({ timeFormat: fmt })}
                      className={`h-8 rounded-lg border text-xs font-bold font-mono cursor-pointer transition-colors ${
                        config.timeFormat === fmt
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </section>

              <section>
                <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
                  ارتفاع صف الشهر (Month row height)
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'auto' as CalendarMonthRowHeight, label: 'تلقائي (Auto)' },
                      { value: 'compact' as CalendarMonthRowHeight, label: 'مضغوط (Compact)' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateConfig({ monthRowHeight: opt.value })}
                      className={`h-8 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        config.monthRowHeight === opt.value
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>
            </div>

            {/* Layout Toggles */}
            <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-1.5 divide-y divide-[var(--cu-border)]">
              <SwitchRow
                label="إظهار عطلة نهاية الأسبوع (Show weekends)"
                checked={config.showWeekends}
                onChange={(v) => onUpdateConfig({ showWeekends: v })}
              />
              <SwitchRow
                label="إظهار أرقام الأسابيع (Show week numbers)"
                checked={config.showWeekNumbers}
                onChange={(v) => onUpdateConfig({ showWeekNumbers: v })}
              />
              <SwitchRow
                label="تكديس الحقول رأسياً (Stack fields)"
                checked={config.stackFields}
                onChange={(v) => onUpdateConfig({ stackFields: v })}
              />
              <SwitchRow
                label="إظهار المهام الفرعية (Show subtasks)"
                checked={config.showSubtasks}
                onChange={(v) => onUpdateConfig({ showSubtasks: v })}
              />
              <SwitchRow
                label="إظهار المهام المكتملة (Show closed)"
                checked={config.showClosed}
                onChange={(v) => onUpdateConfig({ showClosed: v })}
              />
            </section>

            {/* Visible Card Fields */}
            <section>
              <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
                الحقول الظاهرة على البطاقة
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'priority', label: 'الأولوية' },
                    { key: 'timeEstimate', label: 'المدة التقديرية' },
                    { key: 'tags', label: 'الوسوم' },
                    { key: 'spaceBadge', label: 'شارة المساحة' },
                    { key: 'subtasks', label: 'تقدم الفرعيات' },
                  ] as Array<{ key: keyof CalendarVisibleFields; label: string }>
                ).map((item) => {
                  const active = config.visibleFields[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleField(item.key)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Context Layers (Read-only overlays from other Life-OS spaces) */}
            <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2 divide-y divide-[var(--cu-border)]">
              <div className="pb-1.5">
                <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)]">
                  طبقات السياق التلقائية (Context Layers)
                </h4>
              </div>
              {(
                [
                  {
                    key: 'prayers' as keyof CalendarContextLayers,
                    label: '🕌 مواقيت الصلاة',
                    description: 'خطوط خفيفة في عرض الأسبوع واليوم لتنسيق وقتك حول الصلاة',
                  },
                  {
                    key: 'workouts' as keyof CalendarContextLayers,
                    label: '🏋️ التمارين المجدولة',
                    description: 'تظهر تلقائياً من جدول الصحة',
                  },
                  {
                    key: 'milestones' as keyof CalendarContextLayers,
                    label: '🎯 معالم الخطط (Milestones)',
                    description: 'مؤشرات ◆ للأهداف في صف اليوم الكامل',
                  },
                ]
              ).map((item) => (
                <SwitchRow
                  key={item.key}
                  label={item.label}
                  description={item.description}
                  checked={Boolean(config.contextLayers?.[item.key])}
                  onChange={(v) =>
                    onUpdateConfig({
                      contextLayers: {
                        ...(config.contextLayers ?? {
                          prayers: false,
                          workouts: false,
                          milestones: false,
                        }),
                        [item.key]: v,
                      },
                    })
                  }
                />
              ))}
            </section>

            {/* View Management */}
            <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2 space-y-2">
              <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)]">
                إدارة العرض (View Management)
              </h4>
              <SwitchRow
                label="حفظ تلقائي لي (Autosave for me)"
                description="عند إيقافه سيظهر زر حفظ العرض عند تعديل الإعدادات"
                checked={config.autosave}
                onChange={(v) => onUpdateConfig({ autosave: v })}
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-[var(--cu-border)]">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ isPinned: !config.isPinned })}
                  className={`h-8 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    config.isPinned
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                >
                  <Pin className="w-3 h-3" />
                  تثبيت
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ isDefault: !config.isDefault })}
                  className={`h-8 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    config.isDefault
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-500'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  افتراضي
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="h-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  نسخ الرابط
                </button>
                <button
                  type="button"
                  onClick={onResetDefaults}
                  className="h-8 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  إعادة الضبط
                </button>
              </div>
            </section>
          </div>
  );

  if (isMobile) {
    return (
      <Drawer shouldScaleBackground={false} open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="font-['Tajawal'] bg-[var(--cu-bg-elevated)] border-t border-[var(--cu-border-strong)] text-[var(--cu-text-primary)] max-w-2xl mx-auto">
          <div dir="rtl" className="flex flex-col max-h-[82vh]">
            <DrawerHeader className="flex flex-row items-center justify-between border-b border-[var(--cu-border)] pb-2.5 text-start">
              <div>
                <DrawerTitle className="text-sm font-extrabold text-[var(--cu-text-primary)]">
                  تخصيص عرض التقويم
                </DrawerTitle>
                <DrawerDescription className="text-[11px] text-[var(--cu-text-muted)]">
                  اضبط بداية الأسبوع، الألوان، الحقول المرئية وإدارة العرض.
                </DrawerDescription>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </DrawerHeader>
            {bodyContent}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {open && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[195] bg-black/25 backdrop-blur-[1px]"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onOpenChange(false);
          }}
        />
      )}
      <AnimatePresence>
        {open && (
          <motion.aside
            key="customize-side-drawer"
            dir="rtl"
            initial={{ x: '-100%', opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-y-0 end-0 z-[196] w-[min(390px,92vw)] flex flex-col border-s border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl font-['Tajawal']"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--cu-border)] shrink-0">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--cu-text-primary)]">
                  تخصيص عرض التقويم
                </h3>
                <p className="text-[11px] text-[var(--cu-text-muted)]">
                  اضبط بداية الأسبوع، الألوان، الحقول المرئية وإدارة العرض.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {bodyContent}
          </motion.aside>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
};
