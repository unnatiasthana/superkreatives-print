import Link from "next/link";
import { Suspense } from "react";
import { getClient } from "@/lib/session";
import { CatalogueCta } from "./CatalogueCta";
import { HeadNav, HeadNavView } from "./HeadNav";
import { EMAIL, PHONE, PHONE_HREF } from "./shop-data";

/** Support bar and site header, the same pair that tops superkreatives.ca. */
export function Header() {
  return (
    <>
      <aside className="topbar" aria-label="Support hours and contact">
        <div className="wrap">
          <p><b className="live"><i aria-hidden="true" />Live support</b> Mon&ndash;Fri, 8 AM&ndash;4 PM ET</p>
          <p className="topbar-r"><a href={PHONE_HREF}>{PHONE}</a><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        </div>
      </aside>
      <header className="head">
        <div className="wrap head-in">
          <Link className="logo" href="/" aria-label="SuperKreatives Print home">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the optimiser */}
            <img src="/brand/mark.svg" alt="" width={34} height={34} />
            <span>SuperKreatives</span>
          </Link>
          <Suspense fallback={<HeadNavView />}><Viewer /></Suspense>
        </div>
      </header>
    </>
  );
}

async function Viewer() {
  const client = await getClient();
  return client
    ? <HeadNav client={{ id: client.id, name: client.company || client.name }} />
    : <HeadNav cta={<CatalogueCta className="btn btn-s">Get your catalogue</CatalogueCta>} />;
}
