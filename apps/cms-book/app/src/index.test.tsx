/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The book site as an app, inside a native shell built with --test: the pages come from the server (npm run dev on this
// computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A reader opens a book and a chapter, sets
// the page to night and back, goes to the next chapter; signs up, keeps a book for members on the shelf, reads it, sees
// where they are on the shelf, signs out.
import { runApp } from 'lupine.native.core/native';
import { Platform, windowInfo } from 'lupine.native.core';
import { clearCmsCache, navigator, shownPage } from 'lupine.cms';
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
const started = Date.now();
runApp(App);
console.log(`TEST mounted in ${Date.now() - started} ms, window ${JSON.stringify(windowInfo())}`);

const run = async () => {
  await shown('home');
  check('the search box', await until(() => exists('input.q'), 6000), true);
  await sleep(1200);
  await shot('1-home');

  // a book, its first chapter: the text, the settings (night, bigger letters, then back), the next chapter
  await go('/b/a-q', 'book');
  await shot('2-book');
  await press('read', 1200);
  await shown('chapter');
  check('the text of the chapter', await until(() => exists('reader-first') && text('reader-first').length > 20, 6000), true);
  check('its title', text('reader-title').includes('第一章'), true);
  await press('reader-settings-button', 500);
  await press('paper:3', 300);
  await press('font-plus', 300);
  await shot('3-chapter-night');
  await press('paper:0', 300);
  await press('font-minus', 300);
  await press('reader-settings-button', 300);
  await press('next', 1500);
  check('chapter 2', await until(() => text('reader-title').includes('第二章'), 8000), true);
  await shot('4-chapter-2');

  // a member: signs up, keeps a book for members, reads it, the shelf says where they are
  await go('/register', 'register');
  check('the form came', await until(() => exists('register.email'), 8000), true);
  await type('register.name', `App ${Platform.OS}`);
  await type('register.email', `app-${Platform.OS}-${Date.now()}@example.com`);
  await type('register.password', 'secret-123');
  await type('register.password2', 'secret-123');
  await press('register.submit', 2000);
  await shown('home');
  await go('/b/aesop', 'book');
  await press('keep', 2000);
  check('on the shelf', await until(() => exists('kept'), 8000), true);
  await shot('5-kept');
  await go('/b/aesop/2', 'chapter');
  check('a chapter for members', await until(() => exists('reader-first') && text('reader-first').length > 20, 8000), true);
  await go('/shelf', 'shelf');
  check('the shelf: chapter 2', await until(() => exists('shelf-where') && text('shelf-where').includes('2'), 8000), true);
  await shot('6-shelf');

  // signed out: the shelf is closed
  await go('/account', 'account');
  await press('sign-out', 2000);
  await shown('home');
  navigator.go('/shelf');
  check('the shelf after signing out', await until(() => shownPage() === '403', 10000), true);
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
