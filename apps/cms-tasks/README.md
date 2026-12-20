# CMS Tasks

Team tasks made with lupine.cms. A member makes a team and gives its code to the others, who join with it. A team has tasks on a board (a column for each status; a card is held and dragged to another place, and the task is saved) and on a calendar (by the day they are due; an event dragged to another day changes it). A task has comments (replies, @mentions), and an assignee who is told. A notice bell in the header shows what is new. The board, the bell and the comments follow the server: what the others do shows without a reload. Every morning the members are told of their tasks due that day.

The pages, collections, flows and rules are those of the CMS (edited in the designer at `/admin`); the app has no code of its own. The same site is an app for iOS, Android, macOS, Windows and the web.

A new site has no teams: members make them.

| Part | |
| --- | --- |
| `api/src/site/site.ts` | the site a new installation starts with (a bundle of the CMS, made in code), changed in the designer afterwards:<br>• the collections `team` (name, description, color, a code made by `compute`), `team_member` (team, member, name, role), `project` and `task` (team, project, title, status, priority, assignee, due, description, order; comments on)<br>• the rules: a member sees the teams they are in, and the members, projects and tasks of those teams only (`_in` a subquery of `team_member`); the owner changes the team and removes members<br>• the flows `team_create`, `join_team` (by the code; the members are told), `task_assigned` (the member of the assignee, a notice to them), `due_today` (every day at 08:00), `my_tasks`<br>• the pages |
| `app/src/look.ts` | the color of the app in every control (`setAccent`) |
| `tests/tasks.test.ts` | the test of the server (`npm run tasks:test`, a site in memory):<br>• a team and its owner; joining by the code (once), the members are told<br>• a member outside the team sees nothing of it and can't add a task to it; a task can't be moved into a team they are not in<br>• the board's data and columns; a card moved to Done; my tasks; the calendar's tasks<br>• an assignee is told; comments, a reply, the notices of the comments; the morning flow<br>• the owner removes a member, who then sees nothing |
| `app/src/index.test.tsx` | the test of the app (a member of its own each run): a team with tasks, the board, the calendar, a comment, the notices, a page that is not there |

## Pages

| Address | |
| --- | --- |
| `/` | the banner; my teams and my tasks (signed in) |
| `/teams/new`, `/join` | a new team; joining one by its code |
| `/teams/:id` | the board of the team (live), its members, its code |
| `/teams/:id/calendar` | the tasks on the days they are due (month, week, list) |
| `/tasks/new`, `/tasks/:id` | a new task (from the + of a column, an empty day of the calendar); a task with its comments |
| `/notices` | the notices of the member |
| `/login`, `/register`, `/account` | the account of a member |

## Running it

```bash
npm run dev                   # cms-tasks in APPS and DOMAINS:cms-tasks=cms-tasks.app.localhost in .env
npm run tasks:run-mac         # also tasks:run-ios, tasks:run-android, tasks:run-exe
npm run tasks:test            # tests/tasks.test.ts: the data of the server, in memory
npm run native -- test macos --app=apps/cms-tasks --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-tasks.WEB.API_BASE_URL` (`.env.development` for the runs, `.env.mobile` for the builds of the stores). To send the morning notices by mail too, the site needs `CMS_MAIL` and the step `notify` its `mail` option.

## What it shows of lupine.cms

- rules by the records of another collection (`{ team: { _in: { from: 'team_member', field: 'team', filter: { member: '$USER' } } } }`);
- the blocks `Board` (kanban) and `Calendar` over the records of a data source, saving what is dragged;
- data sources with `live: true`, the blocks `Comments`, `NoticeBell` and `NoticeList`;
- the flow step `notify` (a text in each language), a record trigger with `when`, a schedule.
