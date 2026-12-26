import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { countNewLeads } from "@/lib/admin-clients";
import { countNewOrders } from "@/lib/admin-orders";
import { logoutAction } from "../actions";
import s from "../admin.module.css";

const ICONS = {
  orders: "M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
  clients: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9c.6-4 3.2-6 7-6s6.4 2 7 6",
  products: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9l8-4.5M12 12v9M12 12L4 7.5",
  prices: "M4 12V4h8l8 8-8 8-8-8Zm4.5-3.5h.01",
  settings: "M4 7h9m4 0h3M4 17h3m4 0h9M15 5v4M9 15v4",
  logout: "M14 4h5v16h-5M4 12h11m-4-4 4 4-4 4",
  calendar: "M5 6h14v14H5V6Zm0 5h14M9 3v4m6-4v4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 4 4",
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
  );
}

const NAV = [["orders", "Orders", "/admin"], ["clients", "Clients", "/admin/clients"], ["products", "Products", "/admin/products"], ["prices", "Prices", "/admin/prices"], ["settings", "Settings", "/admin/settings"]] as const;

type Props = { active: (typeof NAV)[number][0]; title: string; back?: { href: string; label: string }; chip?: ReactNode; sticky?: boolean; children: ReactNode };

/** Layout only. Each page must call requireAdmin() itself before reading data. */
export function Shell({ active, title, back, chip, sticky, children }: Props) {
  const waiting: Record<string, [number, string]> = { orders: [countNewOrders(), "new requests"], clients: [countNewLeads(), "new leads"] };
  return (
    <div className={s.app}>
      <nav className={s.rail} aria-label="Dashboard">
        <Image unoptimized src="/brand/mark.svg" alt="SuperKreatives" width={44} height={44} className={s.logo} />
        {NAV.map(([key, label, href]) => (
          <Link key={key} href={href} prefetch={false} className={s.railItem} aria-current={key === active ? "page" : undefined}>
            <Icon name={key} />{label}
            {waiting[key]?.[0] > 0 && <span className={s.count}>{waiting[key][0]}<span className={s.hidden}> {waiting[key][1]}</span></span>}
          </Link>
        ))}
        <form action={logoutAction} className={s.railEnd}>
          <button className={s.railItem}><Icon name="logout" />Log out</button>
        </form>
      </nav>
      <main className={s.panel}>
        <header className={s.titleBar} data-sticky={sticky}>
          <div>
            {back && <Link href={back.href} prefetch={false} className={s.back}>← {back.label}</Link>}
            <h1>{title}</h1>
          </div>
          {chip}
        </header>
        <div className={s.content}>{children}</div>
      </main>
    </div>
  );
}
