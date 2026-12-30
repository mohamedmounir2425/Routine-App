import { getAttachmentSignedUrl } from '../../../db/taskAttachmentStorage';

export interface DownloadableAttachment {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
}

/**
 * Downloads a single task attachment via signed URL → Blob (forcing browser save dialog),
 * falling back to opening the signed URL in a new tab if CORS blocks Blob fetch.
 */
export async function downloadTaskAttachment(
  attachment: DownloadableAttachment,
  preloadedUrl?: string | null
): Promise<boolean> {
  const url = preloadedUrl ?? (await getAttachmentSignedUrl(attachment.storagePath));
  if (!url) return false;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = attachment.name || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    return true;
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
}

/**
 * Downloads multiple task attachments sequentially to stay friendly with browser
 * popup/download limits and Supabase Free Tier bandwidth.
 */
export async function downloadAllTaskAttachments(
  attachments: DownloadableAttachment[]
): Promise<{ succeeded: number; failed: number }> {
  let succeeded = 0;
  let failed = 0;
  for (const att of attachments) {
    const ok = await downloadTaskAttachment(att);
    if (ok) succeeded += 1;
    else failed += 1;
    await new Promise((r) => window.setTimeout(r, 180));
  }
  return { succeeded, failed };
}
