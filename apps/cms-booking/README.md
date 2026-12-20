# CMS Booking

Appointments made with lupine.cms: a hair salon («花间预约», Petal). A visitor sees the services and the stylists; a member picks a service, a stylist, a day and one of the free times, and books it. A time is never booked twice: the server refuses a booking that overlaps another of the same stylist, also when many ask at once. The member sees their bookings and may cancel one up to two hours before. The stylists see their day on a schedule (a column for each of them) and mark a booking done or not come. The evening before, the members are told of their bookings of the next day (a notice, and a mail when the site sends mail). The services have reviews.

The pages, collections, flows and rules are those of the CMS (edited in the designer at `/admin`); the app has no code of its own. The same site is an app for iOS, Android, macOS, Windows and the web.

| Part | |
| --- | --- |
| `api/src/site/site.ts` | the site a new installation starts with (a bundle of the CMS, made in code), changed in the designer afterwards:<br>• the collections `service` (name and description in each language, icon, duration, price; reviews on), `staff` (name, title, icon, working hours of each weekday, member), `booking` (service, staff, start, end, status, customer, phone, note, price, reminded)<br>• `booking` has `noOverlap: { start, end, same: ['staff'], unless: { status: 'cancelled' } }`: two bookings of one stylist never overlap<br>• the rules: a member sees and cancels their own bookings; the staff see all of them and change the status and the note<br>• the flows `book` (the free times again on the server, then the booking; the stylist and the member are told), `cancel_booking` (theirs, still booked, two hours before; the staff any time), `remind` (every day at 18:00, the bookings of tomorrow)<br>• the pages; 5 services and 3 stylists |
| `app/src/look.ts` | the color of the app in every control (`setAccent`) |
| `tests/booking.test.ts` | the test of the server (`npm run booking:test`, a site in memory):<br>• the free times of a day (working hours, a lunch break, what is booked); a booking, its end and price<br>• the same time again, outside the hours, a visitor, a service that is not there: refused<br>• five members ask for one time at once: one has it<br>• a member sees their bookings only; the notices; cancelling (and not twice, not someone else's, not too late)<br>• the reminders of tomorrow (once); the schedule of the staff; the staff change a status; a review |
| `app/src/index.test.tsx` | the test of the app (a member of its own each run): a service, a free time picked, the booking confirmed, my bookings, cancelling, the notices, a page that is not there |

## Pages

| Address | |
| --- | --- |
| `/` | the banner, the services, the stylists; my next bookings (signed in) |
| `/services/:id` | a service and its reviews |
| `/book` | service, stylist, day and the free times (`?service=&staff=&day=`) |
| `/book/confirm` | the booking: a phone number, a note |
| `/bookings`, `/bookings/:id` | my bookings (to come, before); a booking, cancelling it (the staff: its status) |
| `/schedule` | the day of the stylists (staff and admins) |
| `/notices` | the notices of the member |
| `/login`, `/register`, `/account` | the account of a member |

A stylist is a member with the role `staff` whose `staff` record has their member id in `member`: they are told of their new bookings.

## Running it

```bash
npm run dev                   # cms-booking in APPS and DOMAINS:cms-booking=cms-booking.app.localhost in .env
npm run booking:run-mac       # also booking:run-ios, booking:run-android, booking:run-exe
npm run booking:test          # tests/booking.test.ts: the data of the server, in memory
npm run native -- test macos --app=cms-booking --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-booking.WEB.API_BASE_URL` (`.env.development` for the runs, `.env.mobile` for the builds of the stores). The times are those of the server's time zone.

## What it shows of lupine.cms

- `noOverlap` on a collection: times that may not overlap, checked with the write, one at a time;
- the data source `slots` (the free times of a day from working hours and the records that take them) and the flow step `record.slots`;
- the blocks `Schedule` (a day in columns, one for each stylist) and `Comments` (reviews with a rating);
- the flow steps `check`, `notify` (a text in each language; `me` to tell who books), a schedule flow, a manual flow run from a button that asks first.
