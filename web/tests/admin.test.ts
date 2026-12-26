import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";
import * as actions from "../src/app/admin/actions";
import { GET as exportPrices } from "../src/app/admin/prices/export/route";
import { listAdminProducts, listHistory, exportCsv, previewBulk } from "../src/lib/admin-prices";
import { checkLogin, createSessionToken, isValidSessionToken, SESSION_COOKIE, SESSION_SECONDS } from "../src/lib/auth";
import { getDb } from "../src/lib/db";
import { getSettings, getShippingCosts } from "../src/lib/settings";
import { product, request } from "./helpers";

const PASSWORD = "test-only-password";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const logIn = () => request.cookies.set(SESSION_COOKIE, createSessionToken()!);

beforeEach(() => {
  process.env.ADMIN_PASSWORD = PASSWORD;
  request.cookies.clear();
  request.address = "203.0.113.1";
  getDb().exec("DELETE FROM login_failures");
});

test("without a usable ADMIN_PASSWORD nobody gets in", () => {
  const token = createSessionToken()!;
  for (const value of [undefined, "", "   ", "short"]) {
    if (value === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = value;
    assert.equal(checkLogin(value ?? "", "a"), "not-configured");
    assert.equal(createSessionToken(), null);
    assert.equal(isValidSessionToken(token), false);
  }
});

test("sessions expire, cannot be forged, and end when the password changes", () => {
  const now = Date.now();
  const token = createSessionToken(now)!;
  assert.equal(isValidSessionToken(token, now), true);
  assert.equal(isValidSessionToken(token, now + SESSION_SECONDS * 1000), false);
  const [, nonce, signature] = token.split(".");
  assert.equal(isValidSessionToken(`${now + 1e12}.${nonce}.${signature}`, now), false);
  for (const bad of [undefined, "", "..", "a.b.c", `${token}x`]) assert.equal(isValidSessionToken(bad, now), false);
  process.env.ADMIN_PASSWORD = "another-test-password";
  assert.equal(isValidSessionToken(token, now), false);
});

test("login sets a protected cookie and slows down guessing", async () => {
  assert.equal((await actions.loginAction(null, form({ password: "wrong" })))?.ok, false);
  assert.equal(request.cookies.size, 0);
  await assert.rejects(actions.loginAction(null, form({ password: PASSWORD })), /REDIRECT \/admin$/);
  assert.ok(isValidSessionToken(request.cookies.get(SESSION_COOKIE)));
  assert.equal(request.cookieOptions.httpOnly, true);
  assert.equal(request.cookieOptions.sameSite, "lax");
  assert.equal(request.cookieOptions.maxAge, SESSION_SECONDS);

  const now = Date.now();
  for (let i = 0; i < 5; i++) assert.equal(checkLogin("wrong", "b", now), "wrong");
  assert.equal(checkLogin(PASSWORD, "b", now), "throttled");
  assert.equal(checkLogin(PASSWORD, "c", now), "ok");
  assert.equal(checkLogin(PASSWORD, "b", now + 16 * 60_000), "ok");
  for (let i = 0; i < 50; i++) checkLogin("wrong", `spoofed-${i}`, now);
  assert.equal(checkLogin(PASSWORD, "d", now), "throttled");
});

test("every admin action and the export refuse a visitor who is not logged in", async () => {
  const open = ["loginAction", "logoutAction"];
  const guarded = Object.entries(actions).filter(([name]) => !open.includes(name));
  assert.equal(guarded.length, 20);
  const snapshot = () => JSON.stringify([listAdminProducts(), getSettings(), getShippingCosts()]);
  const before = snapshot();
  for (const cookie of [undefined, "forged.token.here"]) {
    if (cookie) request.cookies.set(SESSION_COOKIE, cookie);
    for (const [name, action] of guarded) {
      await assert.rejects(async () => { await (action as typeof actions.pricesAction)(null, form({ slug: "bottle-17oz" })); }, /REDIRECT \/admin\/login/, name);
    }
    await assert.rejects(exportPrices(), /REDIRECT \/admin\/login/);
  }
  assert.equal(snapshot(), before);
});

test("every admin page checks the login before anything else", () => {
  const root = path.join(import.meta.dirname, "../src/app/admin");
  const pages = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx") && !f.startsWith("login"));
  assert.equal(pages.length, 13);
  for (const page of pages) {
    assert.match(readFileSync(path.join(root, page), "utf8"), /export default async function \w+\(.*\) \{\n {2}await requireAdmin\(\);/, page);
  }
});

test("inline edits save, log history, and refuse outdated or invalid values", async () => {
  logIn();
  const { id } = product("bottle-17oz").variants[0];
  const values = { slug: "bottle-17oz", [`was-regular-${id}`]: "2251", [`was-account-${id}`]: "1463", [`regular-${id}`]: "25.00", [`account-${id}`]: "" };
  assert.equal((await actions.pricesAction(null, form(values)))?.ok, true);
  assert.equal(product("bottle-17oz").variants[0].priceCents, 3500);
  const [entry] = listHistory("bottle-17oz");
  assert.deepEqual([entry.from, entry.to], [{ regularCents: 2251, accountCents: 1463 }, { regularCents: 2500, accountCents: null }]);
  assert.deepEqual(listAdminProducts().find((p) => p.slug === "bottle-17oz")!.variants[0].warnings, ["missing-account"]);
  assert.match((await actions.pricesAction(null, form({ ...values, [`regular-${id}`]: "26" })))!.message, /changed somewhere else/);
  for (const bad of ["0", "-1", "13,50", ""]) {
    assert.equal((await actions.pricesAction(null, form({ ...values, [`regular-${id}`]: bad })))?.ok, false, bad);
  }
  assert.equal(listHistory("bottle-17oz").length, 1);
});

test("bulk update previews first, then applies exactly what was previewed", async () => {
  logIn();
  const all = previewBulk(exportCsv());
  assert.deepEqual([all.errors, all.rows], [[], []]);
  assert.equal(all.unchangedIds.length, listAdminProducts().flatMap((p) => p.variants).length);

  const { id } = product("tumbler-20oz").variants[0];
  const rows = `id\tproduct\tregular\taccount\r\n${id}\ttumbler-20oz\t$40.00\t20\r\n`;
  const preview = (await actions.bulkAction(null, form({ rows, step: "preview" })))!.preview!;
  assert.deepEqual([preview.rows[0].oldPriceCents, preview.rows[0].newPriceCents], [2059, 2800]);
  assert.equal(product("tumbler-20oz").variants[0].priceCents, 2059);
  assert.equal((await actions.bulkAction(null, form({ rows: rows.replace("40", "41"), step: "apply", token: preview.token })))?.ok, false);
  assert.equal((await actions.bulkAction(null, form({ rows, step: "apply" })))?.ok, false);
  assert.equal((await actions.bulkAction(null, form({ rows, step: "apply", token: preview.token })))?.ok, true);
  assert.equal(product("tumbler-20oz").variants[0].priceCents, 2800);
  assert.equal(listHistory("tumbler-20oz")[0].source, "bulk");
});

test("bulk update reports bad rows", () => {
  const { id } = product("tumbler-20oz").variants[0];
  const errors = (body: string) => previewBulk(`id,product,regular,account\n${body}`).errors;
  assert.match(errors("999999,tumbler-20oz,1,1")[0], /not found/);
  assert.match(errors(`${id},bottle-17oz,1,1`)[0], /belongs to/);
  assert.match(errors(`${id},tumbler-20oz,1,1\n${id},tumbler-20oz,2,1`)[0], /twice/);
  assert.match(errors(`${id},tumbler-20oz,1,234.50,1`)[0], /too many columns/);
  assert.match(errors(`${id},tumbler-20oz,10`)[0], /account column is missing/);
  assert.match(errors(`${id},tumbler-20oz,free,1`)[0], /not a valid regular/);
  assert.match(previewBulk("a,b\n1,2").errors[0], /Missing/);
});

test("settings are validated and saved together", async () => {
  logIn();
  const good = { commission: "42.5%", costBasis: "account", staleAfterDays: "7", "shipping-ON": "15.50", "shipping-BC": "0" };
  for (const bad of [{ commission: "-1" }, { commission: "501" }, { costBasis: "free" }, { staleAfterDays: "0" }, { "shipping-ON": "x" }]) {
    assert.equal((await actions.settingsAction(null, form({ ...good, ...bad })))?.ok, false);
  }
  assert.equal(getSettings().commissionBps, 4000);
  assert.equal((await actions.settingsAction(null, form(good)))?.ok, true);
  assert.deepEqual(getSettings(), { commissionBps: 4250, costBasis: "account", staleAfterDays: 7 });
  assert.deepEqual([getShippingCosts().ON, getShippingCosts().BC, getShippingCosts().QC], [1550, 0, null]);
});
