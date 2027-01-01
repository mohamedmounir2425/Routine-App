import { isSupabaseConfigured, supabase } from '../lib/supabase';

let claimedUserId: string | null = null;
let inflightClaim: { userId: string; promise: Promise<void> } | null = null;

export function resetClaimedShareGrants(): void {
  claimedUserId = null;
  inflightClaim = null;
}

export async function claimPendingShareGrantsOnce(userId: string, force = false): Promise<void> {
  if (!userId || !isSupabaseConfigured()) return;
  if (!force && claimedUserId === userId) return;
  if (!force && inflightClaim && inflightClaim.userId === userId) {
    return inflightClaim.promise;
  }
  let promise!: Promise<void>;
  promise = (async () => {
    try {
      await supabase.rpc('claim_pending_share_grants');
      claimedUserId = userId;
    } catch {
      // Optional RPC: safe to ignore if offline or migration not applied yet.
    } finally {
      if (inflightClaim?.promise === promise) inflightClaim = null;
    }
  })();
  inflightClaim = { userId, promise };
  return promise;
}
