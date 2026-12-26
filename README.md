# SuperKreatives Print

Branded merchandise shop for Canadian mortgage agents, with a private dashboard for the SuperKreatives team.

- **Shop:** public catalogue and prices, a lead form, private client logins, personalised catalogues, cart and order requests. No payment is taken.
- **Dashboard (`/admin`):** leads, clients, design uploads, products, supplier costs, shipping rates and orders. Orders are placed with the supplier by hand.

Keep this repository private: `web/seed/catalog.json` and the dashboard contain supplier costs and the commission rate. Neither may ever reach the public pages.

## Run it

Needs Node.js 25.

```bash
cd web
npm install
cp .env.example .env.local   # then set ADMIN_PASSWORD
npm run build
npm start                    # http://localhost:3000
```

The database and uploaded designs are created in `web/data/`, which is not in Git. Back it up separately. Hosting needs a permanent disk for that folder.

## Checks

```bash
npm test
npx tsc --noEmit
npx eslint src
```

## Where things are

- `SPEC.md`: requirements. Later revisions override earlier ones.
- `web/src/app/(shop)`: the shop. `web/src/app/admin`: the dashboard. `web/src/lib`: data, prices and orders.
- `web/seed`: starting catalogue, and the maps used to recolour garments (made by `web/scripts/garments`).
- `web/design-source`: the catalogue PDF, design prompts and unused designs.
