import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { safeEqual, sign } from "./auth";
import type { ClientProfile } from "./contract";
import { getDb } from "./db";

export const CLIENT_COOKIE = "sk_client";
export const CLIENT_SESSION_SECONDS = 30 * 24 * 60 * 60;
export const LINK_DAYS = 30;

const PURPOSE = "\0client-session"; // an environment variable cannot contain \0, so this never equals the admin key
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes a new link token, which only the caller ever sees. The old link and all signed-in devices stop working. */
export function createLinkToken(clientId: number, now = Date.now()): string | null {
  const token = randomBytes(32).toString("base64url");
  const { changes } = getDb().prepare(`UPDATE clients SET link_hash = ?, link_expires_at = ?, session_version = session_version + 1
    WHERE id = ? AND active = 1`).run(hash(token), now + LINK_DAYS * 86_400_000, clientId);
  return changes ? token : null;
}

/** Exchanges a valid link token for a session token. */
export function redeemLinkToken(token: unknown, now = Date.now()): string | null {
  if (typeof token !== "string" || token.length > 200) return null;
  const db = getDb();
  const row = db.prepare("SELECT id, session_version FROM clients WHERE link_hash = ? AND link_expires_at > ? AND active = 1")
    .get(hash(token), now);
  if (!row) return null;
  db.prepare("UPDATE clients SET last_sign_in_at = ? WHERE id = ?").run(new Date(now).toISOString(), row.id);
  const payload = `${row.id}.${row.session_version}.${now + CLIENT_SESSION_SECONDS * 1000}`;
  return `${payload}.${sign(payload, PURPOSE)}`;
}

/** Reads the client from the database every time, so deactivating someone works at once. */
export function clientFromSession(session: string | undefined, now = Date.now()): ClientProfile | null {
  const parts = session?.split(".");
  if (parts?.length !== 4) return null;
  const [id, version, expires, signature] = parts;
  if (!safeEqual(signature, sign(`${id}.${version}.${expires}`, PURPOSE)) || Number(expires) <= now) return null;
  const row = getDb().prepare("SELECT * FROM clients WHERE id = ? AND session_version = ? AND active = 1")
    .get(Number(id), Number(version));
  // Copied field by field: the row also holds internal notes and the link hash.
  return row ? {
    id: row.id as number, name: String(row.name), company: String(row.company), email: String(row.email), phone: String(row.phone),
    addressLine: String(row.address_line), city: String(row.city), province: String(row.province), postalCode: String(row.postal_code),
  } : null;
}
