// The money book on the server: its template (../api/src/site/site.ts) in a database in memory. A member's examples
// (once); their own entries only, also in the CSV; the figures and charts of the month; a form's entry, a bad one
// refused; someone else's can't be changed or deleted; budgets and what this month took of them; the recurring
// entries written in the morning for their member (once a month), with a notice.
// npm run money:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import { cmsTestSite } from 'lupine.cms/api';
import { moneySite, SAMPLE } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const bob = { id: 'm2', name: 'Bob', roles: ['member'] };
const two = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const ago = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return ymd(d);
};
const month = ymd(new Date()).slice(0, 7);

test('money: examples, own entries, the month, charts, budgets, recurring, csv', async (t) => {
  const site = await cmsTestSite(await moneySite(), { host: 'money.example.com' });
  t.after(() => site.close());

  // ---- a visitor: the banner, no data of anyone
  const visitor = await site.page('/');
  assert.strictEqual(visitor.status, 200);
  assert.ok(visitor.data.latest == null, "no data of anyone");
  assert.strictEqual(visitor.data.cats.items.length, 10);
  assert.strictEqual((await site.page('/entries')).status, 403, 'members only');

  // ---- Ann's examples (in English), once
  const s = await site.flow('sample', { lang: 'en' }, ann);
  assert.ok(s.ok, JSON.stringify(s));
  assert.strictEqual((await site.flow('sample', { lang: 'en' }, ann)).ok, false, 'once');
  const all = await site.records('entry', { created_by: 'm1' });
  assert.strictEqual(all.length, SAMPLE.length);
  assert.ok(all.some((e) => e.note === 'Rent' && e.amount === 3200));

  // ---- Ann's month: the figures, the latest, the charts
  const inMonth = SAMPLE.filter(([, , , d]) => ago(d).startsWith(month));
  const sum = (kind: string) => inMonth.filter(([k]) => k === kind).reduce((a, [, amount]) => a + amount, 0);
  const home = await site.page('/', ann);
  assert.strictEqual(home.status, 200);
  const totals = Object.fromEntries(home.data.month.map((r: any) => [r.kind, r.total]));
  assert.strictEqual(totals.out || 0, sum('out'));
  assert.strictEqual(totals.in || 0, sum('in'));
  assert.strictEqual(home.data.latest.items.length, 8);
  assert.ok(home.data.latest.items.every((e: any) => e.created_by === 'm1'));
  // six months at most, a row for each month and kind
  const months = new Set(home.data.months.map((r: any) => r.date));
  assert.ok(months.has(month) && months.size >= 3 && months.size <= 6, [...months].join(' '));
  assert.ok(home.data.months.every((r: any) => /^\d{4}-\d{2}$/.test(r.date) && (r.kind === 'in' || r.kind === 'out') && r.total > 0));
  // spending by category: the categories with their names
  if (sum('out')) assert.ok(home.data.byCategory.every((r: any) => r.category.title.en && r.total > 0), JSON.stringify(home.data.byCategory));

  // ---- Bob sees nothing of Ann's
  const bobHome = await site.page('/', bob);
  assert.strictEqual(bobHome.data.latest.items.length, 0);
  assert.deepStrictEqual(bobHome.data.month, []);
  const annId = all[0].id;
  assert.strictEqual((await site.data('get', { c: 'entry', id: annId }, bob)).ok, false);
  assert.strictEqual((await site.data('update', { c: 'entry', id: annId, data: { amount: 1 } }, bob)).ok, false);
  assert.strictEqual((await site.page(`/entries/${annId}`, bob)).status, 404);

  // ---- a form's entry; a bad one refused; Ann changes hers
  const made = await site.data('create', { c: 'entry', data: { kind: 'out', amount: 12.5, category: 1, date: ago(0), note: 'Coffee' } }, ann);
  assert.ok(made.ok, JSON.stringify(made));
  const bad = await site.data('create', { c: 'entry', data: { kind: 'out', amount: 0, category: 1, date: ago(0) } }, ann);
  assert.ok(bad.errors?.amount, JSON.stringify(bad));
  assert.strictEqual((await site.data('create', { c: 'entry', data: { kind: 'out', amount: 5, category: 1, date: ago(0) } }, null)).ok, false, 'a visitor');
  assert.ok((await site.data('update', { c: 'entry', id: made.record.id, data: { amount: 14 } }, ann)).ok);

  // ---- the month's page
  const list = await site.page(`/entries?month=${month}`, ann);
  assert.ok(list.data.list.items.some((e: any) => e.note === 'Coffee' && e.amount === 14));
  assert.ok(list.data.list.items.every((e: any) => e.date.startsWith(month)));

  // ---- deleting: not Bob, Ann may
  assert.strictEqual((await site.flow('delete_entry', { id: made.record.id }, bob)).ok, false);
  assert.ok((await site.flow('delete_entry', { id: made.record.id }, ann)).ok);
  assert.strictEqual((await site.records('entry', { id: made.record.id })).length, 0);

  // ---- budgets: what this month took of each
  const b = await site.page('/budgets', ann);
  assert.strictEqual(b.data.budgets.items.length, 2);
  const food = b.data.spent.find((r: any) => r.category === 1);
  assert.strictEqual(food?.total || 0, inMonth.filter(([k, , c]) => k === 'out' && c === 1).reduce((a, [, x]) => a + x, 0));
  assert.strictEqual((await site.page('/budgets', bob)).data.budgets.items.length, 0);

  // ---- recurring: written in the morning for their member, once a month, with a notice (the rent of the examples
  // is written for this month already)
  const rule = await site.data('create', { c: 'recurring', data: { kind: 'out', amount: 59, category: 5, day: 1, note: 'Music' } }, ann);
  assert.ok(rule.ok, JSON.stringify(rule));
  await site.data('create', { c: 'recurring', data: { kind: 'out', amount: 9, category: 5, day: 1, note: 'Off', on: false } }, bob);
  const ran = await site.run('recur');
  assert.ok(ran.ok && (ran.output as any).count === 1, JSON.stringify(ran));
  const written = await site.records('entry', { note: 'Music' });
  assert.strictEqual(written.length, 1);
  assert.strictEqual(written[0].created_by, 'm1', 'Ann\'s own');
  assert.strictEqual(written[0].date, ago(0));
  assert.strictEqual(written[0].recurring, rule.record.id);
  assert.ok((await site.page('/', ann)).data.latest.items.some((e: any) => e.note === 'Music'), 'Ann sees it');
  assert.ok((await site.notices('m1', 'en')).items.some((x: any) => x.title === 'Written: Music ¥59.00'));
  assert.strictEqual(((await site.run('recur')).output as any).count, 0, 'once a month');

  // ---- csv: Ann's own, the fields of export; a visitor: no
  const csv = await site.csv('entry', undefined, ann);
  assert.ok(csv.ok);
  assert.deepStrictEqual(csv.rows![0], ['id', 'kind', 'amount', 'category', 'date', 'note', 'created_at']);
  assert.strictEqual(csv.rows!.length - 1, SAMPLE.length + 1);
  assert.strictEqual((await site.csv('entry', undefined, bob)).rows!.length, 1, 'Bob: only the names');
  assert.strictEqual((await site.csv('entry', undefined, null)).code, 'sign_in');
});
