"use client";
import { useEffect, useRef, useState } from "react";
import { signInWithToken } from "@/lib/client-auth";
import { BOOK_A_CALL, EMAIL, PHONE, PHONE_HREF } from "./shop-data";

/** Signing in needs this click, so link previews and scanners that open the page do nothing. */
export function AccessContinue({ token }: { token: string }) {
  const [state, setState] = useState<"ready" | "busy" | "invalid" | "offline">("ready");
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (state === "invalid") heading.current?.focus(); }, [state]);

  async function go() {
    if (lock.current) return;
    lock.current = true;
    setState("busy");
    try {
      const { ok } = await signInWithToken(token);
      // replace(): the private link does not stay in this tab's history.
      if (ok) return window.location.replace("/my-catalogue");
      setState("invalid");
    } catch {
      setState("offline");
    }
    lock.current = false;
  }

  if (state === "invalid")
    return (
      <div className="nf">
        <h1 ref={heading} tabIndex={-1}>This link doesn&rsquo;t work any more</h1>
        <p>Login links expire after 30 days, and an older link stops working when we send a new one. Contact us and we&rsquo;ll send you a fresh one.</p>
        <div className="btns"><a className="btn" href={`mailto:${EMAIL}`}>Email us</a><a className="btn btn-l" href={PHONE_HREF}>Call {PHONE}</a></div>
        <p>Not a client yet? <a href={BOOK_A_CALL}>Book a call</a>.</p>
      </div>
    );
  return (
    <div className="nf">
      <h1>Welcome to your private catalogue</h1>
      <p>Continue to sign in on this device. Keep your link to yourself, because anyone who has it can open your account.</p>
      {state === "offline" && <p className="err" role="alert">We couldn&rsquo;t sign you in. Check your connection and try again.</p>}
      <div className="btns"><button className="btn" type="button" aria-disabled={state === "busy"} onClick={go}>{state === "busy" ? "Signing in" : "Continue"}</button></div>
    </div>
  );
}
