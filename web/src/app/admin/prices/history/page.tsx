import Link from "next/link";
import { listHistory, variantLabel } from "@/lib/admin-prices";
import { requireAdmin } from "@/lib/admin-session";
import { dateTime, first, money, type Query } from "../../_ui/format";
import { Shell } from "../../_ui/shell";
import s from "../../admin.module.css";

export const instant = false;
const LIMIT = 300;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const product = first((await searchParams).product) || null;
  const entries = listHistory(product, LIMIT);
  return (
    <Shell active="prices" title="Price history"
      back={product ? { href: `/admin/prices/${encodeURIComponent(product)}`, label: "Back to product" } : { href: "/admin/prices", label: "All prices" }}>
      <section className={s.card}>
        {product && <p><Link prefetch={false} href="/admin/prices/history">Show history for all products</Link></p>}
        {entries.length === 0 ? <p className={s.empty}>No cost has been changed yet.</p> : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>When</th><th>Item</th><th className={s.num}>Regular cost</th><th className={s.num}>Account cost</th><th>How</th></tr></thead>
              <tbody>{entries.map((e) => (
                <tr key={e.id}>
                  <td>{dateTime(e.changedAt)}</td>
                  <td><strong>{e.productName}</strong><br />{variantLabel(e.options, e.qty, e.mode)}</td>
                  <Change from={e.from.regularCents} to={e.to.regularCents} />
                  <Change from={e.from.accountCents} to={e.to.accountCents} />
                  <td>{e.source === "bulk" ? "Update many" : "Edited"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {entries.length === LIMIT && <p className={s.hint}>Showing the latest {LIMIT} changes.</p>}
      </section>
    </Shell>
  );
}

function Change({ from, to }: { from: number | null; to: number | null }) {
  if (from === to) return <td className={s.num}>{money(to, "None")}</td>;
  return <td className={s.num}><del>{money(from, "None")}</del> <strong>{money(to, "None")}</strong></td>;
}
