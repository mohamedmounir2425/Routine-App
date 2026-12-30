import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { WORK_SHORTCUT_GROUPS } from './workShortcuts';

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
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORK_SHORTCUT_GROUPS;
    return WORK_SHORTCUT_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.descriptionAr.toLowerCase().includes(q) ||
          item.descriptionEn.toLowerCase().includes(q) ||
          item.keys.join(' ').toLowerCase().includes(q) ||
          (item.keywords?.toLowerCase().includes(q) ?? false)
      ),
    })).filter((group) => group.items.length > 0);
  }, [query]);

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
      desktopClassName="max-w-3xl rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl"
      bodyClassName="py-3 space-y-3 max-h-[74dvh] overflow-y-auto"
    >
      {/* Quick Search Filter */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isRtl ? 'ابحث في الاختصارات...' : 'Search shortcuts...'}
          className="w-full h-9 ps-8 pe-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isRtl ? 'مسح البحث' : 'Clear search'}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {filteredGroups.length === 0 ? (
        <div className="py-8 text-center text-xs text-[var(--cu-text-muted)]">
          {isRtl ? 'لا توجد اختصارات مطابقة لبحثك.' : 'No matching shortcuts found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {filteredGroups.map((group) => (
            <div key={group.id} className="space-y-1.5">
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
      )}

      <p className="text-[11px] text-[var(--cu-text-muted)] text-center pt-1">
        {isRtl
          ? 'تعمل جميع الاختصارات بنفس الكفاءة سواء كانت لغة لوحة المفاتيح عربية أو إنجليزية. اضغط Shift + / في أي وقت لإظهار أو إخفاء الدليل.'
          : 'All shortcuts work identically on Arabic and English keyboard layouts. Press Shift + / anytime to toggle this guide.'}
      </p>
    </ResponsiveOverlay>
  );
};
