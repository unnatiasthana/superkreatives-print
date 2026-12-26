"use server";
// Public endpoints: anyone can call these with any data. All checks live in order-service.ts.
import type { CartLineInput, OrderInput, Quote, SubmitResult } from "./contract";
import { notifyTeam } from "./notifier";
import { createOrder, quoteCart } from "./order-service";
import { getClient } from "./session";

/**
 * Error keys: `form`, `lines`, a contact field such as `email`, or `lines.<index>.<field>`,
 * where field is productSlug, design, colour, items or notes.
 */
export async function submitOrder(input: OrderInput): Promise<SubmitResult> {
  try {
    const client = await getClient();
    if (!client) return { ok: false, errors: { form: "Please open your private link again to sign in." } };
    const result = createOrder(input, client.id);
    if (result.ok) {
      const { reference } = result;
      notifyTeam({ subject: `New request ${reference}`, text: `From ${client.name}, ${client.company}. Open Orders in the dashboard.` });
    }
    return result;
  } catch (error) {
    console.error("submitOrder failed", error);
    return { ok: false, errors: { form: "We could not save your request. Please try again." } };
  }
}

/** Lines that are not valid or not available to this visitor have a null price, like lines that need a quote. */
export async function getCartQuote(lines: CartLineInput[], province: string): Promise<Quote> {
  try {
    return quoteCart(lines, province, (await getClient())?.id ?? null);
  } catch (error) {
    console.error("getCartQuote failed", error);
    return { lineCents: [], itemsCents: null, shippingCents: null, totalCents: null };
  }
}
