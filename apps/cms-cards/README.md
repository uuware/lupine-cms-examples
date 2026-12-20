# CMS Cards

A gallery of cards made with lupine.cms: the home page is a list of groups, and each group is a record that says how its items are shown — the layout (grid, a row that scrolls, a ranking, bento, icons, chips …), the card (one of the 26 starter cards of lupine.cms or one of the app's own), the background of the group and of each card (swatches), and the decorative line under its title (laser, neon, moving stripes …). An admin changes all of that in a form (Manage › Groups), not in the pages. A palette chosen in the header (violet, warm, forest, mono) changes the colors and backgrounds of the whole site and is kept on the device.

The pages, cards, collections and flows are those of the CMS (edited in the designer at `/admin`); the gallery has no code of its own. The same site is an app for iOS, Android, macOS, Windows and the web.

A new site starts with 15 groups, about 110 items and 20 pictures (`api/resources/pics`, abstract pictures made for it).

| Part | |
| --- | --- |
| `api/src/site/site.ts` | the site a new installation starts with (a bundle of the CMS, made in code), changed in the designer afterwards:<br>• the collections `group` (title, layout, card, swatch, card_swatch, line, line_swatch, max, order, shown) and `item` (the fields the starter cards read: title, subtitle, image, price, old_price, rating, tag, views, likes, count, progress, date, level, duration, place, icon, link, swatch)<br>• the cards: `cardDocs('item')` (the starter cards, shown in the designer with the first item) and `card-cover`<br>• the site's swatches (`hero`, `band`) and palettes (`warm`, `forest`, `mono`)<br>• the pages, the flows of Manage (`managePages`, `crudFlows`), the records, the pictures as media |
| `app/src/look.ts` | the color of the gallery in every control (`setAccent`) |
| `tests/cards.test.ts` | the test of the server (`npm run cards:test`, a site in memory):<br>• the home page: the groups in their order, their items, every card they name<br>• an admin changes a group, a member may not; no card, no swatch, no layout: refused<br>• a group turned off is not shown; the manage pages are for admins<br>• the pictures are media of the template |
| `app/src/index.test.tsx` | the test of the app: the home page and its groups, three palettes (kept on the device), all the cards, the backgrounds, a page that is not there |

## Pages

| Address | |
| --- | --- |
| `/` | the banner, then every group that is shown, as its record says |
| `/cards` | every card with the same items, in the layout it suits best |
| `/swatches` | every background with the texts on it, and every kind of decorative line |
| `/login`, `/register`, `/account` | the account of a member |
| `/manage/groups`, `/manage/items` | for admins (members with the role `admin`): the groups and the items, with a card chosen from a list and backgrounds from chips |

## Running it

```bash
npm run dev                   # cms-cards in APPS and DOMAINS:cms-cards=cms-cards.app.localhost in .env
npm run cards:run-mac         # also cards:run-ios, cards:run-android, cards:run-exe
npm run cards:test            # tests/cards.test.ts: the data of the server, in memory
npm run native -- test macos --app=apps/cms-cards --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-cards.WEB.API_BASE_URL` (`.env.development` for the runs, `.env.mobile` for the builds of the stores).

## What it shows of lupine.cms

- a List block whose `layout`, `card`, `cardSwatch` come from the data (`{{ group.layout }}`, `{{ group.card }}`);
- cards as documents of kind `card` (Site › Pages › Cards), with a collection whose first record they show in the designer;
- `card` and `swatch` fields: a list of the cards and chips of the backgrounds in the forms and the record editor;
- swatches (a style `swatch: '{{ group.swatch }}'`: the texts inside take its colors) and palettes (`local.palette`);
- the block `Deco`;
- `stars()` and `short()` in the cards.
