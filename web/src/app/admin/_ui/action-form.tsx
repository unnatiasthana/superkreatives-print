"use client";
import { startTransition, useActionState, type ReactNode } from "react";
import type { FormState } from "../actions";
import s from "../admin.module.css";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string; quiet?: boolean; confirm?: string; className?: string; children?: ReactNode;
};

/** A form that keeps what was typed when saving fails, and reports the result next to the button. */
export function ActionForm({ action, submit, quiet, confirm, className, children }: Props) {
  const [state, dispatch, pending] = useActionState(action, null);
  return (
    <form action={dispatch} className={className} onSubmit={(event) => {
      event.preventDefault(); // React would otherwise reset the fields after every submit
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(event.currentTarget);
      startTransition(() => dispatch(data));
    }}>
      {children}
      <div className={s.formFoot}>
        <button className={quiet ? s.buttonQuiet : s.button} disabled={pending}>{pending ? "Saving…" : submit}</button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function Result({ state }: { state: { ok: boolean; message: string; details?: string[] } | null }) {
  return (
    <div role="status" className={state?.ok ? s.resultOk : s.resultBad}>
      {state && <p>{state.message}</p>}
      {state?.details && <ul>{state.details.map((d) => <li key={d}>{d}</li>)}</ul>}
    </div>
  );
}
