import React, { useState, useEffect, useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Dhikr, AzkarCategoryKey, AzkarLog } from '../types';
import {
  ALL_DHIKR,
  AFTER_PRAYER_DHIKR,
  MORNING_DHIKR,
  EVENING_DHIKR,
  getAzkarByCategory,
  getCategoryTitle,
  searchAzkar,
} from './utils';
import { AzkarCard } from './components/AzkarCard';
import { AzkarPlayer } from './components/AzkarPlayer';
import { getLocalDateString } from '../../../utils/dateUtils';
import { useWorshipData } from '../WorshipUIProvider';
import {
  saveAzkarLog,
  getTodayAzkarLogs,
  getAzkarStreak,
  isAzkarCategoryCompletedToday,
} from '../../../db/worshipQueries';
import {
  BookOpen,
  Search,
  CheckCircle2,
  Play,
  Flame,
  Clock,
  RotateCcw,
  ChevronDown,
  Sunrise,
  Moon,
  Sun,
  BedDouble,
  Shield,
  Sparkles,
} from 'lucide-react';
import {
  IslamicArchOrnament,
  IslamicPatternBg,
  MihrabIcon,
} from '../components/WorshipIcons';

const CATEGORIES: { key: AzkarCategoryKey; label: string; icon: ReactNode }[] = [
  { key: 'all', label: 'الكل', icon: <BookOpen size={14} strokeWidth={1.75} /> },
  { key: 'morning', label: 'أذكار الصباح', icon: <Sunrise size={14} strokeWidth={1.75} /> },
  { key: 'evening', label: 'أذكار المساء', icon: <Moon size={14} strokeWidth={1.75} /> },
  { key: 'waking', label: 'الاستيقاظ', icon: <Sun size={14} strokeWidth={1.75} /> },
  { key: 'sleeping', label: 'النوم', icon: <BedDouble size={14} strokeWidth={1.75} /> },
  { key: 'after_prayer', label: 'بعد الصلاة', icon: <MihrabIcon size={14} /> },
  { key: 'ruqyah', label: 'الرقية الشرعية', icon: <Shield size={14} strokeWidth={1.75} /> },
  { key: 'misc', label: 'أدعية منوعة', icon: <Sparkles size={14} strokeWidth={1.75} /> },
];

export const AzkarHubView: React.FC = () => {
  const { refresh: refreshWorshipSnapshot } = useWorshipData();
  const [selectedCategory, setSelectedCategory] = useState<AzkarCategoryKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(25);
  const [todayLogs, setTodayLogs] = useState<AzkarLog[]>([]);
  const [streakStats, setStreakStats] = useState({ currentStreak: 0, totalCompleted: 0 });
  const [isMorningDone, setIsMorningDone] = useState(false);
  const [isEveningDone, setIsEveningDone] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();

  // Active full-screen player session state
  const [activePlayerSession, setActivePlayerSession] = useState<{
    dhikrs: Dhikr[];
    title: string;
    categoryKey: AzkarCategoryKey;
  } | null>(null);

  // Auto-open session if URL contains ?session=...
  useEffect(() => {
    const sessionParam = searchParams.get('session') as AzkarCategoryKey | null;
    if (sessionParam && !activePlayerSession) {
      const dhikrs = getAzkarByCategory(sessionParam);
      if (dhikrs.length > 0) {
        const meta = getCategoryTitle(sessionParam);
        setActivePlayerSession({
          dhikrs,
          title: meta.title,
          categoryKey: sessionParam,
        });
      }
    }
  }, [searchParams]);

  // Load today's logs & streaks
  const refreshStats = async () => {
    try {
      const logs = await getTodayAzkarLogs();
      setTodayLogs(logs);

      const morningDone = await isAzkarCategoryCompletedToday('morning');
      const eveningDone = await isAzkarCategoryCompletedToday('evening');
      setIsMorningDone(morningDone);
      setIsEveningDone(eveningDone);

      const streak = await getAzkarStreak();
      setStreakStats(streak);
    } catch (err) {
      console.error('Failed to load azkar stats:', err);
    }
  };

  useEffect(() => {
    void refreshStats();
  }, []);

  // Filtered Dhikrs
  const filteredDhikrs = useMemo(() => {
    let list: Dhikr[] = [];
    if (selectedCategory === 'all') {
      list = ALL_DHIKR;
    } else {
      list = getAzkarByCategory(selectedCategory);
    }

    if (searchQuery.trim()) {
      return searchAzkar(searchQuery, selectedCategory);
    }

    return list;
  }, [selectedCategory, searchQuery]);

  // Reset pagination on category or search change
  useEffect(() => {
    setVisibleCount(25);
  }, [selectedCategory, searchQuery]);

  // Handler to start full-screen player
  const handleStartSession = (categoryKey: AzkarCategoryKey, customList?: Dhikr[], customTitle?: string) => {
    const dhikrs = customList || getAzkarByCategory(categoryKey);
    const meta = getCategoryTitle(categoryKey);
    const title = customTitle || meta.title;

    if (dhikrs.length === 0) return;

    setSearchParams({ session: categoryKey }, { replace: true });
    setActivePlayerSession({
      dhikrs,
      title,
      categoryKey,
    });
  };

  const handleCloseSession = () => {
    setActivePlayerSession(null);
    setSearchParams({}, { replace: true });
  };

  // Handler when player finishes
  const handlePlayerComplete = async (durationSeconds: number) => {
    if (!activePlayerSession) return;

    const newLog: AzkarLog = {
      id: `azkar_log_${Date.now()}`,
      date: getLocalDateString(),
      categoryKey: activePlayerSession.categoryKey,
      categoryArabic: activePlayerSession.title,
      totalDhikr: activePlayerSession.dhikrs.length,
      completedDhikr: activePlayerSession.dhikrs.length,
      isFullyCompleted: true,
      durationSeconds,
      completedAt: new Date().toISOString(),
    };

    await saveAzkarLog(newLog);
    await Promise.all([refreshStats(), refreshWorshipSnapshot()]);
    handleCloseSession();
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-300">
      {/* Top Banner & Stats */}
      <div
        className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: 'var(--w-border)' }}
      >
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BookOpen size={20} strokeWidth={1.75} style={{ color: 'var(--w-emerald)' }} />
            <h1
              className="text-lg sm:text-xl font-black font-['Tajawal'] tracking-tight m-0"
              style={{ color: 'var(--w-text)' }}
            >
              مجمع الأذكار وحصن المسلم
            </h1>
          </div>
          <p className="text-xs sm:text-sm m-0" style={{ color: 'var(--w-text-muted)' }}>
            أذكار الصباح والمساء، الرقية الشرعية، وأدعية اليوم والليلة موثقة وميسرة
          </p>
        </div>

        {/* Quick Stats Badges */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
            style={{
              background: 'var(--w-gold-soft)',
              border: '1px solid var(--w-gold-border)',
              color: 'var(--w-gold-ink)',
            }}
          >
            <Flame size={14} strokeWidth={1.75} />
            <span>{streakStats.currentStreak} أيام التزام</span>
          </div>

          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
            style={{
              background: 'var(--w-surface)',
              border: '1px solid var(--w-border)',
              color: 'var(--w-text-secondary)',
            }}
          >
            <CheckCircle2 size={14} strokeWidth={1.75} style={{ color: 'var(--w-emerald)' }} />
            <span>{todayLogs.length} جلسات منجزة اليوم</span>
          </div>
        </div>
      </div>

      {/* Morning & Evening Hero Duo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Morning Azkar Hero Card */}
        <div
          className="worship-card rounded-3xl p-5 relative overflow-hidden"
          style={{
            borderColor: isMorningDone ? 'var(--w-gold-border)' : 'rgba(245, 158, 11, 0.28)',
          }}
        >
          <div
            className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-2xl pointer-events-none opacity-25"
            style={{ background: 'linear-gradient(135deg, #f59e0b, #f97316)' }}
          />
          <IslamicPatternBg patternId="azkar-morning-geo" className="opacity-[0.05]" />
          <IslamicArchOrnament className="w-24 h-28 absolute -bottom-4 -left-2 pointer-events-none opacity-[0.1]" />

          <div className="relative z-10 flex items-start justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 52%, #f97316 100%)',
                  color: '#ffffff',
                  boxShadow: '0 6px 16px rgba(245, 158, 11, 0.28)',
                }}
              >
                <Sunrise size={22} strokeWidth={1.9} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black m-0" style={{ color: 'var(--w-text)' }}>
                  أذكار الصباح
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
                  تحصين وبداية مباركة ليومك ({MORNING_DHIKR.length} ذكر)
                </p>
              </div>
            </div>

            {isMorningDone ? (
              <span
                className="px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0"
                style={{
                  background: 'var(--w-gold-soft)',
                  border: '1px solid var(--w-gold-border)',
                  color: 'var(--w-gold-ink)',
                }}
              >
                <CheckCircle2 size={13} strokeWidth={1.75} />
                <span>أُنجزت</span>
              </span>
            ) : (
              <span
                className="px-2.5 py-1 rounded-xl text-xs font-bold shrink-0"
                style={{
                  background: 'var(--w-surface-inset)',
                  border: '1px solid var(--w-border)',
                  color: 'var(--w-text-secondary)',
                }}
              >
                في انتظارك
              </span>
            )}
          </div>

          <p
            className="relative z-10 text-xs leading-relaxed mb-4"
            style={{ color: 'var(--w-text-secondary)' }}
          >
            «أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له...»
          </p>

          <div
            className="relative z-10 flex items-center justify-between gap-3 pt-3 border-t"
            style={{ borderColor: 'var(--w-border)' }}
          >
            <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--w-text-muted)' }}>
              <Clock size={13} strokeWidth={1.75} />
              <span>٧ - ١٠ دقائق</span>
            </div>

            <button
              type="button"
              onClick={() => handleStartSession('morning')}
              className={`py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer active:scale-[0.98] ${
                isMorningDone ? '' : 'worship-btn-primary'
              }`}
              style={
                isMorningDone
                  ? {
                      background: 'var(--w-surface-inset)',
                      border: '1px solid var(--w-border-strong)',
                      color: 'var(--w-text)',
                    }
                  : undefined
              }
            >
              {isMorningDone ? (
                <>
                  <RotateCcw size={13} strokeWidth={1.75} />
                  <span>إعادة القراءة</span>
                </>
              ) : (
                <>
                  <Play size={13} strokeWidth={1.75} />
                  <span>ابدأ أذكار الصباح</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Evening Azkar Hero Card */}
        <div
          className="worship-card rounded-3xl p-5 relative overflow-hidden"
          style={{
            borderColor: isEveningDone ? 'var(--w-gold-border)' : 'rgba(99, 102, 241, 0.28)',
          }}
        >
          <div
            className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-2xl pointer-events-none opacity-25"
            style={{ background: 'linear-gradient(135deg, #4f46e5, #8b5cf6)' }}
          />
          <IslamicPatternBg patternId="azkar-evening-geo" className="opacity-[0.05]" />
          <IslamicArchOrnament className="w-24 h-28 absolute -bottom-4 -left-2 pointer-events-none opacity-[0.1]" />

          <div className="relative z-10 flex items-start justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 52%, #8b5cf6 100%)',
                  color: '#ffffff',
                  boxShadow: '0 6px 16px rgba(99, 102, 241, 0.28)',
                }}
              >
                <Moon size={22} strokeWidth={1.9} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black m-0" style={{ color: 'var(--w-text)' }}>
                  أذكار المساء
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
                  سكينة وحفظ وأمان لمسائك ({EVENING_DHIKR.length} ذكر)
                </p>
              </div>
            </div>

            {isEveningDone ? (
              <span
                className="px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0"
                style={{
                  background: 'var(--w-gold-soft)',
                  border: '1px solid var(--w-gold-border)',
                  color: 'var(--w-gold-ink)',
                }}
              >
                <CheckCircle2 size={13} strokeWidth={1.75} />
                <span>أُنجزت</span>
              </span>
            ) : (
              <span
                className="px-2.5 py-1 rounded-xl text-xs font-bold shrink-0"
                style={{
                  background: 'var(--w-surface-inset)',
                  border: '1px solid var(--w-border)',
                  color: 'var(--w-text-secondary)',
                }}
              >
                في انتظارك
              </span>
            )}
          </div>

          <p
            className="relative z-10 text-xs leading-relaxed mb-4"
            style={{ color: 'var(--w-text-secondary)' }}
          >
            «أمسينا وأمسى الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له...»
          </p>

          <div
            className="relative z-10 flex items-center justify-between gap-3 pt-3 border-t"
            style={{ borderColor: 'var(--w-border)' }}
          >
            <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--w-text-muted)' }}>
              <Clock size={13} strokeWidth={1.75} />
              <span>٧ - ١٠ دقائق</span>
            </div>

            <button
              type="button"
              onClick={() => handleStartSession('evening')}
              className={`py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer active:scale-[0.98] ${
                isEveningDone ? '' : 'worship-btn-primary'
              }`}
              style={
                isEveningDone
                  ? {
                      background: 'var(--w-surface-inset)',
                      border: '1px solid var(--w-border-strong)',
                      color: 'var(--w-text)',
                    }
                  : undefined
              }
            >
              {isEveningDone ? (
                <>
                  <RotateCcw size={13} strokeWidth={1.75} />
                  <span>إعادة القراءة</span>
                </>
              ) : (
                <>
                  <Play size={13} strokeWidth={1.75} />
                  <span>ابدأ أذكار المساء</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* After-Prayer Azkar Quick Counter Card */}
      <div
        className="worship-card rounded-3xl p-4 sm:p-5 relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        style={{ borderColor: 'rgba(16, 185, 129, 0.28)' }}
      >
        <div
          className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-2xl pointer-events-none opacity-20"
          style={{ background: 'linear-gradient(135deg, #10b981, #0d9488)' }}
        />
        <IslamicPatternBg patternId="azkar-prayer-geo" className="opacity-[0.045]" />
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 52%, #0d9488 100%)',
              color: '#ffffff',
              boxShadow: '0 6px 16px rgba(16, 185, 129, 0.26)',
            }}
          >
            <MihrabIcon size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
              أذكار بعد السلام من الصلاة
            </h2>
            <p className="text-xs m-0 mt-0.5 truncate" style={{ color: 'var(--w-text-muted)' }}>
              الاستغفار، آية الكرسي، والتسبيح (33 / 33 / 33) بعداد متكامل ({AFTER_PRAYER_DHIKR.length} ذكر)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleStartSession('after_prayer')}
          className="relative z-10 worship-btn-primary py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] shrink-0"
        >
          <Play size={13} strokeWidth={1.75} />
          <span>ابدأ أذكار الصلاة</span>
        </button>
      </div>

      {/* Interactive Controls: Search & Category Chips */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search
              size={16}
              strokeWidth={1.75}
              className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--w-text-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في نصوص الأذكار أو الفضل أو المصدر..."
              className="w-full pr-11 pl-4 py-2.5 rounded-2xl text-sm focus:outline-none transition-all font-['Tajawal']"
              style={{
                background: 'var(--w-surface)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs px-2 py-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--w-text-muted)' }}
              >
                مسح
              </button>
            )}
          </div>

          {/* Start Filtered Session in Full-screen Player */}
          {filteredDhikrs.length > 0 && selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => handleStartSession(selectedCategory, filteredDhikrs)}
              className="worship-btn-primary px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer"
            >
              <Play size={14} strokeWidth={1.75} />
              <span>تلاوة كامل هذه المجموعة ({filteredDhikrs.length})</span>
            </button>
          )}
        </div>

        {/* Category Pills Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer select-none ${
                  isSelected ? 'worship-btn-primary' : ''
                }`}
                style={
                  isSelected
                    ? undefined
                    : {
                        background: 'var(--w-surface)',
                        border: '1px solid var(--w-border)',
                        color: 'var(--w-text-secondary)',
                      }
                }
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count & Dhikr List */}
      <div className="space-y-4">
        <div
          className="flex items-center justify-between text-xs px-1"
          style={{ color: 'var(--w-text-muted)' }}
        >
          <span>
            عرض {Math.min(visibleCount, filteredDhikrs.length)} من إجمالي {filteredDhikrs.length} ذكر
          </span>
          {searchQuery && <span>نتائج البحث عن: «{searchQuery}»</span>}
        </div>

        {filteredDhikrs.length === 0 ? (
          <div className="text-center py-14 worship-card rounded-3xl">
            <Search
              size={28}
              strokeWidth={1.75}
              className="mx-auto mb-3"
              style={{ color: 'var(--w-text-muted)' }}
            />
            <h3 className="text-base font-bold mb-1" style={{ color: 'var(--w-text)' }}>
              لم يتم العثور على أذكار تطابق بحثك
            </h3>
            <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
              جرّب البحث بكلمة أخرى أو اختر تصنيفاً مختلفاً
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredDhikrs.slice(0, visibleCount).map((dhikr) => (
              <AzkarCard
                key={dhikr.id}
                dhikr={dhikr}
                onStartSingle={(d) => handleStartSession(d.categoryKey, [d], d.categoryArabic)}
              />
            ))}
          </div>
        )}

        {/* Load More Button */}
        {visibleCount < filteredDhikrs.length && (
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 25)}
              className="px-6 py-2.5 rounded-2xl worship-card text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-2"
              style={{ color: 'var(--w-text)' }}
            >
              <ChevronDown size={15} strokeWidth={1.75} style={{ color: 'var(--w-emerald)' }} />
              <span>عرض المزيد من الأذكار ({filteredDhikrs.length - visibleCount} متبقية)</span>
            </button>
          </div>
        )}
      </div>

      {/* Full-Screen Azkar Player Modal */}
      {activePlayerSession && (
        <AzkarPlayer
          dhikrList={activePlayerSession.dhikrs}
          title={activePlayerSession.title}
          categoryKey={activePlayerSession.categoryKey}
          onClose={handleCloseSession}
          onComplete={handlePlayerComplete}
        />
      )}
    </div>
  );
};
