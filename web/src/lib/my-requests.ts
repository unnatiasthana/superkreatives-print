import "server-only";
import type { MyRequest } from "./contract";
import { getDb } from "./db";
import { designImageUrl } from "./images";
import { sumKnown } from "./pricing";

/** What the client reads for each dashboard status. */
const STATUS_LABELS: Record<string, string> = {
  new: "Received", designing: "Being prepared", "awaiting approval": "Waiting for your approval", approved: "Approved",
  ordered: "In production", shipped: "Shipped", cancelled: "Cancelled",
};

const amount = (n: number) => n.toLocaleString("en-CA");

/** Selects no cost columns. Prices the team filled in later stay null, so each quote is the one the client sent. */
export function listClientRequests(clientId: number): MyRequest[] {
  const db = getDb();
  const linesOf = db.prepare(`SELECT id, product_name, category, mode, colour, design_title, image_file FROM order_lines
    WHERE order_id = ? ORDER BY id`);
  const itemsOf = db.prepare("SELECT kind, options, quantity, line_price_cents FROM order_items WHERE line_id = ? ORDER BY id");
  return db.prepare(`SELECT id, reference, created_at, status, shipping_price_cents, shipping_source FROM orders
    WHERE client_id = ? ORDER BY id DESC`).all(clientId).map((o) => {
    const lines = linesOf.all(o.id).map((l) => {
      const items = itemsOf.all(l.id);
      return {
        cents: l.mode === "quote" ? null : sumKnown(items.map((i) => i.line_price_cents as number | null)),
        shown: {
          productName: String(l.product_name), designTitle: String(l.design_title), colour: l.colour as string | null,
          summary: items.map((i) => {
            const options = (JSON.parse(String(i.options)) as string[]).join(", ");
            const quantity = amount(i.quantity as number);
            if (i.kind === "setup") return options;
            return l.mode === "unit" ? `${options} × ${quantity}` : [options, `${quantity} pieces`].filter(Boolean).join(", ");
          }).join("; "),
          imageUrl: l.image_file ? `/catalogue-image/r${l.id}` : designImageUrl(null, l.category),
        },
      };
    });
    const lineCents = lines.map((l) => l.cents);
    const itemsCents = sumKnown(lineCents);
    const shippingCents = o.shipping_source === "table" ? (o.shipping_price_cents as number) : null;
    return {
      reference: String(o.reference), createdAt: String(o.created_at), status: STATUS_LABELS[String(o.status)] ?? "Received",
      quote: { lineCents, itemsCents, shippingCents, totalCents: sumKnown([itemsCents, shippingCents]) },
      lines: lines.map((l) => l.shown),
    };
  });
}
