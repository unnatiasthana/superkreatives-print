import assert from "node:assert/strict";
import { test } from "node:test";
import { getProduct, listProducts } from "../src/lib/catalog";
import { getDb } from "../src/lib/db";
import { effectiveCost, isStale, parseDollars, priceWarnings, withCommission } from "../src/lib/pricing";
import { getSettings, saveSettings } from "../src/lib/settings";
import { product, setCosts } from "./helpers";

test("commission rounds to the nearest cent, halves up", () => {
  assert.equal(withCommission(1050, 4000), 1470);
  assert.equal(withCommission(1461, 4000), 2045); // 2045.4
  assert.equal(withCommission(1279, 4000), 1791); // 1790.6
  assert.equal(withCommission(5, 1000), 6); // 5.5
  assert.equal(withCommission(1005, 5000), 1508); // 1507.5
  assert.equal(withCommission(0, 4000), 0);
  assert.equal(withCommission(999, 0), 999);
});

test("a missing account cost falls back to the regular cost", () => {
  assert.equal(effectiveCost({ regularCents: 1000, accountCents: null }, "account"), 1000);
  assert.equal(effectiveCost({ regularCents: 1000, accountCents: 800 }, "account"), 800);
  assert.equal(effectiveCost({ regularCents: 1000, accountCents: 800 }, "regular"), 1000);
  const { id } = product("bottle-17oz").variants[0];
  const old = getDb().prepare("SELECT regular_cents r, account_cents a FROM variants WHERE id = ?").get(id)!;
  setCosts(id, 2000, null);
  assert.equal(product("bottle-17oz").variants[0].priceCents, 2800);
  setCosts(id, old.r as number, old.a as number);
});

test("warnings cover a missing, ended or risky discount", () => {
  assert.deepEqual(priceWarnings({ regularCents: 1000, accountCents: null }, "account", 4000), ["missing-account"]);
  assert.deepEqual(priceWarnings({ regularCents: 1000, accountCents: 1000 }, "account", 4000), ["no-discount"]);
  assert.deepEqual(priceWarnings({ regularCents: 1000, accountCents: 650 }, "account", 4000), ["loss-at-regular"]);
  assert.deepEqual(priceWarnings({ regularCents: 1000, accountCents: 800 }, "account", 4000), []);
});

test("dollar input is read strictly", () => {
  for (const [text, cents] of [["13.5", 1350], ["$1,234.50", 123450], [" 7 ", 700], ["0", 0]] as const) assert.equal(parseDollars(text), cents);
  for (const text of ["", "-5", "13,50", "1.234", "1e3", "abc", "12 34", "NaN"]) assert.equal(parseDollars(text), null, text);
});

test("prices become stale only after the limit", () => {
  const now = new Date("2026-01-15T12:00:00Z");
  assert.equal(isStale("2026-01-01T12:00:00Z", 14, now), false);
  assert.equal(isStale("2026-01-01T11:59:00Z", 14, now), true);
});

test("changing the commission or cost basis changes public prices", () => {
  const before = getSettings();
  const price = () => product("tee-gildan-g500").variants[0].priceCents;
  assert.equal(price(), 1470);
  saveSettings({ ...before, commissionBps: 5000 }, {});
  assert.equal(price(), 1575);
  saveSettings({ ...before, costBasis: "regular" }, {});
  assert.equal(price(), 1838); // 1313 x 1.4
  saveSettings(before, {});
});

test("public products contain no cost, supplier name or URL", () => {
  const products = listProducts();
  assert.equal(products.length, 19);
  const text = JSON.stringify(products);
  assert.doesNotMatch(text, /sinalite|https?:|regular|account|cost|commission|supplier|source|checked/i);
  for (const p of products) {
    assert.deepEqual(Object.keys(p).sort(), ["category", "colours", "designs", "fromCents", "material", "mode", "name", "optionLabels", "setupFee", "slug", "turnaround", "variants"]);
    for (const v of p.variants) assert.deepEqual(Object.keys(v).sort(), ["id", "options", "priceCents", "qty"]);
    for (const d of p.designs) assert.deepEqual(Object.keys(d).sort(), ["description", "id", "imageUrl", "name"]);
    if (p.setupFee) assert.deepEqual(Object.keys(p.setupFee).sort(), ["label", "priceCents"]);
    for (const c of p.colours) assert.deepEqual(Object.keys(c).sort(), ["hex", "name"]);
  }
  assert.equal(product("tote-bags").fromCents, null);
  assert.equal(getProduct("nope"), null);
});
