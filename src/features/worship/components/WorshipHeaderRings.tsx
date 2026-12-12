import React from 'react';
import { Clock, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import type { WorshipSeason } from '../types';
import type { WorshipThreeRingsResult } from '../data/worshipCalc';
import type { NextPrayerInfo } from '../prayers/prayerTimesEngine';

interface WorshipHeaderRingsProps {
  rings: WorshipThreeRingsResult;
  streakDays: number;
  seasons: WorshipSeason[];
  activeSeason: WorshipSeason | null;
  nextPrayer: NextPrayerInfo | null;
  onSelectSeason: (seasonId: string | null) => void;
  onOpenPrayers: () => void;
}

const SEASON_SUBTITLES: Record<string, string> = {
  normal: 'الوضع اليومي الهادئ: أورادك الأساسية فقط بدون أي زحمة بصرية',
  rajab: 'موسم رجب: التمهيد الهادئ وبناء العادات الصالحة قبل شعبان ورمضان',
  shaban: 'موسم شعبان: رفع الهمة بصيام النوافل وزيادة ورد التلاوة',
  ramadan: 'شهر رمضان المبارك: جدول الصيام، التراويح، الصدقة اليومية، وختمة الشهر',
  dhul_hijjah: 'عشر ذي الحجة: مضاعفة الذكر والتكبير والصيام والأعمال الصالحة',
  custom: 'موسم إيماني مخصص لرفع الالتزام والتركيز',
};

export const WorshipHeaderRings: React.FC<WorshipHeaderRingsProps> = ({
  rings,
  streakDays,
  seasons,
  activeSeason,
  nextPrayer,
  onSelectSeason,
  onOpenPrayers,
}) => {
  const outerC = 2 * Math.PI * 36; // 226.2
  const midC = 2 * Math.PI * 27; // 169.6
  const innerC = 2 * Math.PI * 18; // 113.1

  const seasonKey = activeSeason?.seasonType ?? 'normal';
  const subtitle = SEASON_SUBTITLES[seasonKey] ?? SEASON_SUBTITLES.custom;

  return (
    <div className="space-y-3.5">
      {/* Top Bar: Title + Season Switcher + Next Prayer Pill */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xl" aria-hidden="true">🕌</span>
            <h1 className="text-lg sm:text-xl font-black font-['Tajawal'] tracking-tight" style={{ color: 'var(--w-text)' }}>
              مساحة العبادة
            </h1>
            {activeSeason && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                style={{
                  background: 'var(--w-gold-soft)',
                  border: '1px solid var(--w-gold-border)',
                  color: 'var(--w-gold-ink)',
                }}
              >
                <Sparkles className="w-3 h-3" />
                <span>{activeSeason.name}</span>
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--w-text-muted)' }}>
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {nextPrayer && (
            <button
              onClick={onOpenPrayers}
              className="min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                background: 'var(--w-emerald-soft)',
                border: '1px solid var(--w-emerald-border)',
                color: 'var(--w-emerald-ink)',
              }}
              title="فتح سجل الصلوات والمواقيت"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{nextPrayer.name}</span>
              <span className="font-mono opacity-90">
                {nextPrayer.diffMinutes > 0
                  ? nextPrayer.diffHours > 0
                    ? `(${nextPrayer.diffHours}س ${nextPrayer.diffMinutes % 60}د)`
                    : `(${nextPrayer.diffMinutes}د)`
                  : '(الآن)'}
              </span>
            </button>
          )}

          <select
            aria-label="اختيار الموسم الإيماني"
            value={activeSeason?.id ?? 'normal'}
            onChange={(e) => onSelectSeason(e.target.value === 'normal' ? null : e.target.value)}
            className="min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold cursor-pointer focus:outline-none"
            style={{
              background: 'var(--w-surface-inset)',
              border: '1px solid var(--w-border-strong)',
              color: 'var(--w-text)',
            }}
          >
            <option value="normal">☀️ الأيام العادية</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.seasonType === 'ramadan' ? '✨ ' : '🌙 '}
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3 Daily Rings + Protected Streak */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {/* Apple-style 3 Concentric Rings */}
          <div className="relative w-[88px] h-[88px] flex items-center justify-center shrink-0">
            <svg className="w-[88px] h-[88px] -rotate-90" viewBox="0 0 88 88" aria-label={`إنجاز اليوم ${rings.overallPct}%`}>
              {/* Outer: Prayers & Wirds */}
              <circle cx="44" cy="44" r="36" fill="none" stroke="var(--w-ring-track)" strokeWidth="6" />
              <circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke="var(--w-emerald)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={outerC}
                strokeDashoffset={outerC * (1 - rings.wirdAndPrayerPct / 100)}
                className="transition-all duration-500"
              />
              {/* Middle: Quran */}
              <circle cx="44" cy="44" r="27" fill="none" stroke="var(--w-ring-track)" strokeWidth="6" />
              <circle
                cx="44"
                cy="44"
                r="27"
                fill="none"
                stroke="var(--w-gold)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={midC}
                strokeDashoffset={midC * (1 - rings.quranPct / 100)}
                className="transition-all duration-500"
              />
              {/* Inner: Learning & Charity */}
              <circle cx="44" cy="44" r="18" fill="none" stroke="var(--w-ring-track)" strokeWidth="6" />
              <circle
                cx="44"
                cy="44"
                r="18"
                fill="none"
                stroke="var(--w-indigo)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={innerC}
                strokeDashoffset={innerC * (1 - rings.learningAndCharityPct / 100)}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute text-xs font-black font-mono" style={{ color: 'var(--w-text)' }}>
              {rings.overallPct}%
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--w-emerald)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                الصلاة والأوراد:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.prayersDone}/5 صلوات · {rings.wirdsDone}/{rings.wirdsTotal} أوراد
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--w-gold)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                القرآن الكريم:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.quranPagesToday}/{rings.quranTargetToday} ص
                  {rings.hasRevisionOrHifzToday ? ' · حفظ/مراجعة ✓' : ''}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--w-indigo)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                العلم والخير:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.learningLoggedToday ? 'علم ✓' : 'علم ○'} · {rings.charityDoneToday ? 'صدقة ✓' : 'صدقة ○'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Protected Streak Pill */}
        <div
          className="worship-inset rounded-2xl px-4 py-3 flex items-center gap-3 shrink-0"
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{
              background: 'var(--w-gold-soft)',
              border: '1px solid var(--w-gold-border)',
              color: 'var(--w-gold)',
            }}
          >
            <Flame className="w-5 h-5 fill-current" />
          </div>
          <div className="text-xs">
            <div className="font-black text-sm font-['Tajawal']" style={{ color: 'var(--w-text)' }}>
              {streakDays} {streakDays === 1 ? 'يوم' : 'أيام'} استمرارية
            </div>
            <div className="flex items-center gap-1 mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--w-emerald)' }} />
              <span>
                {rings.protectedByMinTarget
                  ? 'محمية اليوم بالحد الأدنى'
                  : 'محمية بنظام الحد الأدنى لليوم المزدحم'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
