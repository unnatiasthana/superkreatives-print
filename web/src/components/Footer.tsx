import Link from "next/link";
import type { ReactNode } from "react";
import { BOOK_A_CALL, EMAIL, PHONE, PHONE_HREF, SITE } from "./shop-data";

const SOCIAL: [string, string, ReactNode][] = [
  ["https://www.instagram.com/superkreativesca/", "Instagram", <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.4" cy="6.6" r="1.2" fill="currentColor" /></>],
  ["https://www.facebook.com/profile.php?id=61569826496821", "Facebook", <><path fill="currentColor" d="M13.5 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21h3.1Z" /></>],
  ["https://www.linkedin.com/company/superkreatives/", "LinkedIn", <><path fill="currentColor" d="M6.9 8.8H3.8V20h3.1V8.8ZM5.4 3.9a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6ZM20.2 13.6c0-3-1.6-4.9-4.3-4.9-1.4 0-2.4.7-2.9 1.5V8.8H10V20h3.1v-5.6c0-1.5.6-2.6 2-2.6s1.9 1 1.9 2.6V20h3.2v-6.4Z" /></>],
  ["https://x.com/Super_Kreatives", "X", <><path fill="currentColor" d="M17.2 3.5h3l-6.6 7.6 7.8 9.4h-6.1l-4.8-5.9-5.5 5.9H2l7.1-8L1.6 3.5h6.2l4.3 5.4 5.1-5.4Zm-1 15.3h1.7L7 5.1H5.2l11 13.7Z" /></>],
  ["https://www.youtube.com/@SuperKreatives", "YouTube", <><path fill="currentColor" d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" /></>],
];

export function Footer() {
  return (
    <footer className="foot" id="contact" tabIndex={-1}>
      <div className="wrap">
        <div className="foot-big">
          <h2 className="foot-kk">Need something you don&rsquo;t see here, or have a question about a request? Talk to a person, Mon&ndash;Fri, 8 AM&ndash;4 PM ET.</h2>
          <a className="foot-mail" href={`mailto:${EMAIL}`}>{EMAIL}</a>
          <a className="foot-tel" href={PHONE_HREF}>{PHONE}</a>
        </div>
        <div className="foot-grid">
          <div className="foot-brand">
            <a className="logo" href={SITE} aria-label="SuperKreatives main site">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the optimiser */}
              <img src="/brand/mark-on-dark.svg" alt="" width={34} height={34} loading="lazy" />
              <span>SuperKreatives</span>
            </a>
            <p>The marketing team built only for Canadian mortgage agents.</p>
            <ul className="foot-social" aria-label="SuperKreatives on social media">
              {SOCIAL.map(([href, name, art]) => (
                <li key={name}><a href={href} aria-label={name}><svg viewBox="0 0 24 24" aria-hidden="true">{art}</svg></a></li>
              ))}
            </ul>
          </div>
          <nav aria-labelledby="fh-shop">
            <h2 id="fh-shop">Print shop</h2>
            <Link href="/products">All products</Link><Link href="/#how">How it works</Link><Link href="/#kinds">Catalogues</Link><Link href="/#faq">Questions</Link>
          </nav>
          <nav aria-labelledby="fh-co">
            <h2 id="fh-co">SuperKreatives</h2>
            <a href={SITE}>Main site</a><a href={`${SITE}/pricing`}>Marketing plans</a><a href={`${SITE}/our-work`}>Our work</a><a href={`${SITE}/testimonials`}>Testimonials</a>
          </nav>
          <nav aria-labelledby="fh-go">
            <h2 id="fh-go">Get started</h2>
            <a href={BOOK_A_CALL}>Book a call</a><a href={PHONE_HREF}>Call {PHONE}</a><a href={`mailto:${EMAIL}`}>Email support</a>
          </nav>
        </div>
        <div className="foot-base">
          <p>&copy; SuperKreatives &middot; 13929931 Canada Inc. &middot; Proudly Canadian</p>
          <p><a href={`${SITE}/privacy-policy/`}>Privacy Policy</a><a href={`${SITE}/terms`}>Terms of Service</a></p>
        </div>
      </div>
    </footer>
  );
}
