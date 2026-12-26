import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Cart } from "@/components/Cart";
import { ClientsOnly } from "@/components/ClientsOnly";
import { PageHead } from "@/components/PageHead";
import { listProducts } from "@/lib/catalog";
import { getClient, listMyCatalogue } from "@/lib/session";

export const metadata: Metadata = { title: "Cart", description: "Review your items and send your request.", robots: { index: false } };

export default function CartPage() {
  return (
    <>
      <PageHead title={<h1 className="phead-t">Cart</h1>} />
      <Suspense fallback={<p className="wait">Loading your cart</p>}><Contents /></Suspense>
    </>
  );
}

async function Contents() {
  await connection();
  const client = await getClient();
  if (!client) return <ClientsOnly what="The cart" />;
  return <Cart key={client.id} client={client} products={listProducts()} catalogue={await listMyCatalogue()} />;
}
