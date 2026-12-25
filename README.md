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

Scanning works straight away. Sign-in and sending need Supabase.

## Connect Supabase

1. Create a project, then copy `.env.example` to `.env` and fill in its URL and publishable key.
   Set the same two variables on your host.
2. Create the table, the file store and their access rules:
   `npx supabase login`, `npx supabase link`, `npx supabase db push --remote`.
   Or turn on **Deploy to production** in the Supabase GitHub integration, with `.` as the working directory.
3. **Email codes:** under Authentication > Emails, paste `supabase/templates/code.html` into both the
   "Confirm signup" and "Magic link" templates. Without this, customers get a link and no code.
   Add your own SMTP sender before launch, because the built-in one only sends a few emails an hour.
4. **Google:** create an OAuth client in Google Cloud, then add its ID and secret under Authentication > Providers.
5. **Phone codes:** add an SMS provider, such as Twilio, on the same page. Each message costs money.
   To launch without it, set `signIn.phone` to `false` in `src/config.ts`.
6. Under Authentication > URL Configuration, add your site address with `/**` on the end.

## Handling requests

New requests appear in the `requests` table in the Supabase dashboard, and files in the `parts` bucket. To send
a price, set `amount_ngn` and change `status` to `priced`. The customer sees it under "Your parts". Customers can't
change either value. There is no online payment yet, and no alert when a request arrives.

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
