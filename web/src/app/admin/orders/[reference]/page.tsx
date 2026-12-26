import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrder, ORDER_STATUSES } from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/admin-session";
import { fulfilment } from "@/lib/fulfilment";
import { centsToInput } from "@/lib/pricing";
import { ActionForm } from "../../_ui/action-form";
import { capital, dateTime, money, percent } from "../../_ui/format";
import { Shell } from "../../_ui/shell";
import { itemCostAction, notesAction, shippingCostAction, statusAction } from "../../actions";
import s from "../../admin.module.css";

export const instant = false;

export default async function OrderPage({ params }: { params: Promise<{ reference: string }> }) {
  await requireAdmin();
  const order = getOrder((await params).reference);
  if (!order) notFound();
  const plan = fulfilment.prepare(order);
  const { totals } = order;
  const items = order.lines.flatMap((l) => l.items);
  const costMoved = items.some((i) => i.currentLineCostCents !== null && i.currentLineCostCents !== i.lineCostCents);
  const optionText = (options: string[]) => options.join(" / ") || "See customer notes";

  return (
    <Shell active="orders" title={order.reference} back={{ href: "/admin", label: "All orders" }}
      chip={<span className={s.badge} data-status={order.status}>{capital(order.status)}</span>}>
      <div className={s.columns}>
        <div className={s.stack}>
          <section className={s.card}>
            <h2>What to order by hand</h2>
            <p className={s.notice}>This order has not been sent to the supplier, and version 1 never sends it. Once the design is approved, place it yourself.</p>
            {order.lines.map((line, index) => {
              const { supplierUrl, items: toOrder } = plan.lines[index];
              const image = line.imageFile ? `/admin/image/${line.imageFile}` : `/designs/${line.category}/b.webp`;
              return (
                <article key={line.id} className={s.orderLine}>
                  <a href={image} target="_blank" className={s.lineThumb} style={{ backgroundImage: `url(${image})` }} aria-label={`Open design image, ${line.designTitle}`} />
                  <div className={s.stack}>
                    <h3>{index + 1}. {line.productName}</h3>
                    <dl className={s.facts}>
                      <dt>Design</dt><dd>{line.designTitle} ({line.catalogueItemId ? "personalised" : "generic"})</dd>
                      {line.colour && <><dt>Colour</dt><dd>{line.colour}</dd></>}
                      <dt>Production time</dt><dd>{line.turnaround}</dd>
                      {line.notes && <><dt>Line notes</dt><dd className={s.preserve}>{line.notes}</dd></>}
                    </dl>
                    <div className={s.tableWrap}>
                      <table className={s.table}>
                        <thead><tr><th>Option</th><th className={s.num}>Quantity to order</th><th className={s.num}>Expected cost</th></tr></thead>
                        <tbody>{toOrder.map((i, n) => (
                          <tr key={n}><td>{optionText(i.options)}</td><td className={s.num}>{i.quantity}</td><td className={s.num}>{money(i.expectedCostCents)}</td></tr>
                        ))}</tbody>
                      </table>
                    </div>
                    {supplierUrl ? <a className={s.button} href={supplierUrl} target="_blank" rel="noreferrer">Open on supplier site ↗</a>
                      : <p className={s.hint}>No supplier link is saved for this product.</p>}
                  </div>
                </article>
              );
            })}
            <h3>Ship everything to</h3>
            <p>{plan.shipTo.map((line, i) => <span key={i} className={s.line}>{line}</span>)}</p>
            {costMoved && (
              <p className={s.warning}>Our saved cost has changed since this order was placed. At today&apos;s prices the items with a known price cost{" "}
                {money(items.reduce((sum, i) => sum + (i.currentLineCostCents ?? 0), 0))}. The customer&apos;s price stays the same.</p>
            )}
          </section>

          <section className={s.card}>
            <h2>Money</h2>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th></th><th className={s.num}>Our cost</th><th className={s.num}>Commission</th><th className={s.num}>Customer pays</th></tr></thead>
                <tbody>
                  {order.lines.flatMap((l) => l.items.map((i) => (
                    <MoneyRow key={i.id} label={`${[l.productName, ...i.options].join(", ")} × ${i.quantity}`} cost={i.lineCostCents} price={i.linePriceCents} />
                  )))}
                  <MoneyRow label={`Shipping to ${order.province}`} cost={order.shippingCostCents} price={order.shippingPriceCents} />
                </tbody>
                <tfoot><tr><th>{totals.complete ? "Total" : "Total so far"}</th><td className={s.num}>{money(totals.costCents)}</td>
                  <td className={s.num}>{money(totals.commissionCents)}</td><td className={s.num}>{money(totals.customerCents)}</td></tr></tfoot>
              </table>
            </div>
            <p className={s.hint}>Uses {percent(order.commissionBps)} commission and the {order.costBasis} cost, as saved when the order was placed. Taxes are not included.</p>
            {order.lines.filter((l) => l.mode === "quote").flatMap((l) => l.items.map((i) => (
              <ActionForm key={i.id} action={itemCostAction} submit="Save item cost" className={s.inlineForm}>
                <input type="hidden" name="reference" value={order.reference} />
                <input type="hidden" name="itemId" value={i.id} />
                <label className={s.field}><span>{l.productName}: our cost for all {i.quantity} pieces, before commission ($)</span>
                  <input name="cost" inputMode="decimal" required defaultValue={centsToInput(i.lineCostCents)} /></label>
              </ActionForm>
            )))}
            {order.shippingSource !== "table" && (
              <ActionForm action={shippingCostAction} submit="Save shipping cost" className={s.inlineForm}>
                <input type="hidden" name="reference" value={order.reference} />
                <label className={s.field}><span>Our shipping cost, before commission ($)</span>
                  <input name="cost" inputMode="decimal" required defaultValue={centsToInput(order.shippingCostCents)} /></label>
              </ActionForm>
            )}
          </section>
        </div>

        <div className={s.stack}>
          <section className={s.card}>
            <h2>Status</h2>
            <ActionForm action={statusAction} submit="Save status">
              <input type="hidden" name="reference" value={order.reference} />
              <label className={s.field}><span>Where this order is now</span>
                <select name="status" defaultValue={order.status} key={order.status}>
                  {ORDER_STATUSES.map((value) => <option key={value} value={value}>{capital(value)}</option>)}
                </select></label>
            </ActionForm>
          </section>
          <section className={s.card}>
            <h2>Customer</h2>
            <dl className={s.facts}>
              <dt>Name</dt><dd>{order.name}</dd>
              {order.company && <><dt>Company</dt><dd>{order.company}</dd></>}
              <dt>Email</dt><dd><a href={`mailto:${encodeURIComponent(order.email)}`}>{order.email}</a></dd>
              <dt>Phone</dt><dd>{order.phone}</dd>
              <dt>Account</dt><dd><Link prefetch={false} href={`/admin/clients/${order.clientId}`}>Open client</Link></dd>
              <dt>Requested</dt><dd>{dateTime(order.createdAt)}</dd>
            </dl>
            <h3>Customer notes</h3>
            <p className={s.preserve}>{order.notes || "None"}</p>
          </section>
          <section className={s.card}>
            <h2>Internal notes</h2>
            <ActionForm action={notesAction} submit="Save notes">
              <input type="hidden" name="reference" value={order.reference} />
              <label className={s.field}><span>Only you can see these</span>
                <textarea name="internalNotes" rows={5} maxLength={10000} defaultValue={order.internalNotes} /></label>
            </ActionForm>
          </section>
          <section className={s.card}>
            <h2>Activity</h2>
            <ul className={s.activity}>{order.events.map((e, i) => <li key={i}>{e.text}<small>{dateTime(e.at)}</small></li>)}</ul>
          </section>
        </div>
      </div>
    </Shell>
  );
}

function MoneyRow({ label, cost, price }: { label: string; cost: number | null; price: number | null }) {
  return (
    <tr><td>{label}</td><td className={s.num}>{money(cost)}</td>
      <td className={s.num}>{money(cost === null || price === null ? null : price - cost)}</td><td className={s.num}>{money(price)}</td></tr>
  );
}
