// The shop that a new installation starts with (CmsApi seedBundle): its collections, flows, pages, the menu, the
// tables and what can be booked. Everything here is changed in the designer afterwards (/admin › Site); this file is
// only the start.
//
// Collections: category, product (with its options: specs), dining_table (each with the code of its QR code),
// orders (a pickup number of the day, the lines priced by the server, a status), order_line (a line of an order: what
// sold most), points, service and booking. No code of the app: the cart is local.cart on the device (the action list),
// the order is priced by the flow place_order, the numbers of today are counts and sums (aggregate), an order and a
// table are found by their codes (key), the points are a flow on a change of an order.
// Pages for customers: home, the menu, a table (/t/:token), the cart (the order), an order (/o/:code, it follows the
// kitchen), booking, my orders, sign in / up, the account. For the staff (members with the role staff): the kitchen
// (new, cooking, ready), today's orders, the bookings, the menu (sold out), the tables (QR codes), the numbers of today.

import type { CmsBundle, CollectionDef, FlowDef } from 'lupine.cms/api';
import type { ActionDef, CmsNode, PageDoc, SiteInfo, Value } from 'lupine.cms';
import { below, doc, from, go, n, start, t } from 'lupine.cms/templates';

const bind = (p: string): Value => ({ $bind: p });
const expr = (e: string): Value => ({ $expr: e });
const container = { maxWidth: 1080, width: '100%', alignSelf: 'center', paddingHorizontal: 16 };
const muted = { color: '$textSecondary' };
const card = { padding: 14, gap: 6, borderRadius: 12, borderWidth: 1, borderColor: '$separator', backgroundColor: '$bgElevated' };
const flowRun = (flow: string, input: { [k: string]: Value }, onSuccess: ActionDef[], confirm?: Value): ActionDef[] => [{ action: 'flow.run', flow, input, onSuccess, ...(confirm ? { confirm } : {}) }];
const STAFF = ['staff', 'admin'];

// ---- the site

const site: SiteInfo = {
  langs: ['zh', 'en'],
  langNames: { zh: '中文', en: 'English' },
  name: t('露平咖啡', 'Lupine Coffee'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#9a5b2f', dark: '#e0a070' },
    brandSoft: { light: '#f6ece3', dark: '#3a2618' },
    primary: { light: '#9a5b2f', dark: '#e0a070' },
    onPrimary: { light: '#ffffff', dark: '#1b1b1d' },
  },
  texts: {
    address: t('湖滨区花园路 88 号', '88 Garden Road, Lake District'),
    hours: t('周一至周五 7:30–20:00，周末 9:00–21:00', 'Mon–Fri 7:30–20:00, weekends 9:00–21:00'),
    phone: t('+86 21 5555 0188', '+86 21 5555 0188'),
  },
};

// ---- collections

const STATUS = [
  { value: 'new', label: t('新订单', 'New') },
  { value: 'cooking', label: t('制作中', 'Being made') },
  { value: 'ready', label: t('可取餐', 'Ready') },
  { value: 'done', label: t('已完成', 'Done') },
  { value: 'cancelled', label: t('已取消', 'Cancelled') },
];
const TIMES = Array.from({ length: 21 }, (_, i) => {
  const h = 10 + Math.floor(i / 2);
  const v = `${h}:${i % 2 ? '30' : '00'}`;
  return { value: v, label: v };
});

const category: CollectionDef = {
  name: 'category',
  label: t('分类', 'Categories'),
  titleField: 'name',
  sort: ['sort'],
  fields: [
    { name: 'name', type: 'i18n', label: t('名称', 'Name'), required: true, max: 40 },
    { name: 'emoji', type: 'text', label: t('图标（emoji）', 'Icon (an emoji)'), max: 8 },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
  ],
  access: { list: [{ roles: ['public'] }], get: [{ roles: ['public'] }] },
};

const product: CollectionDef = {
  name: 'product',
  label: t('商品', 'Products'),
  titleField: 'name',
  sort: ['sort', 'id'],
  fields: [
    { name: 'name', type: 'i18n', label: t('名称', 'Name'), required: true, max: 60 },
    { name: 'description', type: 'i18n', label: t('介绍', 'Description'), max: 200 },
    { name: 'price', type: 'number', label: t('价格', 'Price'), required: true, min: 0 },
    { name: 'emoji', type: 'text', label: t('图标（emoji）', 'Icon (an emoji)'), max: 8 },
    { name: 'image', type: 'image', label: t('图片', 'Picture') },
    { name: 'category', type: 'ref', ref: 'category', label: t('分类', 'Category') },
    { name: 'popular', type: 'bool', label: t('首页推荐', 'On the home page'), default: false },
    { name: 'sold_out', type: 'bool', label: t('售罄', 'Sold out'), default: false },
    { name: 'on', type: 'bool', label: t('上架', 'On sale'), default: true },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
    {
      name: 'specs', type: 'json', label: t('规格', 'Options'),
      hint: t('[{ "name": {"zh":"杯型","en":"Size"}, "options": [{ "name": {"zh":"中杯","en":"Regular"} }, { "name": {"zh":"大杯","en":"Large"}, "price": 3 }] }]', '[{ "name": {"en":"Size"}, "options": [{ "name": {"en":"Regular"} }, { "name": {"en":"Large"}, "price": 3 }] }]'),
    },
  ],
  access: {
    list: [{ roles: ['public'], filter: { on: true } }, { roles: STAFF }],
    get: [{ roles: ['public'], filter: { on: true } }, { roles: STAFF }],
    update: [{ roles: STAFF, fields: ['sold_out'] }],
  },
};

const diningTable: CollectionDef = {
  name: 'dining_table',
  label: t('桌子', 'Tables'),
  titleField: 'name',
  sort: ['name'],
  fields: [
    { name: 'name', type: 'text', label: t('名称', 'Name'), required: true, max: 20 },
    { name: 'seats', type: 'int', label: t('座位', 'Seats'), default: 4 },
    { name: 'token', type: 'text', label: t('桌码', 'Code'), required: true, unique: true, max: 40, hint: t('二维码里的地址：/t/桌码', 'The address in its QR code: /t/<code>') },
    { name: 'on', type: 'bool', label: t('使用中', 'In use'), default: true },
  ],
  // the staff print their QR codes; a guest finds one by its code (the page /t/:token): its name, of a table in use
  access: { list: [{ roles: STAFF }], get: [{ roles: STAFF }] },
  byKey: { field: 'token', fields: ['name', 'seats', 'token', 'on'] },
};

const orders: CollectionDef = {
  name: 'orders',
  label: t('订单', 'Orders'),
  titleField: 'number',
  sort: ['-created_at'],
  fields: [
    { name: 'number', type: 'int', label: t('取餐号', 'Number') },
    { name: 'code', type: 'text', label: t('查询码', 'Code'), unique: true, max: 32 },
    { name: 'kind', type: 'select', label: t('用餐方式', 'For'), default: 'away', options: [{ value: 'here', label: t('堂食', 'Here') }, { value: 'away', label: t('外带', 'To go') }] },
    { name: 'table', type: 'text', label: t('桌号', 'Table'), max: 20 },
    { name: 'name', type: 'text', label: t('称呼', 'Name'), required: true, max: 30 },
    { name: 'phone', type: 'text', label: t('电话', 'Phone'), max: 30 },
    { name: 'note', type: 'longtext', label: t('备注', 'Note'), max: 200, hint: t('少冰、打包…', 'Less ice, a bag …') },
    { name: 'items', type: 'json', label: t('明细', 'Lines'), hint: t('[{ product, name, optionNames, qty, price, sum }]（服务器写）', '[{ product, name, optionNames, qty, price, sum }] (by the server)') },
    { name: 'coupon', type: 'text', label: t('优惠码', 'Coupon'), max: 30 },
    { name: 'discount', type: 'number', label: t('优惠', 'Discount'), hint: t('优惠码减掉的钱（服务器写）', 'What the coupon took off (by the server)') },
    { name: 'total', type: 'number', label: t('合计', 'Total') },
    { name: 'status', type: 'select', label: t('状态', 'Status'), default: 'new', options: STATUS },
    { name: 'points', type: 'int', label: t('积分', 'Points'), hint: t('取餐后给会员的积分（服务器写）', 'Given to the member once it is picked up (by the server)') },
    { name: 'paid', type: 'bool', label: t('已在线付款', 'Paid online'), default: false, hint: t('付款成功后由流程 order_paid 写', 'Written by the flow order_paid when it is paid') },
  ],
  access: {
    // a member: their own orders; the staff: all
    list: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['created_at', 'number', 'code', 'kind', 'table', 'items', 'discount', 'total', 'status', 'points'] }, { roles: STAFF }],
    get: [{ roles: ['login'], filter: { created_by: '$USER' } }, { roles: STAFF }],
  },
  // the page of an order by its code (/o/<code>), for whoever ordered it, with or without an account
  byKey: { field: 'code', fields: ['code', 'number', 'kind', 'table', 'items', 'coupon', 'discount', 'total', 'status', 'note', 'paid', 'created_at'] },
};

/** a line of an order (also in orders.items): what sold most is counted from these */
const orderLine: CollectionDef = {
  name: 'order_line',
  label: t('订单明细', 'Order lines'),
  titleField: 'product',
  sort: ['-created_at'],
  fields: [
    { name: 'order', type: 'ref', ref: 'orders', label: t('订单', 'Order'), required: true },
    { name: 'product', type: 'ref', ref: 'product', label: t('商品', 'Product'), required: true },
    { name: 'qty', type: 'int', label: t('数量', 'Quantity') },
    { name: 'sum', type: 'number', label: t('金额', 'Sum') },
    { name: 'cancelled', type: 'bool', label: t('已取消', 'Cancelled'), default: false },
  ],
  access: { list: [{ roles: STAFF }] },
};

/** a coupon: a code that takes some off an order (an amount, a percent, or both) from some total on, between two days,
 * so many times. The staff make them in /admin; the flow place_order checks one and counts its uses. */
const coupon: CollectionDef = {
  name: 'coupon',
  label: t('优惠码', 'Coupons'),
  titleField: 'code',
  sort: ['-created_at'],
  fields: [
    { name: 'code', type: 'text', label: t('优惠码', 'Code'), required: true, unique: true, max: 30, hint: t('大写字母和数字：WELCOME5', 'Capitals and digits: WELCOME5') },
    { name: 'title', type: 'i18n', label: t('说明', 'What it is'), max: 60 },
    { name: 'amount', type: 'number', label: t('减多少钱', 'Money off'), min: 0, default: 0 },
    { name: 'percent', type: 'number', label: t('打折（减百分之几）', 'Percent off'), min: 0, max: 100, default: 0 },
    { name: 'min_total', type: 'number', label: t('满多少可用', 'From a total of'), min: 0, default: 0 },
    { name: 'from', type: 'date', label: t('开始日期', 'From') },
    { name: 'to', type: 'date', label: t('结束日期', 'Until') },
    { name: 'max_uses', type: 'int', label: t('最多用几次', 'At most so many times'), default: 0, hint: t('0：不限', '0: no limit') },
    { name: 'uses', type: 'int', label: t('已用次数', 'Used'), default: 0 },
    { name: 'on', type: 'bool', label: t('可用', 'On'), default: true },
  ],
  access: { list: [{ roles: STAFF }], get: [{ roles: STAFF }] },
};

/** the points of the members: an order picked up gives them (the flow give_points); editors may change them here */
const points: CollectionDef = {
  name: 'points',
  label: t('会员积分', 'Points'),
  titleField: 'member',
  fields: [
    { name: 'member', type: 'text', label: t('会员', 'Member'), required: true, unique: true, max: 20, hint: t('会员的编号：m 加数字（网站 › 会员）', 'The id of the member: m and a number (Site › Members)') },
    { name: 'points', type: 'int', label: t('积分', 'Points'), default: 0 },
  ],
  access: { list: [{ roles: ['login'], filter: { member: '$USER' } }], get: [{ roles: ['login'], filter: { member: '$USER' } }] },
};

const service: CollectionDef = {
  name: 'service',
  label: t('可预约的', 'Services'),
  titleField: 'name',
  sort: ['sort', 'id'],
  fields: [
    { name: 'name', type: 'i18n', label: t('名称', 'Name'), required: true, max: 60 },
    { name: 'description', type: 'i18n', label: t('介绍', 'Description'), max: 200 },
    { name: 'minutes', type: 'int', label: t('时长（分钟）', 'Minutes'), default: 60 },
    { name: 'price', type: 'number', label: t('价格', 'Price'), default: 0, min: 0 },
    { name: 'emoji', type: 'text', label: t('图标（emoji）', 'Icon (an emoji)'), max: 8 },
    { name: 'on', type: 'bool', label: t('开放预约', 'Open'), default: true },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
  ],
  access: { list: [{ roles: ['public'], filter: { on: true } }], get: [{ roles: ['public'], filter: { on: true } }] },
};

const booking: CollectionDef = {
  name: 'booking',
  label: t('预约', 'Bookings'),
  titleField: 'name',
  sort: ['day', 'time'],
  fields: [
    { name: 'service', type: 'ref', ref: 'service', label: t('项目', 'What'), required: true },
    { name: 'day', type: 'date', label: t('日期', 'Day'), required: true },
    { name: 'time', type: 'select', label: t('时间', 'Time'), required: true, options: TIMES },
    { name: 'people', type: 'int', label: t('人数', 'People'), default: 2, min: 1, max: 20 },
    { name: 'name', type: 'text', label: t('称呼', 'Name'), required: true, max: 30 },
    { name: 'phone', type: 'text', label: t('电话', 'Phone'), required: true, max: 30 },
    { name: 'note', type: 'longtext', label: t('备注', 'Note'), max: 200 },
    { name: 'status', type: 'select', label: t('状态', 'Status'), default: 'new', options: [{ value: 'new', label: t('待确认', 'To confirm') }, { value: 'confirmed', label: t('已确认', 'Confirmed') }, { value: 'cancelled', label: t('已取消', 'Cancelled') }] },
  ],
  access: {
    list: [{ roles: ['login'], filter: { created_by: '$USER' } }, { roles: STAFF }],
    get: [{ roles: ['login'], filter: { created_by: '$USER' } }, { roles: STAFF }],
  },
};

// ---- flows

/** a coupon (input.coupon) for an order of vars.sub: one that is on, between its days, not used up, from its total on;
 * vars.off is what it takes off (0 without a code), never more than the order */
const couponSteps = (): FlowDef['steps'] => [
  { id: 'off', type: 'set', opts: { name: 'off', value: 0 } },
  {
    id: 'coupon', type: 'if', opts: { cond: expr('!!trim(input.coupon)') },
    steps: [
      { id: 'c', type: 'record.get', opts: { collection: 'coupon', filter: { code: '{{ upper(trim(input.coupon)) }}', on: true } } },
      {
        id: 'real', type: 'check.rule',
        opts: {
          cond: expr('!!steps.c && (!steps.c.from || steps.c.from <= today()) && (!steps.c.to || steps.c.to >= today()) && (!steps.c.max_uses || steps.c.uses < steps.c.max_uses)'),
          field: 'coupon', message: t('这个优惠码不能用', 'This coupon can\'t be used'),
        },
      },
      { id: 'enough', type: 'check.rule', opts: { cond: expr('vars.sub >= (steps.c.min_total || 0)'), field: 'coupon', message: t('满 {{steps.c.min_total}} 元才能用这个优惠码', 'This coupon is for orders of {{steps.c.min_total}} or more') } },
      { id: 'took', type: 'set', opts: { name: 'off', value: '{{ round(min(vars.sub, (steps.c.amount || 0) + vars.sub * (steps.c.percent || 0) / 100), 2) }}' } },
    ],
  },
];

/** an order: the server prices the cart (whatever the app sent as prices does not count: products on sale and not sold
 * out, each option by its place), gives it the next number of the day, saves it with its lines; the page goes to
 * /o/<code>. The cart (local.cart) has lines { product, qty, options } (and what the app shows: name, price …). */
const placeOrder: FlowDef = {
  name: 'place_order',
  label: t('下单', 'Place an order'),
  trigger: { type: 'form' },
  access: { roles: ['public'] },
  collection: 'orders',
  input: [{ name: 'items', type: 'json' }, { name: 'table' }, { name: 'kind' }, { name: 'name' }, { name: 'phone' }, { name: 'note' }, { name: 'coupon' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['name'] } },
    { id: 'some', type: 'check.rule', opts: { cond: expr('len(input.items) > 0 && len(input.items) <= 50'), field: 'items', message: t('购物车是空的', 'The cart is empty') } },
    { id: 'products', type: 'record.list', opts: { collection: 'product', filter: { id: { _in: '{{ pluck(input.items, "product") }}' } }, limit: 100 } },
    {
      id: 'lines', type: 'loop',
      opts: { list: '{{input.items}}', as: 'line', collect: '{{ { product: vars.p.id, name: vars.p.name, optionNames: vars.names, qty: vars.qty, price: vars.unit, sum: round(vars.unit * vars.qty, 2) } }}' },
      steps: [
        { id: 'p', type: 'set', opts: { name: 'p', value: '{{ lookup(steps.products, "id", number(line.product)) }}' } },
        { id: 'qty', type: 'set', opts: { name: 'qty', value: '{{ floor(line.qty) }}' } },
        { id: 'sold', type: 'check.rule', opts: { cond: expr('vars.p && vars.p.on'), field: 'items', message: t('购物车里有已经下架的东西，请去掉', 'Something in the cart is no longer sold: take it out') } },
        { id: 'left', type: 'check.rule', opts: { cond: expr('!vars.p.sold_out'), field: 'items', message: t('{{vars.p.name.zh}} 卖完了', '{{vars.p.name.en}} is sold out') } },
        { id: 'many', type: 'check.rule', opts: { cond: expr('vars.qty >= 1 && vars.qty <= 99'), field: 'items', message: t('数量不对', 'A wrong quantity') } },
        // the option of each spec by its place (one that isn't there: the first), its names, the price with them
        { id: 'k', type: 'set', opts: { name: 'k', value: '{{ map(vars.p.specs, "options[number(line.options[index] ?? initial ?? 0)] ? number(line.options[index] ?? initial ?? 0) : 0") }}' } },
        { id: 'names', type: 'set', opts: { name: 'names', value: '{{ map(vars.p.specs, "options[vars.k[index]].name") }}' } },
        { id: 'unit', type: 'set', opts: { name: 'unit', value: '{{ round(vars.p.price + sumOf(vars.p.specs, "options[vars.k[index]].price ?? 0"), 2) }}' } },
      ],
    },
    { id: 'sub', type: 'set', opts: { name: 'sub', value: '{{ round(sumOf(steps.lines, "sum"), 2) }}' } },
    ...couponSteps(),
    { id: 'number', type: 'counter.next', opts: { name: 'pickup-{{today()}}' } },
    {
      id: 'save', type: 'record.create',
      opts: {
        collection: 'orders',
        data: {
          number: { $bind: 'steps.number' },
          code: { $expr: 'code(10)' },
          kind: { $expr: "input.table ? 'here' : (input.kind || 'away')" },
          table: '{{input.table}}',
          name: '{{input.name}}',
          phone: '{{input.phone}}',
          note: '{{input.note}}',
          items: { $bind: 'steps.lines' },
          coupon: { $expr: "vars.off > 0 ? upper(trim(input.coupon)) : ''" },
          discount: { $bind: 'vars.off' },
          total: { $expr: 'round(vars.sub - vars.off, 2)' },
          status: 'new',
        },
      },
    },
    {
      id: 'each', type: 'loop', opts: { list: '{{steps.lines}}' },
      steps: [{ id: 'line', type: 'record.create', opts: { collection: 'order_line', data: { order: { $bind: 'steps.save.id' }, product: { $bind: 'item.product' }, qty: { $bind: 'item.qty' }, sum: { $bind: 'item.sum' } } } }],
    },
    // one more use of the coupon
    { id: 'used', type: 'if', opts: { cond: expr('vars.off > 0') }, steps: [{ id: 'use', type: 'record.update', opts: { collection: 'coupon', id: { $bind: 'steps.c.id' }, data: { uses: { _inc: 1 } } } }] },
    { id: 'answer', type: 'respond', opts: { value: { code: { $bind: 'steps.save.code' }, number: { $bind: 'steps.save.number' } } } },
  ],
};

const orderStatus: FlowDef = {
  name: 'order_status',
  label: t('改订单状态', 'Change the status of an order'),
  trigger: { type: 'manual' },
  access: { roles: STAFF },
  input: [{ name: 'id', type: 'int' }, { name: 'status' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['id', 'status'] } },
    { id: 'save', type: 'record.update', opts: { collection: 'orders', id: { $bind: 'input.id' }, data: { status: '{{input.status}}' } } },
    // a member's order is ready: a notice (on the bell, and the page of the order follows by itself)
    {
      id: 'ready', type: 'if', opts: { cond: expr("input.status == 'ready' && !!steps.save.created_by") },
      steps: [{ id: 'tell', type: 'notify', opts: { to: '{{steps.save.created_by}}', title: t('{{steps.save.number}} 号可以取餐了', 'Order {{steps.save.number}} is ready'), link: '/o/{{steps.save.code}}' } }],
    },
    // a cancelled order does not count in what sold most
    {
      id: 'cancel', type: 'if', opts: { cond: expr("input.status == 'cancelled'") },
      steps: [
        { id: 'lines', type: 'record.list', opts: { collection: 'order_line', filter: { order: '{{input.id}}' }, limit: 100 } },
        { id: 'each', type: 'loop', opts: { list: '{{steps.lines}}' }, steps: [{ id: 'off', type: 'record.update', opts: { collection: 'order_line', id: { $bind: 'item.id' }, data: { cancelled: true } } }] },
      ],
    },
  ],
};

/**
 * paying online: whoever has the code of an order (its page) asks for a payment of its total (from the order, not the
 * page); the page opens the address; when it is paid, order_paid marks it paid (the page follows: live)
 */
const payOrder: FlowDef = {
  name: 'pay_order',
  label: t('在线付款', 'Pay online'),
  trigger: { type: 'manual' },
  access: { roles: ['public'] },
  // lang: the language of the page (the payment's title, and the page of the order after it, in it)
  input: [{ name: 'code' }, { name: 'lang' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['code'] } },
    { id: 'order', type: 'record.get', opts: { collection: 'orders', filter: { code: '{{input.code}}' } } },
    { id: 'nothing', type: 'if', opts: { cond: expr("!steps.order || steps.order.paid || steps.order.status == 'cancelled'") }, steps: [{ id: 'no', type: 'reject', opts: { message: t('这个订单不用付款。', 'There is nothing to pay for this order.') } }] },
    { id: 'pay', type: 'payment.create', opts: { amount: '{{steps.order.total}}', currency: 'CNY', title: t('露平咖啡 {{steps.order.number}} 号', 'Lupine Coffee, order {{steps.order.number}}'), collection: 'orders', id: '{{steps.order.id}}', flow: 'order_paid', lang: '{{input.lang}}', back: "{{ input.lang && input.lang != 'zh' ? '/' + input.lang : '' }}/o/{{steps.order.code}}" } },
    { id: 'answer', type: 'respond', opts: { value: { url: { $bind: 'steps.pay.url' } } } },
  ],
};
/** a payment of an order went through (run as the server): the order is paid; a member is told */
const orderPaid: FlowDef = {
  name: 'order_paid',
  label: t('订单已付款', 'An order is paid'),
  trigger: { type: 'manual' },
  input: [{ name: 'id', type: 'int' }, { name: 'payment' }],
  steps: [
    { id: 'save', type: 'record.update', opts: { collection: 'orders', id: { $bind: 'input.id' }, data: { paid: true } } },
    {
      id: 'member', type: 'if', opts: { cond: expr('!!steps.save.created_by') },
      steps: [{ id: 'tell', type: 'notify', opts: { to: '{{steps.save.created_by}}', title: t('{{steps.save.number}} 号已付款 {{money(input.payment.amount)}}', 'Order {{steps.save.number}} is paid: {{money(input.payment.amount)}}'), link: '/o/{{steps.save.code}}', me: true } }],
    },
  ],
};

/** the screen by the counter: the numbers of today being made and ready (no names: a flow gives only these) */
const board: FlowDef = {
  name: 'board',
  label: t('叫号屏', 'The board'),
  trigger: { type: 'manual' },
  access: { roles: ['public'] },
  steps: [
    { id: 'list', type: 'record.list', opts: { collection: 'orders', filter: { created_at: { _gte: '$TODAY' }, status: { _in: ['new', 'cooking', 'ready'] } }, sort: ['number'], limit: 200 } },
    { id: 'answer', type: 'respond', opts: { value: { making: { $expr: "pluck(filter(steps.list, \"status != 'ready'\"), 'number')" }, ready: { $expr: "pluck(where(steps.list, 'status', 'ready'), 'number')" } } } },
  ],
};

/** an order of a member, once it is picked up (done), gives a point for each yuan of it; once (orders.points) */
const givePoints: FlowDef = {
  name: 'give_points',
  label: t('取餐后给积分', 'Points once picked up'),
  trigger: { type: 'record.after', collection: 'orders', actions: ['update'], when: expr("input.status == 'done' && trigger.old.status != 'done' && !input.points && startsWith(string(input.created_by), 'm')") },
  steps: [
    { id: 'pts', type: 'set', opts: { name: 'pts', value: '{{ floor(input.total) }}' } },
    {
      id: 'some', type: 'if', opts: { cond: expr('vars.pts > 0') },
      steps: [
        { id: 'mark', type: 'record.update', opts: { collection: 'orders', id: '{{trigger.id}}', data: { points: { $bind: 'vars.pts' } } } },
        { id: 'add', type: 'record.save', opts: { collection: 'points', filter: { member: '{{input.created_by}}' }, data: { member: '{{input.created_by}}', points: { _inc: { $bind: 'vars.pts' } } } } },
      ],
    },
  ],
};

/** a booking: not a day gone, not more than 30 days ahead */
const makeBooking: FlowDef = {
  name: 'make_booking',
  label: t('预约', 'Book'),
  trigger: { type: 'form' },
  access: { roles: ['public'] },
  collection: 'booking',
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['service', 'day', 'time', 'name', 'phone'] } },
    { id: 'future', type: 'check.rule', opts: { cond: { $expr: 'input.day >= today()' }, field: 'day', message: t('这一天已经过去了', 'That day is gone') } },
    { id: 'save', type: 'record.create', opts: { collection: 'booking', data: { service: { $bind: 'input.service' }, day: '{{input.day}}', time: '{{input.time}}', people: { $bind: 'input.people' }, name: '{{input.name}}', phone: '{{input.phone}}', note: '{{input.note}}', status: 'new' } } },
    { id: 'answer', type: 'respond', opts: { value: { $bind: 'steps.save' } } },
  ],
};

const bookingStatus: FlowDef = {
  name: 'booking_status',
  label: t('改预约状态', 'Change the status of a booking'),
  trigger: { type: 'manual' },
  access: { roles: STAFF },
  input: [{ name: 'id', type: 'int' }, { name: 'status' }],
  steps: [{ id: 'save', type: 'record.update', opts: { collection: 'booking', id: { $bind: 'input.id' }, data: { status: '{{input.status}}' } } }],
};

const soldOut: FlowDef = {
  name: 'sold_out',
  label: t('售罄 / 有货', 'Sold out / back'),
  trigger: { type: 'manual' },
  access: { roles: STAFF },
  input: [{ name: 'id', type: 'int' }, { name: 'sold_out', type: 'bool' }],
  steps: [{ id: 'save', type: 'record.update', opts: { collection: 'product', id: { $bind: 'input.id' }, data: { sold_out: { $bind: 'input.sold_out' } } } }],
};

// ---- header, footer, frame

const MENU: [string, string, string][] = [
  ['/', '首页', 'Home'],
  ['/menu', '点单', 'Order'],
  ['/booking', '预约', 'Book'],
  ['/my', '我的', 'Mine'],
];
const menuLinks = (size = 15) => MENU.map(([to, zh, en]) => n('Link', { text: t(zh, en), to }, null, { style: { base: { fontSize: size, color: '$text' } } }));

const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '☕ 露平咖啡' : '☕ Lupine Coffee'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
      n('Row', null, menuLinks(), { visible: from('mobileAbove'), style: { base: { gap: 20, flexWrap: 'nowrap', marginLeft: 12 } } }),
      n('Spacer', { fill: true }),
      n('Link', { text: t('员工', 'Staff'), to: '/staff' }, null, { name: 'Staff', when: expr("user && (contains(user.roles, 'staff') || contains(user.roles, 'admin'))"), style: { base: { fontSize: 14 } } }),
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
    n('Text', { text: { $t: 'address' } }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
    n('Text', { text: { $t: 'hours' } }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
    n('Text', { text: t('用 lupine.cms 做的。', 'Made with lupine.cms.') }, null, { style: { base: { fontSize: 12, color: '$textTertiary', textAlign: 'center' } } }),
  ], { style: { base: { gap: 4, paddingVertical: 24, marginTop: 24, backgroundColor: '$bgSecondary' } } }));
};

// ---- the cart: local.cart on the device, lines { key, product, name, emoji, options, optionNames, price, qty }; the
// table of a guest (/t/:token): local.table { token, name, day } (for that day only)

const CART_COUNT = "sumOf(local.cart, 'qty')";
const CART_TOTAL = "sumOf(local.cart, 'price * qty')";
const AT_TABLE = 'local.table && local.table.day == today()';

/** what is in the cart, at the bottom of the window: how many, the total, a button to the cart (not on the cart page) */
const cartBar = () =>
  n('Row', { anchor: 'cart-bar' }, [
    n('Text', { text: expr(`lang == 'zh' ? '共 ' + ${CART_COUNT} + ' 件' : ${CART_COUNT} + ' ' + plural(${CART_COUNT}, 'item')`) }, null, { style: { base: { fontSize: 15 } } }),
    n('Text', { text: expr(`money(${CART_TOTAL})`), anchor: 'cart-total' }, null, { style: { base: { fontSize: 17, fontWeight: '700', flex: 1 } } }),
    n('Button', { text: t('去结算', 'Check out'), icon: '', anchor: 'cart-go' }, null, { events: go('/cart') }),
  ], {
    id: 'cartbar', name: 'Cart bar', when: expr("len(local.cart) > 0 && shown != 'cart'"),
    style: { base: { gap: 12, alignItems: 'center', flexWrap: 'nowrap', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '$bgElevated', borderTopWidth: 1, borderTopColor: '$separator' } },
  });

/** the frame: the header, the page, the footer; the cart bar stays at the bottom of the window */
const frame = (): PageDoc => {
  start();
  return doc('site', 'frame', n('Page', null, [n('Slot'), { id: 'foot', type: '$ref', ref: 'footer' }], {
    slots: { top: [{ id: 'head', type: '$ref', ref: 'header' }], bottom: [cartBar()] },
  }));
};

// ---- pieces of pages

const section = (children: CmsNode[], name?: string, width = 1080) =>
  n('Section', { width: 'contained', maxWidth: width }, children, { name, style: { base: { gap: 16, paddingVertical: 20 } } });
const page = (id: string, path: string, children: CmsNode[], extra: Partial<PageDoc> = {}, props?: { [key: string]: Value }) =>
  doc(id, 'page', n('Page', props ?? null, children), { path, ...extra });
const money = (e: string) => expr(`money(${e})`);

// A product to the cart (inside a List whose item is also called product): its price and a + button; a product with
// options (size, milk …) opens them first (state open_<id>): a Choice for each spec (state pick_<id>_<n>), how many
// (state qty_<id>), and a button with the price as they are chosen.
const PICKED = "map(product.specs, \"state['pick_' + product.id + '_' + index] ?? initial ?? 0\")";
const PICKED_NAMES = "map(product.specs, \"options[state['pick_' + product.id + '_' + index] ?? initial ?? 0].name\")";
const UNIT = "product.price + sumOf(product.specs, \"options[state['pick_' + product.id + '_' + index] ?? initial ?? 0].price ?? 0\")";
const QTY = "state['qty_' + product.id] ?? 1";
const addLine: ActionDef[] = [
  {
    action: 'list', name: 'local.cart', op: 'add', key: ['key'], sum: 'qty', max: 50,
    item: expr(`{ key: product.id + ':' + join(${PICKED}, ','), product: product.id, name: product.name, emoji: product.emoji, options: ${PICKED}, optionNames: ${PICKED_NAMES}, price: ${UNIT}, qty: ${QTY} }`),
  },
  { action: 'toast', text: t('已加入购物车', 'In the cart'), kind: 'success' },
  { action: 'set', name: 'open_{{product.id}}', value: false },
  { action: 'set', name: 'qty_{{product.id}}', value: 1 },
];
const round = { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '$primary' };
const addToCart = () =>
  n('Box', null, [
    n('Row', null, [
      n('Text', { text: money('product.price') }, null, { style: { base: { fontSize: 16, fontWeight: '700', flex: 1 } } }),
      n('Text', { text: t('售罄', 'Sold out') }, null, { when: expr('product.sold_out'), style: { base: { fontSize: 14, color: '$textTertiary' } } }),
      // without options: straight into the cart
      n('Box', { anchor: 'add-{{product.id}}' }, [n('Text', { text: '+' }, null, { style: { base: { color: '$onPrimary', fontSize: 20, lineHeight: 22, fontWeight: '700' } } })], {
        name: '+', when: expr('!product.sold_out && !len(product.specs)'), events: { press: addLine }, style: { base: round },
      }),
      // with options: they open
      n('Box', { anchor: 'add-{{product.id}}' }, [n('Text', { text: expr("state['open_' + product.id] ? '−' : '+'") }, null, { style: { base: { color: '$onPrimary', fontSize: 20, lineHeight: 22, fontWeight: '700' } } })], {
        name: '+ options', when: expr('!product.sold_out && len(product.specs)'), events: { press: [{ action: 'set', name: 'open_{{product.id}}', value: expr("!state['open_' + product.id]") }] }, style: { base: round },
      }),
    ], { style: { base: { alignItems: 'center', gap: 10, flexWrap: 'nowrap' } } }),
    n('Box', null, [
      n('List', { items: bind('product.specs'), as: 'spec', cols: 1, gap: 10, pager: false }, null, {
        slots: {
          item: [n('Choice', {
            name: 'pick_{{product.id}}_{{specIndex}}', kind: 'chips', label: expr('tr(spec.name)'), value: '{{spec.initial}}', anchor: 'opt-{{product.id}}-{{specIndex}}',
            options: expr("map(spec.options, \"{ value: index, label: tr(name) + (price ? ' +' + price : '') }\")"),
          })],
        },
      }),
      n('Row', null, [
        n('Choice', { name: 'qty_{{product.id}}', kind: 'stepper', min: 1, max: 99, anchor: 'qty-{{product.id}}' }),
        n('Spacer', { fill: true }),
        n('Button', { text: expr(`(lang == 'zh' ? '加入 ' : 'Add ') + money((${UNIT}) * (${QTY}))`), size: 'small', icon: '', anchor: 'add-{{product.id}}-ok' }, null, { events: { press: addLine } }),
      ], { style: { base: { alignItems: 'center', gap: 10, flexWrap: 'nowrap' } } }),
    ], { name: 'Options', when: expr("state['open_' + product.id]"), style: { base: { gap: 10, padding: 12, borderRadius: 10, backgroundColor: '$bgSecondary' } } }),
  ], { name: 'Add to the cart', style: { base: { gap: 10 } } });

/** a product in a grid or a list: its picture (an emoji on a tile), name, description, price and the button */
const productCard = (p = 'item') =>
  n('Box', null, [
    n('Box', null, [n('Text', { text: bind(`${p}.emoji`) }, null, { style: { base: { fontSize: 40, textAlign: 'center' } } })], {
      when: expr(`!${p}.image`), style: { base: { height: 92, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '$brandSoft' } },
    }),
    n('Image', { src: bind(`${p}.image`), ratio: 1.4 }, null, { when: expr(`${p}.image`), style: { base: { borderRadius: 10 } } }),
    n('Text', { text: bind(`${p}.name`), lines: 1 }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
    n('Text', { text: bind(`${p}.description`), lines: 2 }, null, { when: expr(`${p}.description`), style: { base: { fontSize: 13, ...muted } } }),
    n('Spacer', { fill: true }),
    addToCart(),
  ], { name: 'Product', style: { base: { ...card, gap: 8, flexGrow: 1 } } });

const productRow = (p = 'item') =>
  n('Box', null, [
    n('Box', null, [n('Text', { text: bind(`${p}.emoji`) }, null, { style: { base: { fontSize: 30 } } })], { style: { base: { width: 56, height: 56, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '$brandSoft' } } }),
    n('Box', null, [
      n('Text', { text: bind(`${p}.name`) }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
      n('Text', { text: bind(`${p}.description`), lines: 2 }, null, { when: expr(`${p}.description`), style: { base: { fontSize: 13, ...muted } } }),
      addToCart(),
    ], { style: { base: { flex: 1, gap: 4 } } }),
  ], { name: 'Product', style: { base: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '$separator' } } });

const STATUS_TEXT = "o.status == 'new' ? (lang == 'zh' ? '已下单，等待制作' : 'Ordered, waiting') : o.status == 'cooking' ? (lang == 'zh' ? '正在制作' : 'Being made') : o.status == 'ready' ? (lang == 'zh' ? '做好了，请取餐' : 'Ready: please pick it up') : o.status == 'done' ? (lang == 'zh' ? '已取餐，谢谢！' : 'Picked up. Thank you!') : (lang == 'zh' ? '已取消' : 'Cancelled')";

// ---- pages for customers

const home = (): PageDoc => {
  start();
  return page('home', '/', [
    section([
      n('Box', null, [
        n('Heading', { text: t('咖啡、茶和一点烘焙', 'Coffee, tea and a little bakery'), level: 1 }, null, { style: { base: { fontSize: 30, lineHeight: 38 } } }),
        n('Text', { text: t('在手机上点单，做好了叫号取餐；在店里扫桌上的码，直接送到桌上。', 'Order on your phone and pick it up when your number is called; scan the code on your table and it comes to you.') }, null, { style: { base: muted } }),
        n('Row', null, [
          n('Button', { text: t('开始点单', 'Order now'), icon: '', anchor: 'order-now' }, null, { events: go('/menu') }),
          n('Button', { text: t('预约', 'Book'), kind: 'secondary', icon: '' }, null, { events: go('/booking') }),
        ], { style: { base: { gap: 10 } } }),
      ], { name: 'Hero', style: { base: { gap: 12, padding: 24, borderRadius: 16, backgroundColor: '$brandSoft' } } }),
      n('Box', null, [
        n('Text', { text: t('🆕 秋季新品上市：会员每消费 1 元得 1 积分。', '🆕 The autumn menu is here. Members get a point for each 1.00.') }),
      ], { name: 'Notice', style: { base: card } }),
      n('Heading', { text: t('人气推荐', 'Popular'), level: 3 }),
      n('List', { items: bind('popular'), as: 'product', cols: 2, colsTabletAbove: 4, gap: 12, pager: false }, null, { slots: { item: [productCard()] } }),
      n('Columns', { from: 'mobileAbove', gap: 12 }, [
        n('Column', null, [n('Box', null, [n('Text', { text: t('📍 地址', '📍 Address') }, null, { style: { base: { fontWeight: '600' } } }), n('Text', { text: { $t: 'address' } }, null, { style: { base: muted } })], { style: { base: card } })]),
        n('Column', null, [n('Box', null, [n('Text', { text: t('🕘 营业时间', '🕘 Hours') }, null, { style: { base: { fontWeight: '600' } } }), n('Text', { text: { $t: 'hours' } }, null, { style: { base: muted } })], { style: { base: card } })]),
        n('Column', null, [n('Box', null, [n('Text', { text: t('📞 电话', '📞 Phone') }, null, { style: { base: { fontWeight: '600' } } }), n('Text', { text: { $t: 'phone' } }, null, { style: { base: muted } })], { style: { base: card } })]),
      ]),
    ]),
  ], {
    meta: { title: t('露平咖啡', 'Lupine Coffee'), description: t('在线点单、扫码点餐、预约', 'Order online, at your table, or book') },
    data: { popular: { from: 'collection', collection: 'product', filter: { popular: true }, sort: ['sort', 'id'], limit: 8 } },
  });
};

/** the menu: each category with its products (all products are loaded once; where() takes those of a category) */
const menuPage = (): PageDoc => {
  start();
  return page('menu', '/menu', [
    section([
      n('Heading', { text: t('菜单', 'Menu'), level: 1 }),
      n('List', { items: bind('cats'), cols: 1, gap: 8, pager: false }, null, {
        slots: {
          item: [n('Box', null, [
            n('Heading', { text: expr("item.emoji + ' ' + tr(item.name)"), level: 3 }),
            n('List', { items: expr("where(products.items, 'category', item.id)"), as: 'product', cols: 1, colsTabletAbove: 2, gap: 0, pager: false }, null, { slots: { item: [productRow()] } }),
          ], { name: 'Category', style: { base: { gap: 4, paddingVertical: 8 } } })],
        },
      }),
    ]),
  ], {
    meta: { title: t('菜单', 'Menu') },
    data: {
      cats: { from: 'collection', collection: 'category', sort: ['sort', 'id'], limit: 50 },
      products: { from: 'collection', collection: 'product', sort: ['sort', 'id'], limit: 200 },
    },
  });
};

/** /t/<token>: the QR code of a table; the orders from here go to it */
const tablePage = (): PageDoc => {
  start();
  return page('table', '/t/:token', [
    section([
      n('Box', null, [
        n('Text', { text: '🪑' }, null, { style: { base: { fontSize: 48, textAlign: 'center' } } }),
        n('Heading', { text: t('欢迎！您在 {{table.name}}', 'Welcome! You are at {{table.name}}'), level: 2 }, null, { style: { base: { textAlign: 'center' } } }),
        n('Text', { text: t('点好以后，我们把餐送到桌上。', 'Order, and we bring it to your table.') }, null, { style: { base: { ...muted, textAlign: 'center' } } }),
        n('Button', { text: t('开始点单', 'Order now'), icon: '', anchor: 'table-order' }, null, {
          events: { press: [{ action: 'set', name: 'local.table', value: expr('{ token: table.token, name: table.name, day: today() }') }, { action: 'go', to: '/menu', replace: true }] },
          style: { base: { alignSelf: 'center' } },
        }),
      ], { style: { base: { gap: 14, paddingVertical: 40, alignItems: 'stretch' } } }),
    ], 'Table', 520),
  ], { meta: { title: '{{table.name}}' }, data: { table: { from: 'collection', collection: 'dining_table', key: { value: bind('params.token') }, filter: { on: true }, fields: ['name', 'seats', 'token'], notFound: true } } });
};

/** the cart and the order: the lines of local.cart (− and + change how many; none: out), the form sends them with the
 * flow place_order (which prices them itself) */
const cartPage = (): PageDoc => {
  start();
  const qtyButton = (text: string, qty: number, anchor: string) =>
    n('Button', { text, size: 'small', kind: 'secondary', icon: '', anchor }, null, {
      events: { press: [{ action: 'list', name: 'local.cart', op: 'add', key: ['key'], sum: 'qty', item: expr(`{ key: line.key, qty: ${qty} }`) }] },
    });
  return page('cart', '/cart', [
    section([
      n('Heading', { text: t('购物车', 'Cart'), level: 1 }),
      n('List', { items: bind('local.cart'), as: 'line', cols: 1, gap: 0, pager: false, anchor: 'cart' }, null, {
        slots: {
          item: [n('Row', { anchor: 'line-{{lineIndex}}' }, [
            n('Text', { text: expr("line.emoji || '•'") }, null, { style: { base: { fontSize: 24 } } }),
            n('Box', null, [
              n('Text', { text: expr('tr(line.name)') }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
              n('Text', { text: expr("join(map(line.optionNames, 'tr(item)'), ' / ')") }, null, { when: expr('len(line.optionNames)'), style: { base: { fontSize: 13, ...muted } } }),
              n('Text', { text: money('line.price') }, null, { style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 2 } } }),
            qtyButton('−', -1, 'less-{{lineIndex}}'),
            n('Text', { text: bind('line.qty'), anchor: 'qty-line-{{lineIndex}}' }, null, { style: { base: { minWidth: 24, textAlign: 'center', fontSize: 16 } } }),
            qtyButton('+', 1, 'more-{{lineIndex}}'),
          ], { style: { base: { alignItems: 'center', gap: 10, flexWrap: 'nowrap', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          empty: [n('Text', { text: t('购物车是空的，去菜单看看吧。', 'The cart is empty: have a look at the menu.'), anchor: 'cart-empty' }, null, { style: { base: { ...muted, paddingVertical: 12 } } })],
        },
      }),
      n('Row', null, [
        n('Spacer', { fill: true }),
        n('Text', { text: t('合计', 'Total') }, null, { style: { base: muted } }),
        n('Text', { text: expr(`money(${CART_TOTAL})`), anchor: 'cart-sum' }, null, { style: { base: { fontSize: 18, fontWeight: '700' } } }),
      ], { when: expr('len(local.cart) > 0'), style: { base: { gap: 8, alignItems: 'center' } } }),
      n('Text', { text: t('桌号：{{local.table.name}}', 'Table: {{local.table.name}}'), anchor: 'cart-table' }, null, { when: expr(AT_TABLE), style: { base: { fontSize: 14, color: '$primary' } } }),
      n('Link', { text: t('‹ 继续点单', '‹ Order more'), to: '/menu' }),
      n('Box', null, [
        n('Heading', { text: t('下单', 'Order'), level: 3 }),
        n('Form', { collection: 'orders', flow: 'place_order', extra: { items: bind('local.cart'), table: expr(`${AT_TABLE} ? local.table.name : ''`) } }, [
          n('FormField', { field: 'kind', kind: 'radio' }, null, { when: expr(`!(${AT_TABLE})`) }),
          n('FormField', { field: 'name' }),
          n('FormField', { field: 'phone' }),
          n('FormField', { field: 'note', kind: 'lines', rows: 2 }),
          n('FormField', { field: 'coupon', placeholder: t('有优惠码就填上', 'A coupon, if you have one') }),
          n('Text', { text: t('到店付款，或下单后在线付款。', 'Pay in the shop, or online once it is placed.') }, null, { style: { base: { fontSize: 13, ...muted } } }),
          n('FormSubmit', { text: t('下单', 'Place the order') }),
        ], { events: { success: [{ action: 'list', name: 'local.cart', op: 'clear' }, { action: 'go', to: '/o/{{record.code}}', replace: true }] } }),
      ], { name: 'Checkout', when: expr('len(local.cart) > 0'), style: { base: { gap: 12, marginTop: 8 } } }),
    ], 'Cart', 640),
  ], { meta: { title: t('购物车', 'Cart') } });
};

/** an order, for whoever has its code: it follows the kitchen (live: the orders changed, the page loads again) */
const orderPage = (): PageDoc => {
  start();
  return page('order', '/o/:code', [
    section([
      n('Box', null, [
        n('Text', { text: t('取餐号', 'Your number') }, null, { style: { base: { ...muted, textAlign: 'center' } } }),
        n('Text', { text: bind('o.number'), anchor: 'order-number' }, null, { style: { base: { fontSize: 56, fontWeight: '800', textAlign: 'center', color: '$brand' } } }),
        n('Text', { text: expr(STATUS_TEXT), anchor: 'order-status' }, null, { style: { base: { fontSize: 18, fontWeight: '600', textAlign: 'center' } } }),
        n('Text', { text: t('桌号：{{o.table}}，我们送到桌上', 'Table {{o.table}}: we bring it to you') }, null, { when: expr('o.table'), style: { base: { ...muted, textAlign: 'center' } } }),
        n('Text', { text: t('这个页面会自动更新；收藏它，随时可以回来看。', 'This page follows your order; keep it to come back.') }, null, { when: expr("o.status == 'new' || o.status == 'cooking'"), style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
      ], { style: { base: { ...card, gap: 8, paddingVertical: 24 } } }),
      n('List', { items: bind('o.items'), cols: 1, gap: 0, pager: false }, null, {
        slots: {
          item: [n('Box', null, [
            n('Box', null, [
              n('Text', { text: bind('item.name') }, null, { style: { base: { fontWeight: '600' } } }),
              n('Text', { text: expr("join(map(item.optionNames, 'tr(item)'), ' / ')") }, null, { when: expr('len(item.optionNames)'), style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 2 } } }),
            n('Text', { text: expr("'× ' + item.qty") }, null, { style: { base: muted } }),
            n('Text', { text: money('item.sum') }, null, { style: { base: { width: 80, textAlign: 'right' } } }),
          ], { style: { base: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
        },
      }),
      n('Row', null, [n('Spacer', { fill: true }), n('Text', { text: t('优惠码 {{o.coupon}}', 'Coupon {{o.coupon}}') }, null, { style: { base: muted } }), n('Text', { text: expr("'− ' + money(o.discount)"), anchor: 'order-discount' }, null, { style: { base: { color: '$success' } } })], { when: expr('o.discount > 0'), style: { base: { gap: 8, alignItems: 'center' } } }),
      n('Row', null, [n('Spacer', { fill: true }), n('Text', { text: t('合计', 'Total') }, null, { style: { base: muted } }), n('Text', { text: money('o.total'), anchor: 'order-total' }, null, { style: { base: { fontSize: 18, fontWeight: '700' } } })], { style: { base: { gap: 8, alignItems: 'center' } } }),
      // paying online (the payment page of the site's provider; in development a test page)
      n('Text', { text: t('已在线付款 ✓', 'Paid online ✓'), anchor: 'order-paid' }, null, { when: expr('o.paid'), style: { base: { textAlign: 'center', fontWeight: '600', color: '$success' } } }),
      n('Button', { text: t('在线付款', 'Pay online'), icon: '', anchor: 'order-pay' }, null, {
        when: expr("!o.paid && o.status != 'cancelled'"),
        events: { press: flowRun('pay_order', { code: bind('params.code'), lang: expr('lang') }, [{ action: 'open', url: '{{result.url}}' }]) },
      }),
      n('Row', null, [
        n('Link', { text: t('‹ 再点一单', '‹ Order again'), to: '/menu' }),
        n('Spacer', { fill: true }),
        n('Link', { text: t('小票', 'Receipt'), to: '/o/{{params.code}}/receipt', anchor: 'order-receipt' }),
      ], { style: { base: { alignItems: 'center' } } }),
    ], 'Order', 640),
  ], { meta: { title: t('订单 {{o.number}}', 'Order {{o.number}}') }, data: { o: { from: 'collection', collection: 'orders', key: { value: bind('params.code') }, notFound: true, live: true } } });
};

/** the receipt of an order: a narrow slip in plain lines (a receipt printer takes 58 or 80 mm), without the frame; the
 * button prints it (on the web the print dialog, in an app the page in the browser) and is not printed itself */
const receiptPage = (): PageDoc => {
  start();
  const line = (left: Value, right: Value, o: { anchor?: string; when?: Value } = {}) =>
    n('Row', null, [n('Text', { text: left }, null, { style: { base: { flex: 1 } } }), n('Text', o.anchor ? { text: right, anchor: o.anchor } : { text: right })], { when: o.when, style: { base: { gap: 8, flexWrap: 'nowrap' } } });
  const rule = () => n('Box', null, null, { style: { base: { height: 1, borderTopWidth: 1, borderTopColor: '$separator' } } });
  return page('receipt', '/o/:code/receipt', [
    n('Box', { anchor: 'receipt' }, [
      n('Text', { text: t('露平咖啡', 'Lupine Coffee') }, null, { style: { base: { fontSize: 18, fontWeight: '700', textAlign: 'center' } } }),
      n('Text', { text: t('湖滨区花园路 88 号', '88 Garden Road, Lake District') }, null, { style: { base: { fontSize: 12, textAlign: 'center', ...muted } } }),
      rule(),
      line(t('取餐号', 'Number'), bind('o.number'), { anchor: 'receipt-number' }),
      line(t('时间', 'Time'), expr("date(o.created_at, 'YYYY-MM-DD HH:mm')")),
      line(t('桌号', 'Table'), bind('o.table'), { when: expr('o.table') }),
      rule(),
      n('List', { items: bind('o.items'), cols: 1, gap: 4, pager: false }, null, {
        slots: {
          item: [n('Box', null, [
            line(expr("tr(item.name) + ' × ' + item.qty"), money('item.sum')),
            n('Text', { text: expr("join(map(item.optionNames, 'tr(item)'), ' / ')") }, null, { when: expr('len(item.optionNames)'), style: { base: { fontSize: 12, ...muted } } }),
          ])],
        },
      }),
      rule(),
      line(expr("(lang == 'zh' ? '优惠 ' : 'Coupon ') + o.coupon"), expr("'− ' + money(o.discount)"), { when: expr('o.discount > 0') }),
      line(t('合计', 'Total'), money('o.total'), { anchor: 'receipt-total' }),
      line(t('付款', 'Paid'), expr("o.paid ? (lang == 'zh' ? '已在线付款' : 'online') : (lang == 'zh' ? '到店付款' : 'in the shop')")),
      rule(),
      n('Text', { text: t('谢谢光临！', 'Thank you!') }, null, { style: { base: { textAlign: 'center', fontSize: 13 } } }),
      n('Row', null, [
        n('Link', { text: t('‹ 订单', '‹ The order'), to: '/o/{{params.code}}' }),
        n('Spacer', { fill: true }),
        n('Button', { text: t('打印', 'Print'), icon: '', size: 'small', anchor: 'receipt-print' }, null, { events: { press: [{ action: 'print' }] } }),
      ], { when: expr('!printing'), style: { base: { alignItems: 'center', marginTop: 12 } } }),
    ], { style: { base: { width: '100%', maxWidth: 320, alignSelf: 'center', gap: 6, padding: 16 } } }),
  ], { frame: 'none', meta: { title: t('小票 {{o.number}}', 'Receipt {{o.number}}') }, data: { o: { from: 'collection', collection: 'orders', key: { value: bind('params.code') }, fields: ['code', 'number', 'table', 'items', 'coupon', 'discount', 'total', 'paid', 'created_at'], notFound: true } } });
};

const bookingPage = (): PageDoc => {
  start();
  return page('booking', '/booking', [
    section([
      n('Heading', { text: t('预约', 'Book'), level: 1 }),
      n('List', { items: bind('services'), cols: 1, colsMobileAbove: 3, gap: 12, pager: false }, null, {
        slots: {
          item: [n('Box', null, [
            n('Text', { text: bind('item.emoji') }, null, { style: { base: { fontSize: 30 } } }),
            n('Text', { text: bind('item.name') }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
            n('Text', { text: bind('item.description') }, null, { style: { base: { fontSize: 13, ...muted } } }),
            n('Text', { text: expr("item.minutes + (lang == 'zh' ? ' 分钟 · ' : ' min · ') + (item.price > 0 ? money(item.price) : (lang == 'zh' ? '免费' : 'free'))") }, null, { style: { base: { fontSize: 13, color: '$brand' } } }),
          ], { style: { base: card } })],
        },
      }),
      n('Heading', { text: t('填写预约', 'Your booking'), level: 3 }),
      n('Form', { collection: 'booking', flow: 'make_booking' }, [
        n('Columns', { from: 'mobileAbove', gap: 16 }, [
          n('Column', null, [n('FormField', { field: 'service' }), n('FormField', { field: 'day' }), n('FormField', { field: 'time' })]),
          n('Column', null, [n('FormField', { field: 'people' }), n('FormField', { field: 'name' }), n('FormField', { field: 'phone' })]),
        ]),
        n('FormField', { field: 'note', kind: 'lines', rows: 2 }),
        n('FormSubmit', { text: t('提交预约', 'Book') }),
      ], { events: { success: [{ action: 'toast', text: t('预约已提交，我们会打电话确认。', 'Booked: we will call you to confirm.'), kind: 'success' }] } }),
    ], 'Booking', 820),
  ], { meta: { title: t('预约', 'Book') }, data: { services: { from: 'collection', collection: 'service', sort: ['sort', 'id'], limit: 20 } } });
};

const myPage = (): PageDoc => {
  start();
  return page('my', '/my', [
    section([
      n('Box', null, [
        n('Text', { text: t('我的积分', 'My points') }, null, { style: { base: { fontSize: 13, ...muted } } }),
        n('Text', { text: expr('pts.points ?? 0'), anchor: 'my-points' }, null, { style: { base: { fontSize: 32, fontWeight: '800', color: '$brand' } } }),
        n('Text', { text: t('每消费 1 元得 1 积分，取餐后到账。', 'A point for each yuan, once the order is picked up.') }, null, { style: { base: { fontSize: 13, ...muted } } }),
      ], { name: 'Points', style: { base: { ...card, gap: 4 } } }),
      n('Heading', { text: t('我的订单', 'My orders'), level: 1 }),
      n('List', { items: bind('mine'), cols: 1, gap: 0 }, null, {
        slots: {
          item: [n('Box', null, [
            n('Text', { text: expr("'#' + item.number"), anchor: 'my-number' }, null, { style: { base: { width: 56, fontSize: 18, fontWeight: '700', color: '$brand' } } }),
            n('Box', null, [
              n('Text', { text: expr("date(item.created_at, 'MM-DD HH:mm') + ' · ' + money(item.total) + (item.points ? (lang == 'zh' ? ' · +' + item.points + ' 积分' : ' · +' + item.points + ' ' + plural(item.points, 'point')) : '')") }),
              n('Text', { text: expr("item.status == 'done' ? (lang == 'zh' ? '已完成' : 'Done') : item.status == 'cancelled' ? (lang == 'zh' ? '已取消' : 'Cancelled') : item.status == 'ready' ? (lang == 'zh' ? '可取餐' : 'Ready') : (lang == 'zh' ? '制作中' : 'In the works')") }, null, { style: { base: { fontSize: 13, ...muted } } }),
            ], { style: { base: { flex: 1, gap: 2 } } }),
            n('Text', { text: '›' }, null, { style: { base: muted } }),
          ], { events: go('/o/{{item.code}}'), style: { base: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          empty: [n('Text', { text: t('还没有订单。', 'No orders yet.') }, null, { style: { base: muted } })],
        },
      }),
      n('Heading', { text: t('我的预约', 'My bookings'), level: 3 }),
      n('List', { items: bind('bookings'), cols: 1, gap: 0, pager: false }, null, {
        slots: {
          item: [n('Box', null, [
            n('Text', { text: expr("item.day + ' ' + item.time + ' · ' + tr(item.service.title)") }),
            n('Text', { text: expr("item.status == 'confirmed' ? (lang == 'zh' ? '已确认' : 'Confirmed') : item.status == 'cancelled' ? (lang == 'zh' ? '已取消' : 'Cancelled') : (lang == 'zh' ? '待确认' : 'To confirm')") }, null, { style: { base: { fontSize: 13, ...muted } } }),
          ], { style: { base: { gap: 2, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
          empty: [n('Text', { text: t('没有预约。', 'No bookings.') }, null, { style: { base: muted } })],
        },
      }),
    ], 'Mine', 720),
  ], {
    access: { login: true },
    meta: { title: t('我的', 'Mine') },
    data: {
      pts: { from: 'collection', collection: 'points', one: true, filter: { member: '$USER' } },
      mine: { from: 'collection', collection: 'orders', sort: ['-created_at'], limit: 20, page: bind('params.page') },
      bookings: { from: 'collection', collection: 'booking', sort: ['-day'], limit: 20, expand: ['service'] },
    },
  });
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
      accountForm('login', ['email', 'password'], t('登录', 'Sign in'), [{ action: 'go', to: "{{params.next || '/my'}}", replace: true }]),
      n('Row', null, [n('Text', { text: t('还没有账号？', 'No account yet?') }, null, { style: { base: muted } }), n('Link', { text: t('注册', 'Sign up'), to: "/register?next={{params.next || ''}}" })], { style: { base: { gap: 6 } } }),
      n('Link', { text: t('忘记密码？', 'Forgot the password?'), to: '/forgot' }, null, { style: { base: { fontSize: 14 } } }),
    ], 'Sign in'),
  ], { meta: { title: t('登录', 'Sign in') } });
};

const registerPage = (): PageDoc => {
  start();
  return page('register', '/register', [
    narrow([
      n('Heading', { text: t('注册会员', 'Become a member'), level: 1 }),
      n('Text', { text: t('会员：订单和预约在每台设备上都能看到。', 'Members see their orders and bookings on every device.') }, null, { style: { base: muted } }),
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
        { action: 'go', to: '/my', replace: true },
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
      n('Heading', { text: t('名字', 'Name'), level: 3 }),
      accountForm('profile', ['name'], t('保存', 'Save'), [{ action: 'toast', text: t('已保存', 'Saved'), kind: 'success' }], { values: { name: bind('user.name') } as any, reset: false }),
      n('Heading', { text: t('修改密码', 'Change the password'), level: 3 }),
      accountForm('password', ['old', 'password', 'password2'], t('修改', 'Change'), [{ action: 'toast', text: t('密码改好了', 'The password is changed'), kind: 'success' }]),
      n('Divider'),
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], { access: { login: true }, meta: { title: t('我的账号', 'My account') } });
};

// ---- pages for the staff (members with the role staff, or admin)

const staffNav = () =>
  n('Row', null, [
    ['/staff/kitchen', '后厨', 'Kitchen'],
    ['/staff/orders', '今天的订单', "Today's orders"],
    ['/staff/bookings', '预约', 'Bookings'],
    ['/staff/menu', '售罄', 'Sold out'],
    ['/staff/tables', '桌码', 'Tables'],
    ['/staff', '今日数据', 'Today'],
    ['/board', '叫号屏', 'Board'],
  ].map(([to, zh, en]) => n('Link', { text: t(zh, en), to }, null, { style: { base: { fontSize: 14 } } })), { style: { base: { gap: 16, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '$separator' } } });
const staffPage = (id: string, path: string, title: Value, children: CmsNode[], data: PageDoc['data'] = {}) =>
  page(id, path, [section([staffNav(), n('Heading', { text: title, level: 1 }), ...children], 'Staff')], { access: { roles: STAFF }, meta: { title }, data });

const stat = (label: Value, value: Value, anchor: string) =>
  n('Box', null, [n('Text', { text: label }, null, { style: { base: { fontSize: 13, ...muted } } }), n('Text', { text: value, anchor }, null, { style: { base: { fontSize: 26, fontWeight: '700' } } })], { style: { base: card } });

const statsPage = (): PageDoc => {
  start();
  return staffPage('staff', '/staff', t('今日数据', 'Today'), [
    n('Grid', { cols: 2, colsTabletAbove: 5, gap: 12 }, [
      stat(t('订单', 'Orders'), expr('s.orders ?? 0'), 'stat-orders'),
      stat(t('营业额', 'Sales'), money('s.sales'), 'stat-sales'),
      stat(t('客单价', 'Average'), money('s.average'), 'stat-average'),
      stat(t('待做', 'To make'), expr("(lookup(by, 'status', 'new').n ?? 0) + (lookup(by, 'status', 'cooking').n ?? 0)"), 'stat-waiting'),
      stat(t('待取', 'To pick up'), expr("lookup(by, 'status', 'ready').n ?? 0"), 'stat-ready'),
    ]),
    n('Heading', { text: t('卖得最多', 'Sold most'), level: 3 }),
    n('List', { items: bind('top'), cols: 1, gap: 0, pager: false }, null, {
      slots: {
        item: [n('Row', null, [n('Text', { text: expr('tr(item.product.title)') }, null, { style: { base: { flex: 1 } } }), n('Text', { text: expr("'× ' + item.qty") }), n('Text', { text: money('item.sum') }, null, { style: { base: { width: 90, textAlign: 'right' } } })], { style: { base: { gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '$separator', flexWrap: 'nowrap' } } })],
        empty: [n('Text', { text: t('今天还没有订单。', 'No orders yet today.') }, null, { style: { base: muted } })],
      },
    }),
  ], {
    // the orders of today (not cancelled): how many, the sales, the average; how many in each status; what sold most
    s: { from: 'aggregate', collection: 'orders', filter: { created_at: { _gte: '$TODAY' }, status: { _neq: 'cancelled' } }, measures: { orders: 'count', sales: 'sum:total', average: 'avg:total' } },
    by: { from: 'aggregate', collection: 'orders', filter: { created_at: { _gte: '$TODAY' } }, group: ['status'], measures: { n: 'count' } },
    top: { from: 'aggregate', collection: 'order_line', filter: { created_at: { _gte: '$TODAY' }, cancelled: { _neq: true } }, group: ['product'], measures: { qty: 'sum:qty', sum: 'sum:sum' }, sort: ['-qty'], limit: 5, expand: ['product'] },
  });
};

/** an order on the board of the kitchen: its number, what to make, the button to the next status */
const ticket = (actions: [Value, string, string, boolean?][]) =>
  n('Box', null, [
    n('Row', null, [
      n('Text', { text: expr("'#' + item.number") }, null, { style: { base: { fontSize: 22, fontWeight: '800', color: '$brand' } } }),
      n('Text', { text: expr("item.table ? (lang == 'zh' ? '桌 ' : 'Table ') + item.table : (item.kind == 'here' ? (lang == 'zh' ? '堂食' : 'Here') : (lang == 'zh' ? '外带' : 'To go'))") }, null, { style: { base: { fontSize: 13, ...muted } } }),
      n('Spacer', { fill: true }),
      n('Text', { text: expr("date(item.created_at, 'HH:mm')") }, null, { style: { base: { fontSize: 13, ...muted } } }),
    ], { style: { base: { alignItems: 'center', gap: 8, flexWrap: 'nowrap' } } }),
    n('List', { items: bind('item.items'), cols: 1, gap: 2, pager: false }, null, {
      slots: { item: [n('Text', { text: expr("item.qty + ' × ' + tr(item.name) + (len(item.optionNames) ? ' (' + join(map(item.optionNames, 'tr(item)'), ' / ') + ')' : '')") }, null, { style: { base: { fontSize: 15 } } })] },
    }),
    n('Text', { text: expr("'📝 ' + item.note") }, null, { when: expr('item.note'), style: { base: { fontSize: 13, color: '$warning' } } }),
    n('Text', { text: '{{item.name}} {{item.phone}}' }, null, { style: { base: { fontSize: 12, color: '$textTertiary' } } }),
    n('Row', null, actions.map(([text, status, anchor, danger]) =>
      n('Button', { text, size: 'small', kind: danger ? 'ghost' : 'primary', icon: '', anchor }, null, {
        events: { press: flowRun('order_status', { id: bind('item.id'), status }, [{ action: 'reload' }], danger ? t('取消这个订单？', 'Cancel this order?') : undefined) },
      })), { style: { base: { gap: 8 } } }),
  ], { name: 'Ticket', style: { base: { ...card, gap: 8 } } });

const column = (title: Value, data: string, actions: [Value, string, string, boolean?][]) =>
  n('Column', null, [
    n('Heading', { text: title, level: 3 }),
    n('List', { items: bind(data), cols: 1, gap: 10, pager: false }, null, {
      slots: { item: [ticket(actions)], empty: [n('Text', { text: t('没有', 'None') }, null, { style: { base: muted } })] },
    }),
  ], { style: { base: { gap: 10 } } });

const kitchenPage = (): PageDoc => {
  start();
  const list = (status: string) => ({ from: 'collection' as const, collection: 'orders', filter: { status }, sort: ['created_at'], limit: 50, live: true });
  return staffPage('kitchen', '/staff/kitchen', t('后厨', 'Kitchen'), [
    n('Columns', { from: 'tabletAbove', gap: 16 }, [
      column(t('新订单', 'New'), 'fresh', [[t('开始做', 'Make it'), 'cooking', 'make'], [t('取消', 'Cancel'), 'cancelled', 'cancel', true]]),
      column(t('制作中', 'Being made'), 'cooking', [[t('做好了', 'Ready'), 'ready', 'ready']]),
      column(t('可取餐', 'Ready'), 'ready', [[t('已取走', 'Picked up'), 'done', 'done']]),
    ]),
  ], { fresh: list('new'), cooking: list('cooking'), ready: list('ready') });
};

const ordersPage = (): PageDoc => {
  start();
  return staffPage('orders', '/staff/orders', t('今天的订单', "Today's orders"), [
    n('List', { items: bind('today'), cols: 1, gap: 0 }, null, {
      slots: {
        item: [n('Row', null, [
          n('Text', { text: expr("'#' + item.number") }, null, { style: { base: { width: 56, fontWeight: '700', color: '$brand' } } }),
          n('Text', { text: expr("date(item.created_at, 'HH:mm')") }, null, { style: { base: { width: 56, ...muted } } }),
          n('Text', { text: '{{item.name}}' }, null, { style: { base: { flex: 1 } } }),
          n('Text', { text: expr("item.status == 'new' ? (lang == 'zh' ? '新' : 'new') : item.status == 'cooking' ? (lang == 'zh' ? '制作中' : 'making') : item.status == 'ready' ? (lang == 'zh' ? '可取' : 'ready') : item.status == 'done' ? (lang == 'zh' ? '完成' : 'done') : (lang == 'zh' ? '取消' : 'cancelled')") }, null, { style: { base: { width: 70, ...muted } } }),
          n('Text', { text: money('item.total') }, null, { style: { base: { width: 90, textAlign: 'right' } } }),
        ], { events: go('/o/{{item.code}}'), style: { base: { gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator', flexWrap: 'nowrap', alignItems: 'center' } } })],
        empty: [n('Text', { text: t('今天还没有订单。', 'No orders yet today.') }, null, { style: { base: muted } })],
      },
    }),
  ], { today: { from: 'collection', collection: 'orders', filter: { created_at: { _gte: '$TODAY' } }, sort: ['-created_at'], limit: 50, page: bind('params.page') } });
};

const bookingsPage = (): PageDoc => {
  start();
  return staffPage('bookings', '/staff/bookings', t('预约', 'Bookings'), [
    n('List', { items: bind('list'), cols: 1, gap: 0 }, null, {
      slots: {
        item: [n('Box', null, [
          n('Box', null, [
            n('Text', { text: expr("item.day + ' ' + item.time + ' · ' + item.people + (lang == 'zh' ? ' 人 · ' : ' people · ') + tr(item.service.title)") }, null, { style: { base: { fontWeight: '600' } } }),
            n('Text', { text: '{{item.name}} {{item.phone}} {{item.note}}' }, null, { style: { base: { fontSize: 13, ...muted } } }),
          ], { style: { base: { flex: 1, gap: 2 } } }),
          n('Text', { text: t('已确认', 'Confirmed') }, null, { when: expr("item.status == 'confirmed'"), style: { base: { fontSize: 13, color: '$success' } } }),
          n('Text', { text: t('已取消', 'Cancelled') }, null, { when: expr("item.status == 'cancelled'"), style: { base: { fontSize: 13, color: '$textTertiary' } } }),
          n('Button', { text: t('确认', 'Confirm'), size: 'small', icon: '' }, null, { when: expr("item.status == 'new'"), events: { press: flowRun('booking_status', { id: bind('item.id'), status: 'confirmed' }, [{ action: 'reload' }]) } }),
          n('Button', { text: t('取消', 'Cancel'), size: 'small', kind: 'ghost', icon: '' }, null, { when: expr("item.status != 'cancelled'"), events: { press: flowRun('booking_status', { id: bind('item.id'), status: 'cancelled' }, [{ action: 'reload' }], t('取消这个预约？', 'Cancel this booking?')) } }),
        ], { style: { base: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } })],
        empty: [n('Text', { text: t('没有预约。', 'No bookings.') }, null, { style: { base: muted } })],
      },
    }),
  ], { list: { from: 'collection', collection: 'booking', filter: { day: { _gte: '$TODAY' } }, sort: ['day', 'time'], limit: 50, expand: ['service'], page: bind('params.page') } });
};

/** the screen by the counter (a TV, a tablet): the numbers being made and those ready, no names; it follows the kitchen */
const boardPage = (): PageDoc => {
  start();
  const column = (title: Value, items: string, color: string, size: number, empty: Value, anchor: string) =>
    n('Box', null, [
      n('Heading', { text: title, level: 2 }, null, { style: { base: { textAlign: 'center' } } }),
      n('List', { items: bind(items), cols: 3, gap: 8, pager: false }, null, {
        slots: {
          item: [n('Text', { text: bind('item'), anchor }, null, { style: { base: { fontSize: size, fontWeight: '800', textAlign: 'center', color, paddingVertical: 6 } } })],
          empty: [n('Text', { text: empty }, null, { style: { base: { ...muted, textAlign: 'center', paddingVertical: 20 } } })],
        },
      }),
    ], { style: { base: { ...card, gap: 16, padding: 24, flexGrow: 1 } } });
  return page('board', '/board', [
    section([
      n('Row', null, [
        n('Text', { text: '☕' }, null, { style: { base: { fontSize: 28 } } }),
        n('Heading', { text: t('取餐叫号', 'Order numbers'), level: 1 }),
      ], { style: { base: { gap: 10, alignItems: 'center', justifyContent: 'center' } } }),
      n('Grid', { cols: 1, colsTabletAbove: 2, gap: 16 }, [
        column(t('请取餐', 'Ready'), 'b.ready', '$success', 60, t('还没有', 'None yet'), 'board-ready'),
        column(t('制作中', 'Being made'), 'b.making', '$textSecondary', 40, t('没有', 'None'), 'board-making'),
      ]),
    ], 'Board'),
  ], { frame: 'none', meta: { title: t('取餐叫号', 'Order numbers') }, data: { b: { from: 'flow', flow: 'board', live: ['orders'] } } });
};

const soldOutPage = (): PageDoc => {
  start();
  return staffPage('staff-menu', '/staff/menu', t('售罄', 'Sold out'), [
    n('Text', { text: t('卖完了就点"售罄"，菜单上马上不能再点。', 'When something runs out, press "Sold out": it can no longer be ordered.') }, null, { style: { base: muted } }),
    n('List', { items: bind('all'), cols: 1, colsTabletAbove: 2, gap: 0, pager: false }, null, {
      slots: {
        item: [n('Row', null, [
          n('Text', { text: bind('item.emoji') }, null, { style: { base: { fontSize: 22 } } }),
          n('Text', { text: bind('item.name') }, null, { style: { base: { flex: 1 } } }),
          n('Button', { text: t('售罄', 'Sold out'), size: 'small', kind: 'secondary', icon: '', anchor: 'sold-out' }, null, { when: expr('!item.sold_out'), events: { press: flowRun('sold_out', { id: bind('item.id'), sold_out: true }, [{ action: 'reload' }]) } }),
          n('Button', { text: t('有货了', 'Back'), size: 'small', icon: '', anchor: 'on-sale' }, null, { when: expr('item.sold_out'), events: { press: flowRun('sold_out', { id: bind('item.id'), sold_out: false }, [{ action: 'reload' }]) } }),
        ], { style: { base: { gap: 10, alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '$separator', flexWrap: 'nowrap' } } })],
      },
    }),
  ], { all: { from: 'collection', collection: 'product', sort: ['sort', 'id'], limit: 200 } });
};

const tablesPage = (): PageDoc => {
  start();
  return staffPage('tables', '/staff/tables', t('桌码', 'Tables'), [
    n('Text', { text: t('打印出来放在桌上：客人扫码点单，订单上有桌号。新的桌子在后台 › 网站 › 数据 › 桌子。', 'Print them and put them on the tables: guests scan and order, the orders have the table. New tables: /admin › Site › Data › Tables.') }, null, { style: { base: muted } }),
    n('List', { items: bind('tables'), cols: 2, colsTabletAbove: 4, gap: 12, pager: false }, null, {
      slots: {
        item: [n('Box', null, [
          n('Text', { text: '{{item.name}}' }, null, { style: { base: { fontSize: 18, fontWeight: '700', textAlign: 'center' } } }),
          n('QrCode', { value: '{{site.url}}/t/{{item.token}}', size: 140 }),
          n('Text', { text: '{{site.url}}/t/{{item.token}}' }, null, { style: { base: { fontSize: 11, color: '$textTertiary', textAlign: 'center' } } }),
        ], { style: { base: { ...card, alignItems: 'center' } } })],
      },
    }),
  ], { tables: { from: 'collection', collection: 'dining_table', sort: ['name'], limit: 200 } });
};

const forbidden = (): PageDoc => {
  start();
  return page('403', '/403', [
    narrow([
      n('Heading', { text: t('请先登录', 'Please sign in'), level: 1 }),
      n('Text', { text: t('这个页面要登录（员工页面要员工账号）才能看。', 'This page is for members (the pages of the staff: for the staff).') }, null, { style: { base: muted } }),
      n('Button', { text: t('登录', 'Sign in'), icon: '' }, null, { events: go('/login?next={{path}}') }),
    ], '403'),
  ], { meta: { title: t('请先登录', 'Please sign in') } });
};

/** a member's notices (an order ready) */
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

// ---- the menu, the tables, what can be booked

const CATEGORIES = [
  { id: 1, name: t('咖啡', 'Coffee'), emoji: '☕', sort: 1 },
  { id: 2, name: t('茶饮', 'Tea'), emoji: '🍵', sort: 2 },
  { id: 3, name: t('烘焙', 'Bakery'), emoji: '🥐', sort: 3 },
  { id: 4, name: t('咖啡豆', 'Beans'), emoji: '🫘', sort: 4 },
];
const opt = (zh: string, en: string, price?: number) => ({ name: t(zh, en), ...(price ? { price } : {}) });
const SPECS = {
  size: { name: t('杯型', 'Size'), options: [opt('中杯', 'Regular'), opt('大杯', 'Large', 3)] },
  temp: { name: t('温度', 'Temperature'), options: [opt('热', 'Hot'), opt('冰', 'Iced')] },
  milk: { name: t('奶', 'Milk'), options: [opt('全脂奶', 'Whole milk'), opt('燕麦奶', 'Oat milk', 4)] },
  sugar: { name: t('糖度', 'Sugar'), options: [opt('无糖', 'No sugar'), opt('少糖', 'Less'), opt('标准糖', 'Regular')], initial: 1 },
  grind: { name: t('研磨', 'Grind'), options: [opt('不研磨', 'Whole beans'), opt('手冲粗细', 'For a filter'), opt('意式细粉', 'For espresso')] },
};
type SpecName = keyof typeof SPECS;
const p = (id: number, category: number, zh: string, en: string, price: number, emoji: string, o: { dzh?: string; den?: string; popular?: boolean; soldOut?: boolean; specs?: SpecName[] } = {}) => ({
  id, category, name: t(zh, en), description: o.dzh ? t(o.dzh, o.den || o.dzh) : null, price, emoji, popular: !!o.popular, sold_out: !!o.soldOut, on: true, sort: id,
  specs: (o.specs || []).map((s) => SPECS[s]),
});
const PRODUCTS = [
  p(1, 1, '拿铁', 'Latte', 28, '☕', { dzh: '浓缩咖啡加蒸奶', den: 'Espresso and steamed milk', popular: true, specs: ['size', 'temp', 'milk'] }),
  p(2, 1, '美式', 'Americano', 22, '☕', { dzh: '浓缩咖啡加水', den: 'Espresso and water', specs: ['size', 'temp'] }),
  p(3, 1, '澳白', 'Flat white', 30, '☕', { popular: true, specs: ['milk'] }),
  p(4, 1, '摩卡', 'Mocha', 32, '🍫', { dzh: '加黑巧克力', den: 'With dark chocolate', specs: ['size', 'temp', 'milk', 'sugar'] }),
  p(5, 2, '抹茶拿铁', 'Matcha latte', 30, '🍵', { popular: true, specs: ['size', 'temp', 'milk', 'sugar'] }),
  p(6, 2, '蜜桃乌龙', 'Peach oolong', 26, '🍑', { specs: ['size', 'sugar'] }),
  p(7, 2, '柠檬红茶', 'Lemon black tea', 22, '🍋', { specs: ['size', 'sugar'], soldOut: true }),
  p(8, 3, '黄油可颂', 'Butter croissant', 16, '🥐', { popular: true }),
  p(9, 3, '蓝莓玛芬', 'Blueberry muffin', 18, '🧁'),
  p(10, 3, '巧克力曲奇', 'Chocolate cookie', 12, '🍪'),
  p(11, 4, '招牌拼配豆 250 克', 'House blend, 250 g', 88, '🫘', { dzh: '巧克力、坚果、焦糖', den: 'Chocolate, nuts, caramel', specs: ['grind'] }),
];
const TABLES = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1'].map((name, i) => ({ id: i + 1, name, seats: name.startsWith('C') ? 8 : 4, token: `t${name.toLowerCase()}${(i * 7919 + 104729).toString(36)}`, on: true }));
const SERVICES = [
  { id: 1, name: t('咖啡品鉴', 'Coffee tasting'), description: t('和咖啡师一起品三款咖啡', 'Three coffees, with the barista'), minutes: 45, price: 68, emoji: '☕', on: true, sort: 1 },
  { id: 2, name: t('拉花课', 'Latte art class'), description: t('学会心形和树叶', 'Learn a heart and a rosetta'), minutes: 90, price: 128, emoji: '🎨', on: true, sort: 2 },
  { id: 3, name: t('团体订座', 'A table for a group'), description: t('6 到 10 人', '6 to 10 people'), minutes: 120, price: 0, emoji: '🪑', on: true, sort: 3 },
];

/** coupons to start with: 5 off from 20, 10 percent off (the staff change them in /admin) */
const COUPONS = [
  { id: 1, code: 'WELCOME5', title: t('满 20 减 5', '5 off from 20'), amount: 5, min_total: 20, on: true },
  { id: 2, code: 'LATTE10', title: t('九折', '10% off'), percent: 10, on: true },
];

export const shopSite = async (): Promise<CmsBundle> => {
  const pages = [
    header(), footer(), frame(), home(), menuPage(), tablePage(), cartPage(), orderPage(), receiptPage(), bookingPage(), myPage(), loginPage(), registerPage(), forgotPage(), resetPage(), accountPage(),
    statsPage(), kitchenPage(), ordersPage(), bookingsPage(), soldOutPage(), tablesPage(), boardPage(), noticesPage(), forbidden(), notFound(),
  ];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [category, product, diningTable, orders, orderLine, coupon, points, service, booking],
    records: { category: CATEGORIES, product: PRODUCTS, dining_table: TABLES, service: SERVICES, coupon: COUPONS },
    flows: [placeOrder, orderStatus, payOrder, orderPaid, board, givePoints, makeBooking, bookingStatus, soldOut],
    // everything of the template in one package (Site › Packages): released to the live site as a whole
    packages: [{ name: 'shop', label: 'Coffee shop', version: '1.0.0', records: ['category', 'product', 'service'], site: true }],
  };
};
