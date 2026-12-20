// The invoices on the server: their template (../api/src/site/site.ts) in a database in memory. A member fills in the
// examples (two customers, three invoices: paid, sent and overdue, a draft) and sees what is owed and overdue; makes a
// customer and an invoice with lines (a bad line refused, the number from the business, the tax rate, the totals
// worked out); edits the draft (the totals follow), sends it, can't send it back or change it, marks it paid; the
// history of the invoice says each change in the page's language; duplicates it; the status may not skip (draft →
// paid); another member sees none of it; a draft is deleted, a sent one isn't; the CSV is their own.
// npm run invoice:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import { cmsTestSite } from 'lupine.cms/api';
import { invoiceSite } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const bob = { id: 'm2', name: 'Bob', roles: ['member'] };

test('invoices: examples, lines and totals, numbers, statuses, history, print view, own data', async (t) => {
  const site = await cmsTestSite(await invoiceSite());
  t.after(() => site.close());
  const inv = async (id: number) => (await site.records('invoice', { id }))[0];

  // ---- a visitor: the banner; the invoices are for members
  const visitor = await site.page('/');
  assert.strictEqual(visitor.status, 200);
  assert.strictEqual(visitor.data.latest, null);
  assert.strictEqual((await site.page('/invoices')).status, 403);

  // ---- Ann fills in the examples (once)
  assert.strictEqual((await site.page('/', ann)).data.latest.total, 0);
  const sample = await site.flow('sample', { lang: 'en' }, ann);
  assert.ok(sample.ok, JSON.stringify(sample));
  assert.strictEqual((await site.flow('sample', { lang: 'en' }, ann)).ok, false, 'there are customers already');
  const home = await site.page('/', ann);
  assert.strictEqual(home.data.latest.total, 3);
  assert.strictEqual(home.data.biz.name, 'Ann Studio');
  const [paid, sent, draft] = (await site.records('invoice', {}, ['id'])) as any[];
  assert.deepStrictEqual([paid.number, sent.number, draft.number], ['INV-0001', 'INV-0002', 'INV-0003']);
  assert.deepStrictEqual([paid.status, sent.status, draft.status], ['paid', 'sent', 'draft']);
  // 4800 + 600 = 5400, 6% tax: 324, 5724; 12 × 150 + 800 = 2600, 156, 2756
  assert.deepStrictEqual([paid.subtotal, paid.tax, paid.total], [5400, 324, 5724]);
  assert.strictEqual(sent.total, 2756);
  assert.deepStrictEqual(paid.lines[0], { item: 'Website design', qty: 1, price: 4800 });
  const byStatus = (s: string, what = 'sum') => home.data.stats.find((r: any) => r.status === s)?.[what];
  assert.strictEqual(byStatus('sent'), 2756);
  assert.strictEqual(byStatus('draft', 'n'), 1);
  assert.deepStrictEqual([home.data.overdue.n, home.data.overdue.sum], [1, 2756], 'issued 45 days ago, due in 30: overdue');
  const [northwind, kettle] = (await site.records('customer', {}, ['id'])) as any[];
  assert.deepStrictEqual([northwind.invoices, kettle.owed], [2, 2756], 'the rollups of the customers');

  // ---- by status, a number
  assert.strictEqual((await site.page('/invoices?status=overdue', ann)).data.list.total, 1);
  assert.strictEqual((await site.page('/invoices?status=paid', ann)).data.sums.sum, 5724);
  assert.strictEqual((await site.page('/invoices?q=0003', ann)).data.list.items[0].id, draft.id);

  // ---- a new invoice: a bad line refused, one without lines too; then the next number, the tax rate of the business
  const c = await site.data('create', { c: 'customer', data: { name: 'Delta Print', email: 'd@example.com' } }, ann);
  assert.ok(c.ok, JSON.stringify(c));
  const cid = c.record?.id ?? c.id;
  const bad = await site.flow('new_invoice', { customer: cid, lines: [{ item: 'Flyers', qty: 'many', price: 2 }] }, ann);
  assert.strictEqual(bad.ok, false);
  assert.strictEqual((bad as any).errors?.lines?.error, 'line', JSON.stringify(bad));
  assert.strictEqual((await site.flow('new_invoice', { customer: cid, lines: [{}] }, ann)).ok, false, 'one line at least');
  assert.strictEqual((await site.flow('new_invoice', { customer: cid, lines: [{ item: 'x', qty: 1, price: 1 }] }, bob)).ok, false, "not Bob's customer");
  const made = await site.flow('new_invoice', { customer: cid, issued: '2026-12-01', lines: [{ item: 'Flyers', qty: '500', price: '0.4' }, { item: '', qty: '' }, { item: 'Design', qty: 1, price: 300 }] }, ann);
  assert.ok(made.ok, JSON.stringify(made));
  const id = (made.output as any).id;
  let x = await inv(id);
  assert.deepStrictEqual([x.number, x.status, x.due, x.tax_rate, x.subtotal, x.tax, x.total], ['INV-0004', 'draft', '2026-12-31', 6, 500, 30, 530]);
  assert.strictEqual(x.lines.length, 2, 'the empty line left out');

  // ---- the draft is changed: the totals follow; the status not by an update
  const upd = await site.data('update', { c: 'invoice', id, data: { lines: [...x.lines, { item: 'Delivery', qty: 1, price: 50 }], note: 'Thank you!' } }, ann);
  assert.ok(upd.ok, JSON.stringify(upd));
  x = await inv(id);
  assert.deepStrictEqual([x.subtotal, x.total, x.note], [550, 583, 'Thank you!']);
  await site.data('update', { c: 'invoice', id, data: { status: 'paid' } }, ann);
  assert.strictEqual((await inv(id)).status, 'draft', 'not a field she may change');

  // ---- draft → paid is not allowed; sent, then no more changes of it; paid
  assert.strictEqual((await site.flow('set_status', { invoice: id, status: 'paid' }, ann)).ok, false);
  assert.ok((await site.flow('set_status', { invoice: id, status: 'sent' }, ann)).ok);
  assert.strictEqual((await site.flow('set_status', { invoice: id, status: 'draft' }, ann)).ok, false, 'a sent invoice goes back to no draft');
  assert.strictEqual((await site.data('update', { c: 'invoice', id, data: { note: 'changed' } }, ann)).ok, false, 'a sent invoice is not changed');
  assert.strictEqual((await site.flow('set_status', { invoice: id, status: 'paid' }, bob)).ok, false, "not Bob's");
  assert.ok((await site.flow('set_status', { invoice: id, status: 'paid' }, ann)).ok);
  x = await inv(id);
  assert.strictEqual(x.status, 'paid');
  assert.ok(/^\d{4}-\d\d-\d\d$/.test(x.paid_on));
  assert.strictEqual((await site.flow('set_status', { invoice: id, status: 'void' }, ann)).ok, false, 'paid stays paid');

  // ---- the page of the invoice: the paper, its customer, the business, the history in the page's language
  const p = await site.page(`/en/i/${id}`, ann);
  assert.strictEqual(p.status, 200);
  assert.strictEqual(p.data.cust.name, 'Delta Print');
  assert.strictEqual(p.data.biz.name, 'Ann Studio');
  const h = p.data.changes;
  assert.deepStrictEqual(h.map((c: any) => c.action), ['update', 'update', 'update', 'create']);
  assert.strictEqual(h[0].by.name, 'Ann');
  assert.ok(h[0].text.includes('Status: Sent → Paid'), h[0].text);
  assert.ok(h[2].text.includes('Lines: Flyers, Design → Flyers, Design, Delivery'), h[2].text);
  assert.ok(h[2].text.includes('Total: 530 → 583'), h[2].text);
  const zh = await site.page(`/i/${id}`, ann);
  assert.ok(zh.data.changes[0].text.includes('状态: 已发送 → 已付款'), zh.data.changes[0].text);
  assert.strictEqual((await site.page(`/i/${id}?print=1`, ann)).status, 200, 'the page to print');
  assert.strictEqual((await site.page(`/i/${id}`, bob)).status, 404, "not Bob's");
  assert.strictEqual((await site.page(`/i/${id}/edit`, ann)).status, 404, 'a paid invoice is no draft to edit');
  assert.strictEqual((await site.page(`/i/${draft.id}/edit`, ann)).status, 200);

  // ---- duplicate: a new draft, the next number, the same lines
  const dup = await site.flow('duplicate', { invoice: id }, ann);
  assert.ok(dup.ok, JSON.stringify(dup));
  const d = await inv((dup.output as any).id);
  assert.deepStrictEqual([d.number, d.status, d.total, d.customer], ['INV-0005', 'draft', 583, cid]);

  // ---- Bob: nothing of Ann's; his own numbers start at 1
  assert.strictEqual((await site.page('/invoices', bob)).data.list.total, 0);
  assert.strictEqual((await site.page('/customers', bob)).data.people.total, 0);
  const bc = await site.data('create', { c: 'customer', data: { name: 'Echo' } }, bob);
  const bobs = await site.flow('new_invoice', { customer: bc.record?.id ?? bc.id, lines: [{ item: 'Help', qty: 2, price: 10 }] }, bob);
  assert.strictEqual((await inv((bobs.output as any).id)).number, 'INV-0001');

  // ---- delete: a draft yes, a sent one no; the CSV is hers
  assert.strictEqual((await site.data('delete', { c: 'invoice', id: sent.id }, ann)).ok, false);
  assert.ok((await site.data('delete', { c: 'invoice', id: d.id }, ann)).ok);
  const csv = await site.csv('invoice', undefined, ann);
  assert.ok(csv.ok);
  assert.strictEqual(csv.rows!.length - 1, 4);
  assert.strictEqual((await site.page('/settings', ann)).data.biz.tax_rate, 6);
});
