"use client";
import Link from "next/link";
import { useState } from "react";
import type { PublicProduct } from "@/lib/contract";
import { colourPicture } from "@/lib/garment-url";
import { DesignDots } from "./DesignDots";
import { Mockup } from "./Mockup";
import { colourFamily, colourLabel, priceRange } from "./shop-data";

const SIZES = "(max-width: 560px) 45vw, (max-width: 1100px) 30vw, 280px";

export function ProductCard({ product: p, priority, ownItem, families = [] }: {
  product: PublicProduct; priority: boolean; /** Id of this client's own design for the product. */ ownItem?: number;
  /** Colour families being filtered for. The picture shows a matching colour. */ families?: string[];
}) {
  const [designId, setDesignId] = useState<number | null>(p.designs[0]?.id ?? null);
  const design = p.designs.find((d) => d.id === designId) ?? p.designs[0];
  const [picked, setPicked] = useState<string | null>(null);
  const base = design?.imageUrl ?? null;
  const colour = p.colours.find((c) => c.name === picked) ?? p.colours.find((c) => families.includes(colourFamily(c)));
  const dyed = colourPicture(p.category, colour?.hex, { src: base });
  const samples = p.colours.length > 1 && colourPicture(p.category, p.colours[0].hex, { src: base }) ? sampleColours(p, colour) : null;
  const query = new URLSearchParams({ ...(p.designs.length > 1 && { design: String(design.id) }), ...(colour && dyed && { colour: colour.name }) }).toString();
  return (
    <li className="card">
      <DesignDots designs={p.designs} value={design?.id ?? null} onChange={setDesignId} subject={p.name} />
      <Mockup category={p.category} src={dyed ?? base} priority={priority}
        alt={`Illustration: ${design?.name} design, ${p.name}${dyed && colour ? `, ${colourLabel(colour.name)}` : ""}`} sizes={SIZES} />
      <div className="card-b">
        <h3><Link href={`/products/${p.slug}${query && `?${query}`}`}>{p.name}</Link></h3>
        <p className="card-m">{p.material}</p>
        {ownItem !== undefined && <Link className="card-own" href={`/products/${p.slug}?item=${ownItem}`}>Your design available<span className="sr">, {p.name}</span></Link>}
        {samples ? (
          <>
            <div className="card-c" role="group" aria-label={`Preview a colour of ${p.name}`}>
              {samples.map((c) => (
                <button key={c.name} type="button" title={colourLabel(c.name)} aria-pressed={c === colour} onClick={() => setPicked(c.name)}>
                  <i style={{ background: c.hex }} aria-hidden="true" /><span className="sr">{colourLabel(c.name)}</span>
                </button>
              ))}
              {p.colours.length > samples.length && <span>+{p.colours.length - samples.length}<span className="sr"> more colours</span></span>}
            </div>
            <CardPrice products={[p]} />
          </>
        ) : <CardFoot product={p} />}
      </div>
    </li>
  );
}

/** Up to four colours from different families, always including the one on show. */
function sampleColours(p: PublicProduct, shown?: PublicProduct["colours"][number]) {
  const varied = p.colours.filter((c, i) => p.colours.findIndex((d) => colourFamily(d) === colourFamily(c)) === i).slice(0, 4);
  return shown && !varied.includes(shown) ? [...varied.slice(0, 3), shown] : varied;
}

export function CardFoot({ product: p, fixedColour }: { product: PublicProduct; /** The one colour a personalised item comes in. */ fixedColour?: string | null }) {
  const fixed = fixedColour ? p.colours.find((c) => c.name === fixedColour) : undefined;
  return (
    <>
      {fixedColour ? (
        <p className="card-x">
          {fixed && <span className="mini" aria-hidden="true"><i style={{ background: fixed.hex }} /></span>}
          {fixedColour}
        </p>
      ) : p.colours.length > 1 && (
        <p className="card-x">
          <span className="mini" aria-hidden="true">{p.colours.slice(1, 5).map((c) => <i key={c.name} style={{ background: c.hex }} />)}</span>
          {p.colours.length} colours
        </p>
      )}
      <CardPrice products={[p]} />
    </>
  );
}

export function CardPrice({ products }: { products: PublicProduct[] }) {
  const range = priceRange(products);
  const setup = products.some((p) => p.setupFee);
  return <p className="card-p">{range ? <><b>{range[0]}</b> {(range[1] || setup) && <small>{[range[1], setup && "plus one-time setup"].filter(Boolean).join(", ")}</small>}</> : "Price on request"}</p>;
}
