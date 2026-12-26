import "server-only";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import seed from "../../seed/catalog.json" with { type: "json" };
import { DEFAULT_COMMISSION_BPS } from "./pricing";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, position INTEGER NOT NULL,
  category TEXT NOT NULL, name TEXT NOT NULL, material TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('unit','batch','quote')),
  colours TEXT NOT NULL, option_labels TEXT NOT NULL, turnaround TEXT NOT NULL, source_url TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), position INTEGER NOT NULL,
  -- 'setup' is a fee charged once per cart line. It is stored as a price row so checks, history and bulk edits cover it.
  kind TEXT NOT NULL DEFAULT 'item' CHECK (kind IN ('item','setup')),
  options TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0),
  regular_cents INTEGER NOT NULL CHECK (regular_cents > 0),
  account_cents INTEGER CHECK (account_cents > 0),
  checked_at TEXT NOT NULL,
  removed INTEGER NOT NULL DEFAULT 0 -- kept, because past orders and price history point to it
);
CREATE INDEX IF NOT EXISTS variants_product ON variants(product_id);
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY, variant_id INTEGER NOT NULL REFERENCES variants(id), changed_at TEXT NOT NULL,
  source TEXT NOT NULL, old_regular INTEGER NOT NULL, new_regular INTEGER NOT NULL,
  old_account INTEGER, new_account INTEGER
);
CREATE INDEX IF NOT EXISTS price_history_variant ON price_history(variant_id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shipping_costs (province TEXT PRIMARY KEY, cost_cents INTEGER NOT NULL CHECK (cost_cents >= 0));
-- AUTOINCREMENT: an id kept in an old cart or cookie must never come to mean a newer row.
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL,
  name TEXT NOT NULL, company TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
  address_line TEXT NOT NULL, city TEXT NOT NULL, province TEXT NOT NULL, postal_code TEXT NOT NULL,
  brand_reference TEXT NOT NULL, interests TEXT NOT NULL, internal_notes TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1, session_version INTEGER NOT NULL DEFAULT 1,
  link_hash TEXT UNIQUE, link_expires_at INTEGER, last_sign_in_at TEXT
);
-- Requests from the public form. client_id is set once the team turns one into a client.
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL, company TEXT NOT NULL, email TEXT NOT NULL,
  brand_reference TEXT NOT NULL, interests TEXT NOT NULL, handled INTEGER NOT NULL DEFAULT 0, client_id INTEGER REFERENCES clients(id)
);
CREATE TABLE IF NOT EXISTS lead_attempts (id INTEGER PRIMARY KEY, client TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS client_logos (
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id), title TEXT NOT NULL, image_file TEXT NOT NULL
);
-- Generic designs. Without an image_file the design shows its category picture.
CREATE TABLE IF NOT EXISTS designs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL REFERENCES products(id), title TEXT NOT NULL, note TEXT NOT NULL,
  image_file TEXT, image_hash TEXT, published INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS designs_product ON designs(product_id);
CREATE TABLE IF NOT EXISTS catalogue_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER NOT NULL REFERENCES clients(id),
  product_id INTEGER NOT NULL REFERENCES products(id), title TEXT NOT NULL, note TEXT NOT NULL,
  colour TEXT, image_file TEXT NOT NULL, image_hash TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS catalogue_items_client ON catalogue_items(client_id);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, reference TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, status TEXT NOT NULL,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, company TEXT NOT NULL,
  address_line TEXT NOT NULL, city TEXT NOT NULL, province TEXT NOT NULL, postal_code TEXT NOT NULL,
  notes TEXT NOT NULL, internal_notes TEXT NOT NULL DEFAULT '',
  commission_bps INTEGER NOT NULL, cost_basis TEXT NOT NULL,
  shipping_cost_cents INTEGER, shipping_price_cents INTEGER,
  shipping_source TEXT CHECK (shipping_source IN ('table','manual'))
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS orders_client ON orders(client_id);
-- Everything here is copied at submit time. design_id and catalogue_item_id may point to something deleted later.
CREATE TABLE IF NOT EXISTS order_lines (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
  product_slug TEXT NOT NULL, product_name TEXT NOT NULL, category TEXT NOT NULL, mode TEXT NOT NULL,
  source_url TEXT NOT NULL, turnaround TEXT NOT NULL, colour TEXT, notes TEXT NOT NULL,
  design_id INTEGER, catalogue_item_id INTEGER, design_title TEXT NOT NULL, image_file TEXT,
  CHECK ((design_id IS NULL) <> (catalogue_item_id IS NULL))
);
CREATE INDEX IF NOT EXISTS order_lines_order ON order_lines(order_id);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, line_id INTEGER NOT NULL REFERENCES order_lines(id), variant_id INTEGER REFERENCES variants(id),
  kind TEXT NOT NULL CHECK (kind IN ('item','setup')), options TEXT NOT NULL, quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost_cents INTEGER, unit_price_cents INTEGER, line_cost_cents INTEGER, line_price_cents INTEGER
);
CREATE INDEX IF NOT EXISTS order_items_line ON order_items(line_id);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), at TEXT NOT NULL, text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS order_events_order ON order_events(order_id);
CREATE TABLE IF NOT EXISTS login_failures (id INTEGER PRIMARY KEY, client TEXT NOT NULL, at INTEGER NOT NULL);
`;

/** Lists the setup fee after every option. */
export const SETUP_POSITION = 1_000_000;

export type SeedCatalog = {
  capturedAt: string;
  products: {
    slug: string; category: string; name: string; material: string; mode: string; turnaround: string; sourceUrl: string;
    colours: { name: string; hex: string }[]; optionLabels: string[];
    setupFee?: { label: string; regularCents: number; accountCents: number | null };
    variants: { options: string[]; qty: number; regularCents: number; accountCents: number | null }[];
  }[];
};

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Adds products that are not in the database yet. A product that exists is never touched, because the dashboard owns it. */
export function seedCatalog(db: DatabaseSync, catalog: SeedCatalog) {
  const checkedAt = `${catalog.capturedAt}T12:00:00.000Z`; // midday, so it shows as the same date in Canada
  transaction(db, () => {
    const product = db.prepare(`INSERT INTO products
      (slug, position, category, name, material, mode, colours, option_labels, turnaround, source_url)
      VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO NOTHING`);
    const variant = db.prepare(`INSERT INTO variants
      (product_id, position, options, qty, regular_cents, account_cents, checked_at, kind) VALUES (?,?,?,?,?,?,?,?)`);
    const design = db.prepare(`INSERT INTO designs (product_id, title, note, published, position)
      VALUES (?, 'Skyline', 'Bold rooftop pattern', 1, 0)`);
    catalog.products.forEach((p, i) => {
      const { changes, lastInsertRowid: id } = product.run(p.slug, i, p.category, p.name, p.material, p.mode,
        JSON.stringify(p.colours), JSON.stringify(p.optionLabels), p.turnaround, p.sourceUrl);
      if (!changes) return;
      p.variants.forEach((v, j) => variant.run(id, j, JSON.stringify(v.options), v.qty, v.regularCents, v.accountCents, checkedAt, "item"));
      if (p.setupFee) variant.run(id, SETUP_POSITION, JSON.stringify([p.setupFee.label]), 1, p.setupFee.regularCents, p.setupFee.accountCents, checkedAt, "setup");
      design.run(id);
    });
    const setting = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING");
    setting.run("commissionBps", String(DEFAULT_COMMISSION_BPS));
    setting.run("costBasis", "account");
    setting.run("staleAfterDays", "14");
    setting.run("sessionSecret", randomBytes(32).toString("hex"));
  });
}

export function openDatabase(file: string, catalog: SeedCatalog = seed): DatabaseSync {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  seedCatalog(db, catalog);
  return db;
}

// Kept on globalThis so development hot reloads reuse one connection.
const store = globalThis as typeof globalThis & { __podDb?: DatabaseSync };

const databaseFile = () =>
  process.env.POD_DB_PATH || path.join(/* turbopackIgnore: true */ process.cwd(), "data", "pod.db");

/** Client artwork sits beside the database, outside public/, so one folder holds everything to back up. */
export const uploadFolder = () => path.join(path.dirname(databaseFile()), "uploads");

/** The app database. POD_DB_PATH overrides the location. */
export function getDb(): DatabaseSync {
  return (store.__podDb ??= openDatabase(databaseFile()));
}
