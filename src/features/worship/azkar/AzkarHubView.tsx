import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Dhikr, AzkarCategoryKey, AzkarLog } from '../types';
import { 
  ALL_DHIKR, 
  MORNING_DHIKR, 
  EVENING_DHIKR, 
  getAzkarByCategory, 
  getCategoryTitle, 
  searchAzkar 
} from './utils';
import { AzkarCard } from './components/AzkarCard';
import { AzkarPlayer } from './components/AzkarPlayer';
import { 
  saveAzkarLog, 
  getTodayAzkarLogs, 
  getAzkarStreak, 
  isAzkarCategoryCompletedToday 
} from '../../../db/worshipQueries';
import { 
  Search, 
  CheckCircle2, 
  Play, 
  Flame, 
  Clock, 
  RotateCcw,
  ChevronDown
} from 'lucide-react';

const CATEGORIES: { key: AzkarCategoryKey; label: string; icon: string }[] = [
  { key: 'all', label: 'الكل', icon: '📖' },
  { key: 'morning', label: 'أذكار الصباح', icon: '🌅' },
  { key: 'evening', label: 'أذكار المساء', icon: '🌙' },
  { key: 'waking', label: 'الاستيقاظ', icon: '☀️' },
  { key: 'sleeping', label: 'النوم', icon: '🛌' },
  { key: 'after_prayer', label: 'بعد الصلاة', icon: '🕌' },
  { key: 'ruqyah', label: 'الرقية الشرعية', icon: '🛡️' },
  { key: 'misc', label: 'أدعية منوعة', icon: '✨' },
];

export const AzkarHubView: React.FC = () => {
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
    refreshStats();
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
      date: new Date().toISOString().split('T')[0],
      categoryKey: activePlayerSession.categoryKey,
      categoryArabic: activePlayerSession.title,
      totalDhikr: activePlayerSession.dhikrs.length,
      completedDhikr: activePlayerSession.dhikrs.length,
      isFullyCompleted: true,
      durationSeconds,
      completedAt: new Date().toISOString(),
    };

    await saveAzkarLog(newLog);
    await refreshStats();
    handleCloseSession();
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Top Banner & Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">📿</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] tracking-tight">
              مجمع الأذكار وحصن المسلم
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-text-muted">
            أذكار الصباح والمساء، الرقية الشرعية، وأدعية اليوم والليلة موثقة وميسرة
          </p>
        </div>

        {/* Quick Stats Badges */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-warning-soft border border-warning-border text-xs font-bold text-warning-text">
            <Flame className="w-4 h-4 fill-current" />
            <span>{streakStats.currentStreak} أيام التزام</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-subtle border border-border-default text-xs font-bold text-text-secondary">
            <CheckCircle2 className="w-4 h-4 text-success-text" />
            <span>{todayLogs.length} جلسات منجزة اليوم</span>
          </div>
        </div>
      </div>

      {/* Morning & Evening Hero Duo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* 🌅 Morning Azkar Hero Card */}
        <div className="worship-card rounded-3xl p-5 sm:p-6 border border-warning-border shadow-[var(--shadow-card)] relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-36 h-36 bg-warning-soft rounded-full blur-2xl pointer-events-none group-hover:scale-125 transition-transform" />

          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-warning-soft border border-warning-border flex items-center justify-center text-2xl shadow-sm shrink-0">
                🌅
              </div>
              <div>
                <h2 className="text-lg font-black text-text-primary font-['Tajawal'] flex items-center gap-2">
                  أذكار الصباح
                </h2>
                <p className="text-xs text-warning-text mt-0.5">تحصين وبداية مباركة ليومك ({MORNING_DHIKR.length} ذكر)</p>
              </div>
            </div>

            {isMorningDone ? (
              <span className="px-2.5 py-1 rounded-xl bg-success-soft border border-success-border text-success-text text-xs font-bold flex items-center gap-1 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>أُنجزت اليوم</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-xl bg-warning-soft border border-warning-border text-warning-text text-xs font-bold shrink-0">
                في انتظارك
              </span>
            )}
          </div>

          <p className="text-xs text-text-secondary leading-relaxed mb-5">
            «أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له...»
          </p>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border-subtle">
            <div className="flex items-center gap-1.5 text-xs text-text-muted">
              <Clock className="w-3.5 h-3.5" />
              <span>الوقت المتوقع: ٧ - ١٠ دقائق</span>
            </div>

            <button
              onClick={() => handleStartSession('morning')}
              className={`min-h-11 py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-sm shrink-0 ${
                isMorningDone
                  ? 'bg-bg-subtle hover:bg-bg-surface-elevated text-text-primary border border-border-default'
                  : 'bg-warning-base hover:opacity-95 text-on-accent hover:scale-[1.02] active:scale-[0.98]'
              }`}
            >
              {isMorningDone ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة القراءة</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>ابدأ أذكار الصباح</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 🌙 Evening Azkar Hero Card */}
        <div className="worship-card rounded-3xl p-5 sm:p-6 border border-info-border shadow-[var(--shadow-card)] relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-36 h-36 bg-info-soft rounded-full blur-2xl pointer-events-none group-hover:scale-125 transition-transform" />

          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-info-soft border border-info-border flex items-center justify-center text-2xl shadow-sm shrink-0">
                🌙
              </div>
              <div>
                <h2 className="text-lg font-black text-text-primary font-['Tajawal'] flex items-center gap-2">
                  أذكار المساء
                </h2>
                <p className="text-xs text-info-text mt-0.5">سكينة وحفظ وأمان لمسائك ({EVENING_DHIKR.length} ذكر)</p>
              </div>
            </div>

            {isEveningDone ? (
              <span className="px-2.5 py-1 rounded-xl bg-success-soft border border-success-border text-success-text text-xs font-bold flex items-center gap-1 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>أُنجزت اليوم</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-xl bg-info-soft border border-info-border text-info-text text-xs font-bold shrink-0">
                في انتظارك
              </span>
            )}
          </div>

          <p className="text-xs text-text-secondary leading-relaxed mb-5">
            «أمسينا وأمسى الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له...»
          </p>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border-subtle">
            <div className="flex items-center gap-1.5 text-xs text-text-muted">
              <Clock className="w-3.5 h-3.5" />
              <span>الوقت المتوقع: ٧ - ١٠ دقائق</span>
            </div>

            <button
              onClick={() => handleStartSession('evening')}
              className={`min-h-11 py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-sm shrink-0 ${
                isEveningDone
                  ? 'bg-bg-subtle hover:bg-bg-surface-elevated text-text-primary border border-border-default'
                  : 'bg-info-base hover:opacity-95 text-on-accent hover:scale-[1.02] active:scale-[0.98]'
              }`}
            >
              {isEveningDone ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة القراءة</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>ابدأ أذكار المساء</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Controls: Search & Category Chips */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-text-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في نصوص الأذكار أو الفضل أو المصدر..."
              className="min-h-11 w-full pr-11 pl-14 py-3 rounded-2xl bg-bg-subtle border border-border-default text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary transition-all font-['Tajawal']"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="min-h-9 absolute left-2 top-1/2 -translate-y-1/2 text-xs text-text-muted hover:text-text-primary px-2.5 py-1 rounded-lg cursor-pointer"
              >
                مسح
              </button>
            )}
          </div>

          {/* Start Filtered Session in Full-screen Player */}
          {filteredDhikrs.length > 0 && selectedCategory !== 'all' && (
            <button
              onClick={() => handleStartSession(selectedCategory, filteredDhikrs)}
              className="min-h-11 px-4 py-3 rounded-2xl bg-space-soft hover:bg-space-soft/80 text-space-text border border-space-border font-bold text-xs flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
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
                onClick={() => setSelectedCategory(cat.key)}
                className={`min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer select-none ${
                  isSelected
                    ? 'bg-space-primary text-space-primary-fg shadow-sm scale-[1.02]'
                    : 'bg-bg-subtle border border-border-default text-text-secondary hover:bg-bg-surface-elevated'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count & Dhikr List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-text-muted px-1">
          <span>
            عرض {Math.min(visibleCount, filteredDhikrs.length)} من إجمالي {filteredDhikrs.length} ذكر
          </span>
          {searchQuery && (
            <span>نتائج البحث عن: «{searchQuery}»</span>
          )}
        </div>

        {filteredDhikrs.length === 0 ? (
          <div className="text-center py-16 worship-card rounded-3xl border border-border-default">
            <span className="text-4xl mb-3 block">🔍</span>
            <h3 className="text-base font-bold text-text-primary mb-1">لم يتم العثور على أذكار تطابق بحثك</h3>
            <p className="text-xs text-text-muted">جرّب البحث بكلمة أخرى أو اختر تصنيفاً مختلفاً</p>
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
          <div className="text-center pt-4">
            <button
              onClick={() => setVisibleCount((prev) => prev + 25)}
              className="min-h-11 px-6 py-3 rounded-2xl worship-card hover:border-space-border text-xs font-bold text-text-primary transition-all cursor-pointer inline-flex items-center gap-2"
            >
              <ChevronDown className="w-4 h-4 text-space-text" />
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
