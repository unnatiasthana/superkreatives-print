import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDb, uploadFolder } from "./db";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
const STORED_NAME = /^[0-9a-f]{32}\.(png|jpg|webp)$/;

/** Decides the type from the file's own bytes. The browser's name and type are ignored. */
export function imageType(bytes: Uint8Array): keyof typeof TYPES | null {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (text(0, 8) === "\x89PNG\r\n\x1a\n" && text(12, 16) === "IHDR") return "png";
  if (text(0, 3) === "\xff\xd8\xff") return "jpg";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  return null;
}

/** hash identifies the picture itself, to notice the same file in two catalogues. */
export type StoredImage = { file: string; hash: string };

/** Saves an upload under a random name and returns that name, or an error message. */
export async function saveImage(file: unknown): Promise<StoredImage | { error: string }> {
  if (!(file instanceof Blob) || file.size === 0) return { error: "Choose an image." };
  if (file.size > MAX_IMAGE_BYTES) return { error: "The image is larger than 8 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { error: "Use a PNG, JPEG or WebP image." };
  const name = `${randomBytes(16).toString("hex")}.${type}`;
  mkdirSync(uploadFolder(), { recursive: true });
  writeFileSync(path.join(uploadFolder(), name), bytes, { flag: "wx" });
  return { file: name, hash: createHash("sha256").update(bytes).digest("hex") };
}

/** Deletes an image unless something, such as a past order, still shows it. */
export function removeUnusedImage(file: string) {
  if (!STORED_NAME.test(file)) return;
  const used = getDb().prepare(`SELECT 1 FROM catalogue_items WHERE image_file = ?1
    UNION ALL SELECT 1 FROM designs WHERE image_file = ?1 UNION ALL SELECT 1 FROM client_logos WHERE image_file = ?1
    UNION ALL SELECT 1 FROM order_lines WHERE image_file = ?1 LIMIT 1`).get(file);
  if (!used) rmSync(path.join(uploadFolder(), file), { force: true });
}

/** Picture for a generic design: its own upload, or the picture of its category. */
export const designImageUrl = (file: unknown, category: unknown) => (file ? `/design-image/${file}` : `/designs/${category}/b.webp`);

/** The caller must have checked access. Private images are never stored by shared caches and are re-checked before each use. */
export function imageResponse(file: string, request: Request, access: "private" | "public" = "private"): Response {
  if (!STORED_NAME.test(file)) return new Response("Not found", { status: 404 });
  const headers = {
    "Content-Type": TYPES[file.split(".")[1] as keyof typeof TYPES],
    "Cache-Control": access === "public" ? "public, max-age=3600" : "private, no-cache", ETag: `"${file}"`, "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (request.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });
  try {
    return new Response(new Uint8Array(readFileSync(path.join(uploadFolder(), file))), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
