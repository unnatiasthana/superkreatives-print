"use client";
import { startTransition, useActionState } from "react";
import { formatCAD } from "@/lib/contract";
import { bulkAction } from "../actions";
import s from "../admin.module.css";
import { Result } from "./action-form";

const money = (cents: number | null) => (cents === null ? "none" : formatCAD(cents));

export function BulkForm() {
  const [state, dispatch, pending] = useActionState(bulkAction, null);
  const preview = state?.preview;
  const canApply = state?.ok && preview && preview.rows.length + preview.unchangedIds.length > 0;
  return (
    <form action={dispatch} onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
      startTransition(() => dispatch(data));
    }}>
      <label className={s.field}>
        <span>Price list</span>
        <textarea name="rows" rows={10} required spellCheck={false} className={s.code}
          placeholder={"id,product,options,qty,regular,account\n1,product-name,Small,1,10.00,8.00"} />
      </label>
      <div className={s.formFoot}>
        <button className={canApply ? s.buttonQuiet : s.button} name="step" value="preview" disabled={pending}>Preview changes</button>
        <Result state={state} />
      </div>
      {preview && preview.errors.length > 0 && <ul className={s.errorList}>{preview.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {canApply && (
        <>
          <input type="hidden" name="token" value={preview.token} />
          {preview.rows.length > 0 && (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th>Item</th><th className={s.num}>Regular cost</th><th className={s.num}>Account cost</th>
                  <th className={s.num}>Customer price</th></tr></thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.variantId}>
                      <td><strong>{r.productName}</strong><br />{r.label}{r.note && <span className={s.warnText}>{r.note}</span>}</td>
                      <OldNew from={r.from.regularCents} to={r.to.regularCents} />
                      <OldNew from={r.from.accountCents} to={r.to.accountCents} />
                      <OldNew from={r.oldPriceCents} to={r.newPriceCents} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.unchangedIds.length > 0 && (
            <label className={s.check}>
              <input type="checkbox" name="confirmUnchanged" value="yes" />
              I checked the {preview.unchangedIds.length} unchanged rows on the supplier site too. Mark them as checked today.
            </label>
          )}
          <div className={s.formFoot}>
            <button className={s.button} name="step" value="apply" disabled={pending}>Apply these changes</button>
          </div>
        </>
      )}
    </form>
  );
}

function OldNew({ from, to }: { from: number | null; to: number | null }) {
  if (from === to) return <td className={s.num}>{money(to)}</td>;
  return <td className={s.num}><del>{money(from)}</del> <strong>{money(to)}</strong></td>;
}
