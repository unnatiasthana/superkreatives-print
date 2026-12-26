import { getDb } from "@/lib/db";
import { imageResponse } from "@/lib/images";
import { getClient } from "@/lib/session";

/**
 * /catalogue-image/12 is published catalogue item 12. /catalogue-image/r34 is the artwork saved with line 34 of a past
 * request, which stays available after the item is changed or hidden. Both must belong to the signed-in client.
 * The same 404 covers "not signed in", "not yours", "draft" and "does not exist".
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const match = /^(r?)(\d{1,15})$/.exec((await params).id);
  const client = await getClient();
  if (!match || !client) return imageResponse("", request);
  const row = getDb().prepare(match[1]
    ? "SELECT l.image_file FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE l.id = ? AND o.client_id = ?"
    : "SELECT image_file FROM catalogue_items WHERE id = ? AND client_id = ? AND published = 1").get(Number(match[2]), client.id);
  return imageResponse(String(row?.image_file ?? ""), request);
}
