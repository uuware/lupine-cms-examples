// The book site without code of its own, on the server: its template (../api/src/site/site.ts) with the books of
// api/resources/books in a database in memory; the numbers of a book (chapters, words, the latest: rollups), a
// chapter with the ones before and after, its text only for those who may read it, the reads counted, the bookmark of
// the shelf, search, the import of a whole text (text.sections) with an address made from its title.
// npm run book:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import path from 'path';
import { cmsTestSite, flushViews } from 'lupine.cms/api';
import { bookSite } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const admin = { id: 'm9', name: 'Ed', roles: ['admin'] };

test('the book site: chapters, members, reads, the shelf, search, import', async (t) => {
  const site = await cmsTestSite(await bookSite(path.join(process.cwd(), 'apps/cms-book/api/resources/books')));
  t.after(() => site.close());

  // ---- the numbers of the books: worked out from their chapters
  const books = await site.records('book');
  assert.deepStrictEqual(books.map((b) => b.slug), ['a-q', 'alice', 'aesop']);
  for (const b of books) {
    const chs = await site.records('chapter', { book: b.id }, ['n']);
    assert.ok(chs.length > 1, b.slug);
    assert.strictEqual(b.chapters, chs.length, b.slug);
    assert.strictEqual(b.words, chs.reduce((s, c) => s + c.words, 0), b.slug);
    assert.strictEqual(b.latest, chs[chs.length - 1].title, b.slug);
    assert.ok(chs.every((c) => c.words > 0), b.slug);
  }
  const aq = books[0];

  // ---- a chapter: its title, the ones before and after, the text; a read counted
  const c1 = await site.page('/b/a-q/1');
  assert.strictEqual(c1.status, 200);
  assert.match(c1.data.ch.title, /^第一章/);
  assert.strictEqual(c1.data.ch.prev, null);
  assert.strictEqual(c1.data.ch.next.n, 2);
  assert.ok(c1.data.text.body.length > 100);
  const c2 = await site.page('/b/a-q/2');
  assert.deepStrictEqual([c2.data.ch.prev.n, c2.data.ch.next.n], [1, 3]);
  assert.strictEqual((await site.page('/b/a-q/999')).status, 404);
  assert.strictEqual((await site.page('/b/nothing/1')).status, 404);
  await flushViews();
  // two chapters read by the same visitor: one read of the book (once a visitor in 10 minutes)
  assert.strictEqual((await site.records('book', { id: aq.id }))[0].hits, aq.hits + 1);

  // ---- a book for members: the titles for everybody, the text only signed in
  const locked = await site.page('/b/aesop/2');
  assert.strictEqual(locked.status, 200);
  assert.ok(locked.data.ch.title);
  assert.strictEqual(locked.data.text, null);
  assert.ok((await site.page('/b/aesop/2', ann)).data.text.body.length > 20);

  // ---- the shelf: kept, then the bookmark follows the chapter opened (once it is on the shelf)
  const aesop = books[2];
  assert.ok((await site.flow('bookmark', { book: aesop.id, n: 2, title: 'x' }, ann)).ok);
  assert.strictEqual((await site.records('shelf')).length, 0);
  assert.strictEqual((await site.flow('shelf_add', { book: aesop.id, slug: 'aesop', title: aesop.title }, null)).ok, false);
  assert.ok((await site.flow('shelf_add', { book: aesop.id, slug: 'aesop', title: aesop.title }, ann)).ok);
  assert.ok((await site.flow('bookmark', { book: aesop.id, n: 2, title: 'The Ant' }, ann)).ok);
  assert.deepStrictEqual((await site.records('shelf')).map((s) => [s.created_by, s.n, s.chapter]), [['m1', 2, 'The Ant']]);
  const shelf = await site.page('/shelf', ann);
  assert.strictEqual(shelf.data.list.items[0].n, 2);
  // kept on a shelf: counted (the ranking Most kept)
  assert.strictEqual((await site.records('book', { id: aesop.id }))[0].readers, 1);
  assert.strictEqual((await site.page('/')).data.kept[0]?.slug ?? (await site.page('/')).data.kept.items[0].slug, 'aesop');
  // a new chapter: who keeps the book is told
  const added = await site.data('create', { c: 'chapter', data: { book: aesop.id, n: 99, title: 'The New Fable', body: 'Once.' } }, 'editor');
  assert.ok(added.ok, JSON.stringify(added));
  await site.jobs();
  const told = (await site.notices('m1')).items;
  assert.ok(told.some((x: any) => /The New Fable/.test(x.title) && x.link === '/b/aesop/99'), JSON.stringify(told));
  // a review with stars; a visitor writes none
  assert.ok((await site.comment('book', aesop.id, { body: 'Short and wise.', rating: 5 }, ann)).ok);
  assert.strictEqual((await site.comments('book', aesop.id)).items[0].rating, 5);
  // a visitor's bookmark: refused (the page doesn't ask: if user)
  assert.strictEqual((await site.flow('bookmark', { book: aesop.id, n: 3 }, null)).ok, false);

  // ---- search: words of the title, author, address or summary; nothing asked: nothing
  assert.deepStrictEqual((await site.page('/s?q=carroll')).data.found.items.map((b: any) => b.slug), ['alice']);
  assert.deepStrictEqual((await site.page('/s?q=阿Q')).data.found.items.map((b: any) => b.slug), ['a-q']);
  assert.strictEqual((await site.page('/s')).data.found, null);

  // ---- import: admins only; chapters by their titles; an address from the title; a wrong address refused
  const text = 'The Tales\n\nChapter 1\nOne two three.\n\nChapter 2\nFour five.\n\nChapter 3\nSix.';
  assert.strictEqual((await site.flow('import_book', { title: 'The Tales', text }, ann)).ok, false);
  const r = await site.flow('import_book', { title: 'The Tales', author: 'Me', text, category: 1 }, admin);
  assert.ok(r.ok, JSON.stringify({ ...r, steps: undefined }));
  assert.deepStrictEqual(r.output, { id: 4, slug: 'the-tales', chapters: 3 });
  const tales = (await site.records('book', { id: 4 }))[0];
  assert.deepStrictEqual([tales.chapters, tales.words, tales.latest, tales.state, tales.access], [3, 6, 'Chapter 3', 'published', 'public']);
  assert.strictEqual((await site.records('book_import'))[0].chapters, 3);
  assert.strictEqual((await site.page('/b/the-tales/3')).data.text.body, 'Six.');
  const bad = await site.flow('import_book', { title: 'X', slug: 'Not ok', text }, admin);
  assert.ok(bad.errors?.slug, JSON.stringify(bad.errors));
  const taken = await site.flow('import_book', { title: 'Y', slug: 'the-tales', text }, admin);
  assert.strictEqual(taken.ok, false);
  assert.strictEqual((await site.records('book')).length, 4);
  // a Chinese title: an address of its own
  const zh = await site.flow('import_book', { title: '呐喊', text: '第一章 一\n一。\n第二章 二\n二。' }, admin);
  assert.match((zh.output as any).slug, /^book-[a-z0-9]{6}$/);
});
