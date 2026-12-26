"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import s from "../admin.module.css";
import { fileProblem, FilePicker, sendImage } from "./files";

export type UploadProduct = { slug: string; name: string; category: string; colours: string[]; requested: boolean };
type Props = { target: "design"; productSlug: string } | { target: "catalogue"; clientId: number; products: UploadProduct[] };
type Row = {
  key: number; file: File; preview: string; productSlug: string; suggested: boolean; title: string; note: string; colour: string;
  status: "waiting" | "saving" | "failed"; message: string;
};

const WORDS: [RegExp, string][] = [
  [/hoodie/, "hoodies"], [/t-?shirt|tee/, "t-shirts"], [/tote|bag/, "bags"], [/tumbler/, "tumblers"], [/bottle/, "bottles"],
  [/calendar/, "calendars"], [/note-?pad/, "notepads"], [/key-?(chain|ring)/, "keychains"], [/sticker|decal|label/, "stickers"],
];

/** Guesses the product from the file name, preferring ones the client asked for. */
function suggest(fileName: string, products: UploadProduct[]): string {
  const category = WORDS.find(([pattern]) => pattern.test(fileName.toLowerCase()))?.[1];
  const matches = products.filter((p) => p.category === category);
  return (matches.find((p) => p.requested) ?? matches[0])?.slug ?? "";
}

/** Several images at once, one row each. A row that fails stays, with its reason, and the others are still saved. */
export function Uploader(props: Props) {
  const router = useRouter();
  const nextKey = useRef(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const products = props.target === "catalogue" ? props.products : [];

  const change = (key: number, values: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...values } : r)));
  const drop = (row: Row) => { URL.revokeObjectURL(row.preview); setRows((all) => all.filter((r) => r.key !== row.key)); };

  function add(files: File[]) {
    setMessage(null);
    const added = files.map((file): Row => {
      const productSlug = props.target === "design" ? props.productSlug : suggest(file.name, products);
      const problem = fileProblem(file);
      return {
        key: nextKey.current++, file, preview: URL.createObjectURL(file), productSlug, suggested: props.target === "catalogue" && productSlug !== "",
        title: "", note: "", colour: "", status: problem ? "failed" : "waiting", message: problem ?? "",
      };
    });
    setRows((all) => [...all, ...added]);
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    let saved = 0;
    let failed = 0;
    for (const row of rows) {
      const problem = fileProblem(row.file) ?? (row.productSlug ? null : "Choose a product.");
      if (!problem) change(row.key, { status: "saving", message: "" });
      const result = problem ? { ok: false, message: problem } : await sendImage(row.file, {
        target: props.target, clientId: props.target === "catalogue" ? String(props.clientId) : "",
        productSlug: row.productSlug, title: row.title, note: row.note, colour: row.colour,
      });
      if (result.ok) { saved++; drop(row); } else { failed++; change(row.key, { status: "failed", message: result.message }); }
    }
    setSaving(false);
    setMessage({ ok: failed === 0, text: [saved && `${saved} saved as ${saved === 1 ? "a draft" : "drafts"}.`, failed && `${failed} not saved. See the reason on each row.`].filter(Boolean).join(" ") });
    if (saved) router.refresh();
  }

  const option = (p: UploadProduct) => <option key={p.slug} value={p.slug}>{p.name}</option>;
  const requested = products.filter((p) => p.requested);
  return (
    <div className={s.stack}>
      <FilePicker label="Add designs" onFiles={add} />
      {rows.map((row) => {
        const colours = products.find((p) => p.slug === row.productSlug)?.colours ?? [];
        return (
          <fieldset key={row.key} className={s.uploadRow} disabled={saving}>
            <legend className={s.hidden}>{row.file.name}</legend>
            <span className={s.lineThumb} style={{ backgroundImage: `url(${row.preview})` }} />
            <div className={s.stack}>
              <div className={s.fieldRow}>
                {props.target === "catalogue" && (
                  <label className={s.field}><span>Product {row.suggested && <em className={s.badgeWarn}>Suggested, please check</em>}</span>
                    <select value={row.productSlug} onChange={(e) => change(row.key, { productSlug: e.target.value, suggested: false, colour: "" })}>
                      <option value="">Choose a product</option>
                      {requested.length > 0 && <optgroup label="They asked for">{requested.map(option)}</optgroup>}
                      <optgroup label={requested.length ? "Other products" : "Products"}>{products.filter((p) => !p.requested).map(option)}</optgroup>
                    </select></label>
                )}
                {colours.length > 0 && (
                  <label className={s.field}><span>Colour</span>
                    <select value={row.colour} onChange={(e) => change(row.key, { colour: e.target.value })}>
                      <option value="">Client can choose</option>{colours.map((c) => <option key={c}>{c}</option>)}
                    </select></label>
                )}
                <label className={s.field}><span>Title (optional)</span>
                  <input value={row.title} maxLength={160} onChange={(e) => change(row.key, { title: e.target.value })} /></label>
                <label className={s.field}><span>{props.target === "design" ? "Description" : "Note for the client"} (optional)</span>
                  <input value={row.note} maxLength={1000} onChange={(e) => change(row.key, { note: e.target.value })} /></label>
              </div>
              <div className={s.commands}>
                <small>{row.file.name}</small>
                <span role="status" className={s.resultBad}>{row.status === "saving" ? "Saving…" : row.message}</span>
                <button type="button" className={s.buttonQuiet} onClick={() => drop(row)}>Remove<span className={s.hidden}> {row.file.name}</span></button>
              </div>
            </div>
          </fieldset>
        );
      })}
      <div className={s.formFoot}>
        {rows.length > 0 && <button type="button" className={s.button} disabled={saving} onClick={save}>
          {saving ? "Saving…" : `Save ${rows.length} ${rows.length === 1 ? "draft" : "drafts"}`}</button>}
        <p role="status" className={message?.ok ? s.resultOk : s.resultBad}>{message?.text}</p>
      </div>
    </div>
  );
}

/** Swaps the picture of a saved design. */
export function ReplaceImage({ fields }: { fields: Record<string, string> }) {
  const router = useRouter();
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className={s.stack}>
      <FilePicker label="Replace the image" multiple={false} onFiles={async ([file]) => {
        const problem = fileProblem(file);
        if (problem) return setState({ ok: false, message: problem });
        setState({ ok: true, message: "Uploading…" });
        const result = await sendImage(file, fields);
        setState(result.ok ? { ok: true, message: "Image replaced." } : result);
        if (result.ok) router.refresh();
      }} />
      <p role="status" className={state?.ok ? s.resultOk : s.resultBad}>{state?.message}</p>
    </div>
  );
}
