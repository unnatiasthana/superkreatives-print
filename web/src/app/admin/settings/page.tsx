import { PROVINCES } from "@/lib/contract";
import { requireAdmin } from "@/lib/admin-session";
import { areAlertsSetUp } from "@/lib/notifier";
import { centsToInput } from "@/lib/pricing";
import { getSettings, getShippingCosts } from "@/lib/settings";
import { ActionForm } from "../_ui/action-form";
import { Shell } from "../_ui/shell";
import { settingsAction } from "../actions";
import s from "../admin.module.css";

export const instant = false;

export default async function SettingsPage() {
  await requireAdmin();
  const settings = getSettings();
  const shipping = getShippingCosts();
  return (
    <Shell active="settings" title="Settings">
      <section className={s.card}>
        <h2>Email alerts</h2>
        <p className={s.hint}>{areAlertsSetUp() ? "On. New requests and leads are also sent to you by email."
          : "Email alerts are not set up yet. New requests and leads appear as counts in the menu of this dashboard."}</p>
      </section>
      <ActionForm action={settingsAction} submit="Save settings" className={s.stack}>
        <section className={s.card}>
          <h2>Pricing</h2>
          <div className={s.fieldRow}>
            <label className={s.field}><span>Commission (%)</span>
              <input name="commission" inputMode="decimal" required defaultValue={settings.commissionBps / 100} />
              <small>Added on top of item cost and shipping cost.</small></label>
            <label className={s.field}><span>Remind me to check prices after (days)</span>
              <input name="staleAfterDays" inputMode="numeric" required defaultValue={settings.staleAfterDays} /></label>
          </div>
          <fieldset className={s.radios}>
            <legend>Which supplier cost to use</legend>
            <label className={s.check}><input type="radio" name="costBasis" value="account" defaultChecked={settings.costBasis === "account"} />
              <span><strong>Account cost</strong><br />Your discounted price. If it is empty, the regular cost is used.</span></label>
            <label className={s.check}><input type="radio" name="costBasis" value="regular" defaultChecked={settings.costBasis === "regular"} />
              <span><strong>Regular cost</strong><br />Choose this if your account discount ends. Shop prices will change.</span></label>
          </fieldset>
        </section>
        <section className={s.card}>
          <h2>Shipping cost by province ($)</h2>
          <p className={s.hint}>Enter what you pay per order, before commission. It is the same for every product and quantity.
            Leave a province empty and customers will see that your team confirms shipping. Enter 0 for free shipping.</p>
          <div className={s.provinces}>
            {PROVINCES.map((p) => (
              <label key={p} className={s.field}><span>{p}</span>
                <input name={`shipping-${p}`} inputMode="decimal" defaultValue={centsToInput(shipping[p])} /></label>
            ))}
          </div>
        </section>
      </ActionForm>
    </Shell>
  );
}
