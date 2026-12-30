import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSyncIdentity } from './syncIdentity';
import { workspaceGuard } from './workspaceScope';
import { supabase } from '../lib/supabase';
import type { CloudSnapshot, MutationReply, ReadReply, VersionedTransport } from './versionedSync';

export function versionedTransport(client: SupabaseClient, uid: string): VersionedTransport {
  return {
    async snapshot() {
      await requireSyncIdentity(uid, client);
      const { data, error } = await client.rpc('sync_read_snapshot');
      if (error) throw new Error('تعذر قراءة السحابة: ' + error.message);
      if (client === supabase) workspaceGuard.assertAccount(uid);
      if (!data || typeof data !== 'object' || !data.tables || !Array.isArray(data.versions)) throw new Error('إصدار خادم المزامنة غير متوافق.');
      return data as CloudSnapshot;
    },
    async read(table, id) {
      await requireSyncIdentity(uid, client);
      const { data, error } = await client.rpc('sync_apply_mutation', {
        p_table: table,
        p_id: id,
        p_action: 'read',
        p_data: null,
        p_expected_revision: null,
        p_operation_id: null,
      });
      if (error) throw new Error(error.message);
      if (client === supabase) workspaceGuard.assertAccount(uid);
      if (!data || data.status !== 'read' || !Number.isSafeInteger(Number(data.revision)) || Number(data.revision) < 0) {
        throw new Error('استجابة غير صالحة لقراءة السجل.');
      }
      return { ...data, revision: Number(data.revision) } as ReadReply;
    },
    async mutate(request) {
      await requireSyncIdentity(uid, client);
      const send = (payload: Record<string, unknown> | null) =>
        client.rpc('sync_apply_mutation', {
          p_table: request.table, p_id: request.id, p_action: request.action,
          p_data: payload, p_expected_revision: request.expectedRevision, p_operation_id: request.operationId,
        });
      let { data, error } = await send(request.data);
      // Graceful backward compatibility before local migration 20261230050000_work_custom_fields.sql is applied
      if (
        error &&
        /Unknown or generated payload column/i.test(error.message ?? '') &&
        request.data &&
        ('custom_fields' in request.data || 'custom_field_values' in request.data)
      ) {
        const stripped = { ...request.data };
        delete stripped.custom_fields;
        delete stripped.custom_field_values;
        if (request.table === 'life_tasks' && Number(stripped.client_data_version ?? 0) >= 7) {
          stripped.client_data_version = 6;
        }
        ({ data, error } = await send(stripped));
      }
      if (error) throw new Error(error.message);
      if (client === supabase) workspaceGuard.assertAccount(uid);
      if (!data || !['applied', 'conflict'].includes(data.status) || !Number.isSafeInteger(Number(data.revision)) || Number(data.revision) < 0) throw new Error('استجابة غير صالحة لتأكيد المزامنة.');
      return { ...data, revision: Number(data.revision) } as MutationReply;
    },
  };
}
