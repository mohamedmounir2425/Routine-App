import type { SyncRow } from './syncEntities';

export const SYNC_TECHNICAL_KEYS = new Set([
  'id',
  'user_id',
  'client_data_version',
  'created_at',
  'updated_at',
  'board_order',
  'sort_order',
  'completed_by_user_id',
  'space_id',
  'source_type',
  'source_id',
]);

export type SyncSide = 'local' | 'remote';
export type SyncNewerSide = 'local' | 'remote' | 'equal' | 'unknown';

export type ThreeWayMergeResult =
  | { status: 'merged'; merged: SyncRow; changedKeys: string[] }
  | { status: 'conflict'; conflictingKeys: string[] };

const COMPLETION_KEYS = ['status', 'is_completed', 'completed_at', 'completed_by_user_id'] as const;
const ASSIGNEE_KEYS = ['assignees', 'assigned_user_id'] as const;
const TIME_RANGE_KEYS = ['start_at', 'end_at', 'is_all_day'] as const;
const INVENTORY_STOCK_KEYS = ['quantity', 'state', 'unit', 'last_counted_at', 'history'] as const;
const SHOPPING_PURCHASE_KEYS = [
  'is_bought',
  'bought_at',
  'bought_by_user_id',
  'quantity_purchased',
  'quantity_stocked',
  'archived_at',
] as const;
const HOUSEHOLD_NAME_KEYS = ['name', 'normalized_name'] as const;
const SHARE_GRANT_STATUS_KEYS = ['status', 'responded_at', 'revoked_at'] as const;

export function isSyncEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  if (typeof value === 'object') {
    const vals = Object.values(value as Record<string, unknown>);
    return vals.length === 0 || vals.every((v) => isSyncEmptyValue(v));
  }
  return false;
}

export function canonicalizeSyncValue(key: string, value: unknown): unknown {
  if (isSyncEmptyValue(value)) return null;
  if (key === 'attachments' && Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item || typeof item !== 'object') return canonicalizeSyncValue('', item);
        const rec = item as Record<string, unknown>;
        return {
          id: String(rec.id ?? rec.storagePath ?? ''),
          name: String(rec.name ?? rec.fileName ?? ''),
          storagePath: String(rec.storagePath ?? rec.storage_path ?? ''),
          isCover: Boolean(rec.isCover),
        };
      })
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (key === 'images' && Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item || typeof item !== 'object') return canonicalizeSyncValue('', item);
        const rec = item as Record<string, unknown>;
        return {
          id: String(rec.id ?? rec.storagePath ?? ''),
          name: String(rec.name ?? ''),
          storagePath: String(rec.storagePath ?? rec.storage_path ?? ''),
          mimeType: String(rec.mimeType ?? rec.mime_type ?? ''),
          sizeBytes: Number(rec.sizeBytes ?? rec.size_bytes ?? 0),
        };
      })
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (key === 'assignees' && Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item || typeof item !== 'object') return canonicalizeSyncValue('', item);
        const rec = item as Record<string, unknown>;
        return {
          id: String(rec.id ?? ''),
          name: String(rec.name ?? '').trim(),
        };
      })
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeSyncValue('', item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort((a, b) =>
      a.localeCompare(b)
    )) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        out[k] = canonicalizeSyncValue(k, v);
      }
    }
    if (Object.values(out).every((v) => v === null)) return null;
    return out;
  }
  if (
    typeof value === 'string' &&
    /(_at|At)$/.test(key) &&
    Number.isFinite(Date.parse(value))
  ) {
    return new Date(value).toISOString();
  }
  return value;
}

export function valuesEqualForSync(key: string, a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(canonicalizeSyncValue(key, a)) ===
    JSON.stringify(canonicalizeSyncValue(key, b))
  );
}

function getRowTimestampMs(row: SyncRow | null): number | null {
  if (!row) return null;
  const candidate = row.updated_at ?? row.completed_at ?? row.created_at;
  if (typeof candidate !== 'string') return null;
  const ms = Date.parse(candidate);
  return Number.isFinite(ms) ? ms : null;
}

export function compareUpdatedAtSide(
  local: SyncRow | null,
  remote: SyncRow | null
): SyncNewerSide {
  const localMs = getRowTimestampMs(local);
  const remoteMs = getRowTimestampMs(remote);
  if (localMs === null && remoteMs === null) return 'unknown';
  if (localMs !== null && remoteMs === null) return 'local';
  if (localMs === null && remoteMs !== null) return 'remote';
  if (Math.abs(localMs! - remoteMs!) < 1000) return 'equal';
  return localMs! > remoteMs! ? 'local' : 'remote';
}

function hasNonEmptyArray(row: SyncRow | null, key: string): boolean {
  return Boolean(row && Array.isArray(row[key]) && (row[key] as unknown[]).length > 0);
}

function copyPresentKeys(
  target: SyncRow,
  source: SyncRow,
  reference: SyncRow,
  keys: readonly string[]
) {
  for (const key of keys) {
    if (key in source || key in reference) {
      target[key] = source[key] === undefined ? null : structuredClone(source[key]);
    }
  }
}

/**
 * Returns true when two non-null payloads differ ONLY in technical metadata
 * (e.g. board_order, sort_order, updated_at, completed_at when completion state matches,
 * or mirror assigned_user_id when an assignees array is present).
 */
export function isTechnicalNoiseOnlyConflict(
  local: SyncRow | null,
  remote: SyncRow | null
): boolean {
  if (!local || !remote) return false;
  const keys = new Set<string>([...Object.keys(local), ...Object.keys(remote)]);
  const hasAssigneesArray =
    hasNonEmptyArray(local, 'assignees') || hasNonEmptyArray(remote, 'assignees');
  const sameCompletionState =
    local.status === remote.status &&
    Boolean(local.is_completed) === Boolean(remote.is_completed);
  const hasInventoryShape = 'history' in local || 'history' in remote;
  const sameInventoryStock =
    hasInventoryShape &&
    valuesEqualForSync('quantity', local.quantity, remote.quantity) &&
    valuesEqualForSync('state', local.state, remote.state) &&
    valuesEqualForSync('unit', local.unit, remote.unit) &&
    valuesEqualForSync('history', local.history, remote.history);
  const hasShoppingShape = 'is_bought' in local || 'is_bought' in remote;
  const sameShoppingPurchase =
    hasShoppingShape &&
    Boolean(local.is_bought) === Boolean(remote.is_bought) &&
    valuesEqualForSync('quantity_purchased', local.quantity_purchased, remote.quantity_purchased) &&
    valuesEqualForSync('quantity_stocked', local.quantity_stocked, remote.quantity_stocked) &&
    valuesEqualForSync('archived_at', local.archived_at, remote.archived_at);
  const hasHouseholdNameShape = 'name' in local || 'name' in remote;
  const hasShareGrantShape = 'invited_by_user_id' in local || 'invited_by_user_id' in remote;
  const sameShareGrantStatus = hasShareGrantShape && local.status === remote.status;

  for (const key of keys) {
    if (SYNC_TECHNICAL_KEYS.has(key)) continue;
    if (key === 'assigned_user_id' && hasAssigneesArray) continue;
    if (key === 'completed_at' && sameCompletionState) continue;
    if (key === 'last_counted_at' && sameInventoryStock) continue;
    if ((key === 'bought_at' || key === 'bought_by_user_id') && sameShoppingPurchase) continue;
    if (key === 'normalized_name' && hasHouseholdNameShape) continue;
    if ((key === 'responded_at' || key === 'revoked_at') && sameShareGrantStatus) continue;
    if (!valuesEqualForSync(key, local[key], remote[key])) {
      return false;
    }
  }
  return true;
}

function inventoryStockSignature(row: SyncRow): string {
  return JSON.stringify([
    canonicalizeSyncValue('quantity', row.quantity),
    canonicalizeSyncValue('state', row.state),
    canonicalizeSyncValue('unit', row.unit),
    canonicalizeSyncValue('history', row.history),
  ]);
}

function shoppingPurchaseSignature(row: SyncRow): string {
  return JSON.stringify([
    Boolean(row.is_bought),
    canonicalizeSyncValue('quantity_purchased', row.quantity_purchased),
    canonicalizeSyncValue('quantity_stocked', row.quantity_stocked),
    Boolean(row.archived_at),
  ]);
}

function completionSignature(row: SyncRow): string {
  return JSON.stringify([
    canonicalizeSyncValue('status', row.status),
    Boolean(row.is_completed),
  ]);
}

function timeRangeSignature(row: SyncRow): string {
  return JSON.stringify([
    canonicalizeSyncValue('start_at', row.start_at),
    canonicalizeSyncValue('end_at', row.end_at),
    Boolean(row.is_all_day),
  ]);
}

function assigneeSemanticEqual(a: SyncRow, b: SyncRow, anyHasArray: boolean): boolean {
  if (anyHasArray) {
    if (hasNonEmptyArray(a, 'assignees') || hasNonEmptyArray(b, 'assignees')) {
      return valuesEqualForSync('assignees', a.assignees, b.assignees);
    }
  }
  return (
    valuesEqualForSync('assignees', a.assignees, b.assignees) &&
    valuesEqualForSync('assigned_user_id', a.assigned_user_id, b.assigned_user_id)
  );
}

/**
 * Field-level 3-way auto-merge with coupled semantic groups to preserve invariants.
 * Returns `{ status: 'merged', merged, changedKeys }` when every differing field
 * was modified on only one side (or converged to the same value), otherwise
 * `{ status: 'conflict', conflictingKeys }`.
 */
export function tryThreeWayAutoMerge(
  base: SyncRow,
  local: SyncRow,
  remote: SyncRow
): ThreeWayMergeResult {
  const merged: SyncRow = structuredClone(remote);
  const newer = compareUpdatedAtSide(local, remote);
  const changedKeys: string[] = [];
  const conflictingKeys: string[] = [];
  const handledKeys = new Set<string>();

  const allKeys = new Set<string>([
    ...Object.keys(base),
    ...Object.keys(local),
    ...Object.keys(remote),
  ]);

  // 1. Completion group (status + is_completed + completed_at + completed_by_user_id)
  // Guard: do NOT grab share_grants (which use invited_by_user_id + status)
  if (
    allKeys.has('is_completed') ||
    allKeys.has('completed_at') ||
    (!allKeys.has('invited_by_user_id') && allKeys.has('status'))
  ) {
    COMPLETION_KEYS.forEach((k) => handledKeys.add(k));
    const baseSig = completionSignature(base);
    const localSig = completionSignature(local);
    const remoteSig = completionSignature(remote);
    const localChanged = localSig !== baseSig;
    const remoteChanged = remoteSig !== baseSig;
    const sameResult = localSig === remoteSig;

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, COMPLETION_KEYS);
      changedKeys.push('status');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged) {
      if (sameResult) {
        const preferred = newer === 'local' ? local : remote;
        copyPresentKeys(merged, preferred, remote, ['completed_at', 'completed_by_user_id']);
      } else {
        conflictingKeys.push('status');
      }
    } else {
      const preferred = newer === 'local' ? local : remote;
      copyPresentKeys(merged, preferred, remote, ['completed_at', 'completed_by_user_id']);
    }
  }

  // 2. Assignee group (assignees + assigned_user_id)
  if (ASSIGNEE_KEYS.some((k) => allKeys.has(k))) {
    ASSIGNEE_KEYS.forEach((k) => handledKeys.add(k));
    const anyHasArray =
      hasNonEmptyArray(base, 'assignees') ||
      hasNonEmptyArray(local, 'assignees') ||
      hasNonEmptyArray(remote, 'assignees');
    const localChanged = !assigneeSemanticEqual(local, base, anyHasArray);
    const remoteChanged = !assigneeSemanticEqual(remote, base, anyHasArray);
    const sameResult = assigneeSemanticEqual(local, remote, anyHasArray);

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, ASSIGNEE_KEYS);
      changedKeys.push('assignees');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged && !sameResult) {
      conflictingKeys.push('assignees');
    }
  }

  // 3. Time-range group (start_at + end_at + is_all_day)
  if (TIME_RANGE_KEYS.some((k) => allKeys.has(k))) {
    TIME_RANGE_KEYS.forEach((k) => handledKeys.add(k));
    const baseSig = timeRangeSignature(base);
    const localSig = timeRangeSignature(local);
    const remoteSig = timeRangeSignature(remote);
    const localChanged = localSig !== baseSig;
    const remoteChanged = remoteSig !== baseSig;
    const sameResult = localSig === remoteSig;

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, TIME_RANGE_KEYS);
      changedKeys.push('start_at');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged && !sameResult) {
      conflictingKeys.push('start_at');
    }
  }

  // 4. Home Inventory stock group (quantity + state + unit + last_counted_at + history)
  if (allKeys.has('history') && allKeys.has('state')) {
    INVENTORY_STOCK_KEYS.forEach((k) => handledKeys.add(k));
    const baseSig = inventoryStockSignature(base);
    const localSig = inventoryStockSignature(local);
    const remoteSig = inventoryStockSignature(remote);
    const localChanged = localSig !== baseSig;
    const remoteChanged = remoteSig !== baseSig;
    const sameResult = localSig === remoteSig;

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, INVENTORY_STOCK_KEYS);
      changedKeys.push('quantity');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged) {
      if (sameResult) {
        const preferred = newer === 'local' ? local : remote;
        copyPresentKeys(merged, preferred, remote, ['last_counted_at']);
      } else {
        conflictingKeys.push('quantity');
      }
    } else {
      const preferred = newer === 'local' ? local : remote;
      copyPresentKeys(merged, preferred, remote, ['last_counted_at']);
    }
  }

  // 5. Home Shopping purchase group (is_bought + bought_at + bought_by_user_id + quantity_purchased + quantity_stocked + archived_at)
  if (allKeys.has('is_bought')) {
    SHOPPING_PURCHASE_KEYS.forEach((k) => handledKeys.add(k));
    const baseSig = shoppingPurchaseSignature(base);
    const localSig = shoppingPurchaseSignature(local);
    const remoteSig = shoppingPurchaseSignature(remote);
    const localChanged = localSig !== baseSig;
    const remoteChanged = remoteSig !== baseSig;
    const sameResult = localSig === remoteSig;

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, SHOPPING_PURCHASE_KEYS);
      changedKeys.push('is_bought');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged) {
      if (sameResult) {
        const preferred = newer === 'local' ? local : remote;
        copyPresentKeys(merged, preferred, remote, ['bought_at', 'bought_by_user_id', 'archived_at']);
      } else {
        conflictingKeys.push('is_bought');
      }
    } else {
      const preferred = newer === 'local' ? local : remote;
      copyPresentKeys(merged, preferred, remote, ['bought_at', 'bought_by_user_id', 'archived_at']);
    }
  }

  // 6. Home Household derived name group (name + normalized_name)
  if (allKeys.has('normalized_name') && allKeys.has('name')) {
    HOUSEHOLD_NAME_KEYS.forEach((k) => handledKeys.add(k));
    const localChanged = !valuesEqualForSync('name', local.name, base.name);
    const remoteChanged = !valuesEqualForSync('name', remote.name, base.name);
    const sameResult = valuesEqualForSync('name', local.name, remote.name);

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, HOUSEHOLD_NAME_KEYS);
      changedKeys.push('name');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged && !sameResult) {
      conflictingKeys.push('name');
    }
  }

  // 7. Share grant status group (status + responded_at + revoked_at)
  if (allKeys.has('invited_by_user_id') && allKeys.has('status')) {
    SHARE_GRANT_STATUS_KEYS.forEach((k) => handledKeys.add(k));
    const localChanged = !valuesEqualForSync('status', local.status, base.status);
    const remoteChanged = !valuesEqualForSync('status', remote.status, base.status);
    const sameResult = valuesEqualForSync('status', local.status, remote.status);

    if (localChanged && !remoteChanged) {
      copyPresentKeys(merged, local, remote, SHARE_GRANT_STATUS_KEYS);
      changedKeys.push('status');
    } else if (!localChanged && remoteChanged) {
      // keep remote values already cloned into merged
    } else if (localChanged && remoteChanged) {
      if (sameResult) {
        const preferred = newer === 'local' ? local : remote;
        copyPresentKeys(merged, preferred, remote, ['responded_at', 'revoked_at']);
      } else {
        conflictingKeys.push('status');
      }
    } else {
      const preferred = newer === 'local' ? local : remote;
      copyPresentKeys(merged, preferred, remote, ['responded_at', 'revoked_at']);
    }
  }

  // 8. All remaining fields
  for (const key of allKeys) {
    if (handledKeys.has(key)) continue;

    if (SYNC_TECHNICAL_KEYS.has(key)) {
      if (key === 'board_order' || key === 'sort_order') {
        const localChanged = !valuesEqualForSync(key, local[key], base[key]);
        const remoteChanged = !valuesEqualForSync(key, remote[key], base[key]);
        if (localChanged && !remoteChanged) {
          merged[key] = structuredClone(local[key]);
        } else if (!localChanged && remoteChanged) {
          // keep remote
        } else {
          const preferred = newer === 'local' ? local : remote;
          if (key in preferred) merged[key] = structuredClone(preferred[key]);
        }
      } else if (key === 'client_data_version') {
        merged[key] = Math.max(Number(local[key] ?? 0), Number(remote[key] ?? 0));
      } else if (key === 'updated_at') {
        const localMs = typeof local.updated_at === 'string' ? Date.parse(local.updated_at) : NaN;
        const remoteMs = typeof remote.updated_at === 'string' ? Date.parse(remote.updated_at) : NaN;
        if (Number.isFinite(localMs) && Number.isFinite(remoteMs)) {
          merged.updated_at =
            localMs >= remoteMs ? String(local.updated_at) : String(remote.updated_at);
        } else if (Number.isFinite(localMs)) {
          merged.updated_at = String(local.updated_at);
        } else if (Number.isFinite(remoteMs)) {
          merged.updated_at = String(remote.updated_at);
        }
      } else if (merged[key] === undefined && local[key] !== undefined) {
        merged[key] = structuredClone(local[key]);
      }
      continue;
    }

    const localChanged = !valuesEqualForSync(key, local[key], base[key]);
    const remoteChanged = !valuesEqualForSync(key, remote[key], base[key]);
    const sameResult = valuesEqualForSync(key, local[key], remote[key]);

    if (localChanged && !remoteChanged) {
      merged[key] = local[key] === undefined ? null : structuredClone(local[key]);
      changedKeys.push(key);
    } else if (!localChanged && remoteChanged) {
      // keep remote value already cloned into merged
    } else if (localChanged && remoteChanged && !sameResult) {
      conflictingKeys.push(key);
    }
  }

  if (conflictingKeys.length > 0) {
    return { status: 'conflict', conflictingKeys };
  }
  return { status: 'merged', merged, changedKeys };
}

/**
 * Constructs a merged cloud payload from user-selected per-field choices,
 * keeping coupled invariants (completion state, assignees, time range) consistent.
 */
export function buildMergedConflictPayload(
  local: SyncRow,
  remote: SyncRow,
  fieldChoices: Record<string, SyncSide>
): SyncRow {
  const merged: SyncRow = structuredClone(remote);
  for (const [key, side] of Object.entries(fieldChoices)) {
    const src = side === 'local' ? local : remote;
    const other = side === 'local' ? remote : local;
    const hasInventoryShape = 'history' in local || 'history' in remote;
    const hasShoppingShape = 'is_bought' in local || 'is_bought' in remote;
    const hasHouseholdNameShape = 'normalized_name' in local || 'normalized_name' in remote;
    const hasShareGrantShape = 'invited_by_user_id' in local || 'invited_by_user_id' in remote;

    if (
      hasShareGrantShape &&
      (key === 'status' || key === 'responded_at' || key === 'revoked_at')
    ) {
      copyPresentKeys(merged, src, other, SHARE_GRANT_STATUS_KEYS);
      continue;
    }
    if (key === 'status' || key === 'is_completed') {
      copyPresentKeys(merged, src, other, COMPLETION_KEYS);
      continue;
    }
    if (key === 'assignees' || key === 'assigned_user_id') {
      copyPresentKeys(merged, src, other, ASSIGNEE_KEYS);
      continue;
    }
    if (
      hasInventoryShape &&
      (key === 'quantity' ||
        key === 'state' ||
        key === 'unit' ||
        key === 'last_counted_at' ||
        key === 'history')
    ) {
      copyPresentKeys(merged, src, other, INVENTORY_STOCK_KEYS);
      continue;
    }
    if (
      hasShoppingShape &&
      (key === 'is_bought' ||
        key === 'bought_at' ||
        key === 'bought_by_user_id' ||
        key === 'quantity_purchased' ||
        key === 'quantity_stocked' ||
        key === 'archived_at')
    ) {
      copyPresentKeys(merged, src, other, SHOPPING_PURCHASE_KEYS);
      continue;
    }
    if (hasHouseholdNameShape && (key === 'name' || key === 'normalized_name')) {
      copyPresentKeys(merged, src, other, HOUSEHOLD_NAME_KEYS);
      continue;
    }
    if (key in src || key in other) {
      merged[key] = src[key] === undefined ? null : structuredClone(src[key]);
    }
  }
  if ('updated_at' in local || 'updated_at' in remote) {
    merged.updated_at = new Date().toISOString();
  }
  if ('client_data_version' in local || 'client_data_version' in remote) {
    merged.client_data_version = Math.max(
      Number(local.client_data_version ?? 0),
      Number(remote.client_data_version ?? 0)
    );
  }
  return merged;
}

/**
 * Smart default selection for manual field-by-field merge UI:
 * prefers the non-empty side, otherwise falls back to the newer side (or cloud).
 */
export function buildDefaultMergeChoices(
  changedFields: Array<{ key: string; localValue: string; remoteValue: string }>,
  newerSide: SyncNewerSide
): Record<string, SyncSide> {
  const choices: Record<string, SyncSide> = {};
  for (const field of changedFields) {
    const localEmpty = field.localValue === 'غير محدد';
    const remoteEmpty = field.remoteValue === 'غير محدد';
    if (!localEmpty && remoteEmpty) {
      choices[field.key] = 'local';
    } else if (localEmpty && !remoteEmpty) {
      choices[field.key] = 'remote';
    } else {
      choices[field.key] = newerSide === 'local' ? 'local' : 'remote';
    }
  }
  return choices;
}
