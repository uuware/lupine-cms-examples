/// <reference path="../../../../node_modules/lupine.native.core/src/native-globals.d.ts" />
// The team tasks as an app, inside a native shell built with --test: the pages come from the server (npm run dev on
// this computer, or WEB.API_BASE_URL of the build), as they do in the app itself. A new member signs up (each run its
// own), makes a team with tasks, sees them on the board and the calendar, comments on one, and the bell has a notice.
import { runApp } from 'lupine.native.core/native';
import { Platform, windowInfo } from 'lupine.native.core';
import { clearCmsCache, cmsCall, cmsData, cmsFlow, cmsMember, navigator, shownPage } from 'lupine.cms';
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
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

clearCmsCache();
const started = Date.now();
runApp(App);
console.log(`TEST mounted in ${Date.now() - started} ms, window ${JSON.stringify(windowInfo())}`);

const run = async () => {
  await shown('home');
  check('the banner', await until(() => exists('hero'), 8000), true);
  await shot('1-home');

  // a member of this run (signed in by it); a team with three tasks
  const email = `test-${Date.now()}@example.com`;
  const reg = await cmsMember('register', { name: 'Tess', email, password: 'secret-123', password2: 'secret-123' });
  check('signed up', reg.status, 'ok');
  const made = await cmsFlow('team_create', { name: 'Test team', description: 'Made by the test of the app' });
  check('a team', made.status, 'ok');
  const teamId = (made.output as any)?.id;
  const members = await cmsData('list', { c: 'team_member', filter: { team: teamId } });
  const me = (members.items as any[])?.[0]?.id;
  for (const [title, status, due] of [['Write the plan', 'todo', today()], ['Draw the logo', 'doing', ''], ['Ship it', 'done', '']]) {
    const r = await cmsData('create', { c: 'task', data: { team: teamId, title, status, sort: 10, ...(due ? { due, assignee: me } : {}) } });
    check(`task ${title}`, r.status, 'ok');
  }

  await go('/', 'home');
  check('the team on the home page', await until(() => exists(`team-${teamId}`), 8000), true);
  await shot('2-my-teams');

  await go(`/teams/${teamId}`, 'team');
  check('the board', await until(() => exists('board-col-todo'), 8000), true);
  check('a column for each status', ['todo', 'doing', 'review', 'done'].every((c) => exists(`board-col-${c}`)), true);
  check('a card in To do', exists('board-card-todo-0'), true);
  check('the code to join', /[A-Z0-9]{8}/.test(text('team-code')), true);
  await shot('3-board');

  await press('to-calendar', 1500);
  await shown('team-calendar');
  check('the calendar', await until(() => exists('calendar-title'), 8000), true);
  await shot('4-calendar');

  const tasks = await cmsData('list', { c: 'task', filter: { team: teamId, status: 'todo' } });
  const first = (tasks.items as any[])?.[0]?.id;
  await go(`/tasks/${first}`, 'task');
  check('the comments', await until(() => exists('comments.body'), 8000), true);
  await type('comments.body', 'A comment of the test');
  await press('comments.send', 1500);
  const said = await cmsCall(`/api/cms/comments?c=task&id=${first}`);
  check('the comment is saved', ((said.items as any[]) || []).some((c) => c.body === 'A comment of the test'), true);
  check('the comment is shown', await until(() => exists(`comment-${((said.items as any[]) || [])[0]?.id}`), 6000), true);
  await shot('5-task');

  // the notice of the assignment (to who was assigned: the member assigned themselves, so none); the list opens
  await go('/notices', 'notices');
  check('the notices', await until(() => exists('notices'), 8000), true);
  await shot('6-notices');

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
