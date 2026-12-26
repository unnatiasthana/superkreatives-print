import Link from "next/link";

/** Signed-in clients move between the shared catalogue and their own. */
export function CatalogueSwitch({ current }: { current: "generic" | "personalised" }) {
  return (
    <nav className="switch" aria-label="Catalogue">
      <Link href="/products" aria-current={current === "generic" ? "page" : undefined}>Generic</Link>
      <Link href="/my-catalogue" aria-current={current === "personalised" ? "page" : undefined}>Personalised</Link>
    </nav>
  );
}
