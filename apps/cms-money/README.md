# CMS Money

A money book made with lupine.cms («小账本», Pocket Book). A member writes down what they spent and earned (an amount, a category, a day, a note) and sees this month's figures, the last six months as columns (earned and spent) and this month's spending by category as a donut. A month's entries can be paged through and downloaded as a CSV file (shared on a phone, downloaded on a computer). Categories get a monthly budget with a bar of what the month took. Recurring entries (the rent on the 1st, the salary) are written by the server each month in the morning, with a notice. An entry made while the phone is offline is kept on it and sent when it is back. A new member can fill in three months of examples to see the charts.

Everything of a member is theirs alone: the rules of the collections are `{ created_by: '$USER' }`, also for the CSV. The pages, collections, flows and rules are those of the CMS (edited in the designer at `/admin`); the app has no code of its own. The same site is an app for iOS, Android, macOS, Windows and the web.

| Part | |
| --- | --- |
| `api/src/site/site.ts` | the site a new installation starts with (a bundle of the CMS, made in code), changed in the designer afterwards:<br>• the collections `category` (the site's: name in each language, kind, icon, color), `entry` (kind, amount, category, date, note; from a recurring one), `budget` (category, amount a month), `recurring` (kind, amount, category, day of the month, note, on, the month last written)<br>• the rules: a member lists, changes and downloads (`export`) their own records only<br>• the flows `recur` (every day at 06:00: the recurring entries whose day has come and that weren't written this month, each for its member: `record.create` with `owner`), `delete_entry` (one's own), `sample` (the examples, in the language of the page, once)<br>• the pages; 10 categories |
| `app/src/look.ts` | the color of the app in every control (`setAccent`) |
| `tests/money.test.ts` | the test of the server (`npm run money:test`, a site in memory):<br>• a visitor sees no data; the examples (once)<br>• the figures of the month, six months by kind, the spending by category with the names of the categories<br>• another member sees nothing of them, can't change or delete them<br>• an entry of the form; a bad amount and a visitor refused; changing and deleting one's own<br>• a month's entries; the budgets and what the month took<br>• the recurring entries: written for their member, once a month, with a notice<br>• the CSV: one's own, the fields of the rule export; a visitor refused |
| `app/src/index.test.tsx` | the test of the app (a member of its own each run): the examples and the charts, an entry by the form, the month, the entry, the budgets, the recurring ones, a page that is not there |

## Pages

| Address | |
| --- | --- |
| `/` | a banner (visitors); the month: spent, earned, left, the charts, the latest (members) |
| `/add` | a new entry (`?kind=in`, `?category=1`); kept on the device while offline |
| `/entries`, `/entries/:id` | a month's entries (`?month=2026-12`, ‹ ›), the CSV; an entry: changing it, deleting it |
| `/budgets` | the budgets and what this month took of them; a new one |
| `/recurring` | the recurring entries; a new one |
| `/notices` | the notices (the recurring entries written) |
| `/login`, `/register`, `/account` | the account of a member (a CSV of all the entries) |

## Running it

```bash
npm run dev                   # cms-money in APPS and DOMAINS:cms-money=cms-money.app.localhost in .env
npm run money:run-mac         # also money:run-ios, money:run-android, money:run-exe
npm run money:test            # tests/money.test.ts: the data of the server, in memory
npm run native -- test macos --app=cms-money --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-money.WEB.API_BASE_URL` (`.env.development` for the runs, `.env.mobile` for the builds of the stores). The months are those of the server's time zone.

## What it shows of lupine.cms

- one's own records only (`{ created_by: '$USER' }`), and a flow of the server writing a member's record (`record.create` with `owner`);
- the data source `aggregate` (sums by month and kind, by category) and the block `Chart` (a series for each kind: `series`; colors of the site: `$earn, $spend`);
- the action `csv` and the rule `export` of a collection;
- a Form with `offline` (the outbox: kept on the device, sent later);
- a schedule flow with a loop, `notify`; expressions `lookup()`, `monthEnd()`, `sumOf(filter())`.
