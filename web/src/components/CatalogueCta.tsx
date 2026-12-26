import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { listProducts } from "@/lib/catalog";
import { CATEGORIES } from "@/lib/contract";
import { LeadButton } from "./LeadButton";
import { offeredCategories } from "./shop-data";

type Props = { children: ReactNode; className?: string };

/** The main public action. The form offers only categories that have a visible product. */
export function CatalogueCta(props: Props) {
  return <Suspense fallback={<LeadButton {...props} categories={CATEGORIES.map(([s]) => s)} />}><Live {...props} /></Suspense>;
}

async function Live(props: Props) {
  await connection();
  return <LeadButton {...props} categories={offeredCategories(listProducts())} />;
}
