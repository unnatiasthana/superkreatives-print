import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminClient, listCatalogueItems, listLogos } from "@/lib/admin-clients";
import { listOrders } from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/admin-session";
import { listProducts } from "@/lib/catalog";
import { CATEGORIES } from "@/lib/contract";
import { ActionForm } from "../../_ui/action-form";
import { ArtworkList, ReviewDrafts, type ArtworkEntry } from "../../_ui/artwork-list";
import { ClientExtras, ClientFields } from "../../_ui/client-fields";
import { LoginLinkForm } from "../../_ui/client-forms";
import { capital, date, dateTime, money } from "../../_ui/format";
import { Shell } from "../../_ui/shell";
import { ReferenceLink } from "../../_ui/reference-link";
import { Uploader } from "../../_ui/uploader";
import { clientActiveAction, deleteLogoAction, updateClientAction } from "../../actions";
import s from "../../admin.module.css";

export const instant = false;

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const client = getAdminClient(Number((await params).id));
  if (!client) notFound();
  const items = listCatalogueItems(client.id);
  const logos = listLogos(client.id);
  const { orders, total } = listOrders({ clientId: client.id });
  const products = listProducts();
  const published = items.filter((i) => i.published).length;
  const owner = { clientId: String(client.id) };
  const hiddenId = <input type="hidden" name="clientId" value={client.id} />;

  // Every step has a real state; the first unfinished one is the current step.
  const steps = [["Upload designs", items.length > 0], ["Review and publish", published > 0], ["Send login link", client.linkUsable]] as const;
  const current = steps.findIndex(([, isDone]) => !isDone);

  const entries = items.map((i): ArtworkEntry => ({
    id: i.id, title: i.title, note: i.note, published: i.published, productSlug: i.productSlug, imageUrl: `/admin/image/${i.imageFile}`,
    subtitle: [i.productName, i.colour ? `${i.colour} only` : null].filter(Boolean).join(", "),
    warning: [
      i.alsoUsedBy.length ? `The same picture is in the catalogue of ${i.alsoUsedBy.join(", ")}. Check it belongs to this client.` : null,
      i.productHidden ? "This product is hidden, so the client cannot see this design." : null,
    ].filter(Boolean).join(" ") || undefined,
    edit: (
      <div className={s.fieldRow}>
        <label className={s.field}><span>Product</span>
          <select name="productSlug" defaultValue={i.productSlug}>
            {!products.some((p) => p.slug === i.productSlug) && <option value={i.productSlug}>{i.productName}</option>}
            {products.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select></label>
        <label className={s.field}><span>Colour (empty: the client can choose)</span>
          <input name="colour" defaultValue={i.colour ?? ""} list={`colours-${i.id}`} />
          <datalist id={`colours-${i.id}`}>{products.find((p) => p.slug === i.productSlug)?.colours.map((c) => <option key={c.name} value={c.name} />)}</datalist></label>
      </div>
    ),
  }));

  return (
    <Shell active="clients" title={client.name} sticky back={{ href: "/admin/clients", label: "All clients" }}
      chip={<span className={s.badges}><span className={s.chip}>{client.company}</span>
        {!client.active && <span className={s.badge} data-status="cancelled">Access off</span>}</span>}>
      <ol className={s.progress} aria-label="Progress">
        {steps.map(([label, isDone], index) => (
          <li key={label} data-state={isDone ? "done" : index === current ? "current" : "later"} aria-current={index === current ? "step" : undefined}>
            <span aria-hidden="true">{isDone ? "✓" : index + 1}</span><a href={`#step-${index + 1}`}>{label}</a>{isDone && <span className={s.hidden}> (done)</span>}
          </li>
        ))}
      </ol>
      <div className={s.columns}>
        <div className={s.stack}>
          <section className={s.card} id="step-1">
            <h2>Upload designs</h2>
            {client.brandReference && <p className={s.hint}>Website or social: <ReferenceLink value={client.brandReference} /></p>}
            {client.interests.length > 0 && <p className={s.hint}>They asked for: {client.interests.map((id) => CATEGORIES.find(([key]) => key === id)?.[1]).join(", ")}</p>}
            <Uploader target="catalogue" clientId={client.id} products={products.map((p) => ({
              slug: p.slug, name: p.name, category: p.category, colours: p.colours.map((c) => c.name), requested: client.interests.includes(p.category),
            }))} />
          </section>
          <section className={s.card} id="step-2">
            <h2>Personalised catalogue</h2>
            <p className={s.hint}>{published === 0
              ? "The client sees a message that you are preparing their catalogue."
              : `The client sees ${published} published ${published === 1 ? "design" : "designs"} and can order straight away. Drafts stay hidden.`}</p>
            <ReviewDrafts items={entries} owner={owner} submit={`Publish to ${client.company || client.name}`} />
            <ArtworkList items={entries} owner={owner} target="catalogue" hideLabel="Hide from client" noteLabel="Note for the client" />
          </section>
          <section className={s.card}>
            <h2>Orders ({total})</h2>
            {orders.length === 0 ? <p className={s.hint}>No orders yet.</p> : (
              <div className={s.tableWrap}><table className={s.table}>
                <thead><tr><th>Order</th><th>Status</th><th className={s.num}>Customer total</th></tr></thead>
                <tbody>{orders.map((o) => (
                  <tr key={o.reference}>
                    <td><Link prefetch={false} className={s.strongLink} href={`/admin/orders/${o.reference}`}>{o.reference}</Link><br /><small>{date(o.createdAt)}</small></td>
                    <td><span className={s.badge} data-status={o.status}>{capital(o.status)}</span></td>
                    <td className={s.num}>{money(o.totals.customerCents)}{!o.totals.complete && <span className={s.warnText}>Costs missing</span>}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            {total > orders.length && <p className={s.hint}>Showing the latest {orders.length}. Search on the Orders page for older ones.</p>}
          </section>
        </div>
        <div className={s.stack}>
          <section className={s.card} id="step-3">
            <h2>Login link</h2>
            <p className={s.hint}>{!client.active ? "Access is off, so this client cannot sign in."
              : client.linkUsable ? `A link works until ${date(client.linkExpiresAt!)}. It cannot be shown again. If it is lost, replace it.`
              : client.linkExpiresAt ? `The last link expired on ${date(client.linkExpiresAt)}.` : "No link has been created yet."}
              {" "}Send the link yourself. This dashboard does not send it.</p>
            {client.active && <LoginLinkForm clientId={client.id} name={client.name} hasLink={client.linkExpiresAt !== null} published={published} />}
            <p className={s.hint}>Last signed in: {client.lastSignInAt ? dateTime(client.lastSignInAt) : "never"}</p>
            <ActionForm key={String(client.active)} action={clientActiveAction} quiet submit={client.active ? "Turn off access" : "Turn on access"} className={s.inlineForm}
              confirm={client.active ? "Turn off access? This client is signed out at once and their link stops working." : undefined}>
              {hiddenId}<input type="hidden" name="active" value={client.active ? "no" : "yes"} />
            </ActionForm>
          </section>
          {logos.length > 0 && (
            <section className={s.card}>
              <h2>Logo files</h2>
              {logos.map((logo) => (
                <form key={logo.id} action={deleteLogoAction} className={s.logoRow}>
                  {hiddenId}<input type="hidden" name="logoId" value={logo.id} />
                  <a href={`/admin/image/${logo.imageFile}`} target="_blank" className={s.lineThumb} style={{ backgroundImage: `url(/admin/image/${logo.imageFile})` }} aria-label={`Open ${logo.title}`} />
                  <span>{logo.title}</span><button className={s.buttonQuiet}>Delete<span className={s.hidden}> {logo.title}</span></button>
                </form>
              ))}
            </section>
          )}
          <section className={s.card}>
            <h2>Details</h2>
            <ActionForm action={updateClientAction} submit="Save details" className={s.stack}>{hiddenId}<ClientFields client={client} /><ClientExtras client={client} /></ActionForm>
          </section>
        </div>
      </div>
    </Shell>
  );
}
