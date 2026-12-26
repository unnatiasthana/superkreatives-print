# SuperKreatives Print: v1 spec

Storefront on a subdomain of superkreatives.ca. Canadian mortgage agents order branded products. A supplier produces them.

## Hard rules
1. Customers must never receive supplier cost, commission, supplier name or supplier URLs: not in HTML, RSC payload, client JS, API responses or error text. Only `src/lib/contract.ts` types reach the client. Modules touching cost import `server-only`.
2. v1 sends nothing to the supplier and takes no payment. An order is a saved request. Say "Request this order", and never imply it is paid or in production.
3. Do not invent facts: no fake reviews, client counts, delivery promises, certifications, or licence rules. Turnaround is production time, before shipping.
4. No supplier photos or copy. Visuals are our own.
5. Next.js 16: read the relevant guide in `web/node_modules/next/dist/docs/` before writing code (see `web/AGENTS.md`).

## Pricing
- Money is integer cents. customer item price = round(cost * (1 + commission)), per piece in `unit` mode or per batch in `batch` mode. Shipping charged = round(shippingCost * (1 + commission)). Default commission 40%, editable.
- Each variant has `regularCents` and `accountCents` (our current discounted price, may be null). Setting `costBasis` = `account` (default, falls back to regular when null) or `regular`.
- Prices change. Costs are stored in the database, seeded once from `web/seed/catalog.json`; re-seeding never overwrites edits. Every cost change appends to a price history with time and old/new values. Each variant records `checkedAt`; the dashboard flags prices older than `staleAfterDays` (default 14).
- Submitted orders snapshot unit cost, commission, shipping and customer price. Later changes never alter them. The server recomputes prices on submit and ignores any price sent by a browser.
- Shipping cost is a per-province table in settings, empty at first. Empty province = shipping null = "Shipping confirmed by our team".

## Server interface (owned by the backend agent, used by the storefront)
`src/lib/catalog.ts` (server-only): `listProducts(): PublicProduct[]`, `getProduct(slug): PublicProduct | null`.
`src/lib/orders.ts` (`"use server"`): `submitOrder(input: OrderInput): Promise<SubmitResult>`, `getQuote(input: Pick<OrderInput,"productSlug"|"items"|"province">): Promise<Quote>`.
Storefront pages must render prices at request time, so a dashboard edit shows immediately.

## Files each agent owns
- Backend/dashboard: `src/lib/*` (not contract.ts), `src/app/admin/**`, `src/proxy.ts` if needed, `tests/**`, `.env.example`, package.json scripts.
- Storefront: `src/app/layout.tsx`, `globals.css`, `src/app/(shop)/**`, `src/components/**`.
- Designs: `public/designs/**`, `web/design-source/**`.
Nobody edits contract.ts or another agent's files; report a needed change instead. Do not run `npm install` for new packages without a strong reason (Node 25 has `node:sqlite` built in).

## Design assets
`public/designs/{category}/{a|b|c}.webp` : 1200x1200 product mockup, one per category and design (27 files).
`public/designs/art/{a|b|c}.webp` : flat artwork for each design style.
The UI must degrade gracefully while a file is missing.

## Brand
Fonts: Cabinet Grotesk (display 700/800) and Satoshi (body 400/500/700) from `https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@700,800&f[]=satoshi@400,500,700&display=swap`. Colours: blue #3843D0, deep #1B1D64, ink #0D0E26, ice #C9CDFF, ice-2 #E7E9FF, white. Logo `public/brand/logo-512.png`. Main site https://superkreatives.ca, support@superkreatives.com, (613) 903-5929.

# REVISION 2 (user decision, 2026-12-26). Overrides anything above that conflicts

## Model
- The subdomain publicly lists every product category with the generic catalogue and prices. Visitors can browse. To order or get a personalised catalogue they contact us: https://superkreatives.ca/book-a-call. No public sign-up and no public order form.
- After a meeting, the team creates a client account in the dashboard and shares a private login link. Over the next few days the team designs that client's catalogue and uploads it.
- A signed-in client sees two catalogues: **Generic** (the same as the public one) and **Personalised** (only designs prepared for them). They choose products, add them to a cart, and send the request to us. No payment, and nothing goes to the supplier.
- Before their catalogue is ready, the Personalised tab says we are preparing it. Never show another client's items.

## Client access
- Dashboard "Clients": create, edit, deactivate; generate or replace the login link; copy it. The app sends no email in v1.
- Link token: at least 32 random bytes, stored only as a hash, shown once, expires after 30 days, reusable until then, revoked when replaced or when the client is deactivated. The link opens a page with a "Continue" button, and only that POST signs in, so link previews do nothing. Then a signed httpOnly SameSite cookie, 30 days, checked against the database on every request, so deactivation is immediate. Client and admin sessions are entirely separate.
- Every catalogue read, catalogue image and order is authorised on the server against the signed-in client.

## Personalised catalogue (dashboard)
- Per client: add items with product, title, note, and an uploaded image (PNG, JPEG or WebP, checked by content, max 8 MB, random stored name, saved outside `public/`). Draft or published; reorder; delete. Clients see only published items. Works for many clients: searchable list with catalogue status (not started, in progress, ready).

## Cart and orders
- Cart lines mix generic and personalised items and are kept in the browser per client. The server validates and reprices everything on submit. An order has many lines; each snapshots its own prices, title and design. The dashboard shows a count of new requests, and orders link to the client.

## Interface changes
- `src/lib/session.ts` (server-only): `getClient(): Promise<ClientProfile | null>`, `listMyCatalogue(): Promise<CatalogueItem[]>`.
- `src/lib/client-auth.ts` ("use server"): `signInWithToken(token: string): Promise<{ ok: boolean }>`, `signOut(): Promise<void>`.
- `src/lib/orders.ts` ("use server"): `getCartQuote(lines: CartLineInput[], province: string): Promise<Quote>`, `submitOrder(input: OrderInput): Promise<SubmitResult>`. Submitting requires a signed-in client.
- Route `/catalogue-image/[id]` belongs to the backend agent. Pages `/access/[token]`, `/cart` and `/my-catalogue` belong to the storefront agent.

## Designs
- Few mockups for now: one generic mockup per category, plus whatever already exists. The design choice is offered only where the matching image exists; `src/lib/contract.ts` DESIGNS still names the styles.

# REVISION 3 (user decision, 2026-12-26). Overrides anything above that conflicts

- The generic catalogue uses only design B, "Skyline". Images: `public/designs/{category}/b.webp`. Designs A and C are set aside in `design-source/set-aside` and are not shown. Generate no more images with Codex.
- Generic designs are now data, managed in the dashboard, not a fixed a/b/c list. `Design` has a numeric id and imageUrl; `PublicProduct.designs` holds the published ones. Seed one "Skyline" design per product from its category image. With one design, show no picker and no card dots.
- Dashboard "Products": add, edit, hide or show a product (name, category, material, mode, colours, option names, variants with quantity and costs, production time, supplier link) and upload its image and generic designs. A category image is the fallback. Hiding never breaks past orders. New products go through the same pricing, so cost and supplier link stay private.
- Uploads: drag and drop or file picker, several files at once, preview, clear errors. One shared upload component for generic designs and client catalogues, with the same checks. Uploaded generic images are served by a public route owned by the backend agent; client images stay access-checked.
- Client intake must be very easy: one short form used during or after the meeting. Required: name, company, email. Optional: phone, delivery address, brand colours, logo files, products they are interested in, notes. Saving it leads straight to that client's page with the next steps: 1 upload designs, 2 publish, 3 copy login link. Show progress there.

# REVISION 4 (user decisions and UX review, 2026-12-26). Overrides anything above that conflicts

## User decisions
- Public pop-up form "Get your personalised catalogue": exactly five simple questions: name, company, email, brand colours, products they want (tappable chips). Opened by a button on the landing page, product list and product pages. It never opens by itself. After sending: "Thanks, {name}. We'll contact you to plan your catalogue." The team uses the same short form in the dashboard, with optional extras (phone, address, logo files, notes) underneath.
- A form sent from the site appears in Clients as a new lead with a count, and is turned into a client with one click. It never creates a login by itself. Protect it: server validation, length limits, honeypot, rate limit. If the email already exists, the visitor sees the same thank-you, and the team sees a link to the existing client.
- Personalised designs need no approval step: published items can be ordered directly.
- Prices are public.
- New orders and leads alert the team in the dashboard and by email. Build a small Notifier interface now, with sending off until an email service is configured by env. A failed or missing email never blocks or loses an order or lead. Do not pick a provider or add packages; the dashboard Settings page says email alerts are not set up yet.

## UX changes to build
Dashboard: (1) multi-file uploader with one row per file, product picker (their requested products first, filename suggestions marked "please check"), optional title, note and colour, independent row status, "Save N drafts". (2) Sticky client name on the client page; one "Review and publish N designs" step with large thumbnails, then "Publish to {Company}"; "Hide from client" as undo; warning if the same file is in another client's catalogue. (3) Three-step progress strip (Upload, Publish, Send login link) with real state, only the current step emphasised; client list shows the next step. (4) After making a link: "Copy message" and "Copy link only", with a note that it cannot be shown again, and a warning if nothing is published.
Storefront: (5) Prefill delivery details from the profile. (6) Sticky total and action bar on mobile product and cart pages. (7) One price wording everywhere: "$14.70 each", "$55.64 per pack of 10", "$155.68 for 25 notepads ($6.23 each)"; cart batch options read "50 notepads, $193.82". (8) Incomplete totals read "Total so far", followed by what is not included yet. (9) Confirmation shows the items; "My requests" lists past requests. Next steps wording: "We check your request, confirm any missing prices and shipping with you, and arrange payment before anything is made." State no reply time. (10) On generic cards, "Your design available" links to the client's own version. (11) Visible rail labels on desktop, visible colour names, and clear messages when a cart line becomes unavailable.

## Interface additions
- `src/lib/leads.ts` ("use server"): `submitLead(input: LeadInput): Promise<LeadResult>`.
- `src/lib/session.ts`: `listMyRequests(): Promise<MyRequest[]>`, scoped to the signed-in client, with prices as sent and no cost data.

# REVISION 5 (user request, 2026-12-26)
- New category "Caps" (6 embroidered styles) in `seed/catalog.json`. Mockup: `public/designs/caps/b.webp`.
- Products can have an optional setup fee: regular and account cost, editable in the dashboard. Customer fee = round(cost * (1 + commission)). Charged once per cart line regardless of quantity, included in `lineCents`, snapshotted on orders, and shown to the customer as its own line, "One-time embroidery setup". Never described as a supplier fee or commission. Card price ranges exclude it and say "plus one-time setup".

# REVISION 6 (user decision, 2026-12-26)
- The pop-up form asks for "Website or social media" (optional, for reference) instead of brand colours. The team takes the brand from there. Same field in the dashboard.

## Revision 7: look and colour pictures (overrides earlier styling)
- The shop follows superkreatives.ca: ink support bar, horizontal header with real logo, Cabinet Grotesk display headings, pill buttons, numbered steps, blue closing section, ink footer. The icon rail is gone.
- The hero stays WHITE: heading left, product collage right. The owner rejected a blue centred hero with floating cards.
- Every colour choice shows a picture. T-shirts, hoodies and caps are recoloured on the server (`src/lib/garment.ts`, `/colour/...`) from the white Skyline picture and maps in `seed/garments`. No image generation is used. Other products, new design uploads and personalised pictures keep their own image; colour choices then show the bare garment.
