// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  addMonths,
  balance,
  dueReminder,
  effectiveDueDate,
  instalmentStates,
  splitInstalments,
  type ReminderSettings,
} from "./invoice-core";
import {
  buildReminderEmail,
  planRecurringCopy,
  runInvoicingJobs,
  type JobDeps,
  type JobDocument,
  type OutgoingInvoiceEmail,
} from "./invoicing-jobs";

const doc = (overrides: Partial<JobDocument> = {}): JobDocument => ({
  id: "inv-1",
  user_id: "user-1",
  brand_id: null,
  doc_type: "invoice",
  doc_number: "INV-7",
  title: "Monthly retainer",
  template: "modern",
  issue_date: "2026-12-01",
  due_date: "2026-12-15",
  currency: "KES",
  from_party: { name: "Acme Ltd", email: "billing@acme.co.ke", mpesa_paybill: "400200" },
  to_party: { name: "Wanjiku", email: "wanjiku@example.com" },
  items: [{ quantity: 1, price: 30000 }],
  tax_rate: 0,
  discount: 0,
  notes: "",
  terms: "",
  primary_color: "#000",
  accent_color: "#000",
  signature_name: "",
  signature_title: "",
  signature_data: null,
  status: "sent",
  payments: [],
  instalments: [],
  credits: [],
  recurrence: null,
  auto_remind: true,
  share_token: "tok-123",
  ...overrides,
});

const settings: ReminderSettings = { enabled: true, before_days: 3, after_days: [1, 7, 14] };

describe("payment plans, credits and refunds", () => {
  it("splits evenly with the rounding on the last instalment", () => {
    const plan = splitInstalments(1000, 3, "2026-01-31");
    expect(plan.map((p) => p.amount)).toEqual([333.33, 333.33, 333.34]);
    expect(plan.map((p) => p.due_date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
  });

  it("applies payments and credits to instalments oldest first", () => {
    const d = doc({
      instalments: [
        { id: "a", due_date: "2026-12-15", amount: 10000 },
        { id: "b", due_date: "2027-01-15", amount: 20000 },
      ],
      payments: [{ id: "p", amount: 8000, date: "2026-12-10", method: "mpesa", reference: "" }],
      credits: [{ id: "c", amount: 4000, date: "2026-12-11", reason: "", credit_note_id: null }],
    });
    expect(instalmentStates(d).map((i) => i.remaining)).toEqual([0, 18000]);
    expect(effectiveDueDate(d)).toBe("2027-01-15");
    expect(balance(d)).toBe(18000);
  });

  it("adds refunds back to the balance", () => {
    const d = doc({
      payments: [
        { id: "p", amount: 30000, date: "2026-12-10", method: "mpesa", reference: "" },
        { id: "r", amount: 5000, date: "2026-12-12", method: "mpesa", reference: "", kind: "refund" },
      ],
    });
    expect(balance(d)).toBe(5000);
  });
});

describe("dueReminder", () => {
  it("sends the heads-up, then overdue steps, once each", () => {
    expect(dueReminder(doc(), settings, "2026-12-12", new Set())?.daysLate).toBe(-3);
    expect(dueReminder(doc(), settings, "2026-12-13", new Set(["inv-1:2026-12-15:-3"]))).toBeNull();
    expect(dueReminder(doc(), settings, "2026-12-16", new Set())?.key).toBe("inv-1:2026-12-15:1");
    expect(dueReminder(doc(), settings, "2026-12-22", new Set())?.key).toBe("inv-1:2026-12-15:7");
    expect(dueReminder(doc(), settings, "2026-12-26", new Set())).toBeNull();
  });

  it("skips paid, draft and switched-off cases", () => {
    expect(dueReminder(doc({ status: "paid" }), settings, "2026-12-16", new Set())).toBeNull();
    expect(dueReminder(doc({ status: "draft" }), settings, "2026-12-16", new Set())).toBeNull();
    expect(dueReminder(doc(), { ...settings, enabled: false }, "2026-12-16", new Set())).toBeNull();
  });
});

describe("emails", () => {
  it("writes an overdue reminder with the link and payment details", () => {
    const email = buildReminderEmail(doc(), "https://zuridoc.com/invoice/tok-123", "2026-12-22");
    expect(email.subject).toBe("Overdue: invoice INV-7 (KES 30,000.00)");
    expect(email.text).toContain("was due on 15 Dec 2026 and is now 7 days overdue");
    expect(email.text).toContain("M-Pesa Paybill: 400200, Account: INV-7");
    expect(email.html).toContain('href="https://zuridoc.com/invoice/tok-123"');
  });

  it("escapes client-supplied text in the HTML", () => {
    const email = buildReminderEmail(
      doc({ to_party: { name: "<script>x</script>", email: "a@b.co" } }),
      "https://zuridoc.com/invoice/t",
      "2026-12-22",
    );
    expect(email.html).not.toContain("<script>");
  });
});

describe("planRecurringCopy", () => {
  it("copies the invoice with the same payment terms and moves the schedule on", () => {
    const { copy, nextRecurrence } = planRecurringCopy(doc(), {
      interval: "monthly",
      next_date: "2027-01-01",
      end_date: "2027-01-31",
      auto_send: true,
      active: true,
      count: 0,
    });
    expect(copy.doc_number).toBe("INV-7-02");
    expect(copy.issue_date).toBe("2027-01-01");
    expect(copy.due_date).toBe("2027-01-15");
    expect(copy.recurring_source_id).toBe("inv-1");
    expect(nextRecurrence).toMatchObject({ next_date: "2027-02-01", count: 1, active: false });
  });
});

describe("runInvoicingJobs", () => {
  function fakeDeps(over: Partial<JobDeps> = {}) {
    const sent: OutgoingInvoiceEmail[] = [];
    const claimed = new Set<string>();
    const inserted: Omit<JobDocument, "id">[] = [];
    const updates: [string, Record<string, unknown>][] = [];
    const deps: JobDeps = {
      today: "2026-12-16",
      siteUrl: "https://zuridoc.com",
      fromAddress: "invoices@zuridoc.com",
      newToken: () => "new-token",
      listDueRecurring: async () => [],
      insertDocument: async (row) => {
        inserted.push(row);
        return { ...row, id: `copy-${inserted.length}` } as JobDocument;
      },
      updateDocument: async (id, values) => {
        updates.push([id, values]);
      },
      listReminderSettings: async () => [
        {
          user_id: "user-1",
          auto_reminders: true,
          remind_before_days: 3,
          remind_after_days: [1, 7],
          reply_to_email: null,
        },
      ],
      listOpenInvoices: async () => [doc()],
      sentKeys: async () => new Set(),
      claimEmail: async (entry) => {
        if (claimed.has(entry.dedupe_key)) return false;
        claimed.add(entry.dedupe_key);
        return true;
      },
      releaseEmail: async (key) => {
        claimed.delete(key);
      },
      sendEmail: async (email) => {
        sent.push(email);
      },
      ...over,
    };
    return { deps, sent, inserted, updates, claimed };
  }

  it("sends a due reminder from Zuridoc with the seller as reply-to", async () => {
    const { deps, sent } = fakeDeps();
    const result = await runInvoicingJobs(deps);
    expect(result).toMatchObject({ remindersSent: 1, errors: [] });
    expect(sent[0]).toMatchObject({
      to: "wanjiku@example.com",
      from: '"Acme Ltd via Zuridoc" <invoices@zuridoc.com>',
      reply_to: "billing@acme.co.ke",
    });
    // Running again the same day sends nothing new.
    const again = await runInvoicingJobs(deps);
    expect(again.remindersSent).toBe(0);
  });

  it("frees the slot when sending fails, so tomorrow can retry", async () => {
    const { deps, claimed } = fakeDeps({
      sendEmail: async () => {
        throw new Error("Resend down");
      },
    });
    const result = await runInvoicingJobs(deps);
    expect(result.errors[0]).toContain("Resend down");
    expect(claimed.size).toBe(0);
  });

  it("creates and emails a recurring invoice", async () => {
    const template = doc({
      recurrence: {
        interval: "monthly",
        next_date: "2026-12-16",
        end_date: null,
        auto_send: true,
        active: true,
        count: 0,
      },
    });
    const { deps, sent, inserted, updates } = fakeDeps({
      listDueRecurring: async () => [template],
      listReminderSettings: async () => [],
    });
    const result = await runInvoicingJobs(deps);
    expect(result).toMatchObject({ recurringCreated: 1, invoicesEmailed: 1 });
    expect(inserted[0]).toMatchObject({ status: "sent", share_token: "new-token" });
    expect(updates[0][1]).toMatchObject({ recurrence: { next_date: "2027-01-16", count: 1 } });
    expect(sent[0].subject).toBe("Invoice INV-7-02 from Acme Ltd");
  });
});
