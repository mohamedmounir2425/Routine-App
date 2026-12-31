import {
  applyImageMention,
  applySlashCommand,
  computeCaretPopoverPosition,
  detectImageMentionQuery,
  detectLineRtlAtIndex,
  detectSlashQuery,
  handleRichTextBackspace,
  handleRichTextEnter,
  handleRichTextTab,
  parseInlineSegments,
  parseRichTextBlocks,
  toggleChecklistAtLine,
  toggleInlineWrap,
  toggleLinePrefix,
  transformRichTextOnInput,
} from './workRichText';

export function runWorkRichTextTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // 1. `- ` → `• `
  const b1 = transformRichTextOnInput('-', '- ', 2);
  check('workRichText: "- " converts to bullet "• "', b1?.value === '• ' && b1.selectionStart === 2);

  // 2. `* ` → `• `
  const b2 = transformRichTextOnInput('*', '* ', 2);
  check('workRichText: "* " converts to bullet "• "', b2?.value === '• ' && b2.selectionStart === 2);

  // 3. Nested `  - ` → `  ◦ ` and `    - ` → `    ▪ `
  const b3 = transformRichTextOnInput('  -', '  - ', 4);
  check('workRichText: indented "  - " converts to "  ◦ "', b3?.value === '  ◦ ' && b3.selectionStart === 4);
  const b4 = transformRichTextOnInput('    -', '    - ', 6);
  check('workRichText: deep "    - " converts to "    ▪ "', b4?.value === '    ▪ ' && b4.selectionStart === 6);

  // 4. `[] ` → `☐ ` and `[x] ` → `☑ `
  const c1 = transformRichTextOnInput('[]', '[] ', 3);
  check('workRichText: "[] " converts to "☐ "', c1?.value === '☐ ' && c1.selectionStart === 2);
  const c2 = transformRichTextOnInput('[x]', '[x] ', 4);
  check('workRichText: "[x] " converts to "☑ "', c2?.value === '☑ ' && c2.selectionStart === 2);

  // 5. Normal typing / multi-char paste ignored
  check('workRichText: normal space returns null', transformRichTextOnInput('hello', 'hello ', 6) === null);
  check('workRichText: multi-char paste returns null', transformRichTextOnInput('', '- item ', 7) === null);

  // 6. Enter continues bullets, numbered, checklists, quotes
  const e1 = handleRichTextEnter('• First', 7, 7);
  check('workRichText: Enter continues bullet item', e1?.value === '• First\n• ' && e1.selectionStart === 10);

  const e2 = handleRichTextEnter('1. First', 8, 8);
  check('workRichText: Enter increments numbered item', e2?.value === '1. First\n2. ' && e2.selectionStart === 12);

  const e3 = handleRichTextEnter('☑ Done', 6, 6);
  check('workRichText: Enter continues checklist as unchecked', e3?.value === '☑ Done\n☐ ' && e3.selectionStart === 9);

  const e4 = handleRichTextEnter('> Quote', 7, 7);
  check('workRichText: Enter continues quote', e4?.value === '> Quote\n> ' && e4.selectionStart === 10);

  // 7. Enter on empty item outdents or exits list
  const eOut = handleRichTextEnter('• One\n  ◦ ', 10, 10);
  check('workRichText: Enter on empty nested item outdents', eOut?.value === '• One\n• ' && eOut.selectionStart === 8);

  const eExit = handleRichTextEnter('• One\n• ', 8, 8);
  check('workRichText: Enter on empty root item exits list', eExit?.value === '• One\n' && eExit.selectionStart === 6);

  // 8. Backspace removes prefix / outdents
  const bsOut = handleRichTextBackspace('  ◦ ', 4, 4);
  check('workRichText: Backspace outdents nested bullet', bsOut?.value === '• ' && bsOut.selectionStart === 2);

  const bsExit = handleRichTextBackspace('• Text', 2, 2);
  check('workRichText: Backspace removes root bullet prefix', bsExit?.value === 'Text' && bsExit.selectionStart === 0);

  // 9. Tab / Shift+Tab on list lines vs plain lines
  check('workRichText: Tab returns null on plain line', handleRichTextTab('Hello world', 5, 5, false) === null);
  const tIn = handleRichTextTab('• Item', 6, 6, false);
  check('workRichText: Tab indents bullet and swaps glyph', tIn?.value === '  ◦ Item');
  const tOut = handleRichTextTab('  ◦ Item', 8, 8, true);
  check('workRichText: Shift+Tab outdents bullet and restores glyph', tOut?.value === '• Item');

  // 10. toggleLinePrefix (bullet, heading cycle, multi-line)
  const tp1 = toggleLinePrefix('Alpha\nBeta', 0, 10, 'bullet');
  check('workRichText: toggleLinePrefix applies bullets to selection', tp1.value === '• Alpha\n• Beta');
  const tp2 = toggleLinePrefix('• Alpha\n• Beta', 0, 14, 'bullet');
  check('workRichText: toggleLinePrefix removes bullets when all already bulleted', tp2.value === 'Alpha\nBeta');
  const th1 = toggleLinePrefix('Title', 5, 5, 'heading');
  const th2 = toggleLinePrefix(th1.value, th1.selectionStart, th1.selectionEnd, 'heading');
  const th3 = toggleLinePrefix(th2.value, th2.selectionStart, th2.selectionEnd, 'heading');
  const th4 = toggleLinePrefix(th3.value, th3.selectionStart, th3.selectionEnd, 'heading');
  check(
    'workRichText: heading cycles none → # → ## → ### → none',
    th1.value === '# Title' && th2.value === '## Title' && th3.value === '### Title' && th4.value === 'Title'
  );

  // 11. toggleInlineWrap
  const w1 = toggleInlineWrap('hello world', 6, 11, '**');
  check('workRichText: toggleInlineWrap wraps bold', w1.value === 'hello **world**');
  const w2 = toggleInlineWrap(w1.value, w1.selectionStart, w1.selectionEnd, '**');
  check('workRichText: toggleInlineWrap unwraps outer bold markers', w2.value === 'hello world');
  const w3 = toggleInlineWrap('**bold**', 2, 6, '*');
  check('workRichText: toggleInlineWrap applies italic inside bold without unwrapping', w3.value === '***bold***');

  // 11b. Leading newline edge case (pos === 0)
  const leadBullet = toggleLinePrefix('\nhello', 0, 0, 'bullet');
  check('workRichText: toggleLinePrefix works on leading empty line', leadBullet.value === '• \nhello');

  // 12. Slash query detection and application
  const sq = detectSlashQuery('Intro\n/bul', 10);
  check('workRichText: detectSlashQuery matches command at line start', sq?.startIndex === 6 && sq.query === 'bul');
  check('workRichText: detectSlashQuery ignores URL slash', detectSlashQuery('https://example.com', 19) === null);
  const sa = applySlashCommand('Intro\n/bul', 6, 10, 'bullet');
  check('workRichText: applySlashCommand replaces /bul with "• "', sa.value === 'Intro\n• ' && sa.selectionStart === 8);
  const sc = applySlashCommand('/code', 0, 5, 'code');
  check('workRichText: applySlashCommand places caret inside code block', sc.value === '```\n\n```' && sc.selectionStart === 4);

  // 13. toggleChecklistAtLine
  const clText = '☐ Step 1\n- [x] Step 2\nPlain';
  const cl1 = toggleChecklistAtLine(clText, 0);
  const cl2 = toggleChecklistAtLine(cl1, 1);
  check('workRichText: toggleChecklistAtLine toggles exact line', cl2 === '☑ Step 1\n- [ ] Step 2\nPlain');

  // 14. Block & inline parser (mixed Arabic + English + task reference)
  const sample = '# عنوان\n• بند أول\n  ◦ بند فرعي\n☐ مهمة [[task:t1|Launch]]\n> ملاحظة\n---\n```\nconst x = 1;\n```';
  const blocks = parseRichTextBlocks(sample);
  check(
    'workRichText: parseRichTextBlocks parses all block types',
    blocks.length === 7 &&
      blocks[0].type === 'heading' &&
      blocks[1].type === 'bullet' &&
      blocks[1].depth === 0 &&
      blocks[2].type === 'bullet' &&
      blocks[2].depth === 1 &&
      blocks[3].type === 'checklist' &&
      blocks[3].lineIndex === 3 &&
      blocks[4].type === 'quote' &&
      blocks[5].type === 'divider' &&
      blocks[6].type === 'code'
  );

  const inlineSegs = parseInlineSegments('Read **bold** and *italic* with `code` [[task:t9|API]] @[مراجعة التصميم #1.webp] @ali https://example.com');
  check(
    'workRichText: parseInlineSegments handles formatting, task ref, image ref, mention, link',
    inlineSegs.some((s) => s.type === 'bold' && s.text === 'bold') &&
      inlineSegs.some((s) => s.type === 'italic' && s.text === 'italic') &&
      inlineSegs.some((s) => s.type === 'code' && s.text === 'code') &&
      inlineSegs.some((s) => s.type === 'task' && s.taskId === 't9' && s.title === 'API') &&
      inlineSegs.some((s) => s.type === 'image_ref' && s.name === 'مراجعة التصميم #1.webp') &&
      inlineSegs.some((s) => s.type === 'mention' && s.text === '@ali') &&
      inlineSegs.some((s) => s.type === 'link' && s.url === 'https://example.com')
  );

  // 15. Image mention query detection and application
  const mq = detectImageMentionQuery('راجع الصورة @مراجعة', 19);
  const mqInvalid = detectImageMentionQuery('user@example.com', 16);
  const mqApplied = applyImageMention('راجع @مراجعة', 5, 12, 'مراجعة التصميم #1.webp');
  check(
    'workRichText: detectImageMentionQuery and applyImageMention support Arabic filenames with spaces and #',
    mq?.startIndex === 12 &&
      mq.query === 'مراجعة' &&
      mqInvalid === null &&
      mqApplied.value === 'راجع @[مراجعة التصميم #1.webp] ' &&
      mqApplied.selectionStart === mqApplied.value.length
  );

  // 16. Caret popover positioning & per-line RTL detection
  const ltrBelow = computeCaretPopoverPosition({
    caretLeft: 120,
    caretRight: 130,
    caretTop: 200,
    caretBottom: 220,
    menuWidth: 288,
    menuHeight: 180,
    viewportWidth: 1280,
    viewportHeight: 800,
    isRtl: false,
  });
  check(
    'workRichText: computeCaretPopoverPosition opens below aligned to caretLeft for LTR',
    ltrBelow.placement === 'below' && ltrBelow.left === 120 && ltrBelow.top === 226
  );

  const rtlClamped = computeCaretPopoverPosition({
    caretLeft: 100,
    caretRight: 110,
    caretTop: 200,
    caretBottom: 220,
    menuWidth: 288,
    menuHeight: 180,
    viewportWidth: 1280,
    viewportHeight: 800,
    isRtl: true,
  });
  const rtlAligned = computeCaretPopoverPosition({
    caretLeft: 700,
    caretRight: 710,
    caretTop: 200,
    caretBottom: 220,
    menuWidth: 288,
    menuHeight: 180,
    viewportWidth: 1280,
    viewportHeight: 800,
    isRtl: true,
  });
  check(
    'workRichText: computeCaretPopoverPosition aligns right edge for RTL and clamps to margin',
    rtlAligned.left === 710 - 288 && rtlClamped.left === 8
  );

  const flippedAbove = computeCaretPopoverPosition({
    caretLeft: 300,
    caretRight: 310,
    caretTop: 720,
    caretBottom: 740,
    menuWidth: 288,
    menuHeight: 180,
    viewportWidth: 1280,
    viewportHeight: 800,
    isRtl: false,
  });
  check(
    'workRichText: computeCaretPopoverPosition flips above near bottom of viewport',
    flippedAbove.placement === 'above' && flippedAbove.top === 720 - 6 - 180
  );

  check(
    'workRichText: detectLineRtlAtIndex detects Arabic, English, and neutral fallback',
    detectLineRtlAtIndex('Hello world\nمرحبا @', 18, false) === true &&
      detectLineRtlAtIndex('مرحبا\nHello @', 12, true) === false &&
      detectLineRtlAtIndex('123 @', 4, true) === true &&
      detectLineRtlAtIndex('123 @', 4, false) === false
  );

  return results;
}
