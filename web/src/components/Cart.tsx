"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import {
  formatCAD, PROVINCES,
  type CartLineInput, type CatalogueItem, type ClientProfile, type OrderInput, type PublicProduct, type Quote,
} from "@/lib/contract";
import { colourPicture } from "@/lib/garment-url";
import { getCartQuote, submitOrder } from "@/lib/orders";
import { saveCart, useCart, type CartLine } from "./cart-store";
import { Icon } from "./Icons";
import { Mockup } from "./Mockup";
import { sameOptions, Stepper, wholeNumber } from "./Quantity";
import { NEXT_STEPS, totalOf, Totals, type Setup } from "./Totals";
import { colourLabel, EMAIL, lineSummary, PHONE, pieceName } from "./shop-data";

const PROVINCE_NAMES: Record<(typeof PROVINCES)[number], string> = {
  AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador",
  NS: "Nova Scotia", NT: "Northwest Territories", NU: "Nunavut", ON: "Ontario", PE: "Prince Edward Island",
  QC: "Quebec", SK: "Saskatchewan", YT: "Yukon",
};

type Contact = Omit<OrderInput, "lines">;
type Got = { title: string; detail: string; src: string | null; category: string; isPrivate: boolean; cents: number | null };
type Data = { products: PublicProduct[]; catalogue: CatalogueItem[] };

const toInput = (l: CartLine): CartLineInput => ({
  productSlug: l.productSlug, designId: l.designId, catalogueItemId: l.catalogueItemId, colour: l.colour, items: l.items, notes: l.notes,
});

/** Works out whether a stored line can still be ordered. The catalogue may have changed since it was added. */
function resolve(line: CartLine, { products, catalogue }: Data) {
  const product = products.find((p) => p.slug === line.productSlug);
  if (!product) return { line, product: null, item: null, problem: "We no longer offer this product. Remove it to send your request." };
  const item = catalogue.find((i) => i.id === line.catalogueItemId) ?? null;
  const colour = item?.colour ?? line.colour;
  const again = "Remove it, then add it again from the product page.";
  const problem = (line.catalogueItemId !== null ? !item : !product.designs.some((d) => d.id === line.designId))
    ? "This design is no longer available. Remove it, then choose another design."
    : product.colours.length > 0 && !product.colours.some((c) => c.name === colour)
      ? `${colour ? `${colourLabel(colour)} is` : "The colour you chose is"} no longer available. ${again}`
      : line.items.some((i) => (i.variantId === null) !== (product.mode === "quote") || (i.variantId !== null && !product.variants.some((v) => v.id === i.variantId)))
        ? `A size or option you chose is no longer available. ${again}` : null;
  return { line: { ...line, colour }, product, item, problem };
}

export function Cart({ client, ...data }: Data & { client: ClientProfile }) {
  const uid = useId();
  const lines = useCart(client.id);
  const [contact, setContact] = useState<Contact>({
    name: client.name, email: client.email, phone: client.phone, company: client.company,
    addressLine: client.addressLine, city: client.city, province: client.province, postalCode: client.postalCode, notes: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ reference: string; quote: Quote; email: string; got: Got[]; setup: Setup[] } | null>(null);
  const [quoted, setQuoted] = useState<{ key: string; byLine: Record<string, number | null>; quote: Quote } | null>(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const lock = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const resolved = (lines ?? []).map((line) => resolve(line, data));
  const ready = resolved.filter((r) => !r.problem && r.line.items.length);
  const usable = ready.map((r) => r.line);
  const setup: Setup[] = ready.flatMap(({ product: p }) => (p?.setupFee && p.mode !== "quote" ? [{ label: p.setupFee.label, cents: p.setupFee.priceCents }] : []));
  const key = usable.length ? JSON.stringify({ lines: usable, province: contact.province }) : "";

  // Prices always come from the server, for exactly what is in the cart now.
  useEffect(() => {
    if (!key) return;
    let live = true;
    const t = setTimeout(async () => {
      const ask = JSON.parse(key) as { lines: CartLine[]; province: string };
      try {
        const quote = await getCartQuote(ask.lines.map(toInput), ask.province);
        if (!live) return;
        setQuoted({ key, quote, byLine: Object.fromEntries(ask.lines.map((l, i) => [l.key, quote.lineCents[i] ?? null])) });
        setQuoteFailed(false);
      } catch {
        if (live) setQuoteFailed(true);
      }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [key]);

  useEffect(() => { if (attempt) alertRef.current?.focus(); }, [attempt]);
  useEffect(() => { if (done) doneRef.current?.focus(); }, [done]);

  const current = quoted?.key === key ? quoted : null;
  const change = (k: string, patch: Partial<CartLine>) => saveCart(client.id, (all) => all.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  const remove = (k: string) => { saveCart(client.id, (all) => all.filter((l) => l.key !== k)); setErrors({}); };
  const clear = (k: string) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([x]) => x !== k)));
  const id = (k: string) => `${uid}-${k}`;
  const errId = (k: string) => (errors[k] ? id(`${k}-e`) : undefined);
  const err = (k: string) => errors[k] && <p className="err" id={id(`${k}-e`)}>{errors[k]}</p>;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    if (resolved.some((r) => r.problem || !r.line.items.length)) {
      setErrors({ form: "Some items need attention before you can send this. Fix or remove them above." });
      setAttempt((n) => n + 1);
      return;
    }
    lock.current = true;
    setSending(true);
    try {
      const sent = usable.map((l) => l.key);
      const result = await submitOrder({ lines: usable.map(toInput), ...contact });
      if (result.ok) {
        saveCart(client.id, (all) => all.filter((l) => !sent.includes(l.key)));
        setErrors({});
        setDone({ reference: result.reference, quote: result.quote, email: contact.email.trim(),
          setup,
          got: ready.map((x, i) => ({
            title: x.item?.title ?? x.product!.name, src: x.item?.imageUrl ?? genericPicture(x.product, x.line),
            category: x.product!.category, isPrivate: !!x.item, cents: result.quote.lineCents[i] ?? null,
            detail: [x.item ? x.product!.name : null, x.line.colour && colourLabel(x.line.colour), lineSummary(x.product!, x.line.items)].filter(Boolean).join(", "),
          })),
        });
      } else {
        // Line errors arrive by position; name the item so the message still makes sense.
        setErrors(Object.fromEntries(Object.entries(result.errors).map(([k, msg]) => {
          const line = usable[Number(/^lines\.(\d+)\./.exec(k)?.[1] ?? NaN)];
          const r = line && resolved.find((x) => x.line.key === line.key);
          return [k, r ? `${r.item?.title ?? r.product?.name}: ${msg}` : msg];
        })));
        setAttempt((n) => n + 1);
      }
    } catch {
      setErrors({ form: `We couldn't send your request. Check your connection and try again, or email ${EMAIL}.` });
      setAttempt((n) => n + 1);
    } finally {
      lock.current = false;
      setSending(false);
    }
  }

  if (done)
    return (
      <div className="done">
        <div className="box done-in">
          <h1 ref={doneRef} tabIndex={-1}>We have your request</h1>
          <p className="done-ref">Reference number <b>{done.reference}</b></p>
          <ul className="got">
            {done.got.map((g, i) => (
              <li key={i}>
                <Mockup category={g.category} src={g.src} isPrivate={g.isPrivate} alt="" sizes="64px" />
                <div><b>{g.title}</b><p>{g.detail}</p></div>
                <p>{g.cents === null ? "Priced by our team" : formatCAD(g.cents)}</p>
              </li>
            ))}
          </ul>
          <dl className="sum"><Totals quote={done.quote} setup={done.setup} /></dl>
          <h2>What happens next</h2>
          <p>{NEXT_STEPS} We&rsquo;ll use {done.email}.</p>
          <p>Questions? Call {PHONE} and quote your reference number.</p>
          <div className="btns"><Link className="btn" href="/my-requests" onClick={() => setDone(null)}>See my requests</Link><Link className="btn btn-l" href="/products" onClick={() => setDone(null)}>Back to products</Link></div>
        </div>
      </div>
    );

  if (lines === null) return <p className="wait">Loading your cart</p>;
  if (!lines.length)
    return (
      <div className="nf">
        <Icon name="cart" size={72} />
        <h2>Your cart is empty</h2>
        <p>Add products from the generic range or from your own catalogue.</p>
        <div className="btns"><Link className="btn" href="/products">Browse products</Link><Link className="btn btn-l" href="/my-catalogue">My catalogue</Link></div>
      </div>
    );

  const field = (k: keyof Contact, label: string, extra: InputHTMLAttributes<HTMLInputElement> = {}, wide = false) => (
    <div className={wide ? "fld fld-w" : "fld"}>
      <label htmlFor={id(k)}>{label}{k === "company" && <small> (optional)</small>}</label>
      <input id={id(k)} name={k} value={contact[k]} aria-invalid={!!errors[k]} aria-describedby={errId(k)} aria-required={k !== "company"}
        onChange={(e) => { setContact({ ...contact, [k]: e.target.value }); clear(k); }} {...extra} />
      {err(k)}
    </div>
  );
  const total = current && totalOf(current.quote);
  const action = <button className="btn btn-x" type="submit" aria-disabled={sending}>{sending ? "Sending your request" : "Request this order"}</button>;
  const goTo = (k: string) => { const el = document.getElementById(id(k)); el?.focus(); el?.scrollIntoView({ block: "center" }); };

  return (
    <form onSubmit={send} noValidate>
     <div className="cart">
      <div className="opts">
        <ul className="box lines" aria-label="Items in your cart">
          {resolved.map((r) => (
            <Line key={r.line.key} {...r} fixedColour={!!r.item?.colour} cents={current?.byLine[r.line.key] ?? quoted?.byLine[r.line.key]}
              stale={!current} failed={quoteFailed} change={(patch) => change(r.line.key, patch)} remove={() => remove(r.line.key)} />
          ))}
        </ul>

        <fieldset className="box step">
          <legend>Contact and delivery</legend>
          <div className="flds">
            {field("name", "Name", { autoComplete: "name" })}
            {field("company", "Company", { autoComplete: "organization" })}
            {field("email", "Email", { type: "email", autoComplete: "email" })}
            {field("phone", "Phone", { type: "tel", autoComplete: "tel" })}
            {field("addressLine", "Street address", { autoComplete: "street-address" }, true)}
            {field("city", "City", { autoComplete: "address-level2" })}
            <div className="fld">
              <label htmlFor={id("province")}>Province or territory</label>
              <select id={id("province")} name="province" autoComplete="address-level1" value={contact.province} aria-required
                aria-invalid={!!errors.province} aria-describedby={errId("province")}
                onChange={(e) => { setContact({ ...contact, province: e.target.value }); clear("province"); }}>
                <option value="">Choose one</option>
                {PROVINCES.map((code) => <option key={code} value={code}>{PROVINCE_NAMES[code]}</option>)}
              </select>
              {err("province")}
            </div>
            {field("postalCode", "Postal code", { autoComplete: "postal-code", maxLength: 7 })}
            <div className="fld fld-w">
              <label htmlFor={id("notes")}>Notes for the whole request<small> (optional)</small></label>
              <textarea id={id("notes")} rows={3} maxLength={4000} value={contact.notes} aria-invalid={!!errors.notes} aria-describedby={errId("notes")}
                onChange={(e) => { setContact({ ...contact, notes: e.target.value }); clear("notes"); }} />
              {err("notes")}
            </div>
          </div>
        </fieldset>
      </div>

      <section className="box final" aria-labelledby={id("sum")}>
        <h2 id={id("sum")}>Your request</h2>
        <dl className="sum" aria-live="polite" aria-busy={!!key && !current && !quoteFailed}>
          {current ? <Totals quote={current.quote} setup={setup} /> : <div><dt>Items</dt><dd>{quoteFailed ? "Prices could not be loaded" : key ? "Checking prices" : "Nothing ready to send"}</dd></div>}
        </dl>
        {Object.keys(errors).length > 0 && (
          <div className="errs" role="alert" ref={alertRef} tabIndex={-1}>
            <p><b>{errors.form ?? "Check these before sending:"}</b></p>
            <ul>
              {Object.entries(errors).filter(([k]) => k !== "form").map(([k, msg]) => (
                <li key={k}>{k in contact ? <a href={`#${id(k)}`} onClick={(e) => { e.preventDefault(); goTo(k); }}>{msg}</a> : msg}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="wide-only">{action}</div>
        <p className="hint">No payment is taken. {NEXT_STEPS}</p>
      </section>
     </div>
     <div className="bar">
       <p><small>{total?.label ?? ""}</small><b>{total ? formatCAD(total.cents) : quoteFailed ? "No price" : key ? "Checking" : ""}</b></p>
       {action}
     </div>
    </form>
  );
}

/** The chosen generic design, on the chosen colour where we can show it. */
function genericPicture(p: PublicProduct | null, line: CartLine) {
  const src = p?.designs.find((d) => d.id === line.designId)?.imageUrl ?? null;
  return (p && colourPicture(p.category, p.colours.find((c) => c.name === line.colour)?.hex, { src, small: true })) ?? src;
}

function Line({ line, product: p, item, problem, fixedColour, cents, stale, failed, change, remove }: {
  line: CartLine; product: PublicProduct | null; item: CatalogueItem | null; problem: string | null; fixedColour: boolean;
  cents: number | null | undefined; stale: boolean; failed: boolean; change: (patch: Partial<CartLine>) => void; remove: () => void;
}) {
  const uid = useId();
  const name = p?.name ?? line.label ?? "Unavailable product";
  const design = p?.designs.find((d) => d.id === line.designId);
  const src = item?.imageUrl ?? genericPicture(p, line);
  const setQty = (variantId: number | null, text: string) => {
    const quantity = wholeNumber(text);
    const rest = line.items.filter((i) => i.variantId !== variantId);
    const next = quantity ? [...rest, { variantId, quantity }] : rest;
    // Keep sizes in catalogue order.
    const order = p?.variants.map((v) => v.id) ?? [];
    change({ items: next.sort((a, b) => order.indexOf(a.variantId ?? 0) - order.indexOf(b.variantId ?? 0)) });
  };
  const qtyOf = (variantId: number | null) => String(line.items.find((i) => i.variantId === variantId)?.quantity ?? "");
  const batch = p?.mode === "batch" ? p.variants.find((v) => v.id === line.items[0]?.variantId) : undefined;
  const price = problem || !line.items.length ? null : failed && cents === undefined ? "Price unavailable"
    : cents === undefined ? "Checking price" : cents === null ? "Priced by our team" : formatCAD(cents);

  return (
    <li className="line">
      <div className="line-i"><Mockup category={p?.category ?? ""} src={src} alt="" sizes="120px" isPrivate={!!item} /></div>
      <div className="line-b">
        <div className="line-h">
          <div>
            <h2>{item?.title ?? name}</h2>
            <p>{item ? `Personalised, ${name}` : line.catalogueItemId !== null ? "Personalised" : design ? `Generic, ${design.name} design` : "Generic"}</p>
          </div>
          {price && <p className="line-p" aria-busy={stale} data-stale={stale || undefined}>{price}{cents != null && p?.setupFee && <small>includes {formatCAD(p.setupFee.priceCents)} {p.setupFee.label.charAt(0).toLowerCase() + p.setupFee.label.slice(1)}</small>}</p>}
        </div>
        {problem ? <p className="err">{problem}</p> : p && (
          <div className="line-o">
            {fixedColour && line.colour && <p className="line-x"><i className="sw" style={{ background: p.colours.find((c) => c.name === line.colour)?.hex }} aria-hidden="true" />{colourLabel(line.colour)}</p>}
            {p.colours.length > 1 && !fixedColour && (
              <div className="fld line-c">
                <label htmlFor={`${uid}c`}>Colour</label>
                <span><i className="sw" style={{ background: p.colours.find((c) => c.name === line.colour)?.hex }} aria-hidden="true" />
                  <select id={`${uid}c`} value={line.colour ?? ""} onChange={(e) => change({ colour: e.target.value })}>
                    {p.colours.map((c) => <option key={c.name} value={c.name}>{colourLabel(c.name)}</option>)}
                  </select>
                </span>
              </div>
            )}
            {p.mode === "unit" && (
              <ul className="line-s">
                {p.variants.map((v) => (
                  <li key={v.id}><span aria-hidden="true">{v.options.join(", ")}</span><Stepper id={`${uid}${v.id}`} label={`${name}, ${v.options.join(", ")}`} value={qtyOf(v.id)} onChange={(t) => setQty(v.id, t)} /></li>
                ))}
              </ul>
            )}
            {batch && (
              <div className="fld">
                <label htmlFor={`${uid}b`}>Quantity <small>({batch.options.join(", ")})</small></label>
                <select id={`${uid}b`} value={batch.id} onChange={(e) => {
                  const v = p.variants.find((x) => x.id === Number(e.target.value));
                  if (v) change({ items: [{ variantId: v.id, quantity: v.qty }] });
                }}>
                  {p.variants.filter((v) => sameOptions(v.options, batch.options)).sort((a, b) => a.qty - b.qty)
                    .map((v) => <option key={v.id} value={v.id}>{v.qty.toLocaleString("en-CA")} {pieceName(p)}{v.priceCents !== null && `, ${formatCAD(v.priceCents)}`}</option>)}
                </select>
              </div>
            )}
            {p.mode === "quote" && <Stepper id={`${uid}q`} label={name} value={qtyOf(null)} onChange={(t) => setQty(null, t)} />}
            {!line.items.length && <p className="err">Enter a quantity, or remove this item.</p>}
            <div className="fld line-n">
              <label htmlFor={`${uid}n`}>Notes<small> (optional)</small></label>
              <input id={`${uid}n`} maxLength={1000} value={line.notes} onChange={(e) => change({ notes: e.target.value })} />
            </div>
          </div>
        )}
        <button className="txt" type="button" onClick={remove}>Remove<span className="sr"> {item?.title ?? name}</span></button>
      </div>
    </li>
  );
}
