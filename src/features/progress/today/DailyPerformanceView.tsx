import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Check, 
  ListTodo
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProgressNavTabs } from '../components/ProgressNavTabs';
import { aggregateTodayFeed } from '../../today/public';
import { TodayAggregationResult } from '../../today/public';

export const DailyPerformanceView: React.FC = () => {
  const navigate = useNavigate();
  const [feed, setFeed] = useState<TodayAggregationResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await aggregateTodayFeed();
        setFeed(data);
      } catch (err) {
        console.error('Failed to load today performance:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || !feed) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 w-full text-right font-['Tajawal'] pb-20">
        <div className="flex flex-col gap-1 pb-3 border-b border-border-subtle">
          <h1 className="text-2xl font-black text-text-primary">أداء اليوم</h1>
          <p className="text-xs text-text-muted">تفاصيل تنفيذك للمهام المجدولة اليوم</p>
        </div>
        <ProgressNavTabs />
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <div className="w-8 h-8 border-4 border-space-soft border-t-space-primary rounded-full animate-spin" />
          <p className="text-xs text-text-muted">جاري جمع أداء اليوم من مركز التنفيذ...</p>
        </div>
      </div>
    );
  }

  const { items, totalCount, completedCount, completionRate, spaceBreakdown, sections } = feed;
  const remainingCount = Math.max(0, totalCount - completedCount);
  const overdueSection = sections.find((s) => s.id === 'overdue');
  const overdueCount = overdueSection?.items.length || 0;

  const completedItems = items.filter((i) => i.isCompleted);
  const pendingItems = items.filter((i) => !i.isCompleted);

  const SPACES_MAP: Record<string, { label: string; icon: string }> = {
    worship: { label: 'العبادات', icon: '🕌' },
    health: { label: 'الصحة', icon: '🏋️' },
    work: { label: 'العمل', icon: '💼' },
    home: { label: 'المنزل', icon: '🏠' },
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 w-full text-right font-['Tajawal'] pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">🎯</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
              أداء اليوم
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-text-muted">
            قراءة تحليلية لمستوى إنجازك لمهام وتدفقات اليوم الفعلي
          </p>
        </div>

        <button
          onClick={() => navigate('/today')}
          className="self-start sm:self-auto min-h-11 px-3.5 py-2 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text hover:opacity-90 flex items-center gap-1.5 transition-all cursor-pointer"
        >
          <ListTodo className="w-4 h-4" />
          <span>فتح مركز التنفيذ (Today)</span>
        </button>
      </div>

      {/* Nav Tabs */}
      <ProgressNavTabs />

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">نسبة إنجاز اليوم</span>
            <CheckCircle2 className="w-4 h-4 text-success-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-success-text font-mono">{completionRate}%</span>
            <span className="text-[10px] text-text-muted">من المستهدف</span>
          </div>
        </div>

        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">عناصر منجزة</span>
            <Check className="w-4 h-4 text-space-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-space-text font-mono">{completedCount}</span>
            <span className="text-[10px] text-text-muted">من أصل {totalCount}</span>
          </div>
        </div>

        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">عناصر متبقية</span>
            <Clock className="w-4 h-4 text-info-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-info-text font-mono">{remainingCount}</span>
            <span className="text-[10px] text-text-muted">معلقة اليوم</span>
          </div>
        </div>

        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">مهام متأخرة</span>
            <AlertTriangle className={`w-4 h-4 shrink-0 ${overdueCount > 0 ? 'text-danger-text' : 'text-text-muted'}`} />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className={`text-2xl font-black font-mono ${overdueCount > 0 ? 'text-danger-text' : 'text-text-muted'}`}>
              {overdueCount}
            </span>
            <span className="text-[10px] text-text-muted">بحاجة لإعادة جدولة</span>
          </div>
        </div>
      </div>

      {/* Completion Breakdown by Space */}
      <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-4">
        <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
          <span>توزيع إنجاز اليوم حسب المساحة</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(SPACES_MAP).map(([key, info]) => {
            const data = spaceBreakdown[key as keyof typeof spaceBreakdown] || { total: 0, completed: 0 };
            const rate = data.total > 0 ? Math.round((data.completed / data.total) * 100) : 100;

            return (
              <div key={key} className="p-4 rounded-xl bg-bg-subtle border border-border-subtle space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                    <span>{info.icon}</span>
                    <span>{info.label}</span>
                  </span>
                  <span className="text-xs font-mono font-bold text-text-secondary">
                    {data.completed}/{data.total}
                  </span>
                </div>

                <div className="h-1.5 rounded-full bg-bg-canvas overflow-hidden">
                  <div
                    className="h-full bg-space-primary transition-all duration-500"
                    style={{ width: `${rate}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-text-muted">
                  <span>نسبة الإكمال</span>
                  <span className="font-mono font-bold">{rate}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Timeline: Completed vs Pending Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Items */}
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Clock className="w-4 h-4 text-info-text" />
              <span>العناصر المعلقة ({pendingItems.length})</span>
            </h3>
          </div>

          {pendingItems.length === 0 ? (
            <p className="text-xs text-success-text font-bold text-center py-8">
              🎉 أحسنت! تم إكمال كافة مهام اليوم
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {pendingItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-bg-subtle border border-border-subtle flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-primary truncate">{item.title}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] text-text-muted">
                      <span>{item.space}</span>
                      {item.scheduledTime && (
                        <span className="font-mono">{item.scheduledTime}</span>
                      )}
                      {item.categoryLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-bg-surface border border-border-subtle">{item.categoryLabel}</span>
                      )}
                    </div>
                  </div>

                  <span className="text-[10px] px-2 py-0.5 rounded bg-info-soft border border-info-border text-info-text font-bold shrink-0">
                    معلق
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Completed Items */}
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-success-text" />
              <span>العناصر المكتملة ({completedItems.length})</span>
            </h3>
          </div>

          {completedItems.length === 0 ? (
            <p className="text-xs text-text-muted text-center py-8">
              لم يتم إنجاز عناصر اليوم بعد
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {completedItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-success-soft/40 border border-success-border flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-secondary line-through truncate">{item.title}</p>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-text-muted">
                      <span>{item.space}</span>
                      {item.completedAt && (
                        <span className="font-mono">
                          {new Date(item.completedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="text-[10px] px-2 py-0.5 rounded bg-success-soft border border-success-border text-success-text font-bold shrink-0">
                    مكتمل ✓
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
