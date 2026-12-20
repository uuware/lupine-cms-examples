// The card gallery on the server: its template (../api/src/site/site.ts) in a database in memory. The home page has
// every group that is on, in its order, and the cards they name (a card chosen by the data: the page brings them all);
// an admin changes a group's layout, card and backgrounds with the flow of Manage › Groups, a visitor may not; values
// that are no card or no swatch are refused; a group turned off is not on the home page; the pictures are media.
// npm run cards:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import path from 'path';
import { cmsTestSite } from 'lupine.cms/api';
import { cardsSite } from '../api/src/site/site';

const admin = { id: 'a1', name: 'Ada', roles: ['admin'] };
const ann = { id: 'm1', name: 'Ann', roles: ['member'] };

test('the gallery: groups as their records say, cards, swatches, pictures', async (t) => {
  const bundle = await cardsSite();
  const site = await cmsTestSite(bundle, { host: 'cards.example.com' });
  t.after(() => site.close());

  // ---- the home page: the groups in their order, each with its items
  const home = await site.page('/');
  assert.strictEqual(home.status, 200);
  const groups = home.data.groups.items;
  assert.strictEqual(groups.length, 19);
  assert.deepStrictEqual(groups.slice(0, 4).map((g: any) => [g.layout, g.card]), [['feature', 'card-cover'], ['scroll', 'card-poster'], ['rank', 'card-line'], ['bento', 'card-overlay']]);
  const items = home.data.items.items;
  for (const g of groups) assert.ok(items.some((x: any) => x.group === g.id), `items of ${g.id}`);
  // every card a group names is there (the List's card comes from the data: all the cards are sent)
  for (const g of groups) assert.ok(home.globals[g.card], `the card ${g.card}`);
  assert.ok(Object.keys(home.globals).filter((k) => k.startsWith('card-')).length >= 30);
  assert.ok(['card-circle', 'card-color-tile', 'card-continue'].every((k) => home.globals[k]));
  assert.deepStrictEqual(groups.slice(15).map((g: any) => [g.layout, g.card, g.swatch]), [['icons', 'card-circle', null], ['iconGrid', 'card-icon', null], ['grid', 'card-color-tile', null], ['scroll3', 'card-continue', 'mint/night']]);
  assert.strictEqual(items.filter((x: any) => x.group === 17).length, 15);
  // the site's own swatches and palettes
  const s = bundle.site!;
  assert.deepStrictEqual(Object.keys(s.palettes || {}), ['warm', 'forest', 'mono']);
  for (const p of Object.values(s.palettes || {})) assert.ok(p.swatches?.hero && p.swatches?.band);

  // ---- /cards: every card with the same items
  const cards = await site.page('/cards');
  assert.strictEqual(cards.status, 200);
  assert.ok(cards.globals['card-cover'] && cards.globals['card-big-number']);

  // ---- an admin changes a group (Manage › Groups); a member may not
  const g3 = groups[2];
  const change = { id: g3.id, title: g3.title, layout: 'grid', card: 'card-tile', swatch: 'ocean', card_swatch: 'elevated', line: 'neon', line_swatch: 'neon', sort: g3.sort, on: true };
  const no = await site.flow('groups-save', change, ann);
  assert.strictEqual(no.ok, false);
  const yes = await site.flow('groups-save', change, admin);
  assert.ok(yes.ok, JSON.stringify(yes));
  const [after] = await site.records('group', { id: g3.id });
  assert.deepStrictEqual([after.layout, after.card, after.swatch, after.card_swatch], ['grid', 'card-tile', 'ocean', 'elevated']);

  // no card, no swatch: refused, the field says why
  for (const [field, value] of [['card', 'not a card!'], ['swatch', '{{ x }}'], ['layout', 'circle']] as const) {
    const r = await site.flow('groups-save', { ...change, [field]: value }, admin);
    assert.strictEqual(r.ok, false, `${field}: ${value}`);
    assert.ok(r.errors?.[field], `${field}: ${JSON.stringify(r.errors)}`);
  }

  // a group turned off is not on the home page
  const off = await site.flow('groups-save', { ...change, on: false }, admin);
  assert.ok(off.ok, JSON.stringify(off));
  const home2 = await site.page('/');
  assert.strictEqual(home2.data.groups.items.length, 18);
  assert.ok(!home2.data.groups.items.some((g: any) => g.id === g3.id));

  // ---- the manage pages are for admins
  assert.strictEqual((await site.page('/manage/groups', ann)).status, 403);
  assert.strictEqual((await site.page('/manage/groups', admin)).status, 200);
});

test('the pictures are media of the template', async () => {
  const b = await cardsSite(path.resolve('apps/cms-cards/api/resources/pics'));
  assert.strictEqual(b.media?.length, 20);
  assert.ok(b.media!.every((m) => /^2026-12\/demo-\d\d\.jpg$/.test(m.name) && m.data.length > 1000));
  // every picture an item points to is one of them
  const names = new Set(b.media!.map((m) => `/api/cms/media/${m.name}`));
  for (const it of b.records!.item) if (it.image) assert.ok(names.has(String(it.image)), String(it.image));
});
