# CMS Invoice

Invoices made with lupine.cms («小发票», Paper Trail): a freelancer's or a small business's customers and invoices. Each member has their own.

An invoice has lines (item, quantity, price). The server works out:

- the subtotal of the lines;
- the tax, by the rate of the business;
- the total.

Its status goes only the allowed ways: draft → sent → paid, or void. Only a draft may be changed or deleted. Every change of an invoice is kept: what changed, by whom, when. The invoice page prints as the invoice itself, without the menu, the buttons or the history.

The first page shows:

- what is owed;
- what is overdue (sent and past its due day);
- what was paid this month;
- the drafts;
- the latest invoices.

A new member fills in examples with one press: two customers, an invoice paid, one sent (overdue), one draft.

Everything is a record, a page or a flow of the CMS, edited in the designer at `/admin`. The app has no code of its own, and the same site is an app for iOS, Android, macOS, Windows and the web.

| Part | |
| --- | --- |
| `api/src/site/site.ts` | The site a new installation starts with: a bundle of the CMS, made in code, then changed in the designer afterwards. See [What is in site.ts](#what-is-in-sitets) below. |
| `app/src/look.ts` | The color of the app in every control (`setAccent`). |
| `tests/invoice.test.ts` | The test of the server (`npm run invoice:test`, a site in memory). See [What the tests check](#what-the-tests-check) below. |
| `app/src/index.test.tsx` | The test of the app, with a member of its own on each run:<br>• the examples, and what is owed and overdue;<br>• a new invoice with two lines typed in;<br>• its total;<br>• sending it, marking it paid, and its history;<br>• the overdue invoices;<br>• a page that is not there. |

### What is in site.ts

Collections:

- `profile`: the business of a member, one each.
  - Its fields: name, address, email, tax rate, currency sign, the prefix of the numbers (`INV-`), the numbers used, the terms of payment.
- `customer`: name, email, address.
  - Rollups: the invoices (not void), and what is owed (the total of the sent ones).
- `invoice`:
  - its fields: number, customer, issued, due, lines, tax rate, status, paid on, note;
  - `lines`: a field of type `lines` with the columns item (required), qty and price;
  - computed fields: `subtotal` (`round(sumOf(lines, 'qty * price'), 2)`), `tax` and `total`;
  - `status`: `transitions: { '': ['draft'], draft: ['sent', 'void'], sent: ['paid', 'void'] }`;
  - `history: true`.

Rules:

- Everything is a member's own (`{ created_by: '$USER' }`).
- A member changes and deletes only drafts (the rule's filter has `status: 'draft'`), and not the status: that goes by the flow `set_status`.
- `limit`: at most 30 new records in 10 minutes.

Flows:

- `new_invoice`: checks that the customer is the member's and that there is a line. It takes the next number (`record.save` of the profile with `next: { _inc: 1 }`) and the tax rate of the business.
- `set_status`: send, paid (with the day it was paid) or void. The allowed changes of the field hold, also for a flow, and an invoice without lines is not sent.
- `duplicate`: a new draft with the same customer and lines, and the next number.
- `sample`: the examples, once; the invoices go through draft → sent → paid, so their history shows it.
- `setup`: the business, empty (the settings page before the first invoice).

Pages: listed under [Pages](#pages) below.

### What the tests check

- **A visitor:** the banner; the invoices are only for members.
- **The examples:** once only. The numbers `INV-0001` to `0003`. The totals with 6% tax. What is owed and overdue. The rollups of the customers.
- **The list:** by status (overdue too), with its sum; a search by number.
- **A new invoice:**
  - refused: a bad line (`errors.lines.error: 'line'`), no line, another member's customer;
  - made: the empty line left out, the next number, the due day 30 days on, the totals.
- **Changing it:** the draft is changed and the totals follow. Its status is not changed by an update.
- **The status:** draft → paid is refused. Sent: it can't go back, and it can't be changed. Another member can't change it. Paid, with the day. Paid stays paid.
- **Its page:**
  - the customer, the business;
  - the history in English and in Chinese (`Status: Sent → Paid`, `Lines: Flyers, Design → …`, `Total: 530 → 583`);
  - `?print=1`;
  - another member gets 404, and only a draft has an edit page.
- **Duplicate:** a draft with the next number and the same total.
- **Another member:** sees nothing of the first one's, and their numbers start at 1.
- **Delete:** a draft yes, a sent one no.
- **The CSV:** one's own invoices only.

## Pages

| Address | |
| --- | --- |
| `/` | owed, overdue, paid this month, drafts, the latest invoices, the examples button; a banner for visitors |
| `/invoices` | the invoices: `?status=draft\|sent\|overdue\|paid\|void`, `?q=` (number and note), `?page=`; their sum; CSV |
| `/new` | a new invoice: the customer (`?customer=` fills it in), issued, due, the lines, a note |
| `/i/:id` | an invoice as it prints; edit, send, paid, void, duplicate, print (by its status); its history |
| `/i/:id/edit` | a draft |
| `/customers`, `/c/:id` | the customers with what they owe, a new one; a customer's invoices and details |
| `/settings` | the business: name, address, tax rate, currency, the prefix, the terms |
| `/login`, `/register`, `/account` | the account of a member |

Printing:

- In the browser, Print (the action `print`) leaves out what has `when: !printing`: the header, the footer, the buttons, the history.
- In an app, the page opens in the browser with `?print=1`, where `printing` is true too; who must be signed in signs in there.

## Running it

```bash
npm run dev                   # with cms-invoice in APPS and DOMAINS:cms-invoice=cms-invoice.app.localhost in .env
npm run invoice:run-mac       # also invoice:run-ios, invoice:run-android, invoice:run-exe
npm run invoice:test          # tests/invoice.test.ts: the data of the server, in memory
npm run native -- test macos --app=cms-invoice --env=<env>   # app/src/index.test.tsx, with the server running
```

The apps ask the server of `cms-invoice.WEB.API_BASE_URL`: `.env.development` for the runs, `.env.mobile` for the builds of the stores.

## What it shows of lupine.cms

- the field type `lines` (rows by columns, a row of inputs each in the form, errors by row) and computed fields over it (`sumOf`);
- allowed changes of a select field (`transitions`), held for members, admins and flows;
- the history of records (`history: true`) and the data source `history`, with the labels and options in the page's language;
- the action `print` and `printing` in expressions;
- a rule whose filter holds a state (only drafts are changed);
- numbers per member with `record.save` and `_inc`;
- rollups with filters (what a customer owes); aggregates (owed, overdue with `$TODAY`, paid this month with `monthStart(today())`);
- the action `csv` by the rule `export`.
