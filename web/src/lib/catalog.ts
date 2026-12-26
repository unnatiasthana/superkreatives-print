import "server-only";
import type { Design, PriceMode, PublicProduct } from "./contract";
import { getDb } from "./db";
import { designImageUrl } from "./images";
import { effectiveCost, withCommission } from "./pricing";
import { getSettings, type Settings } from "./settings";

type Row = Record<string, unknown>;

// Every field is copied by name, so a new database column can never reach a customer by accident.
function toPublic(product: Row, variants: Row[], designs: Row[], settings: Settings): PublicProduct {
  const mode = product.mode as PriceMode;
  const price = (v: Row) => withCommission(
    effectiveCost({ regularCents: v.regular_cents as number, accountCents: v.account_cents as number | null }, settings.costBasis),
    settings.commissionBps,
  );
  // A quote covers everything, so quote products list no prices and no separate fee.
  const onSale = mode === "quote" ? [] : variants;
  const setup = onSale.find((v) => v.kind === "setup");
  const publicVariants = onSale.filter((v) => v.kind === "item").map((v) => {
    return {
      id: v.id as number,
      options: JSON.parse(v.options as string) as string[],
      qty: v.qty as number,
      priceCents: price(v),
    };
  });
  const prices = publicVariants.map((v) => v.priceCents);
  return {
    slug: product.slug as string,
    category: product.category as string,
    name: product.name as string,
    material: product.material as string,
    mode,
    colours: JSON.parse(product.colours as string),
    optionLabels: JSON.parse(product.option_labels as string),
    variants: publicVariants,
    turnaround: product.turnaround as string,
    fromCents: prices.length ? Math.min(...prices) : null,
    setupFee: setup ? { label: (JSON.parse(setup.options as string) as string[])[0], priceCents: price(setup) } : null,
    designs: designs.map((d): Design => ({
      id: d.id as number, name: d.title as string, description: d.note as string, imageUrl: designImageUrl(d.image_file, product.category),
    })),
  };
}

function readProducts(slug: string | null): PublicProduct[] {
  const db = getDb();
  const settings = getSettings();
  const variants = Map.groupBy(db.prepare("SELECT * FROM variants WHERE removed = 0 ORDER BY position, id").all(), (v) => v.product_id);
  const designs = Map.groupBy(db.prepare("SELECT * FROM designs WHERE published = 1 ORDER BY position, id").all(), (d) => d.product_id);
  return db.prepare("SELECT * FROM products WHERE hidden = 0 AND (?1 IS NULL OR slug = ?1) ORDER BY position, id").all(slug)
    .map((p) => toPublic(p, variants.get(p.id) ?? [], designs.get(p.id) ?? [], settings));
}

/**
 * Customer-safe products with current prices; hidden products are left out. These calls are synchronous, so a page
 * must `await connection()` first; otherwise Next.js freezes the prices at build time.
 */
export const listProducts = (): PublicProduct[] => readProducts(null);

export const getProduct = (slug: string): PublicProduct | null => readProducts(slug)[0] ?? null;
