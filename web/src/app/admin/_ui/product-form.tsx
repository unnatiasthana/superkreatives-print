"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { CATEGORIES } from "@/lib/contract";
import type { ProductForm as Product, VariantForm } from "@/lib/admin-products";
import { saveProductAction, type SaveState } from "../actions";
import s from "../admin.module.css";
import { Result } from "./action-form";

const MODES = [["unit", "Per piece", "Any quantity, such as T-shirts"], ["batch", "Per batch", "Fixed quantities, such as 50 notepads"],
  ["quote", "By quote", "No price shown; you enter the cost on each order"]] as const;
const EMPTY: Product = {
  name: "", category: "", material: "", mode: "unit", turnaround: "", sourceUrl: "", colours: [], optionLabels: ["Size"], variants: [], setup: null, removed: [],
};

/** `slug` is null for a new product. The fields start again from the saved values after each save; the message stays. */
export function ProductForm({ slug, product = EMPTY }: { slug: string | null; product?: Product }) {
  const [state, setState] = useState<SaveState>(null);
  return <Fields key={JSON.stringify(product)} slug={slug} product={product} state={state} setState={setState} />;
}

type FieldsProps = { slug: string | null; product: Product; state: SaveState; setState: (state: SaveState) => void };

function Fields({ slug, product, state, setState }: FieldsProps) {
  const router = useRouter();
  const nextKey = useRef(product.variants.length + product.colours.length);
  const [text, setText] = useState({ ...product, labels: product.optionLabels.join(", ") });
  const [colours, setColours] = useState(() => product.colours.map((c, i) => ({ ...c, key: i })));
  const [variants, setVariants] = useState(() => product.variants.map((v, i) => ({ ...v, key: product.colours.length + i })));
  const [setup, setSetup] = useState(product.setup);
  const [removed, setRemoved] = useState<number[]>([]);
  const [pending, setPending] = useState(false);
  const labels = text.labels.split(",").map((l) => l.trim()).filter(Boolean);

  const input = (name: "name" | "material" | "turnaround" | "sourceUrl" | "labels", label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={s.field}><span>{label}</span>
      <input value={text[name]} onChange={(e) => setText({ ...text, [name]: e.target.value })} {...extra} /></label>
  );
  const editVariant = (key: number, values: Partial<VariantForm>) => setVariants((all) => all.map((v) => (v.key === key ? { ...v, ...values } : v)));

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const { name, category, material, mode, turnaround, sourceUrl } = text;
      const result = await saveProductAction(slug, {
        name, category, material, mode, turnaround, sourceUrl, optionLabels: labels, removed, setup,
        colours: colours.map((c) => ({ name: c.name, hex: c.hex })),
        variants: variants.map(({ id, options, qty, regular, account, was }) => ({ id, options, qty, regular, account, was })),
      });
      setState(result);
      if (result?.ok && slug === null) router.push(`/admin/products/${result.slug}`);
      else if (result?.ok) router.refresh();
    } catch {
      setState({ ok: false, message: "Something went wrong. Please try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className={s.stack}>
      <div className={s.fieldRow}>
        {input("name", "Name", { required: true, maxLength: 160 })}
        <label className={s.field}><span>Category</span>
          <select required value={text.category} onChange={(e) => setText({ ...text, category: e.target.value })}>
            <option value="" disabled>Choose a category</option>{CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        {input("material", "Material (optional)", { maxLength: 160 })}
        {input("turnaround", "Production time", { required: true, maxLength: 160, placeholder: "3 - 5 Business Days" })}
        {input("sourceUrl", "Supplier link (only you see this)", { type: "url", placeholder: "https://" })}
      </div>
      <fieldset className={s.radios}>
        <legend>How it is priced</legend>
        {MODES.map(([value, label, help]) => (
          <label key={value} className={s.check}><input type="radio" name="mode" checked={text.mode === value} onChange={() => setText({ ...text, mode: value })} />
            <span><strong>{label}</strong><br />{help}</span></label>
        ))}
      </fieldset>

      <h3>Colours</h3>
      <div className={s.colourRows}>
        {colours.map((c) => (
          <div key={c.key}>
            <input type="color" value={c.hex} aria-label={`Shade of ${c.name || "new colour"}`}
              onChange={(e) => setColours(colours.map((x) => (x.key === c.key ? { ...x, hex: e.target.value } : x)))} />
            <input value={c.name} placeholder="Colour name" aria-label="Colour name" maxLength={60}
              onChange={(e) => setColours(colours.map((x) => (x.key === c.key ? { ...x, name: e.target.value } : x)))} />
            <button type="button" className={s.buttonQuiet} aria-label={`Remove colour ${c.name}`} onClick={() => setColours(colours.filter((x) => x.key !== c.key))}>✕</button>
          </div>
        ))}
      </div>
      <button type="button" className={s.buttonQuiet} onClick={() => setColours([...colours, { name: "", hex: "#000000", key: nextKey.current++ }])}>+ Add colour</button>

      {text.mode !== "quote" && (
        <>
          <h3>Options and costs</h3>
          {input("labels", "Option names, separated by commas", { placeholder: "Size" })}
          {variants.length > 0 && (
            <div className={s.tableWrap}><table className={s.table}>
              <thead><tr>{labels.map((l, i) => <th key={i}>{l}</th>)}{text.mode === "batch" && <th>Pieces</th>}<th>Regular cost ($)</th><th>Account cost ($)</th><th></th></tr></thead>
              <tbody>{variants.map((v, row) => (
                <tr key={v.key}>
                  {labels.map((l, i) => <td key={i}><input className={s.cellInput} value={v.options[i] ?? ""} aria-label={`${l}, row ${row + 1}`}
                    onChange={(e) => editVariant(v.key, { options: labels.map((_, n) => (n === i ? e.target.value : v.options[n] ?? "")) })} /></td>)}
                  {text.mode === "batch" && <td><input className={s.moneyInput} inputMode="numeric" value={v.qty} aria-label={`Pieces, row ${row + 1}`} onChange={(e) => editVariant(v.key, { qty: e.target.value })} /></td>}
                  <td><input className={s.moneyInput} inputMode="decimal" value={v.regular} aria-label={`Regular cost, row ${row + 1}`} onChange={(e) => editVariant(v.key, { regular: e.target.value })} /></td>
                  <td><input className={s.moneyInput} inputMode="decimal" value={v.account} aria-label={`Account cost, row ${row + 1}`} onChange={(e) => editVariant(v.key, { account: e.target.value })} /></td>
                  <td><button type="button" className={s.buttonQuiet} aria-label={`Remove row ${row + 1}`} onClick={() => {
                    if (v.id !== null) setRemoved([...removed, v.id]);
                    setVariants(variants.filter((x) => x.key !== v.key));
                  }}>✕</button></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <button type="button" className={s.buttonQuiet} onClick={() => setVariants([...variants,
            { id: null, options: labels.map(() => ""), qty: "", regular: "", account: "", was: null, key: nextKey.current++ }])}>+ Add price row</button>
          <h3>One-time setup fee</h3>
          {setup === null ? (
            <button type="button" className={s.buttonQuiet} onClick={() => setSetup({ id: null, options: ["One-time setup"], qty: "1", regular: "", account: "", was: null })}>+ Add setup fee</button>
          ) : (
            <div className={s.fieldRow}>
              <label className={s.field}><span>What customers read</span>
                <input value={setup.options[0]} maxLength={80} onChange={(e) => setSetup({ ...setup, options: [e.target.value] })} /></label>
              <label className={s.field}><span>Regular cost ($)</span>
                <input inputMode="decimal" value={setup.regular} onChange={(e) => setSetup({ ...setup, regular: e.target.value })} /></label>
              <label className={s.field}><span>Account cost ($)</span>
                <input inputMode="decimal" value={setup.account} onChange={(e) => setSetup({ ...setup, account: e.target.value })} /></label>
              <button type="button" className={s.buttonQuiet} onClick={() => {
                if (setup.id !== null) setRemoved([...removed, setup.id]);
                setSetup(null);
              }}>Remove setup fee</button>
            </div>
          )}
          <p className={s.hint}>A setup fee is charged once for each cart line, whatever the quantity.</p>
          <p className={s.hint}>Enter what you pay. Commission is added for you, and customers never see these costs. Leave the account cost empty if you have no discount.</p>
        </>
      )}
      <div className={s.formFoot}><button className={s.button} disabled={pending}>{pending ? "Saving…" : "Save product"}</button><Result state={state} /></div>
    </form>
  );
}
