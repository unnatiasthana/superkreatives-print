import { requireAdmin } from "@/lib/admin-session";
import { ProductForm } from "../../_ui/product-form";
import { Shell } from "../../_ui/shell";
import s from "../../admin.module.css";

export const instant = false;

export default async function NewProductPage() {
  await requireAdmin();
  return (
    <Shell active="products" title="New product" back={{ href: "/admin/products", label: "All products" }}>
      <section className={s.card}>
        <p className={s.notice}>New products start hidden. After saving, add designs and then show the product in the shop.</p>
        <ProductForm slug={null} />
      </section>
    </Shell>
  );
}
