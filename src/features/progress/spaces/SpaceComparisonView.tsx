import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  ArrowUpRight,
  Activity
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressNavTabs } from '../components/ProgressNavTabs';
import { GlobalProgressSnapshot } from '../progressTypes';
import { getGlobalProgressSnapshot } from '../progressAggregator';

export const SpaceComparisonView: React.FC = () => {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<GlobalProgressSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await getGlobalProgressSnapshot();
        setSnapshot(data);
      } catch (err) {
        console.error('Failed to load spaces comparison:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || !snapshot) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 w-full text-right font-['Tajawal'] pb-20">
        <div className="flex flex-col gap-1 pb-3 border-b border-border-subtle">
          <h1 className="text-2xl font-black text-text-primary">توزيع النشاط</h1>
          <p className="text-xs text-text-muted">مقارنة وتوزيع الجهد عبر المسارات الحياتية</p>
        </div>
        <ProgressNavTabs />
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <div className="w-8 h-8 border-4 border-space-soft border-t-space-primary rounded-full animate-spin" />
          <p className="text-xs text-text-muted">جاري احتساب توزيع النشاط...</p>
        </div>
      </div>
    );
  }

  const { spaces } = snapshot;

  const SPACES_DATA = [
    {
      id: 'worship',
      label: 'العبادات والروحانيات',
      icon: '🕌',
      score: spaces.worship.score,
      completed: spaces.worship.completedCount,
      total: spaces.worship.totalCount,
      route: '/worship/progress',
      barColor: 'bg-success-base',
      textColor: 'text-success-text',
      description: 'الصلوات الخمس في أوقاتها، أذكار الصباح والمساء، ورد القرآن الكريم والذكر اليومي',
      weight: '30%',
    },
    {
      id: 'health',
      label: 'الصحة والتمارين',
      icon: '🏋️',
      score: spaces.health.score,
      completed: spaces.health.completedCount,
      total: spaces.health.totalCount,
      route: '/health/progress',
      barColor: 'bg-info-base',
      textColor: 'text-info-text',
      description: 'برامج التمارين التأهيلية، فك تيبس الظهر، تمارين القوة والنشاط البدني',
      weight: '25%',
    },
    {
      id: 'work',
      label: 'العمل والإنتاجية',
      icon: '💼',
      score: spaces.work.score,
      completed: spaces.work.completedCount,
      total: spaces.work.totalCount,
      route: '/work/progress',
      barColor: 'bg-space-primary',
      textColor: 'text-space-text',
      description: 'المهام الوظيفية والمهنية، جلسات البومودورو والتركيز العميق، وإنجاز مشاريع العمل',
      weight: '25%',
    },
    {
      id: 'home',
      label: 'المنزل والأسرة',
      icon: '🏠',
      score: spaces.home.score,
      completed: spaces.home.completedCount,
      total: spaces.home.totalCount,
      route: '/home',
      barColor: 'bg-warning-base',
      textColor: 'text-warning-text',
      description: 'الروتينات المنزلية الصباحية والمسائية، المشتريات، الصيانة الوقائية والمشاريع الأسرية',
      weight: '20%',
    },
    {
      id: 'plans',
      label: 'الخطط والأهداف الاستراتيجية',
      icon: '🎯',
      score: snapshot.plans ? Math.round(snapshot.plans.averageProgress) : 0,
      completed: snapshot.plans ? snapshot.plans.completedMilestones : 0,
      total: snapshot.plans ? snapshot.plans.totalMilestones : 0,
      route: '/plans/progress',
      barColor: 'bg-space-primary',
      textColor: 'text-space-text',
      description: 'الخطط الاستراتيجية والأهداف الربع سنوية والمعالم الكبرى للمشاريع',
      weight: '—',
    },
  ];

  const totalActivities = SPACES_DATA.reduce((sum, s) => sum + s.total, 0);

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 w-full text-right font-['Tajawal'] pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">⚖️</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
              توزيع نشاطك
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-text-muted">
            نظرة توازنية محايدة لجهودك عبر مختلف أركان ومسارات الحياة
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-info-soft border border-info-border text-xs font-bold text-info-text flex items-center gap-1.5">
            <Activity className="w-4 h-4" />
            <span>{totalActivities} نشاط مستهدف اليوم</span>
          </div>
        </div>
      </div>

      {/* Nav Tabs */}
      <ProgressNavTabs />

      {/* Intro Note */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default flex items-start gap-3">
        <Sparkles className="w-5 h-5 text-space-text shrink-0 mt-0.5" />
        <p className="text-xs text-text-secondary leading-relaxed">
          الهدف من هذه الشاشة ليس المنافسة بين مساحات حياتك، وإنما ضمان التناغم والتكامل؛ فكل مساحة تغذي الأخرى وتمنحك التوازن النفسي والجسدي والإنتاجي.
        </p>
      </div>

      {/* Spaces Comparison Cards */}
      <div className="space-y-4">
        {SPACES_DATA.map((space) => (
          <div
            key={space.id}
            className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 sm:p-6 border border-border-default hover:border-border-strong transition-all space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-3xl p-2 rounded-2xl bg-bg-subtle border border-border-subtle shrink-0">
                  {space.icon}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="text-base font-bold text-text-primary">{space.label}</h3>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-bg-subtle border border-border-subtle text-text-secondary font-mono">
                      الوزن النسبي: {space.weight}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted max-w-xl">{space.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-4 self-end sm:self-auto shrink-0">
                <div className="text-left font-mono">
                  <span className={`text-2xl font-black ${space.textColor}`}>{space.score}%</span>
                  <span className="text-[10px] text-text-muted block">
                    {space.completed}/{space.total} منجز
                  </span>
                </div>

                <button
                  onClick={() => navigate(space.route)}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated text-text-secondary hover:text-text-primary border border-border-default text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>التفاصيل</span>
                  <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="h-2 rounded-full bg-bg-subtle overflow-hidden">
              <div
                className={`h-full rounded-full ${space.barColor} transition-all duration-500`}
                style={{ width: `${space.score}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
