"use client";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LeadInput } from "@/lib/contract";
import { submitLead } from "@/lib/leads";
import { Icon } from "./Icons";
import { BOOK_A_CALL, categoryName, EMAIL } from "./shop-data";

/** Opens the "Get your personalised catalogue" form. It only ever opens from a click. */
export function LeadButton({ children, className = "btn", categories, chosen = [] }: {
  children: ReactNode; className?: string; categories: string[]; chosen?: string[];
}) {
  const uid = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const [opened, setOpened] = useState(0);
  const [form, setForm] = useState<LeadInput>({ name: "", company: "", email: "", reference: "", categories: chosen, fax: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [thanks, setThanks] = useState<string | null>(null);

  useEffect(() => {
    if (!opened || dialog.current?.open) return;
    dialog.current?.showModal();
    title.current?.focus();
  }, [opened]);
  useEffect(() => { if (thanks !== null) title.current?.focus(); }, [thanks]);
  useEffect(() => {
    if (attempt) (dialog.current?.querySelector<HTMLElement>("[aria-invalid=true]") ?? alert.current)?.focus();
  }, [attempt]);

  const id = (k: string) => `${uid}-${k}`;
  const close = () => dialog.current?.close();
  const fail = (e: Record<string, string>) => { setErrors(e); setAttempt((n) => n + 1); };
  const set = (patch: Partial<LeadInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };

  async function send(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSending(true);
    try {
      const result = await submitLead(form);
      if (result.ok) { setErrors({}); setThanks(form.name.trim()); } else fail(result.errors);
    } catch {
      fail({ form: `We couldn't send this. Check your connection and try again, or email ${EMAIL}.` });
    } finally {
      lock.current = false;
      setSending(false);
    }
  }

  const text = (key: "name" | "company" | "email" | "reference", label: string, autoComplete: string, hint?: string) => (
    <div className="fld">
      <label htmlFor={id(key)}>{label}</label>
      <input id={id(key)} name={key} type={key === "email" ? "email" : "text"} autoComplete={autoComplete} value={form[key]}
        aria-required={key !== "reference"} aria-invalid={!!errors[key]}
        aria-describedby={[hint && id(`${key}-h`), errors[key] && id(`${key}-e`)].filter(Boolean).join(" ") || undefined}
        onChange={(e) => set({ [key]: e.target.value })} />
      {hint && <p className="hint" id={id(`${key}-h`)}>{hint}</p>}
      {errors[key] && <p className="err" id={id(`${key}-e`)}>{errors[key]}</p>}
    </div>
  );
  // Anything that does not belong to a visible question still has to be shown.
  const other = Object.entries(errors).find(([k]) => !["name", "company", "email", "reference", "categories"].includes(k))?.[1];

  return (
    <>
      <button className={className} type="button" aria-haspopup="dialog" onClick={() => setOpened((n) => n + 1)}>{children}</button>
      {/* A portal, because this button can sit inside a page form and forms cannot nest. */}
      {opened > 0 && createPortal(<dialog ref={dialog} className="lead" aria-labelledby={id("t")} onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        onClose={() => { if (thanks !== null) { setThanks(null); setForm({ name: "", company: "", email: "", reference: "", categories: chosen, fax: "" }); } }}>
          <div className="lead-in">
            <button className="icon-b lead-x" type="button" aria-label="Close" onClick={close}><Icon name="close" /></button>
            {thanks !== null ? (
              <>
                <h2 id={id("t")} ref={title} tabIndex={-1}>Thanks, {thanks}.</h2>
                <p>We&rsquo;ll contact you to plan your catalogue.</p>
                <button className="btn" type="button" onClick={close}>Keep browsing</button>
              </>
            ) : (
              // This form sits inside a page form in the React tree, so its submit must not reach that one.
              <form onSubmit={(e) => { e.stopPropagation(); void send(e); }} noValidate>
                <h2 id={id("t")} ref={title} tabIndex={-1}>Get your personalised catalogue</h2>
                <p>Five quick questions. We use your answers to plan designs with you.</p>
                {text("name", "Your name", "name")}
                {text("company", "Company", "organization")}
                {text("email", "Email", "email")}
                {text("reference", "Website or social media", "off", "A link or your @name, so we can match your brand. Optional.")}
                <fieldset className="chips" aria-describedby={errors.categories ? id("categories-e") : undefined}>
                  <legend>What would you like?</legend>
                  <div>
                    {categories.map((c) => (
                      <label key={c}>
                        <input type="checkbox" checked={form.categories.includes(c)}
                          onChange={(e) => set({ categories: e.target.checked ? [...form.categories, c] : form.categories.filter((x) => x !== c) })} />
                        <span>{categoryName(c)}</span>
                      </label>
                    ))}
                  </div>
                  {errors.categories && <p className="err" id={id("categories-e")}>{errors.categories}</p>}
                </fieldset>
                <div className="pot" aria-hidden="true">
                  <label htmlFor={id("w")}>Leave this empty</label>
                  <input id={id("w")} name="fax" tabIndex={-1} autoComplete="off" value={form.fax} onChange={(e) => set({ fax: e.target.value })} />
                </div>
                {other && <p className="err" role="alert" ref={alert} tabIndex={-1}>{other}</p>}
                <button className="btn btn-x" type="submit" aria-disabled={sending}>{sending ? "Sending" : "Send"}</button>
                <p className="lead-alt">Rather talk first? <a href={BOOK_A_CALL}>Book a call</a></p>
              </form>
            )}
          </div>
      </dialog>, document.querySelector(".shop") ?? document.body)}
    </>
  );
}
