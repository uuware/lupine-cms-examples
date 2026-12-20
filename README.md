# lupine.cms examples

**Eight real apps, and not one line of page code in any of them.** Each is a web site and, from the same pages, an app for iOS, Android, macOS and Windows.

English · [中文](README.zh-CN.md)

![Eight apps made in the designer of lupine.cms](docs/en/apps-grid.png)

A coffee shop with a pickup number that updates by itself. A Q&A forum with votes and reputation. Bookings where a time is never booked twice. A money book with charts, team tasks on a drag-and-drop board, a card gallery, invoices that work out their own totals, and a reading site.

Every one of them is built with [lupine.cms](https://github.com/uuware/lupine.js/tree/main/packages/lupine.cms): pages are made in a visual designer, data lives in collections with rules, and business logic runs in flows on the server. The app shell is the same small program for all eight. Everything else is content: change a page, a price or a flow at `/admin` while the app runs, publish, and the web site and every installed app show it. No store update needed.

## Try it in two minutes

You need [Node.js](https://nodejs.org) 20 or later.

```bash
git clone https://github.com/uuware/lupine-cms-examples.git
cd lupine-cms-examples
npm install
npm run setup      # makes .env with new keys and prints two passwords
npm run dev        # one server for all eight apps
```

Then open any of them:

| App | Open | Try this |
| --- | --- | --- |
| ☕ Coffee shop | http://cms-shop.app.localhost:12080/en | Order a latte with oat milk, type `WELCOME5` in the cart, and watch your pickup number |
| 💬 Q&A forum | http://cms-forum.app.localhost:12080/en | Sign up, ask a question in Markdown, vote on an answer |
| ✂️ Bookings | http://cms-booking.app.localhost:12080/en | Pick a service, a stylist and a day: you only see the times that are free |
| 💰 Money book | http://cms-money.app.localhost:12080/en | Sign up and press *Fill in examples*: six months of charts appear |
| ✅ Team tasks | http://cms-tasks.app.localhost:12080/en | Make a team, add tasks, drag a card to another column |
| 🃏 Card gallery | http://cms-cards.app.localhost:12080/en | Switch the palette in the header and watch the whole site recolor |
| 🧾 Invoices | http://cms-invoice.app.localhost:12080/en | Add a customer and an invoice with lines; the server does the math |
| 📚 Books | http://cms-book.app.localhost:12080/en | Read Aesop's Fables (members only), then switch the reader to night |

Each app is in Chinese at `/` and in English at `/en`. Each one also has its own `/admin` (for example http://cms-shop.app.localhost:12080/admin). Sign in as the editor with the password `npm run setup` printed. **Site › Pages** is the designer: change a page, press Publish, and reload the app. http://localhost:12080 (or any other address of this computer) opens the books.

> `*.app.localhost` reaches your own computer in Chrome, Edge, Firefox and Safari, with no change to your hosts file.

## What's inside

### The coffee shop

![Ordering a coffee: menu, options, cart with a coupon, pickup number, receipt, number board](docs/en/shop-journey.png)

The largest of the eight (1,200 lines of site template). Customers order from a menu with options (size, temperature, milk, sugar), use coupons, pay online or at the counter, and follow their order on a page that **updates live**, even as a guest. At a table they scan its QR code. The staff get a kitchen board, today's orders, sold-out switches, the tables' QR codes and a number board for the counter. Members collect points and order again in one tap.

### The Q&A forum

![The Q&A forum: questions, a question with answers and votes, asking a question](docs/en/app-forum.png)

Questions and answers in Markdown with tags, up and down votes (one per member, enforced by the database), comments, accepted answers and reputation. Members report posts, three open reports hide a post until a moderator looks at it, and a member may write at most 6 posts in 10 minutes. Search engines get a sitemap, an RSS feed and meta tags.

### Bookings

![Bookings: services, free times, a booking](docs/en/app-booking.png)

A hair salon. The free times come from the stylist's working hours, cut by the length of the service, minus what is already booked. **A time is never booked twice**: the server refuses an overlapping booking, even when two people press at the same moment. Stylists see their day on a schedule, and every member gets a reminder the evening before.

### The money book

![The money book: a month in charts, recurring entries, budgets](docs/en/app-money.png)

Totals, six months as columns and spending by category as a donut, all from one data source that groups and sums. Budgets per category, and recurring entries (the rent on the 1st) that the server writes each month. Entries made **offline** are kept on the phone and sent when it's back online. One rule, `{ created_by: '$USER' }`, keeps every member's records their own, in the pages, the charts and the CSV download.

### Team tasks

![Team tasks: the board, the calendar, a task with comments](docs/en/app-tasks.png)

Teams with an invite code, a board with a column per status (drag a card to change it), a calendar (drag to change the due day), comments with replies and @mentions, and a notification bell. The board and the comments are live: what your teammates do shows up without a reload.

### The card gallery

![The card gallery: groups of cards in different layouts and palettes](docs/en/app-cards.png)

An app-store-style home page made of groups: a grid, a scrolling row, a ranking, bento, icons, chips. Each group is a record that names its layout, which of the 26 starter cards it uses, and its background. An editor rearranges the whole home page in a form, not in code.

### Invoices

![Invoices: what is owed, an invoice with its lines, the list by status](docs/en/app-invoice.png)

Invoices with lines; the server works out the subtotal, tax and total. The status only moves the allowed ways (draft → sent → paid, or void), and only a draft can be edited. Every change is kept in the history, and the invoice page prints as the invoice itself.

### Books

![Books: the shelf, a book, reading at night](docs/en/app-book.png)

Books in chapters, a reader with its own font size, line spacing and page color, a shelf that remembers where you stopped, books for members only, and a notice when a book on your shelf gets a new chapter. An editor imports a whole text file and the CMS cuts it into chapters.

## How an app is made

![How lupine.cms works: the designer, the server, the web site and the apps](docs/en/how.png)

Every app here has the same four folders:

| Folder | What it is |
| --- | --- |
| `apps/<app>/api/src/site/site.ts` | **The whole app**: its pages, collections, rules, flows and starting records, as one site bundle (460 to 1,200 lines). A new database starts from it; after that, everything is edited at `/admin`. |
| `apps/<app>/app/` | The native shell: the same few lines for every app (where its server is, its name and icon). |
| `apps/<app>/web/` | The web shell, rendered on the server first so search engines see the text. |
| `apps/<app>/tests/` | Server tests that run the real flows against a site in memory. |

The business logic is not code either. A coupon check, for example, is a few flow steps: find the coupon by its code, check its dates and uses, work out the discount, save the order, count the use. Flows can run on a form, on a schedule, or after a record changes. When a record changes, every page that shows it updates by itself:

![Live pages: the kitchen marks an order ready, and the customer's page and the counter board follow](docs/en/live.png)

Whenever one of these apps needed something the CMS couldn't do, we didn't write it into the app. We added it to lupine.cms as a setting, so every site can use it: live data, rollups and computed fields, free time slots, offline forms, payments, a QR code block, a board, a calendar, a chart, and more.

## On phones and desktops

```bash
npm run shop:run-mac        # the coffee shop as a macOS app
npm run shop:run-ios        # in the iOS Simulator
npm run shop:run-android    # on an Android emulator or phone
npm run shop:run-exe        # on Windows
```

Every app has the same scripts (`book:`, `booking:`, `cards:`, `forum:`, `invoice:`, `money:`, `tasks:`). `npx lupine-native doctor` tells you which tools are missing (Xcode, Android Studio). The apps get their pages from the server at `<app>.WEB.API_BASE_URL` in `.env.development`; for a store build, point `.env.mobile` at your real server.

The shop and the books have their pages in the app (`apps/cms-shop/app/src/pages.lcp`): a page shows at once and only its data comes from the server. After you publish pages, pack them again before you build the app (`npm run dev` running; `.env` has the key of the site, `RELEASE_TOKEN`, and that of the packs, `CMS_PACK_KEY`: only it reads them, and the apps get it when they are built, through `"lupineNative": { "env": ["CMS_PACK_KEY"] }` of their package.json; empty, the packs are not encrypted; once packs are released keep it, since an app reads only packs of the key it was built with):

```bash
npm run shop:pack           # the pages of the shop, as published, into the app
npm run book:pack
```

Installed apps don't need a new build to get the new pages: release the pack on the site, and each app downloads it in the background and asks whether to load it now or at the next start (Site › App packs in `/admin` shows who uses which version):

```bash
npm run shop:release        # after shop:pack
npm run book:release
```

## Tests

```bash
npm test                    # the server tests of all eight apps
npm run shop:test           # one app
npm run native -- test ios --app=apps/cms-shop --env=.env.development   # the app in the Simulator, with npm run dev running
```

The server tests run each app's real flows and rules against a site in memory. The app tests tap through the screens on a device. All eight apps pass on the iOS Simulator, a real iPhone and an Android phone.

## Start your own

```bash
npx create-lupine@latest my-site    # choose cms-starter
```

That is the [CMS Starter](https://github.com/uuware/lupine-template-cms-starter): a blog, docs, news, events with signups and a contact form ([see it](https://uuware.github.io/lupine-template-cms-starter/en/)).

Or start from the app here that is closest to yours and read its `site.ts`. Most of what you need is already in one of them.

## Learn more

- [lupine.cms: design a page in the browser, get the web site and the apps](https://uuware.github.io/lupine.js/en/articles/lupine-cms)
- [Eight apps, no page code](https://uuware.github.io/lupine.js/en/articles/lupine-cms-apps): how these examples were built
- [Business logic without a backend](https://uuware.github.io/lupine.js/en/articles/lupine-cms-logic): flows, rules, live pages and payments
- [The lupine.cms docs](https://uuware.github.io/lupine.js/en/cms/overview)
- [Lupine.js](https://github.com/uuware/lupine.js), the framework underneath: one TypeScript code base for the web, iOS, Android, HarmonyOS, macOS, Windows and mini programs

## License

MIT. If these examples help you, a star on [Lupine.js](https://github.com/uuware/lupine.js) is always appreciated ⭐️
