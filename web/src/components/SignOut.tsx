"use client";
import { useState } from "react";
import { signOut } from "@/lib/client-auth";
import { Icon } from "./Icons";

export function SignOut() {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <button className="hn-a" type="button" disabled={state === "busy"} onClick={async () => {
      setState("busy");
      try {
        await signOut();
        // A full load on purpose, so nothing from the private pages stays in memory.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      } catch {
        setState("failed");
      }
    }}>
      <Icon name="exit" size={18} /><span>{state === "failed" ? "Try signing out again" : "Sign out"}</span>
    </button>
  );
}
