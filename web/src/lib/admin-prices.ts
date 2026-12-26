import "server-only";
import { createHash } from "node:crypto";
import { getDb, transaction } from "./db";
import {
  centsToInput, effectiveCost, isStale, MAX_COST_CENTS, parseDollars, priceWarnings, withCommission,
  type Costs, type PriceWarning,
} from "./pricing";
import { getSettings, type Settings } from "./settings";

export type AdminVariant = Costs & {
  id: number; kind: "item" | "setup"; options: string[]; qty: number; checkedAt: string; stale: boolean; priceCents: number; warnings: PriceWarning[];
};
export type AdminProduct = {
  slug: string; name: string; category: string; mode: string; sourceUrl: string; optionLabels: string[]; variants: AdminVariant[];
};
export type CostChange = { variantId: number; from: Costs; to: Costs };
export type HistoryEntry = {
  id: number; productSlug: string; productName: string; options: string[]; qty: number; mode: string; changedAt: string;
  source: string; from: Costs; to: Costs;
};

/** Products and options that are on sale, with costs. Hidden products are edited under Products. */
export function listAdminProducts(settings: Settings = getSettings(), now = new Date()): AdminProduct[] {
  const db = getDb();
  const variants = Map.groupBy(db.prepare("SELECT * FROM variants WHERE removed = 0 ORDER BY position, id").all(), (v) => v.product_id);
  return db.prepare("SELECT * FROM products WHERE hidden = 0 ORDER BY position, id").all().map((p) => ({
    slug: String(p.slug), name: String(p.name), category: String(p.category), mode: String(p.mode),
    sourceUrl: String(p.source_url), optionLabels: JSON.parse(String(p.option_labels)),
    variants: (p.mode === "quote" ? [] : variants.get(p.id) ?? []).map((v) => {
      const costs: Costs = { regularCents: v.regular_cents as number, accountCents: v.account_cents as number | null };
      return {
        ...costs, id: v.id as number, kind: v.kind as AdminVariant["kind"], options: JSON.parse(String(v.options)), qty: v.qty as number,
        checkedAt: String(v.checked_at), stale: isStale(String(v.checked_at), settings.staleAfterDays, now),
        priceCents: withCommission(effectiveCost(costs, settings.costBasis), settings.commissionBps),
        warnings: priceWarnings(costs, settings.costBasis, settings.commissionBps),
      };
    }),
  }));
}

/** Reads the two cost fields. Returns a message when either is not a usable amount. A blank account price means "none". */
export function parseCosts(regular: string, account: string): Costs | string {
  const regularCents = parseDollars(regular);
  if (!regularCents || regularCents > MAX_COST_CENTS) return `"${regular.trim()}" is not a valid regular cost.`;
  if (!account.trim()) return { regularCents, accountCents: null };
  const accountCents = parseDollars(account);
  if (!accountCents || accountCents > MAX_COST_CENTS) return `"${account.trim()}" is not a valid account cost.`;
  return { regularCents, accountCents };
}

export const sameCosts = (a: Costs, b: Costs) => a.regularCents === b.regularCents && a.accountCents === b.accountCents;

export class PriceConflict extends Error {}

/**
 * Saves all changes or none. Throws PriceConflict if a cost is no longer what the owner saw.
 * `alsoChecked` lists variants whose unchanged price was confirmed.
 */
export function applyCostChanges(changes: CostChange[], source: "edit" | "bulk", alsoChecked: number[] = []) {
  transaction(getDb(), () => writeCostChanges(changes, source, alsoChecked));
}

/** The same, for callers that already opened a transaction. */
export function writeCostChanges(changes: CostChange[], source: "edit" | "bulk", alsoChecked: number[] = []) {
  const db = getDb();
  const now = new Date().toISOString();
  const read = db.prepare("SELECT regular_cents, account_cents FROM variants WHERE id = ?");
  const update = db.prepare("UPDATE variants SET regular_cents = ?, account_cents = ?, checked_at = ? WHERE id = ?");
  const log = db.prepare(`INSERT INTO price_history
    (variant_id, changed_at, source, old_regular, new_regular, old_account, new_account) VALUES (?,?,?,?,?,?,?)`);
  for (const { variantId, from, to } of changes) {
    const row = read.get(variantId);
    const current = row && { regularCents: row.regular_cents as number, accountCents: row.account_cents as number | null };
    if (!current || !sameCosts(current, from)) throw new PriceConflict();
    if (sameCosts(from, to)) continue;
    update.run(to.regularCents, to.accountCents, now, variantId);
    log.run(variantId, now, source, from.regularCents, to.regularCents, from.accountCents, to.accountCents);
  }
  const check = db.prepare("UPDATE variants SET checked_at = ? WHERE id = ?");
  for (const id of alsoChecked) check.run(now, id);
}

export function markProductChecked(slug: string): boolean {
  return Number(getDb().prepare("UPDATE variants SET checked_at = ? WHERE removed = 0 AND product_id = (SELECT id FROM products WHERE slug = ?)")
    .run(new Date().toISOString(), slug).changes) > 0;
}

export function listHistory(productSlug: string | null, limit = 300): HistoryEntry[] {
  return getDb().prepare(`SELECT h.*, v.options, v.qty, p.slug, p.name, p.mode FROM price_history h
    JOIN variants v ON v.id = h.variant_id JOIN products p ON p.id = v.product_id
    WHERE ? IS NULL OR p.slug = ? ORDER BY h.id DESC LIMIT ?`).all(productSlug, productSlug, limit).map((r) => ({
    id: r.id as number, productSlug: String(r.slug), productName: String(r.name), options: JSON.parse(String(r.options)),
    qty: r.qty as number, mode: String(r.mode), changedAt: String(r.changed_at), source: String(r.source),
    from: { regularCents: r.old_regular as number, accountCents: r.old_account as number | null },
    to: { regularCents: r.new_regular as number, accountCents: r.new_account as number | null },
  }));
}

const CSV_COLUMNS = ["id", "product", "options", "qty", "regular", "account"];

export function exportCsv(): string {
  const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
  const rows = listAdminProducts().flatMap((p) => p.variants.map((v) =>
    [v.id, p.slug, v.options.join(" / "), v.qty, centsToInput(v.regularCents), centsToInput(v.accountCents)]));
  return [CSV_COLUMNS, ...rows].map((row) => row.map(cell).join(",")).join("\n") + "\n";
}

function parseTable(text: string, delimiter: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delimiter) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows.map((row) => row.map((value) => value.trim())).filter((row) => row.some(Boolean));
}

export type BulkRow = {
  variantId: number; productName: string; label: string; from: Costs; to: Costs;
  oldPriceCents: number; newPriceCents: number; note: string | null;
};
export type BulkPreview = { errors: string[]; rows: BulkRow[]; unchangedIds: number[]; token: string };

/** Compares pasted rows with current costs. Changes nothing. The token identifies exactly this set of changes. */
export function previewBulk(raw: string): BulkPreview {
  const fail = (...errors: string[]): BulkPreview => ({ errors, rows: [], unchangedIds: [], token: "" });
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text) return fail("Paste some rows first.");
  if (text.length > 500_000) return fail("That is too much text. Paste only the price list.");
  const [header, ...body] = parseTable(text, text.split("\n", 1)[0].includes("\t") ? "\t" : ",");
  const column = Object.fromEntries(CSV_COLUMNS.map((name) => [name, header.findIndex((h) => h.toLowerCase() === name)]));
  const missing = ["id", "product", "regular", "account"].filter((name) => column[name] < 0);
  if (missing.length) return fail(`The first row must contain these column names: id, product, regular, account. Missing: ${missing.join(", ")}.`);
  if (!body.length) return fail("There are no price rows under the column names.");

  const settings = getSettings();
  const known = new Map(listAdminProducts(settings).flatMap((p) => p.variants.map((v) => [v.id, { p, v }] as const)));
  const seen = new Set<number>();
  const errors: string[] = [];
  const rows: BulkRow[] = [];
  const unchangedIds: number[] = [];
  body.forEach((cells, index) => {
    const get = (name: string) => cells[column[name]] ?? "";
    const where = `Row ${index + 2}`;
    const match = /^\d+$/.test(get("id")) ? known.get(Number(get("id"))) : undefined;
    if (!match) return void errors.push(`${where}: id "${get("id")}" was not found.`);
    const { p, v } = match;
    if (get("product") !== p.slug) return void errors.push(`${where}: id ${v.id} belongs to ${p.slug}, not "${get("product")}".`);
    if (seen.has(v.id)) return void errors.push(`${where}: id ${v.id} appears twice.`);
    seen.add(v.id);
    if (cells.length > header.length) return void errors.push(`${where}: there are too many columns. Put quotes around amounts that contain a comma.`);
    if (cells.length <= column.account) return void errors.push(`${where}: the account column is missing.`);
    const to = parseCosts(get("regular"), get("account"));
    if (typeof to === "string") return void errors.push(`${where}: ${to}`);
    const from: Costs = { regularCents: v.regularCents, accountCents: v.accountCents };
    if (sameCosts(from, to)) return void unchangedIds.push(v.id);
    const newPriceCents = withCommission(effectiveCost(to, settings.costBasis), settings.commissionBps);
    const notes = [];
    if (Math.abs(newPriceCents - v.priceCents) > v.priceCents * 0.3) notes.push("Large change. Please double-check.");
    if (from.accountCents !== null && to.accountCents === null) notes.push("Removes the account cost.");
    if (to.accountCents !== null && to.accountCents > to.regularCents) notes.push("Account cost is higher than regular.");
    rows.push({ variantId: v.id, productName: p.name, label: variantLabel(v.options, v.qty, p.mode), from, to,
      oldPriceCents: v.priceCents, newPriceCents, note: notes.join(" ") || null });
  });
  const token = createHash("sha256").update(JSON.stringify([settings.commissionBps, settings.costBasis, rows, unchangedIds])).digest("hex");
  return { errors, rows, unchangedIds, token };
}

/** Applies a pasted list only if it still produces the preview the owner approved. Returns a message on refusal. */
export function applyBulk(raw: string, token: string, confirmUnchanged: boolean): { changed: number; checked: number } | string {
  const preview = previewBulk(raw);
  if (preview.errors.length) return "Fix the rows listed below, then preview again.";
  if (preview.token !== token) return "The list or the saved prices changed after your preview. Preview again before applying.";
  const checked = confirmUnchanged ? preview.unchangedIds : [];
  applyCostChanges(preview.rows, "bulk", checked);
  return { changed: preview.rows.length, checked: checked.length };
}

export function variantLabel(options: string[], qty: number, mode: string): string {
  return [...options, ...(mode === "batch" ? [`${qty} pieces`] : [])].join(" / ");
}
