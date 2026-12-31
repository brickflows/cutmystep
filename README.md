# Zip Fabrication

On-demand parts, made by independent fabricators in Lagos and delivered anywhere in Nigeria. Customers upload a CAD file, see how many problems it
has, and either fix it themselves or pay us to fix it. They can also ask us to design a part from a sketch, or talk
to us about moulding and batch runs. Everything they send is followed from a dashboard.

Built with [Astro](https://astro.build), [Preact](https://preactjs.com) and [Supabase](https://supabase.com).
The site itself is static files, so it can go on any static host.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # http://localhost:4321
npm test         # scanner, contact details, database rules and payments
npm run build    # type check, then build to dist/
```

To look at the dashboard without signing in, open http://localhost:4321/app?demo. It fills the dashboard with
sample orders and lets you switch to the team view. `?demo=off` stops it. It only works in `npm run dev`.

## Supabase

The site uses the project set in `src/config.ts`, so uploads you send while testing locally land in the real
`requests` table. To use another project, copy `.env.example` to `.env`.

Set in the Supabase dashboard, not in this repo:

- **Email codes:** under Authentication > Emails, paste `supabase/templates/code.html` into both the
  "Confirm signup" and "Magic link" templates. Without this, customers get a link and no code.
  Add your own SMTP sender before launch, because the built-in one only sends a few emails an hour.
- **Addresses:** under Authentication > URL Configuration, set the site URL to `https://zipfabrication.com`, and add
  `https://zipfabrication.com/**`, `https://www.zipfabrication.com/**` and `http://localhost:4321/**` as redirect URLs.
- **Google:** the client ID and secret, under Authentication > Providers.
- **Phone codes:** off for now. Add an SMS provider, then set `signIn.phone` to `true` in `src/config.ts`.

Database changes go in `supabase/migrations/`. Apply them with `npx supabase db push --remote`, or turn on
**Deploy to production** in the Supabase GitHub integration.

## The dashboard

Signed-in customers get `/app`: their orders with prices and progress, a page per order (timeline, files, Pay
button, messages with us), their files, a page to start any request, and settings for their name, phone and
delivery address. First-time customers get a short welcome and a tour of the menu.

Each status change is recorded in `request_events`, which the order timeline shows. `messages` holds the
conversation on each order. `profiles` holds the customer's details.

## The team

Team members see every request, price it, move it along, reply to messages and send files back. Add someone in the
Supabase SQL editor once they have signed in at least once:

```sql
insert into public.team (user_id) select id from auth.users where email = 'them@example.com';
```

They then land on `/app/team`, and can switch between the team and customer views at the bottom of the menu.
On an order, the Team box sets the status and price, adds a note the customer sees ("3 mm mild steel, ready
Friday"), and sends a file to the customer: fixed models, drawings and designs. Customers can't change any of it.

The statuses are `new` (to price), `priced` (waiting for payment), `paid`, `making`, `done` and `cancelled`.
Customers can cancel their own request while it is `new` or `priced`.

**To do** is what `/app/team` opens on: every open order with what it needs next (ask makers for a price, choose one,
send the customer their price, send the job, give a date), and anything late first. The rules are in
`src/lib/todo.ts`. **Board** and **List** show the same orders by status.

## Alerts

The team gets an email when a request arrives, when a customer pays, and when a customer writes on an order (once for
a run of messages). The database queues them in `alerts` and calls `supabase/functions/alerts`, which sends them with
Resend to the address in its `index.ts`. It needs **`RESEND_API_KEY`** under Edge Functions > Secrets in Supabase: a
key with "Sending access" only. Without it nothing is lost for 3 days; what's waiting goes out with the next alert.

## Makers, jobs and updates (team only)

Needs the makers migration (`supabase/migrations/20261227191811_makers.sql`), applied after the customer-area one
(both are on the live project). Without it these pages say so, and nothing else changes.

- **Makers** (`/app/makers`, in the team menu) is the list of workshops we send parts to: a short code (LAG-01),
  name, who to ask for, phone and WhatsApp, state and town, what they do, the materials they have, the thickest sheet
  they cut, their machine's bed size, their machines, a 1 to 5 rating, notes, and whether they're taking work.
- **On a part's order page**, the Maker card shows who can make it, best first, with the reasons
  (`src/lib/match.ts`). A maker is ruled out if they don't do the process, don't list the material, can't cut that
  thickness, or their bed is too small for a flat part. The rest are scored: +30 for the same state as the delivery,
  +6 per star (2.5 stars if not rated yet), −8 per job they already have on (up to −40), −10 for each thing we don't
  know about them. Change `WEIGHTS` in `match.ts` as you learn who delivers. The team can choose anyone, even one
  ruled out.
- **Prices from makers**: "Ask for a price" opens WhatsApp with the question typed in and adds that maker to the list.
  Ask as many as you like, type in each answer (price and days), and the cheapest and fastest are marked. "Use this
  price" puts that maker, their price and their days on the job. For a price you got by phone, use "Type in a price".
- **The job**: what we pay the maker, delivery (₦5,000 to ₦50,000 by size), the days they need, their deadline and
  notes. With no deadline typed in, sending the job sets it: today plus the days they need. It shows
  what we keep from the customer's price, and the Team box can work out a price from a markup.
- **WhatsApp, for now by hand**: "Send the job to LAG-01" opens WhatsApp with the job typed
  in (the part, price, deadline and a file link that works for 7 days), and "WhatsApp them an update" does the same
  for the customer (status, progress, ready-by date, link to the order). Check it and press send. The words are in
  `src/lib/whatsapp.ts`. A maker never gets the customer's name or number: we handle delivery.
- **Ready by**: a date in the Team box that the customer sees on their order and on the board.
- **Progress photos and videos**: on someone else's order, the team's message box has a paper clip. The photo or video
  (up to 50 MB) goes in the customer's folder and shows in the conversation. Only the team can attach files.

Customers never see makers, jobs or costs: the database only lets the team read them.

## What customers see after a scan

The number of problems and their kind ("2 with holes, 1 with a bend"), never where they are or how to fix them
(`src/lib/scan/summary.ts`). They choose **Let us fix it**, which opens `/fix`, or **Re-upload and try again**.

**The fix fee** is set by the team under Settings in the team view (it is stored in `settings.fix_fee_ngn`). With a
fee set, a fix arrives already priced at it, so the customer pays straight away on `/fix`. Without one, fixes are
priced by hand like everything else.

## Payments

Customers pay the `amount_ngn` of a `priced` request through Paystack. `supabase/functions/paystack` opens the checkout
and marks the request `paid` once Paystack confirms the full amount. Each attempt is a row in `payments`, and the ones
with a `paid_at` went through. Paystack sends the customer back to `/account`, which passes them on to the dashboard.

To charge for a fix first and the part later, price the request again after the first payment.

Both secrets go under Edge Functions > Secrets in Supabase. Never put them in this repo.

- **`PAYSTACK_SECRET_KEY`:** a Paystack restricted key (`rk_...`) that can read and write transactions, and nothing else.
- **`PAYSTACK_WEBHOOK_SECRET`:** the webhook signing secret (`whsec_...`) from the same Paystack page. Restricted keys
  can't check webhooks, so without this a payment is only confirmed when the customer returns to the site.
- **Webhook:** on that page, set the webhook URL to `https://gtwpifqneaullopgngkt.supabase.co/functions/v1/paystack`.
- **Test and live:** Paystack keeps these separate. Use the key, signing secret and webhook URL from the same mode.

## The drawings behind the pages

Each page has one of our blueprints behind it, picked for what the page is for. They are in `public/bg/` (a large
and a phone size of each, as WebP), and a page picks one with `backdrop` in `Base.astro`.

| Drawing | Page | Why |
| --- | --- | --- |
| Heavy-lift drone (`drone`) | `/account` sign-in, the welcome tour | Ambition: what you can build with us |
| Mirrorless camera (`camera`) | `/fix` | Precision: every part has to fit the next |
| Hand fan (`fan`) | `/cad` | A whole product designed from an idea |
| Toy water blaster (`blaster`) | `/production` | Moulded plastic parts, the kind of product we plan on a call |
| Container ship (`ship`) | the dashboard, 404 | Tracking every order until it reaches you |

The dashboard is light, so it uses blue-ink crops of the same drawings on white (`<name>-ink.webp`, and `-ink-sm.webp`
for small cards): the ship on the dashboard banner, the drone on Files and in the welcome pop-up, the camera, fan and
water blaster on the dashboard's own service pages, and on the "Start something new" cards, the drawing from the
page each card opens. The whole camera sheet sits very faint behind
every dashboard page (`camera-paper.webp`; how faint is the `opacity` in `src/styles/app.css`).

The dashboard's look follows Claude's app: warm paper colours, soft rounded cards, greetings, page titles and big
numbers in a serif (Source Serif 4, free), Inter for everything else. Buttons and progress are the brand blue. Every
blue tint is mixed from `--blue`, so setting `--blue` and `--blue-dark` on `.app-body` in `src/styles/app.css`
recolours the whole dashboard (for example `#c96442` and `#ad5232` for a clay orange).

## Getting a price: the upload steps

After the scan, a part goes through a few short steps in the upload pop-up (`src/app/Configure.tsx`), like the big
online fabricators. How it's made was picked on the scan result (it's the first step along the top; clicking it goes
back there), then material and thickness (the file's own thickness is marked), extras, then how many and when it's
needed. Every step has a "Not sure" choice.
The choices show in the steps along the top, and everything so far in a panel on the right.

- **The choices are in `src/lib/catalogue.ts`.** They're a starting list: change them to what your fabricators
  really do and stock.
- **No instant price yet.** The panel says an engineer sends the price. Instant prices need real rates per material,
  thickness and cut length; when you have them, `catalogue.ts` is where they'd go.
- The choices are saved with the request (in its `report`, which the live database already has) and show on the
  order page for the customer and the team.

## Phone numbers

Every form that sends us something asks for a phone number (`src/app/PhoneField.tsx`): the upload's last step, the
fix checkout, the CAD brief, the enquiry form and the industry pages' form. It's for calling about delivery, and
order updates go to WhatsApp unless the customer unticks "Send my updates on WhatsApp". Nigerian numbers can be
typed the local way (0803 123 4567); they're stored in full (+2348031234567).

- The number is saved with the request (`report.contact`, which the live database already has), so it can be a
  different number for each delivery. It's also put on the customer's profile if that has none yet, and remembered
  on their device for the next form.
- On an order, the team panel shows it with a tap-to-call link and a WhatsApp button.
- WhatsApp updates aren't sent automatically yet. That needs a WhatsApp Business account; the number and the
  customer's choice are already collected for it. Until then the team sends them with one tap (see above).
- Part forms also ask where to deliver (`src/app/StateField.tsx`): the state is saved with the request and used to
  pick a nearby maker. Delivery is included in the price.

## Industry pages

`/industries` lists every industry, and each has its own page at `/industries/<slug>`, all from one layout
(`src/pages/industries/[slug].astro`). The words are in `src/data/industries.ts`: the parts we make for that trade,
what to have ready, tips, materials and questions. They're written to be found on Google when people search for
parts for their trade, anywhere in Nigeria.

- **Each page starts the way that trade does.** Students, robotics and electronics people usually have a CAD file,
  so their page opens with the scanner. Mechanics, plumbers, designers and factories usually have a photo, the
  broken part, a drawing or a logo, so theirs opens with a short form (photo, what it is, how many, which state,
  phone number). Each can switch to the other (`src/app/IndustryStart.tsx`). The form arrives as an enquiry, with
  the industry and state; uploads keep the industry in their `report`. Both show on the order page.
- **To add an industry**, copy a block in `industries.ts`, rewrite all of it, and add its slug to a few others'
  `related` lists. `tests/industries.test.ts` fails if a title, description or headline repeats another page's, a
  page is missing parts, or a link points nowhere: pages that are near-copies of each other don't rank.
- **Photos**: put them in `public/industries/` and list them under the industry's `photos`. Until then the pages
  show none (`npm run dev` shows where they go). `made: true` labels them as parts we've made; otherwise they're
  labelled as examples.
- **Google**: `/sitemap.xml` lists every public page and `/robots.txt` points to it. Add the site to Google
  Search Console and submit the sitemap. Each industry page also tells
  Google what it is (a service in Nigeria, its questions and answers, and where it sits in the site).

## How the scanner works

It runs in the customer's browser, so a file isn't uploaded until they send it. It measures the part and applies
fixed rules. It is not a language model.

Whether a part can be made depends on how it's made, so the customer picks that on the scan result (the usual way
for the file is picked for them), and the result is for that way (`src/lib/methods.ts`):

- **Laser cutting, cutting and bending** (STEP, DXF): holes too small, or too close to a bend, an edge or each
  other; short flanges; bends with no radius, or nearly 90°; one hole that differs slightly from the rest; unusual
  thickness; not sheet metal at all; separate pieces; wrong units. DXF: lines that don't join or are drawn twice.
  Plain laser cutting skips the bend checks, and suggests bending when the part has bends.
- **3D printing** (STEP, STL): too big for a printer, walls too thin to print, separate pieces, wrong units
- **Welded frames, CNC machining, injection moulding:** no automatic checks yet; an engineer checks them by hand.
  CNC and moulding are quoted through the short form, not the price steps.
- **Anything else** (photos, PDF, DWG, SolidWorks): sent to us to check by hand

When another way suits the part better (no bends picked for bending, a solid block picked for cutting, an STL
picked for cutting), the result says so, with a button to switch.

The limits are in `src/lib/scan/rules.ts` (`RULES` for sheet metal, `PRINT` for 3D printing). They are general
guide values: **check them with your fabricators.**

On an order, the model that was sent opens in 3D (`src/app/dash/ModelView.tsx`), so the customer can check it's the
right file. Team members also see numbered markers on the problems. On phones it waits for a tap, to save data.

## Where things are

- `src/config.ts`: contact details, booking link, site address and sign-in options
- `src/pages/`: the website (`/`, `/industries/...`, `/fix`, `/cad`, `/production`, `/account`), the dashboard
  (`/app/...`), `sitemap.xml` and `robots.txt`
- `src/data/industries.ts`: the words on every industry page
- `src/app/`: the upload pop-up (`Uploader.tsx`, scan result `Review.tsx`, price steps `Configure.tsx`), 3D view, sign-in, fix checkout (`Fix.tsx`), CAD brief (`Brief.tsx`), enquiry form (`Talk.tsx`), the industry pages' start panel (`IndustryStart.tsx`) and the phone field on every form (`PhoneField.tsx`)
- `src/lib/catalogue.ts`: the processes, materials, thicknesses and extras customers choose from
- `src/app/dash/`: the dashboard: menu, pages, welcome tour. It moves between its pages in place (`AppShell.tsx`):
  links to `/app/...` swap only the page area and the menu stays, with a spinner there while a page loads. The services in its menu (`/app/fix`, `/app/cad`,
  `/app/production`, in `Services.tsx`) use the same three forms as the website's pages, so the menu stays beside them
- `src/lib/orders.ts`: everything the dashboard reads and does; `src/lib/demo.ts`: its sample data
- `src/lib/makers.ts`, `src/lib/match.ts`, `src/lib/whatsapp.ts`: makers and jobs, choosing a maker, and the WhatsApp
  messages; `src/app/dash/Makers.tsx` and `JobCard.tsx`: their pages
- `src/components/Morph.astro`: the homepage animation, sketch to finished part
- `supabase/functions/paystack/`: payment
- `src/lib/scan/`: the scanner
- `supabase/`: database rules and the email template
- `scripts/`: Python that makes the sample part, its drawing and the test files

STEP files are read by [occt-import-js](https://github.com/kovacsv/occt-import-js) (LGPL 2.1), a 7.6 MB download
the first time someone scans a file. Its licences are in `public/licenses/`.

## Content rules

Nothing has launched yet, so don't add prices, lead times, partner names, reviews or logos until they are real.
