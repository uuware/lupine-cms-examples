// The forum of questions and answers that a new installation starts with (CmsApi seedBundle): questions in Markdown
// with tags, answers, votes (one a member on each post) and reputation, the answer the asker accepts, comments on
// questions, reports that hide a post after three and a queue for the moderators, search, popular tags, notices, and
// for search engines a sitemap of the questions, an RSS feed and the tags of a shared link. Every part is a record, a
// page or a flow of the CMS: no code of its own.
//
// Who sees what: posts that are not hidden are everyone's; moderators (and admins) see the hidden ones too. A member
// writes through flows (ask, answer, vote, accept, report): they check what a form can't and keep the reputation; at
// most 6 posts in 10 minutes (the collection's limit). A member changes their own posts (title, text, tags).
//
// Reputation: +5 for each vote up on a member's post, −2 for a vote down, +15 for an accepted answer.

import type { CmsBundle, CollectionDef, FlowDef } from 'lupine.cms/api';
import type { ActionDef, CmsNode, PageDoc, SiteInfo, Value } from 'lupine.cms';
import { below, doc, from, go, n, start, t } from 'lupine.cms/templates';

const bind = (p: string): Value => ({ $bind: p });
const expr = (e: string): Value => ({ $expr: e });
const container = { maxWidth: 1080, width: '100%', alignSelf: 'center', paddingHorizontal: 16 };
const muted = { color: '$textSecondary' };

// ---- the site

const site: SiteInfo = {
  langs: ['zh', 'en'],
  langNames: { zh: '中文', en: 'English' },
  name: t('问答社区', 'Ask Around'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#c2410c', dark: '#fb923c' },
    primary: { light: '#c2410c', dark: '#fb923c' },
    onPrimary: { light: '#ffffff', dark: '#431407' },
    good: { light: '#15803d', dark: '#4ade80' },
    bad: { light: '#b91c1c', dark: '#f87171' },
  },
  swatches: {
    hero: { label: t('首页横幅', 'The banner of the home page'), light: 'linear-gradient(135deg, #c2410c 0%, #db2777 55%, #7c3aed 100%)', dark: 'linear-gradient(135deg, #431407 0%, #500724 55%, #2e1065 100%)', text: '#ffffff' },
    pick: { label: t('选中', 'Chosen'), light: '$primary', text: '$onPrimary' },
  },
  // /rss.xml: the newest questions
  rss: { title: t('问答社区：最新问题', 'Ask Around: new questions'), collection: 'post', filter: { kind: 'q', hidden: false }, link: '/q/{id}', titleField: 'title', textField: 'body' },
};

// ---- collections

const PUBLIC = [{ roles: ['public'] }];
const MODS = ['moderator', 'admin'];
const SEEN = [{ roles: ['public'], filter: { hidden: false } }, { roles: MODS }];

/** a member as the forum knows them: a name, the reputation, a line about them (made by their first post) */
const profile: CollectionDef = {
  name: 'profile',
  label: t('成员', 'Members'),
  titleField: 'name',
  sort: ['-reputation', 'id'],
  fields: [
    { name: 'member', type: 'text', label: t('成员 id', 'Member id'), unique: true, required: true, max: 40 },
    { name: 'name', type: 'text', label: t('名字', 'Name'), required: true, max: 60 },
    { name: 'about', type: 'text', label: t('简介', 'About'), max: 200 },
    { name: 'reputation', type: 'int', label: t('声望', 'Reputation'), default: 1 },
  ],
  access: { list: PUBLIC, get: PUBLIC, update: [{ roles: ['login'], filter: { member: '$USER' }, fields: ['about'] }] },
};

/** a question (kind q) or an answer (kind a, parent: its question) */
const post: CollectionDef = {
  name: 'post',
  label: t('帖子', 'Posts'),
  titleField: 'title',
  sort: ['-id'],
  fields: [
    { name: 'kind', type: 'select', label: t('类型', 'Kind'), options: [{ value: 'q', label: t('问题', 'Question') }, { value: 'a', label: t('回答', 'Answer') }], required: true, default: 'q', index: true },
    { name: 'title', type: 'text', label: t('标题', 'Title'), max: 150 },
    { name: 'body', type: 'markdown', label: t('内容', 'Text'), required: true, max: 20000 },
    { name: 'tags', type: 'tags', label: t('标签', 'Tags') },
    { name: 'parent', type: 'ref', ref: 'post', label: t('问题', 'Question'), index: true },
    { name: 'author', type: 'ref', ref: 'profile', label: t('作者', 'Author'), index: true },
    { name: 'accepted', type: 'ref', ref: 'post', label: t('采纳的回答', 'Accepted answer') },
    { name: 'score', type: 'int', label: t('得票', 'Votes'), rollup: { from: 'vote', ref: 'post', op: 'sum', field: 'value' } },
    { name: 'answers', type: 'int', label: t('回答数', 'Answers'), rollup: { from: 'post', ref: 'parent', op: 'count', filter: { hidden: false } } },
    { name: 'reports', type: 'int', label: t('待处理举报', 'Open reports'), rollup: { from: 'report', ref: 'post', op: 'count', filter: { open: true } } },
    { name: 'hidden', type: 'bool', label: t('已隐藏', 'Hidden'), default: false, index: true },
    { name: 'views', type: 'int', label: t('浏览', 'Views'), default: 0, views: true },
  ],
  access: { list: SEEN, get: SEEN, update: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['title', 'body', 'tags'] }] },
  limit: { max: 6, minutes: 10 },
  comments: { roles: ['login'], moderators: MODS, link: '/q/{{id}}' },
};

/** a vote of a member on a post: 1 or −1, one each */
const vote: CollectionDef = {
  name: 'vote',
  label: t('投票', 'Votes'),
  titleField: 'post',
  sort: ['-id'],
  fields: [
    { name: 'post', type: 'ref', ref: 'post', label: t('帖子', 'Post'), required: true, index: true },
    { name: 'value', type: 'int', label: t('票', 'Vote'), required: true, min: -1, max: 1 },
  ],
  access: { list: [{ roles: ['login'], filter: { created_by: '$USER' } }] },
  uniqueTogether: [['created_by', 'post']],
};

/** a report of a post (spam, rude …): one a member on each; three open ones hide the post */
const REASONS = [
  { value: 'spam', label: t('垃圾广告', 'Spam') },
  { value: 'rude', label: t('不友善', 'Rude') },
  { value: 'off', label: t('跑题', 'Off topic') },
  { value: 'other', label: t('其他', 'Something else') },
];
const report: CollectionDef = {
  name: 'report',
  label: t('举报', 'Reports'),
  titleField: 'reason',
  sort: ['-id'],
  fields: [
    { name: 'post', type: 'ref', ref: 'post', label: t('帖子', 'Post'), required: true, index: true },
    { name: 'reason', type: 'select', label: t('原因', 'Reason'), options: REASONS, required: true, default: 'spam' },
    { name: 'note', type: 'text', label: t('说明', 'Note'), max: 300 },
    { name: 'open', type: 'bool', label: t('待处理', 'Open'), default: true, index: true },
  ],
  access: { list: [{ roles: MODS }], get: [{ roles: MODS }] },
  uniqueTogether: [['created_by', 'post']],
  limit: { max: 10, minutes: 60 },
};

// ---- flows

/** the profile of who runs the flow (made the first time; their name follows the account) */
const me = { id: 'me', type: 'record.save', opts: { collection: 'profile', filter: { member: '{{user.id}}' }, data: { member: '{{user.id}}', name: '{{user.name}}' } } };
const rep = (id: string, profileOf: string, by: string) => ({ id, type: 'record.update', opts: { collection: 'profile', id: `{{${profileOf}}}`, data: { reputation: { _inc: expr(by) } } } });
const need = (id: string, cond: string, field: string, message: Value) => ({ id, type: 'check.rule', opts: { cond: expr(cond), field, message } });

const ask: FlowDef = {
  name: 'ask',
  label: t('提问', 'Ask'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'post',
  input: [{ name: 'title' }, { name: 'body' }, { name: 'tags' }],
  steps: [
    { id: 'filled', type: 'check.required', opts: { fields: ['title', 'body'] } },
    { id: 'title_len', type: 'check.length', opts: { value: '{{input.title}}', field: 'title', min: 8, max: 150, message: t('标题 8 到 150 个字', 'A title of 8 to 150 characters') } },
    { id: 'body_len', type: 'check.length', opts: { value: '{{input.body}}', field: 'body', min: 15, message: t('把问题说清楚一点（至少 15 个字）', 'Say a little more (15 characters at least)') } },
    me,
    { id: 'save', type: 'record.create', opts: { collection: 'post', data: { kind: 'q', title: '{{input.title}}', body: '{{input.body}}', tags: bind('input.tags'), author: '{{steps.me.id}}' } } },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.save.id') } } },
  ],
};

const answer: FlowDef = {
  name: 'answer',
  label: t('回答', 'Answer'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'post',
  input: [{ name: 'question' }, { name: 'body' }],
  steps: [
    { id: 'filled', type: 'check.required', opts: { fields: ['body'] } },
    { id: 'q', type: 'record.get', opts: { collection: 'post', id: '{{input.question}}' } },
    need('is_question', "!!steps.q && steps.q.kind == 'q' && !steps.q.hidden", 'body', t('没有这个问题', 'No such question')),
    { id: 'body_len', type: 'check.length', opts: { value: '{{input.body}}', field: 'body', min: 10, message: t('回答至少 10 个字', 'An answer of 10 characters at least') } },
    me,
    { id: 'save', type: 'record.create', opts: { collection: 'post', data: { kind: 'a', body: '{{input.body}}', parent: '{{steps.q.id}}', author: '{{steps.me.id}}' } } },
    { id: 'tell', type: 'notify', opts: { to: '{{steps.q.created_by}}', title: t('{{user.name}} 回答了：{{steps.q.title}}', '{{user.name}} answered: {{steps.q.title}}'), link: '/q/{{steps.q.id}}' } },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.save.id'), question: bind('steps.q.id') } } },
  ],
};

/** a vote up (1) or down (−1); the same vote again takes it back */
const voteFlow: FlowDef = {
  name: 'vote',
  label: t('投票', 'Vote'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'post' }, { name: 'value' }],
  steps: [
    need('one', 'input.value == 1 || input.value == -1', 'value', t('只能是 1 或 -1', 'Only 1 or -1')),
    { id: 'p', type: 'record.get', opts: { collection: 'post', id: '{{input.post}}' } },
    need('there', '!!steps.p && !steps.p.hidden', 'post', t('没有这个帖子', 'No such post')),
    need('not_mine', 'steps.p.created_by != user.id', 'post', t('不能给自己投票', 'Not on your own post')),
    { id: 'old', type: 'record.get', opts: { collection: 'vote', filter: { post: '{{input.post}}', created_by: '{{user.id}}' } } },
    {
      id: 'had', type: 'if', opts: { cond: expr('!!steps.old') },
      steps: [
        {
          id: 'same', type: 'if', opts: { cond: expr('steps.old.value == input.value') },
          steps: [{ id: 'undo', type: 'record.delete', opts: { collection: 'vote', id: '{{steps.old.id}}' } }],
          else: [{ id: 'change', type: 'record.update', opts: { collection: 'vote', id: '{{steps.old.id}}', data: { value: bind('input.value') } } }],
        },
      ],
      else: [{ id: 'add', type: 'record.create', opts: { collection: 'vote', data: { post: '{{input.post}}', value: bind('input.value') } } }],
    },
    // what the author's reputation gains: +5 a vote up, −2 a vote down (and back when it is taken back or changed)
    rep('rep', 'steps.p.author', "(steps.old ? (steps.old.value == input.value ? 0 : input.value) : input.value) * (input.value > 0 ? 5 : 2) - (steps.old ? steps.old.value * (steps.old.value > 0 ? 5 : 2) : 0)"),
    { id: 'now', type: 'record.get', opts: { collection: 'post', id: '{{input.post}}' } },
    { id: 'answer', type: 'respond', opts: { value: { score: bind('steps.now.score'), mine: expr('steps.old && steps.old.value == input.value ? 0 : input.value') } } },
  ],
};

/** the asker accepts an answer (+15 to its author); accepting it again takes it back, another one moves it */
const accept: FlowDef = {
  name: 'accept',
  label: t('采纳回答', 'Accept an answer'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'answer' }],
  steps: [
    { id: 'a', type: 'record.get', opts: { collection: 'post', id: '{{input.answer}}' } },
    need('is_answer', "!!steps.a && steps.a.kind == 'a' && !steps.a.hidden", 'answer', t('没有这个回答', 'No such answer')),
    { id: 'q', type: 'record.get', opts: { collection: 'post', id: '{{steps.a.parent}}' } },
    need('asker', 'steps.q.created_by == user.id', 'answer', t('只有提问的人能采纳', 'Only who asked may accept')),
    {
      id: 'was', type: 'if', opts: { cond: expr('!!steps.q.accepted') },
      steps: [
        { id: 'old', type: 'record.get', opts: { collection: 'post', id: '{{steps.q.accepted}}' } },
        { id: 'old_rep', type: 'if', opts: { cond: expr('!!steps.old && steps.old.created_by != user.id') }, steps: [rep('less', 'steps.old.author', '-15')] },
      ],
    },
    {
      id: 'again', type: 'if', opts: { cond: expr('steps.q.accepted == steps.a.id') },
      steps: [{ id: 'none', type: 'record.update', opts: { collection: 'post', id: '{{steps.q.id}}', data: { accepted: null } } }],
      else: [
        { id: 'set', type: 'record.update', opts: { collection: 'post', id: '{{steps.q.id}}', data: { accepted: bind('steps.a.id') } } },
        { id: 'new_rep', type: 'if', opts: { cond: expr('steps.a.created_by != user.id') }, steps: [rep('more', 'steps.a.author', '15')] },
        { id: 'tell', type: 'notify', opts: { to: '{{steps.a.created_by}}', title: t('你的回答被采纳了：{{steps.q.title}}', 'Your answer was accepted: {{steps.q.title}}'), link: '/q/{{steps.q.id}}' } },
      ],
    },
    { id: 'answer', type: 'respond', opts: { value: { accepted: expr('steps.q.accepted == steps.a.id ? null : steps.a.id') } } },
  ],
};

/** a report; the third open one hides the post until a moderator looks at it */
const reportFlow: FlowDef = {
  name: 'report',
  label: t('举报', 'Report'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'report',
  input: [{ name: 'post' }, { name: 'reason' }, { name: 'note' }],
  steps: [
    { id: 'filled', type: 'check.required', opts: { fields: ['post', 'reason'] } },
    { id: 'p', type: 'record.get', opts: { collection: 'post', id: '{{input.post}}' } },
    need('there', '!!steps.p', 'reason', t('没有这个帖子', 'No such post')),
    need('not_mine', 'steps.p.created_by != user.id', 'reason', t('不能举报自己的帖子', 'Not your own post')),
    { id: 'save', type: 'record.create', opts: { collection: 'report', data: { post: '{{input.post}}', reason: '{{input.reason}}', note: '{{input.note}}' } } },
    { id: 'now', type: 'record.get', opts: { collection: 'post', id: '{{input.post}}' } },
    { id: 'hide', type: 'if', opts: { cond: expr('steps.now.reports >= 3 && !steps.now.hidden') }, steps: [{ id: 'hidden', type: 'record.update', opts: { collection: 'post', id: '{{input.post}}', data: { hidden: true } } }] },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.save.id'), hidden: expr('steps.now.reports >= 3') } } },
  ],
};

/** a moderator: hide a post, show it again, or only close its reports (every way closes them) */
const moderate: FlowDef = {
  name: 'moderate',
  label: t('审核', 'Moderate'),
  trigger: { type: 'manual' },
  access: { roles: MODS },
  input: [{ name: 'post' }, { name: 'do' }],
  steps: [
    need('known', "input.do == 'hide' || input.do == 'show' || input.do == 'dismiss'", 'do', t('hide、show 或 dismiss', 'hide, show or dismiss')),
    { id: 'p', type: 'record.get', opts: { collection: 'post', id: '{{input.post}}' } },
    need('there', '!!steps.p', 'post', t('没有这个帖子', 'No such post')),
    { id: 'set', type: 'if', opts: { cond: expr("input.do != 'dismiss'") }, steps: [{ id: 'hidden', type: 'record.update', opts: { collection: 'post', id: '{{input.post}}', data: { hidden: expr("input.do == 'hide'") } } }] },
    { id: 'open', type: 'record.list', opts: { collection: 'report', filter: { post: '{{input.post}}', open: true }, limit: 200 } },
    { id: 'each', type: 'loop', opts: { list: '{{steps.open}}' }, steps: [{ id: 'close', type: 'record.update', opts: { collection: 'report', id: '{{item.id}}', data: { open: false } } }] },
    { id: 'tell', type: 'if', opts: { cond: expr("input.do == 'hide'") }, steps: [{ id: 'notice', type: 'notify', opts: { to: '{{steps.p.created_by}}', title: t('你的帖子被隐藏了：{{steps.p.title || steps.p.body}}', 'Your post was hidden: {{steps.p.title || steps.p.body}}'), link: "/q/{{steps.p.parent || steps.p.id}}" } }] },
    { id: 'answer', type: 'respond', opts: { value: { closed: expr('len(steps.open)') } } },
  ],
};

// ---- header, footer, frame

const MOD = "user && (contains(user.roles, 'moderator') || contains(user.roles, 'admin'))";
const ADMIN = expr("user && contains(user.roles, 'admin')");
const link = (text: Value, to: string, size: number, when?: Value, anchor?: string) => n('Link', { text, to, ...(anchor ? { anchor } : {}) }, null, { ...(when ? { when } : {}), style: { base: { fontSize: size, color: '$text' } } });
const menuLinks = (size: number) => [
  link(t('问题', 'Questions'), '/questions', size, undefined, `menu-questions-${size}`),
  link(t('标签', 'Tags'), '/tags', size, undefined, `menu-tags-${size}`),
  link(t('成员', 'Members'), '/users', size, undefined, `menu-users-${size}`),
  link(t('审核', 'Moderate'), '/mod', size, expr(MOD), `menu-mod-${size}`),
];
const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '◆ 问答社区' : '◆ Ask Around'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
      n('Row', null, menuLinks(15), { visible: from('mobileAbove'), style: { base: { gap: 20, flexWrap: 'nowrap', marginLeft: 12 } } }),
      n('Spacer', { fill: true }),
      n('NoticeBell', { to: '/notices', anchor: 'bell' }, null, { when: expr('user') }),
      n('Link', { text: t('管理', 'Manage'), to: '/admin' }, null, { name: 'Manage', when: ADMIN, style: { base: { fontSize: 14 } } }),
      n('Link', { text: '{{user.name}}', to: '/account' }, null, { name: 'Account', when: expr('user'), style: { base: { fontSize: 14 } } }),
      n('Link', { text: t('登录', 'Sign in'), to: '/login' }, null, { name: 'Sign in', when: expr('!user'), style: { base: { fontSize: 14 } } }),
      n('Button', { text: t('English', '中文'), kind: 'ghost', size: 'small', anchor: 'lang' }, null, { events: { press: [{ action: 'lang', lang: { $expr: "lang == 'zh' ? 'en' : 'zh'" } }] } }),
    ], { style: { base: { ...container, height: 56, flexDirection: 'row', alignItems: 'center', gap: 12 } } }),
    n('Row', null, menuLinks(14), { visible: below('mobileAbove'), style: { base: { gap: 22, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'nowrap' } } }),
  ], { style: { base: { backgroundColor: '$header', borderBottomWidth: 1, borderBottomColor: '$separator' } } }));
};

const footer = (): PageDoc => {
  start();
  return doc('footer', 'global', n('Section', { width: 'contained', maxWidth: 1080 }, [
    n('Text', { text: t('问题、回答、投票、声望、举报和审核都是 lupine.cms 的记录、页面和流程：在 /admin 里改。', 'Questions, answers, votes, reputation, reports and moderation are records, pages and flows of lupine.cms: change them in /admin.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
    n('Row', null, [n('Link', { text: 'RSS', to: '/rss.xml' }, null, { style: { base: { fontSize: 13 } } }), n('Link', { text: 'Sitemap', to: '/sitemap.xml' }, null, { style: { base: { fontSize: 13 } } })], { style: { base: { gap: 16, justifyContent: 'center' } } }),
  ], { style: { base: { gap: 8, paddingVertical: 24, marginTop: 24 } } }));
};

const frame = (): PageDoc => {
  start();
  return doc('site', 'frame', n('Page', null, [n('Slot'), { id: 'foot', type: '$ref', ref: 'footer' }], {
    slots: { top: [{ id: 'head', type: '$ref', ref: 'header' }] },
  }));
};

// ---- pieces of pages

const section = (children: CmsNode[], name?: string, maxWidth = 1080) =>
  n('Section', { width: 'contained', maxWidth }, children, { name, style: { base: { gap: 16, paddingVertical: 20 } } });
const page = (id: string, path: string, children: CmsNode[], extra: Partial<PageDoc> = {}) => doc(id, 'page', n('Page', null, children), { path, ...extra });
const LOGIN = { login: true };
const card = { swatch: 'muted/elevated', gap: 10, padding: 16, borderRadius: 16 };
const chip = { fontSize: 13, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: '$primaryBg', color: '$brand' };
const DAY = (v: string) => `{{ date(${v}, 'YYYY-MM-DD') }}`;

/** a number with what it counts under it (votes, answers, views) */
const stat = (value: string, label: Value, style: { [k: string]: unknown } = {}) =>
  n('Box', null, [
    n('Text', { text: value }, null, { style: { base: { fontSize: 16, fontWeight: '700', textAlign: 'center', ...((style.color ? { color: style.color } : {}) as object) } } }),
    n('Text', { text: label }, null, { style: { base: { fontSize: 11, textAlign: 'center', ...muted } } }),
  ], { style: { base: { minWidth: 52, paddingVertical: 4, borderRadius: 8, ...style } } });

/** a question in a list: its votes, answers (green when one is accepted), the title, tags, who and when */
const questionRow = () =>
  n('Row', { anchor: 'q-{{item.id}}' }, [
    n('Row', null, [
      stat('{{ item.score || 0 }}', t('票', "{{ plural(item.score || 0, 'vote') }}")),
      stat('{{ item.answers || 0 }}', t('回答', "{{ plural(item.answers || 0, 'answer') }}"), { borderWidth: 1, borderColor: "{{ item.accepted ? '$good' : 'transparent' }}", color: "{{ item.accepted ? '$good' : '$text' }}" }),
    ], { visible: from('mobileAbove'), style: { base: { gap: 6, flexWrap: 'nowrap' } } }),
    n('Box', null, [
      n('Text', { text: '{{ item.title }}' }, null, { style: { base: { fontSize: 16, fontWeight: '600', color: '$brand' } } }),
      n('Text', { text: "{{ len(item.tags) ? '#' + join(item.tags, '  #') : '' }}" }, null, { when: expr('len(item.tags)'), style: { base: { fontSize: 13, color: '$brand', opacity: 0.8 } } }),
      n('Text', { text: `{{ (item.author ? item.author.title : '') + ' · ' + date(item.created_at, 'YYYY-MM-DD') + (lang == 'zh' ? ' · ' + (item.score || 0) + ' 票 · ' + (item.answers || 0) + ' 回答' : ' · ' + (item.score || 0) + ' ' + plural(item.score || 0, 'vote') + ' · ' + (item.answers || 0) + ' ' + plural(item.answers || 0, 'answer')) + (item.hidden ? (lang == 'zh' ? ' · 已隐藏' : ' · hidden') : '') }}` }, null, { style: { base: { fontSize: 12, ...muted } } }),
    ], { style: { base: { flex: 1, gap: 4 } } }),
  ], { name: 'Question', events: go('/q/{{item.id}}'), style: { base: { gap: 14, alignItems: 'flex-start', flexWrap: 'nowrap', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '$separator' } } });

const questionList = (items: string, name: string, empty: Value, pager = 'links') =>
  n('List', { items: bind(items), layout: 'list', gap: 0, pager }, null, { name, slots: { item: [questionRow()], empty: [n('Text', { text: empty }, null, { style: { base: muted } })] } });

/** a tag as a chip that lists its questions */
const tagChip = (text: string, to: string, anchor: string) =>
  n('Box', { anchor }, [n('Text', { text }, null, { style: { base: { fontSize: 13, color: '$brand' } } })], { events: go(to), style: { base: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '$primaryBg' } } });

// ---- the questions: newest, by votes, without answers; a tag; words to look for. The home page (/) has the newest
// and a banner for visitors; its links (a sort, a tag, a search, the next page) go to /questions?…: / is the tab of
// the app, and a tab of the app is opened without the query of its address

const QFILTER = (more = '') => expr(`params.tag ? { kind: 'q', ${more}tags: { _has: params.tag } } : { kind: 'q'${more ? ', ' + more.replace(/, $/, '') : ''} }`);
const SEARCH = { q: bind('params.q'), fields: ['title', 'body'] };
const SORTS: [string, Value][] = [['new', t('最新', 'Newest')], ['votes', t('得票最多', 'Most votes')], ['open', t('待回答', 'Unanswered')]];
const SORT = "(params.sort || 'new')";
/** the list shown: by votes, else the newest (or those without answers) */
const SHOWN = `(${SORT} == 'votes' ? byVotes : list)`;
const KEEP_TAG = "{{ params.tag ? '&tag=' + params.tag : '' }}";

const questions = (id: 'home' | 'questions', path: string): PageDoc => {
  start();
  const home = id === 'home';
  return page(id, path, [
    ...(!home ? [] : [n('Section', { width: 'contained', maxWidth: 1080 }, [
      n('Box', { anchor: 'hero' }, [
        n('Heading', { text: t('有问题？问问大家', 'A question? Ask around'), level: 1 }, null, { style: { base: { fontSize: 28, lineHeight: 36 } } }),
        n('Text', { text: t('用 Markdown 写问题和回答，加上标签；好的回答投上一票，提问的人采纳最好的那个。', 'Write questions and answers in Markdown with tags; vote up the good answers, and the asker accepts the best one.') }, null, { style: { base: { fontSize: 15, lineHeight: 24 } } }),
        n('Button', { text: t('注册后提问', 'Sign up to ask'), anchor: 'hero-start' }, null, { events: go('/register'), style: { base: { alignSelf: 'flex-start' } } }),
      ], { name: 'Banner', style: { base: { swatch: 'hero', gap: 14, padding: 28, borderRadius: 24 } } }),
    ], { name: 'Welcome', when: expr('!user'), style: { base: { gap: 16, paddingTop: 20 } } })]),
    n('Section', { width: 'contained', maxWidth: 1080 }, [
      n('Columns', { gap: 24 }, [
        n('Column', { span: 8 }, [
          n('Row', null, [
            n('Heading', { text: expr("params.tag ? '#' + params.tag : params.q ? (lang == 'zh' ? '搜索：' : 'Search: ') + params.q : (lang == 'zh' ? '全部问题' : 'All questions')"), level: 2, anchor: 'list-title' }, null, { style: { base: { flex: 1 } } }),
            n('Button', { text: t('提问', 'Ask'), anchor: 'ask' }, null, { events: go('/ask') }),
          ], { style: { base: { alignItems: 'center', flexWrap: 'nowrap', gap: 12 } } }),
          n('Row', null, [
            n('Input', { name: 'q', value: bind('params.q'), placeholder: t('搜索问题', 'Search the questions'), anchor: 'search' }, null, { events: { submit: [{ action: 'go', to: '/questions?q={{state.q}}' }] }, style: { base: { flex: 1 } } }),
            n('Button', { text: t('搜索', 'Search'), kind: 'secondary', icon: '', anchor: 'search-go' }, null, { events: { press: [{ action: 'go', to: '/questions?q={{state.q}}' }] } }),
          ], { style: { base: { gap: 8, alignItems: 'center', flexWrap: 'nowrap' } } }),
          n('Row', null, SORTS.map(([key, label]) =>
            n('Box', { anchor: `sort-${key}` }, [n('Text', { text: label }, null, { style: { base: { fontSize: 14, color: `{{ ${SORT} == '${key}' ? '$onPrimary' : '$text' }}` } } })], {
              events: go(`/questions?sort=${key}${KEEP_TAG}`),
              style: { base: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: `{{ ${SORT} == '${key}' ? '$primary' : '$primaryBg' }}` } },
            })), { when: expr('!params.q'), style: { base: { gap: 8 } } }),
          n('Text', { text: expr(`(lang == 'zh' ? '共 ' + (${SHOWN}.total || 0) + ' 个问题' : (${SHOWN}.total || 0) + ' ' + plural(${SHOWN}.total || 0, 'question'))`), anchor: 'count' }, null, { style: { base: { fontSize: 13, ...muted } } }),
          n('List', { items: expr(SHOWN), layout: 'list', gap: 0, pager: home ? 'none' : 'links' }, null, { name: 'Questions', slots: { item: [questionRow()], empty: [n('Text', { text: t('还没有问题。', 'No questions yet.') }, null, { style: { base: muted } })] } }),
          ...(home ? [n('Link', { text: t('更多问题 →', 'More questions →'), to: '/questions?page=2', anchor: 'more' }, null, { when: expr('list.pages > 1') })] : []),
        ]),
        n('Column', { span: 4 }, [
          n('Box', null, [
            n('Heading', { text: t('热门标签', 'Popular tags'), level: 4 }),
            n('List', { items: bind('tags'), layout: 'chips', gap: 8, pager: 'none' }, null, { name: 'Tags', slots: { item: [tagChip("{{ '#' + item.tags + ' ' + item.n }}", '/questions?tag={{item.tags}}', 'tag-{{item.tags}}')] } }),
          ], { name: 'Popular tags', style: { base: { ...card } } }),
          n('Box', null, [
            n('Heading', { text: t('声望最高', 'Top members'), level: 4 }),
            n('List', { items: bind('top.items'), layout: 'list', gap: 0, pager: 'none' }, null, {
              name: 'Top members',
              slots: { item: [n('Row', null, [n('Text', { text: '{{ item.name }}' }, null, { style: { base: { flex: 1 } } }), n('Text', { text: '{{ item.reputation }}' }, null, { style: { base: { fontWeight: '700', color: '$brand' } } })], { events: go('/u/{{item.id}}'), style: { base: { paddingVertical: 6, flexWrap: 'nowrap' } } })] },
            }),
          ], { name: 'Top members', style: { base: { ...card } } }),
        ]),
      ]),
    ], { name: 'Questions', style: { base: { gap: 16, paddingVertical: 20 } } }),
  ], {
    meta: home ? { title: t('问答社区', 'Ask Around'), description: t('提问、回答、投票：一个用 lupine.cms 做的问答社区。', 'Ask, answer, vote: a forum made with lupine.cms.') } : { title: t('问题', 'Questions') },
    data: {
      list: { from: 'collection', collection: 'post', filter: expr(`${SORT} == 'open' ? (params.tag ? { kind: 'q', answers: 0, tags: { _has: params.tag } } : { kind: 'q', answers: 0 }) : (params.tag ? { kind: 'q', tags: { _has: params.tag } } : { kind: 'q' })`), search: SEARCH, sort: ['-id'], limit: 20, expand: ['author'], when: expr(`${SORT} != 'votes'`) },
      byVotes: { from: 'collection', collection: 'post', filter: QFILTER(), search: SEARCH, sort: ['-score', '-id'], limit: 20, expand: ['author'], when: expr(`${SORT} == 'votes'`) },
      tags: { from: 'aggregate', collection: 'post', filter: { kind: 'q', hidden: false }, group: ['tags:each'], measures: { n: 'count' }, sort: ['-n'], limit: 20 },
      top: { from: 'collection', collection: 'profile', sort: ['-reputation', 'id'], limit: 5 },
    } as any,
  });
};

// ---- a question with its answers

/** ▲ the score ▼ of a post (item or record); the vote of this member in the primary color */
const voteBox = (p: string) => {
  const mine = `((lookup(myVotes.items || [], 'post', ${p}.id) || {}).value || 0)`;
  // a visitor's arrows go to the sign-in page first (and back)
  const arrow = (sign: 1 | -1, member: boolean) =>
    n('Box', member ? { anchor: `vote-${sign > 0 ? 'up' : 'down'}-{{${p}.id}}` } : null, [n('Text', { text: sign > 0 ? '▲' : '▼' }, null, { style: { base: { fontSize: 18, textAlign: 'center', color: `{{ ${mine} == ${sign} ? '$brand' : '$textTertiary' }}` } } })], {
      when: expr(member ? 'user' : '!user'),
      events: member
        ? { press: [{ action: 'flow.run', flow: 'vote', input: { post: bind(`${p}.id`), value: sign }, onSuccess: [{ action: 'reload' }] }] }
        : go('/login?next=/q/{{record.id}}'),
      style: { base: { width: 40, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8 } },
    });
  return n('Box', null, [
    arrow(1, true),
    arrow(1, false),
    n('Text', { text: `{{ ${p}.score || 0 }}`, anchor: `score-{{${p}.id}}` }, null, { style: { base: { fontSize: 18, fontWeight: '700', textAlign: 'center' } } }),
    arrow(-1, true),
    arrow(-1, false),
  ], { style: { base: { width: 44, alignItems: 'center', gap: 2 } } });
};

/** who wrote a post, when, and what may be done with it (edit, report, accept, moderate) */
const postFoot = (p: string, isAnswer: boolean) =>
  n('Row', null, [
    n('Link', { text: `{{ ${p}.author ? ${p}.author.title : '' }}`, to: `/u/{{${p}.author ? ${p}.author.id : 0}}` }, null, { style: { base: { fontSize: 13 } } }),
    n('Text', { text: DAY(`${p}.created_at`) }, null, { style: { base: { fontSize: 13, ...muted } } }),
    n('Text', { text: t('已隐藏', 'Hidden') }, null, { when: expr(`${p}.hidden`), style: { base: { fontSize: 12, color: '$bad' } } }),
    n('Spacer', { fill: true }),
    ...(isAnswer
      ? [n('Button', { text: expr(`record.accepted == ${p}.id ? (lang == 'zh' ? '取消采纳' : 'Unaccept') : (lang == 'zh' ? '采纳' : 'Accept')`), kind: 'ghost', size: 'small', icon: '', anchor: `accept-{{${p}.id}}` }, null, {
          when: expr(`user && record.created_by == user.id`),
          events: { press: [{ action: 'flow.run', flow: 'accept', input: { answer: bind(`${p}.id`) }, onSuccess: [{ action: 'reload' }] }] },
        })]
      : []),
    n('Link', { text: t('编辑', 'Edit'), to: `/edit/{{${p}.id}}`, anchor: `edit-{{${p}.id}}` }, null, { when: expr(`user && ${p}.created_by == user.id`), style: { base: { fontSize: 13 } } }),
    n('Link', { text: t('举报', 'Report'), to: `/report/{{${p}.id}}`, anchor: `report-{{${p}.id}}` }, null, { when: expr(`user && ${p}.created_by != user.id`), style: { base: { fontSize: 13, ...muted } } }),
    n('Button', { text: expr(`${p}.hidden ? (lang == 'zh' ? '显示' : 'Show') : (lang == 'zh' ? '隐藏' : 'Hide')`), kind: 'ghost', size: 'small', icon: '', anchor: `mod-{{${p}.id}}` }, null, {
      when: expr(MOD),
      events: { press: [{ action: 'flow.run', flow: 'moderate', input: { post: bind(`${p}.id`), do: expr(`${p}.hidden ? 'show' : 'hide'`) }, onSuccess: [{ action: 'reload' }] }] },
    }),
  ], { style: { base: { gap: 10, alignItems: 'center' } } });

const questionPage = (): PageDoc => {
  start();
  return page('question', '/q/:id', [
    section([
      n('Heading', { text: '{{ record.title }}', level: 1, anchor: 'q-title' }, null, { style: { base: { fontSize: 24, lineHeight: 32 } } }),
      n('Text', { text: expr("(lang == 'zh' ? '提问于 ' : 'Asked ') + date(record.created_at, 'YYYY-MM-DD') + (lang == 'zh' ? ' · 浏览 ' : ' · viewed ') + (record.views || 0)") }, null, { style: { base: { fontSize: 13, ...muted } } }),
      n('Row', null, [
        voteBox('record'),
        n('Box', null, [
          n('Markdown', { text: bind('record.body'), anchor: 'q-body' }),
          n('List', { items: bind('record.tags'), layout: 'chips', gap: 8, pager: 'none' }, null, { name: 'Tags', slots: { item: [tagChip("{{ '#' + item }}", '/questions?tag={{item}}', 'q-tag-{{item}}')] } }),
          postFoot('record', false),
        ], { style: { base: { flex: 1, gap: 12, minWidth: 0 } } }),
      ], { style: { base: { gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap' } } }),
      n('Comments', { collection: 'post', record: bind('record.id'), anchor: 'q-comments' }),
      n('Heading', { text: expr("(answers.total || 0) + (lang == 'zh' ? ' 个回答' : ' ' + plural(answers.total || 0, 'answer'))"), level: 3, anchor: 'answers-title' }),
      n('List', { items: bind('answers.items'), layout: 'list', gap: 0, pager: 'none' }, null, {
        name: 'Answers',
        slots: {
          item: [n('Row', { anchor: 'a-{{item.id}}' }, [
            n('Box', null, [
              voteBox('item'),
              n('Text', { text: '✓', anchor: 'accepted-{{item.id}}' }, null, { when: expr('record.accepted == item.id'), style: { base: { fontSize: 22, fontWeight: '700', color: '$good', textAlign: 'center' } } }),
            ], { style: { base: { alignItems: 'center' } } }),
            n('Box', null, [n('Markdown', { text: bind('item.body') }), postFoot('item', true)], { style: { base: { flex: 1, gap: 10, minWidth: 0 } } }),
          ], { style: { base: { gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap', paddingVertical: 16, borderTopWidth: 1, borderTopColor: '$separator' } } })],
          empty: [n('Text', { text: t('还没有回答。', 'No answers yet.') }, null, { style: { base: muted } })],
        },
      }),
      n('Box', null, [
        n('Heading', { text: t('你的回答', 'Your answer'), level: 3 }),
        n('Form', { collection: 'post', flow: 'answer', anchor: 'answer-form', extra: { question: bind('record.id') } }, [
          n('FormField', { field: 'body' }),
          n('FormSubmit', { text: t('发布回答', 'Post the answer') }),
        ], { name: 'Answer', events: { success: [{ action: 'toast', text: t('发布了', 'Posted'), kind: 'success' }, { action: 'reload' }] } }),
      ], { name: 'Your answer', when: expr('user'), style: { base: { gap: 12 } } }),
      n('Link', { text: t('登录后回答', 'Sign in to answer'), to: '/login?next=/q/{{record.id}}', anchor: 'sign-in-to-answer' }, null, { when: expr('!user') }),
    ], 'Question', 860),
  ], {
    meta: { title: bind('record.title'), description: expr('plain(record.body, 160)'), type: 'article' },
    sitemap: { collection: 'post', filter: { kind: 'q', hidden: false } },
    data: {
      record: { from: 'collection', collection: 'post', id: bind('params.id'), filter: { kind: 'q' }, notFound: true, expand: ['author'], count: true, live: true },
      answers: { from: 'collection', collection: 'post', filter: { parent: bind('params.id'), kind: 'a' }, sort: ['-score', 'id'], limit: 100, expand: ['author'], live: true },
      myVotes: { from: 'collection', collection: 'vote', filter: { created_by: '$USER' }, sort: ['-id'], limit: 200, when: expr('user') },
    } as any,
  });
};

// ---- ask, edit, report

const askPage = (): PageDoc => {
  start();
  return page('ask', '/ask', [
    section([
      n('Heading', { text: t('提问', 'Ask a question'), level: 2 }),
      n('Text', { text: t('标题说清楚是什么问题；内容里写你试过什么、出了什么错。标签用逗号分开。', 'Say in the title what the question is; in the text what you tried and what went wrong. Tags: separated by commas.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('Form', { collection: 'post', flow: 'ask', anchor: 'ask-form', values: expr("{ tags: params.tag ? [params.tag] : [] }") }, [
        n('FormField', { field: 'title' }),
        n('FormField', { field: 'body' }),
        n('FormField', { field: 'tags' }),
        n('FormSubmit', { text: t('发布问题', 'Post the question') }),
      ], { name: 'Question', events: { success: [{ action: 'go', to: '/q/{{record.id}}', replace: true }] } }),
    ], 'Ask', 760),
  ], { access: LOGIN, meta: { title: t('提问', 'Ask a question') }, sitemap: false });
};

const editPage = (): PageDoc => {
  start();
  return page('edit', '/edit/:id', [
    section([
      n('Heading', { text: expr("record.kind == 'q' ? (lang == 'zh' ? '编辑问题' : 'Edit the question') : (lang == 'zh' ? '编辑回答' : 'Edit the answer')"), level: 2 }),
      n('Form', { collection: 'post', id: bind('record.id'), values: bind('record'), reset: false, anchor: 'edit-form' }, [
        n('FormField', { field: 'title' }, null, { when: expr("record.kind == 'q'") }),
        n('FormField', { field: 'body' }),
        n('FormField', { field: 'tags' }, null, { when: expr("record.kind == 'q'") }),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'Edit', events: { success: [{ action: 'toast', text: t('保存了', 'Saved'), kind: 'success' }, { action: 'go', to: '/q/{{ record.parent || record.id }}', replace: true }] } }),
    ], 'Edit', 760),
  ], {
    access: LOGIN,
    meta: { title: t('编辑', 'Edit') },
    data: { record: { from: 'collection', collection: 'post', id: bind('params.id'), filter: { created_by: '$USER' }, notFound: true } } as any,
  });
};

const reportPage = (): PageDoc => {
  start();
  return page('report', '/report/:id', [
    section([
      n('Heading', { text: t('举报', 'Report'), level: 2 }),
      n('Text', { text: expr("post.title || plain(post.body, 120)") }, null, { style: { base: { ...card, fontSize: 14 } } }),
      n('Text', { text: t('三个举报会先把它隐藏起来，等审核的人来看。', 'Three reports hide it until a moderator looks at it.') }, null, { style: { base: { ...muted, fontSize: 13 } } }),
      n('Form', { collection: 'report', flow: 'report', anchor: 'report-form', extra: { post: bind('post.id') }, values: expr("{ reason: 'spam' }") }, [
        n('FormField', { field: 'reason', kind: 'radio' }),
        n('FormField', { field: 'note' }),
        n('FormSubmit', { text: t('提交举报', 'Send the report') }),
      ], { name: 'Report', events: { success: [{ action: 'toast', text: t('谢谢，已经收到', 'Thank you: received'), kind: 'success' }, { action: 'go', to: '/q/{{ post.parent || post.id }}', replace: true }] } }),
    ], 'Report', 560),
  ], {
    access: LOGIN,
    meta: { title: t('举报', 'Report') },
    data: { post: { from: 'collection', collection: 'post', id: bind('params.id'), notFound: true } } as any,
  });
};

// ---- tags, members, a member, the moderators' queue

const tagsPage = (): PageDoc => {
  start();
  return page('tags', '/tags', [
    section([
      n('Heading', { text: t('标签', 'Tags'), level: 2 }),
      n('List', { items: bind('tags'), layout: 'grid', gap: 12, pager: 'none' }, null, {
        name: 'Tags',
        slots: {
          item: [n('Box', { anchor: 'tags-{{item.tags}}' }, [
            n('Text', { text: "{{ '#' + item.tags }}" }, null, { style: { base: { fontSize: 16, fontWeight: '600', color: '$brand' } } }),
            n('Text', { text: expr("lang == 'zh' ? item.n + ' 个问题' : item.n + ' ' + plural(item.n, 'question')") }, null, { style: { base: { fontSize: 13, ...muted } } }),
          ], { events: go('/questions?tag={{item.tags}}'), style: { base: { ...card, gap: 4, padding: 14 } } })],
          empty: [n('Text', { text: t('还没有标签。', 'No tags yet.') }, null, { style: { base: muted } })],
        },
      }),
    ], 'Tags'),
  ], {
    meta: { title: t('标签', 'Tags') },
    data: { tags: { from: 'aggregate', collection: 'post', filter: { kind: 'q', hidden: false }, group: ['tags:each'], measures: { n: 'count' }, sort: ['-n'], limit: 200 } } as any,
  });
};

const usersPage = (): PageDoc => {
  start();
  return page('users', '/users', [
    section([
      n('Heading', { text: t('成员', 'Members'), level: 2 }),
      n('List', { items: bind('people.items'), layout: 'rank', gap: 0 }, null, {
        name: 'Members',
        slots: {
          item: [n('Row', { anchor: 'user-{{item.id}}' }, [
            n('Box', null, [
              n('Text', { text: '{{ item.name }}' }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
              n('Text', { text: '{{ item.about || "" }}' }, null, { when: expr('item.about'), style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 2 } } }),
            n('Text', { text: '{{ item.reputation }}' }, null, { style: { base: { fontSize: 16, fontWeight: '700', color: '$brand' } } }),
          ], { events: go('/u/{{item.id}}'), style: { base: { gap: 12, alignItems: 'center', flexWrap: 'nowrap', paddingVertical: 4 } } })],
        },
      }),
    ], 'Members', 760),
  ], {
    meta: { title: t('成员', 'Members') },
    data: { people: { from: 'collection', collection: 'profile', sort: ['-reputation', 'id'], limit: 50 } } as any,
  });
};

const userPage = (): PageDoc => {
  start();
  return page('user', '/u/:id', [
    section([
      n('Box', null, [
        n('Heading', { text: '{{ person.name }}', level: 2, anchor: 'u-name' }),
        n('Text', { text: '{{ person.about || "" }}' }, null, { when: expr('person.about'), style: { base: muted } }),
        n('Row', null, [
          stat('{{ person.reputation }}', t('声望', 'reputation'), { anchor: 'u-rep' }),
          stat('{{ asked.total || 0 }}', t('问题', "{{ plural(asked.total || 0, 'question') }}")),
          stat('{{ answered.total || 0 }}', t('回答', "{{ plural(answered.total || 0, 'answer') }}")),
        ], { style: { base: { gap: 16 } } }),
      ], { name: 'Who', style: { base: { ...card } } }),
      n('Heading', { text: t('提的问题', 'Questions'), level: 4 }),
      questionList('asked.items', 'Asked', t('还没有提问。', 'No questions yet.'), 'none'),
    ], 'Member', 860),
  ], {
    meta: { title: bind('person.name') },
    data: {
      person: { from: 'collection', collection: 'profile', id: bind('params.id'), notFound: true },
      asked: { from: 'collection', collection: 'post', filter: { author: bind('params.id'), kind: 'q' }, sort: ['-id'], limit: 30, expand: ['author'] },
      answered: { from: 'collection', collection: 'post', filter: { author: bind('params.id'), kind: 'a' }, limit: 1, fields: ['id'] },
    } as any,
  });
};

const modPage = (): PageDoc => {
  start();
  const act = (label: Value, what: string, kind: string, when?: string) =>
    n('Button', { text: label, kind, size: 'small', icon: '', anchor: `${what}-{{item.id}}` }, null, {
      ...(when ? { when: expr(when) } : {}),
      events: { press: [{ action: 'flow.run', flow: 'moderate', input: { post: bind('item.id'), do: what }, onSuccess: [{ action: 'reload' }] }] },
    });
  return page('mod', '/mod', [
    section([
      n('Heading', { text: t('审核', 'Moderation'), level: 2 }),
      n('Text', { text: t('被举报或已隐藏的帖子。三个举报会自动隐藏；隐藏、显示或驳回都会关闭它的举报。', 'Posts that were reported or are hidden. Three reports hide one by themselves; hiding, showing or dismissing closes its reports.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('List', { items: bind('queue.items'), layout: 'list', gap: 0, pager: 'none' }, null, {
        name: 'Queue',
        slots: {
          item: [n('Box', { anchor: 'mod-item-{{item.id}}' }, [
            n('Text', { text: "{{ (item.kind == 'q' ? '' : '↳ ') + (item.title || plain(item.body, 100)) }}" }, null, { events: go("/q/{{ item.parent ? item.parent.id : item.id }}"), style: { base: { fontSize: 15, fontWeight: '600' } } }),
            n('Text', { text: expr("(item.author ? item.author.title : '') + (lang == 'zh' ? ' · 举报 ' : ' · reports: ') + (item.reports || 0) + (item.hidden ? (lang == 'zh' ? ' · 已隐藏' : ' · hidden') : '')") }, null, { style: { base: { fontSize: 13, color: "{{ item.hidden ? '$bad' : '$textSecondary' }}" } } }),
            n('Row', null, [
              act(t('隐藏', 'Hide'), 'hide', 'danger', '!item.hidden'),
              act(t('显示', 'Show'), 'show', 'secondary', 'item.hidden'),
              act(t('驳回举报', 'Dismiss'), 'dismiss', 'ghost', 'item.reports > 0'),
            ], { style: { base: { gap: 8 } } }),
          ], { style: { base: { gap: 6, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          empty: [n('Text', { text: t('没有要处理的。', 'Nothing to look at.'), anchor: 'mod-empty' }, null, { style: { base: muted } })],
        },
      }),
    ], 'Moderation', 860),
  ], {
    access: { roles: MODS },
    meta: { title: t('审核', 'Moderation') },
    data: { queue: { from: 'collection', collection: 'post', filter: { _or: [{ reports: { _gt: 0 } }, { hidden: true }] }, sort: ['-reports', '-id'], limit: 100, expand: ['author', 'parent'], live: true } } as any,
  });
};

const noticesPage = (): PageDoc => {
  start();
  return page('notices', '/notices', [section([n('NoticeList', { anchor: 'notices' })], 'Notices', 760)], { access: LOGIN, meta: { title: t('通知', 'Notices') } });
};

// ---- the account of a member

const accountForm = (kind: string, fields: string[], submit: Value, events: ActionDef[], extra: { [k: string]: Value } = {}) =>
  n('Form', { account: kind, ...extra }, [...fields.map((f) => n('FormField', { field: f })), n('FormSubmit', { text: submit })], { events: { success: events } });
const narrow = (children: CmsNode[], name: string) => n('Section', { width: 'contained', maxWidth: 440 }, children, { name, style: { base: { gap: 16, paddingVertical: 32 } } });

const loginPage = (): PageDoc => {
  start();
  return page('login', '/login', [
    narrow([
      n('Heading', { text: t('登录', 'Sign in'), level: 1 }),
      accountForm('login', ['email', 'password'], t('登录', 'Sign in'), [{ action: 'go', to: "{{params.next || '/'}}", replace: true }]),
      n('Row', null, [n('Text', { text: t('还没有账号？', 'No account yet?') }, null, { style: { base: muted } }), n('Link', { text: t('注册', 'Sign up'), to: '/register' })], { style: { base: { gap: 6 } } }),
    ], 'Sign in'),
  ], { meta: { title: t('登录', 'Sign in') } });
};

const registerPage = (): PageDoc => {
  start();
  return page('register', '/register', [
    narrow([
      n('Heading', { text: t('注册', 'Sign up'), level: 1 }),
      accountForm('register', ['name', 'email', 'password', 'password2'], t('注册', 'Sign up'), [{ action: 'go', to: '/', replace: true }]),
    ], 'Sign up'),
  ], { meta: { title: t('注册', 'Sign up') } });
};

const accountPage = (): PageDoc => {
  start();
  return page('account', '/account', [
    narrow([
      n('Heading', { text: t('我的账号', 'My account'), level: 1 }),
      n('Text', { text: '{{user.name}} · {{user.email}}' }, null, { style: { base: muted } }),
      n('Box', null, [
        n('Text', { text: expr("(lang == 'zh' ? '声望 ' : 'Reputation ') + mine.reputation"), anchor: 'my-rep' }),
        n('Link', { text: t('我的主页 →', 'My page →'), to: '/u/{{mine.id}}' }),
        n('Form', { collection: 'profile', id: bind('mine.id'), values: bind('mine'), reset: false, anchor: 'about-form' }, [n('FormField', { field: 'about' }), n('FormSubmit', { text: t('保存', 'Save') })], { events: { success: [{ action: 'toast', text: t('保存了', 'Saved'), kind: 'success' }] } }),
      ], { name: 'Profile', when: expr('mine'), style: { base: { ...card } } }),
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], {
    access: LOGIN,
    meta: { title: t('我的账号', 'My account') },
    data: { mine: { from: 'collection', collection: 'profile', filter: { member: '$USER' }, one: true } } as any,
  });
};

const notFound = (): PageDoc => {
  start();
  return page('404', '/404', [narrow([n('Heading', { text: t('没有这个页面', 'No such page'), level: 2 }), n('Link', { text: t('回首页', 'Home'), to: '/' })], 'Not found')], { meta: { title: t('没有这个页面', 'No such page') } });
};

// ---- what a new forum has: a few members, questions, answers and votes to look at

const SEED_MEMBERS = ['Lin', 'Ana', 'Kenji', 'Mia'];
const profiles = SEED_MEMBERS.map((name, i) => ({ id: i + 1, member: `seed-${i + 1}`, name, about: '', reputation: 1 }));
/** [author (1..4), title, body, tags] then answers [author, body] and votes [voter, post index, value] */
const QUESTIONS: [number, string, string, string[], [number, string][]][] = [
  [1, '数据源的过滤条件怎么用参数？', '页面地址是 `/list?tag=js`，我想只列出带这个标签的记录：\n\n```json\n{ "tags": { "_has": "js" } }\n```\n\n怎么把 `js` 换成地址里的参数？', ['lupine', 'filter'], [
    [2, '用 `$expr`：\n\n```json\n{ "$expr": "params.tag ? { tags: { _has: params.tag } } : {}" }\n```\n\n没有参数的时候就是空的过滤条件。'],
    [3, '也可以只把值写成 `{ "$bind": "params.tag" }`，不过没有参数时什么也查不到。'],
  ]],
  [4, 'SQLite 里怎么查 JSON 数组中的一项？', '一列存的是 `["a","b"]`，想找出包含 `a` 的行。', ['database', 'sqlite'], []],
  [2, 'How do I keep a vote to one per member?', 'Members can vote on a post. How do I stop a member from voting twice on the same post, also when two requests come at the same time?', ['lupine', 'database'], [
    [4, 'Give the collection `uniqueTogether: [["created_by", "post"]]`. The check and the write go one at a time, so a second vote is refused with `unique`.'],
  ]],
  [3, 'CSS grid or flexbox for a card list?', 'I have cards of different heights. Should I use **grid** or **flexbox** so that they line up in rows?', ['css'], [
    [1, 'Grid: `grid-template-columns: repeat(auto-fill, minmax(240px, 1fr))` lines them up in rows and columns; flexbox only lines up a row at a time.'],
    [2, 'For a masonry layout neither does it: use CSS `columns` or a little JavaScript.'],
  ]],
  [1, 'Why does my Promise.all stop at the first error?', '```js\nawait Promise.all(urls.map(fetch));\n```\nOne failing URL throws away all the others. Is there a way to get every result?', ['javascript'], [
    [3, 'Use `Promise.allSettled`: each result is `{ status, value }` or `{ status, reason }`.'],
  ]],
];

const seedPosts = () => {
  const posts: { [k: string]: unknown }[] = [];
  let id = 0;
  const day = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString();
  QUESTIONS.forEach(([author, title, body, tags, answers], qi) => {
    const qid = ++id;
    const ago = (QUESTIONS.length - qi) * 3;
    posts.push({ id: qid, kind: 'q', title, body, tags, author, hidden: false, views: 10 + qi * 7, created_by: `seed-${author}`, created_at: day(ago), updated_at: day(ago) });
    answers.forEach(([who, text], ai) => posts.push({ id: ++id, kind: 'a', body: text, parent: qid, author: who, hidden: false, views: 0, created_by: `seed-${who}`, created_at: day(ago - 1 - ai * 0.2), updated_at: day(ago - 1 - ai * 0.2) }));
  });
  return posts;
};

/** votes of the members (never on their own posts): the first answers up, a question or two */
const seedVotes = (posts: { [k: string]: any }[]) => {
  const votes: { [k: string]: unknown }[] = [];
  let id = 0;
  for (const p of posts) {
    const up = p.kind === 'a' ? (p.body.length > 90 ? 3 : 1) : p.id % 2 ? 2 : 1;
    for (let v = 1, n = 0; v <= 4 && n < up; v++) {
      if (`seed-${v}` === p.created_by) continue;
      votes.push({ id: ++id, post: p.id, value: 1, created_by: `seed-${v}` });
      n++;
    }
  }
  return votes;
};

/** the site of a new forum: four members, five questions with their answers and votes */
export const forumSite = async (): Promise<CmsBundle> => {
  const pages = [header(), footer(), frame(), questions('home', '/'), questions('questions', '/questions'), questionPage(), askPage(), editPage(), reportPage(), tagsPage(), usersPage(), userPage(), modPage(), noticesPage(), loginPage(), registerPage(), accountPage(), notFound()];
  const posts = seedPosts();
  const votes = seedVotes(posts);
  // what the votes are worth to their authors (+5 each), as the flow vote would have given
  const reps = profiles.map((p) => ({ ...p, reputation: 1 + 5 * votes.filter((v) => posts.find((x) => x.id === v.post)!.created_by === p.member).length }));
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [profile, post, vote, report],
    records: { profile: reps, post: posts, vote: votes },
    flows: [ask, answer, voteFlow, accept, reportFlow, moderate],
    packages: [{ name: 'forum', label: 'Forum', version: '1.0.0', records: ['profile', 'post', 'vote'], site: true }],
  };
};
