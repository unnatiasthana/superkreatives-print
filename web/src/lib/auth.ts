import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDb } from "./db";

export const SESSION_COOKIE = "sk_admin";
export const SESSION_SECONDS = 12 * 60 * 60;
export const MIN_PASSWORD_LENGTH = 10;

const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES_PER_CLIENT = 5;
const MAX_FAILURES_TOTAL = 50; // still limits guessing when the client address is faked

/** Null means the dashboard is not set up, and every check below then refuses. */
function adminPassword(): string | null {
  const password = process.env.ADMIN_PASSWORD?.trim();
  return password && password.length >= MIN_PASSWORD_LENGTH ? password : null;
}

export const isAdminConfigured = () => adminPassword() !== null;

export function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** Mixes a random stored secret into the key. For admins `purpose` is the password, so changing it ends every session. */
export function sign(payload: string, purpose: string): string {
  const secret = String(getDb().prepare("SELECT value FROM settings WHERE key = 'sessionSecret'").get()!.value);
  const key = createHmac("sha256", secret).update(purpose).digest();
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createSessionToken(now = Date.now()): string | null {
  const password = adminPassword();
  if (!password) return null;
  const payload = `${now + SESSION_SECONDS * 1000}.${randomBytes(16).toString("base64url")}`;
  return `${payload}.${sign(payload, password)}`;
}

export function isValidSessionToken(token: string | undefined, now = Date.now()): boolean {
  const password = adminPassword();
  const parts = token?.split(".");
  if (!password || parts?.length !== 3) return false;
  if (!safeEqual(parts[2], sign(`${parts[0]}.${parts[1]}`, password))) return false;
  return Number(parts[0]) > now;
}

export type LoginResult = "ok" | "wrong" | "throttled" | "not-configured";

export function checkLogin(attempt: string, client: string, now = Date.now()): LoginResult {
  const password = adminPassword();
  if (!password) return "not-configured";
  const db = getDb();
  db.prepare("DELETE FROM login_failures WHERE at < ?").run(now - WINDOW_MS);
  const failures = db.prepare("SELECT COUNT(*) AS total, COUNT(CASE WHEN client = ? THEN 1 END) AS mine FROM login_failures").get(client)!;
  if (Number(failures.mine) >= MAX_FAILURES_PER_CLIENT || Number(failures.total) >= MAX_FAILURES_TOTAL) return "throttled";
  if (!safeEqual(attempt.trim(), password)) {
    db.prepare("INSERT INTO login_failures (client, at) VALUES (?, ?)").run(client, now);
    return "wrong";
  }
  db.prepare("DELETE FROM login_failures WHERE client = ?").run(client);
  return "ok";
}
