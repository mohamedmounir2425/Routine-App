import React, { useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Filter,
  Folder,
  GanttChartSquare,
  Kanban,
  Layers,
  LayoutDashboard,
  List,
  ListOrdered,
  ListTree,
  Lock,
  PanelLeftOpen,
  PanelRightOpen,
  Pause,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { WorkCompactSelect } from './WorkCompactSelect';
import type { LifeProject, LifeTask, TaskPriority, WorkFolder, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITIES,
  formatCurrencyCompact,
  formatElapsedTimer,
  formatMinutesCompact,
} from '../design/clickupTokens';
import type {
  WorkBoardCardFields,
  WorkBoardGroupBy,
  WorkFilterState,
  WorkListGroupBy,
  WorkScope,
  WorkViewMode,
} from './workWorkspaceEngine';

interface WorkWorkspaceHeaderProps {
  dir?: 'ltr' | 'rtl';
  onToggleDir?: () => void;
  scope: WorkScope;
  workstreams: Workstream[];
  folders?: WorkFolder[];
  projects: LifeProject[];
  favoritePinPlacement?: 'sidebar' | 'top';
  onMoveFavoritesToSidebar?: () => void;
  sharedBanner?: {
    title: string;
    ownerName: string;
    readOnly: boolean;
  } | null;
  onOpenShare?: () => void;
  viewMode: WorkViewMode;
  onChangeViewMode: (mode: WorkViewMode) => void;
  onSelectScope: (scope: WorkScope) => void;
  onOpenProjectHub: (project: LifeProject) => void;
  onToggleFavoriteWorkstream: (workstream: Workstream) => void;
  onToggleFavoriteProject: (project: LifeProject) => void;
  filters: WorkFilterState;
  onChangeFilters: (next: Partial<WorkFilterState>) => void;
  listGroupBy: WorkListGroupBy;
  onChangeListGroupBy: (val: WorkListGroupBy) => void;
  boardGroupBy: WorkBoardGroupBy;
  onChangeBoardGroupBy: (val: WorkBoardGroupBy) => void;
  boardCardFields: WorkBoardCardFields;
  onChangeBoardCardFields: (patch: Partial<WorkBoardCardFields>) => void;
  boardExpandSubtasks: boolean;
  onToggleBoardExpandSubtasks: () => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenMobileSidebar?: () => void;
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
  { value: 'status', label: 'الحالة' },
  { value: 'project', label: 'المشروع' },
  { value: 'priority', label: 'الأولوية' },
  { value: 'workstream', label: 'المساحة' },
];

const CARD_FIELD_TOGGLES: Array<{ key: keyof WorkBoardCardFields; label: string }> = [
  { key: 'showCover', label: 'صورة الغلاف (Cover)' },
  { key: 'showContext', label: 'المساحة / المشروع' },
  { key: 'showDates', label: 'التاريخ والمدى الزمني' },
  { key: 'showPriority', label: 'علم الأولوية' },
  { key: 'showTags', label: 'الوسوم (Tags)' },
  { key: 'showSubtasks', label: 'المهام الفرعية' },
  { key: 'showTime', label: 'الوقت وزر التركيز' },
];

export const WorkWorkspaceHeader: React.FC<WorkWorkspaceHeaderProps> = ({
  dir = 'ltr',
  onToggleDir,
  scope,
  workstreams,
  folders = [],
  projects,
  favoritePinPlacement = 'sidebar',
  onMoveFavoritesToSidebar,
  sharedBanner = null,
  onOpenShare,
  viewMode,
  onChangeViewMode,
  onSelectScope,
  onOpenProjectHub,
  onToggleFavoriteWorkstream,
  onToggleFavoriteProject,
  filters,
  onChangeFilters,
  listGroupBy,
  onChangeListGroupBy,
  boardGroupBy,
  onChangeBoardGroupBy,
  boardCardFields,
  onChangeBoardCardFields,
  boardExpandSubtasks,
  onToggleBoardExpandSubtasks,
  sidebarOpen,
  onToggleSidebar,
  onOpenMobileSidebar,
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
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.searchQuery));
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeProject =
    scope.type === 'project' ? projects.find((p) => p.id === scope.projectId) : undefined;
  const activeFolder =
    scope.type === 'folder'
      ? folders.find((f) => f.id === scope.folderId)
      : activeProject?.folderId
      ? folders.find((f) => f.id === activeProject.folderId)
      : undefined;
  const activeWorkstream =
    scope.type === 'workstream'
      ? workstreams.find((w) => w.id === scope.workstreamId)
      : activeFolder
      ? workstreams.find((w) => w.id === activeFolder.workstreamId)
      : activeProject?.workstreamId
      ? workstreams.find((w) => w.id === activeProject.workstreamId)
      : undefined;

  const isCurrentFavorite = activeProject
    ? Boolean(activeProject.isFavorite)
    : activeWorkstream
    ? Boolean(activeWorkstream.isFavorite)
    : false;

  const handleToggleFavorite = () => {
    if (activeProject) onToggleFavoriteProject(activeProject);
    else if (activeWorkstream) onToggleFavoriteWorkstream(activeWorkstream);
  };

  const activeRate = activeProject?.hourlyRate ?? activeWorkstream?.hourlyRate;

  const tabs: Array<{ key: WorkViewMode; label: string; icon: React.ReactNode }> = [
    { key: 'list', label: 'قائمة', icon: <List className="w-3.5 h-3.5" /> },
    { key: 'board', label: 'بورد', icon: <Kanban className="w-3.5 h-3.5" /> },
    { key: 'calendar', label: 'كالندر', icon: <Calendar className="w-3.5 h-3.5" /> },
    { key: 'gantt', label: 'Gantt', icon: <GanttChartSquare className="w-3.5 h-3.5" /> },
    { key: 'dashboard', label: 'لوحة التحكم', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
  ];

  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const hasActiveFilter = filters.priority !== 'all';

  return (
    <header className="bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] shrink-0">
      {/* Row 1: Breadcrumb Row */}
      <div className="min-h-[40px] px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="hidden lg:flex w-7 h-7 rounded-md items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
              title="إظهار الشجرة الجانبية"
              aria-label="إظهار الشجرة الجانبية"
            >
              {dir === 'ltr' ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMobileSidebar ?? onToggleSidebar}
            className="lg:hidden min-w-11 min-h-11 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
            title="القائمة الجانبية"
            aria-label="القائمة الجانبية"
          >
            {dir === 'ltr' ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>

          {/* Clickable Breadcrumbs */}
          <div className="flex items-center gap-1.5 text-xs min-w-0">
            {scope.type === 'all' && !sharedBanner && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Layers className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span>كل المهام</span>
              </span>
            )}

            {sharedBanner && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Users className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span dir="auto" className="truncate">{sharedBanner.title}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] shrink-0">
                  {sharedBanner.ownerName}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-[var(--cu-border)] text-[var(--cu-text-muted)] inline-flex items-center gap-1 shrink-0">
                  {sharedBanner.readOnly && <Lock className="w-2.5 h-2.5" />}
                  {sharedBanner.readOnly ? 'View only' : 'Can edit'}
                </span>
              </span>
            )}

            {!sharedBanner && activeWorkstream &&
              (activeProject || activeFolder ? (
                <button
                  type="button"
                  onClick={() =>
                    onSelectScope({ type: 'workstream', workstreamId: activeWorkstream.id })
                  }
                  className="flex items-center gap-1.5 min-w-0 text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:underline font-semibold cursor-pointer transition-colors"
                >
                  <span
                    className="w-4 h-4 rounded text-[9px] flex items-center justify-center text-white font-bold shrink-0"
                    style={{ backgroundColor: activeWorkstream.color }}
                  >
                    {activeWorkstream.icon || activeWorkstream.name.slice(0, 1)}
                  </span>
                  <span dir="auto" className="truncate">{activeWorkstream.name}</span>
                </button>
              ) : (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded text-[9px] flex items-center justify-center text-white font-bold shrink-0"
                    style={{ backgroundColor: activeWorkstream.color }}
                  >
                    {activeWorkstream.icon || activeWorkstream.name.slice(0, 1)}
                  </span>
                  <span dir="auto" className="truncate text-[var(--cu-text-primary)] font-extrabold">
                    {activeWorkstream.name}
                  </span>
                </span>
              ))}

            {!sharedBanner && activeFolder && (
              <>
                {activeWorkstream && <span className="text-[var(--cu-text-muted)]">/</span>}
                {activeProject ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectScope({ type: 'folder', folderId: activeFolder.id })
                    }
                    className="flex items-center gap-1 min-w-0 text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:underline font-semibold cursor-pointer transition-colors"
                  >
                    <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: activeFolder.color }} />
                    <span dir="auto" className="truncate">{activeFolder.name}</span>
                  </button>
                ) : (
                  <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                    <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: activeFolder.color }} />
                    <span dir="auto" className="truncate">{activeFolder.name}</span>
                  </span>
                )}
              </>
            )}

            {!sharedBanner && activeProject && (
              <>
                {(activeWorkstream || activeFolder) && (
                  <span className="text-[var(--cu-text-muted)]">/</span>
                )}
                <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                  {activeProject.icon ? (
                    <span className="text-xs leading-none shrink-0">{activeProject.icon}</span>
                  ) : (
                    <List
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: activeProject.color || activeWorkstream?.color || 'var(--cu-accent)',
                      }}
                    />
                  )}
                  <span dir="auto" className="truncate">{activeProject.title}</span>
                </span>
              </>
            )}

            {/* Favorite star for active Space or Project */}
            {(activeProject || activeWorkstream) && (
              <button
                type="button"
                onClick={handleToggleFavorite}
                aria-label={isCurrentFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                aria-pressed={isCurrentFavorite}
                className={`min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                  isCurrentFavorite
                    ? 'text-amber-400 hover:bg-amber-500/10'
                    : 'text-[var(--cu-text-muted)] hover:text-amber-400 hover:bg-[var(--cu-bg-surface-hover)]'
                }`}
                title={isCurrentFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              >
                <Star className={`w-3.5 h-3.5 ${isCurrentFavorite ? 'fill-amber-400' : ''}`} />
              </button>
            )}

            {/* Project Hub button when inside a project */}
            {activeProject && (
              <button
                type="button"
                onClick={() => onOpenProjectHub(activeProject)}
                className="h-6 px-2 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                title="فتح لوحة المشروع (Project Hub)"
              >
                <Zap className="w-3 h-3" />
                <span className="hidden sm:inline">Project Hub</span>
              </button>
            )}

            {/* Rate & Tracked summary pills */}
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

        {/* Far end: Live focus timer + Share + LTR/RTL toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!sharedBanner && onOpenShare && (activeWorkstream || activeFolder || activeProject) && (
            <button
              type="button"
              onClick={onOpenShare}
              className="h-6 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              title="Sharing & Permissions"
            >
              <Users className="w-3 h-3" />
              <span className="hidden sm:inline">Share</span>
            </button>
          )}
          {focusedTask && (
            <div className="flex items-center gap-1.5 h-7 px-2 rounded-md border border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-text-primary)] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--cu-status-done)] animate-pulse shrink-0" />
              <button
                type="button"
                onClick={onOpenFocusedTask}
                dir="auto"
                className="text-[11px] font-bold max-w-[120px] sm:max-w-[160px] truncate hover:underline cursor-pointer"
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
          {onToggleDir && (
            <button
              type="button"
              onClick={onToggleDir}
              title="تبديل اتجاه مساحة العمل (LTR / RTL)"
              aria-label="تبديل اتجاه مساحة العمل"
              className="h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[10px] font-mono font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors shrink-0"
            >
              {dir.toUpperCase()}
            </button>
          )}
        </div>
      </div>

      {/* Optional Top Pinned Favorites Strip (when pin placement = 'top') */}
      {favoritePinPlacement === 'top' &&
        (workstreams.some((w) => w.isFavorite) ||
          folders.some((f) => f.isFavorite) ||
          projects.some((p) => p.isFavorite)) && (
          <div className="min-h-[32px] px-3 py-1 flex items-center gap-1.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-app)]/70 overflow-x-auto no-scrollbar">
            <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
            {workstreams
              .filter((w) => w.isFavorite && !w.isArchived)
              .map((ws) => (
                <button
                  key={`top-ws-${ws.id}`}
                  type="button"
                  onClick={() => onSelectScope({ type: 'workstream', workstreamId: ws.id })}
                  className="min-h-8 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <span
                    className="w-3.5 h-3.5 rounded text-[9px] text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: ws.color }}
                  >
                    {ws.icon || ws.name.slice(0, 1)}
                  </span>
                  <span dir="auto" className="truncate max-w-[140px]">{ws.name}</span>
                </button>
              ))}
            {folders
              .filter((f) => f.isFavorite && !f.isArchived)
              .map((fld) => (
                <button
                  key={`top-fld-${fld.id}`}
                  type="button"
                  onClick={() => onSelectScope({ type: 'folder', folderId: fld.id })}
                  className="min-h-8 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Folder className="w-3 h-3 shrink-0" style={{ color: fld.color }} />
                  <span dir="auto" className="truncate max-w-[140px]">{fld.name}</span>
                </button>
              ))}
            {projects
              .filter((p) => p.isFavorite && !p.isArchived)
              .map((proj) => (
                <button
                  key={`top-proj-${proj.id}`}
                  type="button"
                  onClick={() => onSelectScope({ type: 'project', projectId: proj.id })}
                  className="min-h-8 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  {proj.icon ? (
                    <span className="text-[11px] leading-none shrink-0">{proj.icon}</span>
                  ) : (
                    <List className="w-3 h-3 shrink-0" style={{ color: proj.color || 'var(--cu-accent)' }} />
                  )}
                  <span dir="auto" className="truncate max-w-[140px]">{proj.title}</span>
                </button>
              ))}
            {onMoveFavoritesToSidebar && (
              <button
                type="button"
                onClick={onMoveFavoritesToSidebar}
                className="ms-auto min-h-8 md:min-h-6 px-2 rounded-md text-[10.5px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                title="Move favorites back to Sidebar"
              >
                Sidebar
              </button>
            )}
          </div>
        )}

      {/* Row 2: View Switcher Bar */}
      <nav className="h-9 px-3 flex items-center gap-1 border-b border-[var(--cu-border)] overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const active = viewMode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChangeViewMode(tab.key)}
              className={`relative h-full px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'text-[var(--cu-accent)]'
                  : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {active && (
                <span className="absolute bottom-0 inset-x-1 h-[2px] rounded-t bg-[var(--cu-accent)]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Row 3: View Toolbar (only in List & Board) */}
      {(viewMode === 'list' || viewMode === 'board') && (
        <div className="min-h-[40px] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--cu-bg-surface)]">
          {/* Start (Right in RTL): Soft pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 h-7 px-1.5 rounded-md bg-[var(--cu-accent-soft)]/70 border border-[var(--cu-accent-border)]/60 text-[11px] font-bold text-[var(--cu-accent)]">
              <span className="ps-1 text-[10.5px] opacity-85">تجميع:</span>
              <div className="w-[92px]">
                {viewMode === 'list' ? (
                  <WorkCompactSelect
                    value={listGroupBy}
                    onChange={(val) => onChangeListGroupBy(val as WorkListGroupBy)}
                    options={LIST_GROUP_OPTIONS}
                    searchable={false}
                    menuWidth={160}
                    className="h-6 px-1.5 text-[11px] font-bold"
                    ariaLabel="تجميع القائمة حسب"
                  />
                ) : (
                  <WorkCompactSelect
                    value={boardGroupBy}
                    onChange={(val) => onChangeBoardGroupBy(val as WorkBoardGroupBy)}
                    options={BOARD_GROUP_OPTIONS}
                    searchable={false}
                    menuWidth={160}
                    className="h-6 px-1.5 text-[11px] font-bold"
                    ariaLabel="تجميع البورد حسب"
                  />
                )}
              </div>
            </div>

            {viewMode === 'board' && (
              <button
                type="button"
                aria-pressed={boardExpandSubtasks}
                onClick={onToggleBoardExpandSubtasks}
                className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  boardExpandSubtasks
                    ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <ListTree className="w-3 h-3 shrink-0" />
                <span>المهام الفرعية</span>
              </button>
            )}

            {onToggleExecutionQueue && (
              <button
                type="button"
                aria-pressed={showExecutionQueue}
                onClick={onToggleExecutionQueue}
                className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showExecutionQueue
                    ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <ListOrdered className="w-3 h-3 shrink-0" />
                <span>ترتيب التنفيذ</span>
                {executionQueueCount?.hasDeps && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black tabular-nums">
                    <span className="rounded-full bg-emerald-500/15 px-1.5 text-emerald-700 dark:text-emerald-300">
                      {executionQueueCount.ready}
                    </span>
                    {executionQueueCount.blocked > 0 && (
                      <span className="rounded-full bg-amber-500/15 px-1.5 text-amber-700 dark:text-amber-300">
                        {executionQueueCount.blocked}
                      </span>
                    )}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* End (Left in RTL): Filter, Completed, Expandable Search, Customize, + Task */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Filter Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    hasActiveFilter
                      ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                >
                  <Filter className="w-3 h-3" />
                  <span>فلتر</span>
                  {hasActiveFilter && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)]" />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[var(--cu-text-primary)]">
                    تصفية حسب الأولوية
                  </span>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => onChangeFilters({ priority: 'all' })}
                      className="text-[10px] font-bold text-[var(--cu-accent)] hover:underline cursor-pointer"
                    >
                      مسح
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeFilters({ priority: 'all' })}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                      filters.priority === 'all'
                        ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)]'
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
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'border-transparent text-[var(--cu-text-primary)]'
                            : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)]'
                        }`}
                        style={active ? { backgroundColor: p.softBg } : undefined}
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                        <span>{p.labelAr}</span>
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            {/* Completed toggle */}
            <button
              type="button"
              onClick={() => onChangeFilters({ showCompleted: !filters.showCompleted })}
              className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                filters.showCompleted
                  ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>المنجزة</span>
            </button>

            {/* Expandable Search */}
            {searchOpen || filters.searchQuery ? (
              <div className="relative w-40 sm:w-52">
                <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  dir="auto"
                  value={filters.searchQuery}
                  onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && !filters.searchQuery) setSearchOpen(false);
                  }}
                  onBlur={() => {
                    if (!filters.searchQuery) setSearchOpen(false);
                  }}
                  placeholder="بحث..."
                  className="w-full h-9 md:h-7 ps-7 pe-6 py-0 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-[12px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChangeFilters({ searchQuery: '' });
                    setSearchOpen(false);
                  }}
                  aria-label="إغلاق البحث"
                  className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openSearch}
                title="بحث في المهام أو الوسوم"
                aria-label="بحث في المهام أو الوسوم"
                className="min-w-11 min-h-11 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Customize Board Card Fields */}
            {viewMode === 'board' && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span className="hidden sm:inline">تخصيص</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-60 p-3 space-y-2">
                  <span className="block text-xs font-extrabold text-[var(--cu-text-primary)] pb-1 border-b border-[var(--cu-border)]">
                    حقول كارت البورد
                  </span>
                  {CARD_FIELD_TOGGLES.map((item) => {
                    const checked = boardCardFields[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 py-0.5 text-xs"
                      >
                        <span className="font-semibold text-[var(--cu-text-secondary)]">
                          {item.label}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() => onChangeBoardCardFields({ [item.key]: !checked })}
                          className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                            checked
                              ? 'bg-[var(--cu-accent)] justify-end'
                              : 'bg-[var(--cu-border-strong)] justify-start'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
                        </button>
                      </div>
                    );
                  })}
                </PopoverContent>
              </Popover>
            )}

            {/* Primary Add Task CTA */}
            {!sharedBanner && (
              <button
                type="button"
                onClick={onOpenNewTask}
                className="min-h-11 md:min-h-7 md:h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>مهمة</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
