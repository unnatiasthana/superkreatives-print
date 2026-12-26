"use client";
import { useId, useState, type ReactNode } from "react";
import { CATEGORIES, type PublicProduct } from "@/lib/contract";
import { Icon } from "./Icons";
import { brandOf, colourFamily, FAMILY_LIST, isPriced, materialOf } from "./shop-data";

export type ListKey = "type" | "brand" | "material" | "colour";
export type FilterState = Record<ListKey, string[]> & {
  min: number | null; max: number | null; show: "" | "priced" | "quote"; q: string;
};

export const matches = (p: PublicProduct, f: FilterState) => {
  if (f.type.length && !f.type.includes(p.category)) return false;
  if (f.brand.length && !f.brand.includes(brandOf(p) ?? "")) return false;
  if (f.material.length && !f.material.includes(materialOf(p) ?? "")) return false;
  if (f.colour.length && !p.colours.some((c) => f.colour.includes(colourFamily(c)))) return false;
  if (f.show && (f.show === "priced") !== isPriced(p)) return false;
  if (f.min !== null || f.max !== null) {
    if (!isPriced(p)) return false;
    if (f.min !== null && p.fromCents! < f.min * 100) return false;
    if (f.max !== null && p.fromCents! > f.max * 100) return false;
  }
  const hay = `${p.name} ${p.material} ${p.category}`.toLowerCase();
  return f.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
};

type Props = {
  products: PublicProduct[]; state: FilterState;
  toggle: (key: ListKey, value: string) => void;
  setShow: (v: FilterState["show"]) => void;
  setPrice: (min: number | null, max: number | null) => void;
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const id = useId();
  return (
    <section className="fsec">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {title}<Icon name="chevron" size={18} />
        </button>
      </h3>
      <div id={id} hidden={!open}>{children}</div>
    </section>
  );
}

const Check = ({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) => (
  <label className="chk">
    <input type="checkbox" checked={checked} onChange={onChange} />
    <span>{children}</span>
  </label>
);

export function FilterSections({ products, state, toggle, setShow, setPrice }: Props) {
  const count = (fn: (p: PublicProduct) => string | null) => {
    const m = new Map<string, number>();
    for (const p of products) { const k = fn(p); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return m;
  };
  const types = count((p) => p.category);
  const families = new Set(products.flatMap((p) => p.colours.map(colourFamily)));
  const group = (key: ListKey, entries: [string, string, number][]) => (
    <div className={key === "type" ? "chks chks-2" : "chks"}>
      {entries.map(([value, label, n]) => (
        <Check key={value} checked={state[key].includes(value)} onChange={() => toggle(key, value)}>
          {label} <small>({n})</small>
        </Check>
      ))}
    </div>
  );
  const same = (m: Map<string, number>) => [...m].map(([k, n]) => [k, k, n] as [string, string, number]);
  const priced = products.filter(isPriced).length;

  return (
    <>
      <Section title="Product type">
        {group("type", CATEGORIES.filter(([s]) => types.has(s)).map(([s, l]) => [s, l, types.get(s)!]))}
      </Section>
      <Section title="Brand">{group("brand", same(count(brandOf)))}</Section>
      <Section title="Starting price">
        <PriceRange products={products} min={state.min} max={state.max} setPrice={setPrice} />
      </Section>
      <Section title="Colours">
        <div className="fams">
          {FAMILY_LIST.filter(([f]) => families.has(f)).map(([f, hex]) => (
            <label key={f}>
              <input type="checkbox" checked={state.colour.includes(f)} onChange={() => toggle("colour", f)} />
              <i style={{ background: hex }} aria-hidden="true" />
              <span>{f}</span>
            </label>
          ))}
        </div>
      </Section>
      <Section title="Material">{group("material", same(count(materialOf)))}</Section>
      <Section title="Availability">
        <div className="chks">
          <Check checked={state.show === "priced"} onChange={() => setShow(state.show === "priced" ? "" : "priced")}>
            Priced <small>({priced})</small>
          </Check>
          <Check checked={state.show === "quote"} onChange={() => setShow(state.show === "quote" ? "" : "quote")}>
            Request a quote <small>({products.length - priced})</small>
          </Check>
        </div>
      </Section>
    </>
  );
}

const BARS = 16;

function PriceRange({ products, min, max, setPrice }: Pick<Props, "products" | "setPrice"> & {
  min: number | null; max: number | null;
}) {
  const id = useId();
  const prices = products.filter(isPriced).map((p) => p.fromCents! / 100);
  const top = Math.max(10, Math.ceil(Math.max(0, ...prices) / 10) * 10);
  const lo = Math.min(min ?? 0, top), hi = Math.min(max ?? top, top);
  const bars = Array.from({ length: BARS }, (_, i) =>
    prices.filter((v) => Math.min(BARS - 1, Math.floor((v / top) * BARS)) === i).length);
  const peak = Math.max(1, ...bars);
  const setLo = (v: number) => setPrice(v <= 0 ? null : Math.min(v, hi), max);
  const setHi = (v: number) => setPrice(min, v >= top ? null : Math.max(v, lo));

  return (
    <>
      <div className="pr-in">
        <PriceBox key={`a${min}`} id={`${id}a`} label="From" value={min} placeholder="0" commit={(v) => setPrice(v, max)} />
        <PriceBox key={`b${max}`} id={`${id}b`} label="To" value={max} placeholder={String(top)} commit={(v) => setPrice(min, v)} />
      </div>
      <div className="pr" style={{ "--lo": `${(lo / top) * 100}%`, "--hi": `${(hi / top) * 100}%` } as React.CSSProperties}>
        <div className="pr-bars" aria-hidden="true">
          {bars.map((n, i) => <i key={i} style={{ height: n ? `${18 + (n / peak) * 82}%` : 0 }} />)}
        </div>
        <input type="range" min={0} max={top} value={lo} aria-label="Lowest starting price"
          aria-valuetext={`$${lo}`} onChange={(e) => setLo(+e.target.value)} />
        <input type="range" min={0} max={top} value={hi} aria-label="Highest starting price"
          aria-valuetext={`$${hi}`} onChange={(e) => setHi(+e.target.value)} />
      </div>
      <p className="fnote">Per piece, pack or smallest batch. Quote items have no price, so a price range hides them.</p>
    </>
  );
}

function PriceBox({ id, label, value, placeholder, commit }: {
  id: string; label: string; value: number | null; placeholder: string; commit: (v: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const done = () => {
    const n = Number(text);
    const next = text.trim() === "" || !Number.isFinite(n) || n < 0 ? null : n;
    setText(next === null ? "" : String(next));
    if (next !== value) commit(next);
  };
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <span className="money">
        <input id={id} inputMode="decimal" placeholder={placeholder} value={text} onBlur={done}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") done(); }} />
      </span>
    </div>
  );
}
