import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LIFE_SPACES_CONFIG } from "../../config/spacesConfig";
import { getSpaceLogoUrl, isPwaSpaceId } from "../../config/pwaSpaces";
import { type TranslationDictionary, useTranslation } from "../../i18n";
import { motion } from "framer-motion";
import {
  Compass,
  BookOpen,
  CircleDot,
  Clock,
  BookMarked,
  Activity,
  Dumbbell,
  Calendar,
  BarChart2,
  CheckSquare,
  Timer,
  ListChecks,
  Target,
  Milestone,
  ArrowRight,
  FolderKanban,
  Wrench,
  GraduationCap,
  Wallet,
  CalendarCheck,
  PiggyBank,
  PieChart,
  Anchor,
  Layers,
} from "lucide-react";

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  Compass,
  BookOpen,
  CircleDot,
  Clock,
  BookMarked,
  Activity,
  Dumbbell,
  Calendar,
  BarChart2,
  CheckSquare,
  Timer,
  ListChecks,
  Target,
  Milestone,
  FolderKanban,
  Wrench,
  GraduationCap,
  Wallet,
  CalendarCheck,
  PiggyBank,
  PieChart,
  Anchor,
  Layers,
};

export const SpaceContextBar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const currentPath = location.pathname;

  const isAzkarSessionActive = useCallback(() => {
    if (!currentPath.startsWith('/worship/azkar')) {
      return false;
    }
    return (
      (typeof document !== 'undefined' && document.body.classList.contains('azkar-session-active')) ||
      location.search.includes('session')
    );
  }, [currentPath, location.search]);

  const [sessionActive, setSessionActive] = useState(isAzkarSessionActive);

  useEffect(() => {
    if (!currentPath.startsWith('/worship/azkar') && typeof document !== 'undefined') {
      document.body.classList.remove('azkar-session-active');
    }

    setSessionActive(isAzkarSessionActive());

    const handleSessionChange = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean }>).detail;
      if (!currentPath.startsWith('/worship/azkar')) {
        setSessionActive(false);
        return;
      }
      if (detail?.active !== undefined) {
        setSessionActive(detail.active);
      } else {
        setSessionActive(isAzkarSessionActive());
      }
    };

    window.addEventListener('azkar-session-change', handleSessionChange);
    return () => {
      window.removeEventListener('azkar-session-change', handleSessionChange);
    };
  }, [currentPath, location.search, isAzkarSessionActive]);

  const activeSpace = LIFE_SPACES_CONFIG.find(
    (space) =>
      currentPath === space.route ||
      currentPath.startsWith(`${space.route}/`)
  );

  // Auto-scroll the active tab into view on mobile
  const activeTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const btn = activeTabRef.current;
    if (!btn) return;

    const raf = requestAnimationFrame(() => {
      try {
        btn.scrollIntoView({
          behavior: 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      } catch {
        btn.scrollIntoView();
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [currentPath, activeSpace?.id]);

  if (!activeSpace || activeSpace.id === 'home' || activeSpace.id === 'worship' || activeSpace.id === 'marsa' || sessionActive || isAzkarSessionActive()) {
    return null;
  }

  return (
    <div className={`w-full border-b border-border-default bg-bg-surface/85 backdrop-blur-md sticky top-14 sm:top-16 z-[var(--z-sticky)] transition-all ${activeSpace.id === 'plans' || activeSpace.id === 'finance' ? 'hidden md:block' : ''}`}>
      <div className={`mx-auto py-2 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar ${activeSpace.id === 'work' ? 'max-w-[1800px] px-2 sm:px-4' : 'max-w-7xl px-4 sm:px-6 lg:px-8'}`}>
        {/* Space Title & Return Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => navigate("/spaces")}
            title="العودة لجميع المساحات"
            className="min-h-11 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-secondary hover:text-text-primary transition-all group cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span className="font-bold hidden sm:inline">المساحات</span>
          </button>

          <div className="min-h-11 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text">
            {isPwaSpaceId(activeSpace.id) ? (
              <img
                src={getSpaceLogoUrl(activeSpace.id)}
                alt=""
                className="w-5 h-5 object-contain shrink-0"
              />
            ) : (
              <span className="text-base leading-none shrink-0" aria-hidden="true">
                {activeSpace.icon}
              </span>
            )}
            <span className="hidden md:inline font-['Tajawal']">
              {t(activeSpace.titleKey as keyof TranslationDictionary)}
            </span>
          </div>
        </div>

        {/* Sub-Nav Items */}
        <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto snap-x no-scrollbar py-0.5">
          {activeSpace.navigation.map((item) => {
            const IconComponent = ICON_MAP[item.iconName] || Compass;
            const isExactActive = currentPath === item.path;
            const isChildActive =
              item.path !== activeSpace.route &&
              currentPath.startsWith(item.path);
            const isWorkWorkspaceAlias =
              item.id === 'work-workspace' &&
              (currentPath.startsWith('/work/tasks') ||
                currentPath.startsWith('/work/board') ||
                currentPath.startsWith('/work/calendar') ||
                currentPath.startsWith('/work/gantt'));
            const isActive = isExactActive || isChildActive || isWorkWorkspaceAlias;

            return (
              <button
                key={item.id}
                ref={isActive ? activeTabRef : undefined}
                onClick={() => navigate(item.path)}
                className={`relative snap-start min-h-11 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs transition-all shrink-0 cursor-pointer select-none border ${
                  isActive
                    ? "text-space-text border-space-border shadow-sm font-bold"
                    : "text-text-muted hover:text-text-primary hover:bg-bg-subtle border-transparent font-medium"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={`space-context-active-${activeSpace.id}`}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-space-soft -z-10"
                  />
                )}
                <IconComponent
                  className={`w-3.5 h-3.5 ${
                    isActive ? "text-space-text" : "text-text-muted"
                  }`}
                />
                <span>{t(item.labelKey as keyof TranslationDictionary)}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
