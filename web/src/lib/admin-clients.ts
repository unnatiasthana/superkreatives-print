import "server-only";
import { CATEGORIES, PROVINCES } from "./contract";
import { getDb, transaction } from "./db";
import { cleanLine, cleanText, emailError, formatPostalCode, phoneError, postalCodeError } from "./validate";

export type ClientDetails = {
  name: string; company: string; email: string; phone: string;
  addressLine: string; city: string; province: string; postalCode: string; brandReference: string;
  /** Category ids. */
  interests: string[]; internalNotes: string;
};
export type CatalogueStatus = "not started" | "in progress" | "ready";
export type ClientSummary = {
  id: number; name: string; company: string; email: string; active: boolean;
  published: number; drafts: number; status: CatalogueStatus; orders: number; lastSignInAt: string | null; linkUsable: boolean;
};
export type AdminClient = ClientDetails & {
  id: number; active: boolean; createdAt: string; lastSignInAt: string | null;
  /** A link exists but may have expired. The link itself cannot be shown again. */
  linkExpiresAt: string | null; linkUsable: boolean;
};
export type AdminCatalogueItem = {
  id: number; productSlug: string; productName: string; productHidden: boolean; title: string; note: string; colour: string | null; imageFile: string;
  published: boolean;
  /** Other clients whose catalogue holds exactly the same picture. */
  alsoUsedBy: string[];
};

/** Checks the details form. Returns messages when something is wrong. */
export function parseClient(raw: ClientDetails): ClientDetails | string[] {
  const details = {
    name: cleanLine(raw.name), company: cleanLine(raw.company), email: cleanLine(raw.email), phone: cleanLine(raw.phone),
    addressLine: cleanLine(raw.addressLine), city: cleanLine(raw.city), province: raw.province, postalCode: formatPostalCode(cleanLine(raw.postalCode)),
    brandReference: cleanLine(raw.brandReference),
    interests: CATEGORIES.map(([id]) => id).filter((id) => raw.interests.includes(id)),
    internalNotes: cleanText(raw.internalNotes),
  };
  const errors = [
    !details.name && "Enter a name.",
    !details.company && "Enter a company.",
    emailError(details.email),
    details.phone && phoneError(details.phone),
    details.province && !(PROVINCES as readonly string[]).includes(details.province) && "Choose a province.",
    details.postalCode && postalCodeError(details.postalCode),
    (details.name.length > 120 || details.company.length > 160 || details.email.length > 254 || details.phone.length > 40
      || details.addressLine.length > 200 || details.city.length > 100 || details.brandReference.length > 500
      || details.internalNotes.length > 10_000) && "One of the fields is too long.",
  ].filter((e): e is string => Boolean(e));
  return errors.length ? errors : details;
}

const COLUMNS = ["name", "company", "email", "phone", "address_line", "city", "province", "postal_code", "brand_reference", "interests", "internal_notes"];
const values = (d: ClientDetails) =>
  [d.name, d.company, d.email, d.phone, d.addressLine, d.city, d.province, d.postalCode, d.brandReference, JSON.stringify(d.interests), d.internalNotes];

export function createClient(details: ClientDetails): number {
  return Number(getDb().prepare(`INSERT INTO clients (created_at, ${COLUMNS.join(", ")}) VALUES (?${", ?".repeat(COLUMNS.length)})`)
    .run(new Date().toISOString(), ...values(details)).lastInsertRowid);
}

export function updateClient(id: number, details: ClientDetails): boolean {
  return Number(getDb().prepare(`UPDATE clients SET ${COLUMNS.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`)
    .run(...values(details), id).changes) > 0;
}

/** Turning access off removes the link and ends every session. Turning it on again needs a new link. */
export function setClientActive(id: number, active: boolean): boolean {
  return Number(getDb().prepare(`UPDATE clients SET active = ?, link_hash = NULL, link_expires_at = NULL,
    session_version = session_version + 1 WHERE id = ?`).run(active ? 1 : 0, id).changes) > 0;
}

export function listClients(search = "", now = Date.now()): ClientSummary[] {
  return getDb().prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM catalogue_items i WHERE i.client_id = c.id AND i.published = 1) AS published,
      (SELECT COUNT(*) FROM catalogue_items i WHERE i.client_id = c.id AND i.published = 0) AS drafts,
      (SELECT COUNT(*) FROM orders o WHERE o.client_id = c.id) AS orders
    FROM clients c WHERE c.name LIKE ?1 ESCAPE '\\' OR c.company LIKE ?1 ESCAPE '\\' OR c.email LIKE ?1 ESCAPE '\\'
    ORDER BY c.id DESC`).all(`%${search.replace(/[\\%_]/g, "\\$&")}%`).map((r) => {
    const published = r.published as number;
    const drafts = r.drafts as number;
    return {
      id: r.id as number, name: String(r.name), company: String(r.company), email: String(r.email), active: r.active === 1,
      published, drafts, status: published ? "ready" : drafts ? "in progress" : "not started",
      orders: r.orders as number, lastSignInAt: r.last_sign_in_at as string | null,
      linkUsable: Number(r.link_expires_at) > now,
    };
  });
}

export function getAdminClient(id: number, now = Date.now()): AdminClient | null {
  const r = getDb().prepare("SELECT * FROM clients WHERE id = ?").get(id);
  if (!r) return null;
  const expires = r.link_expires_at as number | null;
  return {
    id: r.id as number, name: String(r.name), company: String(r.company), email: String(r.email), phone: String(r.phone),
    addressLine: String(r.address_line), city: String(r.city), province: String(r.province), postalCode: String(r.postal_code),
    brandReference: String(r.brand_reference), interests: JSON.parse(String(r.interests)),
    internalNotes: String(r.internal_notes), active: r.active === 1, createdAt: String(r.created_at),
    lastSignInAt: r.last_sign_in_at as string | null,
    linkExpiresAt: expires === null ? null : new Date(expires).toISOString(), linkUsable: expires !== null && expires > now,
  };
}

export function listCatalogueItems(clientId: number): AdminCatalogueItem[] {
  const db = getDb();
  const twins = db.prepare(`SELECT DISTINCT c.name, c.company FROM catalogue_items i JOIN clients c ON c.id = i.client_id
    WHERE i.image_hash = ? AND i.client_id <> ?`);
  return db.prepare(`SELECT i.*, p.slug, p.name AS product_name, p.hidden FROM catalogue_items i JOIN products p ON p.id = i.product_id
    WHERE i.client_id = ? ORDER BY i.position, i.id`).all(clientId).map((r) => ({
    id: r.id as number, productSlug: String(r.slug), productName: String(r.product_name), productHidden: r.hidden === 1,
    title: String(r.title), note: String(r.note), colour: r.colour as string | null, imageFile: String(r.image_file),
    published: r.published === 1, alsoUsedBy: twins.all(r.image_hash, clientId).map((c) => String(c.company || c.name)),
  }));
}

export const listLogos = (clientId: number) =>
  getDb().prepare("SELECT id, title, image_file FROM client_logos WHERE client_id = ? ORDER BY id").all(clientId)
    .map((r) => ({ id: r.id as number, title: String(r.title), imageFile: String(r.image_file) }));

export type Lead = {
  id: number; createdAt: string; name: string; company: string; email: string; brandReference: string; interests: string[];
  /** A client who already uses this email address. */
  existing: { id: number; name: string } | null;
};

export function listNewLeads(): Lead[] {
  const db = getDb();
  const match = db.prepare("SELECT id, name FROM clients WHERE lower(email) = lower(?) ORDER BY id DESC LIMIT 1");
  return db.prepare("SELECT * FROM leads WHERE handled = 0 ORDER BY id DESC").all().map((r) => {
    const client = match.get(r.email);
    return {
      id: r.id as number, createdAt: String(r.created_at), name: String(r.name), company: String(r.company), email: String(r.email),
      brandReference: String(r.brand_reference), interests: JSON.parse(String(r.interests)),
      existing: client ? { id: client.id as number, name: String(client.name) } : null,
    };
  });
}

export const countNewLeads = () => Number(getDb().prepare("SELECT COUNT(*) AS n FROM leads WHERE handled = 0").get()!.n);

export const markLeadHandled = (id: number) =>
  Number(getDb().prepare("UPDATE leads SET handled = 1 WHERE id = ? AND handled = 0").run(id).changes) > 0;

/** Creates the client account, without a login link. Returns null if the lead was already dealt with. */
export function convertLead(id: number): number | null {
  const db = getDb();
  return transaction(db, () => {
    const lead = db.prepare("SELECT * FROM leads WHERE id = ? AND handled = 0").get(id);
    if (!lead) return null;
    const clientId = createClient({
      name: String(lead.name), company: String(lead.company), email: String(lead.email), phone: "", addressLine: "", city: "",
      province: "", postalCode: "", brandReference: String(lead.brand_reference), interests: JSON.parse(String(lead.interests)), internalNotes: "",
    });
    db.prepare("UPDATE leads SET handled = 1, client_id = ? WHERE id = ?").run(clientId, id);
    return clientId;
  });
}
