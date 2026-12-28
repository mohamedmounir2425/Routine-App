import React from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Compass,
  GanttChartSquare,
  Hourglass,
  Inbox,
  Kanban,
  Layers,
  List,
  ListOrdered,
  PanelRightOpen,
  Pause,
  Plus,
  Search,
  Star,
  Sun,
  Zap,
} from 'lucide-react';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { Input } from '../../../components/ui/input';
import type { LifeProject, LifeTask, TaskPriority, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITIES,
  formatCurrencyCompact,
  formatElapsedTimer,
  formatMinutesCompact,
} from '../design/clickupTokens';
import type {
  WorkBoardGroupBy,
  WorkFilterState,
  WorkListGroupBy,
  WorkScope,
  WorkViewMode,
} from './workWorkspaceEngine';

interface WorkWorkspaceHeaderProps {
  scope: WorkScope;
  workstreams: Workstream[];
  projects: LifeProject[];
  viewMode: WorkViewMode;
  onChangeViewMode: (mode: WorkViewMode) => void;
  onSelectScope: (scope: WorkScope) => void;
  onOpenProjectHub: (project: LifeProject) => void;
  onOpenOverview: () => void;
  filters: WorkFilterState;
  onChangeFilters: (next: Partial<WorkFilterState>) => void;
  listGroupBy: WorkListGroupBy;
  onChangeListGroupBy: (val: WorkListGroupBy) => void;
  boardGroupBy: WorkBoardGroupBy;
  onChangeBoardGroupBy: (val: WorkBoardGroupBy) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenNewTask: () => void;
  scopeTrackedMinutes: number;
  scopeBillableAmount: number;
  scopeCurrency: string;
  focusedTask: LifeTask | null;
  elapsedSeconds: number;
  onPauseFocus: () => void;
  onOpenFocusedTask: () => void;
  showExecutionQueue?: boolean;
  onToggleExecutionQueue?: () => void;
  executionQueueCount?: { ready: number; blocked: number; hasDeps: boolean };
}

const LIST_GROUP_OPTIONS = [
  { value: 'status', label: 'الحالة' },
  { value: 'priority', label: 'الأولوية' },
  { value: 'workstream', label: 'المساحة' },
  { value: 'project', label: 'المشروع' },
];

const BOARD_GROUP_OPTIONS = [
  { value: 'status', label: 'الحالة (5 أعمدة)' },
  { value: 'priority', label: 'الأولوية' },
  { value: 'workstream', label: 'المساحة' },
];

export const WorkWorkspaceHeader: React.FC<WorkWorkspaceHeaderProps> = ({
  scope,
  workstreams,
  projects,
  viewMode,
  onChangeViewMode,
  onSelectScope,
  onOpenProjectHub,
  onOpenOverview,
  filters,
  onChangeFilters,
  listGroupBy,
  onChangeListGroupBy,
  boardGroupBy,
  onChangeBoardGroupBy,
  sidebarOpen,
  onToggleSidebar,
  onOpenNewTask,
  scopeTrackedMinutes,
  scopeBillableAmount,
  scopeCurrency,
  focusedTask,
  elapsedSeconds,
  onPauseFocus,
  onOpenFocusedTask,
  showExecutionQueue = false,
  onToggleExecutionQueue,
  executionQueueCount,
}) => {
  const activeProject =
    scope.type === 'project' ? projects.find((p) => p.id === scope.projectId) : undefined;
  const activeWorkstream =
    scope.type === 'workstream'
      ? workstreams.find((w) => w.id === scope.workstreamId)
      : activeProject?.workstreamId
      ? workstreams.find((w) => w.id === activeProject.workstreamId)
      : undefined;

  const activeRate = activeProject?.hourlyRate ?? activeWorkstream?.hourlyRate;

  return (
    <header className="bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] shrink-0">
      {/* Row 1: Breadcrumbs + View Switcher + CTA */}
      <div className="min-h-[44px] px-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cu-border)]">
        {/* Start: Sidebar toggle + Clickable Breadcrumbs */}
        <div className="flex items-center gap-2 min-w-0 py-1">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
              title="إظهار الشجرة الجانبية"
            >
              <PanelRightOpen className="w-4 h-4" />
            </button>
          )}
          {sidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="lg:hidden w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
              title="القائمة الجانبية"
            >
              <PanelRightOpen className="w-4 h-4" />
            </button>
          )}

          {/* Clickable Breadcrumb Trail */}
          <div className="flex items-center gap-1.5 text-xs min-w-0">
            <button
              type="button"
              onClick={() => onSelectScope({ type: 'all' })}
              className="text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:underline font-semibold shrink-0 hidden sm:inline cursor-pointer transition-colors"
            >
              العمل
            </button>
            <span className="text-[var(--cu-text-muted)] hidden sm:inline">/</span>

            {scope.type === 'all' && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Layers className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span>كل المهام</span>
              </span>
            )}

            {scope.type === 'today' && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>اليوم</span>
              </span>
            )}

            {scope.type === 'overdue' && (
              <span className="flex items-center gap-1.5 font-extrabold text-red-500 dark:text-red-400 truncate">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>المتأخرة</span>
              </span>
            )}

            {scope.type === 'waiting' && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-status-waiting)] truncate">
                <Hourglass className="w-3.5 h-3.5 shrink-0" />
                <span>في الانتظار</span>
              </span>
            )}

            {scope.type === 'favorites' && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                <span>المفضلة</span>
              </span>
            )}

            {scope.type === 'unassigned' && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Inbox className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
                <span>بدون تصنيف</span>
              </span>
            )}

            {activeWorkstream &&
              (activeProject ? (
                <button
                  type="button"
                  onClick={() =>
                    onSelectScope({ type: 'workstream', workstreamId: activeWorkstream.id })
                  }
                  className="flex items-center gap-1.5 min-w-0 text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:underline font-semibold cursor-pointer transition-colors"
                  title={`عرض مهام ${activeWorkstream.name}`}
                >
                  <span
                    className="w-4 h-4 rounded text-[9px] flex items-center justify-center text-white font-bold shrink-0"
                    style={{ backgroundColor: activeWorkstream.color }}
                  >
                    {activeWorkstream.icon || activeWorkstream.name.slice(0, 1)}
                  </span>
                  <span className="truncate">{activeWorkstream.name}</span>
                </button>
              ) : (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded text-[9px] flex items-center justify-center text-white font-bold shrink-0"
                    style={{ backgroundColor: activeWorkstream.color }}
                  >
                    {activeWorkstream.icon || activeWorkstream.name.slice(0, 1)}
                  </span>
                  <span className="truncate text-[var(--cu-text-primary)] font-extrabold">
                    {activeWorkstream.name}
                  </span>
                </span>
              ))}

            {activeProject && (
              <>
                {activeWorkstream && <span className="text-[var(--cu-text-muted)]">/</span>}
                <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: activeProject.color || activeWorkstream?.color || '#3b82f6',
                    }}
                  />
                  <span className="truncate">{activeProject.title}</span>
                </span>
              </>
            )}

            {/* Scope rate & tracked summary */}
            {typeof activeRate === 'number' && activeRate > 0 && (
              <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--cu-bg-surface-hover)] border border-[var(--cu-border)] text-[var(--cu-text-secondary)] shrink-0">
                {activeRate} {activeWorkstream?.currency || 'EGP'}/س
              </span>
            )}
            {scopeTrackedMinutes > 0 && (
              <span className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)] shrink-0">
                <span>{formatMinutesCompact(scopeTrackedMinutes)}</span>
                {scopeBillableAmount > 0 && (
                  <span>• {formatCurrencyCompact(scopeBillableAmount, scopeCurrency)}</span>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Center: View Switcher Tabs (ClickUp underline style) */}
        <nav className="flex items-center gap-1 self-stretch overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onChangeViewMode('list')}
            className={`relative h-10 sm:h-full px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'list'
                ? 'text-[var(--cu-accent)]'
                : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>قائمة</span>
            {viewMode === 'list' && (
              <span className="absolute bottom-0 inset-x-1 h-[2px] rounded-t bg-[var(--cu-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode('board')}
            className={`relative h-10 sm:h-full px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'board'
                ? 'text-[var(--cu-accent)]'
                : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>بورد</span>
            {viewMode === 'board' && (
              <span className="absolute bottom-0 inset-x-1 h-[2px] rounded-t bg-[var(--cu-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode('calendar')}
            className={`relative h-10 sm:h-full px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'calendar'
                ? 'text-[var(--cu-accent)]'
                : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>كالندر</span>
            {viewMode === 'calendar' && (
              <span className="absolute bottom-0 inset-x-1 h-[2px] rounded-t bg-[var(--cu-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode('gantt')}
            className={`relative h-10 sm:h-full px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'gantt'
                ? 'text-[var(--cu-accent)]'
                : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            <GanttChartSquare className="w-3.5 h-3.5" />
            <span>Gantt</span>
            {viewMode === 'gantt' && (
              <span className="absolute bottom-0 inset-x-1 h-[2px] rounded-t bg-[var(--cu-accent)]" />
            )}
          </button>

          <span className="h-4 w-px bg-[var(--cu-border)] mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenOverview}
            className="h-10 sm:h-full px-2.5 flex items-center gap-1.5 text-xs font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
            title="فتح نظرة عامة ليوم العمل"
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">نظرة عامة</span>
          </button>
        </nav>

        {/* End: Optional Project Hub button + Primary Add Task button */}
        <div className="flex items-center gap-1.5 py-1 shrink-0">
          {activeProject && (
            <button
              type="button"
              onClick={() => onOpenProjectHub(activeProject)}
              className="h-7 px-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              title="فتح لوحة المشروع (Project Hub)"
            >
              <Zap className="w-3 h-3" />
              <span>Hub</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewTask}
            className="h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>مهمة</span>
          </button>
        </div>
      </div>

      {/* Row 2: Compact ClickUp Toolbar (Hidden in Calendar/Gantt modes since they ship their own toolbar) */}
      {viewMode !== 'calendar' && viewMode !== 'gantt' && (
        <div className="min-h-[38px] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--cu-bg-app)]/60">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative w-44 sm:w-52">
              <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={filters.searchQuery}
                onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
                placeholder="بحث في المهام أو الوسوم..."
                className="w-full h-7 ps-7 pe-2 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
              />
            </div>

            {/* Group By */}
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--cu-text-secondary)] font-semibold">
              <span className="hidden sm:inline">تجميع:</span>
              {viewMode === 'list' ? (
                <FormSelectPicker
                  value={listGroupBy}
                  onChange={(val) => onChangeListGroupBy(val as WorkListGroupBy)}
                  options={LIST_GROUP_OPTIONS}
                  title="تجميع القائمة حسب"
                  ariaLabel="تجميع القائمة حسب"
                  className="min-h-7 h-7 py-0 px-2 rounded-md text-[11px] w-auto min-w-[108px] bg-[var(--cu-bg-surface)] border-[var(--cu-border)] text-[var(--cu-text-primary)]"
                />
              ) : (
                <FormSelectPicker
                  value={boardGroupBy}
                  onChange={(val) => onChangeBoardGroupBy(val as WorkBoardGroupBy)}
                  options={BOARD_GROUP_OPTIONS}
                  title="تجميع البورد حسب"
                  ariaLabel="تجميع البورد حسب"
                  className="min-h-7 h-7 py-0 px-2 rounded-md text-[11px] w-auto min-w-[128px] bg-[var(--cu-bg-surface)] border-[var(--cu-border)] text-[var(--cu-text-primary)]"
                />
              )}
            </div>

            {/* Priority quick pills */}
            <div className="flex items-center gap-1 bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] rounded-md p-0.5">
              <button
                type="button"
                onClick={() => onChangeFilters({ priority: 'all' })}
                className={`h-6 px-2 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                  filters.priority === 'all'
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                الكل
              </button>
              {CLICKUP_PRIORITIES.map((p) => {
                const active = filters.priority === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onChangeFilters({ priority: p.key as TaskPriority })}
                    className={`h-6 px-2 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'text-[var(--cu-text-primary)]'
                        : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                    }`}
                    style={active ? { backgroundColor: p.softBg } : undefined}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: p.color }} />
                    <span>{p.labelAr}</span>
                  </button>
                );
              })}
            </div>

            {/* Toggle Completed */}
            <button
              type="button"
              onClick={() => onChangeFilters({ showCompleted: !filters.showCompleted })}
              className={`h-7 px-2 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                filters.showCompleted
                  ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>المنجزة</span>
            </button>

            {/* Toggle Execution Queue */}
            {onToggleExecutionQueue && (
              <button
                type="button"
                aria-pressed={showExecutionQueue}
                onClick={onToggleExecutionQueue}
                className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showExecutionQueue
                    ? 'border-[var(--cu-accent)]/50 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5 shrink-0" />
                <span>ترتيب التنفيذ</span>
                {executionQueueCount?.hasDeps && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black tabular-nums">
                    <span className="rounded bg-emerald-500/15 px-1 text-emerald-700 dark:text-emerald-300">
                      {executionQueueCount.ready}
                    </span>
                    {executionQueueCount.blocked > 0 && (
                      <span className="rounded bg-amber-500/15 px-1 text-amber-700 dark:text-amber-300">
                        {executionQueueCount.blocked}
                      </span>
                    )}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Live Focus Timer Indicator */}
          {focusedTask && (
            <div className="flex items-center gap-1.5 h-7 px-2 rounded-md border border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-text-primary)] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--cu-status-done)] animate-pulse shrink-0" />
              <button
                type="button"
                onClick={onOpenFocusedTask}
                className="text-[11px] font-bold max-w-[140px] truncate hover:underline cursor-pointer"
                title={focusedTask.title}
              >
                {focusedTask.title}
              </button>
              <span className="font-mono text-[11px] font-extrabold text-[var(--cu-status-done)] tabular-nums">
                {formatElapsedTimer(elapsedSeconds)}
              </span>
              <button
                type="button"
                onClick={onPauseFocus}
                className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/15 cursor-pointer transition-colors"
                title="إيقاف التركيز مؤقتاً"
              >
                <Pause className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
