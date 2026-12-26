"use server";
import { cookies } from "next/headers";
import { CLIENT_COOKIE, CLIENT_SESSION_SECONDS, redeemLinkToken } from "./client-access";

const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;

/** Call only when the visitor presses Continue, never while a page loads. */
export async function signInWithToken(token: string): Promise<{ ok: boolean }> {
  const session = redeemLinkToken(token);
  if (!session) return { ok: false };
  (await cookies()).set(CLIENT_COOKIE, session, { ...cookieOptions, maxAge: CLIENT_SESSION_SECONDS });
  return { ok: true };
}

export async function signOut(): Promise<void> {
  (await cookies()).set(CLIENT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
