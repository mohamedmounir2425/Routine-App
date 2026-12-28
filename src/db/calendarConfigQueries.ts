import { db } from './database';
import { createDefaultCalendarViewConfig } from '../shared/calendar/calendarMath';
import type { CalendarViewConfig } from '../shared/calendar/calendarTypes';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  syncSingleCalendarConfig,
  syncSingleCalendarConfigDelete,
} from './syncEngine';

function syncCalendarConfigInBackground(config: CalendarViewConfig): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      if (session?.user) await syncSingleCalendarConfig(session.user.id, config);
    })
    .catch((error) =>
      console.warn('Background calendar config sync could not start:', error)
    );
}

export async function getCalendarViewConfig(
  scopeKey: string,
  mode: 'space' | 'global'
): Promise<CalendarViewConfig> {
  const defaults = createDefaultCalendarViewConfig(scopeKey, mode);
  try {
    const existing = await db.calendarViewConfigs.where('scopeKey').equals(scopeKey).first();
    if (!existing) return defaults;
    return {
      ...defaults,
      ...existing,
      visibleFields: {
        ...defaults.visibleFields,
        ...(existing.visibleFields ?? {}),
      },
      filters: {
        ...defaults.filters,
        ...(existing.filters ?? {}),
      },
      contextLayers: {
        ...defaults.contextLayers,
        ...(existing.contextLayers ?? {}),
      },
      restDays: Array.isArray(existing.restDays) ? existing.restDays : [],
    };
  } catch (error) {
    console.error('Failed to get calendar view config:', error);
    return defaults;
  }
}

export async function saveCalendarViewConfig(
  config: CalendarViewConfig,
  options?: { localOnly?: boolean }
): Promise<CalendarViewConfig> {
  const updated: CalendarViewConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  await db.calendarViewConfigs.put(updated);
  if (!options?.localOnly) {
    syncCalendarConfigInBackground(updated);
  }
  return updated;
}

export async function deleteCalendarViewConfig(id: string): Promise<void> {
  await db.calendarViewConfigs.delete(id);
  if (isSupabaseConfigured()) {
    void supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (session?.user) await syncSingleCalendarConfigDelete(session.user.id, id);
      })
      .catch((error) =>
        console.warn('Background calendar config delete sync failed:', error)
      );
  }
}
