"use client";
import { LeadButton } from "./LeadButton";

/** Always the first card in a product grid. It is an invitation, not a product, so it is never counted or filtered. */
export function BrandCard({ categories }: { categories: string[] }) {
  return (
    <li className="card card-cta">
      <h3>Want your brand on these?</h3>
      <p>Share your website or social page and the products you like. We prepare your own catalogue and send you a private login.</p>
      <LeadButton className="btn btn-w btn-s" categories={categories}>Get your catalogue</LeadButton>
    </li>
  );
}
