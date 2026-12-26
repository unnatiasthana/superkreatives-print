import Link from "next/link";
import { CATEGORIES } from "@/lib/contract";
import { listProductSummaries } from "@/lib/admin-products";
import { requireAdmin } from "@/lib/admin-session";
import { first, link, money, type Query } from "../_ui/format";
import { Icon, Shell } from "../_ui/shell";
import s from "../admin.module.css";

export const instant = false;

const VIEWS = [["", "All"], ["shown", "In the shop"], ["hidden", "Hidden"]] as const;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const search = first(query.q).trim().slice(0, 100);
  const view = first(query.view);
  const found = listProductSummaries().filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  const inView = (key: string) => found.filter((p) => !key || p.hidden === (key === "hidden"));
  const shown = inView(view);
  return (
    <Shell active="products" title="Products">
      <section className={s.card}>
        <div className={s.toolbar}>
          <nav className={s.tabs} aria-label="Product view">{VIEWS.map(([key, label]) => (
            <Link prefetch={false} key={key} href={link("/admin/products", { view: key, q: search })} aria-current={view === key ? "page" : undefined}>{label} ({inView(key).length})</Link>
          ))}</nav>
          <form className={s.search} role="search">
            {view && <input type="hidden" name="view" value={view} />}
            <Icon name="search" /><input type="search" name="q" defaultValue={search} placeholder="Search product" aria-label="Search products" />
          </form>
          <Link prefetch={false} href="/admin/products/new" className={s.button}>+ New product</Link>
        </div>
        {shown.length === 0 && <p className={s.empty}>No products match.</p>}
        <div className={s.grid}>{shown.map((p) => (
          <Link prefetch={false} key={p.slug} href={`/admin/products/${p.slug}`} className={s.product}>
            <span className={s.thumb} style={{ backgroundImage: `url(${p.imageUrl})` }} />
            <strong>{p.name}</strong>
            <span>{p.fromCents === null ? "By quote" : `From ${money(p.fromCents)}`}</span>
            <small>{CATEGORIES.find(([id]) => id === p.category)?.[1]}, {p.designs} published {p.designs === 1 ? "design" : "designs"}</small>
            {p.hidden && <span className={s.badges}><span className={s.badge} data-status="cancelled">Hidden</span></span>}
          </Link>
        ))}</div>
      </section>
    </Shell>
  );
}
