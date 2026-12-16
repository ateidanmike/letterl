import { describe, expect, it } from "vitest";
import {
  KENYA_DOC_STARTERS,
  KENYA_VAT_RATE,
  kenyaStarterRow,
  pickKenyaSellerFields,
} from "./kenya-templates";
import { calcTotals, formatDocDate, paymentLines, taxLabel } from "./types";

const starter = (id: string) => KENYA_DOC_STARTERS.find((s) => s.id === id)!;

describe("Kenyan document starters", () => {
  it("covers every document type, with unique ids", () => {
    const types = new Set(KENYA_DOC_STARTERS.map((s) => s.doc_type));
    expect([...types].sort()).toEqual([
      "delivery_note",
      "invoice",
      "proforma",
      "quotation",
      "receipt",
    ]);
    const ids = KENYA_DOC_STARTERS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("does not add VAT to VAT-exempt rent and school fees", () => {
    expect(kenyaStarterRow(starter("ke-rent-invoice"), "2026-12-14").tax_rate).toBe(0);
    expect(kenyaStarterRow(starter("ke-school-fees-invoice"), "2026-12-14").tax_rate).toBe(0);
  });

  it("prices an invoice in KES with 16% VAT and a due date 30 days out", () => {
    const row = kenyaStarterRow(starter("ke-invoice"), "2026-12-14");
    expect(row.currency).toBe("KES");
    expect(row.tax_rate).toBe(KENYA_VAT_RATE);
    expect(row.due_date).toBe("2027-01-13");
    const totals = calcTotals(row);
    expect(totals.subtotal).toBe(32000);
    expect(totals.tax).toBe(5120);
    expect(totals.total).toBe(37120);
  });

  it("leaves a receipt without a due date or VAT on top", () => {
    const row = kenyaStarterRow(starter("ke-receipt"), "2026-12-14");
    expect(row.due_date).toBeNull();
    expect(row.tax_rate).toBe(0);
  });

  it("gives every line item its own id", () => {
    const row = kenyaStarterRow(starter("ke-quotation"), "2026-12-14");
    const ids = row.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("carries the seller's KRA PIN and payment details from an earlier document", () => {
    const previous = pickKenyaSellerFields({
      name: "Old name",
      kra_pin: "P051234567X",
      mpesa_paybill: "522522",
      mpesa_till: " ",
      unrelated: "x",
    });
    expect(previous).toEqual({ kra_pin: "P051234567X", mpesa_paybill: "522522" });
    const row = kenyaStarterRow(starter("ke-invoice"), "2026-12-14", previous);
    expect(row.from_party).toMatchObject({
      name: "",
      kra_pin: "P051234567X",
      mpesa_paybill: "522522",
    });
  });

  it("ignores missing or malformed from_party data", () => {
    expect(pickKenyaSellerFields(null)).toEqual({});
    expect(pickKenyaSellerFields("text")).toEqual({});
  });
});

describe("Kenyan formatting", () => {
  it("shows KES document dates day first", () => {
    expect(formatDocDate("2026-12-04", { currency: "KES" })).toBe("4 Dec 2026");
    expect(formatDocDate("2026-12-04", { currency: "USD" })).toBe("2026-12-04");
    expect(formatDocDate("not a date", { currency: "KES" })).toBe("not a date");
  });

  it("calls the tax VAT on KES documents", () => {
    expect(taxLabel({ currency: "KES", tax_rate: 16 })).toBe("VAT (16%)");
    expect(taxLabel({ currency: "USD", tax_rate: 8 })).toBe("Tax (8%)");
  });

  it("lists M-Pesa and bank payment details, using the document number as the account", () => {
    const party = { name: "", address: "", email: "", phone: "" };
    expect(paymentLines({ doc_number: "ACME-1", from_party: party })).toEqual([]);
    expect(
      paymentLines({
        doc_number: "ACME-1",
        from_party: {
          ...party,
          mpesa_paybill: "522522",
          mpesa_till: "123456",
          bank_details: "KCB, Moi Ave, 1234",
        },
      }),
    ).toEqual([
      "M-Pesa Paybill: 522522, Account: ACME-1",
      "M-Pesa Buy Goods Till: 123456",
      "Bank: KCB, Moi Ave, 1234",
    ]);
    expect(
      paymentLines({
        doc_number: "ACME-1",
        from_party: { ...party, mpesa_paybill: "522522", mpesa_account: "SHOP" },
      }),
    ).toEqual(["M-Pesa Paybill: 522522, Account: SHOP"]);
  });
});
