"use client";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { createClientAction, loginLinkAction } from "../actions";
import s from "../admin.module.css";
import { Result } from "./action-form";
import { fileProblem, FilePicker, sendImage } from "./files";

/** Saves the client, then their logo files, then opens the client's page. */
export function IntakeForm({ children, extras }: { children: ReactNode; extras: ReactNode }) {
  const router = useRouter();
  const [logos, setLogos] = useState<File[]>([]);
  const [state, setState] = useState<{ ok: boolean; message: string; details?: string[] } | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      let id = savedId; // set when an earlier try saved the client but not every logo
      if (id === null) {
        const result = await createClientAction(null, form);
        if (!result?.ok || result.id === undefined) return setState(result);
        id = result.id;
        setSavedId(id);
      }
      const failed: { file: File; message: string }[] = [];
      for (const file of logos) {
        const result = await sendImage(file, { target: "logo", clientId: String(id), title: file.name });
        if (!result.ok) failed.push({ file, message: `${file.name}: ${result.message}` });
      }
      if (!failed.length) return router.push(`/admin/clients/${id}`);
      setLogos(failed.map((f) => f.file));
      setState({ ok: false, message: "The client is saved, but these logos are not. Try again, or remove them and continue.", details: failed.map((f) => f.message) });
    } catch {
      setState({ ok: false, message: "Something went wrong. Please try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className={s.stack}>
      {children}
      <details>
        <summary>Add more details (optional)</summary>
        <div className={s.stack}>
          {extras}
          <FilePicker label="Logo files" onFiles={(files) => {
            const bad = files.flatMap((f) => { const problem = fileProblem(f); return problem ? [`${f.name}: ${problem}`] : []; });
            setLogos((all) => [...all, ...files.filter((f) => !fileProblem(f))]);
            setState(bad.length ? { ok: false, message: "These files were not added:", details: bad } : null);
          }} />
        </div>
      </details>
      {logos.length > 0 && (
        <ul className={s.fileList}>{logos.map((file, i) => (
          <li key={i}>{file.name} <button type="button" className={s.buttonQuiet} onClick={() => setLogos((all) => all.filter((f) => f !== file))}>Remove<span className={s.hidden}> {file.name}</span></button></li>
        ))}</ul>
      )}
      <div className={s.formFoot}>
        <button className={s.button} disabled={pending}>{pending ? "Saving…" : savedId === null ? "Save and continue" : "Continue"}</button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Creates a login link and shows it once. The address comes from the browser, so it always matches this site. */
export function LoginLinkForm({ clientId, name, hasLink, published }: { clientId: number; name: string; hasLink: boolean; published: number }) {
  const [state, dispatch, pending] = useActionState(loginLinkAction, null);
  const [copied, setCopied] = useState("");
  const url = state?.token ? `${window.location.origin}/access/${state.token}` : null;
  const message = `Hi ${name},\n\nHere is your private link to your SuperKreatives catalogue:\n${url}\n\n`
    + "Open it and press Continue. Please keep the link to yourself, because it signs you in.";
  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(() => setCopied(`${what} copied.`), () => setCopied("Copying was blocked. Select the link and copy it."));
  return (
    <form action={dispatch} className={s.stack} onSubmit={(event) => {
      event.preventDefault();
      if (hasLink && !window.confirm("Replace the login link? The old link stops working and this client is signed out everywhere.")) return;
      setCopied("");
      const data = new FormData(event.currentTarget);
      startTransition(() => dispatch(data));
    }}>
      <input type="hidden" name="clientId" value={clientId} />
      {published === 0 && <p className={s.warning}>Nothing is published yet, so this client would see only that their catalogue is being prepared.</p>}
      {url && (
        <div className={s.linkBox}>
          <input readOnly value={url} aria-label="Login link" onFocus={(event) => event.currentTarget.select()} />
          <div className={s.commands}>
            <button type="button" className={s.button} onClick={() => copy(message, "Message")}>Copy message</button>
            <button type="button" className={s.buttonQuiet} onClick={() => copy(url, "Link")}>Copy link only</button>
          </div>
          <p role="status" className={s.resultOk}>{copied}</p>
        </div>
      )}
      <div className={s.formFoot}>
        <button className={url || hasLink ? s.buttonQuiet : s.button} disabled={pending}>{hasLink ? "Replace login link" : "Create login link"}</button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function DeleteButton({ title }: { title: string }) {
  return (
    <button name="command" value="delete" className={s.buttonQuiet}
      onClick={(event) => { if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) event.preventDefault(); }}>
      Delete<span className={s.hidden}> {title}</span></button>
  );
}
