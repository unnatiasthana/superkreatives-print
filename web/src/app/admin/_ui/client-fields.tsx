import { CATEGORIES, PROVINCES } from "@/lib/contract";
import type { ClientDetails } from "@/lib/admin-clients";
import s from "../admin.module.css";

/** The five quick questions, the same as on the public form. */
export function ClientFields({ client }: { client?: ClientDetails }) {
  return (
    <>
      <div className={s.fieldRow}>
        <label className={s.field}><span>Name</span><input name="name" required maxLength={120} defaultValue={client?.name} /></label>
        <label className={s.field}><span>Company</span><input name="company" required maxLength={160} defaultValue={client?.company} /></label>
        <label className={s.field}><span>Email</span><input name="email" type="email" required maxLength={254} defaultValue={client?.email} /></label>
        <label className={s.field}><span>Website or social media (optional)</span>
          <input name="brandReference" maxLength={300} placeholder="examplemortgages.ca or @examplemortgages" defaultValue={client?.brandReference} /></label>
      </div>
      <fieldset className={s.chips}>
        <legend>Products they want (optional)</legend>
        {CATEGORIES.map(([id, label]) => (
          <label key={id}><input type="checkbox" name="interests" value={id} defaultChecked={client?.interests.includes(id)} /><span>{label}</span></label>
        ))}
      </fieldset>
    </>
  );
}

export function ClientExtras({ client }: { client?: ClientDetails }) {
  return (
    <>
      <div className={s.fieldRow}>
        <label className={s.field}><span>Phone</span><input name="phone" type="tel" maxLength={40} defaultValue={client?.phone} /></label>
        <label className={s.field}><span>Delivery street address</span><input name="addressLine" maxLength={200} defaultValue={client?.addressLine} /></label>
        <label className={s.field}><span>City</span><input name="city" maxLength={100} defaultValue={client?.city} /></label>
        <label className={s.field}><span>Province</span>
          <select name="province" defaultValue={client?.province ?? ""}><option value="">Not known</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className={s.field}><span>Postal code</span><input name="postalCode" maxLength={7} defaultValue={client?.postalCode} /></label>
      </div>
      <label className={s.field}><span>Internal notes (the client never sees these)</span>
        <textarea name="internalNotes" rows={4} maxLength={10000} defaultValue={client?.internalNotes} /></label>
    </>
  );
}
