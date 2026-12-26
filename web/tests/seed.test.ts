import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { openDatabase, type SeedCatalog } from "../src/lib/db";

const catalog = (): SeedCatalog => ({
  capturedAt: "2026-01-01",
  products: [{
    slug: "thing", category: "bags", name: "Thing", material: "", mode: "unit", turnaround: "", sourceUrl: "", colours: [], optionLabels: ["Size"],
    variants: [{ options: ["S"], qty: 1, regularCents: 100, accountCents: 80 }],
  }],
});

test("reseeding keeps edited costs and settings, and adds only new products", () => {
  const file = path.join(path.dirname(process.env.POD_DB_PATH!), "seed.db");
  const first = openDatabase(file, catalog());
  first.exec("UPDATE variants SET regular_cents = 222, account_cents = NULL, checked_at = '2026-02-02T00:00:00.000Z'; UPDATE settings SET value = '3000' WHERE key = 'commissionBps'");
  const secret = first.prepare("SELECT value FROM settings WHERE key = 'sessionSecret'").get()!.value;
  first.close();

  const changed = catalog();
  changed.products[0].variants[0].regularCents = 999;
  changed.products[0].name = "Renamed in the file";
  changed.products.push({ ...catalog().products[0], slug: "new-thing", setupFee: { label: "Setup", regularCents: 300, accountCents: null } });
  const second = openDatabase(file, changed);
  const rows = second.prepare("SELECT regular_cents, account_cents, checked_at FROM variants ORDER BY id").all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { regular_cents: 222, account_cents: null, checked_at: "2026-02-02T00:00:00.000Z" },
    { regular_cents: 100, account_cents: 80, checked_at: "2026-01-01T12:00:00.000Z" },
    { regular_cents: 300, account_cents: null, checked_at: "2026-01-01T12:00:00.000Z" },
  ]);
  assert.deepEqual(second.prepare("SELECT name FROM products ORDER BY id").all().map((r) => r.name), ["Thing", "Thing"]);
  assert.equal(second.prepare("SELECT COUNT(*) AS n FROM designs").get()!.n, 2);
  const setting = (key: string) => second.prepare("SELECT value FROM settings WHERE key = ?").get(key)!.value;
  assert.equal(setting("commissionBps"), "3000");
  assert.equal(setting("sessionSecret"), secret);
  second.close();
});
