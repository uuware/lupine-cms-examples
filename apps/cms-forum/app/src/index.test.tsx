/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The forum as an app, inside a native shell built with --test: the pages come from the server (npm run dev on this
// computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A visitor reads the questions (a tag, by
// votes, a question with its answers); a new member signs up (each run their own), asks a question with Markdown and
// tags, sees it, and votes on a question of the examples.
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
  check('the questions', await until(() => exists('q-1'), 8000), true);
  check('the popular tags', exists('tag-lupine'), true);
  await shot('1-home');

  await press('tag-lupine', 1500);
  check('a tag', await until(() => text('list-title') === '#lupine', 8000), true);
  await shot('2-tag');
  await go('/questions?sort=votes', 'questions');
  check('by votes', await until(() => exists('q-1'), 8000), true);

  await go('/q/1', 'question');
  check('the question', await until(() => text('q-title').length > 5, 8000), true);
  check('its answers', await until(() => exists('a-2') && exists('a-3'), 8000), true);
  check('sign in to answer', exists('sign-in-to-answer'), true);
  await shot('3-question');

  const email = `test-${Date.now()}@example.com`;
  const reg = await cmsMember('register', { name: 'Tess', email, password: 'secret-123', password2: 'secret-123' });
  check('signed up', reg.status, 'ok');
  // the page of a question under the new one would follow the new post (live) and make its title the newest q-title
  await go('/', 'home');
  await go('/ask', 'ask');
  check('the form', await until(() => exists('ask-form.title'), 8000), true);
  const title = `Does the app ask questions? ${Date.now()}`;
  await type('ask-form.title', title);
  await type('ask-form.body', 'Asked from the **native** app, with `code`.');
  await type('ask-form.tags', 'native, ');
  await shot('4-ask');
  await press('ask-form.submit', 2500);
  await shown('question');
  check('asked', await until(() => text('q-title') === title, 8000), true);
  check('the answer form', exists('answer-form.body'), true);
  await shot('5-asked');
  const mine = await cmsData('list', { c: 'post', filter: { title } });
  check('with its tag', JSON.stringify((mine.items as any[])?.[0]?.tags), '["native"]');

  await go('/q/1', 'question');
  const before = Number(text('score-1'));
  await press('vote-up-1', 2500);
  check('voted', await until(() => Number(text('score-1')) === before + 1, 8000), true);
  await shot('6-voted');
  await press('vote-up-1', 2500);
  check('taken back', await until(() => Number(text('score-1')) === before, 8000), true);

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
