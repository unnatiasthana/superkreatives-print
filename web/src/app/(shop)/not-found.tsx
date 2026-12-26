import type { Metadata } from "next";
import Link from "next/link";
import { ProductGlyph } from "@/components/Icons";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <div className="nf">
        <ProductGlyph category="bags" />
        <h1>This page isn&rsquo;t here</h1>
        <p>The link may be old, or the product may no longer be listed.</p>
        <div className="btns"><Link className="btn" href="/products">Browse products</Link><Link className="btn btn-l" href="/">Go to the home page</Link></div>
      </div>
    </>
  );
}
