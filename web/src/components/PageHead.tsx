import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icons";

/** The page title under the site header. `title` is the page h1 where there is no larger one. */
export function PageHead({ title }: { title: ReactNode }) {
  return <div className="phead"><div className="wrap">{title}</div></div>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <div className="wrap back"><Link href={href}><Icon name="left" size={18} />{children}</Link></div>;
}
