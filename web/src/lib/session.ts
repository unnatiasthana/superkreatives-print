import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { CLIENT_COOKIE, clientFromSession } from "./client-access";
import type { CatalogueItem, ClientProfile, MyRequest } from "./contract";
import { getDb } from "./db";
import { listClientRequests } from "./my-requests";

/** The signed-in client, or null. Reads a cookie, so call it inside a Suspense boundary. */
export async function getClient(): Promise<ClientProfile | null> {
  await connection(); // the expiry check reads the clock, which Next.js allows only during a real request
  return clientFromSession((await cookies()).get(CLIENT_COOKIE)?.value);
}

/** Published designs of the signed-in client; empty when nobody is signed in. Show imageUrl with a plain <img>, not next/image. */
export async function listMyCatalogue(): Promise<CatalogueItem[]> {
  const client = await getClient();
  if (!client) return [];
  return getDb().prepare(`SELECT c.id, p.slug, c.title, c.note, c.colour FROM catalogue_items c JOIN products p ON p.id = c.product_id
    WHERE c.client_id = ? AND c.published = 1 AND p.hidden = 0 ORDER BY c.position, c.id`).all(client.id).map((r) => ({
    id: r.id as number, productSlug: String(r.slug), title: String(r.title), note: String(r.note), imageUrl: `/catalogue-image/${r.id}`,
    colour: r.colour as string | null,
  }));
}

/** Past requests of the signed-in client, newest first, with the prices shown when each was sent. */
export async function listMyRequests(): Promise<MyRequest[]> {
  const client = await getClient();
  return client ? listClientRequests(client.id) : [];
}
