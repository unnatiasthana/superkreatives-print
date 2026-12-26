import "server-only";
import type { AdminOrder } from "./admin-orders";

/**
 * The seam for phase 2. A supplier integration implements this interface and replaces `fulfilment` below;
 * order, pricing and dashboard code only talk to the interface.
 */
export type FulfilmentLine = {
  supplierUrl: string; productName: string; colour: string | null; design: string; notes: string;
  items: { options: string[]; quantity: number; expectedCostCents: number | null }[];
};
export type FulfilmentPlan = {
  /** manual: a person places the order. */
  method: "manual";
  lines: FulfilmentLine[]; shipTo: string[];
};
export interface Fulfilment {
  prepare(order: AdminOrder): FulfilmentPlan;
}

/** v1: describes what to order by hand. It contacts nobody. */
export const manualFulfilment: Fulfilment = {
  prepare: (order) => ({
    method: "manual",
    lines: order.lines.map((l) => ({
      supplierUrl: l.sourceUrl, productName: l.productName, colour: l.colour, design: l.designTitle, notes: l.notes,
      items: l.items.map((i) => ({ options: i.options, quantity: i.quantity, expectedCostCents: i.lineCostCents })),
    })),
    shipTo: [order.name, order.company, order.addressLine, `${order.city}, ${order.province} ${order.postalCode}`, order.phone].filter(Boolean),
  }),
};

export const fulfilment: Fulfilment = manualFulfilment;
