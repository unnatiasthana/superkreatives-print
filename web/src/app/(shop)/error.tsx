"use client";
import { EMAIL } from "@/components/shop-data";

export default function ShopError() {
  return (
    <div className="nf" role="alert">
      <h1>We couldn&rsquo;t load this page</h1>
      <p>Reload to try again. If it keeps happening, email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p>
      <button className="btn" type="button" onClick={() => window.location.reload()}>Reload the page</button>
    </div>
  );
}
