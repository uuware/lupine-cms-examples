# CMS Forum

A forum of questions and answers made with lupine.cms («问答社区», Ask Around). A member asks a question in Markdown (a toolbar and a preview) with tags. Others answer, vote posts up or down and comment on questions. The asker accepts the best answer. Votes and accepted answers give reputation: +5 for each vote up, −2 for a vote down, +15 for an accepted answer.

Visitors read everything that is not hidden:

- questions by newest, by votes or without answers;
- a tag's questions, and the popular tags;
- a search;
- the members by reputation, and a member's page.

Moderation:

- Members report posts.
- Three open reports hide a post until a moderator looks at it.
- The moderators (role `moderator`, or `admin`) have a queue where they hide a post, show it again or dismiss its reports. Every way closes the reports, and the author gets a notice when a post is hidden.
- A member writes at most 6 posts in 10 minutes.

Search engines get:

- `/sitemap.xml`: the questions, in both languages;
- `/rss.xml`: the newest questions;
- `/robots.txt`;
- the tags of a shared link (`og:type` article).

Everything is a record, a page or a flow of the CMS, edited in the designer at `/admin`. The app has no code of its own, and the same site is an app for iOS, Android, macOS, Windows and the web.

| Part | |
| --- | --- |
| `api/src/site/site.ts` | The site a new installation starts with: a bundle of the CMS, made in code, then changed in the designer afterwards. See [What is in site.ts](#what-is-in-sitets) below. |
| `api/src/service/root-api.ts` | `cmsSeoRoutes(router)`: the sitemap, the feed and robots.txt at the root of the site |
| `app/src/look.ts` | The color of the app in every control (`setAccent`). |
| `tests/forum.test.ts` | The test of the server (`npm run forum:test`, a site in memory). See [What the tests check](#what-the-tests-check) below. |
| `app/src/index.test.tsx` | The test of the app, with a member of its own on each run:<br>• the questions, a tag, by votes;<br>• a question with its answers;<br>• asking a question with Markdown and a tag;<br>• a vote, and taking it back;<br>• a page that is not there. |

### What is in site.ts

Collections:

- `profile`: a member's name, about, reputation; made by their first post.
- `post`:
  - a question or an answer: title, Markdown, tags, the question of an answer, the author, the accepted answer, hidden, views;
  - worked out from other records (rollups): the score (the sum of the votes), the answers (those not hidden), the open reports.
- `vote`: one per member and post (`uniqueTogether`).
- `report`: one per member and post; reason, note, open.

Rules:

- Everyone sees the posts that are not hidden. Moderators see all of them.
- A member changes the title, text and tags of their own posts.
- `limit`: at most 6 posts in 10 minutes.
- Comments on posts, which moderators may hide.

Flows (members write through them):

- `ask`, `answer`: checks, the profile, a notice to the asker.
- `vote`: up or down. The same vote again takes it back. Not on one's own post. The reputation goes up or down with `_inc`.
- `accept`: by the asker only; accepting it again takes it back, and accepting another answer moves it.
- `report`: the third report hides the post.
- `moderate`: hide, show or dismiss.

Pages and records:

- The pages are listed under [Pages](#pages) below.
- `SiteInfo.rss` for the feed.
- The examples: four members, five questions with their answers and votes.

### What the tests check

- **A visitor:** the questions by newest, by votes and without answers; a tag; a search; a question with its answers; an answer is not a question page.
- **Asking:** a question that is too short is refused. A question with tags (written `Lupine, #sort`) makes the asker's profile.
- **Answering:** the asker gets a notice. There is no answer to an answer.
- **Votes:** up, taken back, down, down to up. The score and the reputation follow. Not on one's own post. Only 1 or −1.
- **Accepting:** only the asker may accept. +15 for the answer's author; it moves to another answer and can be taken back.
- **Changing posts:** only one's own, and not the score.
- **Reports:** not on one's own post, once each. The third one hides the post. A hidden post is gone for visitors but not for moderators. The queue; a moderator shows the post again and the reports close. A hidden answer is not counted, and its author gets a notice.
- **The limit:** the 7th post in 10 minutes is refused (429).
- **Search engines:** the sitemap (the questions in both languages; no answers, no member pages); the feed; `og:type`.

## Pages

| Address | |
| --- | --- |
| `/` | the newest questions, popular tags, top members; a banner for visitors |
| `/questions` | the questions: `?sort=new\|votes\|open`, `?tag=`, `?q=` (title and text), `?page=` (the links of `/` go here: `/` is the tab of the app, and a tab is opened without the query of its address) |
| `/q/:id` | a question: votes, Markdown, tags, comments, the answers (the accepted one marked), accept, edit, report, hide or show (moderators), the form of an answer |
| `/ask` | a new question (`?tag=` fills in a tag) |
| `/edit/:id` | one's own question or answer |
| `/report/:id` | a report: the reason, a note |
| `/tags`, `/users`, `/u/:id` | the tags with their counts; the members by reputation; a member's questions |
| `/mod` | the moderators' queue: reported and hidden posts |
| `/notices` | the notices (answers, accepted answers, hidden posts, comments) |
| `/login`, `/register`, `/account` | the account of a member (their reputation and the line about them) |
| `/sitemap.xml`, `/rss.xml`, `/robots.txt` | for search engines |

## Running it

```bash
npm run dev                   # with cms-forum in APPS and DOMAINS:cms-forum=cms-forum.app.localhost in .env
npm run forum:run-mac         # also forum:run-ios, forum:run-android, forum:run-exe
npm run forum:test            # tests/forum.test.ts: the data of the server, in memory
npm run native -- test macos --app=cms-forum --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-forum.WEB.API_BASE_URL`: `.env.development` for the runs, `.env.mobile` for the builds of the stores. To make a moderator, give a member the role `moderator` (Manage › Members).

## What it shows of lupine.cms

- the field types `markdown` (a toolbar and a preview in the form) and `tags` (chips); the filter `_has`, and the aggregate grouped by `tags:each` (the popular tags);
- `uniqueTogether` (one vote per member), `limit` (how often), rollups over the same collection (the answers of a question) and over others (the score, the open reports);
- flows with `if`, `record.save` (the profile), `_inc` (the reputation), `notify`;
- rules with a filter for visitors and none for moderators; a page for a role (`access.roles`);
- data sources with `search`, `count` (views), `when` (one list for each sort), `expand` (the author's name);
- the sitemap of the record pages (`PageDoc.sitemap`), the feed (`SiteInfo.rss`), the tags of a shared link (`meta.type`), `cmsSeoRoutes`;
- the block `Comments` on a question.
