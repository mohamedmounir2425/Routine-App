import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import tailwindcss from '@tailwindcss/vite';

// Optional tooling: use an installed Playwright or the desktop bundled module.
const { chromium } = await import(process.env.HEALTH_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({
  configFile: false, envFile: false,
  server: { host: '127.0.0.1', port: 5198, strictPort: true },
  esbuild: { jsx: 'automatic' },
  define: { 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '""' },
  plugins: [tailwindcss(), { name: 'health-regression-page', configureServer(vite) {
    vite.middlewares.use('/__health_test', (_req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html lang="ar" dir="rtl" class="dark"><body><div id="root"></div><script type="module" src="/scripts/health-ui-harness.jsx"></script></body></html>');
    });
  } }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: process.env.HEALTH_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Serve local fixtures through the runner; the isolated browser needs no network access.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1' || url.port !== '5198') return route.abort();
    const response = await fetch(url);
    const headers = Object.fromEntries(response.headers);
    delete headers['content-encoding'];
    delete headers['content-length'];
    await route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
  });
  await page.goto(`${server.resolvedUrls.local[0]}__health_test`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.healthTest));
  const mount = (mode, options) => page.evaluate(({ mode, options }) => window.healthTest.mount(mode, options), { mode, options });
  const act = (action, value) => page.evaluate(({ action, value }) => window.healthTest.act(action, value), { action, value });
  const snapshot = () => page.evaluate(() => window.healthTest.snapshot());
  const tick = async milliseconds => { await page.clock.runFor(milliseconds); await page.evaluate(() => Promise.resolve()); };

  await mount('builder');
  const name = page.getByPlaceholder('مثال: روتين الصباح، تقوية الظهر، لياقة عامة...');
  await name.fill('تعديلات محفوظة في المسودة');
  await act('library');
  assert.equal(await name.inputValue(), 'تعديلات محفوظة في المسودة');
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('button', { name: 'إنشاء تمرين جديد', exact: true }).click();
  await page.getByPlaceholder('مثال: إطالة أوتار الركبة، Bird Dog...').fill('تمرين جديد');
  await page.getByRole('button', { name: 'تكرارات (عدات)', exact: true }).click();
  await page.locator('input[type="number"]').last().fill('0');
  await page.getByRole('button', { name: 'حفظ التمرين', exact: true }).click();
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('button', { name: 'حفظ تعديلات الخطة', exact: true }).click();
  let state = await snapshot();
  assert.equal(state.closeCalls, 0);
  assert.equal(state.saveCalls, 1);
  assert.equal(state.saved.name, 'تعديلات محفوظة في المسودة');
  assert.equal(state.saved.sessions[0].items.length, 2);
  assert.equal(state.saved.sessions[0].items[1].mode, 'reps');
  assert.equal(state.saved.sessions[0].items[1].restSeconds, 0);
  await act('reject');
  await page.getByRole('alert').filter({ hasText: 'تعذر الحفظ التجريبي' }).waitFor();
  assert.equal((await snapshot()).closeCalls, 0);
  if (process.env.HEALTH_UI_SCREENSHOTS) {
    await mkdir(process.env.HEALTH_UI_SCREENSHOTS, { recursive: true });
    await page.screenshot({ path: join(process.env.HEALTH_UI_SCREENSHOTS, 'health-form-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: join(process.env.HEALTH_UI_SCREENSHOTS, 'health-form-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.getByRole('button', { name: 'حفظ تعديلات الخطة', exact: true }).click();
  await act('resolve');
  await page.waitForFunction(() => window.healthTest.snapshot().closeCalls === 1);
  console.log('PASS Browser: inline exercise preserves edited plan, repetitions and zero rest; failed save stays open and retry succeeds');

  await mount('add');
  await page.getByPlaceholder('مثال: إطالة أوتار الركبة، Bird Dog...').fill('تمرين بالعدات');
  await page.getByRole('button', { name: 'تكرارات (عدات)', exact: true }).click();
  await page.locator('input[type="number"]').last().fill('0');
  await page.getByRole('button', { name: 'حفظ التمرين', exact: true }).click();
  state = await snapshot();
  assert.equal(state.saved.durationSeconds, 0);
  assert.equal(state.saved.restAfterSeconds, 0);
  assert.equal(state.closeCalls, 0);
  await act('reject');
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByPlaceholder('مثال: إطالة أوتار الركبة، Bird Dog...').inputValue(), 'تمرين بالعدات');
  console.log('PASS Browser: exercise save waits and retains input on storage failure');

  await mount('player');
  if (process.env.HEALTH_UI_SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.HEALTH_UI_SCREENSHOTS, 'health-player-mobile.png'), fullPage: true });
  }
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('heading', { name: 'لم تُسجّل تمارين مكتملة' }).waitFor();
  await page.getByRole('button', { name: 'حفظ الجلسة وإغلاق ✓', exact: true }).click();
  state = await snapshot();
  assert.equal(state.saved.exercisesCompleted, 0);
  assert.equal(state.saved.status, 'partial');
  assert.equal(state.saved.prePainScore, undefined);
  assert.equal(state.saved.postPainScore, undefined);
  console.log('PASS Browser: skipping every exercise saves zero completion and no automatic pain scores');

  await page.clock.install();
  await mount('logic', { item: { mode: 'duration', durationSeconds: 5, sets: 2 } });
  await act('start');
  await tick(1100);
  const preparation = (await snapshot()).prep;
  await act('pause', true);
  await tick(2500);
  assert.equal((await snapshot()).prep, preparation);
  await act('pause', false);
  await tick(4000);
  state = await snapshot();
  assert.equal(state.prep, null);
  assert.ok(state.setTime < 5);
  await act('pause', true);
  const held = (await snapshot()).setTime;
  await tick(3000);
  assert.equal((await snapshot()).setTime, held);
  await act('pause', false);
  await tick(6000);
  state = await snapshot();
  assert.equal(state.set, 2);
  assert.equal(state.completed, 0);
  console.log('PASS Browser: preparation and set timer freeze on pause, then advance exactly one set under StrictMode');

  await mount('logic', { item: { mode: 'reps', reps: 10, sets: 1, sides: 'each' }, count: 2 });
  await act('rep');
  assert.equal((await snapshot()).side, 'left');
  assert.equal((await snapshot()).completed, 0);
  await act('rep');
  state = await snapshot();
  assert.equal(state.index, 1);
  assert.equal(state.phase, 'exercise');
  assert.equal(state.completed, 1);
  assert.equal(state.side, 'right');
  console.log('PASS Browser: repetitions complete both sides and zero rest advances without an extra rest screen');

  await mount('logic', { item: { mode: 'duration', durationSeconds: 5, sets: 1, sides: 'each' } });
  assert.equal((await snapshot()).mode, 'timed_sets');
  assert.equal((await snapshot()).side, 'right');
  await act('start');
  await tick(9500);
  assert.equal((await snapshot()).side, 'left');
  assert.equal((await snapshot()).completed, 0);
  console.log('PASS Browser: a single timed set still requires both configured sides');
  await mount('logic', { item: { mode: 'duration', durationSeconds: 8, sets: 2, sides: 'each', restSeconds: 4 }, count: 2 });
  await act('start'); await tick(5000); await act('pause', true);
  const checkpoint = (await snapshot()).persisted;
  await mount('logic', { item: { mode: 'duration', durationSeconds: 8, sets: 2, sides: 'each', restSeconds: 4 }, count: 2, initialSessionState: checkpoint });
  state = await snapshot();
  assert.equal(state.paused, true);
  assert.equal(state.setTime, checkpoint.tracker.setTimeLeft);
  assert.equal(state.side, checkpoint.tracker.currentSide);
  await tick(3000);
  assert.equal((await snapshot()).setTime, checkpoint.tracker.setTimeLeft);
  await act('pause', false); await tick(1100);
  assert.ok((await snapshot()).setTime < checkpoint.tracker.setTimeLeft);
  console.log('PASS Browser: a resumed set preserves its timer and side and stays paused until explicitly resumed');

  await mount('logic', { item: { mode: 'reps', reps: 10, sets: 1, restSeconds: 4 }, count: 2 });
  await act('rep'); await tick(1100);
  const restCheckpoint = (await snapshot()).persisted;
  await mount('logic', { item: { mode: 'reps', reps: 10, sets: 1, restSeconds: 4 }, count: 2, initialSessionState: restCheckpoint });
  assert.equal((await snapshot()).phase, 'rest');
  assert.equal((await snapshot()).rest, restCheckpoint.restTimeLeft);
  await tick(2000);
  assert.equal((await snapshot()).rest, restCheckpoint.restTimeLeft);
  await act('pause', false); await tick(4100);
  assert.equal((await snapshot()).index, 1);
  console.log('PASS Browser: resuming a rest keeps its remaining time and completed exercise');

  await mount('logic', { item: { mode: 'reps', reps: 10, sets: 1 } });
  await act('swap');
  const replacement = (await snapshot()).persisted;
  assert.equal(replacement.sessionItems[0].exerciseId, 'replacement');
  assert.equal(replacement.exercises[0].id, 'replacement');
  console.log('PASS Browser: a replacement is preserved in the actual session snapshot');

  await mount('player', { deferredSave: true });
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('button', { name: 'حفظ الجلسة وإغلاق ✓', exact: true }).click();
  await act('reject');
  await page.getByRole('alert').waitFor();
  assert.equal((await snapshot()).persisted.phase, 'completed');
  await page.getByRole('button', { name: 'حفظ الجلسة وإغلاق ✓', exact: true }).click();
  await act('resolve');
  assert.equal((await snapshot()).saveCalls, 2);
  console.log('PASS Browser: failed completion save retains the session and can be retried');
  assert.deepEqual(errors, [], `Browser errors: ${errors.join('; ')}`);
} finally {
  if (browser) await browser.close();
  await server.close();
}

