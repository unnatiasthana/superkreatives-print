import { notFound } from "next/navigation";
import { getAdminProduct } from "@/lib/admin-products";
import { requireAdmin } from "@/lib/admin-session";
import { ActionForm } from "../../_ui/action-form";
import { ArtworkList, ReviewDrafts } from "../../_ui/artwork-list";
import { ProductForm } from "../../_ui/product-form";
import { Shell } from "../../_ui/shell";
import { Uploader } from "../../_ui/uploader";
import { productHiddenAction } from "../../actions";
import s from "../../admin.module.css";

export const instant = false;

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const product = getAdminProduct((await params).slug);
  if (!product) notFound();
  const owner = { productSlug: product.slug };
  const designs = product.designs.map((d) => ({ ...d, productSlug: product.slug }));
  return (
    <Shell active="products" title={product.form.name} back={{ href: "/admin/products", label: "All products" }}
      chip={<span className={s.badge} data-status={product.hidden ? "cancelled" : "ready"}>{product.hidden ? "Hidden" : "In the shop"}</span>}>
      <section className={s.card}>
        <p className={s.hint}>{product.hidden ? "Customers cannot see or order this product." : "Customers can see this product. Hiding it does not change past orders."}</p>
        <ActionForm key={String(product.hidden)} action={productHiddenAction} quiet={!product.hidden} submit={product.hidden ? "Show in the shop" : "Hide from the shop"}>
          <input type="hidden" name="productSlug" value={product.slug} /><input type="hidden" name="hidden" value={product.hidden ? "no" : "yes"} />
        </ActionForm>
      </section>
      <section className={s.card}>
        <h2>Generic designs</h2>
        <p className={s.hint}>Everyone can see and order published designs. The first one is also the product&apos;s picture in the shop. With none, the category picture is shown.</p>
        <Uploader target="design" productSlug={product.slug} />
        <ReviewDrafts items={designs} owner={owner} submit="Publish to the shop" />
        <ArtworkList items={designs} owner={owner} target="design" hideLabel="Hide from the shop" noteLabel="Description" />
      </section>
      <section className={s.card}>
        <h2>Details and prices</h2>
        <ProductForm slug={product.slug} product={product.form} />
      </section>
    </Shell>
  );
}
