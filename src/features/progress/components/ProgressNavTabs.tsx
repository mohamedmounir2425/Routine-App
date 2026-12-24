import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  BarChart3, 
  CheckCircle2, 
  TrendingUp, 
  PieChart, 
  Target 
} from 'lucide-react';

interface TabItem {
  path: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const TABS: TabItem[] = [
  { path: '/progress', label: 'نظرة عامة', icon: BarChart3 },
  { path: '/progress/today', label: 'أداء اليوم', icon: CheckCircle2 },
  { path: '/progress/week', label: 'الاتجاه الأسبوعي', icon: TrendingUp },
  { path: '/progress/spaces', label: 'توزيع النشاط', icon: PieChart },
  { path: '/progress/plans', label: 'الخطط الاستراتيجية', icon: Target },
];

export const ProgressNavTabs: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;

  return (
    <div className="w-full flex items-center justify-start overflow-x-auto max-w-full no-scrollbar py-1">
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-bg-surface shadow-[var(--shadow-card)] border border-border-default shrink-0">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.path === '/progress'
            ? currentPath === '/progress'
            : currentPath === tab.path || currentPath.startsWith(`${tab.path}/`);

          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              className={`min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                isActive
                  ? 'bg-space-soft text-space-text border-space-border shadow-sm'
                  : 'text-text-muted hover:text-text-primary hover:bg-bg-subtle border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-space-text' : 'text-text-muted'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
