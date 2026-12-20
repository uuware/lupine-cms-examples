// The money book that a new installation starts with (CmsApi seedBundle): what a member spent and earned, by category
// and by month (charts), budgets for categories with what is left of them this month, recurring entries (the rent on
// the 1st: written by the server each month), their records as a CSV file, and new entries kept on the phone while it
// is offline (sent when it is back). Every part is a record, a page or a flow of the CMS: no code of its own.
//
// Who sees what: the categories are the site's (admins change them); everything else is a member's own: the rules of
// entry, budget and recurring are { created_by: '$USER' }, also for the CSV (the rule export).
//
// Flows: recur (every morning: the recurring entries of the day, for their members; a notice each), delete_entry,
// sample (a new member's examples: three months of entries, two budgets, the rent).
// Pages: home (this month, charts, the latest), add, entries (a month), an entry, budgets, recurring, notices; sign in
// and up, the account.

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
  name: t('小账本', 'Pocket Book'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#0f766e', dark: '#2dd4bf' },
    primary: { light: '#0f766e', dark: '#2dd4bf' },
    onPrimary: { light: '#ffffff', dark: '#042f2e' },
    spend: { light: '#dc2626', dark: '#f87171' },
    earn: { light: '#16a34a', dark: '#4ade80' },
  },
  swatches: {
    hero: { label: t('首页横幅', 'The banner of the home page'), light: 'linear-gradient(135deg, #0f766e 0%, #0891b2 60%, #4f46e5 100%)', dark: 'linear-gradient(135deg, #042f2e 0%, #164e63 60%, #312e81 100%)', text: '#ffffff' },
    pick: { label: t('选中', 'Chosen'), light: '$primary', text: '$onPrimary' },
  },
};

// ---- collections

const PUBLIC = [{ roles: ['public'] }];
const MINE = [{ roles: ['login'], filter: { created_by: '$USER' } }];
const KINDS = [{ value: 'out', label: t('支出', 'Spent') }, { value: 'in', label: t('收入', 'Earned') }];

const category: CollectionDef = {
  name: 'category',
  label: t('分类', 'Categories'),
  titleField: 'name',
  sort: ['sort', 'id'],
  fields: [
    { name: 'name', type: 'i18n', label: t('名称', 'Name'), required: true },
    { name: 'kind', type: 'select', label: t('类型', 'Kind'), options: KINDS, default: 'out', required: true },
    { name: 'icon', type: 'text', label: t('图标（表情）', 'Icon (an emoji)'), max: 8 },
    { name: 'color', type: 'text', label: t('颜色', 'Color'), max: 20 },
    { name: 'sort', type: 'number', label: t('排序', 'Order'), default: 0 },
  ],
  access: { list: PUBLIC, get: PUBLIC },
};

const entry: CollectionDef = {
  name: 'entry',
  label: t('账目', 'Entries'),
  titleField: 'note',
  sort: ['-date', '-id'],
  fields: [
    { name: 'kind', type: 'select', label: t('类型', 'Kind'), options: KINDS, default: 'out', required: true },
    { name: 'amount', type: 'number', label: t('金额', 'Amount'), required: true, min: 0.01, max: 100000000 },
    { name: 'category', type: 'ref', ref: 'category', label: t('分类', 'Category'), required: true, index: true },
    { name: 'date', type: 'date', label: t('日期', 'Date'), required: true, index: true },
    { name: 'note', type: 'text', label: t('备注', 'Note'), max: 100 },
    { name: 'recurring', type: 'ref', ref: 'recurring', label: t('来自定期', 'From a recurring one') },
  ],
  access: {
    list: MINE,
    get: MINE,
    create: [{ roles: ['login'], fields: ['kind', 'amount', 'category', 'date', 'note'] }],
    update: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['kind', 'amount', 'category', 'date', 'note'] }],
    export: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['date', 'kind', 'amount', 'category', 'note'] }],
  },
};

const budget: CollectionDef = {
  name: 'budget',
  label: t('预算', 'Budgets'),
  titleField: 'category',
  sort: ['id'],
  fields: [
    { name: 'category', type: 'ref', ref: 'category', label: t('分类', 'Category'), required: true },
    { name: 'amount', type: 'number', label: t('每月', 'A month'), required: true, min: 1 },
  ],
  access: {
    list: MINE,
    get: MINE,
    create: [{ roles: ['login'] }],
    update: [{ roles: ['login'], filter: { created_by: '$USER' } }],
    delete: MINE,
  },
};

const recurring: CollectionDef = {
  name: 'recurring',
  label: t('定期账目', 'Recurring entries'),
  titleField: 'note',
  sort: ['day', 'id'],
  fields: [
    { name: 'kind', type: 'select', label: t('类型', 'Kind'), options: KINDS, default: 'out', required: true },
    { name: 'amount', type: 'number', label: t('金额', 'Amount'), required: true, min: 0.01 },
    { name: 'category', type: 'ref', ref: 'category', label: t('分类', 'Category'), required: true },
    { name: 'day', type: 'number', label: t('每月几号', 'Day of the month'), required: true, min: 1, max: 28, default: 1 },
    { name: 'note', type: 'text', label: t('备注', 'Note'), required: true, max: 100 },
    { name: 'on', type: 'bool', label: t('启用', 'On'), default: true },
    { name: 'last', type: 'text', label: t('最近记到', 'Last written'), max: 7 },
  ],
  access: {
    list: MINE,
    get: MINE,
    create: [{ roles: ['login'], fields: ['kind', 'amount', 'category', 'day', 'note', 'on'] }],
    update: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['kind', 'amount', 'category', 'day', 'note', 'on'] }],
    delete: MINE,
  },
};

// ---- flows

const MONTH = "{{ date(today(), 'YYYY-MM') }}";
const DAY = "{{ number(date(today(), 'DD')) }}";

/** every morning: the recurring entries due this month (their day has come, not written yet), each for its member */
const recur: FlowDef = {
  name: 'recur',
  label: t('写定期账目', 'Write the recurring entries'),
  trigger: { type: 'schedule', at: '06:00' },
  steps: [
    { id: 'due', type: 'record.list', opts: { collection: 'recurring', limit: 1000, filter: { on: true, day: { _lte: DAY }, last: { _neq: MONTH } } } },
    {
      id: 'each', type: 'loop', opts: { list: '{{steps.due}}' },
      steps: [
        {
          id: 'write', type: 'record.create',
          opts: {
            collection: 'entry', owner: '{{item.created_by}}',
            data: { kind: '{{item.kind}}', amount: bind('item.amount'), category: '{{item.category}}', date: '{{ today() }}', note: '{{item.note}}', recurring: '{{item.id}}' },
          },
        },
        { id: 'mark', type: 'record.update', opts: { collection: 'recurring', id: '{{item.id}}', data: { last: MONTH } } },
        { id: 'tell', type: 'notify', opts: { to: '{{item.created_by}}', title: t("记好了：{{item.note}} {{ money(item.amount, '¥') }}", "Written: {{item.note}} {{ money(item.amount, '¥') }}"), link: '/entries/{{steps.write.id}}', me: true } },
      ],
    },
    { id: 'answer', type: 'respond', opts: { value: { count: expr('len(steps.due)') } } },
  ],
};

/** deleting an entry: one's own */
const deleteEntry: FlowDef = {
  name: 'delete_entry',
  label: t('删除账目', 'Delete an entry'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'id' }],
  steps: [
    { id: 'e', type: 'record.get', opts: { collection: 'entry', id: '{{input.id}}' } },
    { id: 'mine', type: 'check.rule', opts: { field: 'id', cond: expr('!!steps.e && steps.e.created_by == user.id'), message: t('没有这条账目', 'No such entry') } },
    { id: 'gone', type: 'record.delete', opts: { collection: 'entry', id: '{{input.id}}' } },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.e.id') } } },
  ],
};

/** the examples of a new member: entries of three months, two budgets, the rent on the 1st (once: an empty book only) */
export const SAMPLE: [string, number, number, number, string][] = [
  // kind, amount, category (id), days ago, note
  ['in', 12000, 8, 2, '工资 Salary'], ['out', 3200, 4, 1, '房租 Rent'], ['out', 38, 1, 0, '午饭 Lunch'], ['out', 26, 2, 0, '地铁 Metro'],
  ['out', 128, 3, 3, '衬衫 Shirt'], ['out', 66, 5, 4, '电影 Cinema'], ['out', 45, 1, 5, '晚饭 Dinner'], ['out', 210, 1, 8, '聚餐 Dinner out'],
  ['in', 12000, 8, 33, '工资 Salary'], ['out', 3200, 4, 32, '房租 Rent'], ['out', 420, 3, 36, '鞋 Shoes'], ['out', 560, 1, 40, '一周的饭 Food'],
  ['out', 90, 6, 44, '药 Medicine'], ['out', 150, 2, 47, '打车 Taxis'], ['in', 2000, 9, 50, '奖金 Bonus'], ['out', 300, 5, 52, '演唱会 Concert'],
  ['in', 12000, 8, 63, '工资 Salary'], ['out', 3200, 4, 62, '房租 Rent'], ['out', 610, 1, 66, '一周的饭 Food'], ['out', 180, 2, 70, '地铁卡 Metro card'],
  ['out', 880, 3, 74, '外套 Coat'], ['in', 320, 10, 78, '利息 Interest'], ['out', 75, 7, 80, '杂物 Odds and ends'],
];
const sample: FlowDef = {
  name: 'sample',
  label: t('填入示例', 'Fill in examples'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'lang' }],
  steps: [
    { id: 'had', type: 'record.count', opts: { collection: 'entry', filter: { created_by: '{{user.id}}' } } },
    { id: 'empty', type: 'check.rule', opts: { field: 'id', cond: expr('steps.had == 0'), message: t('账本里已经有账目了', 'The book has entries already') } },
    {
      id: 'each', type: 'loop', opts: { list: SAMPLE.map(([kind, amount, cat, ago, note]) => ({ kind, amount, category: cat, ago, zh: note.split(' ')[0], en: note.slice(note.indexOf(' ') + 1) })) as any },
      steps: [{ id: 'write', type: 'record.create', opts: { collection: 'entry', data: { kind: '{{item.kind}}', amount: bind('item.amount'), category: '{{item.category}}', date: '{{ addDays(today(), 0 - item.ago) }}', note: "{{ input.lang == 'en' ? item.en : item.zh }}" } } }],
    },
    { id: 'food', type: 'record.create', opts: { collection: 'budget', data: { category: 1, amount: 1500 } } },
    { id: 'fun', type: 'record.create', opts: { collection: 'budget', data: { category: 5, amount: 300 } } },
    { id: 'rent', type: 'record.create', opts: { collection: 'recurring', data: { kind: 'out', amount: 3200, category: 4, day: 1, note: "{{ input.lang == 'en' ? 'Rent' : '房租' }}", on: true, last: MONTH } } },
    { id: 'answer', type: 'respond', opts: { value: { count: SAMPLE.length } } },
  ],
};

// ---- header, footer, frame

const ADMIN = expr("user && contains(user.roles, 'admin')");
const link = (text: Value, to: string, size: number, when?: Value) => n('Link', { text, to }, null, { ...(when ? { when } : {}), style: { base: { fontSize: size, color: '$text' } } });
const menuLinks = (size: number) => [
  link(t('账目', 'Entries'), '/entries', size, expr('user')),
  link(t('预算', 'Budgets'), '/budgets', size, expr('user')),
  link(t('定期', 'Recurring'), '/recurring', size, expr('user')),
];
const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '◎ 小账本' : '◎ Pocket Book'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
      n('Row', null, menuLinks(15), { visible: from('mobileAbove'), style: { base: { gap: 20, flexWrap: 'nowrap', marginLeft: 12 } } }),
      n('Spacer', { fill: true }),
      n('NoticeBell', { to: '/notices', anchor: 'bell' }, null, { when: expr('user') }),
      n('Link', { text: t('管理', 'Manage'), to: '/admin' }, null, { name: 'Manage', when: ADMIN, style: { base: { fontSize: 14 } } }),
      n('Link', { text: '{{user.name}}', to: '/account' }, null, { name: 'Account', when: expr('user'), style: { base: { fontSize: 14 } } }),
      n('Link', { text: t('登录', 'Sign in'), to: '/login' }, null, { name: 'Sign in', when: expr('!user'), style: { base: { fontSize: 14 } } }),
      n('Button', { text: t('English', '中文'), kind: 'ghost', size: 'small', anchor: 'lang' }, null, { events: { press: [{ action: 'lang', lang: { $expr: "lang == 'zh' ? 'en' : 'zh'" } }] } }),
    ], { style: { base: { ...container, height: 56, flexDirection: 'row', alignItems: 'center', gap: 12 } } }),
    n('Row', null, menuLinks(14), { visible: below('mobileAbove'), when: expr('user'), style: { base: { gap: 22, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'nowrap' } } }),
  ], { style: { base: { backgroundColor: '$header', borderBottomWidth: 1, borderBottomColor: '$separator' } } }));
};

const footer = (): PageDoc => {
  start();
  return doc('footer', 'global', n('Section', { width: 'contained', maxWidth: 1080 }, [
    n('Text', { text: t('分类、账目、预算、定期账目、图表和 CSV 下载都是 lupine.cms 的记录、页面和流程：在 /admin 里改。', 'Categories, entries, budgets, recurring entries, the charts and the CSV download are records, pages and flows of lupine.cms: change them in /admin.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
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
/** a card: grey on the white page, the raised grey on the black one */
const card = { swatch: 'muted/elevated', gap: 10, padding: 16, borderRadius: 16 };
/** ¥1,234.50, with the sign of its kind */
const SIGNED = "{{ (item.kind == 'in' ? '+' : '−') + money(item.amount, '¥') }}";
const KIND_COLOR = "{{ item.kind == 'in' ? '$earn' : '$spend' }}";
/** the category of a record from the list of categories (all of them are on each page that shows records) */
const CAT = "lookup(cats.items, 'id', item.category)";
const cats = { from: 'collection' as const, collection: 'category', sort: ['sort', 'id'], limit: 100 };
/** the month of the page: ?month=2026-12, else this one */
const M = "(params.month || date(today(), 'YYYY-MM'))";
const monthRange = (m: string) => ({ _gte: expr(`${m} + '-01'`), _lte: expr(`monthEnd(${m} + '-01')`) });

/** an entry: its icon, its note or category, its date; the amount on the right */
const entryRow = () =>
  n('Row', { anchor: 'entry-{{item.id}}' }, [
    n('Text', { text: `{{ (${CAT} || {}).icon || '·' }}` }, null, { style: { base: { width: 40, height: 40, borderRadius: 12, backgroundColor: '$primaryBg', fontSize: 20, textAlign: 'center', lineHeight: 40 } } }),
    n('Box', null, [
      n('Text', { text: `{{ item.note || tr((${CAT} || {}).name) }}` }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
      n('Text', { text: `{{ date(item.date, 'MM-DD') + ' · ' + tr((${CAT} || {}).name) }}` }, null, { style: { base: { fontSize: 13, ...muted } } }),
    ], { style: { base: { flex: 1, gap: 2 } } }),
    n('Text', { text: SIGNED }, null, { style: { base: { fontSize: 16, fontWeight: '700', color: KIND_COLOR } } }),
  ], { name: 'Entry', events: go('/entries/{{item.id}}'), style: { base: { gap: 12, alignItems: 'center', flexWrap: 'nowrap', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } });
const entryList = (items: string, name: string, empty: Value) =>
  n('List', { items: bind(items), layout: 'list', gap: 0, pager: 'none' }, null, { name, slots: { item: [entryRow()], empty: [n('Text', { text: empty }, null, { style: { base: muted } })] } });

/** a figure of the month: its label, the number */
const figure = (label: Value, value: string, color: string, anchor: string) =>
  n('Box', null, [
    n('Text', { text: label }, null, { style: { base: { fontSize: 13, ...muted } } }),
    n('Text', { text: value, anchor }, null, { style: { base: { fontSize: 15, fontWeight: '700', color }, mobileAbove: { fontSize: 22 } } }),
  ], { style: { base: { ...card, flex: 1, minWidth: 96, gap: 4, padding: 10 }, mobileAbove: { padding: 16 } } });
// an aggregate by a field: a list of rows ({ kind, total })
const OUT = "((lookup(month || [], 'kind', 'out') || {}).total || 0)";
const IN = "((lookup(month || [], 'kind', 'in') || {}).total || 0)";

// ---- pages

/** the home: a banner for visitors; a member's month, the charts, the latest entries */
const home = (): PageDoc => {
  start();
  return page('home', '/', [
    n('Section', { width: 'contained', maxWidth: 760 }, [
      n('Box', { anchor: 'hero' }, [
        n('Heading', { text: t('每一笔钱，都知道去了哪里', 'Know where every coin went'), level: 1 }, null, { style: { base: { fontSize: 28, lineHeight: 36 } } }),
        n('Text', { text: t('记下花的和赚的，按月和分类看图表，给分类定预算，房租这种定期的自动记上。离线也能记，联网后自动提交。', 'Write down what you spend and earn, see it by month and category, give categories a budget, and let the rent write itself each month. Entries made offline are sent when you are back online.') }, null, { style: { base: { fontSize: 15, lineHeight: 24 } } }),
        n('Button', { text: t('注册开始记账', 'Sign up and start'), anchor: 'hero-start' }, null, { events: go('/register'), style: { base: { alignSelf: 'flex-start' } } }),
      ], { name: 'Banner', style: { base: { swatch: 'hero', gap: 14, padding: 28, borderRadius: 24 } } }),
    ], { name: 'Welcome', when: expr('!user'), style: { base: { gap: 16, paddingVertical: 20 } } }),
    n('Section', { width: 'contained', maxWidth: 760 }, [
      n('Row', null, [
        n('Heading', { text: "{{ lang == 'zh' ? date(today(), 'YYYY') + ' 年 ' + number(date(today(), 'MM')) + ' 月' : date(today(), 'YYYY-MM') }}", level: 2, anchor: 'this-month' }, null, { style: { base: { flex: 1 } } }),
        n('Button', { text: t('+ 记一笔', '+ Add'), anchor: 'add' }, null, { events: go('/add') }),
      ], { style: { base: { alignItems: 'center', flexWrap: 'nowrap', gap: 12 } } }),
      n('Row', null, [
        figure(t('支出', 'Spent'), `{{ money(${OUT}, '¥') }}`, '$spend', 'spent'),
        figure(t('收入', 'Earned'), `{{ money(${IN}, '¥') }}`, '$earn', 'earned'),
        figure(t('结余', 'Left'), `{{ money(${IN} - ${OUT}, '¥') }}`, '$text', 'left'),
      ], { style: { base: { gap: 12 } } }),
      n('Box', null, [
        n('Text', { text: t('账本还是空的。', 'The book is empty.') }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
        n('Text', { text: t('记第一笔，或者先填入一些示例看看图表。', 'Add the first entry, or fill in some examples to see the charts.') }, null, { style: { base: muted } }),
        n('Button', { text: t('填入示例', 'Fill in examples'), kind: 'secondary', anchor: 'sample' }, null, {
          events: { press: [{ action: 'flow.run', flow: 'sample', input: { lang: expr('lang') }, onSuccess: [{ action: 'toast', text: t('示例填好了', 'Examples added'), kind: 'success' }, { action: 'reload' }] }] },
          style: { base: { alignSelf: 'flex-start' } },
        }),
      ], { name: 'Empty', when: expr('!(latest.items || []).length'), style: { base: { ...card } } }),
      n('Columns', { gap: 16 }, [
        n('Column', null, [n('Box', null, [
          n('Heading', { text: t('近六个月', 'Six months'), level: 4 }),
          n('Chart', { data: bind('months'), kind: 'column', label: 'date', series: 'kind', values: 'total', names: t('in: 收入, out: 支出', 'in: Earned, out: Spent'), colors: '$earn, $spend', prefix: '¥', anchor: 'chart-months' }),
        ], { name: 'Months', style: { base: { ...card } } })]),
        n('Column', null, [n('Box', null, [
          n('Heading', { text: t('本月支出分类', 'Spent this month'), level: 4 }),
          n('Chart', { data: bind('byCategory'), kind: 'donut', label: 'category', values: 'total', prefix: '¥', anchor: 'chart-categories', empty: t('本月还没有支出', 'Nothing spent this month') }),
        ], { name: 'Categories', style: { base: { ...card } } })]),
      ], { when: expr('(latest.items || []).length') }),
      n('Row', null, [
        n('Heading', { text: t('最近', 'Latest'), level: 4 }, null, { style: { base: { flex: 1 } } }),
        n('Link', { text: t('全部 →', 'All →'), to: '/entries' }),
      ], { when: expr('(latest.items || []).length'), style: { base: { alignItems: 'center' } } }),
      entryList('latest.items', 'Latest', ''),
    ], { name: 'This month', when: expr('user'), style: { base: { gap: 16, paddingVertical: 20 } } }),
  ], {
    meta: { title: t('小账本', 'Pocket Book') },
    data: {
      cats,
      latest: { from: 'collection', collection: 'entry', sort: ['-date', '-id'], limit: 8, live: true, when: expr('user') },
      month: { from: 'aggregate', collection: 'entry', filter: { date: monthRange("date(today(), 'YYYY-MM')") }, group: ['kind'], measures: { total: 'sum:amount' }, live: true, when: expr('user') },
      months: { from: 'aggregate', collection: 'entry', filter: { date: { _gte: expr('monthStart(addDays(monthStart(), -150))') } }, group: ['date:month', 'kind'], measures: { total: 'sum:amount' }, live: true, when: expr('user') },
      byCategory: { from: 'aggregate', collection: 'entry', filter: { kind: 'out', date: monthRange("date(today(), 'YYYY-MM')") }, group: ['category'], measures: { total: 'sum:amount' }, sort: ['-total'], expand: ['category'], live: true, when: expr('user') },
    } as any,
  });
};

const addPage = (): PageDoc => {
  start();
  return page('add', '/add', [
    section([
      n('Heading', { text: t('记一笔', 'Add an entry'), level: 2 }),
      n('Form', { collection: 'entry', anchor: 'add-form', offline: true, values: expr("{ kind: params.kind || 'out', date: today(), category: params.category ? number(params.category) : null }") }, [
        n('FormField', { field: 'kind', kind: 'radio' }),
        n('FormField', { field: 'amount' }),
        n('FormField', { field: 'category' }),
        n('FormField', { field: 'date' }),
        n('FormField', { field: 'note' }),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'Entry', events: { success: [{ action: 'toast', text: t('记好了', 'Saved'), kind: 'success' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Add', 560),
  ], { access: LOGIN, meta: { title: t('记一笔', 'Add an entry') } });
};

const entriesPage = (): PageDoc => {
  start();
  const shift = (d: number) => `/entries?month={{ date(addDays(${d < 0 ? `${M} + '-01'` : `monthEnd(${M} + '-01')`}, ${d}), 'YYYY-MM') }}`;
  return page('entries', '/entries', [
    section([
      n('Row', null, [
        n('Link', { text: '‹', to: shift(-1), anchor: 'prev-month' }, null, { style: { base: { fontSize: 24, paddingHorizontal: 8 } } }),
        n('Heading', { text: `{{ ${M} }}`, level: 2, anchor: 'month' }),
        n('Link', { text: '›', to: shift(1), anchor: 'next-month' }, null, { style: { base: { fontSize: 24, paddingHorizontal: 8 } } }),
        n('Spacer', { fill: true }),
        n('Button', { text: t('下载 CSV', 'CSV'), kind: 'secondary', size: 'small', anchor: 'csv' }, null, { events: { press: [{ action: 'csv', collection: 'entry', name: t('账目', 'entries') }] } }),
      ], { style: { base: { alignItems: 'center', gap: 4, flexWrap: 'nowrap' } } }),
      n('Text', { text: `{{ (lang == 'zh' ? '支出 ' : 'Spent ') + money(sumOf(filter(list.items, "item.kind == 'out'"), 'amount'), '¥') + (lang == 'zh' ? ' · 收入 ' : ' · Earned ') + money(sumOf(filter(list.items, "item.kind == 'in'"), 'amount'), '¥') }}`, anchor: 'month-total' }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      entryList('list.items', 'Entries', t('这个月没有账目。', 'Nothing this month.')),
    ], 'Entries', 760),
  ], {
    access: LOGIN,
    meta: { title: t('账目', 'Entries') },
    data: {
      cats,
      list: { from: 'collection', collection: 'entry', filter: { date: monthRange(M) }, sort: ['-date', '-id'], limit: 500, live: true },
    },
  });
};

const entryPage = (): PageDoc => {
  start();
  return page('entry', '/entries/:id', [
    section([
      n('Link', { text: t('← 账目', '← Entries'), to: '/entries' }, null, { style: { base: { fontSize: 14 } } }),
      n('Heading', { text: SIGNED.replace(/item\./g, 'record.'), level: 2, anchor: 'entry-amount' }, null, { style: { base: { color: KIND_COLOR.replace(/item\./g, 'record.') } } }),
      n('Form', { collection: 'entry', id: bind('record.id'), values: bind('record'), reset: false, anchor: 'entry-form' }, [
        n('FormField', { field: 'kind', kind: 'radio' }),
        n('FormField', { field: 'amount' }),
        n('FormField', { field: 'category' }),
        n('FormField', { field: 'date' }),
        n('FormField', { field: 'note' }),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'Change', events: { success: [{ action: 'toast', text: t('保存了', 'Saved'), kind: 'success' }, { action: 'reload' }] } }),
      n('Button', { text: t('删除', 'Delete'), kind: 'danger', anchor: 'delete' }, null, {
        events: { press: [{ action: 'flow.run', flow: 'delete_entry', input: { id: bind('record.id') }, confirm: t('删除这条账目吗？', 'Delete this entry?'), onSuccess: [{ action: 'go', to: '/entries', replace: true }] }] },
        style: { base: { alignSelf: 'flex-start' } },
      }),
    ], 'Entry', 560),
  ], {
    access: LOGIN,
    meta: { title: t('账目', 'Entry') },
    data: { record: { from: 'collection', collection: 'entry', id: bind('params.id'), notFound: true } },
  });
};

const budgetsPage = (): PageDoc => {
  start();
  const spent = "((lookup(spent, 'category', item.category) || {}).total || 0)";
  const pct = `min(100, round(${spent} * 100 / item.amount))`;
  return page('budgets', '/budgets', [
    section([
      n('Heading', { text: t('预算', 'Budgets'), level: 2 }),
      n('Text', { text: t('每个分类每月最多花多少；条是这个月已经花的。', 'How much a category may take in a month; the bar is what this month took.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('List', { items: bind('budgets.items'), layout: 'list', gap: 12, pager: 'none' }, null, {
        name: 'Budgets',
        slots: {
          item: [n('Box', null, [
            n('Row', null, [
              n('Text', { text: `{{ (${CAT} || {}).icon + ' ' + tr((${CAT} || {}).name) }}`, anchor: 'budget-{{item.id}}' }, null, { style: { base: { flex: 1, fontSize: 15, fontWeight: '600' } } }),
              n('Text', { text: `{{ money(${spent}, '¥', 0) + ' / ' + money(item.amount, '¥', 0) }}`, anchor: 'budget-{{item.id}}-spent' }, null, { style: { base: { fontSize: 14, ...muted } } }),
            ], { style: { base: { alignItems: 'center', flexWrap: 'nowrap' } } }),
            n('Box', null, [
              n('Box', null, null, { style: { base: { height: 8, borderRadius: 4, width: `{{ ${pct} + '%' }}`, backgroundColor: `{{ ${spent} > item.amount ? '$spend' : ${pct} >= 80 ? '#f59e0b' : '$earn' }}` } } }),
            ], { style: { base: { height: 8, borderRadius: 4, backgroundColor: '$separator', overflow: 'hidden' } } }),
            n('Text', { text: `{{ ${spent} > item.amount ? (lang == 'zh' ? '超出 ' : 'Over by ') + money(${spent} - item.amount, '¥', 0) : (lang == 'zh' ? '还剩 ' : 'Left: ') + money(item.amount - ${spent}, '¥', 0) }}`, anchor: 'budget-{{item.id}}-left' }, null, { style: { base: { fontSize: 13, color: `{{ ${spent} > item.amount ? '$spend' : '$textSecondary' }}` } } }),
          ], { style: { base: { ...card } } })],
          empty: [n('Text', { text: t('还没有预算。', 'No budgets yet.') }, null, { style: { base: muted } })],
        },
      }),
      n('Heading', { text: t('新预算', 'A new budget'), level: 4 }),
      n('Form', { collection: 'budget', anchor: 'budget-form' }, [
        n('FormField', { field: 'category' }),
        n('FormField', { field: 'amount' }),
        n('FormSubmit', { text: t('添加', 'Add') }),
      ], { name: 'New budget', events: { success: [{ action: 'reload' }] } }),
    ], 'Budgets', 760),
  ], {
    access: LOGIN,
    meta: { title: t('预算', 'Budgets') },
    data: {
      cats,
      budgets: { from: 'collection', collection: 'budget', sort: ['id'], limit: 50, live: true },
      spent: { from: 'aggregate', collection: 'entry', filter: { kind: 'out', date: monthRange("date(today(), 'YYYY-MM')") }, group: ['category'], measures: { total: 'sum:amount' }, live: true },
    },
  });
};

const recurringPage = (): PageDoc => {
  start();
  return page('recurring', '/recurring', [
    section([
      n('Heading', { text: t('定期账目', 'Recurring entries'), level: 2 }),
      n('Text', { text: t('每月到了那一天，服务器早上替你记上（房租、工资、订阅），并发一条通知。', 'On their day each month the server writes them for you in the morning (rent, salary, subscriptions) and tells you.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('List', { items: bind('rules.items'), layout: 'list', gap: 0, pager: 'none' }, null, {
        name: 'Recurring',
        slots: {
          item: [n('Row', null, [
            n('Text', { text: `{{ (${CAT} || {}).icon || '·' }}` }, null, { style: { base: { fontSize: 20 } } }),
            n('Box', null, [
              n('Text', { text: '{{ item.note }}', anchor: 'rule-{{item.id}}' }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
              n('Text', { text: "{{ (lang == 'zh' ? '每月 ' + item.day + ' 号' : 'Day ' + item.day + ' of each month') + (item.on ? '' : (lang == 'zh' ? ' · 已停' : ' · off')) }}" }, null, { style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 2 } } }),
            n('Text', { text: SIGNED }, null, { style: { base: { fontSize: 15, fontWeight: '700', color: KIND_COLOR } } }),
          ], { style: { base: { gap: 12, alignItems: 'center', flexWrap: 'nowrap', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          empty: [n('Text', { text: t('还没有定期账目。', 'No recurring entries yet.') }, null, { style: { base: muted } })],
        },
      }),
      n('Heading', { text: t('新的定期账目', 'A new one'), level: 4 }),
      n('Form', { collection: 'recurring', anchor: 'rule-form', values: expr("{ kind: 'out', day: 1, on: true }") }, [
        n('FormField', { field: 'note' }),
        n('FormField', { field: 'kind', kind: 'radio' }),
        n('FormField', { field: 'amount' }),
        n('FormField', { field: 'category' }),
        n('FormField', { field: 'day', kind: 'stepper' }),
        n('FormSubmit', { text: t('添加', 'Add') }),
      ], { name: 'New recurring', events: { success: [{ action: 'reload' }] } }),
    ], 'Recurring', 760),
  ], {
    access: LOGIN,
    meta: { title: t('定期账目', 'Recurring entries') },
    data: {
      cats,
      rules: { from: 'collection', collection: 'recurring', sort: ['day', 'id'], limit: 100, live: true },
    },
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
      n('Button', { text: t('下载全部账目（CSV）', 'Download all entries (CSV)'), kind: 'secondary', anchor: 'csv-all' }, null, { events: { press: [{ action: 'csv', collection: 'entry', name: t('账目', 'entries') }] } }),
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], { access: LOGIN, meta: { title: t('我的账号', 'My account') } });
};

const notFound = (): PageDoc => {
  start();
  return page('404', '/404', [narrow([n('Heading', { text: t('没有这个页面', 'No such page'), level: 2 }), n('Link', { text: t('回首页', 'Home'), to: '/' })], 'Not found')], { meta: { title: t('没有这个页面', 'No such page') } });
};

// ---- what a new book has: the categories

const categories = [
  [t('餐饮', 'Food'), 'out', '🍜', '#f97316'],
  [t('交通', 'Transport'), 'out', '🚇', '#0ea5e9'],
  [t('购物', 'Shopping'), 'out', '🛍️', '#a855f7'],
  [t('住房', 'Home'), 'out', '🏠', '#64748b'],
  [t('娱乐', 'Fun'), 'out', '🎬', '#ec4899'],
  [t('医疗', 'Health'), 'out', '💊', '#ef4444'],
  [t('其他', 'Other'), 'out', '📦', '#94a3b8'],
  [t('工资', 'Salary'), 'in', '💼', '#16a34a'],
  [t('奖金', 'Bonus'), 'in', '🎁', '#22c55e'],
  [t('理财', 'Interest'), 'in', '📈', '#14b8a6'],
].map(([name, kind, icon, color], i) => ({ id: i + 1, name, kind, icon, color, sort: (i + 1) * 10 }));

/** the site of a new money book: its categories, no entries yet */
export const moneySite = async (): Promise<CmsBundle> => {
  const pages = [header(), footer(), frame(), home(), addPage(), entriesPage(), entryPage(), budgetsPage(), recurringPage(), noticesPage(), loginPage(), registerPage(), accountPage(), notFound()];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [category, recurring, entry, budget],
    records: { category: categories },
    flows: [recur, deleteEntry, sample],
    packages: [{ name: 'money', label: 'Money book', version: '1.0.0', records: ['category'], site: true }],
  };
};
