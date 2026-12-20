// The invoices that a new installation starts with (CmsApi seedBundle): a member's customers, invoices with lines
// (item, quantity, price) whose subtotal, tax and total are worked out by the server, a status that goes only the
// allowed ways (draft → sent → paid, or void), the history of each invoice (what changed, by whom, when), a page that
// prints as the invoice itself, what is owed and overdue on the first page. Every part is a record, a page or a flow
// of the CMS: no code of its own.
//
// Who sees what: everything is a member's own (the rules are { created_by: '$USER' }); the business (name, address,
// tax rate, the prefix and the numbers used) is one profile a member.
//
// Flows: new_invoice (the next number, the tax rate of the business), set_status (send, paid, void: the allowed changes
// of the field status say which), duplicate (a new draft with the same customer and lines), sample (a new member's
// examples: two customers, three invoices), setup (the business, empty).
// Pages: home (owed, overdue, paid this month, the latest), invoices (by status, a number), new, an invoice (to print,
// its history), edit (a draft), customers, a customer, settings; sign in and up, the account.

import type { CmsBundle, CollectionDef, FlowDef } from 'lupine.cms/api';
import type { ActionDef, CmsNode, PageDoc, SiteInfo, Value } from 'lupine.cms';
import { below, doc, from, go, n, start, t } from 'lupine.cms/templates';

const bind = (p: string): Value => ({ $bind: p });
const expr = (e: string): Value => ({ $expr: e });
const container = { maxWidth: 1080, width: '100%', alignSelf: 'center', paddingHorizontal: 16 };
const muted = { color: '$textSecondary' };
/** what is on the screen only (not printed) */
const SCREEN = expr('!printing');

// ---- the site

const site: SiteInfo = {
  langs: ['zh', 'en'],
  langNames: { zh: '中文', en: 'English' },
  name: t('小发票', 'Paper Trail'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#0f766e', dark: '#2dd4bf' },
    primary: { light: '#0f766e', dark: '#2dd4bf' },
    onPrimary: { light: '#ffffff', dark: '#042f2e' },
    good: { light: '#15803d', dark: '#4ade80' },
    bad: { light: '#b91c1c', dark: '#f87171' },
  },
  swatches: {
    hero: { label: t('首页横幅', 'The banner of the home page'), light: 'linear-gradient(135deg, #0f766e 0%, #0e7490 55%, #1d4ed8 100%)', dark: 'linear-gradient(135deg, #042f2e 0%, #083344 55%, #172554 100%)', text: '#ffffff' },
  },
};

// ---- collections

const OWN = [{ roles: ['login'], filter: { created_by: '$USER' } }];

/** the business of a member: what an invoice says about who sends it, the tax rate, the numbers */
const profile: CollectionDef = {
  name: 'profile',
  label: t('商家', 'Business'),
  titleField: 'name',
  fields: [
    { name: 'member', type: 'text', label: t('成员 id', 'Member id'), unique: true, required: true, max: 40 },
    { name: 'name', type: 'text', label: t('名称', 'Name'), max: 80 },
    { name: 'address', type: 'longtext', label: t('地址', 'Address'), max: 400 },
    { name: 'email', type: 'email', label: t('邮箱', 'Email') },
    { name: 'tax_rate', type: 'number', label: t('税率（%）', 'Tax rate (%)'), min: 0, max: 100, default: 0 },
    { name: 'currency', type: 'text', label: t('货币符号', 'Currency sign'), max: 4, default: '¥' },
    { name: 'prefix', type: 'text', label: t('编号前缀', 'Prefix of the numbers'), max: 12, default: 'INV-' },
    { name: 'next', type: 'int', label: t('已用的编号', 'Numbers used'), default: 0 },
    { name: 'terms', type: 'text', label: t('付款条款', 'Terms of payment'), max: 200 },
  ],
  access: {
    list: [{ roles: ['login'], filter: { member: '$USER' } }],
    get: [{ roles: ['login'], filter: { member: '$USER' } }],
    update: [{ roles: ['login'], filter: { member: '$USER' }, fields: ['name', 'address', 'email', 'tax_rate', 'currency', 'prefix', 'terms'] }],
  },
};

const customer: CollectionDef = {
  name: 'customer',
  label: t('客户', 'Customers'),
  titleField: 'name',
  sort: ['name'],
  fields: [
    { name: 'name', type: 'text', label: t('名称', 'Name'), required: true, max: 80 },
    { name: 'email', type: 'email', label: t('邮箱', 'Email') },
    { name: 'address', type: 'longtext', label: t('地址', 'Address'), max: 400 },
    { name: 'invoices', type: 'int', label: t('发票', 'Invoices'), rollup: { from: 'invoice', ref: 'customer', op: 'count', filter: { status: { _neq: 'void' } } } },
    { name: 'owed', type: 'number', label: t('未付', 'Owed'), rollup: { from: 'invoice', ref: 'customer', op: 'sum', field: 'total', filter: { status: 'sent' } } },
  ],
  access: { list: OWN, get: OWN, create: [{ roles: ['login'] }], update: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['name', 'email', 'address'] }] },
  limit: { max: 30, minutes: 10 },
};

const STATUSES = [
  { value: 'draft', label: t('草稿', 'Draft') },
  { value: 'sent', label: t('已发送', 'Sent') },
  { value: 'paid', label: t('已付款', 'Paid') },
  { value: 'void', label: t('作废', 'Void') },
];

/** an invoice: its lines, what they come to with the tax, and where it is (draft, sent, paid, void) */
const invoice: CollectionDef = {
  name: 'invoice',
  label: t('发票', 'Invoices'),
  titleField: 'number',
  sort: ['-id'],
  history: true,
  fields: [
    { name: 'number', type: 'text', label: t('编号', 'Number'), max: 30, index: true },
    { name: 'customer', type: 'ref', ref: 'customer', label: t('客户', 'Customer'), required: true },
    { name: 'issued', type: 'date', label: t('开票日期', 'Issued') },
    { name: 'due', type: 'date', label: t('到期日', 'Due'), index: true },
    {
      name: 'lines',
      type: 'lines',
      label: t('明细', 'Lines'),
      max: 50,
      columns: [
        { name: 'item', type: 'text', label: t('项目', 'Item'), required: true, width: 3 },
        { name: 'qty', type: 'number', label: t('数量', 'Qty'), min: 0 },
        { name: 'price', type: 'number', label: t('单价', 'Price'), min: 0 },
      ],
    },
    { name: 'subtotal', type: 'number', label: t('小计', 'Subtotal'), compute: "round(sumOf(lines, 'qty * price'), 2)" },
    { name: 'tax_rate', type: 'number', label: t('税率（%）', 'Tax rate (%)'), min: 0, max: 100, default: 0 },
    { name: 'tax', type: 'number', label: t('税', 'Tax'), compute: 'round(subtotal * tax_rate / 100, 2)' },
    { name: 'total', type: 'number', label: t('合计', 'Total'), compute: 'round(subtotal + tax, 2)' },
    {
      name: 'status', type: 'select', label: t('状态', 'Status'), options: STATUSES, required: true, default: 'draft', index: true,
      transitions: { '': ['draft'], draft: ['sent', 'void'], sent: ['paid', 'void'] },
    },
    { name: 'paid_on', type: 'date', label: t('付款日期', 'Paid on') },
    { name: 'note', type: 'longtext', label: t('备注', 'Note'), max: 1000 },
  ],
  // a member changes only their drafts (a sent invoice is what the customer has); the status goes by the flow set_status
  access: {
    list: OWN,
    get: OWN,
    update: [{ roles: ['login'], filter: { created_by: '$USER', status: 'draft' }, fields: ['customer', 'issued', 'due', 'lines', 'note'] }],
    delete: [{ roles: ['login'], filter: { created_by: '$USER', status: 'draft' } }],
    export: OWN,
  },
  limit: { max: 30, minutes: 10 },
};

// ---- flows

const need = (id: string, cond: string, field: string, message: Value) => ({ id, type: 'check.rule', opts: { cond: expr(cond), field, message } });
/** the business of who runs it (made the first time), with the next number taken */
const takeNumber = (id = 'me') => ({ id, type: 'record.save', opts: { collection: 'profile', filter: { member: '{{user.id}}' }, data: { next: { _inc: 1 } } } });
const numberOf = (step = 'me') => `{{ (steps.${step}.prefix || '') + slice('0000' + steps.${step}.next, -4) }}`;

const newInvoice: FlowDef = {
  name: 'new_invoice',
  label: t('新发票', 'New invoice'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'invoice',
  input: [{ name: 'customer' }, { name: 'issued' }, { name: 'due' }, { name: 'lines' }, { name: 'note' }],
  steps: [
    { id: 'filled', type: 'check.required', opts: { fields: ['customer'] } },
    { id: 'c', type: 'record.get', opts: { collection: 'customer', id: '{{input.customer}}' } },
    need('mine', '!!steps.c && steps.c.created_by == user.id', 'customer', t('没有这个客户', 'No such customer')),
    need('some', "len(filter(input.lines || [], 'item.item')) > 0", 'lines', t('至少写一行', 'One line at least')),
    takeNumber(),
    {
      id: 'save', type: 'record.create', opts: {
        collection: 'invoice',
        data: {
          number: numberOf(), customer: '{{steps.c.id}}', issued: expr('input.issued || today()'), due: expr('input.due || addDays(input.issued || today(), 30)'),
          lines: bind('input.lines'), tax_rate: expr('steps.me.tax_rate || 0'), status: 'draft', note: '{{input.note}}',
        },
      },
    },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.save.id'), number: bind('steps.save.number') } } },
  ],
};

/** send, paid or void: the allowed changes of status hold (a paid one stays paid) */
const setStatus: FlowDef = {
  name: 'set_status',
  label: t('改状态', 'Change the status'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'invoice' }, { name: 'status' }],
  steps: [
    { id: 'inv', type: 'record.get', opts: { collection: 'invoice', id: '{{input.invoice}}' } },
    need('mine', '!!steps.inv && steps.inv.created_by == user.id', 'invoice', t('没有这张发票', 'No such invoice')),
    need('lines', "input.status != 'sent' || len(steps.inv.lines) > 0", 'status', t('没有明细的发票不能发送', 'An invoice without lines is not sent')),
    { id: 'set', type: 'record.update', opts: { collection: 'invoice', id: '{{steps.inv.id}}', data: { status: '{{input.status}}', paid_on: expr("input.status == 'paid' ? today() : steps.inv.paid_on") } } },
    { id: 'answer', type: 'respond', opts: { value: { status: bind('steps.set.status') } } },
  ],
};

const duplicate: FlowDef = {
  name: 'duplicate',
  label: t('复制发票', 'Duplicate an invoice'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'invoice' }],
  steps: [
    { id: 'inv', type: 'record.get', opts: { collection: 'invoice', id: '{{input.invoice}}' } },
    need('mine', '!!steps.inv && steps.inv.created_by == user.id', 'invoice', t('没有这张发票', 'No such invoice')),
    takeNumber(),
    {
      id: 'save', type: 'record.create', opts: {
        collection: 'invoice',
        data: { number: numberOf(), customer: '{{steps.inv.customer}}', issued: expr('today()'), due: expr('addDays(today(), 30)'), lines: bind('steps.inv.lines'), tax_rate: expr('steps.me.tax_rate || 0'), status: 'draft', note: '{{steps.inv.note}}' },
      },
    },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.save.id') } } },
  ],
};

/** the examples: [step, customer step, days ago, lines [English, Chinese, qty, price], where it gets to] */
const SAMPLES: [string, string, number, [string, string, number, number][], 'draft' | 'sent' | 'paid'][] = [
  ['one', 'c1', 60, [['Website design', '网站设计', 1, 4800], ['Hosting, one year', '一年主机', 1, 600]], 'paid'],
  ['two', 'c2', 45, [['Menu photos', '菜单拍摄', 12, 150], ['Print layout', '印刷排版', 1, 800]], 'sent'],
  ['three', 'c1', 2, [['Book fair poster', '书展海报', 2, 900]], 'draft'],
];
const linesExpr = (lines: [string, string, number, number][]) => {
  const list = (k: 0 | 1) => `[${lines.map((l) => `{ item: '${l[k]}', qty: ${l[2]}, price: ${l[3]} }`).join(', ')}]`;
  return expr(`input.lang == 'en' ? ${list(0)} : ${list(1)}`);
};

/** a new member's examples: the business, two customers, an invoice paid, one sent (overdue), one draft */
const sample: FlowDef = {
  name: 'sample',
  label: t('填入示例', 'Fill in examples'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'lang' }],
  steps: [
    { id: 'had', type: 'record.count', opts: { collection: 'customer', filter: { created_by: '{{user.id}}' } } },
    need('empty', 'steps.had == 0', 'lang', t('已经有客户了', 'There are customers already')),
    { id: 'biz', type: 'record.save', opts: { collection: 'profile', filter: { member: '{{user.id}}' }, data: { name: expr("input.lang == 'en' ? user.name + ' Studio' : user.name + ' 工作室'"), tax_rate: 6, terms: expr("input.lang == 'en' ? 'Payment within 30 days, by bank transfer.' : '30 天内银行转账付款。'") } } },
    { id: 'c1', type: 'record.create', opts: { collection: 'customer', data: { name: expr("input.lang == 'en' ? 'Northwind Books' : '北风书店'"), email: 'books@example.com', address: expr("input.lang == 'en' ? '12 Harbour Road, Bay City' : '海港路 12 号'") } } },
    { id: 'c2', type: 'record.create', opts: { collection: 'customer', data: { name: expr("input.lang == 'en' ? 'Blue Kettle Café' : '蓝壶咖啡'"), email: 'hello@example.com' } } },
    ...SAMPLES.flatMap(([id, c, ago, lines, status]) => [
      takeNumber(`n_${id}`),
      {
        id: `i_${id}`, type: 'record.create', opts: {
          collection: 'invoice',
          data: { number: numberOf(`n_${id}`), customer: `{{steps.${c}.id}}`, issued: expr(`addDays(today(), -${ago})`), due: expr(`addDays(today(), ${30 - ago})`), lines: linesExpr(lines), tax_rate: 6, status: 'draft' },
        },
      },
      ...(status === 'draft' ? [] : [{ id: `s_${id}`, type: 'record.update', opts: { collection: 'invoice', id: `{{steps.i_${id}.id}}`, data: { status: 'sent' } } }]),
      ...(status === 'paid' ? [{ id: `p_${id}`, type: 'record.update', opts: { collection: 'invoice', id: `{{steps.i_${id}.id}}`, data: { status: 'paid', paid_on: expr(`addDays(today(), ${20 - ago})`) } } }] : []),
    ]),
    { id: 'answer', type: 'respond', opts: { value: { customers: 2, invoices: SAMPLES.length } } },
  ],
};

/** the business of a member, made empty (its name: theirs) */
const setup: FlowDef = {
  name: 'setup',
  label: t('设置商家', 'Set up the business'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  steps: [
    { id: 'me', type: 'record.save', opts: { collection: 'profile', filter: { member: '{{user.id}}' }, data: { name: '{{user.name}}' } } },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.me.id') } } },
  ],
};

// ---- header, footer, frame (not printed)

const ADMIN = expr("user && contains(user.roles, 'admin')");
const link = (text: Value, to: string, size: number, anchor: string) => n('Link', { text, to, anchor }, null, { when: expr('user'), style: { base: { fontSize: size, color: '$text' } } });
const menuLinks = (size: number) => [
  link(t('发票', 'Invoices'), '/invoices', size, `menu-invoices-${size}`),
  link(t('客户', 'Customers'), '/customers', size, `menu-customers-${size}`),
  link(t('设置', 'Settings'), '/settings', size, `menu-settings-${size}`),
];
const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '▤ 小发票' : '▤ Paper Trail'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
      n('Row', null, menuLinks(15), { visible: from('mobileAbove'), style: { base: { gap: 20, flexWrap: 'nowrap', marginLeft: 12 } } }),
      n('Spacer', { fill: true }),
      n('Link', { text: t('管理', 'Manage'), to: '/admin' }, null, { name: 'Manage', when: ADMIN, style: { base: { fontSize: 14 } } }),
      n('Link', { text: '{{user.name}}', to: '/account' }, null, { name: 'Account', when: expr('user'), style: { base: { fontSize: 14 } } }),
      n('Link', { text: t('登录', 'Sign in'), to: '/login' }, null, { name: 'Sign in', when: expr('!user'), style: { base: { fontSize: 14 } } }),
      n('Button', { text: t('English', '中文'), kind: 'ghost', size: 'small', anchor: 'lang' }, null, { events: { press: [{ action: 'lang', lang: { $expr: "lang == 'zh' ? 'en' : 'zh'" } }] } }),
    ], { style: { base: { ...container, height: 56, flexDirection: 'row', alignItems: 'center', gap: 12 } } }),
    n('Row', null, menuLinks(14), { visible: below('mobileAbove'), when: expr('user'), style: { base: { gap: 22, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'nowrap' } } }),
  ], { when: SCREEN, style: { base: { backgroundColor: '$header', borderBottomWidth: 1, borderBottomColor: '$separator' } } }));
};

const footer = (): PageDoc => {
  start();
  return doc('footer', 'global', n('Section', { width: 'contained', maxWidth: 1080 }, [
    n('Text', { text: t('客户、发票、状态和历史都是 lupine.cms 的记录、页面和流程：在 /admin 里改。', 'Customers, invoices, statuses and history are records, pages and flows of lupine.cms: change them in /admin.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
  ], { when: SCREEN, style: { base: { gap: 8, paddingVertical: 24, marginTop: 24 } } }));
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
const MONEY = (v: string) => `money(${v}, biz.currency || '¥')`;
const BIZ = { from: 'collection', collection: 'profile', filter: { member: '$USER' }, one: true };

/** the status of an invoice in the page's language; sent and past its day: overdue */
const OVERDUE = (p: string) => `(${p}.status == 'sent' && ${p}.due && ${p}.due < today())`;
const statusText = (p: string) =>
  `(${OVERDUE(p)} ? (lang == 'zh' ? '逾期' : 'Overdue') : ${p}.status == 'draft' ? (lang == 'zh' ? '草稿' : 'Draft') : ${p}.status == 'sent' ? (lang == 'zh' ? '已发送' : 'Sent') : ${p}.status == 'paid' ? (lang == 'zh' ? '已付款' : 'Paid') : (lang == 'zh' ? '作废' : 'Void'))`;
const statusColor = (p: string) => `(${OVERDUE(p)} || ${p}.status == 'void' ? '$bad' : ${p}.status == 'paid' ? '$good' : ${p}.status == 'sent' ? '$brand' : '$textSecondary')`;
const statusChip = (p: string, anchor?: string) =>
  n('Text', { text: expr(statusText(p)), ...(anchor ? { anchor } : {}) }, null, { style: { base: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, borderWidth: 1, borderColor: `{{ ${statusColor(p)} }}`, color: `{{ ${statusColor(p)} }}` } } });

/** an invoice in a list: number, customer, due, total, status */
const invoiceRow = () =>
  n('Row', { anchor: 'inv-{{item.id}}' }, [
    n('Box', null, [
      n('Text', { text: '{{ item.number }}' }, null, { style: { base: { fontSize: 15, fontWeight: '600', color: '$brand' } } }),
      n('Text', { text: expr("(item.customer ? item.customer.title : '') + ' · ' + (lang == 'zh' ? '到期 ' : 'due ') + (item.due || '')") }, null, { style: { base: { fontSize: 13, ...muted } } }),
    ], { style: { base: { flex: 1, gap: 2 } } }),
    n('Text', { text: expr(MONEY('item.total')) }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
    statusChip('item'),
  ], { name: 'Invoice', events: go('/i/{{item.id}}'), style: { base: { gap: 12, alignItems: 'center', flexWrap: 'nowrap', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '$separator' } } });

const invoiceList = (items: string, name: string, empty: Value, pager = 'links') =>
  n('List', { items: bind(items), layout: 'list', gap: 0, pager }, null, { name, slots: { item: [invoiceRow()], empty: [n('Text', { text: empty, anchor: `${name.toLowerCase()}-empty` }, null, { style: { base: muted } })] } });

const stat = (value: string, label: Value, anchor: string, color = '$text') =>
  n('Box', null, [
    n('Text', { text: label }, null, { style: { base: { fontSize: 13, ...muted } } }),
    n('Text', { text: expr(value), anchor }, null, { style: { base: { fontSize: 22, fontWeight: '700', color } } }),
  ], { style: { base: { ...card, gap: 4, flexGrow: 1, flexBasis: 160 } } });

// ---- the first page: for a visitor what it is; for a member what is owed and the latest invoices

const SUM = (status: string, what = 'sum') => `((lookup(stats || [], 'status', '${status}') || {}).${what} || 0)`;

const home = (): PageDoc => {
  start();
  return page('home', '/', [
    n('Section', { width: 'contained', maxWidth: 1080 }, [
      n('Box', { anchor: 'hero' }, [
        n('Heading', { text: t('开发票，收款，一目了然', 'Invoices, sent and paid'), level: 1 }, null, { style: { base: { fontSize: 28, lineHeight: 36 } } }),
        n('Text', { text: t('客户、带明细的发票、自动算好的税和合计；草稿 → 已发送 → 已付款，每次改动都有记录；直接打印。', 'Customers, invoices with lines, tax and totals worked out; draft → sent → paid, every change kept; print them as they are.') }, null, { style: { base: { fontSize: 15, lineHeight: 24 } } }),
        n('Button', { text: t('免费注册', 'Sign up'), anchor: 'hero-start' }, null, { events: go('/register'), style: { base: { alignSelf: 'flex-start' } } }),
      ], { name: 'Banner', style: { base: { swatch: 'hero', gap: 14, padding: 28, borderRadius: 24 } } }),
    ], { name: 'Welcome', when: expr('!user'), style: { base: { gap: 16, paddingTop: 20 } } }),
    n('Section', { width: 'contained', maxWidth: 1080 }, [
      n('Row', null, [
        n('Heading', { text: expr("biz && biz.name ? biz.name : (lang == 'zh' ? '概览' : 'Overview')"), level: 2 }, null, { style: { base: { flex: 1 } } }),
        n('Button', { text: t('新发票', 'New invoice'), anchor: 'new' }, null, { events: go('/new') }),
      ], { style: { base: { alignItems: 'center', flexWrap: 'nowrap', gap: 12 } } }),
      n('Row', null, [
        stat(MONEY(SUM('sent')), t('未付', 'Owed'), 'owed', '$brand'),
        stat(`${MONEY('overdue.sum || 0')} + ' (' + (overdue.n || 0) + ')'`, t('逾期', 'Overdue'), 'overdue', "{{ overdue.n ? '$bad' : '$text' }}"),
        stat(MONEY('paidMonth.sum || 0'), t('本月收款', 'Paid this month'), 'paid-month', '$good'),
        stat(SUM('draft', 'n'), t('草稿', 'Drafts'), 'drafts'),
      ], { style: { base: { gap: 12 } } }),
      n('Box', null, [
        n('Text', { text: t('还没有发票。先加一个客户，或者填入示例看看。', 'No invoices yet. Add a customer first, or fill in examples to look around.') }),
        n('Row', null, [
          n('Button', { text: t('填入示例', 'Fill in examples'), kind: 'secondary', anchor: 'sample' }, null, {
            events: { press: [{ action: 'flow.run', flow: 'sample', input: { lang: expr('lang') }, onSuccess: [{ action: 'toast', text: t('示例填好了', 'Examples added'), kind: 'success' }, { action: 'reload' }] }] },
          }),
          n('Button', { text: t('加客户', 'Add a customer'), kind: 'ghost', icon: '' }, null, { events: go('/customers') }),
        ], { style: { base: { gap: 8 } } }),
      ], { name: 'Empty', when: expr('latest && latest.total == 0'), style: { base: { ...card } } }),
      n('Heading', { text: t('最近的发票', 'Latest invoices'), level: 4 }),
      invoiceList('latest.items', 'Latest', t('还没有发票。', 'No invoices yet.'), 'none'),
      n('Link', { text: t('全部发票 →', 'All invoices →'), to: '/invoices', anchor: 'all' }, null, { when: expr('latest.total > 5') }),
    ], { name: 'Overview', when: expr('user'), style: { base: { gap: 16, paddingVertical: 20 } } }),
  ], {
    meta: { title: t('小发票', 'Paper Trail'), description: t('开发票、收款、打印：一个用 lupine.cms 做的发票应用。', 'Invoices, payments, printing: an app made with lupine.cms.') },
    data: {
      biz: { ...BIZ, when: expr('user') },
      stats: { from: 'aggregate', collection: 'invoice', group: ['status'], measures: { n: 'count', sum: 'sum:total' }, when: expr('user') },
      overdue: { from: 'aggregate', collection: 'invoice', filter: { status: 'sent', due: { _lt: '$TODAY' } }, measures: { n: 'count', sum: 'sum:total' }, when: expr('user') },
      paidMonth: { from: 'aggregate', collection: 'invoice', filter: { status: 'paid', paid_on: { _gte: expr('monthStart(today())') } }, measures: { n: 'count', sum: 'sum:total' }, when: expr('user') },
      latest: { from: 'collection', collection: 'invoice', sort: ['-id'], limit: 5, expand: ['customer'], when: expr('user') },
    } as any,
  });
};

// ---- invoices: by status (overdue too), a number

const TABS: [string, Value][] = [['', t('全部', 'All')], ['draft', t('草稿', 'Drafts')], ['sent', t('已发送', 'Sent')], ['overdue', t('逾期', 'Overdue')], ['paid', t('已付款', 'Paid')], ['void', t('作废', 'Void')]];
const BY_STATUS = expr("params.status == 'overdue' ? { status: 'sent', due: { _lt: '$TODAY' } } : params.status ? { status: params.status } : {}");

const invoicesPage = (): PageDoc => {
  start();
  return page('invoices', '/invoices', [
    section([
      n('Row', null, [
        n('Heading', { text: t('发票', 'Invoices'), level: 2 }, null, { style: { base: { flex: 1 } } }),
        n('Button', { text: t('新发票', 'New invoice'), anchor: 'new' }, null, { events: go('/new') }),
        n('Button', { text: 'CSV', kind: 'ghost', icon: '', anchor: 'csv' }, null, { events: { press: [{ action: 'csv', collection: 'invoice', name: t('发票', 'invoices') } as ActionDef] } }),
      ], { style: { base: { alignItems: 'center', flexWrap: 'nowrap', gap: 8 } } }),
      n('Row', null, [
        n('Input', { name: 'q', value: bind('params.q'), placeholder: t('编号或备注', 'A number or a note'), anchor: 'search' }, null, { events: { submit: [{ action: 'go', to: '/invoices?q={{state.q}}' }] }, style: { base: { flex: 1 } } }),
        n('Button', { text: t('搜索', 'Search'), kind: 'secondary', icon: '', anchor: 'search-go' }, null, { events: { press: [{ action: 'go', to: '/invoices?q={{state.q}}' }] } }),
      ], { style: { base: { gap: 8, alignItems: 'center', flexWrap: 'nowrap' } } }),
      n('Row', null, TABS.map(([key, label]) =>
        n('Box', { anchor: `tab-${key || 'all'}` }, [n('Text', { text: label }, null, { style: { base: { fontSize: 14, color: `{{ (params.status || '') == '${key}' ? '$onPrimary' : '$text' }}` } } })], {
          events: go(key ? `/invoices?status=${key}` : '/invoices'),
          style: { base: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: `{{ (params.status || '') == '${key}' ? '$primary' : '$primaryBg' }}` } },
        })), { style: { base: { gap: 8 } } }),
      n('Text', { text: expr(`(lang == 'zh' ? '共 ' + (list.total || 0) + ' 张，合计 ' : (list.total || 0) + ' invoices, ') + ${MONEY('sums.sum || 0')}`), anchor: 'count' }, null, { style: { base: { fontSize: 13, ...muted } } }),
      invoiceList('list', 'Invoices', t('没有发票。', 'No invoices.')),
    ], 'Invoices', 860),
  ], {
    access: LOGIN,
    meta: { title: t('发票', 'Invoices') },
    data: {
      biz: BIZ,
      list: { from: 'collection', collection: 'invoice', filter: BY_STATUS, search: { q: bind('params.q'), fields: ['number', 'note'] }, sort: ['-id'], limit: 20, page: bind('params.page'), expand: ['customer'] },
      sums: { from: 'aggregate', collection: 'invoice', filter: BY_STATUS, measures: { sum: 'sum:total' } },
    } as any,
  });
};

// ---- a new invoice, a draft changed

const invoiceFields = () => [
  n('FormField', { field: 'customer' }),
  n('Row', null, [n('FormField', { field: 'issued' }, null, { style: { base: { flex: 1 } } }), n('FormField', { field: 'due' }, null, { style: { base: { flex: 1 } } })], { style: { base: { gap: 12 } } }),
  n('FormField', { field: 'lines' }),
  n('FormField', { field: 'note', kind: 'lines', rows: 3 }),
];

const newPage = (): PageDoc => {
  start();
  return page('new', '/new', [
    section([
      n('Heading', { text: t('新发票', 'New invoice'), level: 2 }),
      n('Text', { text: t('编号和税率来自设置；小计、税和合计由服务器算。', 'The number and the tax rate come from the settings; the subtotal, the tax and the total are worked out by the server.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('Form', { collection: 'invoice', flow: 'new_invoice', anchor: 'new-form', values: expr('{ issued: today(), due: addDays(today(), 30), customer: params.customer ? number(params.customer) : null }') }, [
        ...invoiceFields(),
        n('FormSubmit', { text: t('保存草稿', 'Save the draft') }),
      ], { name: 'Invoice', events: { success: [{ action: 'go', to: '/i/{{record.id}}', replace: true }] } }),
    ], 'New', 860),
  ], { access: LOGIN, meta: { title: t('新发票', 'New invoice') } });
};

const editPage = (): PageDoc => {
  start();
  return page('edit', '/i/:id/edit', [
    section([
      n('Heading', { text: expr("(lang == 'zh' ? '编辑 ' : 'Edit ') + record.number"), level: 2 }),
      n('Form', { collection: 'invoice', id: bind('record.id'), values: bind('record'), reset: false, anchor: 'edit-form' }, [
        ...invoiceFields(),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'Edit', events: { success: [{ action: 'toast', text: t('保存了', 'Saved'), kind: 'success' }, { action: 'go', to: '/i/{{params.id}}', replace: true }] } }),
    ], 'Edit', 860),
  ], {
    access: LOGIN,
    meta: { title: t('编辑发票', 'Edit the invoice') },
    data: { record: { from: 'collection', collection: 'invoice', id: bind('params.id'), filter: { status: 'draft' }, notFound: true } } as any,
  });
};

// ---- an invoice: the paper itself (what prints), what may be done with it, its history

const cell = (text: string, flex: number, right = false, bold = false) =>
  n('Text', { text: expr(text) }, null, { style: { base: { flex, fontSize: 14, ...(right ? { textAlign: 'right' } : {}), ...(bold ? { fontWeight: '600' } : {}) } } });
const lineRow = (cells: CmsNode[], head = false) =>
  n('Row', null, cells, { style: { base: { flexWrap: 'nowrap', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: head ? '$text' : '$separator' } } });
const total = (label: Value, value: string, anchor: string, big = false) =>
  n('Row', null, [
    n('Text', { text: label }, null, { style: { base: { flex: 1, textAlign: 'right', fontSize: big ? 16 : 14, ...(big ? { fontWeight: '700' } : muted) } } }),
    n('Text', { text: expr(value), anchor }, null, { style: { base: { width: 140, textAlign: 'right', fontSize: big ? 18 : 14, fontWeight: big ? '700' : '400' } } }),
  ], { style: { base: { flexWrap: 'nowrap', gap: 12 } } });
const act = (label: Value, anchor: string, when: string, events: ActionDef[], kind = 'secondary') =>
  n('Button', { text: label, kind, size: 'small', icon: '', anchor }, null, { when: expr(when), events: { press: events } });
const setTo = (status: string, confirm?: Value): ActionDef[] => [{ action: 'flow.run', flow: 'set_status', input: { invoice: bind('record.id'), status }, onSuccess: [{ action: 'reload' }], ...(confirm ? { confirm } : {}) }];

const invoicePage = (): PageDoc => {
  start();
  return page('invoice', '/i/:id', [
    section([
      // what may be done: by its status
      n('Row', null, [
        // (a narrow screen: the buttons go to the next line, the link keeps its width)
        n('Link', { text: t('← 发票', '← Invoices'), to: '/invoices' }, null, { style: { base: { fontSize: 14, flexGrow: 1, flexShrink: 0 } } }),
        act(t('编辑', 'Edit'), 'edit', "record.status == 'draft'", [{ action: 'go', to: '/i/{{record.id}}/edit' }]),
        act(t('发送', 'Mark as sent'), 'send', "record.status == 'draft'", setTo('sent'), 'primary'),
        act(t('已收款', 'Mark as paid'), 'pay', "record.status == 'sent'", setTo('paid'), 'primary'),
        act(t('作废', 'Void'), 'void', "record.status == 'draft' || record.status == 'sent'", setTo('void', t('作废这张发票？', 'Void this invoice?')), 'ghost'),
        act(t('复制', 'Duplicate'), 'duplicate', 'true', [{ action: 'flow.run', flow: 'duplicate', input: { invoice: bind('record.id') }, onSuccess: [{ action: 'go', to: '/i/{{result.id}}' }] }], 'ghost'),
        act(t('打印', 'Print'), 'print', 'true', [{ action: 'print' }]),
      ], { name: 'Actions', when: SCREEN, style: { base: { gap: 8, alignItems: 'center', flexWrap: 'wrap' } } }),
      // the paper
      n('Box', { anchor: 'paper' }, [
        n('Row', null, [
          n('Box', null, [
            n('Text', { text: expr('(biz && biz.name) || user.name') }, null, { style: { base: { fontSize: 18, fontWeight: '700' } } }),
            n('Text', { text: '{{ biz.address }}' }, null, { when: expr('biz && biz.address'), style: { base: { fontSize: 13, ...muted } } }),
            n('Text', { text: '{{ biz.email }}' }, null, { when: expr('biz && biz.email'), style: { base: { fontSize: 13, ...muted } } }),
          ], { style: { base: { flex: 1, gap: 2 } } }),
          n('Box', null, [
            n('Text', { text: t('发票', 'INVOICE') }, null, { style: { base: { fontSize: 22, fontWeight: '800', letterSpacing: 2, color: '$brand', textAlign: 'right' } } }),
            n('Text', { text: '{{ record.number }}', anchor: 'number' }, null, { style: { base: { fontSize: 15, fontWeight: '600', textAlign: 'right' } } }),
            n('Row', null, [statusChip('record', 'status')], { style: { base: { justifyContent: 'flex-end' } } }),
          ], { style: { base: { gap: 4 } } }),
        ], { style: { base: { gap: 16, alignItems: 'flex-start', flexWrap: 'nowrap' } } }),
        n('Row', null, [
          n('Box', null, [
            n('Text', { text: t('开给', 'Bill to') }, null, { style: { base: { fontSize: 12, ...muted } } }),
            n('Text', { text: '{{ cust.name }}', anchor: 'customer' }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
            n('Text', { text: '{{ cust.address }}' }, null, { when: expr('cust && cust.address'), style: { base: { fontSize: 13 } } }),
            n('Text', { text: '{{ cust.email }}' }, null, { when: expr('cust && cust.email'), style: { base: { fontSize: 13, ...muted } } }),
          ], { style: { base: { flex: 1, gap: 2 } } }),
          n('Box', null, [
            n('Text', { text: expr("(lang == 'zh' ? '开票日期 ' : 'Issued ') + (record.issued || '')") }, null, { style: { base: { fontSize: 13, textAlign: 'right' } } }),
            n('Text', { text: expr("(lang == 'zh' ? '到期日 ' : 'Due ') + (record.due || '')") }, null, { style: { base: { fontSize: 13, textAlign: 'right' } } }),
            n('Text', { text: expr("(lang == 'zh' ? '付款日期 ' : 'Paid on ') + record.paid_on"), anchor: 'paid-on' }, null, { when: expr('record.paid_on'), style: { base: { fontSize: 13, textAlign: 'right', color: '$good' } } }),
          ], { style: { base: { gap: 2 } } }),
        ], { style: { base: { gap: 16, alignItems: 'flex-start', flexWrap: 'nowrap' } } }),
        n('Box', null, [
          lineRow([cell("lang == 'zh' ? '项目' : 'Item'", 4, false, true), cell("lang == 'zh' ? '数量' : 'Qty'", 1, true, true), cell("lang == 'zh' ? '单价' : 'Price'", 2, true, true), cell("lang == 'zh' ? '金额' : 'Amount'", 2, true, true)], true),
          n('List', { items: bind('record.lines'), layout: 'list', gap: 0, pager: 'none' }, null, {
            name: 'Lines',
            slots: {
              item: [lineRow([cell('item.item', 4), cell('item.qty', 1, true), cell(MONEY('item.price'), 2, true), cell(MONEY('item.qty * item.price'), 2, true)])],
              empty: [n('Text', { text: t('还没有明细。', 'No lines yet.') }, null, { style: { base: { ...muted, paddingVertical: 8 } } })],
            },
          }),
        ], { name: 'Lines' }),
        n('Box', null, [
          total(t('小计', 'Subtotal'), MONEY('record.subtotal'), 'subtotal'),
          total(expr("(lang == 'zh' ? '税 ' : 'Tax ') + (record.tax_rate || 0) + '%'"), MONEY('record.tax'), 'tax'),
          total(t('合计', 'Total'), MONEY('record.total'), 'total', true),
        ], { style: { base: { gap: 6 } } }),
        n('Text', { text: '{{ record.note }}', anchor: 'note' }, null, { when: expr('record.note'), style: { base: { fontSize: 13 } } }),
        n('Text', { text: '{{ biz.terms }}' }, null, { when: expr('biz && biz.terms'), style: { base: { fontSize: 12, ...muted } } }),
      ], { name: 'Paper', style: { base: { gap: 20, padding: 24, borderRadius: 12, borderWidth: 1, borderColor: '$separator', backgroundColor: '$bg' } } }),
      // what happened to it (not printed)
      n('Box', null, [
        n('Heading', { text: t('历史', 'History'), level: 4 }),
        n('List', { items: bind('changes'), layout: 'list', gap: 0, pager: 'none' }, null, {
          name: 'History',
          slots: {
            item: [n('Box', { anchor: 'h-{{index}}' }, [
              n('Text', { text: expr("date(item.at, 'YYYY-MM-DD HH:mm') + ' · ' + (item.by ? item.by.name : (lang == 'zh' ? '系统' : 'the server')) + ' · ' + (item.action == 'create' ? (lang == 'zh' ? '创建' : 'created') : item.action == 'delete' ? (lang == 'zh' ? '删除' : 'deleted') : (lang == 'zh' ? '修改' : 'changed'))") }, null, { style: { base: { fontSize: 12, ...muted } } }),
              n('Text', { text: '{{ item.text }}' }, null, { when: expr("item.action == 'update'"), style: { base: { fontSize: 13 } } }),
            ], { style: { base: { gap: 2, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          },
        }),
      ], { name: 'History', when: SCREEN, style: { base: { gap: 8 } } }),
    ], 'Invoice', 860),
  ], {
    access: LOGIN,
    meta: { title: bind('record.number') },
    data: {
      record: { from: 'collection', collection: 'invoice', id: bind('params.id'), notFound: true },
      cust: { from: 'collection', collection: 'customer', id: bind('record.customer') },
      biz: BIZ,
      changes: { from: 'history', collection: 'invoice', id: bind('params.id'), limit: 30 },
    } as any,
  });
};

// ---- customers

const customersPage = (): PageDoc => {
  start();
  return page('customers', '/customers', [
    section([
      n('Heading', { text: t('客户', 'Customers'), level: 2 }),
      n('List', { items: bind('people.items'), layout: 'list', gap: 0, pager: 'none' }, null, {
        name: 'Customers',
        slots: {
          item: [n('Row', { anchor: 'cust-{{item.id}}' }, [
            n('Box', null, [
              n('Text', { text: '{{ item.name }}' }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
              n('Text', { text: expr("(item.email || '') + (lang == 'zh' ? ' · 发票 ' : ' · invoices: ') + (item.invoices || 0)") }, null, { style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 2 } } }),
            n('Text', { text: expr(`item.owed ? ${MONEY('item.owed')} : ''`) }, null, { style: { base: { fontWeight: '600', color: '$brand' } } }),
          ], { events: go('/c/{{item.id}}'), style: { base: { gap: 12, alignItems: 'center', flexWrap: 'nowrap', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          empty: [n('Text', { text: t('还没有客户。', 'No customers yet.'), anchor: 'customers-empty' }, null, { style: { base: muted } })],
        },
      }),
      n('Box', null, [
        n('Heading', { text: t('加客户', 'Add a customer'), level: 4 }),
        n('Form', { collection: 'customer', anchor: 'customer-form' }, [
          n('FormField', { field: 'name' }),
          n('FormField', { field: 'email' }),
          n('FormField', { field: 'address', kind: 'lines', rows: 2 }),
          n('FormSubmit', { text: t('添加', 'Add') }),
        ], { name: 'Add', events: { success: [{ action: 'toast', text: t('加好了', 'Added'), kind: 'success' }, { action: 'reload' }] } }),
      ], { name: 'Add a customer', style: { base: { ...card } } }),
    ], 'Customers', 760),
  ], {
    access: LOGIN,
    meta: { title: t('客户', 'Customers') },
    data: { biz: BIZ, people: { from: 'collection', collection: 'customer', sort: ['name'], limit: 200 } } as any,
  });
};

const customerPage = (): PageDoc => {
  start();
  return page('customer', '/c/:id', [
    section([
      n('Row', null, [
        n('Heading', { text: '{{ person.name }}', level: 2, anchor: 'c-name' }, null, { style: { base: { flex: 1 } } }),
        n('Button', { text: t('开发票', 'New invoice'), anchor: 'c-new' }, null, { events: go('/new?customer={{person.id}}') }),
      ], { style: { base: { alignItems: 'center', flexWrap: 'nowrap', gap: 12 } } }),
      n('Text', { text: expr(`(lang == 'zh' ? '未付 ' : 'Owed ') + ${MONEY('person.owed || 0')}`), anchor: 'c-owed' }, null, { style: { base: { fontSize: 15, color: '$brand' } } }),
      invoiceList('theirs.items', 'Theirs', t('还没有发票。', 'No invoices yet.'), 'none'),
      n('Box', null, [
        n('Heading', { text: t('联系方式', 'Details'), level: 4 }),
        n('Form', { collection: 'customer', id: bind('person.id'), values: bind('person'), reset: false, anchor: 'c-form' }, [
          n('FormField', { field: 'name' }),
          n('FormField', { field: 'email' }),
          n('FormField', { field: 'address', kind: 'lines', rows: 2 }),
          n('FormSubmit', { text: t('保存', 'Save') }),
        ], { events: { success: [{ action: 'toast', text: t('保存了', 'Saved'), kind: 'success' }, { action: 'reload' }] } }),
      ], { name: 'Details', style: { base: { ...card } } }),
    ], 'Customer', 760),
  ], {
    access: LOGIN,
    meta: { title: bind('person.name') },
    data: {
      biz: BIZ,
      person: { from: 'collection', collection: 'customer', id: bind('params.id'), notFound: true },
      theirs: { from: 'collection', collection: 'invoice', filter: { customer: bind('params.id') }, sort: ['-id'], limit: 50, expand: ['customer'] },
    } as any,
  });
};

// ---- settings: the business on the invoices (made by the first invoice, or here)

const settingsPage = (): PageDoc => {
  start();
  return page('settings', '/settings', [
    section([
      n('Heading', { text: t('设置', 'Settings'), level: 2 }),
      n('Text', { text: t('发票上写的商家信息、税率和编号。', 'What the invoices say about you, the tax rate and the numbers.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('Form', { collection: 'profile', id: bind('biz.id'), values: bind('biz'), reset: false, anchor: 'settings-form' }, [
        n('FormField', { field: 'name' }),
        n('FormField', { field: 'address', kind: 'lines', rows: 3 }),
        n('FormField', { field: 'email' }),
        n('Row', null, [
          n('FormField', { field: 'tax_rate' }, null, { style: { base: { flex: 1 } } }),
          n('FormField', { field: 'currency' }, null, { style: { base: { flex: 1 } } }),
          n('FormField', { field: 'prefix' }, null, { style: { base: { flex: 1 } } }),
        ], { style: { base: { gap: 12 } } }),
        n('FormField', { field: 'terms' }),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'Business', when: expr('biz'), events: { success: [{ action: 'toast', text: t('保存了', 'Saved'), kind: 'success' }] } }),
      n('Button', { text: t('开始设置', 'Set up'), anchor: 'setup' }, null, {
        when: expr('!biz'),
        events: { press: [{ action: 'flow.run', flow: 'setup', onSuccess: [{ action: 'reload' }] }] },
      }),
    ], 'Settings', 640),
  ], { access: LOGIN, meta: { title: t('设置', 'Settings') }, data: { biz: BIZ } as any });
};

// ---- the account of a member

const accountForm = (kind: string, fields: string[], submit: Value, events: ActionDef[]) =>
  n('Form', { account: kind }, [...fields.map((f) => n('FormField', { field: f })), n('FormSubmit', { text: submit })], { events: { success: events } });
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
      n('Link', { text: t('商家设置 →', 'Settings →'), to: '/settings' }),
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], { access: LOGIN, meta: { title: t('我的账号', 'My account') } });
};

const notFound = (): PageDoc => {
  start();
  return page('404', '/404', [narrow([n('Heading', { text: t('没有这个页面', 'No such page'), level: 2 }), n('Link', { text: t('回首页', 'Home'), to: '/' })], 'Not found')], { meta: { title: t('没有这个页面', 'No such page') } });
};

/** the site of new invoices: no records (each member's are their own; sample fills in examples) */
export const invoiceSite = async (): Promise<CmsBundle> => {
  const pages = [header(), footer(), frame(), home(), invoicesPage(), newPage(), editPage(), invoicePage(), customersPage(), customerPage(), settingsPage(), loginPage(), registerPage(), accountPage(), notFound()];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [profile, customer, invoice],
    flows: [newInvoice, setStatus, duplicate, sample, setup],
    packages: [{ name: 'invoices', label: 'Invoices', version: '1.0.0', site: true }],
  };
};
