import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GraduationCap } from '@phosphor-icons/react';
import { Search, X } from 'lucide-react';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { UnifiedLearningHub } from '../../../components/learning/UnifiedLearningHub';

export const PlansLearningView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = (searchParams.get('q') ?? '').trim();
  const urlSpace = (searchParams.get('space') ?? 'all') as 'all' | 'worship' | 'work' | 'personal';
  const [openCreateSignal, setOpenCreateSignal] = useState(0);
  const [openFiltersSignal, setOpenFiltersSignal] = useState(0);

  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    setOpenCreateSignal((n) => n + 1);
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        next.delete('new');
        return next;
      },
      { replace: true }
    );
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const onOpenFilters = () => setOpenFiltersSignal((n) => n + 1);
    window.addEventListener('plans:open-filters', onOpenFilters);
    return () => window.removeEventListener('plans:open-filters', onOpenFilters);
  }, []);

  const handleFilterCountChange = useCallback((count: number) => {
    window.dispatchEvent(new CustomEvent('plans:filter-count', { detail: { count } }));
  }, []);

  const handleSpaceFilterChange = useCallback(
    (nextSpace: 'all' | 'worship' | 'work' | 'personal') => {
      setSearchParams(
        (curr) => {
          const next = new URLSearchParams(curr);
          if (nextSpace !== 'all') next.set('space', nextSpace);
          else next.delete('space');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  return (
    <SpaceShell
      backTo="/spaces"
      icon={
        <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center">
          <GraduationCap className="size-5" weight="duotone" />
        </div>
      }
      title="الدورات والكتب الموحدة"
      subtitle="كل مسارات التعلم في حياتك (إيمانية، مهنية، وشخصية) مرتبطة تلقائياً بخططك ومساحاتك"
    >
      <div className="space-y-4 pb-32 md:pb-20">
        {urlQuery && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-space-border bg-space-soft/60 px-3.5 py-2 text-xs font-bold text-space-text font-['Tajawal']">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Search className="size-3.5 shrink-0" />
              <span className="truncate">نتائج البحث: «{urlQuery}»</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setSearchParams(
                  (curr) => {
                    const next = new URLSearchParams(curr);
                    next.delete('q');
                    return next;
                  },
                  { replace: true }
                )
              }
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] hover:bg-space-soft cursor-pointer shrink-0"
            >
              <X className="size-3.5" />
              <span>مسح</span>
            </button>
          </div>
        )}
        <UnifiedLearningHub
          searchQuery={urlQuery}
          openCreateSignal={openCreateSignal}
          openFiltersSignal={openFiltersSignal}
          onFilterCountChange={handleFilterCountChange}
          hideMobileTopFilters
          externalSpaceFilter={urlSpace}
          onSpaceFilterChange={handleSpaceFilterChange}
        />
      </div>
    </SpaceShell>
  );
};
