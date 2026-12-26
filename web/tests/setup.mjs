// Lets node:test import the app's TypeScript: path aliases, plus small stand-ins for Next.js request APIs.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const src = path.join(import.meta.dirname, "../src");
const stubs = {
  "server-only": "",
  "next/headers": `const t = globalThis.__request;
    export const cookies = async () => ({
      get: (n) => (t.cookies.has(n) ? { name: n, value: t.cookies.get(n) } : undefined),
      set: (n, v, o) => { t.cookies.set(n, v); t.cookieOptions = o; } });
    export const headers = async () => new Headers({ "x-forwarded-for": t.address });`,
  "next/navigation": `export const redirect = (to) => { throw new Error("REDIRECT " + to); };`,
  "next/server": `export const connection = async () => {};
    export const after = (work) => { globalThis.__request.after.push(work); };`,
  "next/cache": `export const revalidatePath = () => {};`,
};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in stubs) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
    const base = specifier.startsWith("@/") ? path.join(src, specifier.slice(2))
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:") ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && existsSync(`${base}.ts`)) return next(pathToFileURL(`${base}.ts`).href, context);
    return next(specifier, context);
  },
});

const dir = mkdtempSync(path.join(tmpdir(), "pod-test-"));
process.env.POD_DB_PATH = path.join(dir, "test.db"); // never the real database
delete process.env.ADMIN_PASSWORD;
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
globalThis.__request = { cookies: new Map(), cookieOptions: null, address: "203.0.113.1", after: [] };
