import { requireAdmin } from "@/lib/admin-session";
import { ClientExtras, ClientFields } from "../../_ui/client-fields";
import { IntakeForm } from "../../_ui/client-forms";
import { Shell } from "../../_ui/shell";
import s from "../../admin.module.css";

export const instant = false;

export default async function NewClientPage() {
  await requireAdmin();
  return (
    <Shell active="clients" title="New client" back={{ href: "/admin/clients", label: "All clients" }}>
      <section className={s.card}>
        <IntakeForm extras={<ClientExtras />}><ClientFields /></IntakeForm>
      </section>
    </Shell>
  );
}
