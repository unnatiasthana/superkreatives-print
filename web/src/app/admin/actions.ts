"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PROVINCES } from "@/lib/contract";
import {
  isOrderStatus, setInternalNotes, setOrderStatus, setQuotedItemCost, setShippingCost,
} from "@/lib/admin-orders";
import {
  applyBulk, applyCostChanges, listAdminProducts, markProductChecked, parseCosts, previewBulk, PriceConflict, sameCosts,
  variantLabel, type BulkPreview, type CostChange,
} from "@/lib/admin-prices";
import { convertLead, createClient, markLeadHandled, parseClient, setClientActive, updateClient } from "@/lib/admin-clients";
import { parseProduct, saveProduct, setProductHidden } from "@/lib/admin-products";
import { clientAddress, endSession, requireAdmin, startSession } from "@/lib/admin-session";
import {
  deleteLogo, isArtworkCommand, parseArtwork, publishArtwork, runArtworkCommand, updateArtwork, type ArtworkOwner,
} from "@/lib/artwork";
import { checkLogin } from "@/lib/auth";
import { createLinkToken, LINK_DAYS } from "@/lib/client-access";
import { getDb } from "@/lib/db";
import { parseDollars } from "@/lib/pricing";
import { saveSettings, type ShippingCosts } from "@/lib/settings";

export type FormState = { ok: boolean; message: string; details?: string[] } | null;
/** token is present once, straight after a link is made. */
export type LinkState = { ok: boolean; message: string; token?: string } | null;
/** id or slug is set once the record is saved, so the form can move to its page. */
export type SaveState = { ok: boolean; message: string; details?: string[]; id?: number; slug?: string } | null;
export type BulkState = { ok: boolean; message: string; preview?: BulkPreview } | null;

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
const done = (message: string): FormState => {
  revalidatePath("/", "layout"); // the shop must show new prices straight away
  return { ok: true, message };
};
const problem = (message: string, details?: string[]): FormState => ({ ok: false, message, details });

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const result = checkLogin(field(form, "password").slice(0, 1000), await clientAddress());
  if (result === "ok") {
    await startSession();
    redirect("/admin");
  }
  if (result === "throttled") return problem("Too many wrong attempts. Wait 15 minutes, then try again.");
  if (result === "not-configured") return problem("The dashboard password has not been set up yet.");
  return problem("That password is not correct.");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}

export async function statusAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const status = field(form, "status");
  if (!isOrderStatus(status) || !setOrderStatus(field(form, "reference"), status)) return problem("That status could not be saved.");
  return done("Status saved.");
}

export async function notesAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const notes = field(form, "internalNotes").trim();
  if (notes.length > 10_000) return problem("Notes are too long. Use 10,000 characters or fewer.");
  return setInternalNotes(field(form, "reference"), notes) ? done("Notes saved.") : problem("That order was not found.");
}

export async function shippingCostAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const cents = parseDollars(field(form, "cost"));
  if (cents === null) return problem("Enter an amount such as 18.50.");
  return setShippingCost(field(form, "reference"), cents)
    ? done("Shipping cost saved. The total has been updated.") : problem("Shipping cannot be changed on this order.");
}

export async function itemCostAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const cents = parseDollars(field(form, "cost"));
  if (!cents) return problem("Enter an amount such as 240.00.");
  return setQuotedItemCost(field(form, "reference"), Number(field(form, "itemId")), cents)
    ? done("Item cost saved. The total has been updated.") : problem("The item cost cannot be changed on this order.");
}

const savedCents = (text: string) => (text === "" ? null : Number(text));

export async function pricesAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const product = listAdminProducts().find((p) => p.slug === field(form, "slug"));
  if (!product) return problem("That product was not found.");
  const errors: string[] = [];
  const changes: CostChange[] = [];
  for (const v of product.variants) {
    if (!form.has(`regular-${v.id}`)) continue;
    const to = parseCosts(field(form, `regular-${v.id}`), field(form, `account-${v.id}`));
    if (typeof to === "string") {
      errors.push(`${variantLabel(v.options, v.qty, product.mode)}: ${to}`);
      continue;
    }
    // What the owner saw when the page loaded, so a change made in another tab is not overwritten.
    const from = {
      regularCents: Number(field(form, `was-regular-${v.id}`)),
      accountCents: savedCents(field(form, `was-account-${v.id}`)),
    };
    if (!sameCosts(from, to)) changes.push({ variantId: v.id, from, to });
  }
  if (errors.length) return problem("Nothing was saved. Fix these amounts:", errors);
  if (!changes.length) return { ok: true, message: "There was nothing to change." };
  try {
    applyCostChanges(changes, "edit");
  } catch (error) {
    if (!(error instanceof PriceConflict)) throw error;
    return problem("These prices were changed somewhere else. Reload the page and try again.");
  }
  return done(`${changes.length} ${changes.length === 1 ? "price" : "prices"} saved. The shop now shows the new price.`);
}

export async function markCheckedAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  return markProductChecked(field(form, "slug")) ? done("Marked as checked today.") : problem("That product was not found.");
}

export async function bulkAction(_: BulkState, form: FormData): Promise<BulkState> {
  await requireAdmin();
  const text = field(form, "rows");
  if (field(form, "step") !== "apply") {
    const preview = previewBulk(text);
    if (preview.errors.length) return { ok: false, message: "Nothing was changed. Fix these rows, then preview again.", preview };
    return { ok: true, message: `Preview only. ${preview.rows.length} to change, ${preview.unchangedIds.length} the same.`, preview };
  }
  const result = applyBulk(text, field(form, "token"), field(form, "confirmUnchanged") === "yes");
  if (typeof result === "string") return { ok: false, message: result };
  revalidatePath("/", "layout");
  return { ok: true, message: `Done. ${result.changed} changed${result.checked ? `, ${result.checked} marked as checked` : ""}.` };
}

export async function settingsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const errors: string[] = [];
  const commission = field(form, "commission").trim().replace(/\s*%$/, "");
  const commissionBps = /^\d{1,3}(\.\d{1,2})?$/.test(commission) ? Math.round(Number(commission) * 100) : -1;
  if (commissionBps < 0 || commissionBps > 50_000) errors.push("Commission must be a number from 0 to 500.");
  const costBasis = field(form, "costBasis");
  if (costBasis !== "account" && costBasis !== "regular") errors.push("Choose which cost to use.");
  const days = field(form, "staleAfterDays").trim();
  if (!/^\d{1,3}$/.test(days) || Number(days) < 1 || Number(days) > 365) errors.push("Days must be a whole number from 1 to 365.");
  const shipping: ShippingCosts = {};
  for (const province of PROVINCES) {
    const text = field(form, `shipping-${province}`).trim();
    const cents = text ? parseDollars(text) : null;
    if (text && (cents === null || cents > 1_000_000)) errors.push(`Shipping for ${province}: "${text}" is not a valid amount.`);
    shipping[province] = cents;
  }
  if (errors.length) return problem("Nothing was saved. Fix these:", errors);
  saveSettings({ commissionBps, costBasis: costBasis as "account" | "regular", staleAfterDays: Number(days) }, shipping);
  return done("Settings saved. They apply to the shop now and to new orders. Existing orders keep their prices.");
}

const clientId = (form: FormData) => Number(field(form, "clientId"));
const texts = (form: FormData, name: string) => form.getAll(name).filter((v) => typeof v === "string");
const readClient = (form: FormData) => parseClient({
  name: field(form, "name"), company: field(form, "company"), email: field(form, "email"), phone: field(form, "phone"),
  addressLine: field(form, "addressLine"), city: field(form, "city"), province: field(form, "province"),
  postalCode: field(form, "postalCode"), brandReference: field(form, "brandReference"), internalNotes: field(form, "internalNotes"),
  interests: texts(form, "interests"),
});

export async function createClientAction(_: SaveState, form: FormData): Promise<SaveState> {
  await requireAdmin();
  const details = readClient(form);
  if (Array.isArray(details)) return { ok: false, message: "Nothing was saved. Fix these:", details };
  const id = createClient(details);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Client saved.", id };
}

export async function convertLeadAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = convertLead(Number(field(form, "leadId")));
  revalidatePath("/admin", "layout");
  redirect(id === null ? "/admin/clients" : `/admin/clients/${id}`);
}

export async function leadHandledAction(form: FormData): Promise<void> {
  await requireAdmin();
  markLeadHandled(Number(field(form, "leadId")));
  revalidatePath("/admin", "layout");
}

export async function updateClientAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const details = readClient(form);
  if (Array.isArray(details)) return problem("Nothing was saved. Fix these:", details);
  return updateClient(clientId(form), details) ? done("Details saved.") : problem("That client was not found.");
}

export async function clientActiveAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const active = field(form, "active") === "yes";
  if (!setClientActive(clientId(form), active)) return problem("That client was not found.");
  return done(active ? "Access is on. Create a new login link for this client." : "Access is off. Their link and signed-in devices no longer work.");
}

export async function loginLinkAction(_: LinkState, form: FormData): Promise<LinkState> {
  await requireAdmin();
  const token = createLinkToken(clientId(form));
  if (!token) return { ok: false, message: "Turn on access for this client first." };
  revalidatePath("/admin/clients", "layout");
  return { ok: true, token, message: `Copy this link now. It is shown only once and works for ${LINK_DAYS} days.` };
}

/** The list a design belongs to, named by hidden fields in the form. */
function readOwner(form: FormData): ArtworkOwner | null {
  if (field(form, "clientId")) return { kind: "catalogue", clientId: clientId(form) };
  const product = getDb().prepare("SELECT id FROM products WHERE slug = ?").get(field(form, "productSlug"));
  return product ? { kind: "design", productId: product.id as number } : null;
}

export async function artworkAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const details = parseArtwork({
    productSlug: field(form, "productSlug"), title: field(form, "title"), note: field(form, "note"), colour: field(form, "colour"),
  });
  if (typeof details === "string") return problem(details);
  const owner = readOwner(form);
  return owner && updateArtwork(owner, Number(field(form, "itemId")), details) ? done("Design saved.") : problem("That design was not found.");
}

export async function publishAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const owner = readOwner(form);
  const count = owner ? publishArtwork(owner, texts(form, "itemIds").map(Number)) : 0;
  return count ? done(`${count} ${count === 1 ? "design is" : "designs are"} now published.`) : problem("There was nothing to publish.");
}

export async function artworkCommandAction(form: FormData): Promise<void> {
  await requireAdmin();
  const command = field(form, "command");
  const owner = readOwner(form);
  if (owner && isArtworkCommand(command)) runArtworkCommand(owner, Number(field(form, "itemId")), command);
  revalidatePath("/", "layout");
}

export async function deleteLogoAction(form: FormData): Promise<void> {
  await requireAdmin();
  deleteLogo(clientId(form), Number(field(form, "logoId")));
  revalidatePath("/admin", "layout");
}

/** slug is null for a new product. The data arrives from a browser, so parseProduct checks all of it. */
export async function saveProductAction(slug: string | null, data: unknown): Promise<SaveState> {
  await requireAdmin();
  const product = parseProduct(data);
  if (Array.isArray(product)) return { ok: false, message: "Nothing was saved. Fix these:", details: product };
  try {
    const saved = saveProduct(typeof slug === "string" ? slug : null, product);
    if (!saved) return { ok: false, message: "That product was not found." };
    revalidatePath("/", "layout");
    return { ok: true, message: "Product saved.", slug: saved };
  } catch (error) {
    if (!(error instanceof PriceConflict)) throw error;
    return { ok: false, message: "This product was changed somewhere else. Reload the page and try again." };
  }
}

export async function productHiddenAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const hidden = field(form, "hidden") === "yes";
  if (!setProductHidden(field(form, "productSlug"), hidden)) return problem("That product was not found.");
  return done(hidden ? "Hidden. Customers can no longer see or order it." : "Customers can now see this product.");
}
