import { exportCsv } from "@/lib/admin-prices";
import { requireAdmin } from "@/lib/admin-session";

export async function GET() {
  await requireAdmin();
  return new Response(exportCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="prices.csv"',
      "Cache-Control": "no-store",
    },
  });
}
