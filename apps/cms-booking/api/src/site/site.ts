// The bookings of a salon that a new installation starts with (CmsApi seedBundle): its services (how long, how much,
// reviews), its staff and their hours, the free times of a day, a booking (never twice the same time of the same
// staff), cancelling (two hours before at least), a reminder the evening before, a day schedule for the staff. Every
// part is a record, a page or a flow of the CMS: no code of its own.
//
// Who sees what: everyone sees the services, the staff and the free times; a member books, and sees and cancels their
// own bookings; the staff (role staff) and admins see all of them on the schedule and mark them done.
//
// Flows: book (checks that the time is one of the free ones, then saves: the collection refuses an overlap even when
// two book at once), cancel_booking, booking_done, remind (every evening: tomorrow's bookings).
// Pages: home, a service (reviews), book (service, staff, day, time), confirm, my bookings, a booking, the schedule
// (staff), notices; sign in and up, the account.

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
  name: t('花间预约', 'Petal Booking'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#be185d', dark: '#f472b6' },
    primary: { light: '#be185d', dark: '#f472b6' },
    onPrimary: { light: '#ffffff', dark: '#3b0a20' },
  },
  swatches: {
    hero: { label: t('首页横幅', 'The banner of the home page'), light: 'linear-gradient(135deg, #be185d 0%, #db2777 50%, #f59e0b 100%)', dark: 'linear-gradient(135deg, #500724 0%, #831843 60%, #78350f 100%)', text: '#ffffff' },
    pick: { label: t('选中', 'Chosen'), light: '$primary', text: '$onPrimary' },
  },
};

// ---- collections

const PUBLIC = [{ roles: ['public'] }];
const STAFF = ['staff', 'admin'];
export const STATUS: [string, string, string, string][] = [
  ['booked', '已预约', 'Booked', '#be185d'],
  ['done', '已完成', 'Done', '#16a34a'],
  ['cancelled', '已取消', 'Cancelled', '#94a3b8'],
  ['noshow', '未到', 'No-show', '#f59e0b'],
];

const service: CollectionDef = {
  name: 'service',
  label: t('服务项目', 'Services'),
  titleField: 'name',
  sort: ['sort', 'id'],
  fields: [
    { name: 'name', type: 'i18n', label: t('名称', 'Name'), required: true },
    { name: 'description', type: 'i18n', label: t('介绍', 'Description') },
    { name: 'icon', type: 'text', label: t('图标（表情）', 'Icon (an emoji)'), max: 8 },
    { name: 'duration', type: 'int', label: t('时长（分钟）', 'Minutes'), required: true, min: 5, max: 480, default: 30 },
    { name: 'price', type: 'number', label: t('价格', 'Price'), min: 0 },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
    { name: 'on', type: 'bool', label: t('上架', 'Offered'), default: true },
  ],
  access: { list: PUBLIC, get: PUBLIC },
  comments: { roles: ['login'], rating: true, link: '/services/{{id}}' },
};

const staff: CollectionDef = {
  name: 'staff',
  label: t('员工', 'Staff'),
  titleField: 'name',
  sort: ['sort', 'id'],
  fields: [
    { name: 'name', type: 'text', label: t('名字', 'Name'), required: true, max: 40 },
    { name: 'title', type: 'i18n', label: t('职位', 'Title') },
    { name: 'icon', type: 'text', label: t('头像（表情）', 'Picture (an emoji)'), max: 8 },
    {
      name: 'hours', type: 'json', label: t('工作时间', 'Hours of work'),
      hint: t('{ "mon": "09:00-12:00, 13:00-18:00", "sat": "10:00-16:00", "2027-01-01": "" }：没写的日子休息', '{ "mon": "09:00-12:00, 13:00-18:00", "sat": "10:00-16:00", "2027-01-01": "" }: days not there are off'),
    },
    { name: 'member', type: 'text', label: t('会员编号', 'Member'), max: 20, hint: t('这位员工登录用的会员：收到预约的通知', 'The member this person signs in as: they are told of bookings') },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
    { name: 'on', type: 'bool', label: t('在岗', 'Working'), default: true },
  ],
  access: { list: [{ roles: ['public'], fields: ['name', 'title', 'icon', 'hours', 'sort', 'on'] }], get: [{ roles: ['public'], fields: ['name', 'title', 'icon', 'hours', 'sort', 'on'] }] },
};

const BOOKING_READ = [{ roles: ['login'], filter: { created_by: '$USER' } }, { roles: STAFF }] as any;
const booking: CollectionDef = {
  name: 'booking',
  label: t('预约', 'Bookings'),
  titleField: 'customer',
  sort: ['start'],
  fields: [
    { name: 'service', type: 'ref', ref: 'service', label: t('服务', 'Service'), required: true },
    { name: 'staff', type: 'ref', ref: 'staff', label: t('员工', 'Staff'), required: true },
    { name: 'start', type: 'datetime', label: t('开始', 'Start'), required: true },
    { name: 'end', type: 'datetime', label: t('结束', 'End'), required: true },
    { name: 'status', type: 'select', label: t('状态', 'Status'), options: STATUS.map(([value, zh, en]) => ({ value, label: t(zh, en) })), default: 'booked', required: true },
    { name: 'customer', type: 'text', label: t('顾客', 'Customer'), max: 40 },
    { name: 'phone', type: 'text', label: t('电话', 'Phone'), max: 30 },
    { name: 'note', type: 'longtext', label: t('备注', 'Note'), max: 300 },
    { name: 'price', type: 'number', label: t('价格', 'Price') },
    { name: 'reminded', type: 'bool', label: t('已提醒', 'Reminded'), default: false },
  ],
  // the same staff, from start to end: never twice (cancelled ones free the time again)
  noOverlap: { start: 'start', end: 'end', same: ['staff'], unless: { status: 'cancelled' } },
  access: {
    list: BOOKING_READ,
    get: BOOKING_READ,
    update: [{ roles: STAFF, fields: ['status', 'note'] }],
  },
};

// ---- flows

/** a booking: the time must be one of the free ones of that staff (their hours, what is booked, not too soon) */
const book: FlowDef = {
  name: 'book',
  label: t('预约', 'Book'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'booking',
  input: [{ name: 'service' }, { name: 'staff' }, { name: 'start' }, { name: 'phone' }, { name: 'note' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['service', 'staff', 'start'] } },
    { id: 'service', type: 'record.get', opts: { collection: 'service', id: '{{input.service}}' } },
    { id: 'ok_service', type: 'check.rule', opts: { cond: expr('!!steps.service && steps.service.on'), field: 'service', message: t('没有这个服务', 'No such service') } },
    { id: 'staff', type: 'record.get', opts: { collection: 'staff', id: '{{input.staff}}' } },
    { id: 'ok_staff', type: 'check.rule', opts: { cond: expr('!!steps.staff && steps.staff.on'), field: 'staff', message: t('没有这位员工', 'No such person') } },
    {
      id: 'free', type: 'record.slots',
      opts: {
        day: "{{ date(input.start, 'YYYY-MM-DD') }}", hours: bind('steps.staff.hours'), duration: bind('steps.service.duration'), step: 15, lead: 30,
        collection: 'booking', filter: { staff: bind('steps.staff.id') },
      },
    },
    { id: 'is_free', type: 'check.rule', opts: { cond: expr("contains(pluck(steps.free.items, 'start'), input.start)"), field: 'start', message: t('这个时间已经没有了，请换一个', 'This time is not free any more: choose another') } },
    {
      id: 'save', type: 'record.create',
      opts: {
        collection: 'booking',
        data: {
          service: '{{input.service}}', staff: '{{input.staff}}', start: '{{input.start}}', end: '{{ addMinutes(input.start, steps.service.duration) }}',
          status: 'booked', customer: '{{user.name}}', phone: '{{input.phone}}', note: '{{input.note}}', price: bind('steps.service.price'),
        },
      },
    },
    {
      id: 'to_staff', type: 'if', opts: { cond: expr('!!steps.staff.member') },
      steps: [{ id: 'tell', type: 'notify', opts: { to: '{{steps.staff.member}}', title: t("新预约：{{ date(input.start, 'MM-DD HH:mm') }} {{ tr(steps.service.name) }}", "A booking: {{ date(input.start, 'MM-DD HH:mm') }} {{ tr(steps.service.name) }}"), body: '{{user.name}}', link: '/bookings/{{steps.save.id}}' } }],
    },
    { id: 'to_me', type: 'notify', opts: { to: '{{user.id}}', title: t("预约好了：{{ date(input.start, 'MM-DD HH:mm') }} {{ tr(steps.service.name) }}", "Booked: {{ date(input.start, 'MM-DD HH:mm') }} {{ tr(steps.service.name) }}"), body: '{{steps.staff.name}}', link: '/bookings/{{steps.save.id}}', me: true } },
    { id: 'answer', type: 'respond', opts: { value: bind('steps.save') } },
  ],
};

/** cancelling: one's own (or the staff's), two hours before it starts at least */
const cancel: FlowDef = {
  name: 'cancel_booking',
  label: t('取消预约', 'Cancel a booking'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  input: [{ name: 'id' }],
  steps: [
    { id: 'b', type: 'record.get', opts: { collection: 'booking', id: '{{input.id}}' } },
    { id: 'mine', type: 'check.rule', opts: { field: 'id', cond: expr("!!steps.b && (steps.b.created_by == user.id || contains(user.roles, 'staff') || contains(user.roles, 'admin'))"), message: t('没有这个预约', 'No such booking') } },
    { id: 'open', type: 'check.rule', opts: { field: 'id', cond: expr("steps.b.status == 'booked'"), message: t('这个预约已经不能取消了', 'This booking can no longer be cancelled') } },
    { id: 'early', type: 'check.rule', opts: { field: 'id', cond: expr("minutes(now(), steps.b.start) >= 120 || contains(user.roles, 'staff') || contains(user.roles, 'admin')"), message: t('开始前两小时内不能在线取消，请打电话给我们', 'Less than two hours before it starts: please call us') } },
    { id: 'save', type: 'record.update', opts: { collection: 'booking', id: '{{input.id}}', data: { status: 'cancelled' } } },
    { id: 'staff', type: 'record.get', opts: { collection: 'staff', id: '{{steps.b.staff}}' } },
    {
      id: 'to_staff', type: 'if', opts: { cond: expr('!!steps.staff.member') },
      steps: [{ id: 'tell', type: 'notify', opts: { to: '{{steps.staff.member}}', title: t("取消了：{{ date(steps.b.start, 'MM-DD HH:mm') }} {{steps.b.customer}}", "Cancelled: {{ date(steps.b.start, 'MM-DD HH:mm') }} {{steps.b.customer}}"), link: '/schedule' } }],
    },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.b.id'), status: 'cancelled' } } },
  ],
};

/** every evening at six: tomorrow's bookings, a notice (and a mail when the site sends mails) to each customer */
const remind: FlowDef = {
  name: 'remind',
  label: t('明天的预约提醒', "Tomorrow's bookings"),
  trigger: { type: 'schedule', at: '18:00' },
  steps: [
    {
      id: 'list', type: 'record.list',
      opts: {
        collection: 'booking', limit: 500,
        filter: { status: 'booked', reminded: false, start: { _gte: "{{ addMinutes(addDays(today(), 1) + 'T00:00', 0) }}", _lt: "{{ addMinutes(addDays(today(), 2) + 'T00:00', 0) }}" } },
      },
    },
    {
      id: 'each', type: 'loop', opts: { list: '{{steps.list}}' },
      steps: [
        { id: 'service', type: 'record.get', opts: { collection: 'service', id: '{{item.service}}' } },
        { id: 'tell', type: 'notify', opts: { to: '{{item.created_by}}', title: t("明天 {{ date(item.start, 'HH:mm') }}：{{ tr(steps.service.name) }}", "Tomorrow {{ date(item.start, 'HH:mm') }}: {{ tr(steps.service.name) }}"), body: t('需要取消请提前两小时。', 'To cancel, please do it two hours before.'), link: '/bookings/{{item.id}}', me: true, mail: true } },
        { id: 'mark', type: 'record.update', opts: { collection: 'booking', id: '{{item.id}}', data: { reminded: true } } },
      ],
    },
    { id: 'answer', type: 'respond', opts: { value: { count: expr('len(steps.list)') } } },
  ],
};

// ---- header, footer, frame

const ADMIN = expr("user && contains(user.roles, 'admin')");
const IS_STAFF = expr("user && (contains(user.roles, 'staff') || contains(user.roles, 'admin'))");
const link = (text: Value, to: string, size: number, when?: Value) => n('Link', { text, to }, null, { ...(when ? { when } : {}), style: { base: { fontSize: size, color: '$text' } } });
const menuLinks = (size: number) => [
  link(t('预约', 'Book'), '/book', size),
  link(t('我的预约', 'My bookings'), '/bookings', size, expr('user')),
  link(t('日程', 'Schedule'), '/schedule', size, IS_STAFF),
];
const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '✿ 花间预约' : '✿ Petal'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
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
    n('Text', { text: t('服务、员工的工作时间、可约时段、预约、提醒和评价都是 lupine.cms 的记录、页面和流程：在 /admin 里改。', 'Services, the hours of the staff, the free times, bookings, reminders and reviews are records, pages and flows of lupine.cms: change them in /admin.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
  ], { style: { base: { gap: 8, paddingVertical: 24, marginTop: 24, backgroundColor: '$bgSecondary' } } }));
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
const STATUS_COLOR = `{{ ${STATUS.map(([v, , , c]) => `item.status == '${v}' ? '${c}' : `).join('')}'#64748b' }}`;
const STATUS_TEXT = `{{ ${STATUS.map(([v, zh, en]) => `item.status == '${v}' ? (lang == 'zh' ? '${zh}' : '${en}') : `).join('')}'' }}`;
const WHEN = "{{ date(item.start, 'MM-DD HH:mm') }}";
const MINUTES = "{{ item.duration + (lang == 'zh' ? ' 分钟' : ' min') }}";

/** a service: its icon, name, minutes and price */
const serviceCard = () =>
  n('Row', null, [
    n('Text', { text: "{{ item.icon || '✂️' }}" }, null, { style: { base: { width: 48, height: 48, borderRadius: 14, backgroundColor: '$primaryBg', fontSize: 24, textAlign: 'center', lineHeight: 48 } } }),
    n('Box', null, [
      n('Text', { text: '{{ tr(item.name) }}', lines: 1, anchor: 'service-{{item.id}}' }, null, { style: { base: { fontSize: 16, fontWeight: '600' } } }),
      n('Text', { text: MINUTES }, null, { style: { base: { fontSize: 13, ...muted } } }),
    ], { style: { base: { flex: 1, gap: 2, minWidth: 0 } } }),
    n('Text', { text: "{{ money(item.price, '¥', 0) }}" }, null, { when: expr('item.price != null'), style: { base: { fontSize: 16, fontWeight: '700', color: '$primary' } } }),
  ], { name: 'Service', events: go('/services/{{item.id}}'), style: { base: { swatch: 'elevated', gap: 12, padding: 14, borderRadius: 16, alignItems: 'center', flexWrap: 'nowrap' } } });

/** a person of the staff in a ring (a round photo card) */
const staffCard = () =>
  n('Box', null, [
    n('Box', null, [
      n('Text', { text: "{{ item.icon || slice(item.name, 0, 1) }}" }, null, { style: { base: { width: 58, height: 58, borderRadius: 29, backgroundColor: '$bg', fontSize: 26, textAlign: 'center', lineHeight: 58 } } }),
    ], { style: { base: { width: 66, height: 66, borderRadius: 33, padding: 4, backgroundImage: 'linear-gradient(135deg, #f59e0b 0%, #db2777 55%, #7c3aed 100%)', alignSelf: 'center' } } }),
    n('Text', { text: bind('item.name'), lines: 1, anchor: 'staff-{{item.id}}' }, null, { style: { base: { fontSize: 13, fontWeight: '600', textAlign: 'center' } } }),
    n('Text', { text: '{{ tr(item.title) }}', lines: 1 }, null, { when: expr('item.title'), style: { base: { fontSize: 11, textAlign: 'center', ...muted } } }),
  ], { name: 'Staff', events: go('/book?staff={{item.id}}'), style: { base: { gap: 4, alignItems: 'center' } } });

/** a booking in a list: when, what, who, its status */
const bookingRow = () =>
  n('Row', null, [
    n('Box', null, [], { style: { base: { width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: STATUS_COLOR } } }),
    n('Box', null, [
      n('Text', { text: WHEN, anchor: 'booking-{{item.id}}' }, null, { style: { base: { fontSize: 15, fontWeight: '600' } } }),
      n('Text', { text: '{{ tr(item.service.title) }} · {{ item.staff.title }}', lines: 1 }, null, { style: { base: { fontSize: 13, ...muted } } }),
    ], { style: { base: { flex: 1, gap: 2, minWidth: 0 } } }),
    n('Text', { text: STATUS_TEXT }, null, { style: { base: { fontSize: 12, fontWeight: '600', color: STATUS_COLOR } } }),
  ], { name: 'Booking', events: go('/bookings/{{item.id}}'), style: { base: { gap: 12, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '$separator', flexWrap: 'nowrap' } } });

/** a choice of the booking page: chosen on the color of the site, else on the muted one */
const chip = (text: string, to: string, chosen: string, anchor: string, extra: object = {}) =>
  n('Box', { anchor }, [n('Text', { text }, null, { style: { base: { fontSize: 14, fontWeight: '500' } } })], {
    events: go(to),
    style: { base: { swatch: `{{ ${chosen} ? 'pick' : 'muted' }}`, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, ...extra } },
  });
const q = (k: string) => `params.${k} || ''`;
const bookTo = (over: { [k: string]: string }) => {
  const parts = ['service', 'staff', 'day'].map((k) => `${k}={{ ${over[k] ?? q(k)} }}`);
  return `/book?${parts.join('&')}`;
};

// ---- pages

const home = (): PageDoc => {
  start();
  return page('home', '/', [
    section([
      n('Box', null, [
        n('Heading', { text: t('剪发、染发、护理，在线预约', 'Cuts, colour and care: book online'), level: 1, anchor: 'hero' }, null, { style: { base: { fontSize: 28, lineHeight: 36 } } }),
        n('Text', { text: t('选服务、选发型师、选时间。同一个时间不会被约两次；需要改时间，提前两小时取消就好。', 'Choose a service, a stylist and a time. No time is booked twice; to change it, cancel two hours before.') }, null, { style: { base: { fontSize: 15, lineHeight: 22 } } }),
        n('Row', null, [
          n('Button', { text: t('马上预约', 'Book now'), anchor: 'hero-book' }, null, { events: go('/book') }),
          n('Button', { text: t('我的预约', 'My bookings'), kind: 'secondary', anchor: 'hero-mine' }, null, { when: expr('user'), events: go('/bookings') }),
        ], { style: { base: { gap: 10, flexWrap: 'wrap' } } }),
      ], { name: 'Hero', style: { base: { swatch: 'hero', gap: 12, padding: 24, borderRadius: 20 } } }),
      n('Box', null, [
        n('Heading', { text: t('下一个预约', 'Next'), level: 3 }),
        n('List', { items: bind('next'), layout: 'wide', gap: 0, pager: 'none' }, null, { name: 'Next', slots: { item: [bookingRow()] } }),
      ], { name: 'Mine', when: expr('user && next && len(next.items) > 0'), style: { base: { gap: 8 } } }),
      n('Heading', { text: t('服务项目', 'Services'), level: 3 }),
      n('List', { items: bind('services'), layout: 'grid', gap: 12, pager: 'none', cols: 1, colsMobileAbove: 2, colsTabletAbove: 3 }, null, { name: 'Services', slots: { item: [serviceCard()] } }),
      n('Heading', { text: t('发型师', 'Our stylists'), level: 3 }),
      n('List', { items: bind('staff'), layout: 'icons', gap: 16, pager: 'none', itemWidth: 84 }, null, { name: 'Stylists', slots: { item: [staffCard()] } }),
    ]),
  ], {
    meta: { title: t('花间预约', 'Petal Booking'), description: t('在线预约剪发、染发和护理', 'Book cuts, colour and care online') },
    data: {
      services: { from: 'collection', collection: 'service', filter: { on: true }, sort: ['sort', 'id'], limit: 50 },
      staff: { from: 'collection', collection: 'staff', filter: { on: true }, sort: ['sort', 'id'], limit: 50 },
      next: { from: 'collection', collection: 'booking', filter: { created_by: '$USER', status: 'booked', start: { _gte: '$NOW' } }, sort: ['start'], limit: 3, expand: ['service', 'staff'], when: expr('user'), live: true },
    },
  });
};

const servicePage = (): PageDoc => {
  start();
  return page('service', '/services/:id', [
    section([
      n('Link', { text: t('← 全部服务', '← All services'), to: '/' }, null, { style: { base: { fontSize: 14 } } }),
      n('Row', null, [
        n('Text', { text: "{{ record.icon || '✂️' }}" }, null, { style: { base: { fontSize: 44 } } }),
        n('Box', null, [
          n('Heading', { text: '{{ tr(record.name) }}', level: 2, anchor: 'service-name' }),
          n('Text', { text: "{{ record.duration + (lang == 'zh' ? ' 分钟 · ' : ' min · ') + money(record.price, '¥', 0) }}" }, null, { style: { base: muted } }),
        ], { style: { base: { flex: 1, gap: 4 } } }),
      ], { style: { base: { gap: 14, alignItems: 'center' } } }),
      n('Text', { text: '{{ tr(record.description) }}' }, null, { when: expr('record.description'), style: { base: { fontSize: 15, lineHeight: 24 } } }),
      n('Button', { text: t('预约这个服务', 'Book this'), anchor: 'book-this' }, null, { events: go('/book?service={{record.id}}') }),
      n('Comments', { collection: 'service', record: bind('record.id'), title: t('评价', 'Reviews'), anchor: 'reviews' }, null, { style: { base: { marginTop: 16 } } }),
    ], 'Service', 760),
  ], {
    meta: { title: '{{ tr(record.name) }}' },
    data: { record: { from: 'collection', collection: 'service', id: bind('params.id'), notFound: true } },
  });
};

const bookPage = (): PageDoc => {
  start();
  const step = (text: Value) => n('Text', { text }, null, { style: { base: { fontSize: 13, fontWeight: '600', ...muted, marginTop: 6 } } });
  const row = (list: string, item: CmsNode, name: string, when?: Value) =>
    n('List', { items: bind(list), layout: 'chips', gap: 8, pager: 'none' }, null, { name, ...(when ? { when } : {}), slots: { item: [item] } });
  return page('book', '/book', [
    section([
      n('Heading', { text: t('预约', 'Book'), level: 2 }),
      step(t('1 · 服务', '1 · Service')),
      row('services.items', chip('{{ tr(item.name) }}', bookTo({ service: 'item.id' }), 'item.id == params.service', 'pick-service-{{item.id}}'), 'Services'),
      step(t('2 · 发型师', '2 · Stylist')),
      row('staffList.items', chip('{{ item.name }}', bookTo({ staff: 'item.id' }), 'item.id == params.staff', 'pick-staff-{{item.id}}'), 'Stylists'),
      step(t('3 · 日期', '3 · Day')),
      row('days', chip("{{ date(item, 'MM-DD') }}", bookTo({ day: 'item' }), 'item == (params.day || today())', 'pick-day-{{item}}'), 'Days'),
      step(t('4 · 时间', '4 · Time')),
      n('Text', { text: t('先选服务和发型师。', 'Choose a service and a stylist first.') }, null, { when: expr('!params.service || !params.staff'), style: { base: muted } }),
      n('List', { items: bind('slots.items'), layout: 'chips', gap: 8, pager: 'none' }, null, {
        name: 'Times', when: expr('params.service && params.staff'),
        slots: {
          item: [chip('{{ item.time }}', "/book/confirm?service={{params.service}}&staff={{params.staff}}&start={{ item.start }}", 'false', 'slot-{{ replace(item.time, \':\', \'\') }}')],
          empty: [n('Text', { text: t('这一天没有空闲的时间了，换一天看看。', 'Nothing free on this day: try another.'), anchor: 'no-slots' }, null, { style: { base: muted } })],
        },
      }),
    ], 'Book', 760),
  ], {
    meta: { title: t('预约', 'Book') },
    data: {
      services: { from: 'collection', collection: 'service', filter: { on: true }, sort: ['sort', 'id'], limit: 50 },
      staffList: { from: 'collection', collection: 'staff', filter: { on: true }, sort: ['sort', 'id'], limit: 50 },
      days: { from: 'static', value: expr("map(range(0, 14), 'addDays(today(), item)')") },
      service: { from: 'collection', collection: 'service', id: bind('params.service'), when: expr('params.service') },
      staff: { from: 'collection', collection: 'staff', id: bind('params.staff'), when: expr('params.staff') },
      slots: {
        from: 'slots', when: expr('service && staff'), day: expr('params.day || today()'), hours: bind('staff.hours'), duration: bind('service.duration'), step: 15, lead: 30,
        // the times booked with this staff (the collection's noOverlap: its start and end, the cancelled ones don't count)
        taken: { collection: 'booking', filter: { staff: bind('params.staff') } },
        live: true,
      } as any,
    },
  });
};

const confirmPage = (): PageDoc => {
  start();
  return page('confirm', '/book/confirm', [
    section([
      n('Heading', { text: t('确认预约', 'Confirm'), level: 2 }),
      n('Box', null, [
        n('Text', { text: '{{ tr(service.name) }}', anchor: 'confirm-service' }, null, { style: { base: { fontSize: 18, fontWeight: '700' } } }),
        n('Text', { text: "{{ date(params.start, 'YYYY-MM-DD HH:mm') }} · {{ staff.name }}", anchor: 'confirm-when' }, null, { style: { base: { fontSize: 15 } } }),
        n('Text', { text: "{{ service.duration + (lang == 'zh' ? ' 分钟 · ' : ' min · ') + money(service.price, '¥', 0) }}" }, null, { style: { base: muted } }),
      ], { style: { base: { swatch: 'elevated', gap: 6, padding: 16, borderRadius: 16 } } }),
      n('Form', {
        collection: 'booking', flow: 'book', anchor: 'confirm-form', reset: false,
        extra: { service: bind('params.service'), staff: bind('params.staff'), start: bind('params.start') },
      }, [
        n('FormField', { field: 'phone' }),
        n('FormField', { field: 'note', kind: 'lines', rows: 3 }),
        n('FormSubmit', { text: t('确认预约', 'Book it') }),
      ], { name: 'Confirm', events: { success: [{ action: 'go', to: '/bookings/{{record.id}}', replace: true }] } }),
      n('Link', { text: t('← 换个时间', '← Another time'), to: '/book?service={{params.service}}&staff={{params.staff}}' }, null, { style: { base: { fontSize: 14 } } }),
    ], 'Confirm', 560),
  ], {
    access: LOGIN,
    meta: { title: t('确认预约', 'Confirm') },
    data: {
      service: { from: 'collection', collection: 'service', id: bind('params.service'), notFound: true },
      staff: { from: 'collection', collection: 'staff', id: bind('params.staff'), notFound: true },
    },
  });
};

const myBookings = (): PageDoc => {
  start();
  return page('bookings', '/bookings', [
    section([
      n('Heading', { text: t('我的预约', 'My bookings'), level: 2 }),
      n('List', { items: bind('coming'), layout: 'wide', gap: 0, pager: 'none' }, null, {
        name: 'Coming', slots: { item: [bookingRow()], empty: [n('Text', { text: t('没有待到的预约。', 'Nothing booked.') }, null, { style: { base: muted } })] },
      }),
      n('Heading', { text: t('以前的', 'Before'), level: 4 }, null, { style: { base: { marginTop: 12 } } }),
      n('List', { items: bind('past'), layout: 'wide', gap: 0, pager: 'links' }, null, { name: 'Past', slots: { item: [bookingRow()] } }),
    ], 'My bookings', 760),
  ], {
    access: LOGIN,
    meta: { title: t('我的预约', 'My bookings') },
    data: {
      coming: { from: 'collection', collection: 'booking', filter: { created_by: '$USER', start: { _gte: '$NOW' }, status: { _neq: 'cancelled' } }, sort: ['start'], limit: 50, expand: ['service', 'staff'], live: true },
      past: { from: 'collection', collection: 'booking', filter: { created_by: '$USER', _or: [{ start: { _lt: '$NOW' } }, { status: 'cancelled' }] }, sort: ['-start'], limit: 20, page: bind('params.page'), expand: ['service', 'staff'] },
    },
  });
};

const bookingPage = (): PageDoc => {
  start();
  const line = (label: Value, text: string, anchor?: string) =>
    n('Row', null, [
      n('Text', { text: label }, null, { style: { base: { width: 72, ...muted, fontSize: 14 } } }),
      n('Text', { text, ...(anchor ? { anchor } : {}) }, null, { style: { base: { flex: 1, fontSize: 15 } } }),
    ], { style: { base: { gap: 8, flexWrap: 'nowrap' } } });
  return page('booking', '/bookings/:id', [
    section([
      n('Link', { text: t('← 我的预约', '← My bookings'), to: '/bookings' }, null, { style: { base: { fontSize: 14 } } }),
      n('Heading', { text: "{{ date(record.start, 'YYYY-MM-DD HH:mm') }}", level: 2, anchor: 'booking-when' }),
      n('Text', { text: STATUS_TEXT.replace(/item\./g, 'record.'), anchor: 'booking-status' }, null, { style: { base: { fontWeight: '700', color: STATUS_COLOR.replace(/item\./g, 'record.') } } }),
      n('Box', null, [
        line(t('服务', 'Service'), '{{ tr(record.service.title) }}'),
        line(t('发型师', 'Stylist'), '{{ record.staff.title }}'),
        line(t('到', 'Until'), "{{ date(record.end, 'HH:mm') }}"),
        line(t('价格', 'Price'), "{{ money(record.price, '¥', 0) }}"),
        line(t('顾客', 'Customer'), '{{ record.customer }} {{ record.phone }}'),
        line(t('备注', 'Note'), '{{ record.note }}'),
      ], { style: { base: { swatch: 'elevated', gap: 10, padding: 16, borderRadius: 16 } } }),
      n('Button', { text: t('取消预约', 'Cancel it'), kind: 'danger', anchor: 'cancel' }, null, {
        when: expr("record.status == 'booked'"),
        events: { press: [{ action: 'flow.run', flow: 'cancel_booking', input: { id: bind('record.id') }, confirm: t('确定取消这个预约吗？', 'Cancel this booking?'), onSuccess: [{ action: 'toast', text: t('已取消', 'Cancelled'), kind: 'success' }, { action: 'reload' }] }] },
      }),
      n('Form', { collection: 'booking', id: bind('record.id'), values: bind('record'), reset: false, anchor: 'staff-form' }, [
        n('FormField', { field: 'status' }),
        n('FormField', { field: 'note', kind: 'lines', rows: 2 }),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'For the staff', when: IS_STAFF, events: { success: [{ action: 'reload' }] } }),
    ], 'Booking', 560),
  ], {
    access: LOGIN,
    meta: { title: t('预约', 'Booking') },
    data: { record: { from: 'collection', collection: 'booking', id: bind('params.id'), notFound: true, expand: ['service', 'staff'], live: true } },
  });
};

const schedulePage = (): PageDoc => {
  start();
  const dayStart = "addMinutes((params.day || today()) + 'T00:00', 0)";
  return page('schedule', '/schedule', [
    section([
      n('Heading', { text: t('日程', 'Schedule'), level: 2 }),
      n('Text', { text: t('当天的预约按发型师分列；点一个预约改状态，点空白处替顾客预约。', 'The bookings of the day by stylist; press one to change its status, a free time to book for a customer.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('Schedule', {
        items: bind('bookings'), resources: bind('staff'), resourceField: 'staff', resourceTitle: 'name', day: '{{ params.day }}', start: 'start', end: 'end',
        titleField: 'customer', subField: 'service', colorField: 'color', from: 9, to: 20, hourHeight: 64, step: 30,
        link: '/bookings/{id}', add: '/book?staff={resource}&day={date}', anchor: 'schedule',
      }, null, { name: 'Schedule' }),
      n('Row', null, [
        n('Text', { text: "{{ (lang == 'zh' ? '这一天：' : 'This day: ') + len(bookings.items) + (lang == 'zh' ? ' 个预约，' : ' bookings, ') + money(sumOf(bookings.items, 'price'), '¥', 0) }}", anchor: 'day-total' }, null, { style: { base: { fontSize: 14, ...muted } } }),
      ]),
    ], 'Schedule', 1080),
  ], {
    access: { roles: STAFF },
    meta: { title: t('日程', 'Schedule') },
    data: {
      staff: { from: 'collection', collection: 'staff', filter: { on: true }, sort: ['sort', 'id'], limit: 20 },
      bookings: {
        from: 'collection', collection: 'booking', sort: ['start'], limit: 300, expand: ['service'], live: true,
        filter: { status: { _neq: 'cancelled' }, start: { _gte: expr(dayStart), _lt: expr(`addMinutes(addDays(params.day || today(), 1) + 'T00:00', 0)`) } },
      },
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
      n('Button', { text: t('退出登录', 'Sign out'), kind: 'secondary', icon: '', anchor: 'sign-out' }, null, { events: { press: [{ action: 'member.logout' }, { action: 'go', to: '/', replace: true }] } }),
    ], 'Account'),
  ], { access: LOGIN, meta: { title: t('我的账号', 'My account') } });
};

const notFound = (): PageDoc => {
  start();
  return page('404', '/404', [narrow([n('Heading', { text: t('没有这个页面', 'No such page'), level: 2 }), n('Link', { text: t('回首页', 'Home'), to: '/' })], 'Not found')], { meta: { title: t('没有这个页面', 'No such page') } });
};

// ---- what a new salon has: its services and its staff

const WEEK = { mon: '09:00-12:00, 13:00-19:00', tue: '09:00-12:00, 13:00-19:00', wed: '09:00-12:00, 13:00-19:00', thu: '09:00-12:00, 13:00-19:00', fri: '09:00-12:00, 13:00-20:00', sat: '10:00-17:00' };
const services = [
  [t('洗剪吹', 'Cut and blow-dry'), t('洗发、剪发、吹造型。', 'Wash, cut and style.'), '✂️', 45, 88],
  [t('男士快剪', 'Quick cut'), t('十五分钟的快剪，不洗。', 'A quick cut in fifteen minutes, dry.'), '💈', 15, 38],
  [t('染发', 'Colour'), t('全头染色，含护色。', 'All-over colour with care.'), '🎨', 120, 368],
  [t('烫发', 'Perm'), t('数码烫或冷烫。', 'Digital or cold perm.'), '🌀', 150, 488],
  [t('头皮护理', 'Scalp care'), t('清洁、按摩和养护。', 'Cleansing, massage and care.'), '🌿', 60, 168],
].map(([name, description, icon, duration, price], i) => ({ id: i + 1, name, description, icon, duration, price, sort: (i + 1) * 10, on: true }));
const people = [
  ['Lily', t('首席发型师', 'Top stylist'), '👩‍🎨', WEEK],
  ['Jay', t('资深发型师', 'Senior stylist'), '🧑‍🎤', { ...WEEK, mon: '', sun: '10:00-17:00' }],
  ['Momo', t('染烫师', 'Colourist'), '👩‍🔬', { tue: '10:00-19:00', wed: '10:00-19:00', thu: '10:00-19:00', fri: '10:00-19:00', sat: '10:00-19:00', sun: '10:00-19:00' }],
].map(([name, title, icon, hours], i) => ({ id: i + 1, name, title, icon, hours, sort: (i + 1) * 10, on: true }));

/** the site of a new salon: its services and staff, no bookings yet */
export const bookingSite = async (): Promise<CmsBundle> => {
  const pages = [header(), footer(), frame(), home(), servicePage(), bookPage(), confirmPage(), myBookings(), bookingPage(), schedulePage(), noticesPage(), loginPage(), registerPage(), accountPage(), notFound()];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [service, staff, booking],
    records: { service: services, staff: people },
    flows: [book, cancel, remind],
    packages: [{ name: 'booking', label: 'Bookings', version: '1.0.0', records: ['service', 'staff'], site: true }],
  };
};
