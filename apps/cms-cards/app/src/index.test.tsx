/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The card gallery as an app, inside a native shell built with --test: the pages come from the server (npm run dev on
// this computer, or WEB.API_BASE_URL of the build), as they do in the app itself. The home page shows its groups (each
// as its record says), a palette is chosen and kept, the page of all the cards and the backgrounds open.
import { runApp } from 'lupine.native.core/native';
import { Platform, windowInfo } from 'lupine.native.core';
import { clearCmsCache, localState, navigator, setLocal, shownPage } from 'lupine.cms';
import { App } from './app';

const act = (id: string, action: string, arg?: unknown) => __lupine.test!(id, action, arg);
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
const shown = async (page: string) => check(`shown: ${page}`, await until(() => shownPage() === page, 10000), true);
const go = async (path: string, page: string) => {
  navigator.go(path);
  await shown(page);
  await sleep(1200);
};
const palette = () => (localState() as { palette?: string }).palette;

clearCmsCache();
// a run after a run: the default palette
setLocal('palette', null);
const started = Date.now();
runApp(App);
console.log(`TEST mounted in ${Date.now() - started} ms, window ${JSON.stringify(windowInfo())}`);

const run = async () => {
  await shown('home');
  check('the banner', await until(() => exists('hero'), 8000), true);
  check('the first group', await until(() => exists('group-1'), 8000), true);
  check('a group further down', exists('group-19'), true);
  await sleep(1500);
  await shot('1-home');

  // a palette, kept on the device (the Choice of the header: palette:<n>)
  await press('palette:1', 800);
  check('the palette is warm', palette(), 'warm');
  await shot('2-warm');
  await press('palette:3', 800);
  check('the palette is mono', palette(), 'mono');
  await shot('3-mono');
  await press('palette:0', 500);
  check('back to the default', palette(), 'default');

  await go('/cards', 'cards');
  check('the cover card', await until(() => exists('card-card-cover'), 8000), true);
  check('the last card', exists('card-card-big-number'), true);
  await shot('4-cards');

  await go('/swatches', 'swatches');
  await shot('5-swatches');

  navigator.go('/nothing-here');
  check('a page that is not there', await until(() => shownPage() === '404', 10000), true);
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
