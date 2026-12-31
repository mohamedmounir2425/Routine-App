import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Anchor,
  BatteryLow,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Coffee,
  Compass,
  HeartPulse,
  Home,
  Keyboard,
  Moon,
  Plus,
  Search,
  Settings,
  StickyNote,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { isLowEnergyModeToday, setLowEnergyModeToday } from '../../db/planMetaStore';
import { getLocalDateString } from '../../utils/dateUtils';
import { useTranslation } from '../../i18n';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import { scoreBilingualMatch } from '../../shared/shortcuts/bilingualSearch';
import { TOGGLE_QUICK_NOTES_EVENT } from '../../hooks/useGlobalShortcuts';
import { GLOBAL_GOTO_ROUTES, isRouteEnabled } from '../../shared/shortcuts/shortcutsRegistry';
import { isMacPlatform } from '../../shared/shortcuts/shortcutGuards';

interface GlobalCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enabledSpaces?: string[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
}

interface PaletteEntry {
  id: string;
  group: 'spaces' | 'actions' | 'plans' | 'tasks';
  label: string;
  subtitle?: string;
  keywords: string[];
  kbd?: string[];
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  onSelect: () => void;
}

function getSpaceIcon(route: string) {
  switch (route) {
    case '/today': return Compass;
    case '/work': return Briefcase;
    case '/plans': return Target;
    case '/home': return Home;
    case '/worship': return Moon;
    case '/finance': return Wallet;
    case '/health': return HeartPulse;
    case '/marsa': return Anchor;
    case '/calendar': return CalendarDays;
    case '/settings': return Settings;
    default: return Compass;
  }
}

export const GlobalCommandPalette: React.FC<GlobalCommandPaletteProps> = ({
  open,
  onOpenChange,
  enabledSpaces,
  theme,
  onToggleTheme,
  onOpenShortcuts,
}) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { language } = useTranslation();
  const ar = language === 'ar';
  const modKey = isMacPlatform() ? '⌘' : 'Ctrl';

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [livePlans, setLivePlans] = useState<Array<{ id: string; title: string }>>([]);
  const [liveTasks, setLiveTasks] = useState<Array<{ id: string; title: string; spaceId?: string }>>([]);
  const [lowEnergy, setLowEnergy] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setLowEnergy(isLowEnergyModeToday(getLocalDateString()));

    let active = true;
    void Promise.all([db.plans.toArray(), db.tasks.toArray()])
      .then(([plans, tasks]) => {
        if (!active) return;
        setLivePlans(
          plans
            .filter((p) => !p.isArchived && p.status !== 'completed')
            .map((p) => ({ id: p.id, title: p.title }))
        );
        setLiveTasks(
          tasks
            .filter((t) => !t.isArchived && !t.isCompleted)
            .slice(0, 120)
            .map((t) => ({ id: t.id, title: t.title, spaceId: t.spaceId }))
        );
      })
      .catch(() => {
        // Non-fatal: palette remains usable with spaces + actions
      });

    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, [open]);

  const closeAndRun = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const allEntries = useMemo<PaletteEntry[]>(() => {
    const spaces: PaletteEntry[] = GLOBAL_GOTO_ROUTES.filter((r) => isRouteEnabled(r, enabledSpaces)).map((r) => ({
      id: `space:${r.route}`,
      group: 'spaces',
      label: ar ? r.labelAr : r.labelEn,
      subtitle: r.route,
      keywords: [...r.keywords, r.labelAr, r.labelEn, r.route],
      kbd: ['G', r.key],
      icon: getSpaceIcon(r.route),
      onSelect: () => closeAndRun(() => navigate(r.route)),
    }));

    const actions: PaletteEntry[] = [
      {
        id: 'action:today-add',
        group: 'actions',
        label: ar ? 'إضافة سريعة لليوم' : 'Quick Add to Today',
        keywords: ['add', 'new', 'task', 'اضافة', 'إضافة', 'مهمة', 'سريعة'],
        icon: Plus,
        onSelect: () =>
          closeAndRun(() => {
            if (pathname.startsWith('/today')) {
              window.dispatchEvent(new CustomEvent('today:open-quick-add'));
            } else {
              navigate('/today?new=1');
            }
          }),
      },
      {
        id: 'action:plan-day',
        group: 'actions',
        label: ar ? 'ترتيب وتخطيط اليوم' : 'Plan Today',
        keywords: ['plan', 'today', 'تخطيط', 'ترتيب', 'يوم'],
        icon: CalendarCheck2,
        onSelect: () =>
          closeAndRun(() => {
            if (pathname.startsWith('/today')) {
              window.dispatchEvent(new CustomEvent('today:open-plan-day'));
            } else {
              navigate('/today?action=plan-day');
            }
          }),
      },
      {
        id: 'action:low-energy',
        group: 'actions',
        label: ar ? 'تبديل وضع الطاقة القليلة اليوم' : 'Toggle Low-Energy Mode',
        keywords: ['energy', 'low', 'طاقة', 'طاقتي', 'قليلة', 'خفيف', 'حد ادنى'],
        icon: BatteryLow,
        badge: lowEnergy ? (ar ? 'مفعّل' : 'ON') : (ar ? 'متوقف' : 'OFF'),
        onSelect: () =>
          closeAndRun(() => {
            const today = getLocalDateString();
            const next = !isLowEnergyModeToday(today);
            setLowEnergyModeToday(next, today);
            setLowEnergy(next);
            toast(
              next
                ? ar ? 'تم تفعيل وضع الطاقة القليلة لليوم' : 'Low-energy mode enabled'
                : ar ? 'تمت العودة للمعدل الطبيعي' : 'Returned to normal pace'
            );
          }),
      },
      {
        id: 'action:rest-break',
        group: 'actions',
        label: ar ? 'فصلة راحة هادئة (15 د)' : '15-min Rest Break',
        keywords: ['rest', 'break', 'راحة', 'فصلة', 'بريك', 'استراحة'],
        icon: Coffee,
        onSelect: () =>
          closeAndRun(() => {
            if (pathname.startsWith('/today')) {
              window.dispatchEvent(new CustomEvent('today:open-rest-break'));
            } else {
              navigate('/today?action=rest-break');
            }
          }),
      },
      {
        id: 'action:weekly-review',
        group: 'actions',
        label: ar ? 'المراجعة الأسبوعية للخطط' : 'Weekly Goal Review',
        keywords: ['review', 'weekly', 'مراجعة', 'اسبوعية', 'أسبوعية', 'خطط'],
        icon: Target,
        onSelect: () =>
          closeAndRun(() => {
            if (pathname === '/plans' || pathname === '/plans/') {
              window.dispatchEvent(new CustomEvent('plans:open-review'));
            } else {
              navigate('/plans?action=review');
            }
          }),
      },
      {
        id: 'action:shutdown',
        group: 'actions',
        label: ar ? 'إغلاق اليوم وتثبيت الغد' : 'Daily Shutdown',
        keywords: ['shutdown', 'close', 'اغلاق', 'إغلاق', 'اليوم', 'ختام'],
        icon: CheckCircle2,
        onSelect: () =>
          closeAndRun(() => {
            if (pathname === '/plans' || pathname === '/plans/') {
              window.dispatchEvent(new CustomEvent('plans:open-shutdown'));
            } else {
              navigate('/plans?action=shutdown');
            }
          }),
      },
      {
        id: 'action:theme',
        group: 'actions',
        label:
          theme === 'dark'
            ? ar ? 'التبديل إلى الوضع النهاري' : 'Switch to Light Mode'
            : ar ? 'التبديل إلى الوضع الليلي' : 'Switch to Dark Mode',
        keywords: ['theme', 'dark', 'light', 'مظهر', 'ليلي', 'نهاري', 'ثيم'],
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: () => closeAndRun(onToggleTheme),
      },
      {
        id: 'action:quick-notes',
        group: 'actions',
        label: ar ? 'فتح / إغلاق المفكرة السريعة' : 'Toggle Quick Notes',
        keywords: ['notes', 'notepad', 'quick', 'sticky', 'مفكرة', 'ملاحظة', 'ملاحظات', 'نوتة'],
        kbd: ['Alt', 'N'],
        icon: StickyNote,
        onSelect: () =>
          closeAndRun(() => {
            window.dispatchEvent(new CustomEvent(TOGGLE_QUICK_NOTES_EVENT));
          }),
      },
      {
        id: 'action:shortcuts',
        group: 'actions',
        label: ar ? 'عرض اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts Cheat-Sheet',
        keywords: ['shortcuts', 'keyboard', 'help', 'اختصارات', 'لوحة', 'مساعدة'],
        kbd: ['?'],
        icon: Keyboard,
        onSelect: () => closeAndRun(onOpenShortcuts),
      },
    ];

    if (pathname.startsWith('/home')) {
      actions.unshift({
        id: 'action:home-palette',
        group: 'actions',
        label: ar ? 'بحث المنزل (أكلات، خزين، مشتريات)' : 'Home Search (Recipes, Pantry, Shopping)',
        keywords: ['home', 'recipes', 'inventory', 'shopping', 'منزل', 'أكلات', 'خزين', 'مشتريات'],
        kbd: [modKey, 'Shift', 'K'],
        icon: Home,
        onSelect: () =>
          closeAndRun(() => {
            window.dispatchEvent(new CustomEvent('home:open-command-palette'));
          }),
      });
    }

    const plans: PaletteEntry[] = query.trim()
      ? livePlans
          .map((p) => ({ p, score: scoreBilingualMatch(query, [p.title]) }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
          .map(({ p }) => ({
            id: `plan:${p.id}`,
            group: 'plans',
            label: p.title,
            subtitle: ar ? 'خطة / هدف نشط' : 'Active Plan',
            keywords: [p.title],
            icon: Target,
            onSelect: () => closeAndRun(() => navigate(`/plans/roadmap/${p.id}`)),
          }))
      : [];

    const tasks: PaletteEntry[] = query.trim()
      ? liveTasks
          .map((t) => ({ t, score: scoreBilingualMatch(query, [t.title]) }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map(({ t }) => ({
            id: `task:${t.id}`,
            group: 'tasks',
            label: t.title,
            subtitle:
              t.spaceId === 'work'
                ? ar ? 'مهمة عمل' : 'Work Task'
                : t.spaceId === 'home'
                  ? ar ? 'مهمة منزل' : 'Home Task'
                  : t.spaceId === 'plans'
                    ? ar ? 'مهمة خطة' : 'Plan Task'
                    : ar ? 'مهمة' : 'Task',
            keywords: [t.title],
            icon: CheckCircle2,
            onSelect: () =>
              closeAndRun(() => {
                if (t.spaceId === 'work') navigate(`/work?task=${encodeURIComponent(t.id)}`);
                else if (t.spaceId === 'home') navigate('/home/tasks');
                else if (t.spaceId === 'plans') navigate('/plans/tasks');
                else navigate('/today');
              }),
          }))
      : [];

    const filterAndSort = (list: PaletteEntry[]) =>
      query.trim()
        ? list
            .map((item) => ({ item, score: scoreBilingualMatch(query, [item.label, ...item.keywords]) }))
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score)
            .map((x) => x.item)
        : list;

    return [...filterAndSort(actions), ...filterAndSort(spaces), ...plans, ...tasks];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, enabledSpaces, ar, pathname, theme, lowEnergy, livePlans, liveTasks, modKey]);

  useEffect(() => {
    setSelectedIndex((prev) => (prev >= allEntries.length ? 0 : prev));
  }, [allEntries.length]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${selectedIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (allEntries.length > 0) setSelectedIndex((prev) => (prev + 1) % allEntries.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (allEntries.length > 0) setSelectedIndex((prev) => (prev - 1 + allEntries.length) % allEntries.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedIndex(Math.max(0, allEntries.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      allEntries[selectedIndex]?.onSelect();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onOpenChange(false);
    }
  };

  const groupLabels: Record<PaletteEntry['group'], string> = {
    actions: ar ? 'إجراءات سريعة' : 'Quick Actions',
    spaces: ar ? 'الانتقال السريع' : 'Go To Space',
    plans: ar ? 'الخطط النشطة' : 'Active Plans',
    tasks: ar ? 'المهام المفتوحة' : 'Open Tasks',
  };

  let runningIndex = -1;
  const groupsOrder: PaletteEntry['group'][] = ['actions', 'spaces', 'plans', 'tasks'];

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      kind="details"
      dir={ar ? 'rtl' : 'ltr'}
      title={ar ? 'لوحة الأوامر السريعة' : 'Global Command Palette'}
      desktopClassName="max-w-xl"
    >
      <div className="space-y-3 font-['Tajawal']">
        <div className="flex items-center gap-2 rounded-2xl border border-border-default bg-bg-subtle px-3.5 min-h-12 focus-within:border-space-primary">
          <Search className="size-4 text-text-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={
              ar
                ? 'ابحث عن مساحة، إجراء، خطة، أو مهمة…'
                : 'Jump to a space, action, plan, or task…'
            }
            aria-label={ar ? 'بحث في الأوامر' : 'Search commands'}
            className="w-full min-w-0 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={ar ? 'مسح البحث' : 'Clear search'}
              className="grid size-8 place-items-center rounded-lg text-text-muted hover:text-text-primary cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
          <kbd dir="ltr" className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md border border-border-default bg-bg-surface text-[10px] font-mono text-text-muted shrink-0">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[55dvh] overflow-y-auto space-y-3 pe-0.5">
          {allEntries.length === 0 ? (
            <p className="py-10 text-center text-sm text-text-muted">
              {ar ? 'لا توجد نتائج مطابقة' : 'No matching commands'}
            </p>
          ) : (
            groupsOrder.map((group) => {
              const items = allEntries.filter((e) => e.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="space-y-1">
                  <div className="px-2 text-[11px] font-bold text-text-muted">
                    {groupLabels[group]}
                  </div>
                  {items.map((item) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const Icon = item.icon;
                    const active = idx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-cmd-idx={idx}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.onSelect}
                        className={`w-full min-h-11 px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                          active
                            ? 'bg-space-soft text-space-text border border-space-border'
                            : 'text-text-primary hover:bg-bg-subtle border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="size-4 shrink-0 opacity-85" />
                          <span className="min-w-0">
                            <span className="block text-sm font-bold truncate">{item.label}</span>
                            {item.subtitle && (
                              <span className="block text-[11px] text-text-muted truncate" dir={item.subtitle.startsWith('/') ? 'ltr' : undefined}>
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {item.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-bg-surface border border-border-default text-text-secondary">
                              {item.badge}
                            </span>
                          )}
                          {item.kbd && (
                            <span dir="ltr" className="hidden sm:inline-flex items-center gap-1">
                              {item.kbd.map((k) => (
                                <kbd
                                  key={k}
                                  className="min-w-5 h-5 px-1.5 rounded border border-border-default bg-bg-surface text-[10px] font-mono font-bold text-text-muted inline-flex items-center justify-center"
                                >
                                  {k}
                                </kbd>
                              ))}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
