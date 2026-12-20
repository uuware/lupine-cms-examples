/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The bookings as an app, inside a native shell built with --test: the pages come from the server (npm run dev on
// this computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A new member signs up (each run its
// own), picks a service, a stylist, a day and a free time, books it, sees it in their bookings and cancels it.
import { runApp } from 'lupine.native.core/native';
import { Platform, windowInfo } from 'lupine.native.core';
import { clearCmsCache, cmsData, cmsFlow, cmsMember, navigator, shownPage } from 'lupine.cms';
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
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** the working days of the first stylist (not Sunday) from tomorrow on */
const days = () => {
  const out: string[] = [];
  for (let i = 1; i < 14; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    if (d.getDay() !== 0) out.push(dayOf(d));
  }
  return out;
};
const times = () => {
  const out: string[] = [];
  for (let m = 9 * 60; m < 20 * 60; m += 15) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`);
  return out;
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

  await go('/services/1', 'service');
  check('the service', await until(() => exists('service-name'), 8000), true);
  check('its reviews', exists('reviews'), true);
  await shot('2-service');

  // the first day with a free time (each run takes one)
  let slot = '';
  for (const day of days()) {
    await go(`/book?service=1&staff=1&day=${day}`, 'book');
    await until(() => exists('no-slots') || exists('slot-0900') || times().some((x) => exists(`slot-${x}`)), 8000);
    slot = times().find((x) => exists(`slot-${x}`)) || '';
    if (slot) break;
  }
  check('a free time', slot !== '', true);
  check('the chosen stylist', exists('pick-staff-1'), true);
  await shot('3-book');

  await press(`slot-${slot}`, 1200);
  await shown('confirm');
  check('the time to confirm', await until(() => text('confirm-when').includes(`${slot.slice(0, 2)}:${slot.slice(2)}`), 8000), true);
  await type('confirm-form.phone', '13800000000');
  await shot('4-confirm');
  await press('confirm-form.submit', 2000);
  await shown('booking');
  check('booked', await until(() => exists('booking-status') && exists('cancel'), 8000), true);
  await shot('5-booking');

  const mine = await cmsData('list', { c: 'booking', filter: { status: 'booked' } });
  const id = (mine.items as any[])?.[0]?.id;
  check('only my booking', (mine.items as any[])?.length, 1);
  await go('/bookings', 'bookings');
  check('in my bookings', await until(() => exists(`booking-${id}`), 8000), true);
  await shot('6-bookings');

  // cancelled (days before): the button asks first, so the flow is run here; the page shows it
  const off = await cmsFlow('cancel_booking', { id });
  check('cancelled', off.status, 'ok');
  await go(`/bookings/${id}`, 'booking');
  check('no cancel button now', await until(() => exists('booking-status') && !exists('cancel'), 8000), true);

  await go('/notices', 'notices');
  check('the notices', await until(() => exists('notices'), 8000), true);
  await shot('7-notices');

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
