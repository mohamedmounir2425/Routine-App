import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import type { WorshipSmartNudge } from '../data/worshipCompanionStore';

interface WorshipSmartNudgeBannerProps {
  nudges: WorshipSmartNudge[];
  isDemoMode?: boolean;
  onExitDemoMode?: () => void;
  onExecuteNudge: (nudge: WorshipSmartNudge) => void;
}

export const WorshipSmartNudgeBanner: React.FC<WorshipSmartNudgeBannerProps> = ({
  nudges,
  isDemoMode = false,
  onExitDemoMode,
  onExecuteNudge,
}) => {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const visible = nudges.filter((n) => isDemoMode || !dismissedIds.has(n.id));
  if (visible.length === 0) return null;

  const safeIdx = activeIndex % visible.length;
  const current = visible[safeIdx];

  const handlePrev = () => setActiveIndex((i) => (i - 1 + visible.length) % visible.length);
  const handleNext = () => setActiveIndex((i) => (i + 1) % visible.length);

  const renderCategoryIcon = (cat: WorshipSmartNudge['category']) => {
    switch (cat) {
      case 'halaqah':
      case 'stale_surah':
        return <Sparkles size={15} strokeWidth={1.75} />;
      case 'quran_tilawah':
        return <BookOpen size={15} strokeWidth={1.75} />;
      case 'learning':
        return <GraduationCap size={15} strokeWidth={1.75} />;
    }
  };

  return (
    <section
      aria-label="التنبيهات الذكية للمتابعة"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || visible.length <= 1) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const dx = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) > 40) {
          if (dx > 0) handleNext();
          else handlePrev();
        }
      }}
      className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-4.5 space-y-3 transition-all"
      style={{
        borderColor: current.urgency === 'high' ? 'var(--w-gold)' : 'var(--w-gold-border)',
        background: isDemoMode
          ? 'linear-gradient(135deg, var(--w-gold-soft) 0%, var(--w-surface) 85%)'
          : 'var(--w-surface)',
      }}
    >
      {/* Demo Mode Ribbon */}
      {isDemoMode && (
        <div
          className="flex items-center justify-between gap-2 pb-2 border-b text-[11px] font-bold"
          style={{ borderColor: 'var(--w-gold-border)', color: 'var(--w-gold-ink)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <BellRing size={13} strokeWidth={1.75} />
            <span>وضع معاينة التنبيهات الذكية — اسحب أو قلّب لرؤية الحالات الـ {visible.length}</span>
          </span>
          {onExitDemoMode && (
            <button
              type="button"
              onClick={onExitDemoMode}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text)',
              }}
            >
              <X size={12} strokeWidth={1.75} />
              <span>إنهاء المعاينة</span>
            </button>
          )}
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
              style={{
                background: 'var(--w-gold-soft)',
                border: '1px solid var(--w-gold-border)',
                color: 'var(--w-gold-ink)',
              }}
            >
              {current.urgency === 'high' ? (
                <AlertCircle size={12} strokeWidth={1.75} />
              ) : (
                renderCategoryIcon(current.category)
              )}
              <span>{current.badge}</span>
            </span>

            {visible.length > 1 && (
              <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--w-text-muted)' }}>
                {safeIdx + 1} / {visible.length}
              </span>
            )}
          </div>

          <h3 className="text-sm sm:text-[15px] font-black m-0 leading-snug" style={{ color: 'var(--w-text)' }}>
            {current.title}
          </h3>
          <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--w-text-secondary)' }}>
            {current.subtitle}
          </p>
        </div>

        {visible.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text-secondary)',
              }}
              aria-label="التنبيه السابق"
            >
              <ChevronRight size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text-secondary)',
              }}
              aria-label="التنبيه التالي"
            >
              <ChevronLeft size={15} strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onExecuteNudge(current)}
            className="worship-btn-primary h-9 px-4 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
          >
            <Play size={13} strokeWidth={1.75} />
            <span>{current.ctaLabel}</span>
          </button>

          {!isDemoMode && (
            <button
              type="button"
              onClick={() =>
                setDismissedIds((prev) => {
                  const next = new Set(prev);
                  next.add(current.id);
                  return next;
                })
              }
              className="h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text-secondary)',
              }}
            >
              تذكيري لاحقاً
            </button>
          )}
        </div>

        {/* Dots indicator for swipe */}
        {visible.length > 1 && (
          <div className="flex items-center gap-1">
            {visible.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`تنبيه ${idx + 1}`}
                className="h-1.5 rounded-full transition-all cursor-pointer"
                style={{
                  width: idx === safeIdx ? 16 : 6,
                  background: idx === safeIdx ? 'var(--w-gold)' : 'var(--w-border-strong)',
                }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
