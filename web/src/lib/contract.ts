// Shared contract. Safe to import from client code: contains no supplier data.
export type Colour = { name: string; hex: string };
export type PriceMode = "unit" | "batch" | "quote";
/** unit: price is per piece, any quantity. batch: price is for the whole `qty`. quote: no price shown. */
export type PublicVariant = { id: number; options: string[]; qty: number; priceCents: number | null };
export type PublicProduct = {
  slug: string; category: string; name: string; material: string; mode: PriceMode;
  colours: Colour[]; optionLabels: string[]; variants: PublicVariant[]; turnaround: string;
  fromCents: number | null;
  /** Charged once per cart line, whatever the quantity (e.g. embroidery setup). Customer price. */
  setupFee: { label: string; priceCents: number } | null;
  designs: Design[]; // published only; may be empty
};
/** A generic design for one product, managed in the dashboard. */
export type Design = { id: number; name: string; description: string; imageUrl: string };
export type OrderItemInput = { variantId: number | null; quantity: number };
/** One cart line. Exactly one of designId (generic catalogue) or catalogueItemId (client's own catalogue) is set. */
export type CartLineInput = {
  productSlug: string; designId: number | null; catalogueItemId: number | null; colour: string | null;
  items: OrderItemInput[]; // garments: one entry per size. quote products: one entry, variantId null
  notes: string;
};
export type OrderInput = {
  lines: CartLineInput[];
  name: string; email: string; phone: string; company: string;
  addressLine: string; city: string; province: string; postalCode: string; notes: string;
};
/** The signed-in client, as shown to that client. */
export type ClientProfile = {
  id: number; name: string; company: string; email: string; phone: string;
  addressLine: string; city: string; province: string; postalCode: string;
};
/** Pop-up form on the public site. The team uses the same fields in the dashboard. */
export type LeadInput = {
  name: string; company: string; email: string; reference: string; // website or social media page, optional
  categories: string[]; // category slugs they want
  fax: string; // honeypot: must stay empty, hidden from people
};
export type LeadResult = { ok: true } | { ok: false; errors: Record<string, string> };
/** A signed-in client's own past request. */
export type MyRequest = {
  reference: string; createdAt: string; status: string; quote: Quote;
  lines: { productName: string; designTitle: string; colour: string | null; summary: string; imageUrl: string | null }[];
};
/** A design we prepared for one client. imageUrl is an access-checked route, never a public file. */
export type CatalogueItem = { id: number; productSlug: string; title: string; note: string; imageUrl: string;
  colour: string | null; // set when the design fits one garment colour only; the client then has no colour choice
};
/** shippingCents null: confirmed later by the team. itemsCents null: at least one line needs a quote. */
export type Quote = { lineCents: (number | null)[]; itemsCents: number | null; shippingCents: number | null; totalCents: number | null };
export type SubmitResult = { ok: true; reference: string; quote: Quote } | { ok: false; errors: Record<string, string> };
export const CATEGORIES = [
  ["t-shirts", "T-Shirts"], ["hoodies", "Hoodies"], ["caps", "Caps"], ["bags", "Bags"], ["tumblers", "Tumblers"], ["bottles", "Bottles"],
  ["calendars", "Calendars"], ["notepads", "Notepads"], ["keychains", "Keychains"], ["stickers", "Stickers"],
] as const;
export const PROVINCES = ["AB","BC","MB","NB","NL","NS","NT","NU","ON","PE","QC","SK","YT"] as const;
export const formatCAD = (c: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(c / 100);
