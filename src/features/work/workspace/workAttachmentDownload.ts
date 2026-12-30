import { getAttachmentSignedUrl } from '../../../db/taskAttachmentStorage';

export interface DownloadableAttachment {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function sanitizeZipEntryName(rawName: string): string {
  const cleaned = (rawName || 'attachment')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'attachment';
}

function sanitizeZipEntryPath(rawPath: string): string {
  const normalized = (rawPath || 'entry')
    .replace(/\\/g, '/')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"|?*\u0000-\u001F]/g, '_')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..')
    .join('/');
  return normalized || 'entry';
}

function deduplicateZipName(name: string, used: Set<string>, preservePaths = false): string {
  const base = preservePaths ? sanitizeZipEntryPath(name) : sanitizeZipEntryName(name);
  if (!used.has(base.toLowerCase())) {
    used.add(base.toLowerCase());
    return base;
  }
  const dotIdx = base.lastIndexOf('.');
  const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const ext = dotIdx > 0 ? base.slice(dotIdx) : '';
  let n = 2;
  while (used.has(`${stem} (${n})${ext}`.toLowerCase())) {
    n += 1;
  }
  const next = `${stem} (${n})${ext}`;
  used.add(next.toLowerCase());
  return next;
}

function writeDosDateTime(view: DataView, offset: number, date: Date): void {
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const year = Math.max(1980, date.getFullYear());
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  view.setUint16(offset, dosTime, true);
  view.setUint16(offset + 2, dosDate, true);
}

/**
 * Zero-dependency UTF-8 ZIP (STORE method) builder.
 * Sets general-purpose flag bit 11 (0x0800) so Arabic filenames extract cleanly
 * on Windows Explorer, macOS Finder, and mobile archive apps.
 */
export function buildZipBytes(
  entries: ZipEntryInput[],
  now = new Date(),
  options?: { preservePaths?: boolean }
): Uint8Array {
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = deduplicateZipName(entry.name, usedNames, Boolean(options?.preservePaths));
    const nameBytes = encoder.encode(safeName);
    const data = entry.data;
    const checksum = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Method: STORE (no re-compression needed for images/docs)
    writeDosDateTime(lv, 10, now);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cv.setUint16(10, 0, true); // Method: STORE
    writeDosDateTime(cv, 12, now);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra field length
    cv.setUint16(32, 0, true); // File comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

export function buildZipBlob(entries: ZipEntryInput[]): Blob {
  const bytes = buildZipBytes(entries);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([buffer], { type: 'application/zip' });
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

/**
 * Fetches attachments (max 4 in parallel) and packages them into a single UTF-8 .zip download.
 */
export async function downloadAttachmentsAsZip(
  attachments: DownloadableAttachment[],
  zipFileName?: string
): Promise<{ succeeded: number; failed: number }> {
  if (attachments.length === 0) return { succeeded: 0, failed: 0 };

  const entries: ZipEntryInput[] = [];
  let failed = 0;
  const concurrency = 4;

  for (let i = 0; i < attachments.length; i += concurrency) {
    const batch = attachments.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (att) => {
        try {
          const url = await getAttachmentSignedUrl(att.storagePath);
          if (!url) return null;
          const res = await fetch(url);
          if (!res.ok) return null;
          const buf = await res.arrayBuffer();
          return { name: att.name || 'attachment', data: new Uint8Array(buf) };
        } catch {
          return null;
        }
      })
    );
    for (const item of results) {
      if (item) entries.push(item);
      else failed += 1;
    }
  }

  if (entries.length === 0) {
    return { succeeded: 0, failed };
  }

  const zipBlob = buildZipBlob(entries);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const finalName = zipFileName?.trim() || `work-attachments-${dateStamp}.zip`;
  const objUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = finalName.endsWith('.zip') ? finalName : `${finalName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);

  return { succeeded: entries.length, failed };
}
