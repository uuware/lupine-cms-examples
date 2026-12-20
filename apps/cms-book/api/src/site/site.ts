// The book site that a new installation starts with (CmsApi seedBundle): its collections, flows, pages and the books
// of api/resources/books. Everything here is changed in the designer afterwards (/admin › Site); this file is only
// the start.
//
// Collections: category, book, chapter (the text of each chapter), shelf (the books of a member, with the chapter
// they read last), book_import (the books imported in the admin pages, a log), ad (what is shown under chapters).
// Pages: home, categories, a category, search, a book (its chapters), a chapter (the reader), the shelf, sign in,
// sign up, the account, import (admins), 403, 404.
//
// No code of the app: the numbers of a book are rollups of its chapters (count, sum of words, the last title), the
// words of a chapter and the address of a book are computed fields, the reads are counted by the data source (count),
// the text of a chapter for members is a data source read as the server only when the reader may (when, server), the
// bookmark is a flow when the page opens, the reader's settings are Choice blocks kept on the device (local.r*), the
// import cuts the text with the step text.sections.

import { promises as fs } from 'fs';
import path from 'path';
import { apiCache } from 'lupine.api';
import type { CmsBundle, CollectionDef, FlowDef } from 'lupine.cms/api';
import type { ActionDef, CmsNode, PageDoc, SiteInfo, Value } from 'lupine.cms';
import { below, doc, from, go, n, start, t } from 'lupine.cms/templates';
import { splitSections } from 'lupine.cms/api';

const bind = (p: string): Value => ({ $bind: p });
const expr = (e: string): Value => ({ $expr: e });
const container = { maxWidth: 1080, width: '100%', alignSelf: 'center', paddingHorizontal: 16 };
const muted = { color: '$textSecondary' };
const card = { padding: 14, gap: 6, borderRadius: 12, borderWidth: 1, borderColor: '$separator', backgroundColor: '$bgElevated' };
const flowRun = (flow: string, input: { [k: string]: Value }, onSuccess: ActionDef[], confirm?: Value): ActionDef[] => [{ action: 'flow.run', flow, input, onSuccess, ...(confirm ? { confirm } : {}) }];

// ---- the site

const site: SiteInfo = {
  langs: ['zh', 'en'],
  langNames: { zh: '中文', en: 'English' },
  name: t('开卷书屋', 'Open Book'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#b45309', dark: '#f59e0b' },
    brandSoft: { light: '#fef3c7', dark: '#3b2306' },
    // the buttons, links and tabs: the color of the site in place of the theme's
    primary: { light: '#b45309', dark: '#f59e0b' },
    onPrimary: { light: '#ffffff', dark: '#1b1b1d' },
  },
  texts: {
    startReading: t('开始阅读', 'Start reading'),
    chapters: t('章', 'chapters'),
    words: t('字', 'words'),
  },
};

// ---- collections

const category: CollectionDef = {
  name: 'category',
  label: t('分类', 'Categories'),
  titleField: 'name',
  sort: ['sort', 'id'],
  fields: [
    { name: 'name', type: 'i18n', label: t('名字', 'Name'), required: true },
    { name: 'slug', type: 'text', label: t('地址', 'Address'), required: true, unique: true, max: 40, hint: t('/c/<地址>', '/c/<address>') },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
  ],
  access: { list: [{ roles: ['public'] }], get: [{ roles: ['public'] }] },
};

const STATES = [
  { value: 'published', label: t('上架', 'Published') },
  { value: 'draft', label: t('草稿', 'Draft') },
  { value: 'hidden', label: t('下架', 'Taken down') },
];
const book: CollectionDef = {
  name: 'book',
  label: t('书', 'Books'),
  titleField: 'title',
  sort: ['-hits'],
  fields: [
    { name: 'title', type: 'text', label: t('书名', 'Title'), required: true, max: 120 },
    { name: 'slug', type: 'text', label: t('地址', 'Address'), unique: true, max: 80, hint: t('/b/<地址>；空：按书名生成', '/b/<address>; empty: made from the title'), compute: "slug || slug(title) || 'book-' + code(6)" },
    { name: 'author', type: 'text', label: t('作者', 'Author'), max: 80 },
    { name: 'intro', type: 'longtext', label: t('简介', 'Summary'), max: 2000 },
    { name: 'cover', type: 'image', label: t('封面', 'Cover'), hint: t('空：按书名画一个', 'Empty: one is drawn from the title') },
    { name: 'category', type: 'ref', ref: 'category', label: t('分类', 'Category') },
    { name: 'status', type: 'select', label: t('状态', 'Status'), default: 'ongoing', options: [{ value: 'ongoing', label: t('连载', 'Ongoing') }, { value: 'finished', label: t('完结', 'Finished') }] },
    { name: 'access', type: 'select', label: t('谁能读', 'Who reads it'), default: 'public', options: [{ value: 'public', label: t('所有人', 'Everybody') }, { value: 'members', label: t('登录的会员', 'Members (signed in)') }] },
    { name: 'featured', type: 'bool', label: t('首页推荐', 'On the home page'), default: false },
    { name: 'state', type: 'select', label: t('上架', 'Shown'), default: 'published', options: STATES },
    { name: 'chapters', type: 'int', label: t('章数', 'Chapters'), default: 0, rollup: { from: 'chapter', ref: 'book', op: 'count' } },
    { name: 'words', type: 'int', label: t('字数', 'Words'), default: 0, rollup: { from: 'chapter', ref: 'book', op: 'sum', field: 'words' } },
    { name: 'latest', type: 'text', label: t('最新章节', 'Latest chapter'), max: 120, rollup: { from: 'chapter', ref: 'book', op: 'last', field: 'title', by: 'n' } },
    { name: 'hits', type: 'int', label: t('人气', 'Reads'), default: 0, views: true },
    { name: 'readers', type: 'int', label: t('收藏', 'On shelves'), default: 0, rollup: { from: 'shelf', ref: 'book', op: 'count' } },
  ],
  // visitors: the published ones
  access: { list: [{ roles: ['public'], filter: { state: 'published' } }], get: [{ roles: ['public'], filter: { state: 'published' } }] },
  // reviews: members write one with 1–5 stars (or reply), admins hide what does not belong
  comments: { roles: ['login'], rating: true, moderators: ['admin'], link: '/b/{{slug}}' },
};

const chapter: CollectionDef = {
  name: 'chapter',
  label: t('章节', 'Chapters'),
  titleField: 'title',
  sort: ['book', 'n'],
  fields: [
    { name: 'book', type: 'ref', ref: 'book', label: t('书', 'Book'), required: true },
    { name: 'n', type: 'int', label: t('第几章', 'Number'), required: true, min: 1, hint: t('地址 /b/<书>/<第几章>', 'The address /b/<book>/<number>') },
    { name: 'title', type: 'text', label: t('标题', 'Title'), max: 120 },
    { name: 'vol', type: 'text', label: t('卷', 'Volume'), max: 120 },
    // the text: members read every book; everybody the books for everybody
    { name: 'body', type: 'longtext', label: t('正文', 'Text'), read: [{ roles: ['login'] }, { roles: ['public'], filter: { book: { _in: { from: 'book', field: 'id', filter: { access: 'public' } } } } }] },
    { name: 'words', type: 'int', label: t('字数', 'Words'), default: 0, compute: 'wordCount(body)' },
  ],
  // the table of contents for everybody; the text by its own rules (read)
  access: { list: [{ roles: ['public'], fields: ['book', 'n', 'title', 'vol', 'words', 'body'] }] },
};

const shelf: CollectionDef = {
  name: 'shelf',
  label: t('书架', 'Shelves'),
  titleField: 'title',
  sort: ['-updated_at'],
  fields: [
    { name: 'book', type: 'ref', ref: 'book', label: t('书', 'Book'), required: true },
    { name: 'slug', type: 'text', label: t('书的地址', 'Address of the book'), max: 80 },
    { name: 'title', type: 'text', label: t('书名', 'Title'), max: 120 },
    { name: 'n', type: 'int', label: t('读到第几章', 'Read up to'), default: 0 },
    { name: 'chapter', type: 'text', label: t('那一章', 'That chapter'), max: 120 },
  ],
  // each member their own
  access: Object.fromEntries((['list', 'get', 'update', 'delete'] as const).map((a) => [a, [{ roles: ['login'], filter: { created_by: '$USER' } }]])),
};

const bookImport: CollectionDef = {
  name: 'book_import',
  label: t('导入记录', 'Imports'),
  titleField: 'title',
  sort: ['-created_at'],
  fields: [
    { name: 'title', type: 'text', label: t('书名', 'Title'), required: true, max: 120 },
    { name: 'slug', type: 'text', label: t('地址', 'Address'), max: 80, hint: t('a-z、数字、-；空：自动', 'a-z, digits, -; empty: made for you') },
    { name: 'author', type: 'text', label: t('作者', 'Author'), max: 80 },
    { name: 'category', type: 'ref', ref: 'category', label: t('分类', 'Category') },
    { name: 'access', type: 'select', label: t('谁能读', 'Who reads it'), default: 'public', options: [{ value: 'public', label: t('所有人', 'Everybody') }, { value: 'members', label: t('登录的会员', 'Members') }] },
    { name: 'intro', type: 'longtext', label: t('简介', 'Summary'), max: 2000 },
    { name: 'text', type: 'longtext', label: t('正文（整本书）', 'Text (the whole book)'), max: 4000000, hint: t('按"第X章"、"Chapter N"等标题分章', 'In chapters by their titles: "第X章", "Chapter N" …') },
    { name: 'pattern', type: 'text', label: t('章节标题的规则（正则，可选）', 'Pattern of the titles (a regular expression, optional)'), max: 200 },
    { name: 'chapters', type: 'int', label: t('分出的章数', 'Chapters made') },
  ],
  access: {},
};

const ad: CollectionDef = {
  name: 'ad',
  label: t('广告', 'Ads'),
  titleField: 'title',
  sort: ['sort'],
  fields: [
    { name: 'title', type: 'text', label: t('名字', 'Name'), required: true, max: 80 },
    { name: 'place', type: 'select', label: t('位置', 'Place'), default: 'chapter', options: [{ value: 'chapter', label: t('章节下面', 'Under chapters') }, { value: 'home', label: t('首页', 'Home page') }] },
    { name: 'text', type: 'i18n', label: t('文字', 'Text') },
    { name: 'image', type: 'image', label: t('图片', 'Picture') },
    { name: 'link', type: 'text', label: t('链接', 'Link'), max: 300 },
    { name: 'on', type: 'bool', label: t('显示', 'Shown'), default: true },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
  ],
  access: { list: [{ roles: ['public'], filter: { on: true } }] },
};

// ---- flows

const shelfAdd: FlowDef = {
  name: 'shelf_add',
  label: t('加入书架', 'Add to the shelf'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'book', type: 'int' }, { name: 'slug' }, { name: 'title' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['book'] } },
    { id: 'there', type: 'record.get', opts: { collection: 'shelf', filter: { book: { $bind: 'input.book' }, created_by: '{{user.id}}' } } },
    {
      id: 'add', type: 'if', opts: { cond: { $expr: '!steps.there' } },
      steps: [{ id: 'save', type: 'record.create', opts: { collection: 'shelf', data: { book: { $bind: 'input.book' }, slug: '{{input.slug}}', title: '{{input.title}}', n: 0 } } }],
    },
    { id: 'answer', type: 'respond', opts: { value: { $expr: 'steps.save || steps.there' } } },
  ],
};

const shelfRemove: FlowDef = {
  name: 'shelf_remove',
  label: t('移出书架', 'Off the shelf'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'id', type: 'int' }],
  steps: [
    { id: 'mine', type: 'record.get', opts: { collection: 'shelf', filter: { id: { $bind: 'input.id' }, created_by: '{{user.id}}' } } },
    { id: 'gone', type: 'if', opts: { cond: { $expr: 'steps.mine' } }, steps: [{ id: 'del', type: 'record.delete', opts: { collection: 'shelf', id: { $bind: 'input.id' } } }] },
  ],
};

/** a whole text as a new book: cut into chapters at their titles (text.sections), the book, its chapters, the log */
/** a new chapter: a notice to the members who keep the book on their shelf */
const newChapter: FlowDef = {
  name: 'new_chapter',
  label: t('更新提醒', 'A new chapter'),
  trigger: { type: 'record.after', collection: 'chapter', actions: ['create'] },
  steps: [
    { id: 'b', type: 'record.get', opts: { collection: 'book', id: '{{input.book}}' } },
    {
      id: 'shown', type: 'if', opts: { cond: expr("!!steps.b && steps.b.state == 'published'") },
      steps: [
        { id: 'readers', type: 'record.list', opts: { collection: 'shelf', filter: { book: '{{input.book}}' }, limit: 500 } },
        {
          id: 'each', type: 'loop', opts: { list: '{{steps.readers}}' },
          steps: [{ id: 'tell', type: 'notify', opts: { to: '{{item.created_by}}', title: t('《{{steps.b.title}}》更新了：{{input.title || input.n}}', '{{steps.b.title}}: a new chapter, {{input.title || input.n}}'), link: '/b/{{steps.b.slug}}/{{input.n}}' } }],
        },
      ],
    },
  ],
};

const importBook: FlowDef = {
  name: 'import_book',
  label: t('导入一本书', 'Import a book'),
  trigger: { type: 'form' },
  access: { roles: ['admin'] },
  collection: 'book_import',
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['title', 'text'] } },
    { id: 'address', type: 'check.rule', opts: { cond: expr('!input.slug || slug(input.slug, 80) == input.slug'), field: 'slug', message: t('只能有 a-z、数字和 -', 'a-z, digits and - only') } },
    { id: 'parts', type: 'text.sections', opts: { text: bind('input.text'), pattern: '{{input.pattern}}' } },
    { id: 'some', type: 'check.rule', opts: { cond: expr('len(steps.parts) > 0'), field: 'text', message: t('没有正文', 'There is no text') } },
    {
      id: 'book', type: 'record.create',
      opts: {
        collection: 'book',
        data: {
          title: '{{input.title}}', slug: '{{input.slug}}', author: '{{input.author}}', intro: bind('input.intro'), category: bind('input.category'),
          access: expr("input.access == 'members' ? 'members' : 'public'"), status: 'finished', state: 'published', hits: 0,
        },
      },
    },
    {
      id: 'chapters', type: 'loop', opts: { list: '{{steps.parts}}' },
      steps: [{ id: 'chapter', type: 'record.create', opts: { collection: 'chapter', data: { book: bind('steps.book.id'), n: expr('index + 1'), title: '{{item.title}}', vol: '{{item.vol}}', body: bind('item.body') } } }],
    },
    // the log, without the text
    { id: 'log', type: 'record.create', opts: { collection: 'book_import', data: { title: '{{input.title}}', slug: '{{steps.book.slug}}', author: '{{input.author}}', category: bind('input.category'), access: '{{input.access}}', chapters: bind('steps.chapters') } } },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.book.id'), slug: bind('steps.book.slug'), chapters: bind('steps.chapters') } } },
  ],
};

/** the reader opened a chapter of a book on their shelf: its bookmark moves there */
const bookmark: FlowDef = {
  name: 'bookmark',
  label: t('书签', 'Bookmark'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'book', type: 'int' }, { name: 'n', type: 'int' }, { name: 'title' }],
  steps: [
    { id: 'mine', type: 'record.get', opts: { collection: 'shelf', filter: { book: bind('input.book'), created_by: '{{user.id}}' } } },
    {
      id: 'moved', type: 'if', opts: { cond: expr('steps.mine && steps.mine.n != input.n') },
      steps: [{ id: 'save', type: 'record.update', opts: { collection: 'shelf', id: bind('steps.mine.id'), data: { n: bind('input.n'), chapter: '{{input.title}}' } } }],
    },
  ],
};

// ---- the frame: the header (with who is signed in) and the footer

const MENU: [string, string, string][] = [['/', '首页', 'Home'], ['/c', '分类', 'Categories'], ['/shelf', '书架', 'Shelf'], ['/s', '搜索', 'Search']];
const menuLinks = (size = 15) => MENU.map(([to, zh, en]) => n('Link', { text: t(zh, en), to }, null, { style: { base: { fontSize: size, color: '$text' } } }));

const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '开卷书屋' : 'Open Book'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
      n('Row', null, menuLinks(), { visible: from('mobileAbove'), style: { base: { gap: 20, flexWrap: 'nowrap', marginLeft: 12 } } }),
      n('Spacer', { fill: true }),
      n('NoticeBell', { to: '/notices', anchor: 'bell' }, null, { when: expr('user') }),
      n('Link', { text: '{{user.name}}', to: '/account' }, null, { name: 'Account', when: expr('user'), style: { base: { fontSize: 14 } } }),
      n('Link', { text: t('登录', 'Sign in'), to: '/login' }, null, { name: 'Sign in', when: expr('!user'), style: { base: { fontSize: 14 } } }),
      n('Button', { text: t('English', '中文'), kind: 'ghost', size: 'small' }, null, { events: { press: [{ action: 'lang', lang: { $expr: "lang == 'zh' ? 'en' : 'zh'" } }] } }),
    ], { style: { base: { ...container, height: 56, flexDirection: 'row', alignItems: 'center', gap: 12 } } }),
    n('Row', null, menuLinks(14), { visible: below('mobileAbove'), style: { base: { gap: 22, paddingHorizontal: 16, paddingBottom: 10, flexWrap: 'nowrap' } } }),
  ], { style: { base: { backgroundColor: '$header', borderBottomWidth: 1, borderBottomColor: '$separator' } } }));
};

const footer = (): PageDoc => {
  start();
  return doc('footer', 'global', n('Section', { width: 'contained', maxWidth: 1080 }, [
    n('Text', { text: t('开卷书屋：公版好书，网页、手机和电脑上都能读。用 lupine.cms 做的。', 'Open Book: books in the public domain, on the web, phones and computers. Made with lupine.cms.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
  ], { style: { base: { paddingVertical: 24, marginTop: 24, backgroundColor: '$bgSecondary' } } }));
};

const frame = (): PageDoc => {
  start();
  return doc('site', 'frame', n('Page', null, [n('Slot'), { id: 'foot', type: '$ref', ref: 'footer' }], { slots: { top: [{ id: 'head', type: '$ref', ref: 'header' }] } }));
};

// ---- pieces of pages

const section = (children: CmsNode[], name?: string, extra: object = {}) =>
  n('Section', { width: 'contained', maxWidth: 1080 }, children, { name, style: { base: { gap: 16, paddingVertical: 20, ...extra } } });
const page = (id: string, path: string, children: CmsNode[], extra: Partial<PageDoc> = {}, props?: { [key: string]: Value }) =>
  doc(id, 'page', n('Page', props ?? null, children), { path, ...extra });

/** the cover of a book: its picture, or drawn from its title and author on a color of its title; 3 : 4 */
const cover = (p: string, width?: number) =>
  n('Image', { src: bind(`${p}.cover`), ratio: 0.75, placeholder: bind(`${p}.title`), placeholderSub: bind(`${p}.author`), alt: bind(`${p}.title`) }, null, {
    name: 'Cover', style: { base: { borderRadius: 6, ...(width ? { width } : {}) } },
  });

/** a book in a grid: its cover, title, author (item: a record of book) */
const bookCard = (p = 'item') =>
  n('Box', null, [
    cover(p),
    n('Text', { text: bind(`${p}.title`), lines: 2 }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
    n('Text', { text: bind(`${p}.author`), lines: 1 }, null, { style: { base: { fontSize: 13, ...muted } } }),
  ], { name: 'Book', events: go(`/b/{{${p}.slug}}`), style: { base: { gap: 6 } } });

/** a book in a list: rank, title, author, numbers */
const bookRow = (p = 'item', rank = false) =>
  n('Box', null, [
    ...(rank ? [n('Text', { text: expr('index + 1') }, null, { style: { base: { width: 28, fontSize: 18, fontWeight: '700', color: '$brand' } } })] : []),
    cover(p, 54),
    n('Box', null, [
      n('Text', { text: bind(`${p}.title`), lines: 1 }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
      n('Text', { text: t(`{{${p}.author}} · {{${p}.category.title.zh || ''}}`, `{{${p}.author}} · {{${p}.category.title.en || ''}}`), lines: 1 }, null, { style: { base: { fontSize: 13, ...muted } } }),
      n('Text', { text: bind(`${p}.intro`), lines: 2 }, null, { style: { base: { fontSize: 13, ...muted } } }),
    ], { style: { base: { flex: 1, gap: 2 } } }),
  ], { name: 'Book', events: go(`/b/{{${p}.slug}}`), style: { base: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 } } });

const books = (extra: object = {}) => ({ from: 'collection' as const, collection: 'book', expand: ['category'], fields: ['title', 'slug', 'author', 'intro', 'cover', 'category', 'status', 'chapters', 'words', 'hits', 'access'], ...extra });

// ---- pages

const home = (): PageDoc => {
  start();
  return page('home', '/', [
    section([
      n('Box', null, [
        n('Heading', { text: t('好书，随时随地读', 'Good books, anywhere'), level: 1 }, null, { style: { base: { fontSize: 30, lineHeight: 38 } } }),
        n('Text', { text: t('公版名著，网页、手机、电脑上都能读；登录以后，书架和读到哪里跟着你。', 'Classics in the public domain, on the web, phones and computers. Signed in, your shelf and where you are follow you.') }, null, { style: { base: muted } }),
        n('Row', null, [
          n('Input', { name: 'q', placeholder: t('书名、作者', 'Title or author') }, null, { events: { submit: [{ action: 'go', to: '/s?q={{state.q}}' }] }, style: { base: { flex: 1 } } }),
          n('Button', { text: t('搜索', 'Search'), icon: '' }, null, { events: { press: [{ action: 'go', to: '/s?q={{state.q}}' }] } }),
        ], { style: { base: { gap: 8, alignItems: 'center', flexWrap: 'nowrap' } } }),
      ], { name: 'Hero', style: { base: { gap: 12, padding: 24, borderRadius: 16, backgroundColor: '$brandSoft' } } }),
      // signed in, with books on the shelf
      n('Box', null, [
        n('Heading', { text: t('继续阅读', 'Continue reading'), level: 3 }),
        n('List', { items: bind('shelf'), cols: 1, colsMobileAbove: 2, colsTabletAbove: 3, gap: 12, pager: false }, null, {
          slots: {
            item: [n('Box', null, [
              n('Text', { text: bind('item.title'), lines: 1 }, null, { style: { base: { fontWeight: '600' } } }),
              n('Text', { text: expr("item.n > 0 ? (lang == 'zh' ? '读到第 ' + item.n + ' 章 · ' + item.chapter : 'Chapter ' + item.n + ' · ' + item.chapter) : (lang == 'zh' ? '还没开始' : 'Not started')"), lines: 1, anchor: 'shelf-where' }, null, { style: { base: { fontSize: 13, ...muted } } }),
            ], { events: go('/b/{{item.slug}}/{{item.n || 1}}'), style: { base: card } })],
          },
        }),
      ], { name: 'Continue', when: expr('user && shelf && len(shelf.items) > 0'), style: { base: { gap: 10 } } }),
      n('Heading', { text: t('推荐', 'Picks'), level: 3 }),
      n('List', { items: bind('featured'), cols: 3, colsMobileAbove: 4, colsTabletAbove: 6, gap: 16, pager: false }, null, { slots: { item: [bookCard()] } }),
      n('Tabs', { look: 'line' }, [
        n('TabPane', { title: t('人气', 'Most read') }, [n('List', { items: bind('hot'), gap: 0, pager: false }, null, { slots: { item: [bookRow('item', true)] } })]),
        n('TabPane', { title: t('收藏', 'Most kept') }, [n('List', { items: bind('kept'), gap: 0, pager: false }, null, { slots: { item: [bookRow('item', true)] } })]),
        n('TabPane', { title: t('新书', 'New') }, [n('List', { items: bind('fresh'), gap: 0, pager: false }, null, { slots: { item: [bookRow()] } })]),
        n('TabPane', { title: t('完结', 'Finished') }, [n('List', { items: bind('done'), gap: 0, pager: false }, null, { slots: { item: [bookRow()], empty: [n('Text', { text: t('还没有完结的书。', 'No finished books yet.') }, null, { style: { base: muted } })] } })]),
      ]),
      n('Heading', { text: t('分类', 'Categories'), level: 3 }),
      n('List', { items: bind('cats'), cols: 2, colsMobileAbove: 4, colsTabletAbove: 6, gap: 10, pager: false }, null, {
        slots: { item: [n('Box', null, [n('Text', { text: bind('item.name') }, null, { style: { base: { fontWeight: '600', textAlign: 'center' } } })], { events: go('/c/{{item.slug}}'), style: { base: { ...card, alignItems: 'center' } } })] },
      }),
    ]),
  ], {
    meta: { title: t('开卷书屋', 'Open Book'), description: t('公版好书，免费在线阅读', 'Books in the public domain, free to read') },
    data: {
      featured: books({ filter: { featured: true }, sort: ['-hits'], limit: 6 }),
      hot: books({ sort: ['-hits'], limit: 10 }),
      kept: books({ sort: ['-readers', '-hits'], limit: 10 }),
      fresh: books({ sort: ['-created_at'], limit: 10 }),
      done: books({ filter: { status: 'finished' }, sort: ['-hits'], limit: 10 }),
      cats: { from: 'collection', collection: 'category', limit: 50 },
      // the member's (nobody signed in: none)
      shelf: { from: 'collection', collection: 'shelf', sort: ['-updated_at'], limit: 3 },
    },
  });
};

const categories = (): PageDoc => {
  start();
  return page('categories', '/c', [
    section([
      n('Heading', { text: t('分类', 'Categories'), level: 1 }),
      n('List', { items: bind('cats'), cols: 2, colsMobileAbove: 3, colsTabletAbove: 4, gap: 12, pager: false }, null, {
        slots: { item: [n('Box', null, [n('Heading', { text: bind('item.name'), level: 4 })], { events: go('/c/{{item.slug}}'), style: { base: { ...card, paddingVertical: 20, alignItems: 'center' } } })] },
      }),
    ]),
  ], { meta: { title: t('分类', 'Categories') }, data: { cats: { from: 'collection', collection: 'category', limit: 100 } } });
};

const categoryPage = (): PageDoc => {
  start();
  return page('category', '/c/:slug', [
    section([
      n('Link', { text: t('‹ 全部分类', '‹ All categories'), to: '/c' }),
      n('Heading', { text: bind('cat.name'), level: 1 }),
      n('List', { items: bind('list'), cols: 1, colsTabletAbove: 2, gap: 4 }, null, {
        slots: { item: [bookRow()], empty: [n('Text', { text: t('这个分类还没有书。', 'No books in this category yet.') }, null, { style: { base: muted } })] },
      }),
    ]),
  ], {
    meta: { title: bind('cat.name') },
    data: {
      cat: { from: 'collection', collection: 'category', filter: { slug: bind('params.slug') }, one: true, notFound: true },
      // the one before: cat.id
      list: books({ filter: { category: bind('cat.id') }, sort: ['-hits'], limit: 20 }),
    },
  });
};

const search = (): PageDoc => {
  start();
  return page('search', '/s', [
    section([
      n('Heading', { text: t('搜索', 'Search'), level: 1 }),
      n('Row', null, [
        n('Input', { name: 'q', value: bind('params.q'), placeholder: t('书名、作者、简介', 'Title, author, summary') }, null, { events: { submit: [{ action: 'go', to: '/s?q={{state.q}}', replace: true }] }, style: { base: { flex: 1 } } }),
        n('Button', { text: t('搜索', 'Search'), icon: '' }, null, { events: { press: [{ action: 'go', to: '/s?q={{state.q}}', replace: true }] } }),
      ], { style: { base: { gap: 8, alignItems: 'center', flexWrap: 'nowrap' } } }),
      n('Text', { text: expr("lang == 'zh' ? '找到 ' + found.total + ' 本' : found.total + ' found'") }, null, { when: expr('params.q'), style: { base: muted } }),
      n('List', { items: bind('found.items'), cols: 1, colsTabletAbove: 2, gap: 4, pager: false }, null, {
        slots: { item: [bookRow()], empty: [n('Text', { text: t('没有找到。换个词试试。', 'Nothing found. Try another word.') }, null, { when: expr('params.q'), style: { base: muted } })] },
      }),
    ]),
  ], { meta: { title: t('搜索', 'Search') }, data: { found: books({ search: { q: bind('params.q'), fields: ['title', 'author', 'slug', 'intro'] }, sort: ['-hits'], limit: 50, when: expr('params.q') }) } });
};

const bookPage = (): PageDoc => {
  start();
  const info = (zh: string, en: string, value: Value) =>
    n('Row', null, [n('Text', { text: t(zh, en) }, null, { style: { base: { width: 64, fontSize: 14, ...muted } } }), n('Text', { text: value }, null, { style: { base: { fontSize: 14 } } })], { style: { base: { gap: 8, flexWrap: 'nowrap' } } });
  // anchor: its testID (the test of the app presses it)
  const button = (text: Value, events: { [e: string]: ActionDef[] }, when: string, kind: string, anchor: string) => n('Button', { text, kind, icon: '', anchor }, null, { when: expr(when), events });
  return page('book', '/b/:slug', [
    section([
      n('Columns', { from: 'mobileAbove', gap: 24 }, [
        n('Column', null, [cover('book', 180)], { style: { base: { flex: 0, alignItems: 'center' } } }),
        n('Column', null, [
          n('Heading', { text: bind('book.title'), level: 1 }, null, { style: { base: { fontSize: 28, lineHeight: 36 } } }),
          info('作者', 'Author', bind('book.author')),
          info('分类', 'Category', expr('tr(book.category.title)')),
          info('状态', 'Status', expr("book.status == 'finished' ? (lang == 'zh' ? '完结' : 'Finished') : (lang == 'zh' ? '连载' : 'Ongoing')")),
          info('字数', 'Words', expr("book.words >= 10000 ? round(book.words / 10000, 1) + (lang == 'zh' ? ' 万' : '0k') : book.words")),
          info('人气', 'Reads', bind('book.hits')),
          n('Text', { text: t('🔒 登录的会员才能读', '🔒 For members: sign in to read') }, null, { when: expr("book.access == 'members' && !user"), style: { base: { fontSize: 14, color: '$brand' } } }),
          n('Row', null, [
            button({ $t: 'startReading' }, go('/b/{{book.slug}}/1'), '!mine || !mine.n', 'primary', 'read'),
            button(expr("lang == 'zh' ? '继续阅读 第 ' + mine.n + ' 章' : 'Continue: chapter ' + mine.n"), go('/b/{{book.slug}}/{{mine.n}}'), 'mine && mine.n', 'primary', 'continue'),
            button(t('加入书架', 'Add to the shelf'), { press: flowRun('shelf_add', { book: bind('book.id'), slug: bind('book.slug'), title: bind('book.title') }, [{ action: 'toast', text: t('已加入书架', 'On your shelf'), kind: 'success' }, { action: 'reload' }]) }, 'user && !mine', 'secondary', 'keep'),
            button(t('登录后加入书架', 'Sign in to keep it'), go('/login?next=/b/{{book.slug}}'), '!user', 'secondary', 'sign-in-to-keep'),
            n('Text', { text: t('✓ 在书架上', '✓ On your shelf'), anchor: 'kept' }, null, { when: expr('mine'), style: { base: { fontSize: 14, color: '$success' } } }),
          ], { style: { base: { gap: 10, alignItems: 'center', marginTop: 8 } } }),
        ], { style: { base: { gap: 6 } } }),
      ]),
      n('Text', { text: bind('book.intro') }, null, { style: { base: { lineHeight: 24 } } }),
      n('Heading', { text: expr("(lang == 'zh' ? '目录 · 共 ' : 'Chapters · ') + toc.total + (lang == 'zh' ? ' 章' : '')"), level: 3 }),
      n('List', { items: bind('toc'), cols: 1, colsMobileAbove: 2, colsTabletAbove: 3, gap: 0 }, null, {
        slots: { item: [n('Link', { text: expr("item.title || ((lang == 'zh' ? '第 ' : 'Chapter ') + item.n + (lang == 'zh' ? ' 章' : ''))"), to: '/b/{{book.slug}}/{{item.n}}' }, null, { style: { base: { fontSize: 15, color: '$text', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } })] },
      }),
    ]),
    section([
      n('Heading', { text: t('书评', 'Reviews'), level: 3 }),
      n('Comments', { collection: 'book', record: bind('book.id'), anchor: 'reviews' }),
    ], 'Reviews'),
  ], {
    meta: { title: bind('book.title'), description: bind('book.intro'), image: bind('book.cover') },
    data: {
      book: { from: 'collection', collection: 'book', filter: { slug: bind('params.slug') }, one: true, notFound: true, expand: ['category'] },
      toc: { from: 'collection', collection: 'chapter', filter: { book: bind('book.id') }, sort: ['n'], limit: 200, fields: ['n', 'title', 'vol'] },
      // on the member's shelf (nobody signed in: none)
      mine: { from: 'collection', collection: 'shelf', filter: { book: bind('book.id') }, one: true },
    },
  });
};

// ---- the reader: its settings on the device (local.rsize, rlines, rpaper, rfont), the page and the text by them

const PAPER = "(local.rpaper ?? 'paper')";
const paper = (night: string, white: string, green: string, paperColor: string) => `{{ ${PAPER} == 'night' ? '${night}' : ${PAPER} == 'white' ? '${white}' : ${PAPER} == 'green' ? '${green}' : '${paperColor}' }}`;
const BG = paper('#1b1b1d', '#ffffff', '#dcebd6', '#f6efdf');
const INK = paper('#b9b5ab', '#1f1f1f', '#253323', '#3b3127');
const DIM = paper('#6f6c66', '#8a8a8a', '#728a6c', '#9a8b76');
const SIZE = '(local.rsize ?? 19)';
const LINES = '(local.rlines ?? 1.8)';
const FONT = "{{ local.rfont == 'song' ? 'Songti SC, SimSun, Noto Serif CJK SC, serif' : local.rfont == 'kai' ? 'STKaiti, KaiTi, Kaiti SC, serif' : null }}";
const LOCKED = "book.access == 'members' && !user";

/** the reader: no frame, a bar on top, the settings, the text (a paragraph a line), the chapters before and after */
const chapterPage = (): PageDoc => {
  start();
  const to = (which: string) => `/b/{{book.slug}}/{{ch.${which}.n}}`;
  const nav = () =>
    n('Row', null, [
      n('Button', { text: t('‹ 上一章', '‹ Previous'), kind: 'outline', icon: '', anchor: 'prev' }, null, { when: expr('ch.prev'), events: go(to('prev')) }),
      n('Spacer', { fill: true }),
      n('Button', { text: t('目录', 'Contents'), kind: 'ghost', icon: '', anchor: 'toc' }, null, { events: go('/b/{{book.slug}}') }),
      n('Spacer', { fill: true }),
      n('Button', { text: t('下一章 ›', 'Next ›'), kind: 'primary', icon: '', anchor: 'next' }, null, { when: expr('ch.next'), events: go(to('next')) }),
    ], { style: { base: { alignItems: 'center', gap: 8, flexWrap: 'nowrap', maxWidth: 760, width: '100%', alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 12 } } });
  const setting = (label: Value, choice: CmsNode) =>
    n('Row', null, [n('Text', { text: label }, null, { style: { base: { width: 48, fontSize: 13, color: DIM } } }), choice], { style: { base: { gap: 8, alignItems: 'center' } } });
  const root = n('Page', null, [
    // the arrow keys of a keyboard: the chapters before and after
    n('Shortcut', { key: 'ArrowLeft' }, null, { events: { press: [{ action: 'go', to: to('prev'), if: expr('ch.prev') }] } }),
    n('Shortcut', { key: 'ArrowRight' }, null, { events: { press: [{ action: 'go', to: to('next'), if: expr('ch.next') }] } }),
    n('Box', null, [
      n('Link', { text: '‹ {{book.title}}', to: '/b/{{book.slug}}' }, null, { style: { base: { fontSize: 15 } } }),
      n('Spacer', { fill: true }),
      n('Button', { text: 'Aa', kind: 'ghost', size: 'small', icon: '', anchor: 'reader-settings-button' }, null, { events: { press: [{ action: 'set', name: 'settings', value: expr('!state.settings') }] } }),
      n('Link', { text: t('书架', 'Shelf'), to: '/shelf' }, null, { style: { base: { fontSize: 15 } } }),
    ], { name: 'Top bar', style: { base: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 48, borderBottomWidth: 1, borderBottomColor: '#8888882e' } } }),
    n('Box', null, [
      n('Text', { text: bind('ch.vol') }, null, { when: expr('ch.vol'), style: { base: { fontSize: 14, color: DIM } } }),
      n('Text', { text: bind('ch.title'), anchor: 'reader-title' }, null, {
        style: { base: { fontWeight: '700', color: INK, fontSize: `{{ ${SIZE} + 6 }}`, lineHeight: `{{ round((${SIZE} + 6) * 1.5) }}`, marginBottom: 18 } },
      }),
      n('Box', null, [
        setting(t('字号', 'Size'), n('Choice', { name: 'local.rsize', kind: 'stepper', min: 13, max: 34, value: '19', anchor: 'font' })),
        setting(t('行距', 'Lines'), n('Choice', { name: 'local.rlines', kind: 'segmented', options: [1.5, 1.8, 2.1], value: '1.8', anchor: 'lines' })),
        setting(t('底色', 'Page'), n('Choice', { name: 'local.rpaper', kind: 'chips', anchor: 'paper', options: [{ value: 'paper', label: t('纸', 'Paper') }, { value: 'white', label: t('白', 'White') }, { value: 'green', label: t('绿', 'Green') }, { value: 'night', label: t('夜', 'Night') }] })),
        setting(t('字体', 'Letters'), n('Choice', { name: 'local.rfont', kind: 'chips', anchor: 'letters', options: [{ value: 'plain', label: t('黑体', 'Plain') }, { value: 'song', label: t('宋体', 'Song') }, { value: 'kai', label: t('楷体', 'Kai') }] })),
      ], { name: 'Settings', when: expr('state.settings'), style: { base: { gap: 12, padding: 14, marginBottom: 12, borderRadius: 10, borderWidth: 1, borderColor: '#88888855' } } }),
      // the paragraphs: a line each, a Chinese text indented by two wide spaces
      n('List', { items: expr('lines(text.body)'), as: 'para', cols: 1, gap: 0, pager: false, anchor: 'reader-text' }, null, {
        slots: {
          item: [n('Text', { text: expr("(cjk(text.body) ? '　　' : '') + para"), anchor: "{{ paraIndex == 0 ? 'reader-first' : '' }}" }, null, {
            style: { base: { color: INK, fontSize: `{{ ${SIZE} }}`, lineHeight: `{{ round(${SIZE} * ${LINES}) }}`, marginBottom: `{{ round(${SIZE} * 0.55) }}`, fontFamily: FONT } },
          })],
        },
      }),
      n('Box', null, [
        n('Text', { text: t('这本书只给会员读：登录或注册以后就能读了。', 'This book is for members: sign in or sign up to read it.') }, null, { style: { base: { color: DIM } } }),
        n('Row', null, [
          n('Button', { text: t('登录', 'Sign in'), icon: '' }, null, { events: go('/login?next=/b/{{book.slug}}/{{ch.n}}') }),
          n('Button', { text: t('注册', 'Sign up'), kind: 'outline', icon: '' }, null, { events: go('/register?next=/b/{{book.slug}}/{{ch.n}}') }),
        ], { style: { base: { gap: 10 } } }),
      ], { name: 'Locked', when: expr(LOCKED), style: { base: { gap: 12, paddingBottom: 24 } } }),
    ], { name: 'Text', style: { base: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 12 } } }),
    nav(),
    n('List', { items: bind('ads'), gap: 8, pager: false }, null, {
      slots: { item: [n('Box', null, [
        n('Image', { src: bind('item.image'), ratio: 4 }, null, { when: expr('item.image') }),
        n('Text', { text: bind('item.text') }, null, { style: { base: { fontSize: 13, color: DIM } } }),
      ], { events: { press: [{ action: 'open', url: '{{item.link}}' }] }, style: { base: { ...card, backgroundColor: 'transparent', borderColor: '#8888883d', margin: 16, maxWidth: 728, alignSelf: 'center', width: '100%' } } })] },
    }),
    n('Box', null, null, { style: { base: { height: 32 } } }),
  ], {
    // the chapter opened: the bookmark of a book on the reader's shelf moves to it
    events: { open: [{ action: 'flow.run', flow: 'bookmark', input: { book: bind('book.id'), n: bind('ch.n'), title: bind('ch.title') }, if: expr('user') }] },
    style: { base: { backgroundColor: BG } },
  });
  return doc('chapter', 'page', root, {
    path: '/b/:slug/:n',
    frame: 'none',
    meta: { title: expr("ch.title + ' · ' + book.title"), description: bind('book.intro'), image: bind('book.cover') },
    data: {
      // a read of the book counted (hits)
      book: { from: 'collection', collection: 'book', filter: { slug: bind('params.slug') }, one: true, notFound: true, count: true, fields: ['title', 'slug', 'intro', 'cover', 'access'] },
      ch: { from: 'collection', collection: 'chapter', filter: { book: bind('book.id'), n: bind('params.n') }, one: true, notFound: true, fields: ['n', 'title', 'vol', 'book'], neighbors: { by: 'n', within: 'book' } },
      // the text: the rules of its field decide (nothing for a visitor of a book for members)
      text: { from: 'collection', collection: 'chapter', filter: { book: bind('book.id'), n: bind('params.n') }, one: true, fields: ['body'], when: expr(`!(${LOCKED})`) },
      ads: { from: 'collection', collection: 'ad', filter: { place: 'chapter' }, sort: ['sort'], limit: 2 },
    },
  });
};

const shelfPage = (): PageDoc => {
  start();
  return page('shelf', '/shelf', [
    section([
      n('Heading', { text: t('我的书架', 'My shelf'), level: 1 }),
      n('List', { items: bind('list'), cols: 1, colsMobileAbove: 2, gap: 12 }, null, {
        slots: {
          item: [n('Box', null, [
            n('Box', null, [
              n('Text', { text: bind('item.title'), lines: 1 }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
              n('Text', { text: expr("item.n > 0 ? (lang == 'zh' ? '读到第 ' + item.n + ' 章 · ' + item.chapter : 'Chapter ' + item.n + ' · ' + item.chapter) : (lang == 'zh' ? '还没开始' : 'Not started')"), lines: 1, anchor: 'shelf-where' }, null, { style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 4 } } }),
            n('Button', { text: t('读', 'Read'), size: 'small', icon: '', anchor: 'shelf-read' }, null, { events: go('/b/{{item.slug}}/{{item.n || 1}}') }),
            n('Button', { text: t('移出', 'Remove'), size: 'small', kind: 'ghost', icon: '' }, null, {
              events: { press: flowRun('shelf_remove', { id: bind('item.id') }, [{ action: 'reload' }], t('从书架上拿走这本书？', 'Take this book off your shelf?')) },
            }),
          ], { style: { base: { ...card, flexDirection: 'row', alignItems: 'center', gap: 8 } } })],
          empty: [n('Box', null, [
            n('Text', { text: t('书架还是空的。在书的页面上点"加入书架"。', 'Your shelf is empty. Press "Add to the shelf" on the page of a book.') }, null, { style: { base: muted } }),
            n('Link', { text: t('去找书 ›', 'Find a book ›'), to: '/' }),
          ], { style: { base: { gap: 8 } } })],
        },
      }),
    ]),
  ], { access: { login: true }, meta: { title: t('书架', 'Shelf') }, data: { list: { from: 'collection', collection: 'shelf', sort: ['-updated_at'], limit: 50 } } });
};

const accountForm = (kind: string, fields: string[], submit: Value, events: ActionDef[], extra: { [k: string]: Value } = {}) =>
  n('Form', { account: kind, ...extra }, [...fields.map((f) => n('FormField', { field: f })), n('FormSubmit', { text: submit })], { events: { success: events } });
const narrow = (children: CmsNode[], name: string) => n('Section', { width: 'contained', maxWidth: 440 }, children, { name, style: { base: { gap: 16, paddingVertical: 32 } } });

const loginPage = (): PageDoc => {
  start();
  return page('login', '/login', [
    narrow([
      n('Heading', { text: t('登录', 'Sign in'), level: 1 }),
      accountForm('login', ['email', 'password'], t('登录', 'Sign in'), [{ action: 'go', to: "{{params.next || '/shelf'}}", replace: true }]),
      n('Row', null, [n('Text', { text: t('还没有账号？', 'No account yet?') }, null, { style: { base: muted } }), n('Link', { text: t('注册', 'Sign up'), to: "/register?next={{params.next || ''}}" })], { style: { base: { gap: 6 } } }),
      n('Link', { text: t('忘记密码？', 'Forgot the password?'), to: '/forgot' }, null, { style: { base: { fontSize: 14 } } }),
    ], 'Sign in'),
  ], { meta: { title: t('登录', 'Sign in') } });
};

const registerPage = (): PageDoc => {
  start();
  return page('register', '/register', [
    narrow([
      n('Heading', { text: t('注册', 'Sign up'), level: 1 }),
      n('Text', { text: t('注册以后：书架、读到哪里在每台设备上都一样，会员书也能读。', 'Signed up: your shelf and where you are are the same on every device, and you read the books for members.') }, null, { style: { base: muted } }),
      accountForm('register', ['name', 'email', 'password', 'password2'], t('注册', 'Sign up'), [{ action: 'toast', text: t('欢迎！', 'Welcome!'), kind: 'success' }, { action: 'go', to: "{{params.next || '/'}}", replace: true }]),
      n('Row', null, [n('Text', { text: t('已经有账号了？', 'Have an account?') }, null, { style: { base: muted } }), n('Link', { text: t('登录', 'Sign in'), to: '/login' })], { style: { base: { gap: 6 } } }),
    ], 'Sign up'),
  ], { meta: { title: t('注册', 'Sign up') } });
};

// a forgotten password: a code by mail (the site sends mail: CMS_MAIL of the .env), then a new password with it
const forgotPage = (): PageDoc => {
  start();
  return page('forgot', '/forgot', [
    narrow([
      n('Heading', { text: t('忘记密码', 'Forgot the password'), level: 1 }),
      n('Text', { text: t('填注册用的邮箱，我们发一个验证码过去。', "Your account's email: a code goes to it.") }, null, { style: { base: muted } }),
      accountForm('forgot', ['email'], t('发验证码', 'Send a code'), [
        { action: 'toast', text: t('如果这个邮箱有账号，验证码已经发过去了。', 'If there is an account with this email, a code is on its way.'), kind: 'success' },
        { action: 'go', to: '/reset?email={{record.email}}' },
      ]),
      n('Link', { text: t('已经有验证码了', 'I have a code'), to: '/reset' }, null, { style: { base: { fontSize: 14 } } }),
    ], 'Forgot'),
  ], { meta: { title: t('忘记密码', 'Forgot the password') } });
};

const resetPage = (): PageDoc => {
  start();
  return page('reset', '/reset', [
    narrow([
      n('Heading', { text: t('设置新密码', 'A new password'), level: 1 }),
      n('Text', { text: t('验证码 15 分钟内有效。', 'The code works for 15 minutes.') }, null, { style: { base: muted } }),
      accountForm('reset', ['email', 'code', 'password', 'password2'], t('设置', 'Set it'), [
        { action: 'toast', text: t('密码改好了', 'The password is changed'), kind: 'success' },
        { action: 'go', to: '/shelf', replace: true },
      ], { values: { email: bind('params.email') } as any }),
      n('Link', { text: t('重新发验证码', 'Send another code'), to: '/forgot' }, null, { style: { base: { fontSize: 14 } } }),
    ], 'Reset'),
  ], { meta: { title: t('设置新密码', 'A new password') } });
};

const accountPage = (): PageDoc => {
  start();
  return page('account', '/account', [
    narrow([
      n('Heading', { text: t('我的账号', 'My account'), level: 1 }),
      n('Text', { text: '{{user.email}}' }, null, { style: { base: muted } }),
      n('Link', { text: t('管理：导入一本书 ›', 'Admin: import a book ›'), to: '/manage' }, null, { when: expr("user && contains(user.roles, 'admin')") }),
      n('Heading', { text: t('名字', 'Name'), level: 3 }),
      accountForm('profile', ['name'], t('保存', 'Save'), [{ action: 'toast', text: t('已保存', 'Saved'), kind: 'success' }], { values: { name: bind('user.name') } as any, reset: false }),
      n('Heading', { text: t('修改密码', 'Change the password'), level: 3 }),
      accountForm('password', ['old', 'password', 'password2'], t('修改', 'Change'), [{ action: 'toast', text: t('密码改好了', 'The password is changed'), kind: 'success' }]),
      n('Divider'),
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], { access: { login: true }, meta: { title: t('我的账号', 'My account') } });
};

const managePage = (): PageDoc => {
  start();
  return page('manage', '/manage', [
    section([
      n('Heading', { text: t('导入一本书', 'Import a book'), level: 1 }),
      n('Text', { text: t('把整本书的文字贴进来（txt），按"第X章"、"Chapter N"等标题自动分章，没有标题就按字数分。别的修改在后台：/admin › 网站 › 数据。', 'Paste the text of a whole book (txt): it is cut into chapters at their titles ("第X章", "Chapter N" …), or by length when it has none. Other changes: /admin › Site › Data.') }, null, { style: { base: muted } }),
      n('Form', { collection: 'book_import', flow: 'import_book' }, [
        n('Columns', { from: 'mobileAbove', gap: 16 }, [
          n('Column', null, [n('FormField', { field: 'title' }), n('FormField', { field: 'author' }), n('FormField', { field: 'slug' })]),
          n('Column', null, [n('FormField', { field: 'category' }), n('FormField', { field: 'access' }), n('FormField', { field: 'pattern' })]),
        ]),
        n('FormField', { field: 'intro', kind: 'lines', rows: 3 }),
        n('FormField', { field: 'text', kind: 'lines', rows: 12 }),
        n('FormSubmit', { text: t('导入', 'Import') }),
      ], { events: { success: [{ action: 'toast', text: expr("(lang == 'zh' ? '导入了 ' : 'Imported: ') + record.chapters + (lang == 'zh' ? ' 章' : ' ' + plural(record.chapters, 'chapter'))"), kind: 'success' }, { action: 'go', to: '/b/{{record.slug}}' }] } }),
      n('Heading', { text: t('最近导入的', 'Imported lately'), level: 3 }),
      n('List', { items: bind('imports'), gap: 0, pager: false }, null, {
        slots: { item: [n('Link', { text: expr("item.title + ' · ' + item.chapters + (lang == 'zh' ? ' 章' : ' ' + plural(item.chapters, 'chapter'))"), to: '/b/{{item.slug}}' }, null, { style: { base: { paddingVertical: 8 } } })] },
      }),
    ]),
  ], { access: { roles: ['admin'] }, meta: { title: t('导入一本书', 'Import a book') }, data: { imports: { from: 'flow', flow: 'recent_imports' } } });
};

const recentImports: FlowDef = {
  name: 'recent_imports',
  label: t('最近导入的书', 'Books imported lately'),
  trigger: { type: 'manual' },
  access: { roles: ['admin'] },
  steps: [
    { id: 'list', type: 'record.list', opts: { collection: 'book_import', sort: ['-created_at'], limit: 10 } },
    { id: 'answer', type: 'respond', opts: { value: { $bind: 'steps.list' } } },
  ],
};

const forbidden = (): PageDoc => {
  start();
  return page('403', '/403', [
    narrow([
      n('Heading', { text: expr("user ? (lang == 'zh' ? '没有权限' : 'Not for you') : (lang == 'zh' ? '请先登录' : 'Sign in first')"), level: 1 }),
      n('Text', { text: t('这个页面要登录（或者要管理员）才能看。', 'This page needs an account (or an admin).') }, null, { style: { base: muted } }),
      n('Button', { text: t('登录', 'Sign in'), icon: '' }, null, { when: expr('!user'), events: go('/login?next={{path}}') }),
    ], '403'),
  ], { meta: { title: t('请先登录', 'Sign in first') } });
};

/** a member's notices (new chapters of their books, replies to their reviews) */
const noticesPage = (): PageDoc => {
  start();
  return page('notices', '/notices', [narrow([n('Heading', { text: t('通知', 'Notices'), level: 1 }), n('NoticeList', { anchor: 'notices' })], 'Notices')], { access: { login: true }, meta: { title: t('通知', 'Notices') } });
};

const notFound = (): PageDoc => {
  start();
  return page('404', '/404', [
    narrow([
      n('Heading', { text: t('没有这个页面', 'No such page'), level: 1 }),
      n('Link', { text: t('回首页 ›', 'Home ›'), to: '/' }),
    ], '404'),
  ], { meta: { title: t('没有这个页面', 'Not found') } });
};

// ---- the books of api/resources/books

interface BookFile {
  id: number;
  file: string;
  slug: string;
  title: string;
  author: string;
  category: number;
  status: 'ongoing' | 'finished';
  access: 'public' | 'members';
  featured: boolean;
  hits: number;
  intro: string;
  /** the titles of its chapters, when they are not "第X章" or "Chapter N" */
  pattern?: string;
}
const BOOKS: BookFile[] = [
  {
    id: 1, file: 'a-q.txt', slug: 'a-q', title: '阿Q正传', author: '鲁迅', category: 1, status: 'finished', access: 'public', featured: true, hits: 1280,
    intro: '鲁迅的中篇小说，一九二一年发表。未庄的雇工阿Q，受了欺侮就用"精神胜利法"安慰自己，最后糊里糊涂地被当作强盗枪毙。',
  },
  {
    id: 2, file: 'alice.txt', slug: 'alice', title: "Alice's Adventures in Wonderland", author: 'Lewis Carroll', category: 2, status: 'ongoing', access: 'public', featured: true, hits: 860,
    intro: 'Alice follows a White Rabbit down a hole into a world where nothing is as it seems. (Its first four chapters here.)',
  },
  {
    id: 3, file: 'aesop.txt', slug: 'aesop', title: "Aesop's Fables", author: 'Aesop', category: 3, status: 'ongoing', access: 'members', featured: true, hits: 240,
    intro: 'Short stories of animals, each with its moral.', pattern: '^The [A-Z][A-Za-z ,’\'-]{2,60}$',
  },
];
const CATEGORIES = [
  { id: 1, name: t('小说', 'Fiction'), slug: 'fiction', sort: 1 },
  { id: 2, name: t('童话', 'Fairy tales'), slug: 'fairy-tales', sort: 2 },
  { id: 3, name: t('寓言', 'Fables'), slug: 'fables', sort: 3 },
  { id: 4, name: t('散文', 'Essays'), slug: 'essays', sort: 4 },
  { id: 5, name: t('诗歌', 'Poetry'), slug: 'poetry', sort: 5 },
];

/** the books of api/resources/books in chapters (their numbers: the rollups of the book; the words: computed) */
const bookRecords = async (dir: string) => {
  const bookRows: { [k: string]: unknown }[] = [];
  const chapterRows: { [k: string]: unknown }[] = [];
  let chapterId = 1;
  for (const b of BOOKS) {
    let text = '';
    try {
      text = await fs.readFile(path.join(dir, b.file), 'utf8');
    } catch (e: any) {
      console.error(`${b.file}: ${e?.message || e}`);
      continue;
    }
    const { file, pattern, ...rest } = b;
    bookRows.push({ ...rest, state: 'published' });
    splitSections(text, pattern).forEach((c, i) => chapterRows.push({ id: chapterId++, book: b.id, n: i + 1, title: c.title, vol: c.vol, body: c.body }));
  }
  return { book: bookRows, chapter: chapterRows };
};

/** booksDir: the texts of the books (the app's data/resources/books; a test: api/resources/books) */
export const bookSite = async (booksDir?: string): Promise<CmsBundle> => {
  const pages = [header(), footer(), frame(), home(), categories(), categoryPage(), search(), bookPage(), chapterPage(), shelfPage(), loginPage(), registerPage(), forgotPage(), resetPage(), accountPage(), managePage(), noticesPage(), forbidden(), notFound()];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [category, book, chapter, shelf, bookImport, ad],
    records: {
      category: CATEGORIES,
      ...(await bookRecords(booksDir ?? path.join(apiCache.getAppData().dataPath, 'resources', 'books'))),
      ad: [{ id: 1, title: 'sample', place: 'chapter', text: t('这里可以放广告或者公告：后台 › 网站 › 数据 › 广告。', 'An ad or a notice may go here: /admin › Site › Data › Ads.'), link: '', on: true, sort: 0 }],
    },
    flows: [shelfAdd, shelfRemove, newChapter, importBook, bookmark, recentImports],
    // everything of the template in one package (Site › Packages): released to the live site as a whole
    packages: [{ name: 'book', label: 'Reading site', version: '1.0.0', records: ['category', 'ad'], site: true }],
  };
};
