// The forum on the server: its template (../api/src/site/site.ts) in a database in memory. Visitors read the seeded
// questions (newest, by votes, without answers, a tag, words); a member asks (a bad question refused, the profile
// made), another answers (a notice to the asker); votes up and down (once each, not on one's own, taken back) move the
// score and the reputation; the asker accepts (+15) and moves it; reports hide a post after three, a moderator shows
// it again; at most 6 posts in 10 minutes; own posts only are changed; the sitemap and the feed.
// npm run forum:test (in the root of lupine-cms-examples)
import test from 'node:test';
import assert from 'node:assert';
import { cmsTestSite } from 'lupine.cms/api';
import { forumSite } from '../api/src/site/site';

const ann = { id: 'm1', name: 'Ann', roles: ['member'] };
const bob = { id: 'm2', name: 'Bob', roles: ['member'] };
const cy = { id: 'm3', name: 'Cy', roles: ['member'] };
const dee = { id: 'm4', name: 'Dee', roles: ['member'] };
const mod = { id: 'm9', name: 'Mo', roles: ['member', 'moderator'] };

test('forum: questions, answers, votes, reputation, accept, reports, moderation, limits, seo', async (t) => {
  const site = await cmsTestSite(await forumSite(), { host: 'forum.example.com' });
  t.after(() => site.close());
  const rep = async (member: string) => (await site.records('profile', { member }))[0]?.reputation;
  const post = async (id: number) => (await site.records('post', { id }))[0];

  // ---- a visitor: the seeded questions, sorted three ways, a tag, a search
  const home = await site.page('/');
  assert.strictEqual(home.status, 200);
  assert.strictEqual(home.data.list.total, 5);
  assert.ok(home.data.list.items[0].author?.title, 'the author by name');
  assert.ok(home.data.tags.some((r: any) => r.tags === 'lupine' && r.n === 2), JSON.stringify(home.data.tags));
  const byVotes = await site.page('/questions?sort=votes');
  assert.ok(byVotes.data.byVotes.items[0].score >= byVotes.data.byVotes.items[4].score);
  const open = await site.page('/questions?sort=open');
  assert.deepStrictEqual(open.data.list.items.map((q: any) => q.answers), [0]);
  assert.strictEqual((await site.page('/questions?tag=database')).data.list.total, 2);
  assert.strictEqual((await site.page('/questions?q=Promise')).data.list.total, 1);
  const q1 = await site.page('/q/1');
  assert.strictEqual(q1.status, 200);
  assert.strictEqual(q1.data.answers.items.length, 2);
  assert.strictEqual((await site.page('/q/2')).status, 404, 'an answer is not a question page');
  assert.strictEqual((await site.page('/ask')).status, 403);

  // ---- Ann asks: too short refused, then a question with tags; her profile is made
  const short = await site.flow('ask', { title: 'Help', body: 'x' }, ann);
  assert.strictEqual(short.ok, false);
  const asked = await site.flow('ask', { title: 'How do I sort records by votes?', body: 'A list of posts, the best first. **How?**', tags: 'Lupine, #sort' }, ann);
  assert.ok(asked.ok, JSON.stringify(asked));
  const qid = (asked.output as any).id;
  const q = await post(qid);
  assert.deepStrictEqual([q.kind, q.tags, q.score, q.answers], ['q', ['lupine', 'sort'], 0, 0]);
  assert.strictEqual(await rep('m1'), 1);

  // ---- Bob answers: Ann gets a notice
  const a1 = await site.flow('answer', { question: qid, body: 'Give the data source `sort: ["-score"]`.' }, bob);
  assert.ok(a1.ok, JSON.stringify(a1));
  const aid = (a1.output as any).id;
  assert.strictEqual((await post(qid)).answers, 1);
  const notes = await site.notices('m1', 'en');
  assert.ok(notes.items.some((x: any) => /Bob answered/.test(x.title)), JSON.stringify(notes.items));
  assert.strictEqual((await site.flow('answer', { question: aid, body: 'An answer to an answer?' }, cy)).ok, false, 'only on questions');

  // ---- votes: up, the same again takes it back, down; not on one's own; one each
  assert.ok((await site.flow('vote', { post: aid, value: 1 }, ann)).ok);
  assert.ok((await site.flow('vote', { post: aid, value: 1 }, cy)).ok);
  assert.strictEqual((await post(aid)).score, 2);
  assert.strictEqual(await rep('m2'), 11);
  const back = await site.flow('vote', { post: aid, value: 1 }, cy);
  assert.deepStrictEqual(back.output, { score: 1, mine: 0 });
  assert.strictEqual(await rep('m2'), 6);
  assert.ok((await site.flow('vote', { post: aid, value: -1 }, cy)).ok);
  assert.strictEqual((await post(aid)).score, 0);
  assert.strictEqual(await rep('m2'), 4, '+5 −2 from 1 … 6 − 2');
  assert.ok((await site.flow('vote', { post: aid, value: 1 }, cy)).ok, 'down to up');
  assert.strictEqual(await rep('m2'), 11);
  assert.strictEqual((await site.flow('vote', { post: aid, value: 1 }, bob)).ok, false, 'not on his own');
  assert.strictEqual((await site.flow('vote', { post: aid, value: 5 }, dee)).ok, false);
  assert.strictEqual((await site.records('vote', { post: aid })).length, 2);
  const dup = await site.data('create', { c: 'vote', data: { post: aid, value: 1 } }, ann);
  assert.strictEqual(dup.ok, false, 'no direct writes');

  // ---- Ann accepts Bob's answer (+15), Cy's answer instead (Bob −15), and Bob may not accept
  const a2 = await site.flow('answer', { question: qid, body: 'Or sort them on the device after loading them.' }, cy);
  assert.strictEqual((await site.flow('accept', { answer: aid }, bob)).ok, false, 'only the asker');
  assert.ok((await site.flow('accept', { answer: aid }, ann)).ok);
  assert.strictEqual((await post(qid)).accepted, aid);
  assert.strictEqual(await rep('m2'), 26);
  assert.ok((await site.notices('m2', 'en')).items.some((x: any) => /accepted/.test(x.title)));
  assert.ok((await site.flow('accept', { answer: (a2.output as any).id }, ann)).ok);
  assert.strictEqual((await post(qid)).accepted, (a2.output as any).id);
  assert.strictEqual(await rep('m2'), 11);
  assert.strictEqual(await rep('m3'), 16);
  assert.ok((await site.flow('accept', { answer: (a2.output as any).id }, ann)).ok, 'again: taken back');
  assert.strictEqual((await post(qid)).accepted, null);
  assert.strictEqual(await rep('m3'), 1);

  // ---- own posts only are changed; the page of a member
  assert.ok((await site.data('update', { c: 'post', id: qid, data: { title: 'How do I sort posts by their votes?' } }, ann)).ok);
  assert.strictEqual((await site.data('update', { c: 'post', id: qid, data: { title: 'Mine now' } }, bob)).ok, false);
  await site.data('update', { c: 'post', id: qid, data: { score: 99 } }, ann);
  assert.strictEqual((await post(qid)).score, 0, 'not the score');
  const prof = (await site.records('profile', { member: 'm1' }))[0];
  const me = await site.page(`/u/${prof.id}`);
  assert.strictEqual(me.data.asked.total, 1);

  // ---- reports: three hide it (gone for visitors), a moderator shows it again and the reports close
  assert.strictEqual((await site.flow('report', { post: qid, reason: 'spam' }, ann)).ok, false, 'not her own');
  for (const who of [bob, cy]) assert.ok((await site.flow('report', { post: qid, reason: 'off' }, who)).ok);
  assert.strictEqual((await site.flow('report', { post: qid, reason: 'off' }, cy)).ok, false, 'once each');
  assert.strictEqual((await post(qid)).hidden, false);
  const third = await site.flow('report', { post: qid, reason: 'rude', note: 'mean' }, dee);
  assert.ok(third.ok && (third.output as any).hidden, JSON.stringify(third));
  assert.strictEqual((await post(qid)).hidden, true);
  assert.strictEqual((await site.page(`/q/${qid}`)).status, 404, 'hidden from visitors');
  assert.strictEqual((await site.page(`/q/${qid}`, mod)).status, 200, 'not from moderators');
  assert.strictEqual((await site.page('/mod', ann)).status, 403);
  const queue = await site.page('/mod', mod);
  assert.ok(queue.data.queue.items.some((p: any) => p.id === qid && p.reports === 3));
  assert.strictEqual((await site.flow('moderate', { post: qid, do: 'show' }, ann)).ok, false);
  const shown = await site.flow('moderate', { post: qid, do: 'show' }, mod);
  assert.deepStrictEqual(shown.output, { closed: 3 });
  assert.deepStrictEqual([(await post(qid)).hidden, (await post(qid)).reports], [false, 0]);
  assert.ok((await site.flow('moderate', { post: aid, do: 'hide' }, mod)).ok);
  assert.strictEqual((await post(qid)).answers, 1, 'a hidden answer is not counted');
  assert.ok((await site.notices('m2', 'en')).items.some((x: any) => /hidden/.test(x.title)));

  // ---- at most 6 posts in 10 minutes (Dee: 6 questions, the 7th refused)
  for (let i = 1; i <= 6; i++) assert.ok((await site.flow('ask', { title: `Question number ${i} of Dee`, body: 'What is the answer to this one?' }, dee)).ok, `question ${i}`);
  const seventh = await site.flow('ask', { title: 'Question number 7 of Dee', body: 'What is the answer to this one?' }, dee);
  assert.deepStrictEqual([seventh.ok, seventh.status, seventh.code], [false, 429, 'too_many']);

  // ---- search engines: the questions anyone may see, in both languages; the feed; the tags of a shared link
  const map = (await site.seo('sitemap'))!;
  assert.ok(map.includes(`<loc>https://forum.example.com/q/${qid}</loc>`));
  assert.ok(map.includes(`<loc>https://forum.example.com/en/q/${qid}</loc>`));
  assert.ok(!map.includes('/q/2<'), 'not an answer');
  assert.ok(!map.includes('/ask<') && !map.includes('/mod<') && !map.includes('/login<'));
  const rss = (await site.seo('rss'))!;
  assert.ok(rss.includes('<title>Question number 6 of Dee</title>'));
  const page = await site.page(`/en/q/${qid}`);
  assert.strictEqual(page.page.meta.type, 'article');
});
