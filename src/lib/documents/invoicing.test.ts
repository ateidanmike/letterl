import { describe, expect, it } from "vitest";
import { DEFAULT_DOC, type BusinessDoc } from "./types";
import {
  agingBucket,
  amountPaid,
  balanceDue,
  collectionStatus,
  mainCurrency,
  parsePayments,
  reminderMessage,
  statusAfterPayments,
  summarize,
  whatsappNumber,
  type Payment,
} from "./invoicing";

const TODAY = "2026-12-18";

function invoice(
  overrides: Partial<BusinessDoc> & { payments?: Payment[] } = {},
): BusinessDoc & { payments?: Payment[] } {
  return {
    ...DEFAULT_DOC,
    currency: "KES",
    doc_number: "INV-1",
    status: "sent",
    due_date: "2026-12-30",
    items: [{ id: "a", description: "Design", quantity: 2, price: 5000 }],
    ...overrides,
  };
}

const pay = (amount: number, date = TODAY): Payment => ({
  id: crypto.randomUUID(),
  amount,
  date,
  method: "mpesa",
  reference: "QK12ABC",
});

describe("payments and balance", () => {
  it("ignores malformed payments", () => {
    expect(parsePayments([{ amount: "x" }, null, { amount: 100, method: "weird" }])).toEqual([
      expect.objectContaining({ amount: 100, method: "other" }),
    ]);
    expect(parsePayments("nope")).toEqual([]);
  });

  it("subtracts payments from the total", () => {
    const doc = invoice({ payments: [pay(3000), pay(2000)] });
    expect(amountPaid(doc)).toBe(5000);
    expect(balanceDue(doc)).toBe(5000);
  });

  it("treats a hand-marked paid invoice as settled", () => {
    expect(balanceDue(invoice({ status: "paid" }))).toBe(0);
  });
});

describe("collectionStatus", () => {
  it("is open before the due date and overdue after it", () => {
    expect(collectionStatus(invoice(), TODAY)).toBe("open");
    expect(collectionStatus(invoice({ due_date: "2026-12-01" }), TODAY)).toBe("overdue");
  });

  it("is part paid, then paid", () => {
    expect(collectionStatus(invoice({ payments: [pay(1000)] }), TODAY)).toBe("partial");
    expect(collectionStatus(invoice({ payments: [pay(10000)] }), TODAY)).toBe("paid");
  });

  it("keeps drafts and archived invoices out of collections", () => {
    expect(collectionStatus(invoice({ status: "draft", due_date: "2026-01-01" }), TODAY)).toBe(
      "draft",
    );
    expect(collectionStatus(invoice({ status: "archived" }), TODAY)).toBe("void");
  });
});

describe("statusAfterPayments", () => {
  it("moves between sent, partial and paid", () => {
    expect(statusAfterPayments(invoice({ payments: [] }))).toBe("sent");
    expect(statusAfterPayments(invoice({ payments: [pay(1)] }))).toBe("partial");
    expect(statusAfterPayments(invoice({ payments: [pay(10000)] }))).toBe("paid");
  });
});

describe("summarize", () => {
  it("adds up outstanding, overdue, due soon and aging for one currency", () => {
    const docs = [
      invoice({ due_date: "2026-12-20" }), // due soon, 10,000
      invoice({ due_date: "2026-11-01", payments: [pay(4000, "2026-12-10")] }), // 47 days late, 6,000
      invoice({ due_date: "2026-12-10" }), // 8 days late, 10,000
      invoice({ status: "draft" }),
      invoice({ currency: "USD" }),
    ];
    const s = summarize(docs, "KES", TODAY);
    expect(s.outstanding).toBe(26000);
    expect(s.overdue).toBe(16000);
    expect(s.overdueCount).toBe(2);
    expect(s.dueSoon).toBe(10000);
    expect(s.collected30d).toBe(4000);
    expect(s.aging).toEqual({
      current: 10000,
      "1_30": 10000,
      "31_60": 6000,
      "61_90": 0,
      "90_plus": 0,
    });
  });

  it("buckets by days late", () => {
    expect(agingBucket(invoice({ due_date: "2026-08-01" }), TODAY)).toBe("90_plus");
  });

  it("picks the most common currency", () => {
    expect(mainCurrency([{ currency: "USD" }, { currency: "KES" }, { currency: "KES" }])).toBe(
      "KES",
    );
    expect(mainCurrency([])).toBe("KES");
  });
});

describe("reminders", () => {
  it("says how late the invoice is and how to pay", () => {
    const doc = invoice({
      due_date: "2026-12-15",
      to_party: { ...DEFAULT_DOC.to_party, name: "Wanjiku" },
      from_party: { ...DEFAULT_DOC.from_party, name: "Acme Ltd", mpesa_paybill: "400200" },
    });
    const msg = reminderMessage(doc, "https://zuridoc.com/invoice/abc", TODAY);
    expect(msg.subject).toContain("Overdue");
    expect(msg.body).toContain("Hi Wanjiku");
    expect(msg.body).toContain("15 Dec 2026");
    expect(msg.body).toContain("3 days overdue");
    expect(msg.body).toContain("M-Pesa Paybill: 400200, Account: INV-1");
    expect(msg.body).toContain("https://zuridoc.com/invoice/abc");
  });

  it("formats Kenyan numbers for WhatsApp", () => {
    expect(whatsappNumber("0712 345 678")).toBe("254712345678");
    expect(whatsappNumber("+254 712 345 678")).toBe("254712345678");
    expect(whatsappNumber("712345678")).toBe("254712345678");
  });
});

describe("export", async () => {
  const { invoicesCsv, transactionsCsv } = await import("./invoicing-export");
  it("writes invoices and transactions as CSV Excel can open", () => {
    const doc = invoice({
      to_party: { ...DEFAULT_DOC.to_party, name: 'Mama "Mboga", Ltd', email: "=cmd" },
      payments: [pay(4000, "2026-12-10"), { ...pay(1000, "2026-12-12"), kind: "refund" }],
    });
    const csv = invoicesCsv([doc], TODAY);
    expect(csv.startsWith("\uFEFFInvoice number,")).toBe(true);
    expect(csv).toContain('"Mama ""Mboga"", Ltd"');
    expect(csv).toContain("'=cmd");
    expect(csv).toContain(",10000.00,0.00,4000.00,1000.00,7000.00,Part paid");
    const tx = transactionsCsv([doc]);
    expect(tx).toContain("2026-12-12,Refund,INV-1");
    expect(tx).toContain(",-1000.00");
  });
});
