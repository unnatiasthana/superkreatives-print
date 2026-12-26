import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSessionToken, isValidSessionToken, SESSION_COOKIE, SESSION_SECONDS } from "./auth";

const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/admin" } as const;

export async function isAdmin(): Promise<boolean> {
  await connection(); // the expiry check reads the clock, which Next.js allows only during a real request
  return isValidSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Call first in every admin page, route and server action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function startSession() {
  const token = createSessionToken();
  if (token) (await cookies()).set(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_SECONDS });
}

export async function endSession() {
  (await cookies()).set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export async function clientAddress(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0].trim().slice(0, 64) || "unknown";
}
