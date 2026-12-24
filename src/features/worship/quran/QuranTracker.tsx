import { workspaceStorage } from '../../../db/workspaceScope';
import React, { useState, useEffect } from 'react';
import { Bookmark, Plus, Minus, Award } from 'lucide-react';
import confetti from 'canvas-confetti';
import { getTodayDateString } from '../../../db/worshipQueries';

export const QuranTracker: React.FC = () => {
  const today = getTodayDateString();
  const storageKey = `routine_quran_${today}`;

  const [pagesReadToday, setPagesReadToday] = useState<number>(() => {
    const saved = workspaceStorage.getItem(storageKey);
    return saved ? parseInt(saved, 10) : 0;
  });

  const [targetPages] = useState<number>(() => {
    const saved = workspaceStorage.getItem('routine_quran_target');
    return saved ? parseInt(saved, 10) : 10;
  });

  const [currentSurah, setCurrentSurah] = useState<string>(() => {
    return workspaceStorage.getItem('routine_quran_bookmark_surah') || 'سورة البقرة';
  });

  const [currentPage, setCurrentPage] = useState<number>(() => {
    const saved = workspaceStorage.getItem('routine_quran_bookmark_page');
    return saved ? parseInt(saved, 10) : 1;
  });

  useEffect(() => {
    workspaceStorage.setItem(storageKey, pagesReadToday.toString());
  }, [pagesReadToday, storageKey]);

  useEffect(() => {
    workspaceStorage.setItem('routine_quran_target', targetPages.toString());
  }, [targetPages]);

  useEffect(() => {
    workspaceStorage.setItem('routine_quran_bookmark_surah', currentSurah);
    workspaceStorage.setItem('routine_quran_bookmark_page', currentPage.toString());
  }, [currentSurah, currentPage]);

  const handleAddPage = (amount: number = 1) => {
    const next = Math.max(0, pagesReadToday + amount);
    setPagesReadToday(next);
    setCurrentPage((p) => Math.min(604, p + amount));

    if (next >= targetPages && pagesReadToday < targetPages) {
      try {
        confetti({
          particleCount: 60,
          spread: 60,
          origin: { y: 0.7 },
        });
      } catch {}
    }
  };

  const isGoalAchieved = pagesReadToday >= targetPages && targetPages > 0;
  const progressPercent = targetPages > 0 ? Math.min(100, Math.round((pagesReadToday / targetPages) * 100)) : 0;

  return (
    <div className="max-w-xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">📖</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal']">
              الورد القرآني اليومي
            </h1>
          </div>
          <p className="text-xs text-text-muted">
            «خيركم من تعلم القرآن وعلمه» - ثبّت وردك اليومي من كتاب الله
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            <span>{isGoalAchieved ? 'أُنجز الورد اليوم ✓' : `${pagesReadToday} / ${targetPages} صفحات`}</span>
          </div>
        </div>
      </div>

      {/* Goal Progress Card */}
      <div className="worship-card rounded-3xl p-6 border border-space-border shadow-[var(--shadow-card)] space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-space-soft border border-space-border flex items-center justify-center text-2xl shrink-0">
              📗
            </div>
            <div>
              <h2 className="text-base font-black text-text-primary font-['Tajawal']">إنجاز ورد اليوم</h2>
              <p className="text-xs text-text-muted">الهدف اليومي: {targetPages} صفحات (نصف جزء تقريباً)</p>
            </div>
          </div>

          <div className="text-left">
            <span className="text-2xl font-black text-space-text font-mono">{progressPercent}%</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-3 w-full rounded-full bg-bg-subtle overflow-hidden p-0.5 border border-border-default">
          <div
            className="h-full rounded-full bg-space-primary transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Counter Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-text-muted">الصفحات المقروءة اليوم:</span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleAddPage(-1)}
              disabled={pagesReadToday <= 0}
              className="min-w-11 min-h-11 rounded-xl bg-bg-subtle border border-border-default flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>

            <span className="w-12 text-center font-black text-lg text-text-primary font-mono">
              {pagesReadToday}
            </span>

            <button
              onClick={() => handleAddPage(1)}
              className="min-w-11 min-h-11 rounded-xl bg-space-soft hover:bg-space-primary hover:text-space-primary-fg text-space-text border border-space-border flex items-center justify-center cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
            </button>

            <button
              onClick={() => handleAddPage(5)}
              className="min-h-11 px-3 py-2 rounded-xl bg-space-soft hover:bg-space-soft/80 text-space-text text-xs font-bold border border-space-border transition-all cursor-pointer"
            >
              +٥ صفحات
            </button>
          </div>
        </div>
      </div>

      {/* Bookmark Card */}
      <div className="worship-card rounded-3xl p-5 sm:p-6 border border-border-default space-y-4">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-warning-text" />
          <h3 className="text-sm font-black text-text-primary font-['Tajawal']">علامة الوقف والمتابعة (الفاصل)</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-text-muted block mb-1.5">السورة الحالية:</label>
            <input
              type="text"
              value={currentSurah}
              onChange={(e) => setCurrentSurah(e.target.value)}
              className="min-h-11 w-full px-3.5 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-xs font-bold text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>

          <div>
            <label className="text-xs text-text-muted block mb-1.5">رقم الصفحة (المصحف الشريف):</label>
            <input
              type="number"
              min="1"
              max="604"
              value={currentPage}
              onChange={(e) => setCurrentPage(parseInt(e.target.value, 10) || 1)}
              className="min-h-11 w-full px-3.5 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-xs font-bold text-text-primary focus:outline-none focus:border-space-primary font-mono"
            />
          </div>
        </div>

        <p className="text-[11px] text-text-muted text-center pt-2">
          تُحفظ علامة التوقف تلقائياً لتستأنف قراءتك غداً من نفس الموضع
        </p>
      </div>
    </div>
  );
};
