import { connection } from "next/server";
import { listProducts } from "@/lib/catalog";
import { dye } from "@/lib/garment";

/** A garment picture in one catalogue colour: /colour/hoodies/222953.webp, "-plain" without the print, "-s" for thumbnails. */
export async function GET(_: Request, { params }: RouteContext<"/colour/[category]/[file]">) {
  await connection();
  const { category, file } = await params;
  const m = /^([0-9a-f]{6})(-plain)?(-s)?\.webp$/.exec(file);
  // Only colours we actually sell, so the address can't be used to make endless pictures.
  const sold = m && listProducts().some((p) => p.category === category && p.colours.some((c) => c.hex.toLowerCase() === `#${m[1]}`));
  if (!sold) return new Response("Not found", { status: 404 });
  try {
    const image = await dye(category, m[1], { plain: !!m[2], size: m[3] ? 320 : 1200 });
    return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=604800" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
