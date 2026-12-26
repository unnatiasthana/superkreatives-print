import { formatCAD, type Quote } from "@/lib/contract";

export const NEXT_STEPS =
  "We check your request, confirm any missing prices and shipping with you, and arrange payment before anything is made.";

/** The one way totals are written: a full "Total before tax", or "Total so far" plus what is missing from it. */
export function totalOf({ lineCents, itemsCents, shippingCents, totalCents }: Quote) {
  const unpriced = lineCents.filter((c) => c === null).length;
  const known = lineCents.reduce<number>((sum, c) => sum + (c ?? 0), 0);
  const missing = [
    shippingCents === null && "shipping", "taxes",
    unpriced && (unpriced === 1 ? "1 item we price for you" : `${unpriced} items we price for you`),
  ].filter(Boolean) as string[];
  const complete = totalCents !== null;
  return {
    label: complete ? "Total before tax" : "Total so far",
    cents: totalCents ?? (itemsCents ?? known) + (shippingCents ?? 0),
    missing: missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0],
  };
}

export type Setup = { label: string; cents: number };

export function Totals({ quote, setup = [] }: { quote: Quote; setup?: Setup[] }) {
  const t = totalOf(quote);
  const setupCents = setup.reduce((sum, s) => sum + s.cents, 0);
  return (
    <>
      <div><dt>Items</dt><dd>{formatCAD(t.cents - (quote.shippingCents ?? 0) - setupCents)}</dd></div>
      {[...new Set(setup.map((s) => s.label))].map((label) => {
        const same = setup.filter((s) => s.label === label);
        return <div key={label}><dt>{label}{same.length > 1 && ` (${same.length} items)`}</dt><dd>{formatCAD(same.reduce((sum, s) => sum + s.cents, 0))}</dd></div>;
      })}
      {quote.shippingCents !== null
        ? <div><dt>Shipping</dt><dd>{formatCAD(quote.shippingCents)}</dd></div>
        : <div><dt>Shipping</dt><dd>Shipping confirmed by our team</dd></div>}
      <div className="sum-t"><dt>{t.label}</dt><dd>{formatCAD(t.cents)}</dd></div>
      <div className="sum-n"><dt>Not included yet</dt><dd>{t.missing}</dd></div>
    </>
  );
}
