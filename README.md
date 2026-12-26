# CutMySTEP

On-demand metal parts, made by independent fabricators in Lagos. Customers upload a CAD file, see what
looks wrong with it, say what is a mistake and what is on purpose, and send it to us.

Built with [Astro](https://astro.build), [Preact](https://preactjs.com) and [Supabase](https://supabase.com).
The site itself is static files, so it can go on any static host.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # http://localhost:4321
npm test         # scanner, contact details and database rules
npm run build    # type check, then build to dist/
```

## Supabase

The site uses the project set in `src/config.ts`, so uploads you send while testing locally land in the real
`requests` table. To use another project, copy `.env.example` to `.env`.

Set in the Supabase dashboard, not in this repo:

- **Email codes:** under Authentication > Emails, paste `supabase/templates/code.html` into both the
  "Confirm signup" and "Magic link" templates. Without this, customers get a link and no code.
  Add your own SMTP sender before launch, because the built-in one only sends a few emails an hour.
- **Addresses:** under Authentication > URL Configuration, add `http://localhost:4321/**`, and your live site
  address with `/**` on the end.
- **Google:** the client ID and secret, under Authentication > Providers.
- **Phone codes:** off for now. Add an SMS provider, then set `signIn.phone` to `true` in `src/config.ts`.

Database changes go in `supabase/migrations/`. Apply them with `npx supabase db push --remote`, or turn on
**Deploy to production** in the Supabase GitHub integration.

## Handling requests

New requests appear in the `requests` table in the Supabase dashboard, and files in the `parts` bucket. To send
a price, set `amount_ngn` and change `status` to `priced`. The customer sees it under "Your parts". Customers can't
change either value. There is no alert
when a request arrives.

## Payments

Customers pay the `amount_ngn` of a `priced` request through Paystack. `supabase/functions/paystack` opens the checkout
and marks the request `paid` once Paystack confirms the full amount. Each attempt is a row in `payments`, and the ones
with a `paid_at` went through.

To charge for a fix first and the part later, price the request again after the first payment.

Both secrets go under Edge Functions > Secrets in Supabase. Never put them in this repo.

- **`PAYSTACK_SECRET_KEY`:** a Paystack restricted key (`rk_...`) that can read and write transactions, and nothing else.
- **`PAYSTACK_WEBHOOK_SECRET`:** the webhook signing secret (`whsec_...`) from the same Paystack page. Restricted keys
  can't check webhooks, so without this a payment is only confirmed when the customer returns to the site.
- **Webhook:** on that page, set the webhook URL to `https://gtwpifqneaullopgngkt.supabase.co/functions/v1/paystack`.
- **Test and live:** Paystack keeps these separate. Use the key, signing secret and webhook URL from the same mode.

## How the scanner works

It runs in the customer's browser, so a file isn't uploaded until they send it. It measures the part and applies
fixed rules. It is not a language model.

- **STEP:** holes too small, or too close to a bend, an edge or each other; short flanges; bends with no radius, or
  nearly 90°; one hole that differs slightly from the rest; unusual thickness; separate pieces; wrong units
- **DXF:** lines that don't join, lines drawn twice, odd holes, missing units
- **Anything else** (photos, PDF, DWG, SolidWorks): sent to us to check by hand

The limits are in `src/lib/scan/rules.ts`. They are general guide values: **check them with your fabricators.**

## Where things are

- `src/config.ts`: contact details, site address and sign-in options
- `src/pages/`: the pages and their wording
- `src/app/`: the upload pop-up, 3D view, sign-in and account page
- `src/lib/scan/`: the scanner
- `supabase/`: database rules and the email template
- `scripts/`: Python that makes the sample part, its drawing and the test files

STEP files are read by [occt-import-js](https://github.com/kovacsv/occt-import-js) (LGPL 2.1), a 7.6 MB download
the first time someone scans a file. Its licences are in `public/licenses/`.

## Content rules

Nothing has launched yet, so don't add prices, lead times, partner names, reviews or logos until they are real.
