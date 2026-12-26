import "server-only";
import { parseCosts, PriceConflict, writeCostChanges, type CostChange } from "./admin-prices";
import { CATEGORIES, type Colour, type PriceMode } from "./contract";
import { getDb, SETUP_POSITION, transaction } from "./db";
import { designImageUrl } from "./images";
import { centsToInput, effectiveCost, withCommission } from "./pricing";
import { getSettings } from "./settings";
import { cleanLine } from "./validate";

/** Costs are text, as typed in the form. `was` is what the form showed when it was opened. */
export type VariantForm = {
  id: number | null; options: string[]; qty: string; regular: string; account: string;
  was: { regular: string; account: string } | null;
};
export type ProductForm = {
  name: string; category: string; material: string; mode: PriceMode; turnaround: string; sourceUrl: string;
  colours: Colour[]; optionLabels: string[]; variants: VariantForm[];
  /** Fee charged once per cart line; its label is options[0]. */
  setup: VariantForm | null;
  /** Saved price rows the owner removed in this form. */
  removed: number[];
};
export type ProductSummary = {
  slug: string; name: string; category: string; mode: string; hidden: boolean; imageUrl: string;
  fromCents: number | null; designs: number;
};
export type AdminDesign = { id: number; title: string; note: string; imageUrl: string; published: boolean };

export function listProductSummaries(): ProductSummary[] {
  const db = getDb();
  const { costBasis, commissionBps } = getSettings();
  const variants = Map.groupBy(db.prepare("SELECT * FROM variants WHERE removed = 0 AND kind = 'item'").all(), (v) => v.product_id);
  const designs = Map.groupBy(db.prepare("SELECT * FROM designs WHERE published = 1 ORDER BY position, id").all(), (d) => d.product_id);
  return db.prepare("SELECT * FROM products ORDER BY position, id").all().map((p) => {
    const costs = p.mode === "quote" ? [] : (variants.get(p.id) ?? []).map((v) =>
      effectiveCost({ regularCents: v.regular_cents as number, accountCents: v.account_cents as number | null }, costBasis));
    const shown = designs.get(p.id) ?? [];
    return {
      slug: String(p.slug), name: String(p.name), category: String(p.category), mode: String(p.mode), hidden: p.hidden === 1,
      imageUrl: designImageUrl(shown[0]?.image_file, p.category),
      fromCents: costs.length ? withCommission(Math.min(...costs), commissionBps) : null, designs: shown.length,
    };
  });
}

export function getAdminProduct(slug: string): { id: number; slug: string; hidden: boolean; form: ProductForm; designs: AdminDesign[] } | null {
  const db = getDb();
  const p = db.prepare("SELECT * FROM products WHERE slug = ?").get(slug);
  if (!p) return null;
  const priceRows = db.prepare("SELECT * FROM variants WHERE product_id = ? AND removed = 0 ORDER BY position, id").all(p.id).map((v) => {
    const was = { regular: centsToInput(v.regular_cents as number), account: centsToInput(v.account_cents as number | null) };
    return { kind: v.kind, row: { id: v.id as number, options: JSON.parse(String(v.options)), qty: String(v.qty), ...was, was } satisfies VariantForm };
  });
  return {
    id: p.id as number, slug: String(p.slug), hidden: p.hidden === 1,
    form: {
      name: String(p.name), category: String(p.category), material: String(p.material), mode: p.mode as PriceMode,
      turnaround: String(p.turnaround), sourceUrl: String(p.source_url), colours: JSON.parse(String(p.colours)),
      optionLabels: JSON.parse(String(p.option_labels)), removed: [],
      variants: priceRows.filter((v) => v.kind === "item").map((v) => v.row),
      setup: priceRows.find((v) => v.kind === "setup")?.row ?? null,
    },
    designs: db.prepare("SELECT * FROM designs WHERE product_id = ? ORDER BY position, id").all(p.id).map((d) => ({
      id: d.id as number, title: String(d.title), note: String(d.note), published: d.published === 1,
      imageUrl: d.image_file ? `/admin/image/${d.image_file}` : designImageUrl(null, p.category),
    })),
  };
}

type Row = Record<string, unknown>;
const isRecord = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const rows = (v: unknown, max: number): Row[] => (Array.isArray(v) ? v.slice(0, max + 1).filter(isRecord) : []);
const str = (v: unknown) => (typeof v === "string" ? cleanLine(v) : "");

type ParsedVariant = { kind: "item" | "setup"; id: number | null; options: string; qty: number; costs: Exclude<ReturnType<typeof parseCosts>, string>; was: CostChange["from"] | null };
type ParsedProduct = Omit<ProductForm, "variants" | "setup"> & { variants: ParsedVariant[] };

/** Checks the whole form. Returns every problem at once. */
export function parseProduct(input: unknown): ParsedProduct | string[] {
  const raw = isRecord(input) ? input : {};
  const errors: string[] = [];
  const name = str(raw.name);
  const category = str(raw.category);
  const mode = str(raw.mode) as PriceMode;
  const material = str(raw.material);
  const turnaround = str(raw.turnaround);
  const sourceUrl = str(raw.sourceUrl);
  if (!name) errors.push("Enter a product name.");
  if ([name, material, turnaround].some((t) => t.length > 160)) errors.push("Use 160 characters or fewer for the name, material and production time.");
  if (!CATEGORIES.some(([id]) => id === category)) errors.push("Choose a category.");
  if (!["unit", "batch", "quote"].includes(mode)) errors.push("Choose how it is priced.");
  if (!turnaround) errors.push("Enter the production time.");
  // Only web addresses: this becomes a link in the dashboard.
  if (sourceUrl && !(URL.canParse(sourceUrl) && /^https?:$/.test(new URL(sourceUrl).protocol) && sourceUrl.length <= 1000)) {
    errors.push("The supplier link must start with https://");
  }

  const colours = rows(raw.colours, 80).map((c) => ({ name: str(c.name), hex: str(c.hex) }));
  if (colours.length > 80) errors.push("Use 80 colours or fewer.");
  if (colours.some((c) => !c.name || c.name.length > 60 || !/^#[0-9a-f]{6}$/i.test(c.hex))) errors.push("Give every colour a name.");
  if (new Set(colours.map((c) => c.name.toLowerCase())).size < colours.length) errors.push("Two colours have the same name.");

  const optionLabels = (Array.isArray(raw.optionLabels) ? raw.optionLabels : []).map(str).filter(Boolean);
  if (optionLabels.length > 4 || optionLabels.some((l) => l.length > 40)) errors.push("Use up to 4 short option names.");

  const variants: ParsedVariant[] = [];
  const variantRows = mode === "quote" ? [] : rows(raw.variants, 400);
  if (variantRows.length > 400) errors.push("Use 400 price rows or fewer.");
  if (variantRows.length && !optionLabels.length) errors.push("Enter at least one option name, such as Size.");
  const seen = new Set<string>();
  const readRow = (v: Row, kind: ParsedVariant["kind"], where: string) => {
    const fail = (message: string) => errors.push(`${where}: ${message}`);
    const options = (kind === "setup" ? ["Label"] : optionLabels).map((_, i) => str(Array.isArray(v.options) ? v.options[i] : ""));
    if (options.some((o) => !o || o.length > 80)) return void fail(kind === "setup" ? "enter what customers will read." : "fill in every option.");
    const qty = mode === "unit" || kind === "setup" ? 1 : Number(str(v.qty));
    if (!Number.isInteger(qty) || qty < 1 || qty > 1_000_000) return void fail("enter the number of pieces.");
    const key = JSON.stringify([kind, options, qty]);
    if (seen.has(key)) return void fail("this is the same as another row.");
    seen.add(key);
    const costs = parseCosts(str(v.regular), str(v.account));
    if (typeof costs === "string") return void fail(costs);
    const id = typeof v.id === "number" ? v.id : null;
    const was = isRecord(v.was) ? parseCosts(str(v.was.regular), str(v.was.account)) : null;
    if (id !== null && (was === null || typeof was === "string")) return void fail("reload the page and try again.");
    variants.push({ kind, id, options: JSON.stringify(options), qty, costs, was: was as CostChange["from"] | null });
  };
  variantRows.forEach((v, index) => readRow(v, "item", `Price row ${index + 1}`));
  if (mode !== "quote" && !errors.length && !variants.length) errors.push("Add at least one price row.");
  if (mode !== "quote" && isRecord(raw.setup)) readRow(raw.setup, "setup", "Setup fee");
  return errors.length ? errors
    : { name, category, material, mode, turnaround, sourceUrl, colours, optionLabels, variants,
      removed: Array.isArray(raw.removed) ? raw.removed.filter((id) => typeof id === "number") : [] };
}

function makeSlug(name: string): string {
  const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "product";
  const taken = getDb().prepare("SELECT 1 FROM products WHERE slug = ?");
  let slug = base;
  for (let n = 2; taken.get(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/**
 * Creates a product (hidden until the owner shows it) or updates one, and returns its slug; null if it does not exist.
 * Throws PriceConflict if its costs or price rows changed after the form was opened.
 */
export function saveProduct(slug: string | null, p: ParsedProduct): string | null {
  const db = getDb();
  return transaction(db, () => {
    const text = [p.category, p.name, p.material, p.mode, JSON.stringify(p.colours), JSON.stringify(p.optionLabels), p.turnaround, p.sourceUrl];
    const savedSlug = slug ?? makeSlug(p.name);
    if (slug === null) {
      db.prepare(`INSERT INTO products (category, name, material, mode, colours, option_labels, turnaround, source_url, slug, hidden, position)
        VALUES (?,?,?,?,?,?,?,?,?,1,(SELECT COALESCE(MAX(position), 0) + 1 FROM products))`).run(...text, savedSlug);
    } else {
      db.prepare(`UPDATE products SET category = ?, name = ?, material = ?, mode = ?, colours = ?, option_labels = ?, turnaround = ?,
        source_url = ? WHERE slug = ?`).run(...text, slug);
    }
    const product = db.prepare("SELECT id FROM products WHERE slug = ?").get(savedSlug);
    if (!product) return null;
    if (p.mode === "quote") return savedSlug; // keep the price rows in case it is priced again later

    const existing = db.prepare("SELECT id FROM variants WHERE product_id = ? AND removed = 0").all(product.id).map((v) => v.id as number);
    const inForm = new Set([...p.removed, ...p.variants.map((v) => v.id).filter((id) => id !== null)]);
    if (existing.length !== inForm.size || existing.some((id) => !inForm.has(id))) throw new PriceConflict();

    const remove = db.prepare("UPDATE variants SET removed = 1 WHERE id = ?");
    for (const id of p.removed) remove.run(id);
    const update = db.prepare("UPDATE variants SET options = ?, qty = ?, position = ? WHERE id = ?");
    const insert = db.prepare(`INSERT INTO variants (product_id, options, qty, position, regular_cents, account_cents, checked_at, kind)
      VALUES (?,?,?,?,?,?,?,?)`);
    const changes: CostChange[] = [];
    p.variants.forEach((v, index) => {
      const position = v.kind === "setup" ? SETUP_POSITION : index;
      if (v.id === null || v.was === null) {
        insert.run(product.id, v.options, v.qty, position, v.costs.regularCents, v.costs.accountCents, new Date().toISOString(), v.kind);
      } else {
        update.run(v.options, v.qty, position, v.id);
        changes.push({ variantId: v.id, from: v.was, to: v.costs });
      }
    });
    writeCostChanges(changes, "edit");
    return savedSlug;
  });
}

export function setProductHidden(slug: string, hidden: boolean): boolean {
  return Number(getDb().prepare("UPDATE products SET hidden = ? WHERE slug = ?").run(hidden ? 1 : 0, slug).changes) > 0;
}
