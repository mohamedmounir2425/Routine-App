import { db } from './database';
import { createDefaultGanttViewConfig } from '../shared/gantt/ganttMath';
import type { GanttGroupBy, GanttViewConfig } from '../shared/gantt/ganttTypes';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  syncSingleGanttConfig,
  syncSingleGanttConfigDelete,
} from './syncEngine';

function syncGanttConfigInBackground(config: GanttViewConfig): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      if (session?.user) await syncSingleGanttConfig(session.user.id, config);
    })
    .catch((error) =>
      console.warn('Background gantt config sync could not start:', error)
    );
}

export async function getGanttViewConfig(
  scopeKey: string,
  defaultGroupBy?: GanttGroupBy
): Promise<GanttViewConfig> {
  const defaults = createDefaultGanttViewConfig(scopeKey, defaultGroupBy);
  try {
    const existing = await db.ganttViewConfigs.where('scopeKey').equals(scopeKey).first();
    if (!existing) return defaults;
    return {
      ...defaults,
      ...existing,
      timelineDirection:
        existing.timelineDirection === 'ltr' || existing.timelineDirection === 'rtl'
          ? existing.timelineDirection
          : 'ltr',
      baselines: Array.isArray(existing.baselines) ? existing.baselines : [],
      activeBaselineId:
        typeof existing.activeBaselineId === 'string' ? existing.activeBaselineId : null,
      weekendDays: Array.isArray(existing.weekendDays)
        ? existing.weekendDays
        : defaults.weekendDays,
      visibleColumns: {
        ...defaults.visibleColumns,
        ...(existing.visibleColumns ?? {}),
      },
      toggles: {
        ...defaults.toggles,
        ...(existing.toggles ?? {}),
      },
      filters: {
        ...defaults.filters,
        ...(existing.filters ?? {}),
      },
    };
  } catch (error) {
    console.error('Failed to get gantt view config:', error);
    return defaults;
  }
}

export async function saveGanttViewConfig(
  config: GanttViewConfig,
  options?: { localOnly?: boolean }
): Promise<GanttViewConfig> {
  const updated: GanttViewConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  await db.ganttViewConfigs.put(updated);
  if (!options?.localOnly) {
    syncGanttConfigInBackground(updated);
  }
  return updated;
}

export async function deleteGanttViewConfig(id: string): Promise<void> {
  await db.ganttViewConfigs.delete(id);
  if (isSupabaseConfigured()) {
    void supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (session?.user) await syncSingleGanttConfigDelete(session.user.id, id);
      })
      .catch((error) =>
        console.warn('Background gantt config delete sync failed:', error)
      );
  }
}
