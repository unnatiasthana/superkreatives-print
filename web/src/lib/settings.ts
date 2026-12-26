import "server-only";
import { PROVINCES } from "./contract";
import { getDb, transaction } from "./db";
import type { CostBasis } from "./pricing";

export type Settings = { commissionBps: number; costBasis: CostBasis; staleAfterDays: number };
export type ShippingCosts = Record<string, number | null>;

export function getSettings(): Settings {
  const rows = getDb().prepare("SELECT key, value FROM settings WHERE key <> 'sessionSecret'").all();
  const values = Object.fromEntries(rows.map((r) => [r.key, String(r.value)]));
  return {
    commissionBps: Number(values.commissionBps),
    costBasis: values.costBasis === "regular" ? "regular" : "account",
    staleAfterDays: Number(values.staleAfterDays),
  };
}

export function getShippingCosts(): ShippingCosts {
  const saved = new Map(getDb().prepare("SELECT province, cost_cents FROM shipping_costs").all()
    .map((r) => [String(r.province), Number(r.cost_cents)]));
  return Object.fromEntries(PROVINCES.map((p) => [p, saved.get(p) ?? null]));
}

export function saveSettings(settings: Settings, shipping: ShippingCosts) {
  const db = getDb();
  transaction(db, () => {
    const update = db.prepare("UPDATE settings SET value = ? WHERE key = ?");
    update.run(String(settings.commissionBps), "commissionBps");
    update.run(settings.costBasis, "costBasis");
    update.run(String(settings.staleAfterDays), "staleAfterDays");
    db.exec("DELETE FROM shipping_costs");
    const insert = db.prepare("INSERT INTO shipping_costs (province, cost_cents) VALUES (?, ?)");
    for (const province of PROVINCES) {
      const cost = shipping[province];
      if (cost !== null && cost !== undefined) insert.run(province, cost);
    }
  });
}
