import { buildZipBytes } from './workAttachmentDownload';

type TestResult = { name: string; passed: boolean; error?: string };

export function runWorkAttachmentDownloadTests(): TestResult[] {
  const results: TestResult[] = [];
  const check = (name: string, passed: boolean, error?: string) =>
    results.push(passed ? { name, passed: true } : { name, passed: false, error });

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const bytes = buildZipBytes([
    { name: 'صورة #1.png', data: enc.encode('hello-arabic') },
    { name: 'report.txt', data: enc.encode('abc') },
    { name: 'report.txt', data: enc.encode('xyz') },
  ]);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const localSig = view.getUint32(0, true);
  const utf8Flag = view.getUint16(6, true);
  const eocdSig = view.getUint32(bytes.length - 22, true);
  const entryCount = view.getUint16(bytes.length - 12, true);
  const zipText = dec.decode(bytes);

  check('buildZipBytes writes valid local header and EOCD signatures', localSig === 0x04034b50 && eocdSig === 0x06054b50);
  check('buildZipBytes sets UTF-8 filename flag and stores 3 entries', (utf8Flag & 0x0800) !== 0 && entryCount === 3);
  check(
    'buildZipBytes preserves Arabic UTF-8 filename and deduplicates collisions',
    zipText.includes('صورة #1.png') && zipText.includes('report.txt') && zipText.includes('report (2).txt'),
    `count=${entryCount}`
  );

  return results;
}
