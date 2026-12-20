// The team tasks on the server: its template (../api/src/site/site.ts) in a database in memory. A member makes a team
// (they are its owner), another joins it by its code (the members are told), a third, outside, sees nothing of it;
// tasks are moved on the board (saved as the rules let them: not into a team they are not in), an assignee is told and
// is the member of the task's comments; a comment tells the others; the morning flow tells who has a task due today.
// npm run tasks:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import { cmsTestSite } from 'lupine.cms/api';
import { tasksSite } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const bob = { id: 'm2', name: 'Bob', roles: ['member'] };
const eve = { id: 'm3', name: 'Eve', roles: ['member'] };
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('teams: who sees what, the board, assignees, comments and notices', async (t) => {
  const site = await cmsTestSite(await tasksSite(), { host: 'tasks.example.com' });
  t.after(() => site.close());

  // ---- Ann makes a team: she is its owner, it has a code
  const made = await site.flow('team_create', { name: 'Kitchen', description: 'What we cook' }, ann);
  assert.ok(made.ok, JSON.stringify(made));
  const teamId = (made.output as any).id;
  const [team] = await site.records('team', { id: teamId });
  assert.match(team.code, /^[A-Z0-9]{8}$/);
  assert.deepStrictEqual((await site.records('team_member', { team: teamId })).map((m) => [m.member, m.role]), [['m1', 'owner']]);
  // a visitor may not make one
  assert.strictEqual((await site.flow('team_create', { name: 'X' }, null)).ok, false);

  // ---- Bob joins by the code (in small letters); Ann is told; twice is once
  const wrong = await site.flow('join_team', { code: 'NOPE1234' }, bob);
  assert.strictEqual(wrong.ok, false);
  assert.ok(wrong.errors?.code, JSON.stringify(wrong));
  const joined = await site.flow('join_team', { code: team.code.toLowerCase() }, bob);
  assert.ok(joined.ok, JSON.stringify(joined));
  assert.strictEqual((joined.output as any).id, teamId);
  assert.ok((await site.flow('join_team', { code: team.code }, bob)).ok);
  const members = await site.records('team_member', { team: teamId });
  assert.deepStrictEqual(members.map((m) => m.member), ['m1', 'm2']);
  const annNotices = await site.notices('m1');
  assert.ok(annNotices.items.some((x: any) => /Bob/.test(x.title) && x.link === `/teams/${teamId}`), JSON.stringify(annNotices));

  // ---- the teams each sees (the rule: the teams they are in)
  const list = async (c: string, user: any, filter?: any) => (await site.data('list', { c, filter }, user)).items?.map((x: any) => x.id);
  assert.deepStrictEqual(await list('team', bob), [teamId]);
  assert.deepStrictEqual(await list('team', eve), []);
  assert.strictEqual((await site.data('get', { c: 'team', id: teamId }, eve)).ok, false);
  const home = await site.page('/', bob);
  assert.deepStrictEqual(home.data.teams.items.map((x: any) => x.name), ['Kitchen']);
  assert.strictEqual((await site.page(`/teams/${teamId}`, eve)).status, 404);
  assert.ok([401, 403].includes((await site.page(`/teams/${teamId}`, null)).status));

  // ---- tasks: Bob adds them; Eve may not add one to the team, nor see them
  const bobMember = members.find((m) => m.member === 'm2')!;
  const add = (data: any, user = bob) => site.data('create', { c: 'task', data: { team: teamId, ...data } }, user);
  const t1 = await add({ title: 'Buy flour', status: 'todo', sort: 10, assignee: bobMember.id, due: today() });
  assert.ok(t1.ok, JSON.stringify(t1));
  const t2 = await add({ title: 'Bake', status: 'todo', sort: 20 });
  const t3 = await add({ title: 'Clean', status: 'doing', sort: 10, due: '2026-01-02' }, ann);
  assert.ok(t2.ok && t3.ok);
  const sneaky = await add({ title: 'Mine now' }, eve);
  assert.strictEqual(sneaky.ok, false);
  assert.strictEqual(sneaky.status, 403);
  assert.deepStrictEqual(await list('task', eve), []);

  // the assignee: the member behind them, a notice (not to who assigned themselves: Bob did, so none to Bob)
  const [t1r] = await site.records('task', { id: t1.record.id });
  assert.strictEqual(t1r.assignee_member, 'm2');
  // Ann assigns the cleaning to Bob: Bob is told
  const re = await site.data('update', { c: 'task', id: t3.record.id, data: { assignee: bobMember.id } }, ann);
  assert.ok(re.ok, JSON.stringify(re));
  const bobNotices = await site.notices('m2');
  assert.ok(bobNotices.items.some((x: any) => /Clean/.test(x.title) && x.link === `/tasks/${t3.record.id}`), JSON.stringify(bobNotices));

  // ---- the board: the page has the tasks (with who), the columns are the options of status
  const board = await site.page(`/teams/${teamId}`, bob);
  assert.strictEqual(board.status, 200);
  assert.deepStrictEqual(board.data.tasks.items.map((x: any) => x.title), ['Buy flour', 'Clean', 'Bake']);
  assert.deepStrictEqual(board.data.tasks.items[0].assignee, { id: bobMember.id, title: 'Bob' });
  assert.deepStrictEqual(board.collections.task.fields.find((f: any) => f.name === 'status').options.map((o: any) => o.value), ['todo', 'doing', 'review', 'done']);
  assert.ok(board.collections.task.update.includes('status') && board.collections.task.update.includes('sort'));
  // a card moved to Done (what the Board saves)
  assert.ok((await site.data('update', { c: 'task', id: t2.record.id, data: { status: 'done', sort: 10 } }, bob)).ok);
  // not into a team they are not in
  const eveTeam = await site.flow('team_create', { name: 'Eve only' }, eve);
  const moved = await site.data('update', { c: 'task', id: t2.record.id, data: { team: (eveTeam.output as any).id } }, bob);
  assert.strictEqual(moved.ok, false);
  const [t2r] = await site.records('task', { id: t2.record.id });
  assert.deepStrictEqual([t2r.team, t2r.status], [teamId, 'done']);
  // Eve can't move it into her team either (she doesn't see it)
  assert.strictEqual((await site.data('update', { c: 'task', id: t2.record.id, data: { status: 'todo' } }, eve)).ok, false);

  // my tasks: Bob's that are not done
  const mine = await site.flow('my_tasks', {}, bob);
  assert.deepStrictEqual((mine.output as any).items.map((x: any) => x.title).sort(), ['Buy flour', 'Clean']);
  // the calendar: the tasks with a day
  const cal = await site.page(`/teams/${teamId}/calendar`, ann);
  assert.deepStrictEqual(cal.data.tasks.items.map((x: any) => x.title).sort(), ['Buy flour', 'Clean']);

  // the page of a task: its team (a data source by another), the form may change its fields; the join form has the code
  const tp = await site.page(`/tasks/${t1.record.id}`, ann);
  assert.strictEqual(tp.status, 200);
  assert.strictEqual(tp.data.team?.name, 'Kitchen', JSON.stringify(tp.data.team));
  assert.ok(tp.collections.task.update.includes('assignee'));
  assert.strictEqual((await site.page(`/tasks/${t1.record.id}`, eve)).status, 404);
  const jp = await site.page('/join', eve);
  assert.ok(jp.collections.team.fields.some((f: any) => f.name === 'code'), JSON.stringify(jp.collections));

  // ---- comments: Ann comments on Bob's task (Bob is told), Eve may not read them; @Ann in Bob's reply
  const c1 = await site.comment('task', t1.record.id, { body: 'Which flour?' }, ann);
  assert.ok(c1.ok, JSON.stringify(c1));
  assert.ok((await site.notices('m2')).items.some((x: any) => /Ann/.test(x.title) && x.link === `/tasks/${t1.record.id}`));
  const c2 = await site.comment('task', t1.record.id, { body: '@Ann the strong one', parent: c1.item.id }, bob);
  assert.ok(c2.ok, JSON.stringify(c2));
  const seen = await site.comments('task', t1.record.id, ann);
  assert.strictEqual(seen.items.length, 1);
  assert.strictEqual(seen.items[0].replies.length, 1);
  await assert.rejects(() => site.comments('task', t1.record.id, eve));
  assert.strictEqual((await site.comment('task', t1.record.id, { body: 'hi' }, eve)).ok, false);

  // ---- the morning: who has a task due today is told
  const before = (await site.notices('m2')).items.length;
  const run = await site.run('due_today');
  assert.ok(run.ok, JSON.stringify(run));
  assert.strictEqual((run.output as any).count, 1);
  const after = await site.notices('m2');
  assert.strictEqual(after.items.length, before + 1);
  assert.match(after.items[0].title, /Buy flour/);

  // ---- the owner removes Bob; Bob no longer sees the team; Bob can't remove the owner
  const annRow = members.find((m) => m.member === 'm1')!;
  assert.strictEqual((await site.data('delete', { c: 'team_member', id: annRow.id }, bob)).ok, false);
  assert.ok((await site.data('delete', { c: 'team_member', id: bobMember.id }, ann)).ok);
  assert.deepStrictEqual(await list('team', bob), []);
  assert.deepStrictEqual(await list('task', bob), []);
});
