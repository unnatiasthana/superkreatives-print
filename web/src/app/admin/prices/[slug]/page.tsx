import Link from "next/link";
import { notFound } from "next/navigation";
import { listAdminProducts } from "@/lib/admin-prices";
import { requireAdmin } from "@/lib/admin-session";
import { centsToInput, type PriceWarning } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { ActionForm } from "../../_ui/action-form";
import { date, money, percent } from "../../_ui/format";
import { Icon, Shell } from "../../_ui/shell";
import { markCheckedAction, pricesAction } from "../../actions";
import s from "../../admin.module.css";

export const instant = false;

const WARNINGS: Record<PriceWarning, string> = {
  "missing-account": "No account cost. Using regular.",
  "no-discount": "Account cost is not below regular. The discount may have ended.",
  "loss-at-regular": "You would lose money if the discount ended.",
};

export default async function ProductPricesPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const settings = getSettings();
  const product = listAdminProducts(settings).find((p) => p.slug === slug);
  if (!product || product.variants.length === 0) notFound();
  const batch = product.mode === "batch";
  const oldest = product.variants.map((v) => v.checkedAt).sort()[0];
  const stale = product.variants.some((v) => v.stale);

  return (
    <Shell active="prices" title={product.name} back={{ href: "/admin/prices", label: "All prices" }}
      chip={<span className={s.chip}><Icon name="calendar" />Oldest price check: {date(oldest)}</span>}>
      {stale && <p className={s.warning}>Some prices here have not been checked in the last {settings.staleAfterDays} days.</p>}
      <section className={s.card}>
        <div className={s.toolbar}>
          {product.sourceUrl && <a className={s.buttonQuiet} href={product.sourceUrl} target="_blank" rel="noreferrer">Open on supplier site ↗</a>}
          <Link prefetch={false} className={s.buttonQuiet} href={`/admin/products/${product.slug}`}>Edit product</Link>
          <Link prefetch={false} className={s.buttonQuiet} href={`/admin/prices/history?product=${product.slug}`}>History</Link>
          <ActionForm action={markCheckedAction} submit="Mark all as checked" quiet>
            <input type="hidden" name="slug" value={product.slug} />
          </ActionForm>
        </div>
        <ActionForm action={pricesAction} submit="Save prices">
          <input type="hidden" name="slug" value={product.slug} />
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr>
                {product.optionLabels.map((label) => <th key={label}>{label}</th>)}
                {batch && <th className={s.num}>Pieces</th>}
                <th>Regular cost ($)</th><th>Account cost ($)</th><th className={s.num}>Customer price</th><th>Last checked</th>
              </tr></thead>
              <tbody>
                {product.variants.map((v) => {
                  const name = [...v.options, ...(batch ? [`${v.qty} pieces`] : [])].join(" ");
                  return (
                    <tr key={v.id}>
                      {v.kind === "setup" ? <td colSpan={product.optionLabels.length + (batch ? 1 : 0)}>{v.options[0]}<br /><small>Once per cart line</small></td> : (
                        <>
                          {product.optionLabels.map((label, i) => <td key={label}>{v.options[i]}</td>)}
                          {batch && <td className={s.num}>{v.qty}</td>}
                        </>
                      )}
                      <td>
                        <input type="hidden" name={`was-regular-${v.id}`} value={v.regularCents} />
                        <input className={s.moneyInput} name={`regular-${v.id}`} inputMode="decimal" required
                          defaultValue={centsToInput(v.regularCents)} aria-label={`Regular cost, ${name}`} />
                      </td>
                      <td>
                        <input type="hidden" name={`was-account-${v.id}`} value={v.accountCents ?? ""} />
                        <input className={s.moneyInput} name={`account-${v.id}`} inputMode="decimal"
                          defaultValue={centsToInput(v.accountCents)} aria-label={`Account cost, ${name}`} />
                      </td>
                      <td className={s.num}><strong>{money(v.priceCents)}</strong>
                        {v.warnings.map((w) => <span key={w} className={s.warnText}>{WARNINGS[w]}</span>)}</td>
                      <td>{date(v.checkedAt)}{v.stale && <span className={s.warnText}>Needs checking</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={s.hint}>Customer price is the {settings.costBasis} cost plus {percent(settings.commissionBps)}, {batch ? "for the whole batch" : "per piece"}.
            {" "}Leave the account cost empty if you have no discount. Existing orders never change.</p>
        </ActionForm>
      </section>
    </Shell>
  );
}
