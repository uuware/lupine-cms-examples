# CMS Book

A reading site made with lupine.cms: books in chapters, a reader with its own settings, members with a shelf that remembers where they are, books for members only, and an import that cuts a whole text into chapters. The pages, collections and flows are those of the CMS (edited in the designer at `/admin`); the site has no code of its own. The same site is an app for iOS, Android, macOS, Windows and the web.

A new site starts with three books (阿Q正传, the first chapters of Alice's Adventures in Wonderland, Aesop's Fables for members), five categories and a sample ad.

| Part | |
| --- | --- |
| `api/src/site/site.ts` | the site a new installation starts with (a bundle of the CMS, made in code), changed in the designer afterwards. It holds:<br>• the collections: category, book, chapter, shelf, book_import, ad<br>• the flows: shelf_add, shelf_remove, import_book (a whole text cut into chapters), bookmark, recent_imports<br>• the header, footer and frame, the pages, the books of `api/resources/books` |
| what was code | • the numbers of a book (chapters, words, the latest chapter): `rollup` fields (count, sum, last by n); the words of a chapter and the address of a book: `compute` fields (`wordCount(body)`, `slug(title)`)<br>• a chapter with the ones before and after: `neighbors`; its text only for those who may read it: a data source `server` with `when`; the reads: `count: 'hits'`<br>• the import: the step `text.sections` and a loop<br>• the reader: `Choice` blocks on `local.rsize`, `local.rlines`, `local.rpaper`, `local.rfont` (kept on the device) and live styles; the paragraphs a List over `lines(text.body)`; the arrow keys: `Shortcut` blocks; the bookmark: the Page's `open` event<br>• the covers: `Image` with `placeholder` (drawn from the title) |
| `app/src/look.ts` | the color of the site in every control (`setAccent`) |
| `tests/book.test.ts` | the test of the server (`npm run book:test`, a site in memory: `cmsTestSite`): the numbers of the books, chapters with the ones before and after, the text for members, the reads, the shelf and its bookmark, search, the import (admins only, a wrong or taken address refused) |
| `app/src/index.test.tsx` | the test of the app: a book, a chapter at night, the next chapter; sign up, keep a book for members, read it, the shelf, sign out |

## Pages

| Address | |
| --- | --- |
| `/` | search, featured books, popular / new / finished, categories; "continue reading" for members |
| `/c`, `/c/:slug` | the categories, the books of one |
| `/s?q=` | search by title and author |
| `/b/:slug` | a book: its numbers, start or continue reading, add to the shelf, the chapters |
| `/b/:slug/:n` | a chapter (rendered by the server: search engines see it): the reader, the chapters before and after, ads |
| `/shelf` | the member's books and where they are (members only) |
| `/login`, `/register`, `/account` | the account of a member (lupine.cms members): sign in, sign up, name, password, sign out |
| `/manage` | admins (members with the role `admin`): import a book from its text |

Members get roles in `/admin` › Site › Members (`admin` for `/manage`).

## Running it

```bash
npm run dev                   # cms-book in APPS and DOMAINS:cms-book=cms-book.app.localhost in .env
npm run book:run-mac          # also book:run-ios, book:run-android, book:run-exe
npm run book:test             # tests/book.test.ts: the server, in memory
npm run native -- test macos --app=apps/cms-book --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-book.WEB.API_BASE_URL`: in `.env.development` for the runs (`http://cms-book.app.localhost:12080`, npm run dev; an Android phone or emulator reaches it through adb reverse, which lupine-native sets up), in `.env.mobile` for the builds of the stores (`book:build-android`, `book:build-ios`): npm run dev for now, the address of the real server (https) before the app goes to a store.

## Compared with a reading site written in code

What is here: the books and chapters in the database, the reader and its settings, members, the shelf and where a member is (on every device), books for members, popular books (reads), search, categories, the import of a text with its chapters, ads, two languages.

What is not: search by pinyin, fetching books from other sites, simplified / traditional, reading aloud, downloading a book for offline (the app keeps only the pages it has seen), sign-in with other accounts (WeChat, Apple …), comments.
