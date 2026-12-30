import React from 'react';
import { Keyboard } from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';

interface ShortcutEntry {
  keys: string[];
  descriptionAr: string;
  descriptionEn: string;
}

const SHORTCUT_GROUPS: Array<{
  titleAr: string;
  titleEn: string;
  items: ShortcutEntry[];
}> = [
  {
    titleAr: 'نوافذ المهام',
    titleEn: 'Task Windows',
    items: [
      { keys: ['Esc'], descriptionAr: 'إغلاق النافذة النشطة في المقدمة', descriptionEn: 'Close active topmost window' },
      { keys: ['Alt', 'Shift', 'W'], descriptionAr: 'إغلاق جميع نوافذ المهام المفتوحة', descriptionEn: 'Close all open task windows' },
      { keys: ['Alt', '['], descriptionAr: 'التبديل للنافذة السابقة', descriptionEn: 'Switch to previous window' },
      { keys: ['Alt', ']'], descriptionAr: 'التبديل للنافذة التالية', descriptionEn: 'Switch to next window' },
      { keys: ['Alt', '→'], descriptionAr: 'تثبيت يمين الشاشة / ربع أيمن / استعادة', descriptionEn: 'Snap right / quarter right / restore' },
      { keys: ['Alt', '←'], descriptionAr: 'تثبيت يسار الشاشة / ربع أيسر / استعادة', descriptionEn: 'Snap left / quarter left / restore' },
      { keys: ['Alt', '↑'], descriptionAr: 'ربع علوي أو تكبير ملء الشاشة', descriptionEn: 'Top quarter or maximize' },
      { keys: ['Alt', '↓'], descriptionAr: 'ربع سفلي أو استعادة الحجم', descriptionEn: 'Bottom quarter or restore' },
    ],
  },
  {
    titleAr: 'مساحة العمل',
    titleEn: 'Workspace',
    items: [
      { keys: ['Ctrl', '\\'], descriptionAr: 'إظهار / إخفاء الشريط الجانبي', descriptionEn: 'Toggle sidebar' },
      { keys: ['Alt', 'T'], descriptionAr: 'إنشاء مهمة جديدة سريعاً', descriptionEn: 'Quick create new task' },
      { keys: ['Ctrl', 'Z'], descriptionAr: 'التراجع عن آخر إجراء', descriptionEn: 'Undo last action' },
      { keys: ['/'], descriptionAr: 'الانتقال السريع لخانة البحث', descriptionEn: 'Focus quick search' },
      { keys: ['Shift', '/'], descriptionAr: 'فتح أو إغلاق دليل الاختصارات', descriptionEn: 'Toggle shortcuts help' },
    ],
  },
];

interface WorkShortcutsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dir?: 'ltr' | 'rtl';
}

export const WorkShortcutsModal: React.FC<WorkShortcutsModalProps> = ({
  open,
  onOpenChange,
  dir = 'rtl',
}) => {
  const isRtl = dir === 'rtl';

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      dir={dir}
      kind="details"
      title={
        <span className="inline-flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-[var(--cu-accent)]" />
          <span>{isRtl ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}</span>
        </span>
      }
      desktopClassName="max-w-2xl rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl"
      bodyClassName="py-3 space-y-3"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.titleEn} className="space-y-1.5">
            <h4 className="text-[11px] font-bold text-[var(--cu-text-muted)] px-1">
              {isRtl ? group.titleAr : group.titleEn}
            </h4>
            <div className="divide-y divide-[var(--cu-border)] border border-[var(--cu-border)] rounded-lg overflow-hidden bg-[var(--cu-bg-surface)]">
              {group.items.map((item) => (
                <div
                  key={item.descriptionEn}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]"
                >
                  <span className="text-[var(--cu-text-secondary)] leading-snug">
                    {isRtl ? item.descriptionAr : item.descriptionEn}
                  </span>
                  <div className="flex items-center gap-1 shrink-0" dir="ltr">
                    {item.keys.map((key, idx) => (
                      <span key={`${key}-${idx}`} className="inline-flex items-center gap-1">
                        {idx > 0 && (
                          <span className="text-[var(--cu-text-muted)] text-[10px]">+</span>
                        )}
                        <kbd className="px-1.5 py-0.5 text-[10.5px] font-mono font-semibold text-[var(--cu-text-primary)] bg-[var(--cu-bg-app)] border border-[var(--cu-border-strong)] rounded shadow-2xs">
                          {key}
                        </kbd>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-[var(--cu-text-muted)] text-center pt-1">
        {isRtl
          ? 'تعمل جميع الاختصارات بنفس الكفاءة سواء كانت لغة لوحة المفاتيح عربية أو إنجليزية.'
          : 'All shortcuts work identically on Arabic and English keyboard layouts.'}
      </p>
    </ResponsiveOverlay>
  );
};
