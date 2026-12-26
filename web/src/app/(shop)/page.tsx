import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandCard } from "@/components/BrandCard";
import { CatalogueCta } from "@/components/CatalogueCta";
import { HeroColours } from "@/components/HeroColours";
import { Icon } from "@/components/Icons";
import { Mockup } from "@/components/Mockup";
import { CardPrice } from "@/components/ProductCard";
import { BOOK_A_CALL, categoryDetail, categoryName, offeredCategories } from "@/components/shop-data";
import { listProducts } from "@/lib/catalog";
import { CATEGORIES, type PublicProduct } from "@/lib/contract";
import { colourPicture } from "@/lib/garment-url";
import { listMyCatalogue } from "@/lib/session";

export const metadata: Metadata = {
  title: { absolute: "Branded Merchandise for Canadian Mortgage Agents | SuperKreatives Print" },
  description:
    "T-shirts, hoodies, bags, drinkware, calendars, notepads, keychains and stickers for Canadian mortgage agents. Browse prices, then get a catalogue with your own designs.",
};

const STEPS = [
  ["Tell us what you need", "Answer five quick questions, or book a call. We meet and plan your catalogue together."],
  ["We prepare your catalogue", "Our team designs products for you over the next few days."],
  ["Get your private login", "We send you a link that opens your own catalogue, next to the generic range."],
  ["Choose and send", "Add what you want to your cart and send the request. We confirm it with you and arrange payment before anything is made."],
];

const FAQ: [string, string][] = [
  ["Can I order from this site without an account?", "No. Anyone can browse the products and prices, but orders come from client accounts. Send the short form or book a call, and our team sets yours up."],
  ["Do I pay when I send a request?", "No. This site takes no payment. Your request is saved with a reference number, and we arrange payment with you before anything is made."],
  ["Is shipping included in the price?", "No. Shipping is separate. If a rate is set for your province, your cart shows it. Otherwise it is confirmed by our team. Taxes are extra."],
  ["How long does production take?", "Each product page shows its production time in business days. That covers production only, before shipping."],
  ["Will my order look exactly like the picture?", "The generic pictures are illustrations. T-shirts, hoodies and caps change to the colour you pick, but real fabric can look slightly different from a screen, and heathers and camouflage are shown as plain colours."],
  ["What if a price changes after I send my request?", "Your request keeps the prices it was sent with. Later price changes do not alter it."],
];

export default function Home() {
  return (
    <>
      <section className="wrap hero">
        <div className="hero-t">
          <h1>Merch and client gifts for mortgage agents.</h1>
          <p>Browse the products and prices. Then tell us about your brand, and we&rsquo;ll design a private catalogue for you.</p>
          <div className="btns">
            <CatalogueCta className="btn">Get your catalogue <Icon name="arrow" size={18} /></CatalogueCta>
            <Link className="btn btn-l" href="/products">Browse products</Link>
          </div>
          <p className="hero-alt">Rather talk first? <a href={BOOK_A_CALL}>Book a call</a></p>
        </div>
        <Suspense fallback={<div className="show" />}><Showcase /></Suspense>
      </section>

      <section className="sec" aria-labelledby="cats">
        <div className="wrap">
          <div className="sec-h">
            <div><p className="eyebrow">Products</p><h2 id="cats">Made for mortgage agents.</h2></div>
            <Link className="btn btn-l" href="/products">See all products</Link>
          </div>
          <Suspense fallback={<ul className="cats" aria-busy="true">{CATEGORIES.map(([c, n]) => <li className="card" key={c}><Mockup category={c} src={null} alt="" sizes="1px" /><div className="card-b"><h3>{n}</h3></div></li>)}</ul>}>
            <Categories />
          </Suspense>
        </div>
      </section>

      <section className="sec ink" aria-labelledby="col">
        <div className="wrap">
          <div className="sec-h">
            <div><p className="eyebrow">Colours</p><h2 id="col">Pick a colour. See it on the product.</h2></div>
            <p>Open any T-shirt, hoodie or cap and choose a colour. The picture changes with it.</p>
          </div>
          <Suspense fallback={<div className="tints" />}><Tints /></Suspense>
        </div>
      </section>

      <section className="sec paper" id="how" aria-labelledby="how-h">
        <div className="wrap">
          <div className="sec-h"><div><p className="eyebrow">How it works</p><h2 id="how-h">From first call to your own catalogue.</h2></div></div>
          <ol className="steps">
            {STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="sec" id="kinds" aria-labelledby="kinds-h">
        <div className="wrap">
          <div className="sec-h"><div><p className="eyebrow">Catalogues</p><h2 id="kinds-h">Two catalogues, one login.</h2></div></div>
          <div className="kinds">
            <div className="kind">
              <h3>Generic</h3>
              <p>Ready-made designs for mortgage agents, with no company details on them. This is the range you can browse here.</p>
              <ul className="ticks"><li>Open to every client</li><li>Choose the product, colour and quantity</li></ul>
            </div>
            <div className="kind kind-c">
              <h3>Personalised</h3>
              <p>Designs our team prepares for you after we meet. There&rsquo;s nothing to upload or lay out yourself.</p>
              <ul className="ticks"><li>Made around your company name, logo and contact details</li><li>Visible only when you sign in</li><li>Mix them with generic items in one request</li></ul>
            </div>
          </div>
        </div>
      </section>

      <section className="sec paper" id="faq" aria-labelledby="faq-h">
        <div className="wrap faq">
          <div className="sec-h"><div><p className="eyebrow">Questions</p><h2 id="faq-h">Good to know.</h2></div></div>
          <div>
            {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </div>
      </section>

      <section className="cta lines" aria-labelledby="cta-h">
        <div className="wrap">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the optimiser */}
          <img src="/brand/mark-on-blue.svg" alt="" width={150} height={150} loading="lazy" />
          <h2 id="cta-h">Want your brand on these?</h2>
          <p>Five quick questions. Then we meet, plan your catalogue and send you a private login.</p>
          <div className="btns">
            <CatalogueCta className="btn btn-w">Get your catalogue <Icon name="arrow" size={18} /></CatalogueCta>
            <a className="btn btn-o" href={BOOK_A_CALL}>Book a call</a>
          </div>
        </div>
      </section>
    </>
  );
}

/** The product's picture in the first of these colours it is sold in. */
function inColour(products: PublicProduct[], category: string, ...names: string[]) {
  const items = products.filter((p) => p.category === category);
  const src = pictureOf(items);
  const hex = names.flatMap((n) => items.flatMap((p) => p.colours.filter((c) => c.name === n)))[0]?.hex;
  return colourPicture(category, hex, { src }) ?? src;
}

const HERO_COLOURS = ["White", "Navy", "Black", "Red", "Light Blue"];

async function Showcase() {
  await connection();
  const products = listProducts();
  const picture = (c: string) => pictureOf(products.filter((p) => p.category === c));
  const src = picture("hoodies");
  const sold = products.filter((p) => p.category === "hoodies").flatMap((p) => p.colours);
  const colours = HERO_COLOURS.flatMap((n) => {
    const c = sold.find((x) => x.name === n);
    const dyed = colourPicture("hoodies", c?.hex, { src });
    return c && dyed ? [{ name: n, hex: c.hex, src: dyed }] : [];
  });
  return (
    <div className="show">
      <div><HeroColours category="hoodies" name={categoryName("hoodies")} src={src} colours={colours} /></div>
      {["tumblers", "bags"].map((c) => (
        <div key={c}><Mockup category={c} src={picture(c)} priority alt={`Illustration: ${categoryName(c)}`} sizes="(max-width: 900px) 35vw, 260px" /></div>
      ))}
    </div>
  );
}

const TINTS: [string, string[]][] = [["t-shirts", ["Red"]], ["caps", ["Navy"]], ["hoodies", ["Black"]], ["t-shirts", ["Light Blue"]], ["caps", ["Orange"]]];

async function Tints() {
  await connection();
  const products = listProducts();
  return (
    <ul className="tints">
      {TINTS.map(([c, names]) => (
        <li key={c + names[0]}><Link href={`/products?type=${c}`}><Mockup category={c} src={inColour(products, c, ...names)} alt="" sizes="(max-width: 700px) 45vw, 260px" /><span>{categoryName(c)}, {names[0].toLowerCase()}</span></Link></li>
      ))}
    </ul>
  );
}

const pictureOf = (items: PublicProduct[]) => items.find((p) => p.designs.length)?.designs[0].imageUrl ?? null;

async function Categories() {
  await connection(); // prices come from the database on every request
  const products = listProducts();
  const offered = offeredCategories(products);
  const invite = !(await listMyCatalogue()).length;
  return (
    <ul className="cats">
      {invite && <BrandCard categories={offered} />}
      {offered.map((slug) => {
        const items = products.filter((p) => p.category === slug);
        return (
          <li className="card" key={slug}>
            <Mockup category={slug} src={pictureOf(items)} alt="" sizes="(max-width: 560px) 45vw, (max-width: 1000px) 30vw, 260px" />
            <div className="card-b">
              <h3><Link href={items.length > 1 ? `/products?type=${slug}` : `/products/${items[0].slug}`}>{categoryName(slug)}</Link></h3>
              <p className="card-m">{categoryDetail(items)}</p>
              <CardPrice products={items} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
