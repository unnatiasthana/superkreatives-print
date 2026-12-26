import "server-only";
import { randomInt } from "node:crypto";
import { PROVINCES, type PriceMode, type Quote, type SubmitResult } from "./contract";
import { getDb, transaction } from "./db";
import { effectiveCost, lineAmounts, sumKnown, withCommission } from "./pricing";
import { getSettings, getShippingCosts, type Settings } from "./settings";
import { cleanLine, cleanText, emailError, formatPostalCode, phoneError, postalCodeError } from "./validate";

const MAX_UNIT_QUANTITY = 5_000;
const MAX_QUOTE_QUANTITY = 100_000;
const MAX_LINES = 50;
const MAX_NOTES = 4_000;

type Row = Record<string, unknown>;
type Item = {
  kind: "item" | "setup";
  variantId: number | null; options: string[]; quantity: number;
  unitCostCents: number | null; unitPriceCents: number | null; lineCostCents: number | null; linePriceCents: number | null;
};
type ChosenDesign = { designId: number | null; catalogueItemId: number | null; title: string; imageFile: string | null; colour: string | null };
type Line = { product: Row; design: ChosenDesign; colour: string | null; notes: string; items: Item[] };

const isRecord = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);
const isQuantity = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max;

function findProduct(slug: unknown): Row | undefined {
  return typeof slug === "string" ? getDb().prepare("SELECT * FROM products WHERE slug = ? AND hidden = 0").get(slug) : undefined;
}

/** Prices one cart line from the database. Returns a message for the customer when it is not valid. */
function priceItems(product: Row, items: unknown, settings: Settings): Item[] | string {
  const mode = product.mode as PriceMode;
  if (!Array.isArray(items) || items.length === 0 || !items.every(isRecord)) return "Choose an option and a quantity.";

  if (mode === "quote") {
    const [item] = items;
    if (items.length !== 1 || item.variantId !== null) return "Choose a quantity.";
    if (!isQuantity(item.quantity, MAX_QUOTE_QUANTITY)) return `Enter a whole number from 1 to ${MAX_QUOTE_QUANTITY}.`;
    return [{ kind: "item", variantId: null, options: [], quantity: item.quantity,
      unitCostCents: null, unitPriceCents: null, lineCostCents: null, linePriceCents: null }];
  }

  if (mode === "batch" && items.length !== 1) return "Choose one option.";
  const variants = new Map(getDb().prepare("SELECT * FROM variants WHERE product_id = ? AND removed = 0").all(product.id as number)
    .map((v) => [v.id as number, v]));
  const toItem = (variant: Row, quantity: number, units: number): Item => {
    const unitCostCents = effectiveCost(
      { regularCents: variant.regular_cents as number, accountCents: variant.account_cents as number | null },
      settings.costBasis,
    );
    return {
      kind: variant.kind as Item["kind"], variantId: variant.id as number, options: JSON.parse(variant.options as string), quantity,
      unitCostCents, unitPriceCents: withCommission(unitCostCents, settings.commissionBps),
      ...lineAmounts(unitCostCents, units, settings.commissionBps),
    };
  };
  const used = new Set<number>();
  const priced: Item[] = [];
  for (const { variantId, quantity } of items) {
    const variant = typeof variantId === "number" ? variants.get(variantId) : undefined;
    if (variant?.kind !== "item" || used.has(variantId as number)) return "Choose an available option.";
    used.add(variantId as number);
    if (mode === "unit" && !isQuantity(quantity, MAX_UNIT_QUANTITY)) {
      return `Enter a whole number from 1 to ${MAX_UNIT_QUANTITY}.`;
    }
    // In batch mode the quantity is the number of pieces and must be exactly the variant's batch size.
    if (mode === "batch" && quantity !== variant.qty) return "Choose one of the listed quantities.";
    priced.push(toItem(variant, quantity as number, mode === "batch" ? 1 : (quantity as number)));
  }
  // The setup fee comes from the database, once per cart line, whatever the quantity.
  for (const variant of variants.values()) if (variant.kind === "setup") priced.push(toItem(variant, 1, 1));
  return priced;
}

/** Finds the chosen design. It must be published and for this product; a personalised one must also belong to this client. */
function readDesign(line: Row, product: Row, clientId: number | null): ChosenDesign | null {
  const { designId = null, catalogueItemId = null } = line;
  const db = getDb();
  if (typeof designId === "number" && catalogueItemId === null) {
    const d = db.prepare("SELECT id, title, image_file FROM designs WHERE id = ? AND product_id = ? AND published = 1")
      .get(designId, product.id as number);
    return d ? { designId, catalogueItemId, title: String(d.title), imageFile: d.image_file as string | null, colour: null } : null;
  }
  if (typeof catalogueItemId === "number" && designId === null && clientId !== null) {
    const item = db.prepare(`SELECT title, image_file, colour FROM catalogue_items
      WHERE id = ? AND client_id = ? AND product_id = ? AND published = 1`).get(catalogueItemId, clientId, product.id as number);
    return item ? { designId, catalogueItemId, title: String(item.title), imageFile: String(item.image_file), colour: item.colour as string | null } : null;
  }
  return null;
}

function readLine(line: unknown, clientId: number | null, settings: Settings, fail: (field: string, message: string) => void): Line | null {
  const data = isRecord(line) ? line : {};
  const product = findProduct(data.productSlug);
  if (!product) {
    fail("productSlug", "This product is not available.");
    return null;
  }
  const design = readDesign(data, product, clientId);
  if (!design) fail("design", "This design is not available. Remove it and choose another.");

  const colours = (JSON.parse(product.colours as string) as { name: string }[]).map((c) => c.name);
  // A design made for one colour is always ordered in that colour.
  const fixed = design?.colour ?? null;
  const colour = data.colour || fixed;
  const colourOk = fixed !== null && colour !== fixed ? false : colours.length ? colours.includes(colour as string) : colour === null;
  if (!colourOk) fail("colour", fixed ? `This design is available in ${fixed} only.` : colours.length ? "Choose an available colour." : "This product has no colour options.");

  const notes = data.notes ?? "";
  const notesOk = typeof notes === "string" && notes.length <= MAX_NOTES;
  if (!notesOk) fail("notes", `Use ${MAX_NOTES} characters or fewer.`);

  const items = priceItems(product, data.items, settings);
  if (typeof items === "string") fail("items", items);
  if (!design || !colourOk || !notesOk || typeof items === "string") return null;
  return { product, design, colour: colour as string | null, notes: cleanText(notes), items };
}

function shippingFor(province: unknown, settings: Settings) {
  const cost = typeof province === "string" && (PROVINCES as readonly string[]).includes(province)
    ? getShippingCosts()[province] : null;
  return { cost, price: cost === null ? null : withCommission(cost, settings.commissionBps) };
}

function toQuote(lines: (Line | null)[], shippingCents: number | null): Quote {
  const lineCents = lines.map((line) => line && sumKnown(line.items.map((i) => i.linePriceCents)));
  const itemsCents = lines.length ? sumKnown(lineCents) : null;
  return { lineCents, itemsCents, shippingCents, totalCents: sumKnown([itemsCents, shippingCents]) };
}

export function quoteCart(lines: unknown, province: unknown, clientId: number | null): Quote {
  const settings = getSettings();
  const cart = Array.isArray(lines) ? lines.slice(0, MAX_LINES) : [];
  return toQuote(cart.map((line) => readLine(line, clientId, settings, () => {})), shippingFor(province, settings).price);
}

const TEXT_FIELDS = {
  name: { max: 120, missing: "Enter your name." },
  email: { max: 254, missing: "Enter your email address." },
  phone: { max: 40, missing: "Enter your phone number." },
  company: { max: 160, missing: null },
  addressLine: { max: 200, missing: "Enter your street address." },
  city: { max: 100, missing: "Enter your city." },
  province: { max: 2, missing: "Choose your province." },
  postalCode: { max: 7, missing: "Enter your postal code." },
  notes: { max: MAX_NOTES, missing: null },
} as const;
type TextField = keyof typeof TEXT_FIELDS;

function readText(data: Row, errors: Record<string, string>): Record<TextField, string> {
  const out = {} as Record<TextField, string>;
  for (const [field, rule] of Object.entries(TEXT_FIELDS) as [TextField, (typeof TEXT_FIELDS)[TextField]][]) {
    const raw = data[field] ?? "";
    if (typeof raw !== "string") {
      errors[field] = "Enter text only.";
      out[field] = "";
      continue;
    }
    const value = field === "notes" ? cleanText(raw) : cleanLine(raw);
    if (!value && rule.missing) errors[field] = rule.missing;
    else if (value.length > rule.max) errors[field] = `Use ${rule.max} characters or fewer.`;
    out[field] = value;
  }
  out.postalCode = formatPostalCode(out.postalCode);
  const check = (field: TextField, message: string | null) => { if (!errors[field] && message) errors[field] = message; };
  check("email", emailError(out.email));
  check("phone", phoneError(out.phone));
  check("province", (PROVINCES as readonly string[]).includes(out.province) ? null : "Choose your province.");
  check("postalCode", postalCodeError(out.postalCode));
  return out;
}

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O, 1/I/L

export const makeReference = () =>
  `SK-${Array.from({ length: 8 }, () => REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]).join("")}`;

/** Validates everything, prices from the database, and saves a snapshot. Prices sent by a browser are ignored. */
export function createOrder(input: unknown, clientId: number): SubmitResult {
  if (!isRecord(input)) return { ok: false, errors: { form: "Your request was incomplete. Please try again." } };
  const errors: Record<string, string> = {};
  const text = readText(input, errors);
  const cart = Array.isArray(input.lines) ? input.lines : [];
  if (!cart.length) errors.lines = "Your cart is empty.";
  if (cart.length > MAX_LINES) return { ok: false, errors: { lines: `A request can have up to ${MAX_LINES} lines.` } };

  const db = getDb();
  return transaction(db, (): SubmitResult => {
    const settings = getSettings();
    const lines = cart.flatMap((data, index) =>
      readLine(data, clientId, settings, (field, message) => { errors[`lines.${index}.${field}`] = message; }) ?? []);
    if (Object.keys(errors).length > 0) return { ok: false, errors };

    const shipping = shippingFor(text.province, settings);
    const now = new Date().toISOString();
    const taken = db.prepare("SELECT 1 FROM orders WHERE reference = ?");
    let reference = makeReference();
    while (taken.get(reference)) reference = makeReference();

    const orderId = db.prepare(`INSERT INTO orders (reference, created_at, status, client_id, name, email, phone, company,
      address_line, city, province, postal_code, notes, commission_bps, cost_basis, shipping_cost_cents, shipping_price_cents,
      shipping_source) VALUES (?,?,'new',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      reference, now, clientId, text.name, text.email, text.phone, text.company, text.addressLine, text.city, text.province,
      text.postalCode, text.notes, settings.commissionBps, settings.costBasis, shipping.cost, shipping.price,
      shipping.cost === null ? null : "table").lastInsertRowid;
    const insertLine = db.prepare(`INSERT INTO order_lines (order_id, product_slug, product_name, category, mode, source_url,
      turnaround, colour, notes, design_id, catalogue_item_id, design_title, image_file) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const insertItem = db.prepare(`INSERT INTO order_items (line_id, variant_id, kind, options, quantity,
      unit_cost_cents, unit_price_cents, line_cost_cents, line_price_cents) VALUES (?,?,?,?,?,?,?,?,?)`);
    for (const { product: p, design, colour, notes, items } of lines) {
      const lineId = insertLine.run(orderId, p.slug as string, p.name as string, p.category as string, p.mode as string,
        p.source_url as string, p.turnaround as string, colour, notes, design.designId, design.catalogueItemId, design.title,
        design.imageFile).lastInsertRowid;
      for (const i of items) {
        insertItem.run(lineId, i.variantId, i.kind, JSON.stringify(i.options), i.quantity,
          i.unitCostCents, i.unitPriceCents, i.lineCostCents, i.linePriceCents);
      }
    }
    db.prepare("INSERT INTO order_events (order_id, at, text) VALUES (?, ?, 'Order requested')").run(orderId, now);
    return { ok: true, reference, quote: toQuote(lines, shipping.price) };
  });
}
