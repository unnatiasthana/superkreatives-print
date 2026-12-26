import { requireAdmin } from "@/lib/admin-session";
import { BulkForm } from "../../_ui/bulk-form";
import { Shell } from "../../_ui/shell";
import s from "../../admin.module.css";

export const instant = false;

export default async function BulkPage() {
  await requireAdmin();
  return (
    <Shell active="prices" title="Update many prices" back={{ href: "/admin/prices", label: "All prices" }}>
      <section className={s.card}>
        <ol className={s.steps}>
          <li><a href="/admin/prices/export" download>Download the current price list</a> and open it in Excel or Google Sheets.</li>
          <li>Change the <strong>regular</strong> and <strong>account</strong> columns only. An empty account cell means there is no account cost.</li>
          <li>Copy all the rows, including the column names, and paste them below. You can delete rows you do not want to change.</li>
          <li>Preview, check the old and new prices, then apply.</li>
        </ol>
        <BulkForm />
      </section>
    </Shell>
  );
}
