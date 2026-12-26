"use client";
import { formatCAD, type PublicProduct } from "@/lib/contract";
import { Icon } from "./Icons";
import { pieceName } from "./shop-data";

export const wholeNumber = (s: string | undefined) => { const n = Number(s); return Number.isInteger(n) && n > 0 ? n : 0; };

export function Stepper({ id, label, value, onChange, describedBy }: {
  id: string; label: string; value: string; onChange: (v: string) => void; describedBy?: string;
}) {
  const now = wholeNumber(value);
  return (
    <div className="qty">
      <button type="button" aria-label={`One fewer, ${label}`} disabled={!now} onClick={() => onChange(now > 1 ? String(now - 1) : "")}><Icon name="minus" size={18} /></button>
      <input id={id} inputMode="numeric" autoComplete="off" placeholder="0" maxLength={6} value={value} aria-label={`Quantity, ${label}`}
        aria-describedby={describedBy} onChange={(e) => onChange(e.target.value.trim())} />
      <button type="button" aria-label={`One more, ${label}`} onClick={() => onChange(String(now + 1))}><Icon name="plus" size={18} /></button>
    </div>
  );
}

export const sameOptions = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Batch products: pick each option, then one of the fixed quantities offered for that combination. */
export function BatchPicker({ product: p, value, onChange }: { product: PublicProduct; value: number | null; onChange: (id: number) => void }) {
  const current = p.variants.find((v) => v.id === value) ?? p.variants[0];
  if (!current) return <p>This product has no options available right now.</p>;
  const tiers = p.variants.filter((v) => sameOptions(v.options, current.options)).sort((a, b) => a.qty - b.qty);
  const pick = (index: number, option: string) => {
    const wanted = current.options.map((o, i) => (i === index ? option : o));
    const exact = p.variants.filter((v) => sameOptions(v.options, wanted));
    const pool = exact.length ? exact : p.variants.filter((v) => v.options[index] === option);
    const next = pool.find((v) => v.qty === current.qty) ?? pool[0];
    if (next) onChange(next.id);
  };
  return (
    <>
      {p.optionLabels.map((label, i) => (
        <div className="pills" role="radiogroup" aria-label={label} key={label}>
          <p aria-hidden="true">{label}</p>
          <div>
            {[...new Set(p.variants.flatMap((v) => v.options[i] ?? []))].map((v) => (
              <label key={v}><input type="radio" name={`opt-${i}`} checked={current.options[i] === v} onChange={() => pick(i, v)} /><span>{v}</span></label>
            ))}
          </div>
        </div>
      ))}
      <div className="pills" role="radiogroup" aria-label="Quantity">
        <p aria-hidden="true">Quantity</p>
        <div className="tiers">
          {tiers.map((v) => (
            <label key={v.id}>
              <input type="radio" name="tier" checked={v.id === current.id} onChange={() => onChange(v.id)} />
              <span>
                <b>{v.qty.toLocaleString("en-CA")} {pieceName(p)}</b>
                <em>{v.priceCents === null ? "Priced by our team" : formatCAD(v.priceCents)}</em>
                {v.priceCents !== null && <small>({formatCAD(v.priceCents / v.qty)} each)</small>}
              </span>
            </label>
          ))}
        </div>
      </div>
    </>
  );
}
