import Link from "next/link";
import { isOrderStatus, listOrders, ORDER_STATUSES } from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/admin-session";
import { capital, date, first, link, money, type Query } from "./_ui/format";
import { Icon, Shell } from "./_ui/shell";
import s from "./admin.module.css";

export const instant = false;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const search = first(query.q).trim().slice(0, 100);
  const statusText = first(query.status);
  const status = isOrderStatus(statusText) ? statusText : undefined;
  const { orders, counts, total, page, pages } = listOrders({ status, search, page: parseInt(first(query.page), 10) || 1 });
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const pageLink = (n: number) => link("/admin", { q: search, status: status ?? "", page: String(n) });

  return (
    <Shell active="orders" title="Orders">
      <p className={s.notice}>Orders are saved here only. Nothing is sent to the supplier, so you place each approved order by hand.</p>
      <section className={s.card}>
        <div className={s.toolbar}>
          <nav className={s.tabs} aria-label="Order status">
            <Link prefetch={false} href={link("/admin", { q: search })} aria-current={!status ? "page" : undefined}>All ({all})</Link>
            {ORDER_STATUSES.map((value) => (
              <Link prefetch={false} key={value} href={link("/admin", { q: search, status: value })} aria-current={status === value ? "page" : undefined}>
                {capital(value)} ({counts[value] ?? 0})
              </Link>
            ))}
          </nav>
          <form className={s.search} role="search">
            {status && <input type="hidden" name="status" value={status} />}
            <Icon name="search" />
            <input type="search" name="q" defaultValue={search} placeholder="Name, company or reference" aria-label="Search orders" />
          </form>
        </div>
        {orders.length === 0 ? (
          <p className={s.empty}>{search || status ? "No orders match." : "No orders yet. New requests from clients will appear here."}</p>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>Order</th><th>Customer</th><th>Products</th><th>Status</th><th className={s.num}>Our cost</th>
                <th className={s.num}>Commission</th><th className={s.num}>Customer total</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.reference}>
                    <td><Link prefetch={false} href={`/admin/orders/${o.reference}`} className={s.strongLink}>{o.reference}</Link><br />
                      <small>{date(o.createdAt)}</small></td>
                    <td>{o.name}<br /><small>{o.company}</small></td>
                    <td>{o.products.map((name) => <span key={name} className={s.line}>{name}</span>)}</td>
                    <td><span className={s.badge} data-status={o.status}>{capital(o.status)}</span></td>
                    <td className={s.num}>{money(o.totals.costCents)}</td>
                    <td className={s.num}>{money(o.totals.commissionCents)}</td>
                    <td className={s.num}><strong>{money(o.totals.customerCents)}</strong>
                      {!o.totals.complete && <span className={s.warnText}>Costs missing</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav className={s.pager} aria-label="Pages">
            {page > 1 && <Link prefetch={false} href={pageLink(page - 1)}>← Newer</Link>}
            <span>Page {page} of {pages} ({total} orders)</span>
            {page < pages && <Link prefetch={false} href={pageLink(page + 1)}>Older →</Link>}
          </nav>
        )}
      </section>
    </Shell>
  );
}
