import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '../ui/drawer';
import type {
  GanttColorBy,
  GanttDirection,
  GanttToggles,
  GanttViewConfig,
  GanttVisibleColumns,
  GanttWeekStart,
  GanttZoomScale,
} from '../../shared/gantt/ganttTypes';

interface GanttCustomizeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: GanttViewConfig;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
  onUpdateConfig: (patch: Partial<GanttViewConfig>) => void;
  onUpdateToggles: (patch: Partial<GanttToggles>) => void;
  onUpdateColumns: (patch: Partial<GanttVisibleColumns>) => void;
  onSaveBaseline?: (name: string) => void;
  onSelectBaseline?: (id: string | null) => void;
  onDeleteBaseline?: (id: string) => void;
  onResetDefaults: () => void;
}

const WEEKEND_PRESETS: Array<{ label: string; value: number[] }> = [
  { label: 'الجمعة والسبت', value: [5, 6] },
  { label: 'السبت والأحد', value: [6, 0] },
  { label: 'الجمعة فقط', value: [5] },
];

const ZOOM_OPTIONS: Array<{ value: GanttZoomScale; label: string }> = [
  { value: 'day', label: 'يوم' },
  { value: 'week', label: 'أسبوع' },
  { value: 'month', label: 'شهر' },
  { value: 'quarter', label: 'ربع سنة' },
];

const COLOR_OPTIONS: Array<{ value: GanttColorBy; label: string }> = [
  { value: 'status', label: 'الحالة' },
  { value: 'priority', label: 'الأولوية' },
  { value: 'group', label: 'المجموعة' },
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
        checked
          ? 'bg-[var(--cu-accent)] justify-end'
          : 'bg-[var(--cu-border-strong)] justify-start'
      }`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
    </button>
  </label>
);

export const GanttCustomizeDrawer: React.FC<GanttCustomizeDrawerProps> = ({
  open,
  onOpenChange,
  config,
  isFullScreen = false,
  onToggleFullScreen,
  onUpdateConfig,
  onUpdateToggles,
  onUpdateColumns,
  onSaveBaseline,
  onSelectBaseline,
  onDeleteBaseline,
  onResetDefaults,
}) => {
  const isMobile = useIsMobile();
  const [baselineDraft, setBaselineDraft] = useState('');

  useEffect(() => {
    if (!open || isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isMobile, onOpenChange]);

  const handleCreateBaseline = () => {
    if (!onSaveBaseline) return;
    const fallbackName = `لقطة ${(config.baselines?.length ?? 0) + 1}`;
    onSaveBaseline(baselineDraft.trim() || fallbackName);
    setBaselineDraft('');
  };

  const baselines = config.baselines ?? [];

  const bodyContent = (
    <div className="overflow-y-auto px-4 sm:px-5 py-3 space-y-4 flex-1">
      {/* Autosave & Full Screen */}
      <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2 space-y-1">
        <SwitchRow
          label="حفظ تلقائي للعرض"
          description="حفظ التغييرات فوراً بدون الحاجة للضغط على حفظ العرض"
          checked={config.autosave}
          onChange={(autosave) => onUpdateConfig({ autosave })}
        />
        {onToggleFullScreen && (
          <SwitchRow
            label="وضع ملء الشاشة"
            description="توسيع مخطط Gantt ليملأ الشاشة بالكامل"
            checked={isFullScreen}
            onChange={() => onToggleFullScreen()}
          />
        )}
      </section>

      {/* Timeline Direction */}
      <section>
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
          اتجاه الخط الزمني
        </h4>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { value: 'ltr' as GanttDirection, label: 'من اليسار لليمين (LTR)' },
              { value: 'rtl' as GanttDirection, label: 'من اليمين لليسار (RTL)' },
            ]
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdateConfig({ timelineDirection: opt.value })}
              className={`h-8 px-2 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                config.timelineDirection === opt.value
                  ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Zoom scale */}
      <section>
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
          مستوى التكبير
        </h4>
        <div className="grid grid-cols-4 gap-1.5">
          {ZOOM_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdateConfig({ zoomScale: opt.value })}
              className={`h-8 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                config.zoomScale === opt.value
                  ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Color by */}
      <section>
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
          التلوين حسب
        </h4>
        <div className="grid grid-cols-3 gap-1.5">
          {COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdateConfig({ colorBy: opt.value })}
              className={`h-8 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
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

      {/* Week start */}
      <section>
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] mb-2">
          بداية الأسبوع
        </h4>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { value: 6 as GanttWeekStart, label: 'السبت' },
              { value: 0 as GanttWeekStart, label: 'الأحد' },
            ]
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdateConfig({ weekStartsOn: opt.value })}
              className={`h-8 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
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
          أيام الإجازة
        </h4>
        <div className="grid grid-cols-3 gap-1.5">
          {WEEKEND_PRESETS.map((preset) => {
            const active = isSameDays(config.weekendDays, preset.value);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onUpdateConfig({ weekendDays: preset.value })}
                className={`h-8 px-2 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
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

      {/* Visible Columns */}
      <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2 space-y-0.5">
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] py-1">
          الأعمدة الظاهرة
        </h4>
        <SwitchRow
          label="تاريخ الاستحقاق"
          checked={config.visibleColumns.dueDate}
          onChange={(dueDate) => onUpdateColumns({ dueDate })}
        />
        <SwitchRow
          label="الحالة"
          checked={config.visibleColumns.status}
          onChange={(status) => onUpdateColumns({ status })}
        />
        <SwitchRow
          label="الأولوية"
          checked={config.visibleColumns.priority}
          onChange={(priority) => onUpdateColumns({ priority })}
        />
        <SwitchRow
          label="المدة"
          checked={config.visibleColumns.duration}
          onChange={(duration) => onUpdateColumns({ duration })}
        />
      </section>

      {/* Timeline Layers & Smart Features */}
      <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2 space-y-0.5">
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] py-1">
          خيارات المخطط الذكية
        </h4>
        <SwitchRow
          label="عرض التبعيات"
          description="رسم أسهم الربط بين المهام المعتمدة على بعضها"
          checked={config.toggles.showDependencies}
          onChange={(showDependencies) => onUpdateToggles({ showDependencies })}
        />
        <SwitchRow
          label="المسار الحرج"
          description="إبراز أطول سلسلة مهام تحدد تاريخ الانتهاء"
          checked={config.toggles.showCriticalPath}
          onChange={(showCriticalPath) => onUpdateToggles({ showCriticalPath })}
        />
        <SwitchRow
          label="إعادة جدولة التوابع تلقائياً"
          description="تحريك المهام اللاحقة عند تعديل مهمة سابقة"
          checked={config.toggles.autoRescheduleDependents}
          onChange={(autoRescheduleDependents) =>
            onUpdateToggles({ autoRescheduleDependents })
          }
        />
        <SwitchRow
          label="أشرطة التجميع (Rollup)"
          description="عرض شريط ملخص أخضر أعلى كل مجموعة"
          checked={config.toggles.showRollupBars}
          onChange={(showRollupBars) => onUpdateToggles({ showRollupBars })}
        />
        <SwitchRow
          label="عرض المهام الفرعية"
          checked={config.toggles.showSubtasks}
          onChange={(showSubtasks) => onUpdateToggles({ showSubtasks })}
        />
        <SwitchRow
          label="عرض المغلقة"
          checked={config.toggles.showClosed}
          onChange={(showClosed) => onUpdateToggles({ showClosed })}
        />
        <SwitchRow
          label="تظليل نهاية الأسبوع"
          checked={config.toggles.showWeekends}
          onChange={(showWeekends) => onUpdateToggles({ showWeekends })}
        />
        <SwitchRow
          label="إظهار وقت السماح (Slack)"
          description="عرض الهامش الزمني المتاح قبل التأثير على الموعد النهائي"
          checked={config.toggles.showSlackTime}
          onChange={(showSlackTime) => onUpdateToggles({ showSlackTime })}
        />
        <SwitchRow
          label="إظهار التقدم داخل الأشرطة"
          description="تظليل نسبة إنجاز المهام الفرعية داخل الشريط الرئيسي"
          checked={config.toggles.showProgressOnBars}
          onChange={(showProgressOnBars) => onUpdateToggles({ showProgressOnBars })}
        />
        <SwitchRow
          label="خط اليوم"
          checked={config.toggles.showTodayLine}
          onChange={(showTodayLine) => onUpdateToggles({ showTodayLine })}
        />
      </section>

      {/* Baselines */}
      {onSaveBaseline && onSelectBaseline && onDeleteBaseline && (
        <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)]">
              خطوط الأساس (Baselines)
            </h4>
            <span className="text-[9.5px] font-mono font-bold text-[var(--cu-text-muted)]">
              {baselines.length}/5
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={baselineDraft}
              onChange={(e) => setBaselineDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreateBaseline();
                }
              }}
              placeholder="اسم اللقطة (مثال: الخطة المبدئية)"
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-semibold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
            <button
              type="button"
              onClick={handleCreateBaseline}
              className="h-8 px-2.5 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-[10.5px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>حفظ لقطة</span>
            </button>
          </div>

          {baselines.length === 0 ? (
            <div className="text-[10px] text-[var(--cu-text-muted)] py-1 text-center">
              لا توجد خطوط أساس محفوظة بعد
            </div>
          ) : (
            <div className="space-y-1.5">
              {baselines.map((snap) => {
                const active = config.activeBaselineId === snap.id;
                const itemCount = Object.keys(snap.items ?? {}).length;
                const dateLabel = (snap.createdAt || '').slice(0, 10);
                return (
                  <div
                    key={snap.id}
                    className={`rounded-lg border p-2 flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectBaseline(active ? null : snap.id)}
                      className="flex-1 min-w-0 text-start cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        {active && (
                          <Check className="w-3 h-3 text-[var(--cu-accent)] shrink-0" />
                        )}
                        <span className="text-[11px] font-bold text-[var(--cu-text-primary)] truncate">
                          {snap.name}
                        </span>
                      </div>
                      <div className="text-[9.5px] font-mono text-[var(--cu-text-muted)] mt-0.5">
                        {dateLabel} • {itemCount} عنصر
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`حذف ${snap.name}`}
                      onClick={() => onDeleteBaseline(snap.id)}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Navigation Shortcuts */}
      <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2.5 space-y-2">
        <h4 className="text-[11px] font-extrabold text-[var(--cu-text-secondary)]">
          اختصارات التنقل
        </h4>
        <div className="space-y-1.5 text-[10.5px]">
          {[
            { keys: 'Space + سحب', label: 'تحريك المخطط' },
            { keys: 'زر البكرة + سحب', label: 'تحريك سريع' },
            { keys: 'Shift + العجلة', label: 'تمرير أفقي' },
            { keys: 'Ctrl + العجلة', label: 'تكبير / تصغير' },
          ].map((item) => (
            <div key={item.keys} className="flex items-center justify-between gap-2">
              <span className="text-[var(--cu-text-secondary)] font-semibold">
                {item.label}
              </span>
              <kbd
                dir="ltr"
                className="px-1.5 py-0.5 rounded border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-mono text-[9.5px] font-bold text-[var(--cu-text-primary)] whitespace-nowrap"
              >
                {item.keys}
              </kbd>
            </div>
          ))}
          <div className="pt-1.5 border-t border-[var(--cu-border)] flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--cu-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <kbd
                dir="ltr"
                className="px-1 py-0.5 rounded border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-mono text-[9px] font-bold text-[var(--cu-text-primary)]"
              >
                T
              </kbd>
              <span>اليوم</span>
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <kbd
                dir="ltr"
                className="px-1 py-0.5 rounded border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-mono text-[9px] font-bold text-[var(--cu-text-primary)]"
              >
                F
              </kbd>
              <span>ملاءمة تلقائية</span>
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <kbd
                dir="ltr"
                className="px-1 py-0.5 rounded border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-mono text-[9px] font-bold text-[var(--cu-text-primary)]"
              >
                ← / →
              </kbd>
              <span>تنقل أفقي</span>
            </span>
          </div>
        </div>
      </section>
    </div>
  );

  const footerContent = (
    <div className="px-4 sm:px-5 py-3 border-t border-[var(--cu-border)] flex items-center justify-between gap-2 shrink-0">
      <button
        type="button"
        onClick={onResetDefaults}
        className="h-8 px-3 rounded-lg border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>إعادة الافتراضي</span>
      </button>
      <button
        type="button"
        onClick={() => onOpenChange(false)}
        className="h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-extrabold cursor-pointer"
      >
        تم
      </button>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          dir="rtl"
          className="max-h-[88vh] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] border-[var(--cu-border-strong)] font-['Tajawal']"
        >
          <DrawerHeader className="text-start border-b border-[var(--cu-border)] pb-3">
            <DrawerTitle className="text-sm font-extrabold">
              تخصيص مخطط Gantt
            </DrawerTitle>
            <DrawerDescription className="text-[11px] text-[var(--cu-text-muted)]">
              تحكم في الأعمدة والتلوين والتبعيات ومستوى التكبير
            </DrawerDescription>
          </DrawerHeader>
          {bodyContent}
          {footerContent}
        </DrawerContent>
      </Drawer>
    );
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 z-[210] bg-black/30 backdrop-blur-[1px]"
          />
          <motion.aside
            dir="rtl"
            initial={{ x: -360 }}
            animate={{ x: 0 }}
            exit={{ x: -360 }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="fixed inset-y-0 left-0 z-[215] w-[340px] max-w-[92vw] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] border-e border-[var(--cu-border-strong)] shadow-[var(--cu-shadow-popover)] flex flex-col font-['Tajawal']"
          >
            <div className="px-5 py-3.5 border-b border-[var(--cu-border)] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-extrabold m-0">تخصيص مخطط Gantt</h3>
                <p className="text-[11px] text-[var(--cu-text-muted)] m-0">
                  تحكم في الأعمدة والتلوين والتبعيات
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="إغلاق"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {bodyContent}
            {footerContent}
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};
