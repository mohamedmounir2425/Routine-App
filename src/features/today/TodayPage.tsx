import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { ArrowUpRight, CalendarPlus, ChevronLeft, ChevronRight, Plus, RefreshCw, Search, Sparkles } from 'lucide-react';
import { aggregateTodayFeed } from './todayAggregator';
import { TodayAggregationResult, TodayItem } from './todayTypes';
import { executeToggleTask, executeTogglePrayer, executeCompleteProjectAction, executeAddQuranPage } from './todayActions';
import { getSavedTodayPreferences, saveTodayPreferences } from './todayPreferencesService';
import { NutritionCard } from '../health/ui';
import { TodayHeader } from './components/TodayHeader';
import { TodayAzkarShortcut } from './components/TodayAzkarShortcut';
import { TodaySectionList } from './components/TodaySectionList';
import { TodayDecisionPanel } from './components/TodayDecisionPanel';
import { DayPlanningDialog } from './components/DayPlanningDialog';
import { TodaySpacePickerModal } from './components/TodaySpacePickerModal';
import { ExecutionQueuePanel } from '../../components/tasks/ExecutionQueuePanel';
import { saveTask } from '../../db/taskQueries';
import { loadTodayInsights, TodayInsights } from './todayInsights';
import { decideToday } from './todayDecisionEngine';
import {
  deferTaskUntilTomorrow,
  addItemToDayPlan,
  removeItemFromDayPlan,
  buildTaskRefKey,
  buildProjectStepRefKey,
} from './todayPlanningService';
import { getLocalDateString } from '../../utils/dateUtils';
import { startTaskFocus, pauseActiveFocus, completeTaskWithFocus, captureAndStartInterruption, getPersistedActiveFocusState } from '../work/public';
import { logLearningProgress } from '../worship/public';
import { toggleFinanceCommitmentPaidForCycle } from '../finance/public';
import { TodayQuickAddModal } from './components/TodayQuickAddModal';
import { TodayPreferencesModal } from './components/TodayPreferencesModal';
import { TodayWorkoutModal } from './components/TodayWorkoutModal';
import { SpaceManagementDialog } from '../spaces/ui';
import { Routine, TodayPreferences, LifeSpaceId, LifeTask } from '../../types';
import { LIFE_SPACES_CONFIG } from '../../config/spacesConfig';
import { db } from '../../db/database';
import { useTranslation } from '../../i18n';
import './today.css';

export function TodayPage({ onStartRoutine }: { onStartRoutine?: (routine: Routine) => void }) {
  const navigate = useNavigate();
  const { language, t } = useTranslation();
  const ar = language === 'ar';
  const [preferences, setPreferences] = useState<TodayPreferences>(getSavedTodayPreferences);
  const [data, setData] = useState<TodayAggregationResult | null>(null);
  const [insights, setInsights] = useState<TodayInsights | null>(null);
  const [isDayPlanningOpen, setIsDayPlanningOpen] = useState(false);
  const [isSpacePickerOpen, setIsSpacePickerOpen] = useState(false);
  const [sessionMinutes, setSessionMinutes] = useState<number>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<LifeTask | null>(null);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  const [isWorkoutScheduleOpen, setIsWorkoutScheduleOpen] = useState(false);
  const [isSpaceManagementOpen, setIsSpaceManagementOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [selectedSpace, setSelectedSpace] = useState<LifeSpaceId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const requestId = useRef(0);
  const agendaRef = useRef<HTMLElement>(null);
  const invalidateRequests = useCallback(() => { requestId.current += 1; }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedSpace, query, status, pageSize]);

  useEffect(() => {
    const subscription = liveQuery(() => db.settings.get('current_settings')).subscribe({
      next: settings => {
        const prefs = settings?.todayPreferences;
        if (!prefs) return;
        saveTodayPreferences(prefs);
        setPreferences(current => JSON.stringify(current) === JSON.stringify(prefs) ? current : prefs);
      },
      error: error => console.error('Today settings could not be refreshed:', error),
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadFeed = useCallback(async () => {
    const request = ++requestId.current;
    try {
      const [result, details] = await Promise.all([aggregateTodayFeed({ preferences }), loadTodayInsights()]);
      if (request === requestId.current) { setData(result); setInsights(details); setError(''); }
    } catch (err) {
      console.error('Failed to load Today:', err);
      if (request === requestId.current) setError(ar ? 'تعذر تحديث يومك. حاول مرة أخرى.' : 'Could not refresh your day. Please retry.');
    } finally {
      if (request === requestId.current) setIsLoading(false);
    }
  }, [preferences, ar]);

  useEffect(() => {
    // Track Dexie reads made by the aggregator so mutations elsewhere refresh Today too.
    const subscription = liveQuery(() => Promise.all([aggregateTodayFeed({ preferences }), loadTodayInsights()])).subscribe({
      next: ([result, details]) => { ++requestId.current; setData(result); setInsights(details); setIsLoading(false); setError(''); },
      error: err => { console.error(err); setError(ar ? 'تعذر تحميل اليوم.' : 'Could not load Today.'); setIsLoading(false); },
    });
    const refresh = () => { if (document.visibilityState === 'visible') void loadFeed(); };
    const storage = () => { setPreferences(getSavedTodayPreferences()); void loadFeed(); };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storage);
    return () => {
      invalidateRequests();
      subscription.unsubscribe(); window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh); window.removeEventListener('storage', storage);
    };
  }, [preferences, loadFeed, ar, invalidateRequests]);

  const perform = async (action: () => Promise<void> | void) => {
    if (actionLock.current) return;
    actionLock.current = true; setBusy(true); setError('');
    try { await action(); await loadFeed(); }
    catch (err) { console.error(err); setError(ar ? 'لم يتم حفظ التغيير. حاول مرة أخرى.' : 'Your change could not be saved. Please retry.'); }
    finally { actionLock.current = false; setBusy(false); }
  };

  const handleExecuteAction = (item: TodayItem) => perform(async () => {
    switch (item.actionType) {
      case 'start_workout':
        if (item.actionPayload?.routine && onStartRoutine) onStartRoutine(item.actionPayload.routine);
        else navigate('/health');
        break;
      case 'log_prayer': executeTogglePrayer(item.sourceId); break;
      case 'open_azkar': {
        const cat = item.actionPayload?.categoryKey;
        navigate(cat ? `/worship/azkar?session=${cat}` : '/worship/azkar');
        break;
      }
      case 'open_quran': navigate('/worship/quran'); break;
      case 'log_learning':
        if (item.actionPayload?.learningItemId) {
          await logLearningProgress({
            learningItemId: String(item.actionPayload.learningItemId),
            unitsCompleted: Number(item.actionPayload.unitsCompleted) || 1,
          });
        } else {
          navigate('/worship/learning');
        }
        break;
      case 'start_focus': navigate('/work/focus'); break;
      case 'complete_project_step':
        if (!item.actionPayload?.projectId || !item.actionPayload?.stepId) throw new Error('Missing project action');
        if (!await executeCompleteProjectAction(item.actionPayload.projectId, item.actionPayload.stepId)) throw new Error('Project action failed');
        break;
      case 'toggle_finance_commitment':
        if (!item.actionPayload?.commitmentId || !item.actionPayload?.cycleKey) {
          throw new Error('Missing finance commitment action');
        }
        await toggleFinanceCommitmentPaidForCycle(
          String(item.actionPayload.commitmentId),
          String(item.actionPayload.cycleKey)
        );
        break;
      case 'toggle_task':
        {
          const task = await db.tasks.get(item.sourceId);
          const result = task && !task.isCompleted && !task.isRecurring
            ? await completeTaskWithFocus(task.id)
            : await executeToggleTask(item.sourceId);
          if (!result) throw new Error('Task update failed');
        }
        break;
    }
  });

  const handleRemoveFromDay = (item: TodayItem) => perform(async () => {
    const todayStr = getLocalDateString();
    const refKey = item.refKey || buildTaskRefKey(item.sourceId);
    await removeItemFromDayPlan(todayStr, refKey);
  });

  const handleSelectSuggestion = (item: TodayItem) => perform(async () => {
    const todayStr = getLocalDateString();
    if (item.actionType === 'complete_project_step' && item.actionPayload?.projectId && item.actionPayload?.stepId) {
      await addItemToDayPlan(todayStr, {
        refKey: item.refKey || buildProjectStepRefKey(item.actionPayload.projectId, item.actionPayload.stepId),
        sourceType: 'project_step',
        projectId: item.actionPayload.projectId,
        stepId: item.actionPayload.stepId,
      });
    } else {
      await addItemToDayPlan(todayStr, {
        refKey: item.refKey || buildTaskRefKey(item.sourceId),
        sourceType: 'task',
        taskId: item.sourceId,
      });
    }
  });

  const editTask = async (item: TodayItem) => {
    try {
      const task = await db.tasks.get(item.sourceId);
      if (!task) throw new Error('Task no longer exists');
      setEditingTask(task); setIsQuickAddOpen(true);
    } catch { setError(ar ? 'تعذر فتح المهمة للتعديل.' : 'Could not open this task.'); }
  };
  const addTask = () => {
    setEditingTask(null); setIsQuickAddOpen(true);
  };

  useEffect(() => {
    const openQuickAdd = () => {
      setEditingTask(null);
      setIsQuickAddOpen(true);
    };

    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') {
      openQuickAdd();
      params.delete('new');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }

    window.addEventListener('today:open-quick-add', openQuickAdd);
    return () => {
      window.removeEventListener('today:open-quick-add', openQuickAdd);
    };
  }, []);
  const spaceConfig = LIFE_SPACES_CONFIG.find(space => space.id === selectedSpace);
  const sections = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const matching = (item: TodayItem) => (selectedSpace === 'all' || item.space === selectedSpace)
      && (!q || `${item.title} ${item.subtitle || ''} ${item.categoryLabel || ''}`.toLocaleLowerCase().includes(q))
      && (status === 'all' || (status === 'pending' && !item.isCompleted) || (status === 'completed' && item.isCompleted) || (status === 'priority' && item.priority === 'high' && !item.isCompleted));
    return (data?.sections || [])
      .map(section => {
        const items = section.items.filter(matching);
        return { ...section, items, badgeCount: items.length };
      })
      .filter(section => section.items.length);
  }, [data?.sections, selectedSpace, query, status]);

  const totalFilteredItems = useMemo(
    () => sections.reduce((sum, section) => sum + section.items.length, 0),
    [sections]
  );
  const totalPages = Math.max(1, Math.ceil(totalFilteredItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = startIndex + pageSize;

  const paginatedSections = useMemo(() => {
    const result: typeof sections = [];
    let offset = 0;
    for (const section of sections) {
      const sectionEnd = offset + section.items.length;
      if (sectionEnd > startIndex && offset < endIndex) {
        const sliceStart = Math.max(0, startIndex - offset);
        const sliceEnd = Math.min(section.items.length, endIndex - offset);
        result.push({
          ...section,
          items: section.items.slice(sliceStart, sliceEnd),
          badgeCount: section.items.length,
        });
      }
      offset = sectionEnd;
    }
    return result;
  }, [sections, startIndex, endIndex]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: Array<number | 'ellipsis'> = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const goToPage = (page: number) => {
    const next = Math.max(1, Math.min(totalPages, page));
    if (next === safePage) return;
    setCurrentPage(next);
    agendaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const suggestions = (data?.suggestions || []).filter(item => selectedSpace === 'all' || item.space === selectedSpace);
  const scopedQueueTasks = useMemo(
    () =>
      (insights?.tasks ?? []).filter(
        (task) =>
          (!insights || insights.enabledSpaces.includes(task.spaceId)) &&
          (selectedSpace === 'all' || task.spaceId === selectedSpace)
      ),
    [insights, selectedSpace]
  );
  const decision = decideToday(data?.items || [], insights?.tasks || [], insights?.dayPlan, new Date(), sessionMinutes);
  const remainingMinutes = (data?.items || []).filter(item => !item.isCompleted).reduce((sum, item) => sum + (item.estimatedMinutes || 0), 0);
  const spaceNames: Record<LifeSpaceId, string> = { worship: ar ? 'العبادة' : 'Worship', health: ar ? 'الصحة' : 'Health', work: ar ? 'العمل' : 'Work', home: ar ? 'المنزل' : 'Home', plans: ar ? 'الخطط' : 'Plans', finance: ar ? 'الماليات' : 'Finance', marsa: ar ? 'مِرسى' : 'Marsa' };

  return <div className="today-dashboard">
    <TodayHeader totalCount={decision.essentials.length} completedCount={decision.essentialCompleted} completionRate={decision.essentials.length ? Math.round(decision.essentialCompleted / decision.essentials.length * 100) : 0} spaceBreakdown={data?.spaceBreakdown || { worship: { total:0, completed:0 }, health: { total:0, completed:0 }, work: { total:0, completed:0 }, home: { total:0, completed:0 }, plans: { total:0, completed:0 }, finance: { total:0, completed:0 }, marsa: { total:0, completed:0 } }} onOpenQuickAdd={addTask} onOpenPreferences={() => setIsPreferencesOpen(true)} />
    {preferences.showWorship && (!insights || insights.enabledSpaces.includes('worship')) && <TodayAzkarShortcut ar={ar} />}
    {preferences.showHealth && <NutritionCard/>}
    {error && <div role="alert" className="today-alert"><span>{error}</span><button onClick={() => void loadFeed()}>{ar ? 'إعادة المحاولة' : 'Retry'}</button></div>}
    {notice && <div role="status" className="today-panel flex items-center justify-between gap-3 text-sm text-success-text font-bold"><span>{notice}</span><button onClick={() => setNotice('')} className="min-w-11 min-h-11 flex items-center justify-center rounded-xl hover:bg-bg-subtle text-text-muted hover:text-text-primary transition-colors shrink-0" aria-label={ar ? 'إخفاء التنبيه' : 'Dismiss notification'}>×</button></div>}
    {insights && <TodayDecisionPanel decision={decision} insights={insights} ar={ar} busy={busy} focus={getPersistedActiveFocusState()}
      onExecute={handleExecuteAction} onEdit={editTask} onPlan={() => setIsDayPlanningOpen(true)}
      onSessionChange={setSessionMinutes} sessionMinutes={sessionMinutes}
      onFocus={id => void perform(async () => { if (!await startTaskFocus(id)) throw new Error('Focus could not start'); })}
      onPause={() => void perform(async () => { await pauseActiveFocus(); })}
      onDefer={id => void perform(() => deferTaskUntilTomorrow(id))}
      onInterrupt={async title => {
        if (actionLock.current) throw new Error('Another action is in progress');
        actionLock.current = true; setBusy(true);
        try {
          await captureAndStartInterruption({ title, spaceId: 'work', priority: 'medium', isCompleted: false, dueDate: getLocalDateString() }, title);
          await loadFeed();
        } finally { actionLock.current = false; setBusy(false); }
      }} />}
    <ExecutionQueuePanel
      tasks={scopedQueueTasks}
      title={ar ? 'ترتيب التنفيذ (حسب الاعتماديات)' : 'Execution Queue (Dependencies)'}
      collapsible
      defaultCollapsed={false}
      maxItemsPerTab={5}
      hideWhenNoDependencies
      showSpaceBadge
      onStartTask={async (task) => {
        if (actionLock.current) throw new Error(ar ? 'يتم حفظ إجراء آخر الآن' : 'Another action is in progress');
        actionLock.current = true; setBusy(true); setError('');
        try {
          await saveTask({
            ...task,
            status: 'IN_PROGRESS',
            isCompleted: false,
            updatedAt: new Date().toISOString(),
          });
          await loadFeed();
        } finally { actionLock.current = false; setBusy(false); }
      }}
      onCompleteTask={async (task) => {
        if (actionLock.current) throw new Error(ar ? 'يتم حفظ إجراء آخر الآن' : 'Another action is in progress');
        actionLock.current = true; setBusy(true); setError('');
        try {
          const result = await completeTaskWithFocus(task.id);
          if (!result) throw new Error(ar ? 'المهمة لم تعد موجودة' : 'Task no longer exists');
          await loadFeed();
        } finally { actionLock.current = false; setBusy(false); }
      }}
      onOpenTask={(task) => {
        setEditingTask(task);
        setIsQuickAddOpen(true);
      }}
    />
    <section aria-label={ar ? 'مساحات حياتك' : 'Your spaces'}>
      <div className="today-section-heading"><h2>{ar ? 'مساحات حياتك' : 'Your life spaces'}</h2><div className="flex gap-2 flex-wrap"><button className="today-secondary" onClick={() => setIsSpacePickerOpen(true)}><CalendarPlus size={14} />{ar ? 'اختيار من المساحات' : 'Pick from spaces'}</button><button className="today-secondary" onClick={() => setIsSpaceManagementOpen(true)}>{ar ? 'إدارة المساحات' : 'Manage spaces'}</button><button className="today-secondary" onClick={() => setSelectedSpace('all')} aria-pressed={selectedSpace === 'all'}>{ar ? 'كل المساحات' : 'All spaces'}</button></div></div>
      <div className="today-space-grid">{LIFE_SPACES_CONFIG.filter(space => !insights || insights.enabledSpaces.includes(space.id)).map(space => {
        const count = data?.spaceBreakdown[space.id] || { total:0, completed:0 };
        return <button key={space.id} className="today-space-card" aria-pressed={selectedSpace === space.id} onClick={() => setSelectedSpace(selectedSpace === space.id ? 'all' : space.id)}>
          <span aria-hidden="true">{space.icon}</span><strong>{spaceNames[space.id]}</strong><p>{count.total ? (ar ? `${count.completed} من ${count.total} منجز` : `${count.completed} of ${count.total} done`) : (ar ? 'لا بنود ظاهرة اليوم' : 'No items shown today')}</p>
          <div className="today-space-track"><span style={{width:`${count.total ? count.completed / count.total * 100 : 0}%`}} /></div>
        </button>;
      })}</div>
    </section>
    <div className="today-workspace">
      <section ref={agendaRef} className="today-agenda" aria-busy={busy || isLoading}>
        <div className="today-section-heading"><h2>{spaceConfig ? spaceNames[spaceConfig.id] : (ar ? 'جدول يومك' : 'Your daily agenda')}</h2><div className="flex items-center gap-2"><button className="today-secondary" onClick={() => setIsSpacePickerOpen(true)}><CalendarPlus size={14} />{ar ? 'اختيار من المساحات' : 'Pick from spaces'}</button><button className="today-secondary" onClick={() => void loadFeed()} aria-label={ar ? 'تحديث اليوم' : 'Refresh Today'}><RefreshCw size={14} /></button></div></div>
        <div className="today-toolbar">
          <label className="today-search"><Search size={16} /><input aria-label={ar ? 'البحث في اليوم' : 'Search your day'} placeholder={ar ? 'ابحث في مهامك وخططك...' : 'Search tasks and plans…'} value={query} onChange={e => setQuery(e.target.value)} /></label>
          <select aria-label={ar ? 'حالة البنود' : 'Item status'} value={status} onChange={e => setStatus(e.target.value)}>
            <option value="all">{ar ? 'الكل' : 'All items'}</option><option value="pending">{ar ? 'المتبقي' : 'Remaining'}</option><option value="priority">{ar ? 'الأولوية العالية' : 'High priority'}</option><option value="completed">{ar ? 'المكتمل' : 'Completed'}</option>
          </select>
        </div>
        {isLoading && !data ? <div className="today-empty" role="status">{ar ? 'جاري تجهيز يومك...' : 'Preparing your day…'}</div> : paginatedSections.length ? <>
          <fieldset disabled={busy} className="min-w-0"><TodaySectionList sections={paginatedSections} expandCompleted={status === 'completed'} onExecuteAction={handleExecuteAction} onAddQuranPage={amount => void perform(() => { executeAddQuranPage(amount); })} onEditTask={editTask} onRemoveFromDay={handleRemoveFromDay} /></fieldset>
          {totalFilteredItems > 0 && (
            <nav className="today-pagination" aria-label={ar ? 'ترقيم صفحات تكليفات اليوم' : 'Today items pagination'}>
              <div className="today-pagination-meta">
                <span>
                  {ar
                    ? `عرض ${startIndex + 1}–${Math.min(endIndex, totalFilteredItems)} من ${totalFilteredItems}`
                    : `Showing ${startIndex + 1}–${Math.min(endIndex, totalFilteredItems)} of ${totalFilteredItems}`}
                </span>
                <label className="today-pagination-size">
                  <span>{ar ? 'لكل صفحة:' : 'Per page:'}</span>
                  <select
                    aria-label={ar ? 'عدد البنود في الصفحة' : 'Items per page'}
                    value={pageSize}
                    onChange={e => setPageSize(Number(e.target.value))}
                  >
                    {[5, 10, 20, 50].map(size => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </label>
              </div>
              {totalPages > 1 && (
                <div className="today-pagination-controls">
                  <button
                    type="button"
                    className="today-secondary today-page-btn"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    aria-label={ar ? 'الصفحة السابقة' : 'Previous page'}
                  >
                    {ar ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
                    <span>{ar ? 'السابق' : 'Prev'}</span>
                  </button>
                  <div className="today-page-numbers">
                    {pageNumbers.map((entry, idx) =>
                      entry === 'ellipsis' ? (
                        <span key={`ellipsis-${idx}`} className="today-page-ellipsis" aria-hidden="true">…</span>
                      ) : (
                        <button
                          key={entry}
                          type="button"
                          className={`today-page-num ${entry === safePage ? 'is-active' : ''}`}
                          aria-current={entry === safePage ? 'page' : undefined}
                          onClick={() => goToPage(entry)}
                        >
                          {entry}
                        </button>
                      )
                    )}
                  </div>
                  <button
                    type="button"
                    className="today-secondary today-page-btn"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    aria-label={ar ? 'الصفحة التالية' : 'Next page'}
                  >
                    <span>{ar ? 'التالي' : 'Next'}</span>
                    {ar ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
                  </button>
                </div>
              )}
            </nav>
          )}
        </> : <div className="today-empty"><h3>{ar ? 'مساحة لخطوتك القادمة' : 'Room for your next step'}</h3><p>{ar ? 'لا توجد بنود تطابق هذا العرض. اختر مهمة جاهزة من المساحات أو أضف مهمة جديدة.' : 'No items match this view. Pick a ready task from your spaces or add a new task.'}</p><div className="flex items-center justify-center gap-2 mt-4 flex-wrap"><button className="today-secondary" onClick={() => setIsSpacePickerOpen(true)}><CalendarPlus size={16} />{ar ? 'اختيار من المساحات' : 'Pick from spaces'}</button><button className="today-primary" onClick={addTask}><Plus size={16} />{ar ? 'إضافة مهمة' : 'Add a task'}</button></div></div>}
      </section>
      <aside className="today-sidebar">
        {suggestions.length > 0 && (
          <div className="today-panel space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-warning-text">
                <Sparkles size={15} />
                <span>{ar ? 'مقترحات مناسبة لليوم' : 'Ready suggestions'}</span>
              </h3>
              <span className="text-[11px] text-text-muted">{suggestions.length}/3</span>
            </div>
            <p className="today-muted text-xs">
              {ar ? 'مهام جاهزة في مساحاتك بدون موعد ثابت، اختر منها ما يناسب وقتك:' : 'Ready unscheduled items you can pull into today:'}
            </p>
            <div className="space-y-2">
              {suggestions.map((sug) => (
                <div key={sug.id} className="p-2.5 rounded-xl bg-bg-subtle border border-border-default flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-text-primary truncate">{sug.title}</div>
                    <div className="text-[11px] text-text-muted truncate">
                      {spaceNames[sug.space]} · {sug.suggestionReason || sug.subtitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectSuggestion(sug)}
                    className="min-h-11 px-3 py-1.5 rounded-xl bg-space-soft hover:opacity-90 border border-space-border text-space-text text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {ar ? '+ أضف ليومي' : '+ Add'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="today-panel"><h3>{ar ? 'إدارة المساحة' : 'Manage your space'}</h3><p className="today-muted">{ar ? 'اختر مساحة لعرض أدواتها، أو انتقل مباشرة لما تحتاجه.' : 'Select a space for its tools, or jump directly to what you need.'}</p>
          <div className="today-tool-list">{spaceConfig ? spaceConfig.navigation.map(item => <Link key={item.id} to={item.path}>{t(item.labelKey as Parameters<typeof t>[0])}<ArrowUpRight size={14} /></Link>) : LIFE_SPACES_CONFIG.map(space => <Link key={space.id} to={space.route}><span>{space.icon} {spaceNames[space.id]}</span><ArrowUpRight size={14} /></Link>)}</div>
          <button className="today-secondary w-full mt-4" onClick={() => setIsSpacePickerOpen(true)}><CalendarPlus size={15} />{ar ? 'اختيار من المساحات' : 'Pick from spaces'}</button>
          <button className="today-primary w-full mt-2" onClick={addTask}><Plus size={15} />{ar ? 'إضافة مهمة' : 'Add a task'}</button>
          {selectedSpace === 'health' && <button className="today-secondary w-full mt-2" onClick={() => setIsWorkoutScheduleOpen(true)}>{ar ? 'جدولة تمرين' : 'Schedule a workout'}</button>}
        </div>
        <div className="today-panel"><h3>{ar ? 'نظرة على اليوم' : 'Day at a glance'}</h3><p className="today-muted">{ar ? `${(data?.totalCount || 0) - (data?.completedCount || 0)} بنود متبقية` : `${(data?.totalCount || 0) - (data?.completedCount || 0)} items remaining`}</p><p className="today-muted">{ar ? `${remainingMinutes} دقيقة مقدّرة للبنود ذات المدة` : `${remainingMinutes} estimated minutes for timed items`}</p><Link className="today-secondary mt-3" to="/progress">{ar ? 'عرض التقدم' : 'View progress'}<ArrowUpRight size={14} /></Link></div>
      </aside>
    </div>
    <TodayQuickAddModal isOpen={isQuickAddOpen} onClose={() => setIsQuickAddOpen(false)} onTaskCreated={async task => {
      const settings = await db.settings.get('current_settings');
      if (settings?.todayPreferences) setPreferences(settings.todayPreferences);
      setSelectedSpace(task.spaceId); setQuery(''); setStatus('all');
      const isEnabled = !settings?.enabledSpaces || settings.enabledSpaces.includes(task.spaceId);
      setNotice(!isEnabled ? (ar ? 'المهمة محفوظة. فعّل مساحتها من «إدارة المساحات» لعرضها هنا.' : 'Task saved. Enable its space to display it here.') : task.dueDate && task.dueDate > getLocalDateString() ? (ar ? `تم حفظ المهمة. هتظهر في Today يوم ${task.dueDate}.` : `Task saved. It will appear in Today on ${task.dueDate}.`) : (ar ? 'تم حفظ المهمة في مساحتها.' : 'Task saved in its space.'));
      await loadFeed();
    }} initialTask={editingTask} initialSpace={selectedSpace === 'all' ? (insights?.enabledSpaces[0] || 'work') : selectedSpace} />
    {isPreferencesOpen && <TodayPreferencesModal isOpen onClose={() => setIsPreferencesOpen(false)} currentPreferences={preferences} onSavePreferences={setPreferences} />}
    {isWorkoutScheduleOpen && <TodayWorkoutModal onClose={() => setIsWorkoutScheduleOpen(false)} onSaved={() => void loadFeed()} />}
    {isDayPlanningOpen && insights && <DayPlanningDialog plan={insights.dayPlan} tasks={insights.tasks} ar={ar} onClose={() => setIsDayPlanningOpen(false)} onSaved={() => void loadFeed()} />}
    {isSpacePickerOpen && <TodaySpacePickerModal enabledSpaces={insights?.enabledSpaces || LIFE_SPACES_CONFIG.map(space => space.id)} ar={ar} onClose={() => setIsSpacePickerOpen(false)} onChanged={() => void loadFeed()} />}
    {isSpaceManagementOpen && <SpaceManagementDialog enabledSpaces={insights?.enabledSpaces || LIFE_SPACES_CONFIG.map(space => space.id)} onClose={() => setIsSpaceManagementOpen(false)} onSaved={prefs => { setPreferences(prefs); setSelectedSpace('all'); }} />}
  </div>;
}
