import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Configurator } from "@/components/Configurator";
import { BackLink } from "@/components/PageHead";
import { offeredCategories } from "@/components/shop-data";
import { getProduct, listProducts } from "@/lib/catalog";
import { getClient, listMyCatalogue } from "@/lib/session";

type Props = PageProps<"/products/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const product = getProduct((await params).slug);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: `${product.name} for Canadian mortgage agents. ${product.material}. See options and prices.`,
  };
}

export default function ProductPage(props: Props) {
  return (
    <>
      <BackLink href="/products">All products</BackLink>
      <Suspense fallback={<p className="wait">Loading product</p>}><Product {...props} /></Suspense>
    </>
  );
}

async function Product({ params, searchParams }: Props) {
  await connection(); // prices come from the database on every request
  const [{ slug }, query, client] = await Promise.all([params, searchParams, getClient()]);
  const product = getProduct(slug);
  if (!product) notFound();
  // Only this client's own published items ever reach the page.
  const items = client ? (await listMyCatalogue()).filter((i) => i.productSlug === slug) : [];
  const mine = items.find((i) => String(i.id) === query.item);
  const design = product.designs.find((d) => String(d.id) === query.design) ?? product.designs[0];
  return (
    <Configurator key={`${slug}-${mine ? `i${mine.id}` : design?.id}`} product={product} items={items} clientId={client?.id ?? null} categories={client ? [] : offeredCategories(listProducts())}
      initialColour={product.colours.find((c) => c.name === query.colour)?.name}
      initial={mine ? { designId: null, itemId: mine.id } : { designId: design?.id ?? null, itemId: null }} />
  );
}
