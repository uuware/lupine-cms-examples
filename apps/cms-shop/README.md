# CMS Shop

A coffee shop made with lupine.cms. Customers order from a menu with options and a cart and get a pickup number; at a table they scan its QR code and the order goes to that table. Customers can also book a service. Members see their orders, bookings and points. The staff has a kitchen board, today's orders and bookings, sold out, the QR codes of the tables and the numbers of the day, and there is a screen for the counter with the numbers being made and ready.

The pages, collections and flows are those of the CMS (edited in the designer at `/admin`); the shop has no code of its own. The same site is an app for iOS, Android, macOS, Windows and the web.

A new site starts with 4 categories, 11 products (some with options: size, temperature, milk, sugar, grind), 6 tables, 3 services and 2 coupons (WELCOME5: 5 off from 20; LATTE10: 10% off). The staff make coupons in `/admin` (Data › Coupons).

| Part | |
| --- | --- |
| `api/src/site/site.ts` | the site a new installation starts with (a bundle of the CMS, made in code), changed in the designer afterwards. It holds:<br>• the collections: category, product, dining_table, orders, order_line, coupon, points, service, booking<br>• the flows: place_order (the lines and the total from the prices in the database, whatever the app sent; a coupon: money or a percent off, from a total, between two days, so many times), order_status, pay_order and order_paid (paying online), board (the numbers, no names), give_points (once an order is picked up), make_booking, booking_status, sold_out<br>• the header, footer and frame, the pages, the records |
| what was code | • the cart: `local.cart` on the device, changed by the action `list` (add: the same product with the same options adds up); its bar is a Row of the frame (`when: len(local.cart) > 0 && shown != 'cart'`)<br>• the options of a product: a `Choice` for each spec, the price an expression (`sumOf`)<br>• an order and a table by their codes: data sources with `key`<br>• the numbers of today and what sold most: `aggregate` data sources<br>• the QR codes: the block `QrCode` with `{{site.url}}/t/{{item.token}}`<br>• the table of a guest: `local.table`, for that day |
| `app/src/look.ts` | the color of the shop in every control (`setAccent`) |
| `tests/shop.test.ts` | the test of the server (`npm run shop:test`, a site in memory: `cmsTestSite`):<br>• orders priced by the flow; options; sold out, a wrong quantity, an empty cart refused<br>• the staff: status, cancelled orders, the board<br>• points once, for members<br>• the numbers of today, what sold most<br>• an order and a table by their codes<br>• coupons: off, out of their days, under their total, used up; the receipt<br>• paying online (the test provider) |
| `app/src/index.test.tsx` | the test of the app:<br>• sign up<br>• a muffin and two large iced americanos; the cart with a coupon; the order, its number and the discount; the receipt; "Mine" and the points<br>• an order at table A1<br>• the board<br>• a table that is not there |

## Pages

| Address | |
| --- | --- |
| `/` | what's new, popular products, the address and the hours |
| `/menu` | the products by category: options, how many, sold out |
| `/t/:token` | a table (its QR code): the orders from this device go to it |
| `/cart` | the cart and the order (here or to go; at a table: the table; a coupon) |
| `/o/:code` | an order: its number and how far it is (it follows the kitchen), paying online |
| `/o/:code/receipt` | its receipt, narrow for a receipt printer, with a Print button (not printed) |
| `/booking` | the services and a booking (a day from today, a time, how many) |
| `/my` | members: points, orders, bookings |
| `/login`, `/register`, `/account` | the account of a member (lupine.cms members) |
| `/board` | the screen by the counter: the numbers being made and ready (no frame, refreshed every 5 s) |
| `/staff`, `/staff/kitchen`, `/staff/orders`, `/staff/bookings`, `/staff/menu`, `/staff/tables` | the staff (members with the role `staff`): the numbers of today, the kitchen (new, being made, ready), today's orders, bookings to confirm, sold out, the QR codes of the tables |

Members get roles in `/admin` › Site › Members (`staff` for the pages of the staff). Points: a point for each yuan of an order, once it is picked up (the flow `give_points`); editors may change them in the collection `points`.

## Running it

```bash
npm run dev                   # cms-shop in APPS and DOMAINS:cms-shop=cms-shop.app.localhost in .env
npm run shop:run-mac          # also shop:run-ios, shop:run-android, shop:run-exe
npm run shop:test             # tests/shop.test.ts: the flows and data of the server, in memory
npm run native -- test macos --app=apps/cms-shop --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-shop.WEB.API_BASE_URL`: in `.env.development` for the runs (`http://cms-shop.app.localhost:12080`, npm run dev; an Android phone or emulator reaches it through adb reverse, which lupine-native sets up), in `.env.mobile` for the builds of the stores (`shop:build-android`, `shop:build-ios`): npm run dev for now, the address of the real server (https) before the app goes to a store.

## Compared with a shop written in code

This site has:
- the menu with options and prices of options, sold out;
- the cart on the device, and orders priced by the server;
- pickup numbers counted per day;
- tables with QR codes;
- an order page that follows the kitchen, and the kitchen board;
- bookings;
- members with their orders, bookings and points;
- the numbers of the day, and a board for the counter;
- two languages.

It doesn't have:
- payment (customers pay in the shop);
- several shops on one platform;
- a plan of the floor;
- orders taken by the staff for a customer;
- live updates through WebSocket (the pages refresh every few seconds instead);
- coupons, or spending the points;
- printing receipts;
- notifications (SMS, WeChat).
