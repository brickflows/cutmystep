# CutMySTEP website

The marketing site and quote form for CutMySTEP, an on-demand manufacturing marketplace in Lagos.
It is a static site built with [Astro](https://astro.build), so it can go on any static host.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # http://localhost:4321
npm test         # quote message, links and drawing geometry
npm run build    # type check, then build to dist/
```

## Before launch

Fill in `src/config.ts`:

| Value | What it turns on |
| --- | --- |
| `whatsapp` | "Send on WhatsApp" and the footer link. Country code first, digits only: `234...`, not `080...` |
| `email` | "Send by email" and the footer link |
| `url` | Link previews and the canonical address |

While both contacts are empty, the form says requests aren't open yet and only offers "Copy message".
A mistyped number or email stops the build.

## Where things are

- `src/components/`: one file per page section, with its wording and styles
- `src/lib/quote.ts`: builds the customer's message and the WhatsApp and email links
- `src/lib/tray.ts`, `frame.ts`, `iso.ts`: the part drawings, generated from real dimensions
- `src/styles/global.css`: colours, type and shared styles
- `public/og.png`: link-preview image (1200 x 630)

## How quote requests work

The site has no server and stores nothing. The form writes a message and opens it in the customer's
WhatsApp or email, where they attach their photo or CAD file. Uploading on the site itself would need
a backend and file storage.

## Content rules

Nothing has launched yet, so don't add prices, lead times, partner names, reviews or logos until they are real.
