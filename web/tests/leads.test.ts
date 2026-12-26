import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { convertLead, countNewLeads, getAdminClient, listNewLeads, markLeadHandled } from "../src/lib/admin-clients";
import type { LeadInput } from "../src/lib/contract";
import { getDb } from "../src/lib/db";
import { submitLead } from "../src/lib/leads";
import { setNotifier } from "../src/lib/notifier";
import { getClient } from "../src/lib/session";
import { newClient, request } from "./helpers";

const lead = (changes: Partial<Record<keyof LeadInput, unknown>> = {}) => ({
  name: "Lee Agent", company: "Lee Mortgages", email: "lee@example.com", reference: "leemortgages.ca", categories: ["caps", "notepads"], fax: "", ...changes,
}) as LeadInput;

beforeEach(() => {
  getDb().exec("DELETE FROM leads; DELETE FROM lead_attempts");
  request.cookies.clear();
  request.after.length = 0;
  request.address = "203.0.113.9";
});

test("a lead is saved once it is valid", async () => {
  const bad: [Partial<Record<keyof LeadInput, unknown>>, string][] = [
    [{ name: " " }, "name"], [{ company: "" }, "company"], [{ email: "x" }, "email"], [{ name: "x".repeat(121) }, "name"], [{ email: ["a@b.co"] }, "email"],
    [{ reference: "x".repeat(301) }, "reference"], [{ categories: ["cars"] }, "categories"], [{ categories: "caps" }, "categories"],
  ];
  for (const [changes, field] of bad) {
    const result = await submitLead(lead(changes));
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors), [field]);
  }
  for (const junk of [null, undefined, "x", []]) assert.equal((await submitLead(junk as never)).ok, false);
  assert.equal(countNewLeads(), 0);
  assert.deepEqual(await submitLead(lead({ categories: ["caps", "caps"] })), { ok: true });
  const [saved] = listNewLeads();
  assert.deepEqual([saved.name, saved.brandReference, saved.interests, saved.existing], ["Lee Agent", "leemortgages.ca", ["caps"], null]);
});

test("the honeypot answers normally but saves nothing", async () => {
  assert.deepEqual(await submitLead(lead({ fax: "http://spam.example" })), { ok: true });
  assert.equal(countNewLeads(), 0);
  assert.equal(request.after.length, 0);
});

test("leads are rate limited per visitor and in total", async () => {
  for (let i = 0; i < 5; i++) assert.ok((await submitLead(lead())).ok);
  const blocked = await submitLead(lead());
  assert.ok(!blocked.ok && blocked.errors.form);
  request.address = "203.0.113.10";
  assert.ok((await submitLead(lead())).ok);
  for (let i = 0; i < 60; i++) { request.address = `198.51.100.${i}`; await submitLead(lead()); }
  assert.equal(countNewLeads(), 60);
});

test("a known email gets the same answer, and only the team sees the match", async () => {
  const id = newClient("Known");
  const known = await submitLead(lead({ email: "AGENT@example.com" }));
  assert.deepEqual(known, await submitLead(lead()));
  assert.deepEqual(listNewLeads().map((l) => l.existing), [null, { id, name: "Known" }]);
});

test("a lead gives no access, even after it becomes a client", async () => {
  await submitLead(lead());
  assert.equal(request.cookies.size, 0);
  assert.equal(await getClient(), null);
  const id = convertLead(listNewLeads()[0].id)!;
  const client = getAdminClient(id)!;
  assert.deepEqual([client.name, client.company, client.interests, client.linkExpiresAt], ["Lee Agent", "Lee Mortgages", ["caps", "notepads"], null]);
  assert.equal(countNewLeads(), 0);
  assert.equal(await getClient(), null);
  await submitLead(lead());
  const again = listNewLeads()[0].id;
  assert.ok(markLeadHandled(again));
  assert.equal(convertLead(again), null, "a lead is used once");
});

test("a failing notifier does not lose a lead", async (t) => {
  t.mock.method(console, "error", () => {});
  setNotifier({ send: () => Promise.reject(new Error("mail is down")) });
  assert.deepEqual(await submitLead(lead()), { ok: true });
  await request.after[0]();
  setNotifier(null);
  assert.equal(countNewLeads(), 1);
});
