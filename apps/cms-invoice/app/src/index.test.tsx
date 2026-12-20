/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The invoices as an app, inside a native shell built with --test: the pages come from the server (npm run dev on this
// computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A visitor sees the banner; a new member
// signs up (each run their own), fills in the examples (what is owed and overdue), types an invoice with two lines,
// sends it and marks it paid (its history says so), and opens the list of the overdue ones.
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

clearCmsCache();
const started = Date.now();
runApp(App);
console.log(`TEST mounted in ${Date.now() - started} ms, window ${JSON.stringify(windowInfo())}`);

const run = async () => {
  await shown('home');
  check('the banner', await until(() => exists('hero'), 8000), true);
  await shot('1-visitor');

  const email = `test-${Date.now()}@example.com`;
  const reg = await cmsMember('register', { name: 'Tess', email, password: 'secret-123', password2: 'secret-123' });
  check('signed up', reg.status, 'ok');
  await go('/', 'home');
  await press('sample', 3500);
  check('the examples', await until(() => text('drafts') === '1', 8000), true);
  check('overdue', await until(() => text('overdue').includes('(1)'), 8000), true);
  await shot('2-home');

  const cs = await cmsData('list', { c: 'customer', sort: ['id'] });
  const cid = (cs.items as any[])?.[0]?.id;
  check('a customer', typeof cid, 'number');
  await go(`/new?customer=${cid}`, 'new');
  check('the form', await until(() => exists('new-form.lines:row:0:item'), 8000), true);
  await type('new-form.lines:row:0:item', 'Native app');
  await type('new-form.lines:row:0:qty', '2');
  await type('new-form.lines:row:0:price', '250');
  await press('new-form.lines:add', 800);
  check('a second row', await until(() => exists('new-form.lines:row:1:item'), 4000), true);
  await type('new-form.lines:row:1:item', 'Icons');
  await type('new-form.lines:row:1:qty', '1');
  await type('new-form.lines:row:1:price', '100');
  await shot('3-new');
  await press('new-form.submit', 2500);
  await shown('invoice');
  // 500 + 100 = 600, 6%: 36, 636
  check('the total', await until(() => text('total').includes('636.00'), 8000), true);
  await shot('4-invoice');
  await press('send', 2500);
  check('sent', await until(() => exists('pay') && !exists('edit'), 8000), true);
  await press('pay', 2500);
  check('paid', await until(() => exists('paid-on'), 8000), true);
  check('its history', await until(() => exists('h-2'), 8000), true);
  await shot('5-paid');

  await go('/invoices?status=overdue', 'invoices');
  check('the overdue ones', await until(() => text('count').startsWith('共 1') || text('count').startsWith('1 '), 8000), true);
  await shot('6-overdue');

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
