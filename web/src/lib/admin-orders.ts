import "server-only";
import { getDb, transaction } from "./db";
import { effectiveCost, MAX_COST_CENTS, sumKnown, withCommission } from "./pricing";
import { getSettings } from "./settings";

export const ORDER_STATUSES = ["new", "designing", "awaiting approval", "approved", "ordered", "shipped", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const isOrderStatus = (value: string): value is OrderStatus => (ORDER_STATUSES as readonly string[]).includes(value);

type Row = Record<string, unknown>;
/** `complete` is false while an item or shipping cost is unknown; the amounts then cover only the known parts. */
export type OrderTotals = { costCents: number; commissionCents: number; customerCents: number; complete: boolean };
export type AdminOrderItem = {
  id: number; kind: "item" | "setup"; options: string[]; quantity: number;
  unitCostCents: number | null; unitPriceCents: number | null; lineCostCents: number | null; linePriceCents: number | null;
  /** Our cost for this line at today's saved price, to compare with the snapshot before ordering. */
  currentLineCostCents: number | null;
};
/** One cart line as it was when ordered. */
export type AdminOrderLine = {
  id: number; productSlug: string; productName: string; category: string; mode: string; sourceUrl: string; turnaround: string;
  colour: string | null; notes: string; designId: number | null; catalogueItemId: number | null; designTitle: string;
  imageFile: string | null; items: AdminOrderItem[];
};
export type AdminOrder = {
  id: number; reference: string; createdAt: string; status: OrderStatus; clientId: number;
  name: string; email: string; phone: string; company: string; addressLine: string; city: string; province: string; postalCode: string;
  notes: string; internalNotes: string; commissionBps: number; costBasis: string;
  shippingCostCents: number | null; shippingPriceCents: number | null; shippingSource: "table" | "manual" | null;
  lines: AdminOrderLine[]; events: { at: string; text: string }[]; totals: OrderTotals;
};
export type OrderSummary = {
  reference: string; createdAt: string; status: OrderStatus; products: string[]; name: string; company: string; totals: OrderTotals;
};

function totalsOf(costs: (number | null)[], prices: (number | null)[]): OrderTotals {
  const add = (values: (number | null)[]) => values.reduce<number>((sum, v) => sum + (v ?? 0), 0);
  const costCents = add(costs);
  const customerCents = add(prices);
  return { costCents, customerCents, commissionCents: customerCents - costCents, complete: sumKnown(costs) !== null };
}

export const countNewOrders = () => Number(getDb().prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'new'").get()!.n);

export const PAGE_SIZE = 25;

export function listOrders(filter: { status?: OrderStatus; search?: string; page?: number; clientId?: number } = {}) {
  const db = getDb();
  const search = `%${(filter.search ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  const matches = `(?2 IS NULL OR client_id = ?2) AND (reference LIKE ?1 ESCAPE '\\' OR name LIKE ?1 ESCAPE '\\' OR email LIKE ?1 ESCAPE '\\'
    OR company LIKE ?1 ESCAPE '\\' OR EXISTS (SELECT 1 FROM order_lines l WHERE l.order_id = orders.id
    AND (l.product_name LIKE ?1 ESCAPE '\\' OR l.design_title LIKE ?1 ESCAPE '\\')))`;
  const client = filter.clientId ?? null;
  const counts = Object.fromEntries(db.prepare(`SELECT status, COUNT(*) AS n FROM orders WHERE ${matches} GROUP BY status`)
    .all(search, client).map((r) => [String(r.status), Number(r.n)])) as Partial<Record<OrderStatus, number>>;
  const total = filter.status ? (counts[filter.status] ?? 0) : Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, filter.page ?? 1), pages);
  const rows = db.prepare(`SELECT * FROM orders WHERE ${matches} AND (?3 IS NULL OR status = ?3)
    ORDER BY id DESC LIMIT ?4 OFFSET ?5`).all(search, client, filter.status ?? null, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const items = db.prepare(`SELECT l.product_name, i.line_cost_cents, i.line_price_cents FROM order_lines l
    JOIN order_items i ON i.line_id = l.id WHERE l.order_id = ? ORDER BY i.id`);
  const orders = rows.map((o): OrderSummary => {
    const lines = items.all(o.id);
    return {
      reference: String(o.reference), createdAt: String(o.created_at), status: o.status as OrderStatus,
      products: [...new Set(lines.map((l) => String(l.product_name)))], name: String(o.name), company: String(o.company),
      totals: totalsOf(
        [...lines.map((l) => l.line_cost_cents as number | null), o.shipping_cost_cents as number | null],
        [...lines.map((l) => l.line_price_cents as number | null), o.shipping_price_cents as number | null],
      ),
    };
  });
  return { orders, counts, total, page, pages };
}

export function getOrder(reference: string): AdminOrder | null {
  const db = getDb();
  const o: Row | undefined = db.prepare("SELECT * FROM orders WHERE reference = ?").get(reference);
  if (!o) return null;
  const basis = getSettings().costBasis;
  const itemsOf = db.prepare(`SELECT i.*, v.regular_cents, v.account_cents, p.mode FROM order_items i
    LEFT JOIN variants v ON v.id = i.variant_id LEFT JOIN products p ON p.id = v.product_id WHERE i.line_id = ? ORDER BY i.id`);
  const lines = db.prepare("SELECT * FROM order_lines WHERE order_id = ? ORDER BY id").all(o.id as number).map((l): AdminOrderLine => ({
    id: l.id as number, productSlug: String(l.product_slug), productName: String(l.product_name), category: String(l.category),
    mode: String(l.mode), sourceUrl: String(l.source_url), turnaround: String(l.turnaround), colour: l.colour as string | null,
    notes: String(l.notes), designId: l.design_id as number | null, catalogueItemId: l.catalogue_item_id as number | null,
    designTitle: String(l.design_title), imageFile: l.image_file as string | null,
    items: itemsOf.all(l.id).map((i): AdminOrderItem => ({
      id: i.id as number, kind: i.kind as AdminOrderItem["kind"], options: JSON.parse(String(i.options)), quantity: i.quantity as number,
      unitCostCents: i.unit_cost_cents as number | null, unitPriceCents: i.unit_price_cents as number | null,
      lineCostCents: i.line_cost_cents as number | null, linePriceCents: i.line_price_cents as number | null,
      currentLineCostCents: i.mode !== l.mode ? null // quote item, or the product is now sold another way
        : effectiveCost({ regularCents: i.regular_cents as number, accountCents: i.account_cents as number | null }, basis)
          * (l.mode === "batch" ? 1 : (i.quantity as number)),
    })),
  }));
  const items = lines.flatMap((l) => l.items);
  const shippingCostCents = o.shipping_cost_cents as number | null;
  const shippingPriceCents = o.shipping_price_cents as number | null;
  return {
    id: o.id as number, reference: String(o.reference), createdAt: String(o.created_at), status: o.status as OrderStatus,
    clientId: o.client_id as number, name: String(o.name), email: String(o.email), phone: String(o.phone), company: String(o.company),
    addressLine: String(o.address_line), city: String(o.city), province: String(o.province), postalCode: String(o.postal_code),
    notes: String(o.notes), internalNotes: String(o.internal_notes), commissionBps: o.commission_bps as number,
    costBasis: String(o.cost_basis), shippingCostCents, shippingPriceCents,
    shippingSource: o.shipping_source as AdminOrder["shippingSource"], lines,
    events: db.prepare("SELECT at, text FROM order_events WHERE order_id = ? ORDER BY id DESC").all(o.id as number)
      .map((e) => ({ at: String(e.at), text: String(e.text) })),
    totals: totalsOf([...items.map((i) => i.lineCostCents), shippingCostCents], [...items.map((i) => i.linePriceCents), shippingPriceCents]),
  };
}

/** Runs a change on one order and records it in the order's activity list. */
function changeOrder(reference: string, change: (order: AdminOrder) => string | null) {
  const db = getDb();
  return transaction(db, () => {
    const order = getOrder(reference);
    if (!order) return false;
    const event = change(order);
    if (event) db.prepare("INSERT INTO order_events (order_id, at, text) VALUES (?, ?, ?)").run(order.id, new Date().toISOString(), event);
    return true;
  });
}

export function setOrderStatus(reference: string, status: OrderStatus): boolean {
  return changeOrder(reference, (order) => {
    if (order.status === status) return null;
    getDb().prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, order.id);
    return `Status changed from ${order.status} to ${status}`;
  });
}

export function setInternalNotes(reference: string, notes: string): boolean {
  return changeOrder(reference, (order) => {
    if (order.internalNotes === notes) return null;
    getDb().prepare("UPDATE orders SET internal_notes = ? WHERE id = ?").run(notes, order.id);
    return "Internal notes updated";
  });
}

const dollars = (cents: number | null) => (cents === null ? "not set" : `$${(cents / 100).toFixed(2)}`);
const isCost = (cents: number, min: number) => Number.isInteger(cents) && cents >= min && cents <= MAX_COST_CENTS;

/** Only for orders whose shipping was unknown when submitted. Uses the commission stored on the order. */
export function setShippingCost(reference: string, costCents: number): boolean {
  if (!isCost(costCents, 0)) return false;
  let allowed = false;
  changeOrder(reference, (order) => {
    if (order.shippingSource === "table") return null;
    allowed = true;
    if (order.shippingCostCents === costCents) return null;
    getDb().prepare("UPDATE orders SET shipping_cost_cents = ?, shipping_price_cents = ?, shipping_source = 'manual' WHERE id = ?")
      .run(costCents, withCommission(costCents, order.commissionBps), order.id);
    return `Shipping cost changed from ${dollars(order.shippingCostCents)} to ${dollars(costCents)}`;
  });
  return allowed;
}

/** Only for quote products. `costCents` is our cost for all the pieces. */
export function setQuotedItemCost(reference: string, itemId: number, costCents: number): boolean {
  if (!isCost(costCents, 1)) return false;
  let allowed = false;
  changeOrder(reference, (order) => {
    const line = order.lines.find((l) => l.items.some((i) => i.id === itemId));
    const item = line?.items.find((i) => i.id === itemId);
    if (line?.mode !== "quote" || item?.kind !== "item") return null;
    allowed = true;
    if (item.lineCostCents === costCents) return null;
    getDb().prepare("UPDATE order_items SET line_cost_cents = ?, line_price_cents = ? WHERE id = ?")
      .run(costCents, withCommission(costCents, order.commissionBps), itemId);
    return `${line.productName} cost changed from ${dollars(item.lineCostCents)} to ${dollars(costCents)}`;
  });
  return allowed;
}
