import "server-only";

/** Commission is stored in basis points (4000 = 40%) so all money maths stays on integers. */
export const DEFAULT_COMMISSION_BPS = 4000;
export const MAX_COST_CENTS = 10_000_000;

export type CostBasis = "account" | "regular";
export type Costs = { regularCents: number; accountCents: number | null };

/** What the customer pays for something that costs us `costCents`. */
export function withCommission(costCents: number, commissionBps: number): number {
  return Math.round((costCents * (10_000 + commissionBps)) / 10_000);
}

/** Our cost: the discounted account price when chosen and known, otherwise the regular price. */
export function effectiveCost(costs: Costs, basis: CostBasis): number {
  return basis === "account" && costs.accountCents !== null ? costs.accountCents : costs.regularCents;
}

export type PriceWarning = "missing-account" | "no-discount" | "loss-at-regular";

/**
 * missing-account: the account price is empty, so the regular price is used.
 * no-discount: the account price is not below regular, so the discount may have ended.
 * loss-at-regular: if the discount ends, we would sell below what we pay.
 */
export function priceWarnings(costs: Costs, basis: CostBasis, commissionBps: number): PriceWarning[] {
  if (costs.accountCents === null) return ["missing-account"];
  if (costs.accountCents >= costs.regularCents) return ["no-discount"];
  const price = withCommission(effectiveCost(costs, basis), commissionBps);
  return price < costs.regularCents ? ["loss-at-regular"] : [];
}

export type LineAmounts = { lineCostCents: number; linePriceCents: number };

/** The rounded unit price is multiplied, so the line always equals the displayed price x units. */
export function lineAmounts(unitCostCents: number, units: number, commissionBps: number): LineAmounts {
  return { lineCostCents: unitCostCents * units, linePriceCents: withCommission(unitCostCents, commissionBps) * units };
}

/** Adds amounts; unknown if any part is unknown. */
export function sumKnown(values: (number | null)[]): number | null {
  let total = 0;
  for (const value of values) {
    if (value === null) return null;
    total += value;
  }
  return total;
}

export function isStale(checkedAt: string, staleAfterDays: number, now = new Date()): boolean {
  return now.getTime() - Date.parse(checkedAt) > staleAfterDays * 86_400_000;
}

/** Reads "13.50", "$1,234.50" or "1234". Returns null for anything else, including "13,50". */
export function parseDollars(text: string): number | null {
  const clean = text.trim().replace(/^\$\s*/, "");
  if (!/^(\d{1,9}|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.replaceAll(",", "").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export const centsToInput = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
