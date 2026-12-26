import { requireAdmin } from "@/lib/admin-session";
import { imageResponse } from "@/lib/images";

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  await requireAdmin();
  return imageResponse((await params).file, request);
}
