import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CatalogueSwitch } from "@/components/CatalogueSwitch";
import { ClientsOnly } from "@/components/ClientsOnly";
import { Mockup } from "@/components/Mockup";
import { PageHead } from "@/components/PageHead";
import { CardFoot } from "@/components/ProductCard";
import { listProducts } from "@/lib/catalog";
import { getClient, listMyCatalogue } from "@/lib/session";

export const metadata: Metadata = { title: "My catalogue", description: "Designs prepared for you.", robots: { index: false } };

export default function MyCataloguePage() {
  return (
    <>
      <PageHead title={<h1 className="phead-t">My catalogue</h1>} />
      <Suspense fallback={<p className="wait">Loading your catalogue</p>}><Mine /></Suspense>
    </>
  );
}

async function Mine() {
  await connection();
  const client = await getClient();
  if (!client) return <ClientsOnly what="This page" />;
  const products = new Map(listProducts().map((p) => [p.slug, p]));
  const items = (await listMyCatalogue()).flatMap((i) => { const p = products.get(i.productSlug); return p ? [{ ...i, product: p }] : []; });
  return (
    <div className="mine">
      <CatalogueSwitch current="personalised" />
      {items.length ? (
        <section className="box" aria-label={`Designs for ${client.company || client.name}`}>
          <ul className="grid grid-l">
            {items.map(({ product: p, ...i }, n) => (
              <li className="card" key={i.id}>
                <Mockup category={p.category} src={i.imageUrl} isPrivate priority={n < 4} alt={`${i.title} on ${p.name}`} sizes="320px" />
                <div className="card-b">
                  <h3><Link href={`/products/${p.slug}?item=${i.id}`}>{i.title}</Link></h3>
                  <p className="card-m">{p.name}</p>
                  {i.note && <p className="card-m">{i.note}</p>}
                  <CardFoot product={p} fixedColour={i.colour} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="box nf">
          <h2>We&rsquo;re preparing your catalogue</h2>
          <p>Our team is designing products for {client.company || "you"}. They appear here when they&rsquo;re ready, usually a few days after we meet. The generic range is open to you now.</p>
          <div className="btns"><Link className="btn" href="/products">Browse generic products</Link><a className="btn btn-l" href="#contact">Contact us</a></div>
        </section>
      )}
    </div>
  );
}
