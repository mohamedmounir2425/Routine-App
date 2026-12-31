import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import { scoreBilingualMatch } from '../../shared/shortcuts/bilingualSearch';
import {
  GLOBAL_COMMAND_SHORTCUTS,
  GLOBAL_GOTO_ROUTES,
  getContextualShortcutGroups,
  resolveActiveShortcutSpace,
} from '../../shared/shortcuts/shortcutsRegistry';

interface GlobalShortcutsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPathname: string;
}

export const GlobalShortcutsModal: React.FC<GlobalShortcutsModalProps> = ({
  open,
  onOpenChange,
  currentPathname,
}) => {
  const { language } = useTranslation();
  const ar = language === 'ar';
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const activeSpaceKey = resolveActiveShortcutSpace(currentPathname);
  const contextualGroups = useMemo(
    () => getContextualShortcutGroups(activeSpaceKey),
    [activeSpaceKey]
  );

  const sections = useMemo(() => {
    const groups = [
      ...contextualGroups.map((g) => ({ ...g, highlighted: true })),
      {
        id: 'global' as const,
        titleAr: 'أوامر سريعة عامة',
        titleEn: 'Global Commands',
        items: GLOBAL_COMMAND_SHORTCUTS,
        highlighted: false,
      },
      {
        id: 'global' as const,
        titleAr: 'الانتقال السريع بين المساحات (اضغط G ثم الحرف)',
        titleEn: 'Quick Navigation (Press G then key)',
        items: GLOBAL_GOTO_ROUTES.map((r) => ({
          keys: ['G', r.key],
          labelAr: r.labelAr,
          labelEn: r.labelEn,
        })),
        highlighted: false,
      },
    ];

    if (!query.trim()) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) => scoreBilingualMatch(query, [item.labelAr, item.labelEn, item.keys.join(' ')]) > 0
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [contextualGroups, query]);

  const totalCount = useMemo(
    () => sections.reduce((sum, s) => sum + s.items.length, 0),
    [sections]
  );

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      kind="details"
      dir={ar ? 'rtl' : 'ltr'}
      title={ar ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}
      description={
        ar
          ? 'تعمل الاختصارات بنفس المواضع الفيزيائية سواء كانت لوحة المفاتيح بالعربية أو الإنجليزية.'
          : 'Shortcuts use physical key positions so they work seamlessly on Arabic and English layouts.'
      }
      desktopClassName="max-w-4xl"
    >
      <div className="space-y-3 font-['Tajawal']">
        <div className="flex items-center gap-2 rounded-xl border border-border-default bg-bg-subtle px-3 min-h-10">
          <Search className="size-4 text-text-muted shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ar ? 'ابحث في الاختصارات…' : 'Filter shortcuts…'}
            className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={ar ? 'مسح البحث' : 'Clear search'}
              className="size-6 rounded-md flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-surface cursor-pointer shrink-0"
            >
              <X className="size-3.5" />
            </button>
          )}
          <span className="text-[11px] font-mono tabular-nums text-text-muted shrink-0">
            {totalCount}
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 items-start max-h-[68dvh] overflow-y-auto pe-1.5 pb-1">
          {sections.length === 0 ? (
            <div className="sm:col-span-2 py-8 text-center text-xs text-text-muted">
              {ar ? 'لا توجد اختصارات مطابقة للبحث' : 'No matching shortcuts found'}
            </div>
          ) : (
            sections.map((section, idx) => (
              <div
                key={`${section.titleEn}-${idx}`}
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  section.highlighted
                    ? 'border-space-border bg-space-soft/40'
                    : 'border-border-default bg-bg-subtle/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-black text-text-primary">
                  <span className="flex items-center gap-2 min-w-0">
                    <Keyboard className="size-3.5 text-space-text shrink-0" />
                    <span className="truncate">{ar ? section.titleAr : section.titleEn}</span>
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-text-muted shrink-0">
                    {section.items.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {section.items.map((item) => (
                    <div
                      key={`${section.titleEn}-${item.labelEn}`}
                      className="flex items-center justify-between gap-3 py-0.5 text-xs"
                    >
                      <span className="text-text-secondary leading-snug">
                        {ar ? item.labelAr : item.labelEn}
                      </span>
                      <span dir="ltr" className="inline-flex items-center gap-1 shrink-0">
                        {item.keys.map((k) => (
                          <kbd
                            key={k}
                            className="min-w-6 h-5 px-1.5 rounded-md border border-border-default bg-bg-surface text-[10px] font-mono font-bold text-text-primary inline-flex items-center justify-center"
                          >
                            {k}
                          </kbd>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
