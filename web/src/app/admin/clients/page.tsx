import Link from "next/link";
import { ReferenceLink } from "../_ui/reference-link";
import { listClients, listNewLeads, type ClientSummary } from "@/lib/admin-clients";
import { requireAdmin } from "@/lib/admin-session";
import { CATEGORIES } from "@/lib/contract";
import { convertLeadAction, leadHandledAction } from "../actions";
import { capital, date, first, link, type Query } from "../_ui/format";
import { Icon, Shell } from "../_ui/shell";
import s from "../admin.module.css";

export const instant = false;

const STATUSES = ["not started", "in progress", "ready"] as const;

const nextStep = (c: ClientSummary) => !c.active ? "Access is off"
  : c.published + c.drafts === 0 ? "Upload designs"
  : c.published === 0 ? "Review and publish"
  : !c.linkUsable ? "Send login link"
  : c.drafts ? "Publish new drafts" : "Nothing to do";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const search = first(query.q).trim().slice(0, 100);
  const status = STATUSES.find((value) => value === first(query.status));
  const found = listClients(search);
  const leads = listNewLeads();
  const clients = status ? found.filter((c) => c.status === status) : found;
  return (
    <Shell active="clients" title="Clients">
      {leads.length > 0 && (
        <section className={s.card}>
          <h2>New leads ({leads.length})</h2>
          <p className={s.hint}>Sent from the form on your site. Creating a client does not send them a login link.</p>
          <div className={s.leads}>{leads.map((lead) => (
            <article key={lead.id} className={s.lead}>
              <div><h3>{lead.name}</h3><small>{lead.company}, {date(lead.createdAt)}</small></div>
              <a href={`mailto:${encodeURIComponent(lead.email)}`}>{lead.email}</a>
              <p>Wants: {lead.interests.map((id) => CATEGORIES.find(([key]) => key === id)?.[1]).filter(Boolean).join(", ") || "not said"}</p>
              <p>Website or social: {lead.brandReference ? <ReferenceLink value={lead.brandReference} /> : "not given"}</p>
              {lead.existing && <p className={s.warning}>This email belongs to a client: <Link prefetch={false} href={`/admin/clients/${lead.existing.id}`}>{lead.existing.name}</Link></p>}
              <div className={s.commands}>
                {!lead.existing && <form action={convertLeadAction}><input type="hidden" name="leadId" value={lead.id} /><button className={s.button}>Create client</button></form>}
                <form action={leadHandledAction}><input type="hidden" name="leadId" value={lead.id} /><button className={s.buttonQuiet}>{lead.existing ? "Mark as done" : "Dismiss"}</button></form>
              </div>
            </article>
          ))}</div>
        </section>
      )}
      <section className={s.card}>
        <div className={s.toolbar}>
          <nav className={s.tabs} aria-label="Catalogue status">
            <Link prefetch={false} href={link("/admin/clients", { q: search })} aria-current={!status ? "page" : undefined}>All ({found.length})</Link>
            {STATUSES.map((value) => (
              <Link prefetch={false} key={value} href={link("/admin/clients", { q: search, status: value })} aria-current={status === value ? "page" : undefined}>
                {capital(value)} ({found.filter((c) => c.status === value).length})
              </Link>
            ))}
          </nav>
          <form className={s.search} role="search">
            {status && <input type="hidden" name="status" value={status} />}
            <Icon name="search" />
            <input type="search" name="q" defaultValue={search} placeholder="Name, company or email" aria-label="Search clients" />
          </form>
          <Link prefetch={false} href="/admin/clients/new" className={s.button}>+ New client</Link>
        </div>
        {clients.length === 0 ? (
          <p className={s.empty}>{search || status ? "No clients match." : "No clients yet. Add one after your first meeting."}</p>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>Client</th><th>Email</th><th>Catalogue</th><th>Next step</th><th className={s.num}>Orders</th><th>Last signed in</th></tr></thead>
              <tbody>{clients.map((c) => (
                <tr key={c.id}>
                  <td><Link prefetch={false} href={`/admin/clients/${c.id}`} className={s.strongLink}>{c.name}</Link><br /><small>{c.company}</small></td>
                  <td>{c.email}</td>
                  <td><span className={s.badge} data-status={c.status}>{capital(c.status)}</span>
                    <small className={s.line}>{c.published} published, {c.drafts} draft</small></td>
                  <td>{nextStep(c)}</td>
                  <td className={s.num}>{c.orders}</td>
                  <td>{c.active ? (c.lastSignInAt ? date(c.lastSignInAt) : "Never") : <span className={s.badge} data-status="cancelled">Access off</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </Shell>
  );
}
