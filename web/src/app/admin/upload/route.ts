import { revalidatePath } from "next/cache";
import { getAdminClient } from "@/lib/admin-clients";
import { isAdmin } from "@/lib/admin-session";
import { addArtwork, addLogo, parseArtwork, replaceImage, type ArtworkOwner } from "@/lib/artwork";
import { MAX_IMAGE_BYTES, removeUnusedImage, saveImage, type StoredImage } from "@/lib/images";

const reply = (status: number, message: string) => Response.json({ ok: status === 200, message }, { status });

/** Server actions check the origin themselves; a route handler has to do it here. */
function isSameOrigin(request: Request): boolean {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = request.headers.get("origin");
  return Boolean(host && origin && URL.canParse(origin) && new URL(origin).host === host);
}

/** Works out what the image is for. Returns how to store it, or why that is not possible. */
function readTarget(form: FormData): ((image: StoredImage) => boolean) | string {
  const text = (name: string) => { const value = form.get(name); return typeof value === "string" ? value : ""; };
  const target = text("target");
  if (!["design", "catalogue", "logo"].includes(target)) return "This upload was refused.";
  const client = target === "design" ? null : getAdminClient(Number(text("clientId")));
  if (target !== "design" && !client) return "That client was not found.";
  if (target === "logo") return (image) => { addLogo(client!.id, text("title"), image.file); return true; };

  const details = parseArtwork({ productSlug: text("productSlug"), title: text("title"), note: text("note"), colour: text("colour") });
  if (typeof details === "string") return details;
  const owner: ArtworkOwner = client ? { kind: "catalogue", clientId: client.id } : { kind: "design", productId: details.productId };
  const itemId = text("itemId");
  return (image) => (itemId ? replaceImage(owner, Number(itemId), image) : addArtwork(owner, details, image) > 0);
}

/**
 * Takes one image at a time. `target` is design (generic, for productSlug), catalogue (for clientId and productSlug) or
 * logo (for clientId). With itemId, the image of that design is replaced. This is a route, not a server action, so the
 * 1 MB limit on public server actions can stay in place.
 */
export async function POST(request: Request) {
  if (!(await isAdmin())) return reply(401, "Please log in again.");
  if (!isSameOrigin(request)) return reply(403, "This upload was refused.");
  const length = Number(request.headers.get("content-length"));
  if (!length) return reply(411, "This upload was refused.");
  if (length > MAX_IMAGE_BYTES + 100_000) return reply(413, "The image is larger than 8 MB.");
  const form = await request.formData().catch(() => null);
  if (!form) return reply(400, "The upload was incomplete. Please try again.");

  const store = readTarget(form);
  if (typeof store === "string") return reply(400, store);
  const saved = await saveImage(form.get("image"));
  if ("error" in saved) return reply(400, saved.error);
  try {
    if (!store(saved)) return reply(404, "That design was not found.");
  } finally {
    removeUnusedImage(saved.file); // does nothing once the image is in use
  }
  revalidatePath("/", "layout");
  return reply(200, "Saved.");
}
