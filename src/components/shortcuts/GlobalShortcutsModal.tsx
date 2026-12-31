import React, { useMemo, useState } from 'react';
import { Keyboard, Search } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import { scoreBilingualMatch } from '../../shared/shortcuts/bilingualSearch';
import {
  CONTEXTUAL_SPACE_SHORTCUTS,
  GLOBAL_COMMAND_SHORTCUTS,
  GLOBAL_GOTO_ROUTES,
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

  const activeSpaceKey = resolveActiveShortcutSpace(currentPathname);
  const contextualGroup = activeSpaceKey ? CONTEXTUAL_SPACE_SHORTCUTS[activeSpaceKey] : null;

  const sections = useMemo(() => {
    const groups = [
      ...(contextualGroup ? [contextualGroup] : []),
      {
        id: 'global' as const,
        titleAr: 'أوامر سريعة عامة',
        titleEn: 'Global Commands',
        items: GLOBAL_COMMAND_SHORTCUTS,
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
  }, [contextualGroup, query]);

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
      desktopClassName="max-w-3xl"
    >
      <div className="space-y-4 font-['Tajawal']">
        <div className="flex items-center gap-2 rounded-xl border border-border-default bg-bg-subtle px-3 min-h-11">
          <Search className="size-4 text-text-muted shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ar ? 'ابحث في الاختصارات…' : 'Filter shortcuts…'}
            className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 max-h-[60dvh] overflow-y-auto pe-1">
          {sections.map((section, idx) => (
            <div
              key={`${section.titleEn}-${idx}`}
              className={`rounded-2xl border p-4 space-y-2.5 ${
                idx === 0 && contextualGroup
                  ? 'border-space-border bg-space-soft/40'
                  : 'border-border-default bg-bg-subtle/60'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black text-text-primary">
                <Keyboard className="size-3.5 text-space-text shrink-0" />
                <span>{ar ? section.titleAr : section.titleEn}</span>
              </div>
              <div className="space-y-1.5">
                {section.items.map((item) => (
                  <div
                    key={`${section.titleEn}-${item.labelEn}`}
                    className="flex items-center justify-between gap-3 py-1 text-xs"
                  >
                    <span className="text-text-secondary">{ar ? item.labelAr : item.labelEn}</span>
                    <span dir="ltr" className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="min-w-6 h-6 px-1.5 rounded-md border border-border-default bg-bg-surface text-[10.5px] font-mono font-bold text-text-primary inline-flex items-center justify-center"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
