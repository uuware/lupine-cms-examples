// The team tasks that a new installation starts with (CmsApi seedBundle): members make teams, others join a team by its
// code, a team has projects and tasks on a board (dragged from column to column, saved), on a calendar (by the day
// they are due), with comments and notices. Everything is a record, a page or a flow of the CMS: no code of its own.
//
// Who sees what (the rules of the collections, by records of another collection): a member sees the teams they are
// in, and the projects, tasks and members of those teams only (team_member: the subquery of their teams). A task can't
// be moved into a team they are not in. The owner of a team (who made it) changes it and removes its members.
//
// Flows: team_create (a team and its owner), join_team (by the code of a team), task_assigned (the member of the
// assignee, a notice to them), due_today (every morning: a notice for each task due today), my_tasks.
// Pages: home (my teams, my tasks), a team (its board, live), its calendar, a task (comments), new team, join, new
// task, notices; sign in and up, the account.

import type { CmsBundle, CollectionDef, FlowDef } from 'lupine.cms/api';
import type { ActionDef, CmsNode, PageDoc, SiteInfo, Value } from 'lupine.cms';
import { below, doc, from, go, n, start, t } from 'lupine.cms/templates';

const bind = (p: string): Value => ({ $bind: p });
const expr = (e: string): Value => ({ $expr: e });
const container = { maxWidth: 1180, width: '100%', alignSelf: 'center', paddingHorizontal: 16 };
const muted = { color: '$textSecondary' };

// ---- the site

const site: SiteInfo = {
  langs: ['zh', 'en'],
  langNames: { zh: '中文', en: 'English' },
  name: t('团队任务', 'Team Tasks'),
  defaultFrame: 'site',
  colors: {
    brand: { light: '#0d9488', dark: '#2dd4bf' },
    primary: { light: '#0d9488', dark: '#2dd4bf' },
    onPrimary: { light: '#ffffff', dark: '#042f2e' },
  },
  swatches: {
    hero: { label: t('首页横幅', 'The banner of the home page'), light: 'linear-gradient(135deg, #0f766e 0%, #0891b2 60%, #6366f1 100%)', dark: 'linear-gradient(135deg, #134e4a 0%, #164e63 60%, #312e81 100%)', text: '#ffffff' },
  },
};

// ---- collections: who sees what is said by the teams they are in

/** the teams of who asks (a subquery: the rules only) */
const MY_TEAMS = { from: 'team_member', field: 'team', filter: { member: '$USER' } };
/** the teams they made */
const MY_OWN_TEAMS = { from: 'team', field: 'id', filter: { created_by: '$USER' } };
const IN_MY_TEAMS: any = [{ roles: ['login'], filter: { team: { _in: MY_TEAMS } } }];

export const STATUS: [string, string, string, string][] = [
  ['todo', '待办', 'To do', '#64748b'],
  ['doing', '进行中', 'Doing', '#0ea5e9'],
  ['review', '待审核', 'Review', '#f59e0b'],
  ['done', '完成', 'Done', '#16a34a'],
];
const PRIORITY: [string, string, string][] = [['low', '低', 'Low'], ['normal', '普通', 'Normal'], ['high', '高', 'High'], ['urgent', '紧急', 'Urgent']];

const team: CollectionDef = {
  name: 'team',
  label: t('团队', 'Teams'),
  titleField: 'name',
  sort: ['name'],
  fields: [
    { name: 'name', type: 'text', label: t('名称', 'Name'), required: true, max: 40 },
    { name: 'description', type: 'longtext', label: t('介绍', 'Description'), max: 300 },
    { name: 'color', type: 'text', label: t('颜色', 'Color'), max: 20, hint: t('#0d9488', '#0d9488') },
    { name: 'code', type: 'text', label: t('邀请码', 'Code to join'), unique: true, max: 40, compute: 'code || upper(code(8))', hint: t('别人用它加入团队', 'Others join the team with it') },
  ],
  access: {
    list: [{ roles: ['login'], filter: { id: { _in: MY_TEAMS } } }] as any,
    get: [{ roles: ['login'], filter: { id: { _in: MY_TEAMS } } }] as any,
    update: [{ roles: ['login'], filter: { created_by: '$USER' }, fields: ['name', 'description', 'color'] }],
    delete: [{ roles: ['login'], filter: { created_by: '$USER' } }],
  },
};

const teamMember: CollectionDef = {
  name: 'team_member',
  label: t('团队成员', 'Members of teams'),
  titleField: 'name',
  sort: ['team', 'id'],
  fields: [
    { name: 'team', type: 'ref', ref: 'team', label: t('团队', 'Team'), required: true },
    { name: 'member', type: 'text', label: t('会员', 'Member'), required: true, max: 20, hint: t('会员的编号：m 加数字', 'The id of the member: m and a number') },
    { name: 'name', type: 'text', label: t('称呼', 'Name'), required: true, max: 40 },
    { name: 'role', type: 'select', label: t('角色', 'Role'), default: 'member', options: [{ value: 'owner', label: t('负责人', 'Owner') }, { value: 'member', label: t('成员', 'Member') }] },
  ],
  access: {
    list: IN_MY_TEAMS,
    get: IN_MY_TEAMS,
    // the owner removes a member (flows add them: team_create, join_team)
    delete: [{ roles: ['login'], filter: { team: { _in: MY_OWN_TEAMS }, role: { _neq: 'owner' } } }] as any,
  },
};

const project: CollectionDef = {
  name: 'project',
  label: t('项目', 'Projects'),
  titleField: 'name',
  sort: ['name'],
  fields: [
    { name: 'team', type: 'ref', ref: 'team', label: t('团队', 'Team'), required: true },
    { name: 'name', type: 'text', label: t('名称', 'Name'), required: true, max: 60 },
    { name: 'color', type: 'text', label: t('颜色', 'Color'), max: 20 },
  ],
  access: { list: IN_MY_TEAMS, get: IN_MY_TEAMS, create: IN_MY_TEAMS, update: IN_MY_TEAMS, delete: IN_MY_TEAMS },
};

const TASK_FIELDS = ['team', 'project', 'title', 'status', 'priority', 'assignee', 'due', 'description', 'sort'];
const task: CollectionDef = {
  name: 'task',
  label: t('任务', 'Tasks'),
  titleField: 'title',
  sort: ['sort', 'id'],
  fields: [
    { name: 'team', type: 'ref', ref: 'team', label: t('团队', 'Team'), required: true },
    { name: 'project', type: 'ref', ref: 'project', label: t('项目', 'Project') },
    { name: 'title', type: 'text', label: t('标题', 'Title'), required: true, max: 120 },
    { name: 'status', type: 'select', label: t('状态', 'Status'), default: 'todo', required: true, options: STATUS.map(([value, zh, en]) => ({ value, label: t(zh, en) })) },
    { name: 'priority', type: 'select', label: t('优先级', 'Priority'), default: 'normal', options: PRIORITY.map(([value, zh, en]) => ({ value, label: t(zh, en) })) },
    { name: 'assignee', type: 'ref', ref: 'team_member', label: t('负责人', 'Assignee') },
    { name: 'assignee_member', type: 'text', label: t('负责人（会员）', 'Assignee (member)'), max: 20, hint: t('服务器写：负责人的会员编号', 'By the server: the member of the assignee') },
    { name: 'due', type: 'date', label: t('截止日期', 'Due') },
    { name: 'description', type: 'longtext', label: t('说明', 'Description'), max: 2000 },
    { name: 'sort', type: 'int', label: t('排序', 'Order'), default: 0 },
  ],
  access: {
    list: IN_MY_TEAMS,
    get: IN_MY_TEAMS,
    create: [{ roles: ['login'], filter: { team: { _in: MY_TEAMS } }, fields: TASK_FIELDS }] as any,
    update: [{ roles: ['login'], filter: { team: { _in: MY_TEAMS } }, fields: TASK_FIELDS }] as any,
    delete: IN_MY_TEAMS,
  },
  comments: { roles: ['login'], notify: ['created_by', 'assignee_member'], link: '/tasks/{{id}}' },
};

// ---- flows

/** a new team, and who made it as its owner */
const teamCreate: FlowDef = {
  name: 'team_create',
  label: t('新建团队', 'A new team'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'team',
  input: [{ name: 'name' }, { name: 'description' }, { name: 'color' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['name'] } },
    { id: 'save', type: 'record.create', opts: { collection: 'team', data: { name: '{{input.name}}', description: '{{input.description}}', color: '{{input.color}}' } } },
    { id: 'owner', type: 'record.create', opts: { collection: 'team_member', data: { team: bind('steps.save.id'), member: '{{user.id}}', name: '{{user.name}}', role: 'owner' } } },
    { id: 'answer', type: 'respond', opts: { value: bind('steps.save') } },
  ],
};

/** joining a team by its code (once); the members of the team are told */
const joinTeam: FlowDef = {
  name: 'join_team',
  label: t('加入团队', 'Join a team'),
  trigger: { type: 'form' },
  access: { roles: ['login'] },
  collection: 'team',
  input: [{ name: 'code' }],
  steps: [
    { id: 'need', type: 'check.required', opts: { fields: ['code'] } },
    { id: 'team', type: 'record.get', opts: { collection: 'team', filter: { code: '{{ upper(trim(input.code)) }}' } } },
    { id: 'found', type: 'check.rule', opts: { cond: expr('!!steps.team'), field: 'code', message: t('没有这个邀请码', 'No team has this code') } },
    { id: 'already', type: 'record.count', opts: { collection: 'team_member', filter: { team: bind('steps.team.id'), member: '{{user.id}}' } } },
    {
      id: 'new', type: 'if', opts: { cond: expr('steps.already == 0') },
      steps: [
        { id: 'others', type: 'record.list', opts: { collection: 'team_member', filter: { team: bind('steps.team.id') }, limit: 200 } },
        { id: 'add', type: 'record.create', opts: { collection: 'team_member', data: { team: bind('steps.team.id'), member: '{{user.id}}', name: '{{user.name}}', role: 'member' } } },
        { id: 'tell', type: 'notify', opts: { to: expr('pluck(steps.others, "member")'), title: t('{{user.name}} 加入了「{{steps.team.name}}」', '{{user.name}} joined "{{steps.team.name}}"'), link: '/teams/{{steps.team.id}}' } },
      ],
    },
    { id: 'answer', type: 'respond', opts: { value: { id: bind('steps.team.id'), name: bind('steps.team.name') } } },
  ],
};

/** a task with a new assignee: the member behind them (for the notices of comments), and a notice to them */
const taskAssigned: FlowDef = {
  name: 'task_assigned',
  label: t('任务有了负责人', 'A task is assigned'),
  trigger: { type: 'record.after', collection: 'task', actions: ['create', 'update'], when: expr('input.assignee && (!trigger.old || input.assignee != trigger.old.assignee)') },
  steps: [
    { id: 'who', type: 'record.get', opts: { collection: 'team_member', id: '{{input.assignee}}' } },
    {
      id: 'found', type: 'if', opts: { cond: expr('!!steps.who') },
      steps: [
        { id: 'mark', type: 'record.update', opts: { collection: 'task', id: '{{trigger.id}}', data: { assignee_member: '{{steps.who.member}}' } } },
        { id: 'tell', type: 'notify', opts: { to: '{{steps.who.member}}', title: t('你负责：{{input.title}}', 'Yours: {{input.title}}'), body: '{{ input.due ? input.due : "" }}', link: '/tasks/{{trigger.id}}' } },
      ],
    },
  ],
};

/** every morning: a notice for each task due today that is not done */
const dueToday: FlowDef = {
  name: 'due_today',
  label: t('今天到期的提醒', 'Due today'),
  trigger: { type: 'schedule', at: '08:00' },
  steps: [
    { id: 'list', type: 'record.list', opts: { collection: 'task', filter: { due: '$TODAY', status: { _neq: 'done' }, assignee_member: { _null: false } }, limit: 200 } },
    {
      id: 'each', type: 'loop', opts: { list: '{{steps.list}}' },
      steps: [{ id: 'tell', type: 'notify', opts: { to: '{{item.assignee_member}}', title: t('今天到期：{{item.title}}', 'Due today: {{item.title}}'), link: '/tasks/{{item.id}}', me: true } }],
    },
    { id: 'answer', type: 'respond', opts: { value: { count: expr('len(steps.list)') } } },
  ],
};

/** what is mine: my tasks that are not done (a data source of the home page) */
const myTasks: FlowDef = {
  name: 'my_tasks',
  label: t('我的任务', 'My tasks'),
  trigger: { type: 'manual' },
  access: { roles: ['login'] },
  steps: [
    { id: 'list', type: 'record.list', opts: { collection: 'task', filter: { assignee_member: '{{user.id}}', status: { _neq: 'done' } }, sort: ['due', 'id'], limit: 50 } },
    { id: 'answer', type: 'respond', opts: { value: { items: bind('steps.list') } } },
  ],
};

// ---- header, footer, frame

const ADMIN = expr("user && contains(user.roles, 'admin')");
const menuLinks = (size: number) => [
  n('Link', { text: t('我的团队', 'My teams'), to: '/' }, null, { style: { base: { fontSize: size, color: '$text' } } }),
  n('Link', { text: t('加入团队', 'Join a team'), to: '/join' }, null, { when: expr('user'), style: { base: { fontSize: size, color: '$text' } } }),
];
const header = (): PageDoc => {
  start();
  return doc('header', 'global', n('Box', null, [
    n('Box', null, [
      n('Heading', { text: { $expr: "lang == 'zh' ? '✓ 团队任务' : '✓ Team Tasks'" }, level: 4 }, null, { events: go('/'), style: { base: { color: '$brand' } } }),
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
  return doc('footer', 'global', n('Section', { width: 'contained', maxWidth: 1180 }, [
    n('Text', { text: t('团队、看板、日历、评论和通知都是 lupine.cms 的记录、页面和流程：在 /admin 里改。', 'Teams, the board, the calendar, comments and notices are records, pages and flows of lupine.cms: change them in /admin.') }, null, { style: { base: { fontSize: 13, color: '$textTertiary', textAlign: 'center' } } }),
  ], { style: { base: { gap: 8, paddingVertical: 24, marginTop: 24, backgroundColor: '$bgSecondary' } } }));
};

const frame = (): PageDoc => {
  start();
  return doc('site', 'frame', n('Page', null, [n('Slot'), { id: 'foot', type: '$ref', ref: 'footer' }], {
    slots: { top: [{ id: 'head', type: '$ref', ref: 'header' }] },
  }));
};

// ---- pieces of pages

const section = (children: CmsNode[], name?: string, maxWidth = 1180) =>
  n('Section', { width: 'contained', maxWidth }, children, { name, style: { base: { gap: 16, paddingVertical: 20 } } });
const page = (id: string, path: string, children: CmsNode[], extra: Partial<PageDoc> = {}) => doc(id, 'page', n('Page', null, children), { path, ...extra });
const LOGIN = { login: true };
const STATUS_COLOR = `{{ ${STATUS.map(([v, , , c]) => `item.status == '${v}' ? '${c}' : `).join('')}'#64748b' }}`;
const LATE = "{{ item.due && item.due < today() && item.status != 'done' ? '#dc2626' : '#64748b' }}";

/** a task on the board: its title, its priority, when, who */
const taskCard = () =>
  n('Box', null, [
    n('Text', { text: bind('item.title'), lines: 3, anchor: 'card-{{item.id}}' }, null, { style: { base: { fontSize: 14, fontWeight: '500' } } }),
    n('Row', null, [
      n('Text', { text: "{{ item.priority == 'urgent' ? (lang == 'zh' ? '紧急' : 'Urgent') : (lang == 'zh' ? '高' : 'High') }}" }, null, {
        when: expr("item.priority == 'high' || item.priority == 'urgent'"),
        style: { base: { fontSize: 11, fontWeight: '600', color: '#fff', backgroundColor: "{{ item.priority == 'urgent' ? '#dc2626' : '#ea580c' }}", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 } },
      }),
      n('Text', { text: '📅 {{ item.due }}' }, null, { when: expr('item.due'), style: { base: { fontSize: 12, color: LATE } } }),
      n('Spacer', { fill: true }),
      n('Text', { text: '{{ item.assignee.title }}' }, null, { when: expr('item.assignee'), style: { base: { fontSize: 12, ...muted } } }),
    ], { style: { base: { gap: 6, alignItems: 'center', flexWrap: 'wrap' } } }),
  ], { name: 'Task', style: { base: { padding: 10, gap: 6 } } });

// ---- pages

const home = (): PageDoc => {
  start();
  const teamCard = n('Box', null, [
    n('Box', null, [], { style: { base: { height: 4, borderRadius: 2, backgroundColor: "{{ item.color || '#0d9488' }}" } } }),
    n('Heading', { text: bind('item.name'), level: 4, anchor: 'team-{{item.id}}' }),
    n('Text', { text: bind('item.description'), lines: 2 }, null, { when: expr('item.description'), style: { base: { fontSize: 13, ...muted } } }),
  ], { name: 'Team', events: go('/teams/{{item.id}}'), style: { base: { swatch: 'elevated', gap: 6, padding: 16, borderRadius: 14, minHeight: 96 } } });
  const myTask = n('Row', null, [
    n('Box', null, [], { style: { base: { width: 8, height: 8, borderRadius: 4, backgroundColor: STATUS_COLOR } } }),
    n('Text', { text: bind('item.title'), lines: 1, anchor: 'mine-{{item.id}}' }, null, { style: { base: { flex: 1, fontSize: 14 } } }),
    n('Text', { text: '{{ item.due }}' }, null, { when: expr('item.due'), style: { base: { fontSize: 12, color: LATE } } }),
  ], { name: 'My task', events: go('/tasks/{{item.id}}'), style: { base: { gap: 10, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '$separator' } } });
  return page('home', '/', [
    section([
      n('Box', null, [
        n('Heading', { text: t('团队的任务，一块看板', 'The tasks of a team, on one board'), level: 1, anchor: 'hero' }, null, { style: { base: { fontSize: 28, lineHeight: 36 } } }),
        n('Text', { text: t('建一个团队，把邀请码发给同事。任务在看板上拖动，在日历上看截止日期；评论、@提到和通知都会实时出现。', 'Make a team and send its code to the others. Drag tasks on the board, see what is due on the calendar; comments, @mentions and notices come as they happen.') }, null, { style: { base: { fontSize: 15, lineHeight: 22 } } }),
        n('Row', null, [
          n('Button', { text: t('登录', 'Sign in'), anchor: 'hero-login' }, null, { when: expr('!user'), events: go('/login') }),
          n('Button', { text: t('注册', 'Sign up'), kind: 'secondary' }, null, { when: expr('!user'), events: go('/register') }),
          n('Button', { text: t('新建团队', 'A new team'), anchor: 'new-team' }, null, { when: expr('user'), events: go('/teams/new') }),
          n('Button', { text: t('用邀请码加入', 'Join with a code'), kind: 'secondary', anchor: 'join' }, null, { when: expr('user'), events: go('/join') }),
        ], { style: { base: { gap: 10, flexWrap: 'wrap' } } }),
      ], { name: 'Hero', style: { base: { swatch: 'hero', gap: 12, padding: 24, borderRadius: 20 } } }),
      n('Box', null, [
        n('Heading', { text: t('我的团队', 'My teams'), level: 3 }),
        n('List', { items: bind('teams'), layout: 'grid', gap: 12, pager: 'none', cols: 1, colsMobileAbove: 2, colsTabletAbove: 3 }, null, {
          name: 'Teams',
          slots: { item: [teamCard], empty: [n('Text', { text: t('还没有团队：新建一个，或用邀请码加入。', 'No team yet: make one, or join one with its code.') }, null, { style: { base: muted } })] },
        }),
        n('Heading', { text: t('我负责的任务', 'My tasks'), level: 3 }, null, { style: { base: { marginTop: 12 } } }),
        n('List', { items: bind('mine.items'), layout: 'wide', gap: 0, pager: 'none' }, null, {
          name: 'My tasks',
          slots: { item: [myTask], empty: [n('Text', { text: t('没有未完成的任务。', 'Nothing to do.') }, null, { style: { base: muted } })] },
        }),
      ], { name: 'Mine', when: expr('user'), style: { base: { gap: 12 } } }),
    ]),
  ], {
    meta: { title: t('团队任务', 'Team Tasks'), description: t('看板、日历、评论和通知', 'A board, a calendar, comments and notices') },
    data: {
      teams: { from: 'collection', collection: 'team', sort: ['name'], limit: 100, when: expr('user'), live: true },
      mine: { from: 'flow', flow: 'my_tasks', when: expr('user') },
    },
  });
};

const teamPage = (): PageDoc => {
  start();
  const member = n('Row', null, [
    n('Avatar', { name: bind('item.name'), size: 28 }),
    n('Text', { text: bind('item.name') }, null, { style: { base: { fontSize: 14 } } }),
    n('Text', { text: t('负责人', 'Owner') }, null, { when: expr("item.role == 'owner'"), style: { base: { fontSize: 11, ...muted } } }),
  ], { name: 'Member', style: { base: { gap: 8, alignItems: 'center' } } });
  return page('team', '/teams/:id', [
    section([
      n('Row', null, [
        n('Box', null, [
          n('Heading', { text: bind('team.name'), level: 2, anchor: 'team-name' }),
          n('Text', { text: bind('team.description') }, null, { when: expr('team.description'), style: { base: { ...muted, fontSize: 14 } } }),
        ], { style: { base: { flex: 1, gap: 4, minWidth: 220 } } }),
        n('Button', { text: t('新任务', 'A new task'), anchor: 'new-task' }, null, { events: go('/tasks/new?team={{team.id}}') }),
        n('Button', { text: t('日历', 'Calendar'), kind: 'secondary', anchor: 'to-calendar' }, null, { events: go('/teams/{{team.id}}/calendar') }),
      ], { style: { base: { gap: 10, alignItems: 'center', flexWrap: 'wrap' } } }),
      n('Board', {
        items: bind('tasks'), collection: 'task', field: 'status', order: 'sort', titleField: 'title', link: '/tasks/{id}',
        add: expr("'/tasks/new?team=' + team.id + '&status={column}'"), columnWidth: 260, anchor: 'board',
      }, null, { name: 'Board', slots: { card: [taskCard()] } }),
      n('Box', null, [
        n('Heading', { text: t('成员', 'Members'), level: 4 }),
        n('List', { items: bind('members'), layout: 'wide', gap: 8, pager: 'none' }, null, { name: 'Members', slots: { item: [member] } }),
        n('Text', { text: t('邀请码：{{team.code}}（别人在“加入团队”里填它）', 'The code to join: {{team.code}} (others type it in Join a team)'), anchor: 'team-code' }, null, { name: 'Code', style: { base: { fontSize: 13, ...muted } } }),
      ], { style: { base: { gap: 8, marginTop: 8 } } }),
    ]),
  ], {
    access: LOGIN,
    meta: { title: bind('team.name') },
    data: {
      team: { from: 'collection', collection: 'team', id: bind('params.id'), notFound: true },
      tasks: { from: 'collection', collection: 'task', filter: { team: bind('params.id') }, sort: ['sort', 'id'], limit: 300, expand: ['assignee'], live: true },
      members: { from: 'collection', collection: 'team_member', filter: { team: bind('params.id') }, limit: 200, live: true },
    },
  });
};

const calendarPage = (): PageDoc => {
  start();
  return page('team-calendar', '/teams/:id/calendar', [
    section([
      n('Row', null, [
        n('Heading', { text: "{{ team.name }} · {{ lang == 'zh' ? '日历' : 'Calendar' }}", level: 2 }, null, { style: { base: { flex: 1 } } }),
        n('Button', { text: t('看板', 'Board'), kind: 'secondary', anchor: 'to-board' }, null, { events: go('/teams/{{team.id}}') }),
      ], { style: { base: { gap: 10, alignItems: 'center' } } }),
      n('Text', { text: t('任务在截止那天。拖到别的日子就改了截止日期；点空白的日子新建一个。', 'Tasks are on the day they are due. Drag one to another day to change it; press an empty day for a new one.') }, null, { style: { base: { ...muted, fontSize: 14 } } }),
      n('Calendar', {
        items: bind('tasks'), collection: 'task', start: 'due', titleField: 'title', view: 'month', views: 'month,week,list', weekStart: 1,
        link: '/tasks/{id}', add: expr("'/tasks/new?team=' + team.id + '&due={date}'"), anchor: 'calendar',
      }, null, { name: 'Calendar' }),
    ]),
  ], {
    access: LOGIN,
    meta: { title: t('日历', 'Calendar') },
    data: {
      team: { from: 'collection', collection: 'team', id: bind('params.id'), notFound: true },
      tasks: { from: 'collection', collection: 'task', filter: { team: bind('params.id'), due: { _null: false } }, limit: 500, live: true },
    },
  });
};

const taskPage = (): PageDoc => {
  start();
  const fields = ['title', 'status', 'priority', 'assignee', 'due', 'project', 'description'];
  return page('task', '/tasks/:id', [
    section([
      n('Link', { text: "{{ '← ' + (team.name || '') }}", to: '/teams/{{record.team}}', anchor: 'back' }, null, { name: 'Back', style: { base: { fontSize: 14 } } }),
      n('Heading', { text: bind('record.title'), level: 2, anchor: 'task-title' }),
      n('Form', { collection: 'task', id: bind('record.id'), values: bind('record'), reset: false, anchor: 'task-form' }, [
        ...fields.map((f) => n('FormField', { field: f, ...(f === 'description' ? { kind: 'lines', rows: 5 } : {}) })),
        n('FormSubmit', { text: t('保存', 'Save') }),
      ], { name: 'Task' }),
      n('Comments', { collection: 'task', record: bind('record.id'), anchor: 'comments' }, null, { style: { base: { marginTop: 16 } } }),
    ], 'Task', 760),
  ], {
    access: LOGIN,
    meta: { title: bind('record.title') },
    data: {
      record: { from: 'collection', collection: 'task', id: bind('params.id'), notFound: true },
      team: { from: 'collection', collection: 'team', id: bind('record.team') },
    },
  });
};

const newTaskPage = (): PageDoc => {
  start();
  const fields = ['team', 'title', 'status', 'priority', 'assignee', 'due', 'project', 'description'];
  return page('task-new', '/tasks/new', [
    section([
      n('Heading', { text: t('新任务', 'A new task'), level: 2 }),
      n('Form', {
        collection: 'task', anchor: 'task-new',
        values: expr("{ team: number(params.team) || null, status: params.status || 'todo', due: params.due || null, priority: 'normal' }"),
      }, [
        ...fields.map((f) => n('FormField', { field: f, ...(f === 'description' ? { kind: 'lines', rows: 4 } : {}) })),
        n('FormSubmit', { text: t('添加', 'Add') }),
      ], { name: 'New task', events: { success: [{ action: 'go', to: '/teams/{{record.team}}', replace: true }] } }),
    ], 'New task', 760),
  ], { access: LOGIN, meta: { title: t('新任务', 'A new task') } });
};

const newTeamPage = (): PageDoc => {
  start();
  return page('team-new', '/teams/new', [
    section([
      n('Heading', { text: t('新建团队', 'A new team'), level: 2 }),
      n('Form', { collection: 'team', flow: 'team_create', anchor: 'team-new' }, [
        n('FormField', { field: 'name' }),
        n('FormField', { field: 'description', kind: 'lines', rows: 3 }),
        n('FormField', { field: 'color' }),
        n('FormSubmit', { text: t('建好', 'Make it') }),
      ], { name: 'New team', events: { success: [{ action: 'go', to: '/teams/{{record.id}}', replace: true }] } }),
    ], 'New team', 560),
  ], { access: LOGIN, meta: { title: t('新建团队', 'A new team') } });
};

const joinPage = (): PageDoc => {
  start();
  return page('join', '/join', [
    section([
      n('Heading', { text: t('加入团队', 'Join a team'), level: 2 }),
      n('Text', { text: t('填团队负责人给你的邀请码。', 'Type the code the owner of the team gave you.') }, null, { style: { base: muted } }),
      n('Form', { collection: 'team', flow: 'join_team', anchor: 'join-form' }, [
        n('FormField', { field: 'code', placeholder: 'AB12CD34', hint: '' }),
        n('FormSubmit', { text: t('加入', 'Join') }),
      ], { name: 'Join', events: { success: [{ action: 'go', to: '/teams/{{record.id}}', replace: true }] } }),
    ], 'Join', 560),
  ], { access: LOGIN, meta: { title: t('加入团队', 'Join a team') } });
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

/** the site of a new installation: no teams yet (members make them) */
export const tasksSite = async (): Promise<CmsBundle> => {
  const pages = [header(), footer(), frame(), home(), teamPage(), calendarPage(), taskPage(), newTaskPage(), newTeamPage(), joinPage(), noticesPage(), loginPage(), registerPage(), accountPage(), notFound()];
  return {
    lupineCms: 1,
    site,
    pages: pages.map((draft) => ({ draft, published: 'draft' as const })),
    collections: [team, teamMember, project, task],
    flows: [teamCreate, joinTeam, taskAssigned, dueToday, myTasks],
    packages: [{ name: 'tasks', label: 'Team tasks', version: '1.0.0', site: true }],
  };
};
