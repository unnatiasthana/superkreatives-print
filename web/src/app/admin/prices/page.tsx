import Link from "next/link";
import { CATEGORIES } from "@/lib/contract";
import { listAdminProducts, type AdminProduct } from "@/lib/admin-prices";
import { requireAdmin } from "@/lib/admin-session";
import { getSettings } from "@/lib/settings";
import { date, first, link, money, percent, type Query } from "../_ui/format";
import { Icon, Shell } from "../_ui/shell";
import s from "../admin.module.css";

export const instant = false;

const isStaleProduct = (p: AdminProduct) => p.variants.some((v) => v.stale);
const hasAlert = (p: AdminProduct) => p.variants.some((v) => v.warnings.length > 0);
const VIEWS = [["", "All", () => true], ["stale", "Needs checking", isStaleProduct], ["alerts", "Price alerts", hasAlert]] as const;

export default async function PricesPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const search = first(query.q).trim().slice(0, 100);
  const view = first(query.view);
  const chosen = [query.category ?? []].flat();
  const settings = getSettings();
  const products = listAdminProducts(settings);
  const matching = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()) && (chosen.length === 0 || chosen.includes(p.category)));
  const shown = matching.filter(VIEWS.find(([key]) => key === view)?.[2] ?? (() => true));
  const variants = products.flatMap((p) => p.variants);
  const oldest = variants.map((v) => v.checkedAt).sort()[0];
  const stale = products.filter(isStaleProduct).length;
  const count = (warning: string) => variants.filter((v) => v.warnings.some((w) => w === warning)).length;
  const missing = count("missing-account");
  const ended = count("no-discount");
  const atRisk = count("loss-at-regular");

  return (
    <Shell active="prices" title="Prices"
      chip={oldest && <span className={s.chip}><Icon name="calendar" />Oldest price check: {date(oldest)}</span>}>
      {stale > 0 && <p className={s.warning}>{stale} {stale === 1 ? "product has" : "products have"} prices not checked in the last{" "}
        {settings.staleAfterDays} days. Compare them with the supplier site.</p>}
      {missing > 0 && <p className={s.warning}>{missing} {missing === 1 ? "item has" : "items have"} no account cost, so the regular cost is used.</p>}
      {ended > 0 && <p className={s.warning}>{ended} {ended === 1 ? "item has" : "items have"} an account cost that is not below the regular cost. The discount may have ended.</p>}
      {atRisk > 0 && <p className={s.warning}>{atRisk} {atRisk === 1 ? "item" : "items"} would sell below cost if your account discount ended. Check these first.</p>}
      <div className={s.withFilters}>
        <form id="filters" className={`${s.card} ${s.filters}`}>
          <h2>Filters</h2>
          {view && <input type="hidden" name="view" value={view} />}
          <fieldset>
            <legend>Type</legend>
            {CATEGORIES.map(([id, label]) => (
              <label key={id} className={s.check}>
                <input type="checkbox" name="category" value={id} defaultChecked={chosen.includes(id)} />
                {label} <small>({products.filter((p) => p.category === id).length})</small>
              </label>
            ))}
          </fieldset>
          <button className={s.button}>Apply filters</button>
          <Link prefetch={false} href="/admin/prices" className={s.buttonQuiet}>Clear</Link>
        </form>
        <section className={s.card}>
          <div className={s.toolbar}>
            <nav className={s.tabs} aria-label="Price view">
              {VIEWS.map(([key, label, test]) => (
                <Link prefetch={false} key={key} href={link("/admin/prices", { view: key, q: search, category: chosen })}
                  aria-current={view === key ? "page" : undefined}>{label} ({matching.filter(test).length})</Link>
              ))}
            </nav>
            <div className={s.search}><Icon name="search" />
              <input form="filters" type="search" name="q" defaultValue={search} placeholder="Search product" aria-label="Search products" /></div>
            <Link prefetch={false} href="/admin/prices/history" className={s.buttonQuiet}>History</Link>
            <Link prefetch={false} href="/admin/prices/bulk" className={s.button}>Update many</Link>
          </div>
          {shown.length === 0 && <p className={s.empty}>No products match.</p>}
          <div className={s.grid}>{shown.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
          <p className={s.hint}>Customer prices are the {settings.costBasis} cost plus {percent(settings.commissionBps)}. Change this in{" "}
            <Link prefetch={false} href="/admin/settings">Settings</Link>.</p>
        </section>
      </div>
    </Shell>
  );
}

function ProductCard({ product: p }: { product: AdminProduct }) {
  const prices = p.variants.filter((v) => v.kind === "item").map((v) => v.priceCents);
  const checked = p.variants.map((v) => v.checkedAt).sort()[0];
  const body = (
    <>
      <span className={s.thumb} style={{ backgroundImage: `url(/designs/${p.category}/b.webp)` }} />
      <strong>{p.name}</strong>
      {prices.length ? (
        <>
          <span>From {money(Math.min(...prices))}</span>
          <small>{p.variants.length} {p.variants.length === 1 ? "price" : "prices"}, checked {date(checked)}</small>
          <span className={s.badges}>
            {isStaleProduct(p) && <span className={s.badgeWarn}>Needs checking</span>}
            {hasAlert(p) && <span className={s.badgeWarn}>Price alert</span>}
          </span>
        </>
      ) : <small>Priced per order. Enter the cost on each order.</small>}
    </>
  );
  return prices.length
    ? <Link prefetch={false} href={`/admin/prices/${p.slug}`} className={s.product}>{body}</Link>
    : <div className={s.product}>{body}</div>;
}
