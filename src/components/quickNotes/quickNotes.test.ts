import { db } from '../../db/database';
import {
  addQuickNoteImage,
  convertLinesToTasksBatch,
  convertQuickNoteToTask,
  convertSelectionToTask,
  countQuickNoteImages,
  createQuickNote,
  deleteQuickNote,
  deleteQuickNoteImage,
  emptyArchivedQuickNotes,
  getQuickNoteImagesForNote,
  listQuickNotes,
  pruneEmptyQuickNotes,
  updateQuickNote,
} from '../../db/quickNoteQueries';
import { getLocalDateString } from '../../utils/dateUtils';
import {
  MAX_QUICK_NOTE_IMAGES,
  decodeQuickNoteDest,
  deriveTaskFromQuickNote,
  deriveTaskFromSelection,
  encodeQuickNoteDest,
  extractActionableLinesFromText,
  extractSubtasksFromMarkdownContent,
  filterAndSortQuickNotes,
  formatQuickNoteMarkdown,
  formatQuickNotePlain,
  getFriendlySpaceLabel,
  isQuickNoteEmpty,
  resolveFriendlySpaceFromPathname,
  textLinesToChecklist,
} from './quickNotesEngine';
import {
  QUICK_NOTES_DOCK_MAX_W,
  QUICK_NOTES_DOCK_MIN_W,
  clampDockWidth,
  clampFloatingRect,
  computeDefaultFloatingRect,
  computeQuickNotesSnapRect,
  loadQuickNotesWindowPrefs,
  nextQuickNotesSnapModeFromArrow,
  resolveQuickNotesArrowShortcut,
  saveQuickNotesWindowPrefs,
} from './quickNotesWindowPrefs';

function makeDummyImageBlob(label: string): Blob {
  return new Blob([`fake-img-${label}`], { type: 'image/webp' });
}

export async function runQuickNotesTests(): Promise<Array<{ name: string; passed: boolean }>> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // 1. Friendly Arabic/English space context (never raw URL paths)
  check(
    'quickNotes: resolves friendly space names without leaking URL paths',
    resolveFriendlySpaceFromPathname('/work/tasks') === 'work' &&
      resolveFriendlySpaceFromPathname('/home/recipes') === 'home' &&
      resolveFriendlySpaceFromPathname('/health/exercises') === 'health' &&
      resolveFriendlySpaceFromPathname('/unknown') === undefined &&
      getFriendlySpaceLabel('work', 'ar') === 'العمل' &&
      getFriendlySpaceLabel('health', 'ar') === 'الصحة' &&
      getFriendlySpaceLabel('home', 'en') === 'Home' &&
      !String(getFriendlySpaceLabel('work', 'ar')).includes('/')
  );

  // 2. Filtering & Pin sorting across title, body, checklist, and space label
  const baseNotes = [
    {
      id: 'n1',
      title: 'مراجعة التصميم',
      content: 'تعديل الألوان',
      checklist: [{ id: 'c1', text: 'إرسال للعميل', isDone: false }],
      imageIds: [],
      color: 'default' as const,
      isPinned: false,
      isArchived: false,
      spaceId: 'work' as const,
      createdAt: '2026-12-31T08:00:00Z',
      updatedAt: '2026-12-31T10:00:00Z',
    },
    {
      id: 'n2',
      title: 'قائمة مشتريات',
      content: '',
      checklist: [{ id: 'c2', text: 'حليب وزبدة', isDone: true }],
      imageIds: [],
      color: 'amber' as const,
      isPinned: true,
      isArchived: false,
      spaceId: 'home' as const,
      createdAt: '2026-12-31T07:00:00Z',
      updatedAt: '2026-12-31T07:30:00Z',
    },
    {
      id: 'n3',
      title: 'ملاحظة مؤرشفة',
      content: 'تفاصيل قديمة',
      checklist: [],
      imageIds: [],
      color: 'default' as const,
      isPinned: false,
      isArchived: true,
      spaceId: 'health' as const,
      createdAt: '2026-12-30T07:00:00Z',
      updatedAt: '2026-12-30T08:00:00Z',
    },
  ];
  check(
    'quickNotes: filterAndSortQuickNotes pins first, separates archive, and searches checklist & space label',
    filterAndSortQuickNotes(baseNotes, { tab: 'active' }).map((n) => n.id).join(',') === 'n2,n1' &&
      filterAndSortQuickNotes(baseNotes, { tab: 'archived' }).map((n) => n.id).join(',') === 'n3' &&
      filterAndSortQuickNotes(baseNotes, { tab: 'active', query: 'حليب' }).map((n) => n.id).join(',') === 'n2' &&
      filterAndSortQuickNotes(baseNotes, { tab: 'active', query: 'العمل' }).map((n) => n.id).join(',') === 'n1'
  );

  // 3. Copy formatters (Plain & Markdown/AI)
  const plainOut = formatQuickNotePlain(baseNotes[1]);
  const mdOut = formatQuickNoteMarkdown(
    { ...baseNotes[0], imageIds: ['img1', 'img2'] },
    { lang: 'ar' }
  );
  check(
    'quickNotes: plain copy and Markdown/AI copy format checklists and image count cleanly',
    plainOut.includes('قائمة مشتريات') &&
      plainOut.includes('☑ حليب وزبدة') &&
      mdOut.startsWith('## مراجعة التصميم') &&
      mdOut.includes('> المساحة: العمل') &&
      mdOut.includes('- [ ] إرسال للعميل') &&
      mdOut.includes('2 صورة مرفقة')
  );

  // 4. Task conversion mapper & textLinesToChecklist
  const derivedTask = deriveTaskFromQuickNote(
    {
      ...baseNotes[0],
      title: '',
      content: 'السطر الأول للمهمة\nتفاصيل إضافية مهمة',
      checklist: textLinesToChecklist('- خطوة أولى\n- خطوة ثانية'),
    },
    { spaceId: 'work', workstreamId: 'ws-1', projectId: 'proj-1' }
  );
  check(
    'quickNotes: deriveTaskFromQuickNote maps title fallback, description, subtasks, and work destination',
    derivedTask.title === 'السطر الأول للمهمة' &&
      Boolean(derivedTask.description?.includes('تفاصيل إضافية مهمة')) &&
      derivedTask.subtasks?.length === 2 &&
      derivedTask.spaceId === 'work' &&
      derivedTask.workstreamId === 'ws-1' &&
      derivedTask.projectId === 'proj-1' &&
      derivedTask.sourceType === 'project'
  );

  // 5. Dexie persistence, 10-image cap, and strict zero-orphan cleanup
  await db.quickNotes.clear();
  await db.quickNoteImages.clear();
  await db.tasks.clear();
  await db.dayPlans.clear();

  const noteA = await createQuickNote({ title: 'نشطة بالصور', spaceId: 'work' });
  const noteB = await createQuickNote({ title: 'ستؤرشف', spaceId: 'home' });

  for (let i = 0; i < 8; i += 1) {
    await addQuickNoteImage(noteA.id, makeDummyImageBlob(`a${i}`), `a${i}.webp`);
  }
  const imgB1 = await addQuickNoteImage(noteB.id, makeDummyImageBlob('b1'), 'b1.webp');
  await addQuickNoteImage(noteB.id, makeDummyImageBlob('b2'), 'b2.webp');

  let capBlocked = false;
  try {
    await addQuickNoteImage(noteA.id, makeDummyImageBlob('overflow'), 'overflow.webp');
  } catch {
    capBlocked = true;
  }
  const countAtCap = await countQuickNoteImages();

  // Delete one image -> frees slot
  await deleteQuickNoteImage(noteB.id, imgB1.id);
  const countAfterSingleDel = await countQuickNoteImages();

  check(
    'quickNotes DB: enforces 10-image global cap and frees slot on image delete',
    capBlocked && countAtCap === MAX_QUICK_NOTE_IMAGES && countAfterSingleDel === MAX_QUICK_NOTE_IMAGES - 1
  );

  // Archive noteB and empty archive -> removes noteB and its remaining image, keeps noteA and its 8 images
  await updateQuickNote(noteB.id, { isArchived: true });
  const emptied = await emptyArchivedQuickNotes();
  const remainingNotes = await listQuickNotes();
  const remainingImagesA = await getQuickNoteImagesForNote(noteA.id);
  const remainingTotalImgs = await countQuickNoteImages();
  check(
    'quickNotes DB: emptyArchivedQuickNotes purges archived notes and blobs while preserving active note',
    emptied.deletedNotes === 1 &&
      emptied.deletedImages === 1 &&
      remainingNotes.length === 1 &&
      remainingNotes[0].id === noteA.id &&
      remainingImagesA.length === 8 &&
      remainingTotalImgs === 8
  );

  // Convert noteA -> creates task + DayPlan entry + deletes noteA & all 8 blobs
  const converted = await convertQuickNoteToTask({
    note: remainingNotes[0],
    spaceId: 'work',
    addToDailyPlan: true,
    afterConvert: 'delete',
    ownerUserId: null,
  });
  const storedTask = await db.tasks.get(converted.task.id);
  const todayPlan = await db.dayPlans.get(getLocalDateString());
  const finalNoteCount = (await listQuickNotes()).length;
  const finalImgCount = await countQuickNoteImages();
  check(
    'quickNotes DB: convertQuickNoteToTask creates task, adds to DayPlan, and cleans blobs on delete',
    Boolean(storedTask) &&
      Boolean(todayPlan?.selectedItems?.some((i) => i.sourceType === 'task' && i.taskId === converted.task.id)) &&
      converted.skippedAttachmentCount === 8 &&
      finalNoteCount === 0 &&
      finalImgCount === 0
  );

  // Delete note directly cleans blobs
  const noteC = await createQuickNote({ title: 'حذف مباشر' });
  await addQuickNoteImage(noteC.id, makeDummyImageBlob('c1'), 'c1.webp');
  const deletedImgs = await deleteQuickNote(noteC.id);
  check(
    'quickNotes DB: deleteQuickNote removes attached image blobs immediately',
    deletedImgs === 1 && (await countQuickNoteImages()) === 0
  );

  // 6. Draft-first empty detection, markdown extraction, selection & batch conversion
  const mdSubtasks = extractSubtasksFromMarkdownContent(
    'مقدمة قصيرة\n- [ ] تجهيز الملف\n- [x] مراجعة العميل'
  );
  const bulletSubtasks = extractSubtasksFromMarkdownContent('- خطوة 1\n- خطوة 2');
  const actionable = extractActionableLinesFromText('# عنوان\n- فكرة أولى\n- [ ] فكرة ثانية');
  const singleSel = deriveTaskFromSelection('- مهمة واحدة محددة', { spaceId: 'work' });
  const multiSel = deriveTaskFromSelection('عنوان مختار\n- [ ] نقطة فرعية', {
    spaceId: 'work',
    projectId: 'p1',
  });
  check(
    'quickNotes: isQuickNoteEmpty, markdown subtasks, selection, and actionable line extraction work accurately',
    isQuickNoteEmpty({ title: '  ', content: '\n', checklist: [], imageIds: [] }) === true &&
      isQuickNoteEmpty({ title: '', content: '', checklist: [], imageIds: ['img1'] }) === false &&
      mdSubtasks.length === 2 &&
      mdSubtasks[1].isCompleted === true &&
      bulletSubtasks.length === 2 &&
      actionable.join(',') === 'فكرة أولى,فكرة ثانية' &&
      singleSel.title === 'مهمة واحدة محددة' &&
      singleSel.description === undefined &&
      multiSel.title === 'عنوان مختار' &&
      multiSel.subtasks?.length === 1
  );

  await db.quickNotes.clear();
  await db.quickNoteImages.clear();
  await db.tasks.clear();
  await db.dayPlans.clear();

  await createQuickNote({ title: '  ', content: '' });
  const keptNote = await createQuickNote({
    title: 'أفكار السبرينت',
    content: '- تحسين الأداء\n- مراجعة التصميم\n- كتابة الاختبارات',
  });
  const prunedCount = await pruneEmptyQuickNotes();
  const afterPrune = await listQuickNotes();

  const selResult = await convertSelectionToTask({
    note: keptNote,
    selectedText: 'مهمة سريعة من فقرة محددة',
    spaceId: 'work',
    addToDailyPlan: true,
  });
  const noteStillThere = await db.quickNotes.get(keptNote.id);

  const batchResult = await convertLinesToTasksBatch({
    note: keptNote,
    spaceId: 'work',
    addToDailyPlan: true,
    afterConvert: 'keep',
  });
  const dayPlanAfterBatch = await db.dayPlans.get(getLocalDateString());
  check(
    'quickNotes DB: pruneEmptyQuickNotes, convertSelectionToTask, and convertLinesToTasksBatch work cleanly',
    prunedCount === 1 &&
      afterPrune.length === 1 &&
      Boolean(await db.tasks.get(selResult.task.id)) &&
      Boolean(noteStillThere) &&
      batchResult.count === 3 &&
      (dayPlanAfterBatch?.selectedItems?.length ?? 0) === 4
  );

  // 7. Window prefs geometry clamping, snap layouts, arrow shortcuts, shared destination encoding & persistence
  const clampedFloat = clampFloatingRect({ x: -500, y: 9999, width: 100, height: 100 }, 1280, 720);
  const defFloat = computeDefaultFloatingRect(1280, 720);
  const topRightSnap = computeQuickNotesSnapRect('top-right', 1200, 800, defFloat);
  const bottomLeftSnap = computeQuickNotesSnapRect('bottom-left', 1200, 800, defFloat);
  const maxSnap = computeQuickNotesSnapRect('maximized', 1200, 800, defFloat);
  const arrowFromDockLeft = resolveQuickNotesArrowShortcut(
    { mode: 'dock-left', snapMode: 'floating', dockWidth: 420, floatingRect: defFloat },
    'up'
  );
  const sharedEncoded = encodeQuickNoteDest({
    spaceId: 'work',
    sharedOwnerId: 'owner-1',
    workstreamId: 'ws-9',
    projectId: 'proj-3',
  });
  const sharedDecoded = decodeQuickNoteDest(sharedEncoded);
  saveQuickNotesWindowPrefs({
    mode: 'dock-right',
    snapMode: 'bottom-right',
    dockWidth: 510,
    floatingRect: { x: 40, y: 50, width: 460, height: 560 },
  });
  const loadedPrefs = loadQuickNotesWindowPrefs('dock-left');
  check(
    'quickNotesWindowPrefs: clamps dock width, snaps halves/quarters/max, handles Alt+Shift arrows, encodes shared dests, and persists prefs',
    clampDockWidth(100, 1400) === QUICK_NOTES_DOCK_MIN_W &&
      clampDockWidth(999, 1400) === QUICK_NOTES_DOCK_MAX_W &&
      clampDockWidth(600, 800) === 480 &&
      clampedFloat.x >= 12 &&
      clampedFloat.width === 360 &&
      clampedFloat.height === 420 &&
      defFloat.x >= 12 &&
      topRightSnap.x === 600 &&
      topRightSnap.y === 0 &&
      topRightSnap.width === 600 &&
      topRightSnap.height === 400 &&
      bottomLeftSnap.x === 0 &&
      bottomLeftSnap.y === 400 &&
      maxSnap.width === 1200 &&
      maxSnap.height === 800 &&
      nextQuickNotesSnapModeFromArrow('floating', 'up') === 'maximized' &&
      arrowFromDockLeft.mode === 'floating' &&
      arrowFromDockLeft.snapMode === 'top-left' &&
      sharedDecoded.sharedOwnerId === 'owner-1' &&
      sharedDecoded.workstreamId === 'ws-9' &&
      sharedDecoded.projectId === 'proj-3' &&
      loadedPrefs.mode === 'dock-right' &&
      loadedPrefs.snapMode === 'bottom-right' &&
      loadedPrefs.dockWidth === 510 &&
      loadedPrefs.floatingRect.x === 40
  );

  await db.quickNotes.clear();
  await db.quickNoteImages.clear();
  await db.tasks.clear();
  await db.dayPlans.clear();

  return results;
}
