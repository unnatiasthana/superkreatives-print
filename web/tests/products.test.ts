import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import * as actions from "../src/app/admin/actions";
import { POST as upload } from "../src/app/admin/upload/route";
import { GET as designImage } from "../src/app/design-image/[file]/route";
import { getOrder } from "../src/lib/admin-orders";
import { listAdminProducts, listHistory } from "../src/lib/admin-prices";
import { getAdminProduct, type ProductForm } from "../src/lib/admin-products";
import { runArtworkCommand } from "../src/lib/artwork";
import { createSessionToken, SESSION_COOKIE } from "../src/lib/auth";
import { getProduct, listProducts } from "../src/lib/catalog";
import { submitOrder } from "../src/lib/orders";
import { designId, line, newClient, order, product, request, signIn } from "./helpers";

const mug: Omit<ProductForm, "removed"> = {
  name: "Café Mug", category: "tumblers", material: "Ceramic", mode: "unit", turnaround: "3 days", sourceUrl: "https://supplier.example/mug",
  colours: [{ name: "White", hex: "#ffffff" }], optionLabels: ["Size"], setup: null,
  variants: [{ id: null, options: ["11 oz"], qty: "", regular: "10.00", account: "8.00", was: null }],
};
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const show = (slug: string, hidden = "no") => actions.productHiddenAction(null, form({ productSlug: slug, hidden }));
async function create(changes: object = {}) {
  const result = await actions.saveProductAction(null, { ...mug, ...changes });
  assert.ok(result?.ok, JSON.stringify(result));
  return result.slug!;
}

beforeEach(() => {
  process.env.ADMIN_PASSWORD = "test-only-password";
  request.cookies.clear();
  request.cookies.set(SESSION_COOKIE, createSessionToken()!);
});

test("a new product starts hidden, then uses normal pricing without showing its cost or supplier link", async () => {
  const slug = await create({ setup: { id: null, options: ["One-time setup"], qty: "1", regular: "5", account: "", was: null } });
  assert.equal(slug, "cafe-mug");
  assert.equal(await create(), "cafe-mug-2");
  assert.equal(getProduct(slug), null);
  await show(slug);
  const shown = product(slug);
  assert.equal(shown.variants[0].priceCents, 1120);
  assert.deepEqual(shown.setupFee, { label: "One-time setup", priceCents: 700 });
  assert.doesNotMatch(JSON.stringify(listProducts()), /supplier|https?:|cost|regular|account/i);
});

test("product forms are checked", async () => {
  const bad: [object, RegExp][] = [
    [{ name: "" }, /product name/], [{ category: "cars" }, /category/], [{ mode: "free" }, /priced/], [{ turnaround: "" }, /production time/],
    [{ sourceUrl: "javascript:alert(1)" }, /https/], [{ colours: [{ name: "Red", hex: "red" }] }, /colour/], [{ variants: [] }, /at least one/],
    [{ variants: [mug.variants[0], mug.variants[0]] }, /same as another/], [{ variants: [{ ...mug.variants[0], regular: "0" }] }, /regular cost/],
    [{ mode: "batch" }, /pieces/], [{ setup: { ...mug.variants[0], options: [""] } }, /customers will read/],
  ];
  const before = listProducts().length;
  for (const [changes, message] of bad) {
    const result = await actions.saveProductAction(null, { ...mug, ...changes });
    assert.equal(result?.ok, false);
    assert.match(result!.details!.join(" "), message);
  }
  for (const junk of [null, [], "x", {}]) assert.equal((await actions.saveProductAction(null, junk))?.ok, false);
  assert.equal(listProducts().length, before);
});

test("editing changes prices with history, refuses stale forms, and leaves past orders alone", async () => {
  const slug = await create();
  await show(slug);
  await signIn(newClient());
  const buy = () => submitOrder(order({ lines: [line({ productSlug: slug, designId: design, colour: "White", items: [{ variantId: product(slug).variants[0].id, quantity: 2 }] })] }));
  let response = await uploadDesign(slug);
  assert.equal(response.status, 200);
  const design = getAdminProduct(slug)!.designs[0].id;
  assert.equal((await buy()).ok, false, "draft design");
  await actions.publishAction(null, (() => { const f = form({ productSlug: slug }); f.append("itemIds", String(design)); return f; })());
  const result = await buy();
  assert.ok(result.ok);

  const { form: saved } = getAdminProduct(slug)!;
  const edited = { ...saved, name: "Big Mug", variants: [{ ...saved.variants[0], options: ["15 oz"], regular: "12.00" },
    { id: null, options: ["20 oz"], qty: "1", regular: "20", account: "", was: null }] };
  assert.equal((await actions.saveProductAction(slug, edited))?.ok, true);
  assert.deepEqual(product(slug).variants.map((v) => [v.options[0], v.priceCents]), [["15 oz", 1120], ["20 oz", 2800]]);
  assert.equal(listHistory(slug).length, 1);
  assert.match((await actions.saveProductAction(slug, edited))!.message, /changed somewhere else/);

  const { form: again } = getAdminProduct(slug)!;
  assert.equal((await actions.saveProductAction(slug, { ...again, variants: [again.variants[1]], removed: [again.variants[0].id] }))?.ok, true);
  assert.deepEqual(product(slug).variants.map((v) => v.options[0]), ["20 oz"]);
  await show(slug, "yes");
  const past = getOrder(result.reference)!;
  assert.deepEqual([past.lines[0].productName, past.lines[0].items[0].options, past.totals.customerCents], ["Café Mug", ["11 oz"], result.quote.itemsCents]);
  assert.equal((await buyHidden(slug, design)).ok, false);
  assert.ok(!listAdminProducts().some((p) => p.slug === slug));
  response = await designImage(new Request("http://shop.test/"), { params: Promise.resolve({ file: past.lines[0].imageFile! }) });
  assert.equal(response.status, 404, "designs of a hidden product are not public");
});

const buyHidden = (slug: string, design: number) => submitOrder(order({
  lines: [line({ productSlug: slug, designId: design, colour: "White", items: [{ variantId: 1, quantity: 1 }] })],
}));

async function uploadDesign(slug: string) {
  const data = form({ target: "design", productSlug: slug, title: "Rooftops" });
  data.set("image", new File([PNG], "x.png"));
  const draft = new Request("http://shop.test/", { method: "POST", body: data });
  const body = await draft.arrayBuffer();
  return upload(new Request("http://shop.test/admin/upload", { method: "POST", body, headers: {
    "content-type": draft.headers.get("content-type")!, "content-length": String(body.byteLength), host: "shop.test", origin: "http://shop.test",
  } }));
}

test("a hidden product cannot be ordered", async () => {
  await signIn(newClient());
  const input = order();
  assert.ok((await submitOrder(input)).ok);
  await show("tee-gildan-g500", "yes");
  assert.deepEqual(Object.keys(((await submitOrder(input)) as { errors: object }).errors), ["lines.0.productSlug"]);
  await show("tee-gildan-g500");
  assert.ok((await submitOrder(input)).ok);
});

test("a design from another product, or one no longer published, is rejected", async () => {
  await signIn(newClient());
  const own = designId("tee-gildan-g500");
  const rejects = async (id: number) => assert.deepEqual(
    Object.keys(((await submitOrder(order({ lines: [line({ designId: id })] }))) as { errors: object }).errors ?? {}), ["lines.0.design"]);
  await rejects(designId("bottle-17oz"));
  const owner = { kind: "design", productId: getAdminProduct("tee-gildan-g500")!.id } as const;
  runArtworkCommand(owner, own, "unpublish");
  await rejects(own);
  assert.deepEqual(product("tee-gildan-g500").designs, []);
  runArtworkCommand(owner, own, "publish");
});

test("uploaded generic pictures are public only while published", async () => {
  await uploadDesign("notepads");
  const { id, imageUrl } = getAdminProduct("notepads")!.designs.at(-1)!;
  const file = imageUrl.split("/").at(-1)!;
  const get = (name: string) => designImage(new Request("http://shop.test/"), { params: Promise.resolve({ file: name }) });
  assert.equal((await get(file)).status, 404);
  runArtworkCommand({ kind: "design", productId: getAdminProduct("notepads")!.id }, id, "publish");
  assert.equal(product("notepads").designs.at(-1)!.imageUrl, `/design-image/${file}`);
  const response = await get(file);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control")!, /^public/);
  assert.equal((await get("../pod.db")).status, 404);
});
