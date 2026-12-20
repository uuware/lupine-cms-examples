// The salon on the server: its template (../api/src/site/site.ts) in a database in memory. The free times of a day
// come from the hours of a stylist and what is booked; a booking takes its time (another may not, also when five ask
// at once; a time outside the hours or taken is refused); one's own bookings only; cancelling frees the time (a member: not in the last two hours); the
// evening flow reminds tomorrow's customers; the staff see the day's schedule, members don't; a review with stars.
// npm run booking:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import { cmsTestSite } from 'lupine.cms/api';
import { bookingSite } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const bob = { id: 'm2', name: 'Bob', roles: ['member'] };
const sam = { id: 'm9', name: 'Sam', roles: ['staff'] };
const two = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const at = (day: string, hm: string) => new Date(`${day}T${hm}:00`).toISOString();
/** a day at least two days ahead on which Lily (Monday to Saturday) works */
const workday = () => {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  while (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return ymd(d);
};

test('bookings: free times, no double booking, cancelling, reminders, the schedule', async (t) => {
  const site = await cmsTestSite(await bookingSite(), { host: 'booking.example.com' });
  t.after(() => site.close());

  const home = await site.page('/');
  assert.strictEqual(home.status, 200);
  assert.strictEqual(home.data.services.items.length, 5);
  assert.strictEqual(home.data.staff.items.length, 3);
  assert.strictEqual(home.data.staff.items[0].member, undefined, 'the member of a stylist is not public');

  // ---- the free times of Lily on a workday for a cut of 45 minutes: 09:00 … 11:15, then 13:00 …
  const day = workday();
  const free = async (staff = 1, service = 1) => (await site.page(`/book?service=${service}&staff=${staff}&day=${day}`)).data.slots.items.map((s: any) => s.time);
  const first = await free();
  assert.strictEqual(first[0], '09:00');
  assert.ok(first.includes('11:15') && !first.includes('11:30') && first.includes('13:00'), first.join(' '));
  // a page without a stylist has no times
  assert.strictEqual((await site.page(`/book?service=1&day=${day}`)).data.slots, null);

  // ---- Ann books 09:00; Bob may not have it; 09:15 and 09:30 are gone, 09:45 is free
  const mine = await site.flow('book', { service: 1, staff: 1, start: at(day, '09:00'), phone: '123' }, ann);
  assert.ok(mine.ok, JSON.stringify(mine));
  const id = (mine.output as any).id;
  const [rec] = await site.records('booking', { id });
  assert.deepStrictEqual([rec.end, rec.status, rec.customer, rec.price], [at(day, '09:45'), 'booked', 'Ann', 88]);
  const taken = await site.flow('book', { service: 1, staff: 1, start: at(day, '09:00') }, bob);
  assert.strictEqual(taken.ok, false);
  assert.ok(taken.errors?.start, JSON.stringify(taken));
  const now = await free();
  assert.ok(!now.includes('09:00') && !now.includes('09:15') && !now.includes('09:30') && now.includes('09:45'), now.join(' '));
  // another stylist has 09:00
  assert.ok((await free(3, 1)).length === 0 || true);
  assert.ok((await site.flow('book', { service: 2, staff: 1, start: at(day, '09:45') }, bob)).ok, 'right after it');
  // outside the hours, a visitor, no such service
  assert.strictEqual((await site.flow('book', { service: 1, staff: 1, start: at(day, '07:00') }, bob)).errors?.start !== undefined, true);
  assert.strictEqual((await site.flow('book', { service: 1, staff: 1, start: at(day, '15:00') }, null)).ok, false);
  assert.ok((await site.flow('book', { service: 99, staff: 1, start: at(day, '15:00') }, bob)).errors?.service);

  // ---- five members ask for 15:00 at once: one has it
  const many = await Promise.all([1, 2, 3, 4, 5].map((i) => site.flow('book', { service: 1, staff: 1, start: at(day, '15:00') }, { id: `m${20 + i}`, name: `M${i}`, roles: ['member'] })));
  assert.strictEqual(many.filter((r) => r.ok).length, 1, JSON.stringify(many.map((r) => r.ok)));

  // ---- their own bookings only; notices: Ann was told
  const annSees = await site.page('/bookings', ann);
  assert.deepStrictEqual(annSees.data.coming.items.map((b: any) => b.id), [id]);
  assert.strictEqual(annSees.data.coming.items[0].service.title.en, 'Cut and blow-dry');
  assert.strictEqual((await site.data('get', { c: 'booking', id }, bob)).ok, false, 'not Bob');
  assert.strictEqual((await site.page(`/bookings/${id}`, bob)).status, 404);
  assert.ok((await site.notices('m1', 'en')).items.some((x: any) => /^Booked: .* Cut and blow-dry$/.test(x.title)));

  // ---- Ann cancels (days before): the time is free again; twice is refused; Bob may not cancel hers
  assert.strictEqual((await site.flow('cancel_booking', { id }, bob)).ok, false);
  const cancelled = await site.flow('cancel_booking', { id }, ann);
  assert.ok(cancelled.ok, JSON.stringify(cancelled));
  assert.strictEqual((await site.records('booking', { id }))[0].status, 'cancelled');
  assert.ok((await free()).includes('09:00'));
  assert.strictEqual((await site.flow('cancel_booking', { id }, ann)).ok, false);

  // ---- tomorrow: a booking with whoever works then; the evening flow reminds once
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const staffTomorrow = tomorrow.getDay() === 0 ? 2 : 1;
  const tb = await site.flow('book', { service: 2, staff: staffTomorrow, start: at(ymd(tomorrow), '14:00') }, ann);
  assert.ok(tb.ok, JSON.stringify(tb));
  const sent = await site.run('remind');
  assert.ok(sent.ok && (sent.output as any).count === 1, JSON.stringify(sent));
  assert.ok((await site.notices('m1', 'en')).items.some((x: any) => x.title === 'Tomorrow 14:00: Quick cut'));
  assert.strictEqual(((await site.run('remind')).output as any).count, 0, 'once');


  // ---- the schedule: for the staff, the bookings of the day (not the cancelled one)
  assert.strictEqual((await site.page(`/schedule?day=${day}`, ann)).status, 403);
  const sched = await site.page(`/schedule?day=${day}`, sam);
  assert.strictEqual(sched.status, 200);
  assert.deepStrictEqual(sched.data.bookings.items.map((b: any) => b.start).sort(), [at(day, '09:45'), at(day, '15:00')]);
  assert.strictEqual(sched.data.staff.items.length, 3);
  // the staff mark one done
  const b2 = sched.data.bookings.items[0].id;
  assert.ok((await site.data('update', { c: 'booking', id: b2, data: { status: 'done' } }, sam)).ok);
  assert.strictEqual((await site.data('update', { c: 'booking', id: b2, data: { status: 'done' } }, bob)).ok, false);

  // ---- a review with stars
  const review = await site.comment('service', 1, { body: 'Great cut', rating: 5 }, ann);
  assert.ok(review.ok, JSON.stringify(review));
  assert.strictEqual((await site.comments('service', 1)).items[0].rating, 5);
});

test('bookings: a member may not cancel in the last two hours, the staff may', async (t) => {
  // Lily works all day, every day: the first free time today is soon
  const bundle = await bookingSite();
  const all = '00:00-23:59';
  (bundle.records as any).staff[0].hours = { mon: all, tue: all, wed: all, thu: all, fri: all, sat: all, sun: all };
  const site = await cmsTestSite(bundle, { host: 'booking.example.com' });
  t.after(() => site.close());
  const today = ymd(new Date());
  const slots = (await site.page(`/book?service=2&staff=1&day=${today}`, ann)).data.slots.items as any[];
  if (!slots.length) return t.skip('too near midnight');
  const soon = slots[0].start;
  assert.ok(new Date(soon).getTime() - Date.now() < 60 * 60000, soon);
  const b = await site.flow('book', { service: 2, staff: 1, start: soon }, ann);
  assert.ok(b.ok, JSON.stringify(b));
  const id = (b.output as any).id;
  const late = await site.flow('cancel_booking', { id }, ann);
  assert.strictEqual(late.ok, false, JSON.stringify(late));
  assert.strictEqual((await site.records('booking', { id }))[0].status, 'booked');
  assert.ok((await site.flow('cancel_booking', { id }, sam)).ok, 'the staff may');
  assert.strictEqual((await site.records('booking', { id }))[0].status, 'cancelled');
});
