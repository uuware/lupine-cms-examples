// The shop without code of its own, on the server: its template (../api/src/site/site.ts) in a database in memory; an
// order priced by the flow place_order (the prices of the database, the options by their places, sold out refused),
// its lines, the points once it is picked up (give_points, once), a cancelled order not in what sold most, the numbers
// of today for the staff (aggregate), the board (a flow that gives only numbers), an order and a table by their codes.
// npm run shop:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import { cmsTestSite, getPayment } from 'lupine.cms/api';
import { shopSite } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const bob = { id: 'm2', name: 'Bob', roles: ['member'] };
const staff = { id: 'm9', name: 'Sam', roles: ['staff'] };

test('the shop: orders, points, the numbers of today, the board, codes', async (t) => {
  const site = await cmsTestSite(await shopSite(), { host: 'coffee.example.com' });
  t.after(() => site.close());

  // ---- an order: a muffin (18) and two large iced americanos (22 + 3); a price sent by the app does not count
  const r1 = await site.flow('place_order', { name: 'Ann', items: [{ product: 9, qty: 1, price: 1 }, { product: 2, qty: 2, options: [1, 1], price: 1 }] }, ann);
  assert.ok(r1.ok, JSON.stringify(r1));
  const code1 = (r1.output as any).code;
  const [o1] = await site.records('orders', { code: code1 });
  assert.strictEqual(o1.total, 68);
  assert.strictEqual(o1.number, 1);
  assert.strictEqual(o1.status, 'new');
  assert.strictEqual(o1.kind, 'away');
  assert.deepStrictEqual(o1.items.map((l: any) => [l.product, l.qty, l.price, l.sum]), [[9, 1, 18, 18], [2, 2, 25, 50]]);
  assert.deepStrictEqual(o1.items[1].optionNames.map((x: any) => x.en), ['Large', 'Iced']);
  assert.deepStrictEqual((await site.records('order_line', { order: o1.id })).map((l) => [l.product, l.qty, l.sum]), [[9, 1, 18], [2, 2, 50]]);

  // an option that isn't there is the first; the sugar of a mocha starts at its own (less); oat milk +4
  const r2 = await site.flow('place_order', { name: 'Bob', table: 'A1', items: [{ product: 2, qty: 1, options: [9] }, { product: 4, qty: 1, options: [0, 0, 1] }] }, bob);
  assert.ok(r2.ok, JSON.stringify(r2));
  const [o2] = await site.records('orders', { code: (r2.output as any).code });
  assert.deepStrictEqual(o2.items.map((l: any) => l.price), [22, 36]);
  assert.deepStrictEqual(o2.items[1].optionNames.map((x: any) => x.en), ['Regular', 'Hot', 'Oat milk', 'Less']);
  assert.strictEqual(o2.kind, 'here');
  assert.strictEqual(o2.number, 2);

  // refused: sold out, not on sale, a wrong quantity, an empty cart, no name
  const no = async (input: { [k: string]: unknown }, field: string) => {
    const r = await site.flow('place_order', { name: 'X', ...input }, null);
    assert.strictEqual(r.ok, false, JSON.stringify(input));
    assert.ok(r.errors?.[field], `${JSON.stringify(input)}: ${JSON.stringify({ ...r, steps: undefined })}`);
  };
  await no({ items: [{ product: 7, qty: 1 }] }, 'items');
  await no({ items: [{ product: 999, qty: 1 }] }, 'items');
  await no({ items: [{ product: 9, qty: 0 }] }, 'items');
  await no({ items: [{ product: 9, qty: 100 }] }, 'items');
  await no({ items: [] }, 'items');
  await no({ name: '', items: [{ product: 9, qty: 1 }] }, 'name');
  assert.strictEqual((await site.records('orders')).length, 2);

  // a guest orders too (no account); a third order, then cancelled
  const r3 = await site.flow('place_order', { name: 'Guest', items: [{ product: 8, qty: 3 }] }, null);
  assert.ok(r3.ok, JSON.stringify(r3));
  const [o3] = await site.records('orders', { code: (r3.output as any).code });

  // ---- the staff: only they change the status
  assert.strictEqual((await site.flow('order_status', { id: o1.id, status: 'done' }, ann)).ok, false);
  assert.ok((await site.flow('order_status', { id: o1.id, status: 'ready' }, staff)).ok);
  // Ann is told (her order page follows by itself: live)
  const told = (await site.notices('m1')).items;
  assert.ok(told.some((x: any) => /1/.test(x.title) && x.link === `/o/${code1}`), JSON.stringify(told));
  // (the order page is live for whoever has the code: the signed name of the order, not the collection that a guest may not list)
  const liveNames = Object.keys((await site.page(`/o/${code1}`)).live || {});
  assert.ok(liveNames.length === 1 && liveNames[0].startsWith(`orders.${o1.id}.`), JSON.stringify(liveNames));
  assert.ok((await site.flow('order_status', { id: o3.id, status: 'cancelled' }, staff)).ok);
  assert.deepStrictEqual((await site.records('order_line', { order: o3.id })).map((l) => l.cancelled), [true]);

  // the board: numbers only
  const board = await site.flow('board', {}, null);
  assert.deepStrictEqual(board.output, { making: [2], ready: [1] });

  // ---- paying online: whoever has the code asks for a payment of the order's total; paid (the mock provider of the
  // test site), the order is paid and Ann is told; nothing more to pay then, nor for a cancelled order or a wrong code
  const pay = await site.flow('pay_order', { code: code1 }, null);
  assert.ok(pay.ok, JSON.stringify(pay));
  const url = (pay.output as any).url;
  assert.match(url, /^\/api\/cms\/pay\/mock\?t=/);
  assert.strictEqual((await getPayment(url.split('t=')[1]))!.amount, o1.total);
  assert.strictEqual((await site.page(`/o/${code1}`)).data.o.paid, false);
  assert.strictEqual((await site.pay(url, 'paid'))!.status, 'paid');
  assert.strictEqual((await site.page(`/o/${code1}`)).data.o.paid, true);
  assert.ok((await site.notices('m1')).items.some((x: any) => /paid|付款/.test(x.title) && x.link === `/o/${code1}`));
  assert.strictEqual((await site.flow('pay_order', { code: code1 }, null)).code, 'rejected');
  assert.strictEqual((await site.flow('pay_order', { code: o3.code }, null)).code, 'rejected');
  assert.strictEqual((await site.flow('pay_order', { code: 'nope-nope' }, null)).code, 'rejected');

  // ---- points: once it is picked up, a point for each yuan, once; a guest's order gives none
  assert.ok((await site.flow('order_status', { id: o1.id, status: 'done' }, staff)).ok);
  assert.deepStrictEqual((await site.records('points')).map((p) => [p.member, p.points]), [['m1', 68]]);
  assert.strictEqual((await site.records('orders', { id: o1.id }))[0].points, 68);
  assert.ok((await site.flow('order_status', { id: o1.id, status: 'done' }, staff)).ok);
  assert.deepStrictEqual((await site.records('points')).map((p) => p.points), [68]);
  const r4 = await site.flow('place_order', { name: 'Ann', items: [{ product: 8, qty: 1 }] }, ann);
  const [o4] = await site.records('orders', { code: (r4.output as any).code });
  assert.ok((await site.flow('order_status', { id: o4.id, status: 'done' }, staff)).ok);
  assert.deepStrictEqual((await site.records('points')).map((p) => [p.member, p.points]), [['m1', 84]]);

  // what a member sees: their points, their orders
  const my = await site.page('/my', ann);
  assert.strictEqual(my.status, 200);
  assert.strictEqual(my.data.pts.points, 84);
  assert.deepStrictEqual(my.data.mine.items.map((o: any) => o.code).sort(), [code1, o4.code].sort());
  assert.strictEqual((await site.page('/my', bob)).data.pts, null);

  // ---- the numbers of today (orders not cancelled: 68 + 58 + 16), what sold most (not the cancelled croissants)
  const today = await site.page('/staff', staff);
  assert.strictEqual(today.status, 200);
  assert.deepStrictEqual(today.data.s, { orders: 3, sales: 142, average: 142 / 3 });
  assert.deepStrictEqual(Object.fromEntries(today.data.by.map((g: any) => [g.status, g.n])), { new: 1, done: 2, cancelled: 1 });
  const top = today.data.top.map((x: any) => [x.product.id, x.qty, x.sum]);
  assert.deepStrictEqual(top[0], [2, 3, 72]);
  assert.deepStrictEqual(top.slice(1).sort((a: number[], b: number[]) => a[0] - b[0]), [[4, 1, 36], [8, 1, 16], [9, 1, 18]]);
  // not for a member
  assert.strictEqual((await site.page('/staff', ann)).status, 403);

  // ---- an order by its code, for whoever has it; a table by its code; the tables with their addresses for the staff
  const order = await site.page(`/o/${code1}`);
  assert.strictEqual(order.status, 200);
  assert.strictEqual(order.data.o.number, 1);
  assert.strictEqual(order.data.o.name, undefined);
  assert.strictEqual((await site.page('/o/nothing00')).status, 404);
  const table = await site.page('/t/ta128t5');
  assert.deepStrictEqual(table.data.table, { id: 1, name: 'A1', seats: 4, token: 'ta128t5' });
  assert.strictEqual((await site.page('/t/nothing')).status, 404);
  const tables = await site.page('/staff/tables', staff);
  assert.strictEqual(tables.data.tables.items.length, 6);
  assert.strictEqual(tables.origin, 'https://coffee.example.com');
});

test('the shop: coupons and the receipt', async (t) => {
  const site = await cmsTestSite(await shopSite(), { host: 'coffee.example.com' });
  t.after(() => site.close());
  const cart = [{ product: 9, qty: 1 }, { product: 2, qty: 2, options: [1, 1] }]; // 18 + 50
  const order = async (coupon: string) => {
    const r = await site.flow('place_order', { name: 'Ann', items: cart, coupon }, null);
    return r.ok ? (await site.records('orders', { code: (r.output as any).code }))[0] : r;
  };
  const uses = async (code: string) => (await site.records('coupon', { code }))[0].uses;

  // 5 off from 20 (the code as it is typed: small letters, spaces); 10 percent off
  const o1 = await order(' welcome5 ');
  assert.deepStrictEqual([o1.coupon, o1.discount, o1.total], ['WELCOME5', 5, 63]);
  assert.strictEqual(await uses('WELCOME5'), 1);
  const o2 = await order('LATTE10');
  assert.deepStrictEqual([o2.coupon, o2.discount, o2.total], ['LATTE10', 6.8, 61.2]);
  // none: nothing off
  const o3 = await order('');
  assert.deepStrictEqual([o3.coupon, o3.discount, o3.total], [null, 0, 68]);

  // refused on the field coupon (and nothing saved): no such code, under its total, off, out of its days, used up
  const no = async (coupon: string, items = cart) => {
    const before = (await site.records('orders')).length;
    const r = await site.flow('place_order', { name: 'Ann', items, coupon }, null);
    assert.strictEqual(r.ok, false, coupon);
    assert.ok(r.errors?.coupon, `${coupon}: ${JSON.stringify({ ...r, steps: undefined })}`);
    assert.strictEqual((await site.records('orders')).length, before);
  };
  await no('NOPE');
  await no('WELCOME5', [{ product: 9, qty: 1 }]);
  const make = async (data: { [k: string]: unknown }) => assert.ok((await site.data('create', { c: 'coupon', data }, 'editor')).ok);
  await make({ code: 'OFF', amount: 3, on: false });
  await make({ code: 'OLD', amount: 3, to: '2020-01-01' });
  await make({ code: 'LATER', amount: 3, from: '2099-01-01' });
  await make({ code: 'ONCE', amount: 100, max_uses: 1 });
  await no('OFF');
  await no('OLD');
  await no('LATER');
  // never more than the order; once only
  const o4 = await order('once');
  assert.deepStrictEqual([o4.discount, o4.total], [68, 0]);
  await no('ONCE');
  assert.strictEqual(await uses('ONCE'), 1);
  // a guest can't see the coupons
  assert.strictEqual((await site.data('list', { c: 'coupon' }, null)).ok, false);

  // the receipt: the order by its code, with what was taken off
  const receipt = await site.page(`/o/${o1.code}/receipt`);
  assert.strictEqual(receipt.status, 200);
  assert.deepStrictEqual([receipt.data.o.number, receipt.data.o.discount, receipt.data.o.total], [o1.number, 5, 63]);
  assert.strictEqual((await site.page('/o/nothing00/receipt')).status, 404);
});
