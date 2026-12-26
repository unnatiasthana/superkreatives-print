"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { formatCAD, type CatalogueItem, type OrderItemInput, type PublicProduct } from "@/lib/contract";
import { colourPicture } from "@/lib/garment-url";
import { newLineKey, saveCart } from "./cart-store";
import { DesignDots } from "./DesignDots";
import { Icon } from "./Icons";
import { LeadButton } from "./LeadButton";
import { Mockup } from "./Mockup";
import { BatchPicker, Stepper, wholeNumber } from "./Quantity";
import { BOOK_A_CALL, businessDays, colourLabel, lineSummary, priceRange, priceText } from "./shop-data";

/** A generic design, one of the client's own designs, or neither when the product has no design yet. */
type Choice = { designId: number | null; itemId: number | null };

/** Product page. Everyone can explore options and prices; `clientId` turns on "Add to cart". */
export function Configurator({ product: p, items: own, initial, initialColour = null, clientId, categories }: {
  product: PublicProduct; items: CatalogueItem[]; initial: Choice; initialColour?: string | null; clientId: number | null; categories: string[];
}) {
  const uid = useId();
  const designs = p.designs;
  const [choice, setChoice] = useState<Choice>(initial);
  const [picked, setColour] = useState<string | null>(p.colours.length === 1 ? p.colours[0].name : initialColour);
  const [unitQty, setUnitQty] = useState<Record<number, string>>({});
  const [quoteQty, setQuoteQty] = useState("");
  const [batchId, setBatchId] = useState<number | null>(p.mode === "batch" ? (p.variants[0]?.id ?? null) : null);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [added, setAdded] = useState(false);
  const addedRef = useRef<HTMLHeadingElement>(null);

  const mine = own.find((i) => i.id === choice.itemId);
  const design = p.designs.find((d) => d.id === choice.designId);
  const fixed = mine?.colour ?? null; // this design was made for one colour only
  const colour = fixed ?? picked;
  const orderable = !!(mine || design);
  const swatch = p.colours.find((c) => c.name === colour);
  const dyed = mine ? null : colourPicture(p.category, swatch?.hex, { src: design?.imageUrl ?? null });
  // With one of the client's own designs selected, the choices show the bare garment rather than a generic print.
  const tile = (hex: string) => colourPicture(p.category, hex, { small: true, ...(!mine && { src: design?.imageUrl ?? null }) }) ?? colourPicture(p.category, hex, { small: true });
  const batch = p.variants.find((v) => v.id === batchId);
  const items: OrderItemInput[] =
    p.mode === "unit" ? p.variants.filter((v) => wholeNumber(unitQty[v.id])).map((v) => ({ variantId: v.id, quantity: wholeNumber(unitQty[v.id]) }))
      : p.mode === "batch" ? (batch ? [{ variantId: batch.id, quantity: batch.qty }] : [])
        : wholeNumber(quoteQty) ? [{ variantId: null, quantity: wholeNumber(quoteQty) }] : [];
  const range = priceRange([p]);
  const setup = p.setupFee;
  const pieceCents = p.mode === "quote" || !items.length ? null : items.reduce<number | null>((sum, i) => {
    const price = p.variants.find((v) => v.id === i.variantId)?.priceCents ?? null;
    return sum === null || price === null ? null : sum + price * (p.mode === "batch" ? 1 : i.quantity);
  }, 0);
  const cents = pieceCents === null ? null : pieceCents + (setup?.priceCents ?? 0); // charged once, whatever the quantity

  useEffect(() => { if (added) addedRef.current?.focus(); }, [added]);

  const id = (key: string) => `${uid}-${key}`;
  const clear = (key: string) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)));

  function add(event: FormEvent) {
    event.preventDefault();
    if (clientId === null || added || !orderable) return;
    const e: Record<string, string> = {};
    if (p.colours.length && !colour) e.colour = "Choose a colour.";
    const typed = p.mode === "unit" ? Object.values(unitQty) : p.mode === "quote" ? [quoteQty] : [];
    if (typed.some((t) => t !== "" && t !== "0" && !wholeNumber(t))) e.items = "Quantities must be whole numbers.";
    else if (!items.length) e.items = p.mode === "unit" && p.variants.length > 1 ? "Enter a quantity for at least one size." : "Enter a quantity.";
    if (!Object.keys(e).length) {
      const line = {
        key: newLineKey(), label: mine?.title ?? p.name, productSlug: p.slug,
        designId: choice.designId, catalogueItemId: choice.itemId, colour, items, notes: notes.trim(),
      };
      if (saveCart(clientId, (lines) => [...lines, line])) {
        setErrors({});
        setAdded(true);
        return;
      }
      e.form = "Your browser is blocking storage for this site, so we can't keep a cart. Allow site data and try again.";
    }
    setErrors(e);
    const first = e.colour ? "colour" : e.items ? "items" : null;
    if (first) {
      const box = document.getElementById(id(first));
      box?.querySelector("input")?.focus({ preventScroll: true });
      box?.scrollIntoView({ block: "center" });
    }
  }

  let n = 0;
  const step = (title: string, key: string, children: ReactNode) => (
    <fieldset className="box step" id={id(key)} aria-describedby={errors[key] ? id(`${key}-e`) : undefined}>
      <legend><span aria-hidden="true">{++n}</span>{title}</legend>
      {children}
      {errors[key] && <p className="err" role="alert" id={id(`${key}-e`)}>{errors[key]}</p>}
    </fieldset>
  );
  const pick = (c: Choice, title: string, text: string, src: string | null) => {
    const on = c.designId === choice.designId && c.itemId === choice.itemId;
    return (
      <label className="pick pick-d" key={c.itemId !== null ? `i${c.itemId}` : c.designId}>
        <input type="radio" name="design" checked={on} onChange={() => setChoice(c)} />
        <span><Mockup category={p.category} src={src} alt="" sizes="180px" isPrivate={c.itemId !== null} /><b>{title}</b>{text && <small>{text}</small>}</span>
      </label>
    );
  };

  const amount = cents !== null ? formatCAD(cents) : p.mode === "quote" ? "Priced by our team" : "Choose a quantity";
  // One action, shown in the summary on wide screens and in the fixed bar on narrow ones.
  const action = (short: boolean) => clientId === null
    ? <LeadButton className="btn btn-x" categories={categories} chosen={[p.category]}>{short ? "Get your catalogue" : "Get your personalised catalogue"}</LeadButton>
    : added ? <Link className="btn btn-x" href="/cart">View cart</Link>
      : orderable ? <button className="btn btn-x" type="submit">Add to cart</button>
        : <a className="btn btn-x" href="#contact">Contact us</a>;

  return (
    <form onSubmit={add} noValidate>
     <div className="conf">
      <div className="gal">
        <figure className="box gal-in">
          {!mine && <DesignDots designs={designs} value={choice.designId} onChange={(d) => setChoice({ designId: d, itemId: null })} subject={p.name} />}
          <Mockup category={p.category} priority sizes="(max-width: 900px) 92vw, 560px" isPrivate={!!mine}
            src={mine?.imageUrl ?? dyed ?? design?.imageUrl ?? null}
            alt={mine ? `${mine.title}, prepared for you` : `Illustration of the ${design?.name} design${dyed && swatch ? ` on ${colourLabel(swatch.name)}` : ""}`} />
          <figcaption>
            {mine ? <><b>{mine.title}</b>{mine.note && <> {mine.note}</>}</>
              : design ? `Illustration of the ${design.name} design, not a photo of the finished product.`
                : "There is no ready-made design for this product yet."}
          </figcaption>
        </figure>
        {p.colours.length > 0 && (
          <div className="box now">
            <i className={swatch ? "sw" : "sw sw-0"} style={swatch && { background: swatch.hex }} aria-hidden="true" />
            <p>
              <b>{swatch ? colourLabel(swatch.name) : "No colour chosen yet"}</b>
              <small>{fixed ? "Your design was made for this colour."
                : !swatch ? (mine ? "Pick one from the pictures." : "Pick one to see it on the product.")
                : /camo/i.test(swatch.name) ? "Shown as a plain colour. The real fabric has a camouflage pattern."
                : dyed ? "Real fabric can look slightly different from the screen."
                : <>Your design picture doesn&rsquo;t change with the colour. Go by this swatch.</>}</small>
            </p>
          </div>
        )}
      </div>

      <div className="opts">
        <div className="intro">
          {clientId !== null && <p className="kindtag">{mine ? "Personalised" : "Generic"}</p>}
          <h1>{p.name}</h1>
          <p className="intro-m">{p.material}</p>
          <p className="intro-p">{range ? <>{range[0]} <small>{range[1]}</small></> : "Price on request"}</p>
          {setup && <p className="intro-s">Plus {formatCAD(setup.priceCents)} {setup.label.charAt(0).toLowerCase() + setup.label.slice(1)}, charged once, whatever the quantity.</p>}
          <p className="intro-t"><Icon name="clock" size={18} />
            {/\d/.test(p.turnaround) ? <>Production: {businessDays(p.turnaround)}, before shipping</> : <>Production time: {p.turnaround.toLowerCase()}</>}
          </p>
        </div>

        {designs.length + own.length > 1 && step("Pick a design", "design", (
          <>
            {own.length > 0 && <p className="picks-k">Personalised for you</p>}
            {own.length > 0 && <div className="picks picks-3">{own.map((i) => pick({ designId: null, itemId: i.id }, i.title, "", i.imageUrl))}</div>}
            {own.length > 0 && designs.length > 0 && <p className="picks-k">Generic</p>}
            {designs.length > 0 && (
              <div className="picks picks-3">
                {designs.map((d) => pick({ designId: d.id, itemId: null }, d.name, d.description, d.imageUrl))}
              </div>
            )}
          </>
        ))}

        {p.colours.length > 0 && !fixed && step(p.colours.length > 1 ? "Choose a colour" : "Colour", "colour", (
          <div className="cols">
            {p.colours.map((c) => (
              <label key={c.name}>
                <input type="radio" name="colour" checked={colour === c.name} onChange={() => { setColour(c.name); clear("colour"); }} />
                <span>{tile(c.hex) ? <Mockup category={p.category} src={tile(c.hex)} alt="" sizes="150px" /> : <i className="sw" style={{ background: c.hex }} aria-hidden="true" />}{colourLabel(c.name)}</span>
              </label>
            ))}
          </div>
        ))}

        {p.mode === "unit" && step(p.variants.length > 1 ? "Sizes and quantities" : "Quantity", "items", (
          <ul className="sizes">
            {p.variants.map((v) => {
              const label = v.options.join(", ");
              return (
                <li key={v.id}>
                  <label htmlFor={id(`q${v.id}`)}><b>{label}</b> <small>{priceText(p, v)}</small></label>
                  <Stepper id={id(`q${v.id}`)} label={label} value={unitQty[v.id] ?? ""} onChange={(s) => { setUnitQty({ ...unitQty, [v.id]: s }); clear("items"); }} />
                </li>
              );
            })}
          </ul>
        ))}
        {p.mode === "batch" && step("Options and quantity", "items", <BatchPicker product={p} value={batchId} onChange={setBatchId} />)}
        {p.mode === "quote" && clientId !== null && step("Quantity", "items", (
          <div className="fld fld-q">
            <label htmlFor={id("qq")}>How many do you need?</label>
            <Stepper id={id("qq")} label={p.name} value={quoteQty} onChange={(s) => { setQuoteQty(s); clear("items"); }} />
            <p className="hint">This product is priced for each request. Our team sends you the price.</p>
          </div>
        ))}

        {clientId !== null && step("Notes for this item", "notes", (
          <div className="fld">
            <label className="sr" htmlFor={id("n")}>Notes for this item (optional)</label>
            <textarea id={id("n")} rows={3} maxLength={1000} value={notes} aria-describedby={id("nh")} onChange={(e) => setNotes(e.target.value)} />
            <p className="hint" id={id("nh")}>
              Optional. {p.mode === "quote" ? `Tell us the size${p.optionLabels.length ? ` and ${p.optionLabels.join(" and ").toLowerCase()}` : ""} you need.` : "Anything we should know about this item."}
            </p>
          </div>
        ))}

        <section className="box final" aria-labelledby={id("sum")}>
          {added ? (
            <>
              <h2 id={id("sum")} ref={addedRef} tabIndex={-1}>Added to your cart</h2>
              <p className="final-p">Nothing is sent yet. Send your request from the cart when you have everything you need.</p>
              <button className="txt" type="button" onClick={() => { setAdded(false); setUnitQty({}); setQuoteQty(""); setNotes(""); }}>Add another</button>
            </>
          ) : (
            <>
              <h2 id={id("sum")}>{clientId === null ? "Want this with your branding?" : "Your selection"}</h2>
              {clientId === null && <p className="final-p">Orders go through a private client login. Answer five quick questions, and we&rsquo;ll contact you to plan your catalogue. Or <a href={BOOK_A_CALL}>book a call</a>.</p>}
              {(clientId !== null || p.mode !== "quote") && (
                <dl className="sum" aria-live="polite">
                  <div><dt>Quantity</dt><dd>{items.length ? lineSummary(p, items) : "None yet"}</dd></div>
                  {setup && pieceCents !== null && <div><dt>Items</dt><dd>{formatCAD(pieceCents)}</dd></div>}
                  {setup && <div><dt>{setup.label}</dt><dd>{formatCAD(setup.priceCents)}</dd></div>}
                  <div className="sum-t"><dt>Total so far</dt><dd>{amount}</dd></div>
                  <div className="sum-n"><dt>Not included yet</dt><dd>shipping and taxes</dd></div>
                </dl>
              )}
              {errors.form && <p className="err" role="alert">{errors.form}</p>}
              {clientId !== null && !orderable && <p className="final-p">Ask us to design one for you, and it will appear in your catalogue.</p>}
            </>
          )}
          <div className="wide-only">{action(false)}</div>
        </section>
      </div>
     </div>
     <div className="bar">
       {(clientId !== null || p.mode !== "quote") && <p>{p.mode !== "quote" && !added && cents !== null && <small>Total so far</small>}<b>{added ? "In your cart" : amount}</b></p>}
       {action(true)}
     </div>
    </form>
  );
}
