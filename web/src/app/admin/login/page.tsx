import Image from "next/image";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-session";
import { isAdminConfigured, MIN_PASSWORD_LENGTH } from "@/lib/auth";
import { ActionForm } from "../_ui/action-form";
import { loginAction } from "../actions";
import s from "../admin.module.css";

export const instant = false;

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className={s.login}>
      <div className={s.card}>
        <Image unoptimized src="/brand/mark.svg" alt="SuperKreatives" width={56} height={56} className={s.logo} />
        <h1>Dashboard</h1>
        {isAdminConfigured() ? (
          <ActionForm action={loginAction} submit="Log in">
            <label className={s.field}>
              <span>Password</span>
              <input type="password" name="password" required autoComplete="current-password" />
            </label>
          </ActionForm>
        ) : (
          <p className={s.notice}>
            The dashboard is locked because no password has been set. Add <code>ADMIN_PASSWORD</code> ({MIN_PASSWORD_LENGTH} characters
            or more) to the server settings, then restart the site.
          </p>
        )}
      </div>
    </main>
  );
}
