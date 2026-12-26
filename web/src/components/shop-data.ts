// Pure helpers over the public contract. Safe on the client: no cost data, no imports from server modules.
import { CATEGORIES, formatCAD, type Colour, type OrderItemInput, type PublicProduct, type PublicVariant } from "@/lib/contract";

export const SITE = "https://superkreatives.ca";
export const BOOK_A_CALL = `${SITE}/book-a-call`;
export const EMAIL = "support@superkreatives.com";
export const PHONE = "(613) 903-5929";
export const PHONE_HREF = "tel:+16139035929";

export const categoryName = (slug: string) => CATEGORIES.find(([s]) => s === slug)?.[1] ?? slug;

/** Garment colour names arrive abbreviated. Expand them for display; the stored name is what gets submitted. */
export function colourLabel(name: string) {
  return name
    .replace(/\b(Trblnd|Triblnd|Trbln|Trib)\b/g, "Triblend")
    .replace(/\bBlu\b/, "Blue")
    .replace(/\bBlk\b/, "Black")
    .replace(/\bWht\b/, "White")
    .replace(/\bHthr\b/, "Heather")
    .replace(/\bFlck\b/, "Fleck")
    .replace(/\bAth\b/, "Athletic")
    .replace(/^Char-black\b/, "Charcoal Black")
    .replace(/^Rs\b/, "RS");
}

const FAMILIES = {
  White: "#ffffff", Grey: "#97999b", Black: "#0b0b0d", Brown: "#7a5a45", Beige: "#e2d2b8", Red: "#c01f2e",
  Pink: "#f7b4c1", Orange: "#f68b3a", Yellow: "#fed141", Green: "#1f8a4c", Blue: "#2c55b8", Purple: "#5a2d86",
} as const;
export type Family = keyof typeof FAMILIES;
export const FAMILY_LIST = Object.entries(FAMILIES) as [Family, string][];

/** Sorts a colour into a broad family by hue, so 50+ garment colours can be filtered with a dozen swatches. */
export function colourFamily({ hex }: Colour): Family {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l > 0.97) return "White";
  if (l < 0.06) return "Black";
  if (d < 0.05 || (s < 0.1 && l < 0.9)) return l < 0.22 && r > b ? "Brown" : "Grey";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 48 && h >= 8 && l < 0.25) return "Brown";
  if (h >= 20 && h < 60 && l > 0.6 && (s < 0.52 || (l > 0.85 && h < 45))) return "Beige";
  if (h < 14 || h >= 325) return l > 0.75 ? "Pink" : "Red";
  if (h < 40) return "Orange";
  if (h < 66) return "Yellow";
  if (h < 170) return "Green";
  if (h < 255) return s < 0.13 ? "Grey" : "Blue";
  return "Purple";
}

const BRANDS = ["Gildan", "Bella + Canvas", "ATC", "Yupoong", "Flexfit"];
export const brandOf = (p: PublicProduct) => BRANDS.find((b) => p.name.startsWith(b)) ?? null;

const MATERIALS: [string, RegExp][] = [
  ["Blend", /\d+%[^,]*,\s*\d+%/],
  ["Cotton", /cotton/i],
  ["Stainless steel", /stainless/i],
  ["Leather-look", /pu leather/i],
  ["Vinyl", /vinyl/i],
  ["Paper", /uncoated|gloss text|label stock/i],
];
export const materialOf = (p: PublicProduct) => MATERIALS.find(([, re]) => re.test(p.material))?.[0] ?? null;

export const isPriced = (p: PublicProduct) => p.mode !== "quote" && p.fromCents !== null;

/** Lower-case plural for counting pieces: "25 notepads". */
export const pieceName = (p: PublicProduct) => categoryName(p.category).toLowerCase();

/** What a variant's price buys. The one wording used everywhere: "each", "per pack of 10", "for 25 notepads ($6.23 each)". */
export function priceUnit(p: PublicProduct, v: PublicVariant) {
  if (p.mode === "batch")
    return `for ${v.qty.toLocaleString("en-CA")} ${pieceName(p)}${v.priceCents === null ? "" : ` (${formatCAD(v.priceCents / v.qty)} each)`}`;
  const pack = /^pack of \d+/i.exec(v.options[0] ?? "")?.[0];
  return pack ? `per ${pack.toLowerCase()}` : "each";
}
export const priceText = (p: PublicProduct, v: PublicVariant) =>
  v.priceCents === null ? "Priced by our team" : `${formatCAD(v.priceCents)} ${priceUnit(p, v)}`;

export const offeredCategories = (products: PublicProduct[]) =>
  CATEGORIES.map(([s]) => s).filter((s) => products.some((p) => p.category === s)) as string[];

/** "2 S, 1 L", "25 notepads, 25 pages, 4 x 6 in", or "40" for a line in the cart. */
export function lineSummary(p: PublicProduct, items: OrderItemInput[]) {
  return items.map((i) => {
    const v = p.variants.find((x) => x.id === i.variantId);
    const n = i.quantity.toLocaleString("en-CA");
    if (!v) return n;
    if (p.mode === "batch") return `${n} ${pieceName(p)}, ${v.options.join(", ")}`;
    return p.variants.length > 1 ? `${n} ${v.options.join(", ")}` : `${n} x ${v.options.join(", ")}`;
  }).join(", ");
}

/** The live price range over one or more products: ["$14.70 \u2013 $32.19", "each"], or null when nothing is priced. */
export function priceRange(products: PublicProduct[]): [amount: string, unit: string] | null {
  const all = products.flatMap((p) => p.variants.filter((v) => v.priceCents !== null).map((v) => ({ p, v, cents: v.priceCents! })));
  if (!all.length) return null;
  const cents = all.map((x) => x.cents);
  const [lo, hi] = [Math.min(...cents), Math.max(...cents)];
  const amount = lo === hi ? formatCAD(lo) : `${formatCAD(lo)} \u2013 ${formatCAD(hi)}`;
  if (all.every((x) => x.p.mode === "batch")) {
    const q = all.map((x) => x.v.qty);
    const [from, to] = [Math.min(...q), Math.max(...q)].map((n) => n.toLocaleString("en-CA"));
    return [amount, from === to ? `for ${from}` : `sets of ${from} to ${to}`];
  }
  const units = new Set(all.map((x) => (x.p.mode === "batch" ? "per set" : priceUnit(x.p, x.v))));
  // Prices for different things do not make a range.
  return units.size === 1 ? [amount, [...units][0]] : [`From ${formatCAD(lo)}`, ""];
}

const sizeSpan = (p: PublicProduct) =>
  p.mode === "unit" && p.variants.length > 1 ? `sizes ${p.variants[0].options[0]} to ${p.variants.at(-1)!.options[0]}` : "";

/** One line of real detail for a category card, such as "4 styles, sizes S to 5XL". */
export function categoryDetail(items: PublicProduct[]) {
  const [first] = items;
  const widest = items.reduce((a, b) => (b.variants.length > a.variants.length ? b : a), first);
  const allSized = items.every((p) => p.variants.length > 1);
  const parts = [
    items.length > 1 ? `${items.length} styles` : first.colours.length > 1 ? `${first.colours.length} colours` : "",
    allSized ? sizeSpan(widest) : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : first.material;
}

export const businessDays = (t: string) => t.replace(/\s-\s/, " to ").replace("Business Days", "business days");
