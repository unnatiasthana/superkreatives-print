import { getDb } from "@/lib/db";
import { imageResponse } from "@/lib/images";

/** Public, but only for generic designs that are on show. Client artwork, logos and drafts give the same 404 as a wrong name. */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const design = getDb().prepare(`SELECT d.image_file FROM designs d JOIN products p ON p.id = d.product_id
    WHERE d.image_file = ? AND d.published = 1 AND p.hidden = 0`).get((await params).file);
  return imageResponse(String(design?.image_file ?? ""), request, "public");
}
