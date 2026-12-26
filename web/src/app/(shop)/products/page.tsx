import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CatalogueSwitch } from "@/components/CatalogueSwitch";
import { PageHead } from "@/components/PageHead";
import { ProductBrowser } from "@/components/ProductBrowser";
import { listProducts } from "@/lib/catalog";
import { getClient, listMyCatalogue } from "@/lib/session";

export const metadata: Metadata = {
  title: "Products",
  description: "Browse branded clothing, bags, drinkware, stationery, keychains and stickers for Canadian mortgage agents. Filter by type, price and colour.",
};

export default function ProductsPage() {
  return (
    <>
      <PageHead title={<h1 className="phead-t">Products</h1>} />
      <Suspense fallback={<Waiting />}><Products /></Suspense>
    </>
  );
}

async function Products() {
  await connection(); // prices come from the database on every request
  const client = await getClient();
  const own = client ? Object.fromEntries((await listMyCatalogue()).reverse().map((i) => [i.productSlug, i.id])) : {};
  return (
    <>
      {client && <div className="switch-row"><CatalogueSwitch current="generic" /></div>}
      <ProductBrowser products={listProducts()} isClient={!!client} own={own} />
    </>
  );
}

function Waiting() {
  return (
    <div className="browse" aria-busy="true">
      <div className="box filters" />
      <div className="box results"><p className="wait">Loading products</p></div>
    </div>
  );
}
