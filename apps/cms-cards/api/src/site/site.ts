// The gallery that a new installation starts with (CmsApi seedBundle): groups of cards, each with its layout, its card,
// its background and a decorative line under its title, chosen in a record (Manage › Groups or /admin › Data) and not
// in code. Everything here is changed in the designer afterwards (/admin › Site); this file is only the start.
//
// Collections: group (title, layout, card, backgrounds, line, order) and item (the fields the starter cards read:
// title, subtitle, image, price, rating, views …, and the group it is in).
// Cards: the starter cards of lupine.cms (card-tile, card-poster …) and one of the gallery (card-cover).
// Pages: home (every group that is on, as its record says), /cards (every card with the same items), /swatches (the
// backgrounds and the decorative lines), sign in and up, the account; Manage › Groups and Items for admins.
// Palettes: warm, forest and mono change the colors and some backgrounds of the whole site (a Choice in the header
// keeps the visitor's choice in local.palette).

import { promises as fs } from 'fs';
import path from 'path';
import type { CmsBundle, CollectionDef } from 'lupine.cms/api';
import type { ActionDef, CmsNode, PageDoc, SiteInfo, Value } from 'lupine.cms';
import { below, cardDocs, crudFlows, doc, from, go, managePages, n, start, STARTER_CARDS, t } from 'lupine.cms/templates';

const bind = (p: string): Value => ({ $bind: p });
const expr = (e: string): Value => ({ $expr: e });
const container = { maxWidth: 1180, width: '100%', alignSelf: 'center', paddingHorizontal: 16 };
const muted = { color: '$textSecondary' };

// ---- the site: its colors, its own backgrounds, the palettes

const site: SiteInfo = {
  langs: ['zh', 'en'],
  langNames: { zh: '中文', en: 'English' },
  name: t('卡片广场', 'Card Gallery'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#7c3aed', dark: '#a78bfa' },
    primary: { light: '#7c3aed', dark: '#a78bfa' },
    onPrimary: { light: '#ffffff', dark: '#1b1b1d' },
  },
  swatches: {
    hero: { label: t('首页横幅', 'The banner of the home page'), light: 'linear-gradient(135deg, #7c3aed 0%, #db2777 55%, #f59e0b 100%)', dark: 'linear-gradient(135deg, #4c1d95 0%, #831843 60%, #78350f 100%)', text: '#ffffff' },
    band: { label: t('分组底色', 'A group on a color'), light: '#f5f3ff', dark: '#1e1b2e', text: '#1e1b4b', textDark: '#ede9fe' },
  },
  palettes: {
    warm: {
      label: t('暖色', 'Warm'),
      colors: { brand: { light: '#ea580c', dark: '#fb923c' }, primary: { light: '#ea580c', dark: '#fb923c' } },
      swatches: {
        hero: { light: 'linear-gradient(135deg, #f97316 0%, #ef4444 60%, #be123c 100%)', dark: 'linear-gradient(135deg, #7c2d12 0%, #7f1d1d 100%)', text: '#ffffff' },
        band: { light: '#fff7ed', dark: '#2a1a10', text: '#7c2d12', textDark: '#ffedd5' },
      },
    },
    forest: {
      label: t('森林', 'Forest'),
      colors: { brand: { light: '#15803d', dark: '#4ade80' }, primary: { light: '#15803d', dark: '#4ade80' } },
      swatches: {
        hero: { light: 'linear-gradient(135deg, #065f46 0%, #15803d 50%, #84cc16 100%)', dark: 'linear-gradient(135deg, #052e16 0%, #14532d 100%)', text: '#ffffff' },
        band: { light: '#f0fdf4', dark: '#0f1f15', text: '#14532d', textDark: '#dcfce7' },
      },
    },
    mono: {
      label: t('黑白', 'Mono'),
      colors: { brand: { light: '#18181b', dark: '#fafafa' }, primary: { light: '#18181b', dark: '#e4e4e7' }, onPrimary: { light: '#ffffff', dark: '#18181b' } },
      swatches: {
        hero: { light: 'linear-gradient(135deg, #18181b 0%, #52525b 100%)', dark: 'linear-gradient(135deg, #27272a 0%, #3f3f46 100%)', text: '#fafafa' },
        band: { light: '#f4f4f5', dark: '#18181b', text: '#18181b', textDark: '#f4f4f5' },
      },
    },
  },
};

// ---- collections

const LAYOUTS: [string, string, string][] = [
  ['grid', '网格', 'Grid'], ['wide', '上下排列', 'One under another'], ['list', '列表', 'A list'], ['rank', '排行榜', 'A ranking'],
  ['scroll', '横向滚动', 'A row that scrolls'], ['scroll2', '两行滚动', 'Two rows that scroll'], ['scroll3', '三个一组', 'Lists of three'],
  ['feature', '大图滚动', 'Big ones that scroll'], ['bento', '一大几小', 'One big, then smaller'], ['columns', '分栏', 'Columns'],
  ['icons', '图标', 'Icons'], ['iconGrid', '金刚区（分页）', 'Five a row, in pages'], ['chips', '标签', 'Chips'],
];
const LINES: [string, string, string][] = [
  ['none', '无', 'None'], ['solid', '实线', 'Solid'], ['gradient', '渐变', 'Gradient'], ['fade', '两端淡出', 'Fading out'], ['glow', '发光', 'Glowing'],
  ['neon', '霓虹', 'Neon'], ['laser', '激光', 'Laser'], ['shine', '闪光', 'Shine'], ['wave', '流动条纹', 'Moving stripes'], ['bands', '流动色带', 'Moving bands'],
  ['dots', '圆点', 'Dots'], ['dashes', '虚线', 'Dashes'],
];
const options = (list: [string, string, string][]) => list.map(([value, zh, en]) => ({ value, label: t(zh, en) }));
const PUBLIC = { list: [{ roles: ['public'] }], get: [{ roles: ['public'] }] };

const group: CollectionDef = {
  name: 'group',
  label: t('分组', 'Groups'),
  titleField: 'title',
  sort: ['sort', 'id'],
  fields: [
    { name: 'title', type: 'i18n', label: t('标题', 'Title'), required: true, max: 40 },
    { name: 'subtitle', type: 'i18n', label: t('说明', 'A line under it'), max: 80 },
    { name: 'layout', type: 'select', label: t('排列', 'Layout'), options: options(LAYOUTS), default: 'grid', required: true },
    { name: 'card', type: 'card', label: t('卡片', 'Card'), required: true },
    { name: 'swatch', type: 'swatch', label: t('分组背景', 'Background of the group') },
    { name: 'card_swatch', type: 'swatch', label: t('每张卡片的背景', 'Background of each card') },
    { name: 'line', type: 'select', label: t('标题下的线', 'The line under the title'), options: options(LINES), default: 'none' },
    { name: 'line_swatch', type: 'swatch', label: t('线的颜色', 'Colors of the line') },
    { name: 'max', type: 'int', label: t('最多几项（0：全部）', 'At most (0: all)'), default: 0, min: 0 },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
    { name: 'on', type: 'bool', label: t('显示', 'Shown'), default: true },
  ],
  access: PUBLIC,
};

const item: CollectionDef = {
  name: 'item',
  label: t('卡片内容', 'Items'),
  titleField: 'title',
  sort: ['sort', 'id'],
  fields: [
    { name: 'group', type: 'ref', ref: 'group', label: t('分组', 'Group'), required: true },
    { name: 'title', type: 'text', label: t('标题', 'Title'), required: true, max: 80 },
    { name: 'subtitle', type: 'text', label: t('副标题', 'Subtitle'), max: 80 },
    { name: 'image', type: 'image', label: t('图片', 'Picture') },
    { name: 'text', type: 'longtext', label: t('文字', 'Text'), max: 400 },
    { name: 'tag', type: 'text', label: t('标签', 'Tag'), max: 20 },
    { name: 'icon', type: 'text', label: t('图标（emoji）', 'Icon (an emoji)'), max: 8 },
    { name: 'price', type: 'number', label: t('价格', 'Price') },
    { name: 'old_price', type: 'number', label: t('原价', 'Price before') },
    { name: 'rating', type: 'number', label: t('评分（0–5）', 'Rating (0–5)'), min: 0, max: 5 },
    { name: 'views', type: 'int', label: t('浏览', 'Views') },
    { name: 'likes', type: 'int', label: t('喜欢', 'Likes') },
    { name: 'count', type: 'int', label: t('数量', 'A number') },
    { name: 'progress', type: 'int', label: t('进度（0–100）', 'Progress (0–100)'), min: 0, max: 100 },
    { name: 'date', type: 'date', label: t('日期', 'Date') },
    { name: 'level', type: 'text', label: t('级别', 'Level'), max: 20 },
    { name: 'duration', type: 'text', label: t('时长', 'Duration'), max: 20 },
    { name: 'place', type: 'text', label: t('地点', 'Place'), max: 40 },
    { name: 'link', type: 'text', label: t('点击去哪里', 'Where a press goes'), max: 200 },
    { name: 'swatch', type: 'swatch', label: t('自己的背景', 'Its own background') },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
  ],
  access: PUBLIC,
};

// ---- a card of the gallery: a picture with its title on it, a tag and the views (the card of the first group)

const cover = (): PageDoc => {
  start();
  const shade = 'linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.75) 100%)';
  return doc('card-cover', 'card', n('Box', null, [
    n('Image', { src: bind('item.image'), alt: bind('item.title'), ratio: 1.6, placeholder: bind('item.title') }),
    n('Box', null, [], { name: 'Shade', style: { base: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundImage: shade } } }),
    n('Box', null, [
      n('Text', { text: bind('item.tag') }, null, { when: expr('!!item.tag'), style: { base: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '700', color: '#fff', backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 } } }),
      n('Text', { text: bind('item.title'), lines: 2 }, null, { style: { base: { color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 26 } } }),
      n('Text', { text: "{{ item.subtitle }}{{ item.views != null ? ' · 👁 ' + short(item.views) : '' }}", lines: 1 }, null, { style: { base: { color: 'rgba(255,255,255,0.82)', fontSize: 13 } } }),
    ], { name: 'On it', style: { base: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, gap: 6 } } }),
  ], {
    events: { press: [{ action: 'go', to: '{{ item.link }}', if: '{{ item.link }}' }] },
    style: { base: { borderRadius: 16, overflow: 'hidden' } },
  }), { meta: { title: t('封面', 'Cover') }, sample: { collection: 'item' } });
};

// ---- header, footer, frame

const MENU: [string, string, string][] = [
  ['/', '首页', 'Home'],
  ['/cards', '全部卡片', 'All cards'],
  ['/swatches', '背景和线条', 'Backgrounds and lines'],
];
const menuLinks = (size = 15) => MENU.map(([to, zh, en]) => n('Link', { text: t(zh, en), to }, null, { style: { base: { fontSize: size, color: '$text' } } }));
const ADMIN = expr("user && contains(user.roles, 'admin')");

/** the palette of the visitor (local.palette, kept on the device): the whole site changes with it */
const paletteChoice = () =>
  n('Choice', {
    name: 'local.palette', kind: 'chips', anchor: 'palette',
    options: [
      { value: 'default', label: t('紫', 'Violet') },
      { value: 'warm', label: t('暖', 'Warm') },
      { value: 'forest', label: t('森林', 'Forest') },
      { value: 'mono', label: t('黑白', 'Mono') },
    ],
  }, null, { name: 'Palette' });

const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '▦ 卡片广场' : '▦ Card Gallery'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
      n('Row', null, menuLinks(), { visible: from('tabletAbove'), style: { base: { gap: 20, flexWrap: 'nowrap', marginLeft: 12 } } }),
      n('Spacer', { fill: true }),
      n('Box', null, [paletteChoice()], { visible: from('mobileAbove') }),
      n('Link', { text: t('管理', 'Manage'), to: '/manage/groups' }, null, { name: 'Manage', when: ADMIN, style: { base: { fontSize: 14 } } }),
      n('Link', { text: '{{user.name}}', to: '/account' }, null, { name: 'Account', when: expr('user'), style: { base: { fontSize: 14 } } }),
      n('Link', { text: t('登录', 'Sign in'), to: '/login' }, null, { name: 'Sign in', when: expr('!user'), style: { base: { fontSize: 14 } } }),
      n('Button', { text: t('English', '中文'), kind: 'ghost', size: 'small', anchor: 'lang' }, null, { events: { press: [{ action: 'lang', lang: { $expr: "lang == 'zh' ? 'en' : 'zh'" } }] } }),
    ], { style: { base: { ...container, height: 56, flexDirection: 'row', alignItems: 'center', gap: 12 } } }),
    n('Row', null, menuLinks(14), { visible: below('tabletAbove'), style: { base: { gap: 22, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'nowrap' } } }),
    n('Box', null, [paletteChoice()], { visible: below('mobileAbove'), style: { base: { paddingHorizontal: 16, paddingBottom: 8 } } }),
  ], { style: { base: { backgroundColor: '$header', borderBottomWidth: 1, borderBottomColor: '$separator' } } }));
};

const footer = (): PageDoc => {
  start();
  return doc('footer', 'global', n('Section', { width: 'contained', maxWidth: 1180 }, [
    n('Deco', { kind: 'laser', swatch: 'aurora', height: 2, length: '60%' }, null, { style: { base: { alignSelf: 'center' } } }),
    n('Text', { text: t('每个分组的排列、卡片和背景都是它记录里的值：在“管理 › 分组”里改。', 'The layout, the card and the background of each group are values of its record: change them in Manage › Groups.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
    n('Text', { text: t('用 lupine.cms 做的。', 'Made with lupine.cms.') }, null, { style: { base: { fontSize: 12, color: '$textTertiary', textAlign: 'center' } } }),
  ], { style: { base: { gap: 8, paddingVertical: 24, marginTop: 24, backgroundColor: '$bgSecondary' } } }));
};

const frame = (): PageDoc => {
  start();
  return doc('site', 'frame', n('Page', null, [n('Slot'), { id: 'foot', type: '$ref', ref: 'footer' }], {
    slots: { top: [{ id: 'head', type: '$ref', ref: 'header' }] },
  }));
};

// ---- pieces of pages

const section = (children: CmsNode[], name?: string) =>
  n('Section', { width: 'contained', maxWidth: 1180 }, children, { name, style: { base: { gap: 18, paddingVertical: 20 } } });
const page = (id: string, path: string, children: CmsNode[], extra: Partial<PageDoc> = {}) => doc(id, 'page', n('Page', null, children), { path, ...extra });

/** a title, the line under it (its kind and colors from the data), what is under it */
const titled = (title: Value, subtitle: { text: Value; when: Value }, line: { kind: Value; swatch: Value; when?: Value }, anchor?: string) =>
  n('Box', null, [
    n('Heading', { text: title, level: 3, ...(anchor ? { anchor } : {}) }),
    n('Text', { text: subtitle.text }, null, { when: subtitle.when, style: { base: { ...muted, fontSize: 14 } } }),
    n('Deco', { kind: line.kind, swatch: line.swatch, height: 3, length: 72 }, null, { ...(line.when ? { when: line.when } : {}), style: { base: { marginTop: 4 } } }),
  ], { name: 'Title', style: { base: { gap: 4 } } });

// ---- pages
// (/cards shows the items of Today and Things to buy: they have pictures, prices, ratings, tags, views)

/** every group that is on, in its order: its items as its record says (layout, card, backgrounds, line) */
const home = (): PageDoc => {
  start();
  const groupBox = n('Box', null, [
    titled(expr('tr(group.title)'), { text: expr('tr(group.subtitle)'), when: expr('!!group.subtitle') }, { kind: '{{ group.line }}', swatch: '{{ group.line_swatch }}', when: expr("group.line && group.line != 'none'") }, 'group-{{group.id}}'),
    n('List', {
      items: expr("where(items.items, 'group', group.id)"), layout: '{{ group.layout }}', card: '{{ group.card }}', cardSwatch: '{{ group.card_swatch }}',
      max: expr('group.max || 0'), gap: 14, pager: 'none', cols: 2, colsMobileAbove: 3, colsTabletAbove: 4,
    }, null, { name: 'Items' }),
  ], {
    name: 'Group',
    style: { base: { swatch: '{{ group.swatch }}', gap: 14, padding: '{{ group.swatch ? 18 : 0 }}', borderRadius: 20 } },
  });
  return page('home', '/', [
    section([
      n('Box', null, [
        n('Heading', { text: t('几十种卡片，一个列表块', 'Dozens of cards, one List block'), level: 1, anchor: 'hero' }, null, { style: { base: { fontSize: 30, lineHeight: 38 } } }),
        n('Text', { text: t('下面每个分组都是“分组”集合里的一条记录：它的排列、卡片、背景和标题下的线都是记录的值，不用改页面。右上角换一套配色，整个网站跟着变。', 'Each group below is a record of the collection Groups: its layout, its card, its backgrounds and the line under its title are values of the record, not of the page. Choose another palette at the top: the whole site changes.') }, null, { style: { base: { fontSize: 15, lineHeight: 22 } } }),
        n('Deco', { kind: 'shine', swatch: 'gold', height: 3, length: 120 }),
        n('Row', null, [
          n('Button', { text: t('全部卡片', 'All cards'), anchor: 'see-cards' }, null, { events: go('/cards') }),
          n('Button', { text: t('背景和线条', 'Backgrounds and lines'), kind: 'secondary' }, null, { events: go('/swatches') }),
        ], { style: { base: { gap: 10 } } }),
      ], { name: 'Hero', style: { base: { swatch: 'hero', gap: 12, padding: 28, borderRadius: 24 } } }),
      n('List', { items: bind('groups'), as: 'group', layout: 'wide', gap: 34, pager: 'none' }, null, { name: 'Groups', slots: { item: [groupBox] } }),
    ]),
  ], {
    meta: { title: t('卡片广场', 'Card Gallery'), description: t('分组、排列、卡片和背景都在后台选', 'Groups, layouts, cards and backgrounds chosen in the admin') },
    data: {
      groups: { from: 'collection', collection: 'group', filter: { on: true }, sort: ['sort', 'id'], limit: 50 },
      items: { from: 'collection', collection: 'item', sort: ['sort', 'id'], limit: 500 },
    },
  });
};

/** every card: its name, the layouts it suits, the same items in it */
const cardsPage = (): PageDoc => {
  start();
  const all = [{ id: 'card-cover', label: t('封面（本应用的卡片）', 'Cover (a card of this app)'), layout: 'feature' }, ...STARTER_CARDS.map((c) => ({ id: `card-${c.id}`, label: c.label, layout: c.layouts[0] }))];
  return page('cards', '/cards', [
    section([
      n('Heading', { text: t('全部卡片', 'All cards'), level: 1 }),
      n('Text', { text: t('同样的内容，放进每一张卡片（设计器：网站 › 页面 › 卡片）。卡片名下面是它最适合的排列。', 'The same items in each card (the designer: Site › Pages › Cards), each in the layout that suits it best.') }, null, { style: { base: muted } }),
      n('List', { items: all as unknown as Value, as: 'c', layout: 'wide', gap: 30, pager: 'none' }, null, {
        name: 'Cards',
        slots: {
          item: [n('Box', null, [
            n('Row', null, [
              n('Heading', { text: expr('tr(c.label)'), level: 4, anchor: 'card-{{c.id}}' }),
              n('Text', { text: '{{ c.id }} · {{ c.layout }}' }, null, { style: { base: { fontSize: 12, color: '$textTertiary' } } }),
            ], { style: { base: { gap: 10, alignItems: 'baseline' } } }),
            n('List', { items: expr("filter(items.items, 'group == 1 || group == 8')"), layout: '{{ c.layout }}', card: '{{ c.id }}', max: 6, gap: 12, pager: 'none', cols: 2, colsMobileAbove: 3, colsTabletAbove: 4 }),
          ], { name: 'Card', style: { base: { gap: 10 } } })],
        },
      }),
    ]),
  ], {
    meta: { title: t('全部卡片', 'All cards') },
    data: { items: { from: 'collection', collection: 'item', sort: ['sort', 'id'], limit: 500 } },
  });
};

/** every background (built in and the site's) with its texts, and every kind of line */
const SWATCH_NAMES = ['hero', 'band', 'primary', 'primarySoft', 'muted', 'elevated', 'success', 'info', 'warning', 'error', 'ink', 'sunset', 'ocean', 'forest', 'grape', 'peach', 'mint', 'sky', 'rose', 'gold', 'night', 'aurora', 'candy', 'lava', 'ice', 'sand', 'slate', 'neon'];
const swatchesPage = (): PageDoc => {
  start();
  const swatchBox = n('Box', null, [
    n('Text', { text: '{{ item }}' }, null, { style: { base: { fontSize: 16, fontWeight: '700' } } }),
    n('Text', { text: t('次要文字', 'Secondary text') }, null, { style: { base: { fontSize: 13, color: '$textSecondary' } } }),
    n('Box', null, [], { style: { base: { height: 1, backgroundColor: '$separator' } } }),
    n('Text', { text: t('更淡的文字', 'Fainter text') }, null, { style: { base: { fontSize: 12, color: '$textTertiary' } } }),
  ], { name: 'Swatch', style: { base: { swatch: '{{ item }}', gap: 6, padding: 14, borderRadius: 14, minHeight: 104 } } });
  const lineBox = n('Box', null, [
    n('Text', { text: '{{ item }}' }, null, { style: { base: { fontSize: 13, color: '$textSecondary' } } }),
    n('Deco', { kind: '{{ item }}', swatch: 'aurora', height: 4 }),
  ], { name: 'Line', style: { base: { gap: 8, paddingVertical: 6 } } });
  return page('swatches', '/swatches', [
    section([
      n('Heading', { text: t('背景', 'Backgrounds'), level: 1 }),
      n('Text', { text: t('一个背景（色板）带着它上面的文字颜色：放在框的样式里（样式 › 背景 › 色板），里面的文字、分隔线自动用合适的颜色。hero 和 band 是本网站自己的，跟着配色方案变。', 'A background (a swatch) brings the colors of the texts on it: set it on a box (Style › Background › Swatch) and the texts and lines inside take fitting colors. hero and band are the site\'s own: they change with the palette.') }, null, { style: { base: muted } }),
      n('List', { items: SWATCH_NAMES as unknown as Value, layout: 'grid', gap: 12, pager: 'none', cols: 2, colsMobileAbove: 4, colsTabletAbove: 6 }, null, { name: 'Swatches', slots: { item: [swatchBox] } }),
      n('Heading', { text: t('装饰线', 'Decorative lines'), level: 2 }),
      n('List', { items: LINES.slice(1).map(([v]) => v) as unknown as Value, layout: 'grid', gap: 16, pager: 'none', cols: 1, colsMobileAbove: 2, colsTabletAbove: 3 }, null, { name: 'Lines', slots: { item: [lineBox] } }),
    ]),
  ], { meta: { title: t('背景和线条', 'Backgrounds and lines') } });
};

// ---- the account of a member (admins sign in here too: Manage)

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
      n('Text', { text: '{{user.email}}' }, null, { style: { base: muted } }),
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], { access: { login: true }, meta: { title: t('我的账号', 'My account') } });
};

const notFound = (): PageDoc => {
  start();
  return page('404', '/404', [narrow([n('Heading', { text: t('没有这个页面', 'No such page'), level: 2 }), n('Link', { text: t('回首页', 'Home'), to: '/' })], 'Not found')], { meta: { title: t('没有这个页面', 'No such page') } });
};

// ---- the groups and their items

const pic = (i: number) => `/api/cms/media/2026-12/demo-${String(((i - 1) % 20) + 1).padStart(2, '0')}.jpg`;
type G = [title: [string, string], sub: [string, string] | null, layout: string, card: string, o?: { swatch?: string; cardSwatch?: string; line?: string; lineSwatch?: string; max?: number }];
const GROUPS: G[] = [
  [['今日推荐', 'Today'], ['大图横向滚动，图上有字', 'Big pictures that scroll, with their titles on them'], 'feature', 'card-cover', { line: 'laser', lineSwatch: 'aurora' }],
  [['新上架', 'New'], ['海报卡片，一行滚动', 'Posters in a row that scrolls'], 'scroll', 'card-poster', { line: 'gradient', lineSwatch: 'sunset' }],
  [['排行榜', 'Top ten'], ['前三名用奖牌的颜色', 'The first three in the colors of medals'], 'rank', 'card-line', { line: 'neon', lineSwatch: 'neon', max: 10 }],
  [['精选专题', 'Collections'], ['一大几小，放在深色背景上', 'One big then smaller, on a dark background'], 'bento', 'card-overlay', { swatch: 'night', line: 'glow', lineSwatch: 'candy' }],
  [['分类', 'Categories'], null, 'icons', 'card-icon', { line: 'dots', lineSwatch: 'ocean' }],
  [['热门标签', 'Popular tags'], null, 'chips', 'card-chip', {}],
  [['课程', 'Lessons'], ['三个一组，左右滑动', 'In threes that scroll'], 'scroll3', 'card-line-detail', { line: 'wave', lineSwatch: 'forest' }],
  [['好物', 'Things to buy'], ['商品卡片，按宽度分列', 'Products in columns by the width'], 'grid', 'card-product', { line: 'shine', lineSwatch: 'gold', max: 8 }],
  [['数字', 'Numbers'], ['每张卡片用自己的背景', 'Each card on its own background'], 'scroll', 'card-color', { swatch: 'band', line: 'bands', lineSwatch: 'grape' }],
  [['资讯', 'News'], ['列表，右边是图', 'A list with a picture on the right'], 'list', 'card-news-thumb', { line: 'fade', lineSwatch: 'sky', max: 5 }],
  [['方案', 'Plans'], null, 'grid', 'card-plan', { cardSwatch: 'elevated', line: 'solid', lineSwatch: 'primary', max: 3 }],
  [['音乐', 'Music'], ['两行一起滚动', 'Two rows that scroll together'], 'scroll2', 'card-music', { line: 'dashes', lineSwatch: 'rose' }],
  [['活动', 'Events'], null, 'wide', 'card-event', { cardSwatch: 'muted', line: 'gradient', lineSwatch: 'ocean', max: 3 }],
  [['人物', 'People'], null, 'scroll', 'card-profile', { line: 'fade', lineSwatch: 'peach' }],
  [['引言', 'Quotes'], null, 'columns', 'card-quote', { cardSwatch: 'primarySoft', line: 'glow', lineSwatch: 'mint' }],
  [['创作者', 'Creators'], ['圆形头像，外面一圈彩环', 'Round pictures in a colored ring'], 'icons', 'card-circle', { line: 'gradient', lineSwatch: 'candy' }],
  [['频道', 'Channels'], ['一行五个，每页十个，左右滑动', 'Five a row, pages of ten that slide'], 'iconGrid', 'card-icon', { cardSwatch: 'elevated', line: 'dots', lineSwatch: 'sunset' }],
  [['主题', 'Themes'], ['彩色方块，按位置换颜色', 'Color tiles, a color by the place'], 'grid', 'card-color-tile', { line: 'shine', lineSwatch: 'aurora', max: 8 }],
  [['继续学习', 'Go on'], ['上次学到哪里；浅色和深色主题各用一种背景', 'Where you stopped; a background for each theme'], 'scroll3', 'card-continue', { swatch: 'mint/night', line: 'wave', lineSwatch: 'ocean' }],
];
const groupRecords = GROUPS.map(([title, sub, layout, card, o = {}], i) => ({
  id: i + 1, title: t(...title), ...(sub ? { subtitle: t(...sub) } : {}), layout, card, swatch: o.swatch || null, card_swatch: o.cardSwatch || null,
  line: o.line || 'none', line_swatch: o.lineSwatch || null, max: o.max || 0, sort: (i + 1) * 10, on: true,
}));

const WORDS = ['晨光', '海风', '山谷', '星河', '雨巷', '远方', '花园', '旧城', '极光', '夏夜', '雪原', '溪流', '灯塔', '森林', '云端', '沙丘', '湖畔', '月台', '火车', '书店'];
const SUBS = ['林小满', '周一', 'Ann Lee', '陈默', 'Mia', '王清', 'Leo', '苏苏'];
const TAGS = ['新', '热门', '精选', '限时', '独家', '推荐'];
const ICONS = ['🎻', '📷', '🎨', '🍜', '✈️', '📚', '🎧', '⚽️', '🌿', '🧩', '🎬', '☕️'];
const SWATCHES = ['sunset', 'ocean', 'forest', 'grape', 'peach', 'mint', 'sky', 'rose', 'gold', 'aurora', 'candy', 'lava'];
const LEVELS = ['入门', '进阶', '高级'];
const PLACES = ['杭州 · 西湖', '成都 · 宽窄巷子', '厦门 · 鼓浪屿', '大理 · 洱海', '青岛 · 八大关', '苏州 · 平江路'];
const PLAN_NAMES = ['基础版', '专业版', '团队版'];
const QUOTES = ['把一件小事做好，就是了不起的事。', '路是走出来的，不是想出来的。', '慢一点，也是一种快。', '好的设计，是看不见的。', '今天的努力，是明天的底气。', '简单的事情重复做。'];
const NEWS = ['新版本发布：卡片可以在后台选择', '一个列表块，十二种排列', '配色方案：整个网站一键换色', '装饰线：激光、霓虹、流动条纹', '用数据决定页面的样子', '卡片里的数字：stars() 和 short()'];
const CATS = ['音乐', '摄影', '绘画', '美食', '旅行', '阅读', '播客', '运动', '植物', '游戏', '电影', '咖啡'];

/** a day k days before the day the gallery is made (the first ones of a group get NEW on their covers) */
const daysAgo = (k: number) => new Date(Date.now() - k * 86400000).toISOString().slice(0, 10);

const itemsOf = (g: number): { [k: string]: unknown }[] => {
  const out: { [k: string]: unknown }[] = [];
  const add = (k: number, x: { [k: string]: unknown }) => out.push({ group: g, sort: k * 10, ...x });
  const seed = g * 37;
  const base = (k: number) => ({
    title: `${WORDS[(seed + k) % WORDS.length]}${k % 3 === 0 ? '' : k % 3 === 1 ? '之歌' : '的故事'}`,
    subtitle: SUBS[(seed + k) % SUBS.length], image: pic(seed + k), views: ((seed * 131 + k * 977) % 90000) + 120, likes: ((seed * 17 + k * 211) % 9000) + 3,
    date: daysAgo(k % 17), rating: Math.round((3.2 + ((k * 7 + g) % 18) / 10) * 10) / 10,
  });
  switch (g) {
    case 5: CATS.forEach((c, k) => add(k, { title: c, icon: ICONS[k], count: 20 + k * 7 })); break;
    case 6: ['水彩', '城市漫步', '黑白', '手冲', '胶片', '露营', '独立音乐', '极简', '复古', '夜景'].forEach((c, k) => add(k, { title: `# ${c}`, count: 300 - k * 21 })); break;
    case 7: for (let k = 0; k < 9; k++) add(k, { ...base(k), title: `第 ${k + 1} 课：${WORDS[k + 3]}`, level: LEVELS[k % 3], duration: `${12 + k * 3}:00`, progress: (k * 23) % 100 }); break;
    case 8: for (let k = 0; k < 8; k++) add(k, { ...base(k), title: `${WORDS[k + 5]}手作${['杯', '灯', '包', '本'][k % 4]}`, price: 39 + k * 20, old_price: k % 2 ? 69 + k * 20 : null, tag: k % 3 === 0 ? TAGS[k % TAGS.length] : null }); break;
    case 9: ['访问', '新会员', '订单', '收藏', '评论', '分享'].forEach((c, k) => add(k, { title: c, count: [128400, 3210, 875, 15600, 4302, 990][k], subtitle: ['本月', '本周', '今天', '全部', '本月', '今天'][k], swatch: SWATCHES[k * 2], icon: ICONS[k] })); break;
    case 10: NEWS.forEach((c, k) => add(k, { ...base(k), title: c, text: '用记录的值决定卡片、排列和背景，页面不用改。' })); break;
    case 11: PLAN_NAMES.forEach((c, k) => add(k, { title: c, price: [0, 49, 199][k], text: ['一个网站，基础卡片', '全部卡片和配色方案', '多人一起管理，更多空间'][k], subtitle: ['免费开始', '选这个', '联系我们'][k], tag: k === 1 ? '推荐' : null })); break;
    case 12: for (let k = 0; k < 10; k++) add(k, { ...base(k), title: `${WORDS[k + 8]}`, duration: `${3 + (k % 3)}:${String((k * 13) % 60).padStart(2, '0')}` }); break;
    case 13: for (let k = 0; k < 3; k++) add(k, { ...base(k), title: ['周末手冲课', '城市夜跑', '水彩写生'][k], place: PLACES[k], date: `2026-12-${20 + k * 3}`, price: [68, 0, 120][k] }); break;
    case 14: SUBS.forEach((s, k) => add(k, { title: s, subtitle: ['作者', '摄影师', '设计师', '编辑', '插画师', '音乐人', '旅行者', '读者'][k], image: pic(k + 3), count: 100 + k * 37 })); break;
    case 15: QUOTES.forEach((q, k) => add(k, { title: q, subtitle: SUBS[k] })); break;
    case 16: SUBS.forEach((s, k) => add(k, { title: s, image: k === 5 ? null : pic(k + 7) })); break;
    case 17: for (let k = 0; k < 15; k++) add(k, { title: [...CATS, '直播', '问答', '活动'][k], icon: [...ICONS, '📺', '💬', '🎉'][k] }); break;
    case 18: ['城市夜色', '山野徒步', '咖啡时光', '黑白摄影', '独立音乐', '手作生活', '旧物新生', '海边日落'].forEach((c, k) => add(k, { title: c, image: k % 3 === 2 ? null : pic(k + 11), icon: ICONS[k] })); break;
    case 19: for (let k = 0; k < 6; k++) add(k, { ...base(k), title: `第 ${k + 2} 课：${WORDS[k + 1]}`, progress: [72, 35, 90, 12, 55, 100][k] }); break;
    default: for (let k = 0; k < (g === 3 ? 10 : 8); k++) add(k, { ...base(k), tag: k < 2 ? TAGS[(g + k) % TAGS.length] : null, place: PLACES[k % PLACES.length] });
  }
  return out;
};
const itemRecords = GROUPS.flatMap((_, i) => itemsOf(i + 1)).map((x, i) => ({ id: i + 1, ...x }));

/** the pictures (api/resources/pics: made for the gallery) as media of the bundle */
const media = async (dir: string) => {
  try {
    const files = (await fs.readdir(dir)).filter((f) => /^demo-\d\d\.jpg$/.test(f)).sort();
    return Promise.all(files.map(async (f) => ({ name: `2026-12/${f}`, data: (await fs.readFile(path.join(dir, f))).toString('base64') })));
  } catch {
    return [];
  }
};

/** the site of a new installation; pics: the folder of the pictures (api/resources/pics, copied to data/resources/pics) */
export const cardsSite = async (pics?: string): Promise<CmsBundle> => {
  const manage = [
    ...managePages(group, { base: '/', id: 'groups', manageBase: '/manage/groups', menu: t('分组', 'Groups'), icon: 'layoutList' }),
    ...managePages(item, { base: '/cards', id: 'items', manageBase: '/manage/items', menu: t('卡片内容', 'Items'), icon: 'cards' }),
  ];
  const pages = [...cardDocs('item'), cover(), header(), footer(), frame(), home(), cardsPage(), swatchesPage(), loginPage(), registerPage(), accountPage(), notFound(), ...manage];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [group, item],
    records: { group: groupRecords, item: itemRecords },
    flows: [...crudFlows(group, 'groups'), ...crudFlows(item, 'items')],
    media: pics ? await media(pics) : [],
    packages: [{ name: 'cards', label: 'Card gallery', version: '1.0.0', records: ['group', 'item'], site: true }],
  };
};
