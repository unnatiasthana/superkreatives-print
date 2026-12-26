"use server";
// Public endpoint: anyone can call this with any data. All checks live in lead-service.ts.
import { clientAddress } from "./admin-session";
import type { LeadInput, LeadResult } from "./contract";
import { saveLead } from "./lead-service";
import { notifyTeam } from "./notifier";

/** Error keys: name, company, email, reference, categories, or form. The answer never reveals whether an email is known. */
export async function submitLead(input: LeadInput): Promise<LeadResult> {
  try {
    const { result, saved } = saveLead(input, await clientAddress());
    if (saved) notifyTeam({ subject: `New catalogue request from ${saved.company}`, text: `${saved.name}, ${saved.email}. Open Clients in the dashboard.` });
    return result;
  } catch (error) {
    console.error("submitLead failed", error);
    return { ok: false, errors: { form: "We could not send your details. Please try again." } };
  }
}
