import "server-only";
import { CATEGORIES, type LeadResult } from "./contract";
import { getDb } from "./db";
import { cleanLine, emailError } from "./validate";

const WINDOW_MS = 60 * 60_000;
const MAX_PER_VISITOR = 5;
const MAX_TOTAL = 60; // still limits a flood when visitor addresses are faked

const LIMITS = { name: 120, company: 160, email: 254, reference: 300 } as const;
const MISSING = { name: "Enter your name.", company: "Enter your company.", email: "Enter your email address.", reference: null } as const;
type Field = keyof typeof LIMITS;

/** `saved` is null whenever nothing was stored. */
export function saveLead(input: unknown, visitor: string, now = Date.now()): { result: LeadResult; saved: Record<Field, string> | null } {
  const data = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  // Only a bot fills in the hidden field. It gets the normal answer, so it has nothing to learn from.
  if (data.fax) return { result: { ok: true }, saved: null };

  const errors: Record<string, string> = {};
  const text = {} as Record<Field, string>;
  for (const field of Object.keys(LIMITS) as Field[]) {
    const raw = data[field] ?? "";
    text[field] = typeof raw === "string" ? cleanLine(raw) : "";
    const missing = MISSING[field];
    if (typeof raw !== "string") errors[field] = "Enter text only.";
    else if (!text[field] && missing) errors[field] = missing;
    else if (text[field].length > LIMITS[field]) errors[field] = `Use ${LIMITS[field]} characters or fewer.`;
  }
  const badEmail = emailError(text.email);
  if (!errors.email && badEmail) errors.email = badEmail;
  const chosen = data.categories ?? [];
  const known = CATEGORIES.map(([id]) => id as string);
  if (!Array.isArray(chosen) || chosen.length > known.length || !chosen.every((c) => known.includes(c))) errors.categories = "Choose from the listed products.";
  if (Object.keys(errors).length) return { result: { ok: false, errors }, saved: null };

  const db = getDb();
  db.prepare("DELETE FROM lead_attempts WHERE at < ?").run(now - WINDOW_MS);
  const recent = db.prepare("SELECT COUNT(*) AS total, COUNT(CASE WHEN client = ? THEN 1 END) AS mine FROM lead_attempts").get(visitor)!;
  if (Number(recent.mine) >= MAX_PER_VISITOR || Number(recent.total) >= MAX_TOTAL) {
    return { result: { ok: false, errors: { form: "Too many requests were sent. Please try again later, or email us." } }, saved: null };
  }
  db.prepare("INSERT INTO lead_attempts (client, at) VALUES (?, ?)").run(visitor, now);
  db.prepare("INSERT INTO leads (created_at, name, company, email, brand_reference, interests) VALUES (?,?,?,?,?,?)")
    .run(new Date(now).toISOString(), text.name, text.company, text.email, text.reference, JSON.stringify([...new Set(chosen as string[])]));
  return { result: { ok: true }, saved: text };
}
