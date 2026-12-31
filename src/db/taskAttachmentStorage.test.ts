import {
  computeBytesFallbackHash,
  resolveSmartAttachmentName,
} from './taskAttachmentStorage';

type TestResult = { name: string; passed: boolean; error?: string };

function expectEqual(actual: unknown, expected: unknown, label: string): TestResult {
  const passed = actual === expected;
  return passed
    ? { name: label, passed: true }
    : { name: label, passed: false, error: `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}` };
}

export function runTaskAttachmentStorageTests(): TestResult[] {
  return [
    expectEqual(
      resolveSmartAttachmentName('image.png', 'png', 'تصميم صفحات الادمن', []),
      'تصميم صفحات الادمن #1.png',
      'auto-names pasted image.png with Arabic task title'
    ),
    expectEqual(
      resolveSmartAttachmentName('blob', 'webp', 'Fix table estimate', ['Fix table estimate #1.webp']),
      'Fix table estimate #2.webp',
      'increments index to avoid collisions across existing attachments'
    ),
    expectEqual(
      resolveSmartAttachmentName('screenshot.png', 'png', 'Super long task title that should truncate cleanly at word boundary', []),
      'Super long task title that #1.png',
      'truncates long task title cleanly on word boundary'
    ),
    expectEqual(
      resolveSmartAttachmentName('', 'jpg', 'Report:/Draft*2026?', []),
      'Report Draft 2026 #1.jpg',
      'sanitizes forbidden filename characters and handles empty name'
    ),
    expectEqual(
      resolveSmartAttachmentName('image.jpg', '.JPG', '', []),
      'Attachment #1.jpg',
      'falls back to Attachment base when task title is empty and normalizes ext'
    ),
    expectEqual(
      resolveSmartAttachmentName('invoice-q4.pdf', 'pdf', 'Billing task', ['Billing task #1.pdf']),
      'invoice-q4.pdf',
      'preserves meaningful user-provided filenames untouched'
    ),
    expectEqual(
      computeBytesFallbackHash(new Uint8Array([1, 2, 3, 4])) ===
        computeBytesFallbackHash(new Uint8Array([1, 2, 3, 4])),
      true,
      'computeBytesFallbackHash produces deterministic hash for identical bytes'
    ),
    expectEqual(
      computeBytesFallbackHash(new Uint8Array([1, 2, 3, 4])) !==
        computeBytesFallbackHash(new Uint8Array([1, 2, 3, 5])),
      true,
      'computeBytesFallbackHash distinguishes different bytes'
    ),
  ];
}
