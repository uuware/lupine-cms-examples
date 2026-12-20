/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The money book as an app, inside a native shell built with --test: the pages come from the server (npm run dev on
// this computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A new member signs up (each run its
// own), fills in the examples (the charts), adds an entry with the form, sees it in the month and opens it, and sees
// the budgets and the recurring entries.
import { runApp } from 'lupine.native.core/native';
import { Platform, windowInfo } from 'lupine.native.core';
import { clearCmsCache, cmsData, cmsMember, navigator, shownPage } from 'lupine.cms';
import { App } from './app';

const act = (id: string, action: string, arg?: unknown) => __lupine.test!(id, action, arg);
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const exists = (id: string) => act(id, 'x') !== '<missing>';
const text = (id: string) => String(act(id, 'text'));
const until = async (ok: () => boolean, ms = 3000) => {
  for (let i = 0; i < ms / 50 && !ok(); i++) await sleep(50);
  return ok();
};

let passed = 0;
let failed = 0;
const check = (name: string, actual: unknown, expected: unknown) => {
  const ok = actual === expected;
  if (ok) passed++;
  else failed++;
  console.log(`TEST ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
};
const desktop = Platform.OS === 'macos' || Platform.OS === 'windows';
/** The script that runs the test takes a picture; desktops do it themselves. */
const shot = async (name: string) => {
  await sleep(300);
  if (desktop) act('', 'screenshot', `shot-${name}.png`);
  console.log(`SHOT ${name}`);
  await sleep(desktop ? 50 : 2500);
};
const press = async (id: string, wait = 600) => {
  check(`press ${id}`, (await until(() => exists(id), 4000)) && act(id, 'click'), true);
  await sleep(wait);
};
const type = async (id: string, value: string) => {
  act(id, 'focus');
  await sleep(250);
  act(id, 'type', value);
  await sleep(200);
};
const shown = async (page: string) => check(`shown: ${page}`, await until(() => shownPage() === page, 10000), true);
const go = async (path: string, page: string) => {
  navigator.go(path);
  await shown(page);
  await sleep(1200);
};
const month = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

clearCmsCache();
const started = Date.now();
runApp(App);
console.log(`TEST mounted in ${Date.now() - started} ms, window ${JSON.stringify(windowInfo())}`);

const run = async () => {
  await shown('home');
  check('the banner', await until(() => exists('hero'), 8000), true);
  await shot('1-home');

  const email = `test-${Date.now()}@example.com`;
  const reg = await cmsMember('register', { name: 'Tess', email, password: 'secret-123', password2: 'secret-123' });
  check('signed up', reg.status, 'ok');
  await go('/', 'home');
  check('an empty book', await until(() => exists('sample'), 8000), true);
  await press('sample', 2500);
  check('the charts', await until(() => exists('chart-months') && exists('chart-categories'), 10000), true);
  check('the figures', /¥/.test(text('spent')) && /¥/.test(text('earned')), true);
  await shot('2-month');

  await go('/add?category=1', 'add');
  check('the form', await until(() => exists('add-form.amount'), 8000), true);
  await type('add-form.amount', '23.5');
  await type('add-form.note', 'Test noodles');
  await shot('3-add');
  await press('add-form.submit', 2000);
  await shown('home');
  const mine = await cmsData('list', { c: 'entry', filter: { note: 'Test noodles' } });
  const id = (mine.items as any[])?.[0]?.id;
  check('saved', (mine.items as any[])?.[0]?.amount, 23.5);

  await go(`/entries?month=${month()}`, 'entries');
  check('in the month', await until(() => exists(`entry-${id}`), 8000), true);
  check('the CSV button', exists('csv'), true);
  await shot('4-entries');
  await press(`entry-${id}`, 1500);
  await shown('entry');
  check('the entry', await until(() => text('entry-amount').includes('23.50'), 8000), true);
  await shot('5-entry');

  await go('/budgets', 'budgets');
  const budgets = await cmsData('list', { c: 'budget' });
  check('the budgets', await until(() => exists(`budget-${(budgets.items as any[])?.[0]?.id}-spent`), 8000), true);
  await shot('6-budgets');
  await go('/recurring', 'recurring');
  const rules = await cmsData('list', { c: 'recurring' });
  check('the recurring ones', await until(() => exists(`rule-${(rules.items as any[])?.[0]?.id}`), 8000), true);
  await shot('7-recurring');

  navigator.go('/nothing-here');
  check('a page that is not there', await until(() => shownPage() === '404', 10000), true);
  await cmsMember('logout');
};

void (async () => {
  try {
    await run();
  } catch (e) {
    failed++;
    console.log(`TEST FAIL ${String(e)}`);
  }
  console.log(`TEST RESULT ${failed ? 'FAILED' : 'PASSED'} ${passed} ok, ${failed} failed`);
})();
