import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { getOrder, listOrders, setOrderStatus, setQuotedItemCost, setShippingCost } from "../src/lib/admin-orders";
import { applyCostChanges, listAdminProducts } from "../src/lib/admin-prices";
import { getDb } from "../src/lib/db";
import { fulfilment } from "../src/lib/fulfilment";
import { getCartQuote, submitOrder } from "../src/lib/orders";
import { areAlertsSetUp, setNotifier } from "../src/lib/notifier";
import { listMyRequests } from "../src/lib/session";
import { getSettings, saveSettings } from "../src/lib/settings";
import { designId, line, newClient, order, product, request, signIn, signOutTest } from "./helpers";

const base = { commissionBps: 4000, costBasis: "account", staleAfterDays: 14 } as const;
const clientId = newClient();
beforeEach(async () => {
  saveSettings(base, { ON: 1550 });
  await signIn(clientId);
});

const items = (...list: unknown[]) => ({ lines: [line({ items: list })] });
const firstItem = (reference: string) => getOrder(reference)!.lines[0].items[0];

async function submit(changes: Parameters<typeof order>[0] = {}) {
  const result = await submitOrder(order(changes));
  assert.ok(result.ok, JSON.stringify(result));
  return result;
}
async function rejected(changes: Parameters<typeof order>[0], field: string) {
  const before = listOrders().total;
  const result = await submitOrder(order(changes));
  assert.ok(!result.ok && result.errors[field] && Object.keys(result.errors).length === 1, `${field}: ${JSON.stringify(result)}`);
  assert.equal(listOrders().total, before);
}

test("commission is added to items and shipping separately", async () => {
  const { quote, reference } = await submit();
  assert.deepEqual(quote, { lineCents: [1470 * 3], itemsCents: 1470 * 3, shippingCents: 2170, totalCents: 1470 * 3 + 2170 });
  assert.match(reference, /^SK-[2-9A-Z]{8}$/);
  const saved = getOrder(reference)!;
  assert.deepEqual(saved.totals, { costCents: 1050 * 3 + 1550, customerCents: 6580, commissionCents: 1880, complete: true });
  assert.equal(saved.postalCode, "K1A 0B1");
});

test("several garment sizes add up, and getCartQuote matches the submitted order", async () => {
  const [small, , , , xxl] = product("tee-gildan-g500").variants;
  const input = items({ variantId: small.id, quantity: 2 }, { variantId: xxl.id, quantity: 1 });
  const quote = await getCartQuote(input.lines, "ON");
  assert.equal(quote.itemsCents, 1470 * 2 + 1791);
  assert.deepEqual((await submit(input)).quote, quote);
});

test("a batch price covers the whole batch", async () => {
  const batch = product("notepads").variants[0];
  const { quote } = await submit({ lines: [line({ productSlug: "notepads", colour: null, items: [{ variantId: batch.id, quantity: batch.qty }] })] });
  assert.equal(quote.itemsCents, batch.priceCents);
});

test("cost edits change the public price but not existing orders", async () => {
  const { reference } = await submit();
  const before = getOrder(reference)!;
  const variant = product("tee-gildan-g500").variants[0];
  const from = { regularCents: 1313, accountCents: 1050 };
  const to = { regularCents: 2000, accountCents: 1600 };
  applyCostChanges([{ variantId: variant.id, from, to }], "edit");
  saveSettings({ ...base, commissionBps: 9000, costBasis: "account" }, { ON: 9999 });
  assert.equal(product("tee-gildan-g500").variants[0].priceCents, 3040);
  const after = getOrder(reference)!;
  assert.equal(after.lines[0].items[0].currentLineCostCents, 4800); // shown only as a warning
  after.lines[0].items[0].currentLineCostCents = before.lines[0].items[0].currentLineCostCents;
  assert.deepEqual(after, before);
  applyCostChanges([{ variantId: variant.id, from: to, to: from }], "edit");
});

test("unknown shipping can be filled in with the order's own commission", async () => {
  const { reference, quote } = await submit({ province: "NU" });
  assert.equal(quote.shippingCents, null);
  assert.equal(quote.totalCents, null);
  assert.equal(getOrder(reference)!.totals.complete, false);
  saveSettings({ ...getSettings(), commissionBps: 10_000 }, {});
  assert.ok(setShippingCost(reference, 1000));
  const saved = getOrder(reference)!;
  assert.equal(saved.shippingPriceCents, 1400);
  assert.deepEqual(saved.totals, { costCents: 4150, customerCents: 5810, commissionCents: 1660, complete: true });
  assert.equal(setShippingCost(reference, -1), false);
});

test("a shipping price given to the customer cannot be replaced", async () => {
  const { reference } = await submit();
  assert.equal(setShippingCost(reference, 1), false);
  assert.equal(setQuotedItemCost(reference, firstItem(reference).id, 1), false);
  assert.equal(getOrder(reference)!.totals.customerCents, 6580);
});

test("a mixed cart with a quote line keeps its own prices per line", async () => {
  const pad = product("notepads").variants[0];
  const { reference, quote } = await submit({ lines: [
    line(),
    line({ productSlug: "tote-bags", colour: null, items: [{ variantId: null, quantity: 75 }], notes: "Black handles" }),
    line({ productSlug: "notepads", colour: null, items: [{ variantId: pad.id, quantity: pad.qty }] }),
  ] });
  assert.deepEqual(quote, { lineCents: [4410, null, pad.priceCents], itemsCents: null, shippingCents: 2170, totalCents: null });
  let saved = getOrder(reference)!;
  assert.deepEqual(saved.lines.map((l) => [l.productSlug, l.designTitle, l.notes]),
    [["tee-gildan-g500", "Skyline", ""], ["tote-bags", "Skyline", "Black handles"], ["notepads", "Skyline", ""]]);
  assert.equal(saved.totals.complete, false);
  assert.equal(setQuotedItemCost(reference, saved.lines[0].items[0].id, 1), false);

  saveSettings({ ...base, commissionBps: 0 }, {});
  assert.ok(setQuotedItemCost(reference, saved.lines[1].items[0].id, 20_000));
  saved = getOrder(reference)!;
  assert.deepEqual(saved.lines.map((l) => l.items[0].linePriceCents), [4410, 28_000, pad.priceCents]);
  assert.equal(saved.totals.customerCents, 4410 + 28_000 + pad.priceCents! + 2170);
  assert.equal(saved.totals.complete, true);
});

test("tampered items are rejected", async () => {
  const own = product("tee-gildan-g500").variants[0].id;
  for (const quantity of [0, -1, 1.5, 1e9, NaN, Infinity, "3", null, undefined]) {
    await rejected(items({ variantId: own, quantity }), "lines.0.items");
  }
  const other = product("bottle-17oz").variants[0].id;
  for (const list of [
    [{ variantId: other, quantity: 1 }], [{ variantId: 999_999, quantity: 1 }], [{ variantId: null, quantity: 1 }],
    [{ variantId: String(own), quantity: 1 }], [{ variantId: own, quantity: 1 }, { variantId: own, quantity: 1 }], [], null, "x", [null],
  ]) await rejected({ lines: [line({ items: list })] }, "lines.0.items");

  const [first, second] = product("notepads").variants;
  const pad = (...list: unknown[]) => ({ lines: [line(), line({ productSlug: "notepads", colour: null, items: list })] });
  await rejected(pad({ variantId: first.id, quantity: second.qty }), "lines.1.items");
  await rejected(pad({ variantId: first.id, quantity: 1 }), "lines.1.items");
  await rejected(pad(...[first, second].map((v) => ({ variantId: v.id, quantity: v.qty }))), "lines.1.items");
  await rejected({ lines: [line({ productSlug: "tote-bags", colour: null, items: [{ variantId: own, quantity: 1 }] })] }, "lines.0.items");
});

test("other bad fields are rejected with an error on that field", async () => {
  await rejected({ lines: [line({ productSlug: "nope" })] }, "lines.0.productSlug");
  await rejected({ lines: [line({ colour: "Invisible" })] }, "lines.0.colour");
  await rejected({ lines: [line({ colour: null })] }, "lines.0.colour");
  await rejected({ lines: [line({ designId: designId("notepads") })] }, "lines.0.design");
  await rejected({ lines: [line({ designId: "1" })] }, "lines.0.design");
  await rejected({ lines: [line({ designId: null })] }, "lines.0.design");
  await rejected({ lines: [line({ notes: "x".repeat(4001) })] }, "lines.0.notes");
  await rejected({ lines: [null] }, "lines.0.productSlug");
  await rejected({ lines: [] }, "lines");
  await rejected({ lines: Array(51).fill(line()) }, "lines");
  await rejected({ email: "nope" }, "email");
  await rejected({ email: { toString: () => "a@b.co" } }, "email");
  await rejected({ phone: "123" }, "phone");
  await rejected({ province: "XX" }, "province");
  await rejected({ postalCode: "90210" }, "postalCode");
  await rejected({ notes: "x".repeat(4001) }, "notes");
  await rejected({ name: "  " }, "name");
  for (const input of [null, undefined, [], "x", 5]) assert.equal((await submitOrder(input as never)).ok, false);
  assert.equal((await getCartQuote(null as never, null as never)).totalCents, null);
});

test("prices sent by the browser are ignored and nothing internal is returned", async () => {
  const result = await submit({ ...items({ variantId: product("tee-gildan-g500").variants[0].id, quantity: 1, priceCents: 1 }), totalCents: 1 } as never);
  assert.equal(result.quote.itemsCents, 1470);
  assert.deepEqual(Object.keys(result).sort(), ["ok", "quote", "reference"]);
  assert.doesNotMatch(JSON.stringify(result), /cost|commission|sinalite/i);
});

test("an internal failure gives a plain message", async (t) => {
  t.mock.method(console, "error", () => {});
  const input = order();
  t.mock.method(getDb(), "prepare", () => { throw new Error("cost_cents sinalite"); });
  const result = await submitOrder(input);
  assert.ok(!result.ok);
  assert.doesNotMatch(JSON.stringify(result), /cost|sinalite/i);
});

test("status, search and the manual plan work", async () => {
  const { reference } = await submit({ name: "Percy 100%_Search" });
  assert.ok(setOrderStatus(reference, "approved"));
  assert.equal(listOrders({ status: "approved", search: "100%_" }).orders[0].reference, reference);
  assert.equal(listOrders({ search: "100_%" }).total, 0);
  const plan = fulfilment.prepare(getOrder(reference)!);
  assert.equal(plan.method, "manual");
  assert.deepEqual(plan.lines[0].items, [{ options: ["S"], quantity: 3, expectedCostCents: 3150 }]);
  assert.equal(plan.lines[0].colour, "Navy");
  assert.match(plan.lines[0].supplierUrl, /^https:/);
});

test("only a signed-in client can submit; anyone can price generic lines", async () => {
  signOutTest();
  await rejected({}, "form");
  assert.equal((await getCartQuote([line()], "ON")).totalCents, 6580);
});

test("the setup fee is charged once per cart line and kept with the order", async () => {
  const cap = product("cap-atc-c130");
  assert.deepEqual(cap.setupFee, { label: "One-time embroidery setup", priceCents: 1477 });
  assert.equal(cap.fromCents, 1128);
  assert.equal(cap.variants.length, 1);
  assert.equal(product("tee-gildan-g500").setupFee, null);
  const caps = (quantity: number) => line({ productSlug: cap.slug, colour: cap.colours[0]?.name ?? null, items: [{ variantId: cap.variants[0].id, quantity }] });
  assert.deepEqual((await getCartQuote([caps(1), caps(50)], "ON")).lineCents, [1128 + 1477, 1128 * 50 + 1477]);

  const { reference, quote } = await submit({ lines: [caps(1), caps(50)] });
  assert.equal(quote.itemsCents, 1128 * 51 + 1477 * 2);
  const saved = getOrder(reference)!;
  assert.deepEqual(saved.lines[1].items.map((i) => [i.kind, i.options[0], i.quantity, i.lineCostCents, i.linePriceCents]),
    [["item", "One size fits all", 50, 806 * 50, 1128 * 50], ["setup", "One-time embroidery setup", 1, 1055, 1477]]);
  assert.equal(saved.totals.costCents, 806 * 51 + 1055 * 2 + 1550);

  const setup = listAdminProducts().find((p) => p.slug === cap.slug)!.variants.find((v) => v.kind === "setup")!;
  assert.deepEqual(setup.warnings, ["missing-account"]);
  const from = { regularCents: 1055, accountCents: null };
  const to = { regularCents: 2000, accountCents: 1000 };
  applyCostChanges([{ variantId: setup.id, from, to }], "edit");
  assert.equal(product(cap.slug).setupFee!.priceCents, 1400);
  assert.equal(getOrder(reference)!.totals.customerCents, saved.totals.customerCents);
  applyCostChanges([{ variantId: setup.id, from: to, to: from }], "edit");
  await rejected({ lines: [line({ productSlug: cap.slug, colour: cap.colours[0]?.name ?? null, items: [{ variantId: setup.id, quantity: 1 }] })] }, "lines.0.items");
});

test("My requests shows only the client's own requests, as sent, without costs", async () => {
  const { reference, quote } = await submit({ province: "NU" });
  const tote = await submit({ lines: [line({ productSlug: "tote-bags", colour: null, items: [{ variantId: null, quantity: 1500 }] })] });
  setShippingCost(reference, 1000);
  setQuotedItemCost(tote.reference, firstItem(tote.reference).id, 5000);
  setOrderStatus(reference, "ordered");
  const [second, first] = await listMyRequests();
  assert.deepEqual([first.reference, first.status, first.quote], [reference, "In production", quote]);
  assert.deepEqual(first.lines, [{ productName: "Gildan Heavy Cotton T-Shirt", designTitle: "Skyline", colour: "Navy", summary: "S × 3", imageUrl: "/designs/t-shirts/b.webp" }]);
  assert.deepEqual([second.quote, second.lines[0].summary], [tote.quote, "1,500 pieces"]);
  assert.doesNotMatch(JSON.stringify([first, second]), /cost|commission|sinalite|internal/i);

  await signIn(newClient("Other"));
  assert.deepEqual(await listMyRequests(), []);
  signOutTest();
  assert.deepEqual(await listMyRequests(), []);
});

test("a failing or missing email service never loses an order", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  request.after.length = 0;
  setNotifier({ send: async () => { throw new Error("mail is down"); } });
  const { reference } = await submit();
  assert.equal(request.after.length, 1);
  await request.after[0]();
  assert.equal(errors.mock.callCount(), 1);
  assert.ok(getOrder(reference));
  setNotifier(null);
  assert.equal(areAlertsSetUp(), false);
  await submit();
  await request.after[1]();
});
