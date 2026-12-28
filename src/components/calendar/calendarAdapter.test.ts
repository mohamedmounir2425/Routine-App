import { createDefaultCalendarViewConfig } from '../../shared/calendar/calendarMath';
import type { LifeTask } from '../../types/tasks';
import {
  applyCalendarFilters,
  createCalendarTask,
  getBacklogTasks,
} from './calendarAdapter';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(message);
}

export function runCalendarAdapterTests(): TestResult[] {
  const tests: Array<{ name: string; fn: () => void }> = [
    {
      name: 'createCalendarTask sets home general, maintenance, routine, and project fields',
      fn: () => {
        const general = createCalendarTask({
          title: 'ترتيب الصالة',
          spaceId: 'home',
          taskCategory: 'general',
          startDate: '2026-12-28',
        });
        assert(general.taskCategory === 'general', 'Expected general taskCategory');
        assert(!general.isRecurring, 'Expected non-recurring general task');
        assert(general.sourceType === 'manual', 'Expected manual sourceType');

        const maint = createCalendarTask({
          title: 'تنظيف التكييف',
          spaceId: 'home',
          taskCategory: 'maintenance',
          startDate: '2026-12-28',
        });
        assert(maint.taskCategory === 'maintenance', 'Expected maintenance taskCategory');
        assert(!maint.isRecurring, 'Expected non-recurring maintenance task');

        const routine = createCalendarTask({
          title: 'تهوية البيت',
          spaceId: 'home',
          isRecurring: true,
          recurrenceRule: 'weekdays',
          startDate: '2026-12-28',
        });
        assert(routine.isRecurring === true, 'Expected isRecurring true');
        assert(routine.recurrenceRule === 'weekdays', 'Expected weekdays recurrenceRule');
        assert(routine.sourceType === 'routine', 'Expected routine sourceType');
        assert(Array.isArray(routine.recurringCompletionDates), 'Expected recurringCompletionDates array');
        assert(routine.taskCategory === undefined, 'Expected undefined taskCategory on routine');

        const homeProj = createCalendarTask({
          title: 'شراء دهان',
          spaceId: 'home',
          taskCategory: 'general',
          projectId: 'proj_home_1',
          startDate: '2026-12-28',
        });
        assert(homeProj.projectId === 'proj_home_1', 'Expected home projectId');
        assert(homeProj.sourceType === 'project', 'Expected project sourceType');
      },
    },
    {
      name: 'createCalendarTask sets work and plans dynamic fields cleanly',
      fn: () => {
        const work = createCalendarTask({
          title: 'بناء API',
          spaceId: 'work',
          workstreamId: 'ws_1',
          projectId: 'proj_work_1',
          startDate: '2026-12-28',
        });
        assert(work.workstreamId === 'ws_1', 'Expected workstreamId');
        assert(work.projectId === 'proj_work_1', 'Expected work projectId');
        assert(work.sourceType === 'project', 'Expected project sourceType for work project task');
        assert(work.taskCategory === undefined, 'Expected no taskCategory on work task');

        const plan = createCalendarTask({
          title: 'إنهاء درس TypeScript',
          spaceId: 'plans',
          planId: 'plan_1',
          milestoneId: 'ms_1',
          startDate: '2026-12-28',
        });
        assert(plan.planId === 'plan_1', 'Expected planId');
        assert(plan.milestoneId === 'ms_1', 'Expected milestoneId');
        assert(plan.sourceType === 'plan', 'Expected plan sourceType');

        const planNoParent = createCalendarTask({
          title: 'مهمة عامة',
          spaceId: 'plans',
          milestoneId: 'ms_orphan',
          startDate: '2026-12-28',
        });
        assert(planNoParent.milestoneId === undefined, 'Expected milestoneId omitted without planId');
      },
    },
    {
      name: 'applyCalendarFilters and getBacklogTasks respect excludeRecurring and excludeLegacyShopping',
      fn: () => {
        const baseCfg = createDefaultCalendarViewConfig('home', 'space');
        const general: LifeTask = createCalendarTask({
          title: 'تنظيم المكتب',
          spaceId: 'home',
          taskCategory: 'general',
          startDate: '2026-12-28',
        });
        const maint: LifeTask = createCalendarTask({
          title: 'فحص السخان',
          spaceId: 'home',
          taskCategory: 'maintenance',
          startDate: '2026-12-28',
        });
        const routine: LifeTask = createCalendarTask({
          title: 'سقي النباتات',
          spaceId: 'home',
          isRecurring: true,
          recurrenceRule: 'daily',
          startDate: '2026-12-28',
        });
        const shopping: LifeTask = createCalendarTask({
          title: '🛒 لبن · 2 لتر',
          spaceId: 'home',
          startDate: '2026-12-28',
        });
        const unscheduledRoutine: LifeTask = {
          ...routine,
          id: 'unsched_routine',
          startDate: undefined,
          dueDate: undefined,
        };
        const unscheduledShopping: LifeTask = {
          ...shopping,
          id: 'unsched_shop',
          startDate: undefined,
          dueDate: undefined,
        };
        const unscheduledMaint: LifeTask = {
          ...maint,
          id: 'unsched_maint',
          startDate: undefined,
          dueDate: undefined,
        };

        const filtered = applyCalendarFilters(
          [general, maint, routine, shopping],
          baseCfg.filters,
          true,
          { excludeRecurring: true, excludeLegacyShopping: true }
        );
        assert(filtered.length === 2, `Expected 2 tasks, got ${filtered.length}`);
        assert(
          filtered.some((t) => t.id === general.id) && filtered.some((t) => t.id === maint.id),
          'Expected general and maintenance tasks to remain'
        );

        const withRoutines = applyCalendarFilters(
          [general, maint, routine, shopping],
          baseCfg.filters,
          true,
          { excludeRecurring: false, excludeLegacyShopping: true }
        );
        assert(withRoutines.length === 3, `Expected 3 tasks with routines, got ${withRoutines.length}`);

        const backlog = getBacklogTasks(
          [unscheduledRoutine, unscheduledShopping, unscheduledMaint],
          'unscheduled',
          '2026-12-28',
          '',
          { excludeRecurring: true, excludeLegacyShopping: true }
        );
        assert(backlog.length === 1 && backlog[0].id === 'unsched_maint', 'Expected only maintenance task in backlog');
      },
    },
    {
      name: 'periodic home maintenance stays visible when excludeRecurring is true and homeCategoryFilter matches accurately',
      fn: () => {
        const baseCfg = createDefaultCalendarViewConfig('home', 'space');
        const general = createCalendarTask({
          title: 'ترتيب غرفة المعيشة',
          spaceId: 'home',
          taskCategory: 'general',
          startDate: '2026-12-28',
        });
        const periodicMaint = createCalendarTask({
          title: 'فحص فلتر التكييف',
          spaceId: 'home',
          taskCategory: 'maintenance',
          isRecurring: true,
          recurrenceRule: 'weekly',
          startDate: '2026-12-28',
        });
        const routine = createCalendarTask({
          title: 'تهوية البيت',
          spaceId: 'home',
          isRecurring: true,
          recurrenceRule: 'daily',
          startDate: '2026-12-28',
        });

        // Note: createCalendarTask leaves taskCategory undefined when isRecurring=true,
        // so simulate a periodic maintenance record saved by HomeMaintenanceModal.
        const maintRecurring: LifeTask = {
          ...periodicMaint,
          taskCategory: 'maintenance',
        };

        const withoutRoutines = applyCalendarFilters(
          [general, maintRecurring, routine],
          baseCfg.filters,
          true,
          { excludeRecurring: true }
        );
        assert(
          withoutRoutines.some((t) => t.id === maintRecurring.id),
          'Expected periodic maintenance to stay visible when excludeRecurring=true'
        );
        assert(
          !withoutRoutines.some((t) => t.id === routine.id),
          'Expected home routine to be hidden when excludeRecurring=true'
        );

        const onlyMaint = applyCalendarFilters(
          [general, maintRecurring, routine],
          baseCfg.filters,
          true,
          { homeCategoryFilter: 'maintenance' }
        );
        assert(
          onlyMaint.length === 1 && onlyMaint[0].id === maintRecurring.id,
          'Expected only maintenance task for homeCategoryFilter=maintenance'
        );

        const onlyRoutine = applyCalendarFilters(
          [general, maintRecurring, routine],
          baseCfg.filters,
          true,
          { homeCategoryFilter: 'routine' }
        );
        assert(
          onlyRoutine.length === 1 && onlyRoutine[0].id === routine.id,
          'Expected only routine task for homeCategoryFilter=routine'
        );

        const onlyGeneral = applyCalendarFilters(
          [general, maintRecurring, routine],
          baseCfg.filters,
          true,
          { homeCategoryFilter: 'general' }
        );
        assert(
          onlyGeneral.length === 1 && onlyGeneral[0].id === general.id,
          'Expected only general task for homeCategoryFilter=general'
        );

        const unschedMaint: LifeTask = { ...maintRecurring, startDate: undefined, dueDate: undefined };
        const unschedRoutine: LifeTask = { ...routine, startDate: undefined, dueDate: undefined };
        const backlogMaint = getBacklogTasks(
          [unschedMaint, unschedRoutine],
          'unscheduled',
          '2026-12-28',
          '',
          { excludeRecurring: true, homeCategoryFilter: 'maintenance' }
        );
        assert(
          backlogMaint.length === 1 && backlogMaint[0].id === maintRecurring.id,
          'Expected periodic maintenance in backlog with excludeRecurring=true'
        );
      },
    },
    {
      name: 'unassignedOnly isolates work tasks with neither projectId nor workstreamId',
      fn: () => {
        const baseCfg = createDefaultCalendarViewConfig('work', 'space');
        const unassigned = createCalendarTask({
          title: 'مهمة حرة',
          spaceId: 'work',
          startDate: '2026-12-28',
        });
        const directWs = createCalendarTask({
          title: 'مهمة مسار',
          spaceId: 'work',
          workstreamId: 'ws_1',
          startDate: '2026-12-28',
        });
        const viaProject = createCalendarTask({
          title: 'مهمة مشروع',
          spaceId: 'work',
          projectId: 'proj_1',
          startDate: '2026-12-28',
        });

        const filtered = applyCalendarFilters(
          [unassigned, directWs, viaProject],
          baseCfg.filters,
          true,
          { unassignedOnly: true }
        );
        assert(
          filtered.length === 1 && filtered[0].id === unassigned.id,
          'Expected only unassigned work task'
        );
      },
    },
  ];

  return tests.map((t) => {
    try {
      t.fn();
      return { name: t.name, passed: true };
    } catch (err) {
      return {
        name: t.name,
        passed: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });
}
