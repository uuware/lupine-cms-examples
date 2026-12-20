/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The coffee shop as an app, inside a native shell built with --test: the pages come from the server (npm run dev on
// this computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A customer signs up, puts a muffin and
// two large iced americanos in the cart, orders and gets a number, sees the order in "Mine"; then sits at table A1 (its
// QR code opens /t/<token>) and orders there: the cart says the table, the order page too.
import { runApp } from 'lupine.native.core/native';
import { Platform, windowInfo } from 'lupine.native.core';
import { clearCmsCache, navigator, setLocal, shownPage } from 'lupine.cms';
import { App } from './app';

const act = (id: string, action: string, arg?: unknown) => __lupine.test!(id, action, arg);
const text = (id: string) => String(act(id, 'text'));
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const exists = (id: string) => act(id, 'x') !== '<missing>';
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
  await sleep(800);
};

clearCmsCache();
// a run after a run: no cart, no table
setLocal('cart', null);
setLocal('table', null);
const started = Date.now();
runApp(App);
console.log(`TEST mounted in ${Date.now() - started} ms, window ${JSON.stringify(windowInfo())}`);

const run = async () => {
  await shown('home');
  check('the home page', await until(() => exists('order-now'), 6000), true);
  await sleep(1200);
  await shot('1-home');

  // a member: what they order is theirs ("Mine")
  await go('/register', 'register');
  check('the form came', await until(() => exists('register.email'), 8000), true);
  await type('register.name', `App ${Platform.OS}`);
  await type('register.email', `shop-${Platform.OS}-${Date.now()}@example.com`);
  await type('register.password', 'secret-123');
  await type('register.password2', 'secret-123');
  await press('register.submit', 2000);
  await shown('home');

  // the menu: a muffin (no options), two large iced americanos (options, a quantity)
  await press('order-now', 800);
  await shown('menu');
  await press('add-9', 500);
  check('the cart bar', await until(() => exists('cart-total') && text('cart-total').includes('18'), 4000), true);
  await press('add-2', 500);
  await press('opt-2-0:1', 200);
  await press('opt-2-1:1', 200);
  await press('qty-2-plus', 200);
  await shot('2-options');
  await press('add-2-ok', 500);
  check('the total: 18 + 2 × 25', await until(() => text('cart-total').includes('68'), 4000), true);

  // the cart, the order, its number
  await press('cart-go', 1000);
  await shown('cart');
  check('two lines', await until(() => exists('line-1'), 6000), true);
  check('the sum', text('cart-sum').includes('68'), true);
  check('no cart bar on the cart', exists('cart-go'), false);
  await shot('3-cart');
  await type('orders.name', `App ${Platform.OS}`);
  await type('orders.coupon', 'welcome5');
  await press('orders.submit', 2000);
  await shown('order');
  check('a number', await until(() => exists('order-number') && Number(text('order-number')) > 0, 8000), true);
  check('waiting', text('order-status').includes('等待'), true);
  // the coupon: 5 off from 20
  check('the coupon', text('order-discount').includes('5.00'), true);
  check('the total with it', text('order-total').includes('63'), true);
  await shot('4-order');
  const mine = text('order-number');
  // its receipt
  await press('order-receipt', 1000);
  await shown('receipt');
  check('the receipt', await until(() => exists('receipt-total') && text('receipt-total').includes('63'), 8000), true);
  await shot('4b-receipt');
  await go('/my', 'my');
  check('in "Mine"', await until(() => exists('my-number') && text('my-number') === `#${mine}`, 8000), true);
  check('no points yet (they come when it is picked up)', text('my-points'), '0');
  await shot('5-mine');

  // a table: its QR code opens /t/<token>; the cart and the order say the table
  await go('/t/ta128t5', 'table');
  await press('table-order', 1000);
  await shown('menu');
  await press('add-8', 500);
  await press('cart-go', 1000);
  await shown('cart');
  check('the table in the cart', await until(() => exists('cart-table') && text('cart-table').includes('A1'), 6000), true);
  check('no "take away" choice at a table', exists('orders.kind'), false);
  await type('orders.name', `App ${Platform.OS}`);
  await press('orders.submit', 2000);
  await shown('order');
  check('a number at the table', await until(() => exists('order-number') && Number(text('order-number')) > Number(mine), 8000), true);
  await shot('6-table-order');
  const atTable = text('order-number');

  // the screen by the counter: being made (a testID of several views finds the newest: the last number)
  await go('/board', 'board');
  check('the board: the last number being made', await until(() => exists('board-making') && text('board-making') === atTable, 8000), true);
  check('none ready', exists('board-ready'), false);
  await shot('7-board');

  // no such table: not found
  navigator.go('/t/nothing');
  check('a table that is not there', await until(() => shownPage() === '404', 10000), true);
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
