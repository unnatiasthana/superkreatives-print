import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { GET as adminImage } from "../src/app/admin/image/[file]/route";
import { POST as upload } from "../src/app/admin/upload/route";
import { GET as designImage } from "../src/app/design-image/[file]/route";
import { GET as clientImage } from "../src/app/catalogue-image/[id]/route";
import * as actions from "../src/app/admin/actions";
import { getAdminClient, listCatalogueItems, listClients, listLogos, setClientActive } from "../src/lib/admin-clients";
import { getOrder, listOrders } from "../src/lib/admin-orders";
import { runArtworkCommand, publishArtwork, type ArtworkCommand } from "../src/lib/artwork";
import { isAdmin } from "../src/lib/admin-session";
import { createSessionToken, SESSION_COOKIE } from "../src/lib/auth";
import { CLIENT_COOKIE, CLIENT_SESSION_SECONDS, clientFromSession, createLinkToken, redeemLinkToken } from "../src/lib/client-access";
import { signInWithToken, signOut } from "../src/lib/client-auth";
import { getDb, uploadFolder } from "../src/lib/db";
import { MAX_IMAGE_BYTES } from "../src/lib/images";
import { getCartQuote, submitOrder } from "../src/lib/orders";
import { getClient, listMyCatalogue, listMyRequests } from "../src/lib/session";
import { designId, line, newClient, order, product, request, signIn, signOutTest } from "./helpers";

const DAY = 86_400_000;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const asAdmin = () => { request.cookies.clear(); request.cookies.set(SESSION_COOKIE, createSessionToken()!); };
const runItemCommand = (clientId: number, itemId: number, command: ArtworkCommand) => runArtworkCommand({ kind: "catalogue", clientId }, itemId, command);
const stored = () => (existsSync(uploadFolder()) ? readdirSync(uploadFolder()) : []);

async function send(clientId: number, bytes: Uint8Array, fields: Record<string, string> = {}, headers: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ target: "catalogue", clientId: String(clientId), productSlug: "tee-gildan-g500", title: "My tee", note: "", ...fields })) form.set(key, value);
  form.set("image", new File([bytes as Uint8Array<ArrayBuffer>], "../../evil.svg", { type: "image/svg+xml" }));
  const draft = new Request("http://shop.test/", { method: "POST", body: form });
  const body = await draft.arrayBuffer();
  return upload(new Request("http://shop.test/admin/upload", { method: "POST", body, headers: {
    "content-type": draft.headers.get("content-type")!, "content-length": String(body.byteLength), host: "shop.test", origin: "http://shop.test", ...headers,
  } }));
}
/** Adds an item as the admin and leaves nobody signed in. */
async function addItem(clientId: number, publish = true, fields = {}) {
  asAdmin();
  assert.equal((await send(clientId, PNG, fields)).status, 200);
  const { id } = listCatalogueItems(clientId).at(-1)!;
  if (publish) runItemCommand(clientId, id, "publish");
  signOutTest();
  return id;
}
const image = (id: number | string, headers = {}) =>
  clientImage(new Request("http://shop.test/", { headers }), { params: Promise.resolve({ id: String(id) }) });
const ownLine = (id: number, changes = {}) => line({ designId: null, catalogueItemId: id, ...changes });

beforeEach(() => {
  process.env.ADMIN_PASSWORD = "test-only-password";
  request.cookies.clear();
});

test("a link signs in until it expires, and is stored only as a hash", async () => {
  const id = newClient();
  const now = Date.now();
  const token = createLinkToken(id, now)!;
  assert.ok(Buffer.from(token, "base64url").length >= 32);
  assert.ok(!JSON.stringify(getDb().prepare("SELECT * FROM clients WHERE id = ?").get(id)).includes(token));
  assert.ok(redeemLinkToken(token, now + 29 * DAY));
  assert.ok(redeemLinkToken(token, now + 29 * DAY), "reusable");
  assert.equal(redeemLinkToken(token, now + 30 * DAY), null);
  for (const bad of ["", "x", `${token}x`, null, undefined, {}, 5]) assert.deepEqual(await signInWithToken(bad as never), { ok: false });
  assert.equal(request.cookies.size, 0);

  assert.deepEqual(await signInWithToken(token), { ok: true });
  assert.equal(request.cookieOptions.httpOnly, true);
  assert.equal(request.cookieOptions.sameSite, "lax");
  assert.equal(request.cookieOptions.maxAge, CLIENT_SESSION_SECONDS);
  assert.deepEqual(await getClient(), {
    id, name: "Test Agent", company: "Example Mortgages", email: "agent@example.com", phone: "613-555-0100",
    addressLine: "1 Test Street", city: "Ottawa", province: "ON", postalCode: "K1A 0B1",
  });
  await signOut();
  assert.equal(await getClient(), null);
});

test("replacing a link stops the old link and its sessions", async () => {
  const id = newClient();
  const old = createLinkToken(id)!;
  await signInWithToken(old);
  const fresh = createLinkToken(id)!;
  assert.equal(await getClient(), null);
  assert.deepEqual(await signInWithToken(old), { ok: false });
  assert.deepEqual(await signInWithToken(fresh), { ok: true });
});

test("deactivating a client works at once and cannot be undone by an old cookie or link", async () => {
  const id = newClient();
  const token = createLinkToken(id)!;
  await signInWithToken(token);
  assert.ok(setClientActive(id, false));
  assert.equal(await getClient(), null);
  assert.equal(redeemLinkToken(token), null);
  assert.equal(createLinkToken(id), null);
  assert.equal((await submitOrder(order())).ok, false);
  setClientActive(id, true);
  assert.equal(await getClient(), null);
  assert.equal(redeemLinkToken(token), null);
});

test("client sessions expire and cannot be forged", async () => {
  const [a, b] = [newClient(), newClient()];
  const now = Date.now();
  const session = redeemLinkToken(createLinkToken(a, now), now)!;
  createLinkToken(b, now);
  assert.equal(clientFromSession(session, now)?.id, a);
  assert.equal(clientFromSession(session, now + CLIENT_SESSION_SECONDS * 1000), null);
  assert.equal(clientFromSession(session.replace(/^\d+/, String(b)), now), null);
  for (const bad of [undefined, "", "...", "1.1.9999999999999.x"]) assert.equal(clientFromSession(bad, now), null);
});

test("client and admin sessions do not work in each other's place", async () => {
  const id = newClient();
  const item = await addItem(id);
  await signIn(id);
  const clientSession = request.cookies.get(CLIENT_COOKIE)!;
  request.cookies.set(SESSION_COOKIE, clientSession);
  assert.equal(await isAdmin(), false);
  await assert.rejects(actions.updateClientAction(null, new FormData()), /REDIRECT \/admin\/login/);
  await assert.rejects(adminImage(new Request("http://shop.test/"), { params: Promise.resolve({ file: listCatalogueItems(id)[0].imageFile }) }), /REDIRECT/);
  assert.equal((await send(id, PNG)).status, 401);

  asAdmin();
  request.cookies.set(CLIENT_COOKIE, request.cookies.get(SESSION_COOKIE)!);
  assert.equal(await getClient(), null);
  assert.deepEqual(await listMyCatalogue(), []);
  assert.equal((await image(item)).status, 404);
  assert.equal((await submitOrder(order())).ok, false);
});

test("a client sees only their own published items and images", async () => {
  const [a, b] = [newClient("A"), newClient("B")];
  const [mine, theirs, draft] = [await addItem(a, true, { title: "Mine" }), await addItem(b), await addItem(a, false)];
  assert.equal((await image(mine)).status, 404, "signed out");
  assert.deepEqual(await listMyCatalogue(), []);

  await signIn(a);
  assert.deepEqual(await listMyCatalogue(), [{ id: mine, productSlug: "tee-gildan-g500", title: "Mine", note: "", imageUrl: `/catalogue-image/${mine}`, colour: null }]);
  const response = await image(mine);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("cache-control"), "private, no-cache");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), PNG);
  const etag = response.headers.get("etag")!;
  assert.equal((await image(mine, { "if-none-match": etag })).status, 304);
  for (const id of [theirs, draft, 999_999, "0", "-1", "1 OR 1=1", "../pod.db"]) assert.equal((await image(id)).status, 404, String(id));

  await signIn(b);
  assert.equal((await image(mine, { "if-none-match": etag })).status, 404, "a cached copy gives no access");
});

test("a client cannot order another client's item, a draft, or an item for a different product", async () => {
  const [a, b] = [newClient("A"), newClient("B")];
  const [mine, theirs, draft] = [await addItem(a), await addItem(b), await addItem(a, false)];
  await signIn(a);
  const bottle = { productSlug: "bottle-17oz", colour: product("bottle-17oz").colours[0].name, items: [{ variantId: product("bottle-17oz").variants[0].id, quantity: 1 }] };
  for (const bad of [ownLine(theirs), ownLine(draft), ownLine(mine, bottle), ownLine(mine, { designId: designId("tee-gildan-g500") }), ownLine(String(mine) as never)]) {
    const result = await submitOrder(order({ lines: [line(), bad] }));
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors), ["lines.1.design"]);
    assert.deepEqual((await getCartQuote([line(), bad], "ON")).lineCents, [4410, null]);
  }
  signOutTest();
  assert.deepEqual((await getCartQuote([ownLine(mine)], "ON")).lineCents, [null]);
});

test("an order mixes generic and personalised lines and keeps the artwork it was made with", async () => {
  const id = newClient("Mixed");
  const item = await addItem(id, true, { title: "Branded tee" });
  await signIn(id);
  const result = await submitOrder(order({ lines: [line(), ownLine(item, { colour: "Black" })] }));
  assert.ok(result.ok);
  assert.deepEqual(result.quote.lineCents, [4410, 4410]);

  const file = listCatalogueItems(id)[0].imageFile;
  asAdmin();
  assert.equal((await send(id, JPEG, { itemId: String(item) })).status, 200);
  const replacement = listCatalogueItems(id)[0].imageFile;
  runItemCommand(id, item, "delete");
  const saved = getOrder(result.reference)!;
  assert.equal(saved.clientId, id);
  assert.deepEqual(saved.lines.map((l) => [l.designId, l.catalogueItemId, l.designTitle, l.imageFile]),
    [[designId("tee-gildan-g500"), null, "Skyline", null], [null, item, "Branded tee", file]]);
  assert.ok(stored().includes(file), "ordered artwork is kept");
  assert.ok(!stored().includes(replacement), "unused artwork is deleted");
  assert.equal((await adminImage(new Request("http://shop.test/"), { params: Promise.resolve({ file }) })).status, 200);
  assert.deepEqual(listOrders({ clientId: id }).orders.map((o) => o.reference), [result.reference]);

  // The client still sees the artwork in "My requests", and nobody else does.
  await signIn(id);
  const { imageUrl } = (await listMyRequests())[0].lines[1];
  const past = imageUrl!.split("/").at(-1)!;
  assert.equal((await image(past)).status, 200);
  await signIn(newClient("Other"));
  assert.equal((await image(past)).status, 404);
});

test("uploads are checked by content, size, origin and login", async () => {
  const id = newClient();
  assert.equal((await send(id, PNG)).status, 401);
  asAdmin();
  const before = stored().length;
  const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
  for (const bytes of [svg, new Uint8Array(), new TextEncoder().encode("GIF89a........"), PNG.slice(0, 8)]) assert.equal((await send(id, bytes)).status, 400);
  const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
  big.set(PNG);
  assert.equal((await send(id, big)).status, 400);
  assert.equal((await send(id, new Uint8Array(MAX_IMAGE_BYTES + 200_000))).status, 413);
  assert.equal((await send(id, PNG, {}, { origin: "https://evil.example" })).status, 403);
  assert.equal((await send(id, PNG, { productSlug: "nope" })).status, 400);
  assert.equal((await send(id, PNG, { title: "x".repeat(161) })).status, 400);
  assert.equal((await send(id, PNG, { colour: "Invisible" })).status, 400);
  assert.equal((await send(id, PNG, { target: "other" })).status, 400);
  assert.equal((await send(999_999, PNG)).status, 400);
  assert.equal((await send(id, PNG, { itemId: "999999" })).status, 404);
  assert.equal(stored().length, before, "refused uploads leave no file behind");

  assert.equal((await send(id, big.slice(0, MAX_IMAGE_BYTES))).status, 200);
  assert.match(listCatalogueItems(id)[0].imageFile, /^[0-9a-f]{32}\.png$/);
  assert.equal(listCatalogueItems(id)[0].published, false);
});

test("items can be reordered, and the client list shows catalogue progress", async () => {
  const id = newClient("Zebra 50%");
  const status = () => listClients("zebra 50%")[0].status;
  assert.equal(status(), "not started");
  const [one, two] = [await addItem(id, false), await addItem(id, false)];
  assert.equal(status(), "in progress");
  runItemCommand(id, two, "up");
  runItemCommand(id, two, "up");
  assert.deepEqual(listCatalogueItems(id).map((i) => i.id), [two, one]);
  runItemCommand(id, one, "publish");
  assert.equal(status(), "ready");
  assert.equal(runItemCommand(newClient(), one, "delete"), false, "wrong client");
});

test("client details are checked, and a link is shown only by the action that makes it", async () => {
  asAdmin();
  const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };
  assert.equal((await actions.createClientAction(null, form({ name: "", email: "x", province: "XX" })))?.details?.length, 4);
  const id = (await actions.createClientAction(null, form({ name: "New", company: "New Co", email: "new@example.com" })))!.id!;
  const state = await actions.loginLinkAction(null, form({ clientId: String(id) }));
  assert.ok(redeemLinkToken(state?.token));
  assert.ok(!JSON.stringify(getAdminClient(id)).includes(state!.token!));
  assert.equal(path.dirname(uploadFolder()), path.dirname(process.env.POD_DB_PATH!));
});

test("a design made for one colour can only be ordered in that colour", async () => {
  const id = newClient();
  const item = await addItem(id, true, { colour: "Navy" });
  await signIn(id);
  assert.equal((await listMyCatalogue())[0].colour, "Navy");
  const wrong = await submitOrder(order({ lines: [ownLine(item, { colour: "Black" })] }));
  assert.deepEqual(wrong, { ok: false, errors: { "lines.0.colour": "This design is available in Navy only." } });
  for (const colour of [null, "Navy"]) {
    const result = await submitOrder(order({ lines: [ownLine(item, { colour })] }));
    assert.ok(result.ok);
    assert.equal(getOrder(result.reference)!.lines[0].colour, "Navy");
  }
});

test("publishing covers only the reviewed drafts, and a shared picture is pointed out", async () => {
  const [a, b] = [newClient("A"), newClient("B")];
  const [one, two, foreign] = [await addItem(a, false), await addItem(a, false), await addItem(b, false)];
  assert.equal(publishArtwork({ kind: "catalogue", clientId: a }, [one, foreign, NaN]), 1);
  assert.deepEqual(listCatalogueItems(a).map((i) => [i.id, i.published]), [[one, true], [two, false]]);
  assert.equal(listCatalogueItems(b)[0].published, false);
  assert.ok(listCatalogueItems(a)[0].alsoUsedBy.includes("Example Mortgages"));
});

test("logo files are private", async () => {
  const id = newClient();
  asAdmin();
  assert.equal((await send(id, JPEG, { target: "logo", title: "logo.jpg" })).status, 200);
  const [logo] = listLogos(id);
  await signIn(id);
  request.cookies.delete(SESSION_COOKIE);
  await assert.rejects(adminImage(new Request("http://shop.test/"), { params: Promise.resolve({ file: logo.imageFile }) }), /REDIRECT/);
  assert.equal((await designImage(new Request("http://shop.test/"), { params: Promise.resolve({ file: logo.imageFile }) })).status, 404);
});
