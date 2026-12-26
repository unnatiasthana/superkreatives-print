import type { CartLineInput, OrderInput, PublicProduct } from "../src/lib/contract";
import { getProduct } from "../src/lib/catalog";
import { createClient } from "../src/lib/admin-clients";
import { createLinkToken } from "../src/lib/client-access";
import { signInWithToken } from "../src/lib/client-auth";
import { getDb } from "../src/lib/db";

export const product = (slug: string): PublicProduct => getProduct(slug)!;

export const request = (globalThis as unknown as {
  __request: { cookies: Map<string, string>; cookieOptions: Record<string, unknown>; address: string; after: (() => Promise<void>)[] };
}).__request;

export const newClient = (name = "Test Agent") =>
  createClient({
    name, company: "Example Mortgages", email: "agent@example.com", phone: "613-555-0100", addressLine: "1 Test Street", city: "Ottawa",
    province: "ON", postalCode: "K1A 0B1", brandReference: "examplemortgages.ca", interests: ["caps"], internalNotes: "secret note",
  });

export async function signIn(clientId: number) {
  const { ok } = await signInWithToken(createLinkToken(clientId)!);
  if (!ok) throw new Error("Test sign-in failed");
}
export const signOutTest = () => request.cookies.clear();

/** The seeded generic design of a product. */
export const designId = (slug: string) => product(slug).designs[0].id;

export function line(changes: Partial<Record<keyof CartLineInput, unknown>> = {}): CartLineInput {
  const slug = String(changes.productSlug ?? "tee-gildan-g500");
  return {
    productSlug: slug, designId: getProduct(slug)?.designs[0]?.id ?? null, catalogueItemId: null, colour: "Navy",
    items: [{ variantId: product("tee-gildan-g500").variants[0].id, quantity: 3 }], notes: "", ...changes,
  } as CartLineInput;
}

export function order(changes: Partial<Record<keyof OrderInput, unknown>> = {}): OrderInput {
  return {
    lines: [line()], name: "Test Agent", email: "agent@example.com", phone: "613-555-0100", company: "Example Mortgages",
    addressLine: "1 Test Street", city: "Ottawa", province: "ON", postalCode: "k1a0b1", notes: "", ...changes,
  } as OrderInput;
}

export function setCosts(variantId: number, regular: number, account: number | null) {
  getDb().prepare("UPDATE variants SET regular_cents = ?, account_cents = ? WHERE id = ?").run(regular, account, variantId);
}
