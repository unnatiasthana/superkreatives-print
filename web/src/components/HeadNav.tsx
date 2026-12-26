"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useCart } from "./cart-store";
import { Icon } from "./Icons";
import { BOOK_A_CALL, PHONE, PHONE_HREF, SITE } from "./shop-data";
import { SignOut } from "./SignOut";

const PUBLIC = [["/products", "Products"], ["/#how", "How it works"], ["/#faq", "Questions"]];
const CLIENT = [["/products", "Products"], ["/my-catalogue", "My catalogue"], ["/my-requests", "My requests"]];

type Props = { client?: { id: number; name: string }; cta?: ReactNode };

export function HeadNav(props: Props) {
  return <HeadNavView {...props} path={usePathname()} />;
}

/** Also rendered on its own while we find out who is visiting. */
export function HeadNavView({ client, cta, path }: Props & { path?: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const links = (client ? CLIENT : PUBLIC).map(([href, label]) => (
    <li key={href}><Link className="hn-a" href={href} aria-current={path?.startsWith(href) ? "page" : undefined} onClick={() => setOpen(false)}>{label}</Link></li>
  ));

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);

  return (
    <>
      <nav className="head-nav" aria-label="Main"><ul>{links}<li><a className="hn-a" href={SITE}>Main site</a></li></ul></nav>
      <div className="head-act">
        {client ? (
          <>
            <p className="head-who"><span className="sr">Signed in as </span>{client.name}</p>
            <span className="wide-nav"><SignOut /></span>
            <CartLink clientId={client.id} current={path === "/cart"} />
          </>
        ) : (
          <>
            <a className="hn-a hn-tel" href={PHONE_HREF}><Icon name="headset" size={18} />{PHONE}</a>
            {cta}
          </>
        )}
        <button ref={button} className="menu-b" type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
          <Icon name={open ? "close" : "menu"} size={20} /><span className="sr">Menu</span>
        </button>
      </div>
      <nav className="menu" id="menu" aria-label="Menu" hidden={!open}>
        <ul className="wrap">
          {links}
          <li><a className="hn-a" href={BOOK_A_CALL}>Book a call</a></li>
          <li><a className="hn-a" href={PHONE_HREF}>{PHONE}</a></li>
          <li><a className="hn-a" href={SITE}>Main site</a></li>
          {client ? <li><SignOut /></li> : <li className="menu-cta">{cta}</li>}
        </ul>
      </nav>
    </>
  );
}

function CartLink({ clientId, current }: { clientId: number; current: boolean }) {
  const n = useCart(clientId)?.length ?? 0;
  return (
    <Link className="btn btn-s cart-a" href="/cart" aria-current={current ? "page" : undefined}>
      <Icon name="cart" size={19} />Cart{n > 0 && <b className="cart-n">{n}<span className="sr"> {n === 1 ? "item" : "items"}</span></b>}
    </Link>
  );
}
