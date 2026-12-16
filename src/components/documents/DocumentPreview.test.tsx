import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DocumentPreview } from "./DocumentPreview";
import { DEFAULT_DOC, DOC_TEMPLATES, type BusinessDoc } from "@/lib/documents/types";
import { KENYA_DOC_STARTERS, kenyaStarterRow } from "@/lib/documents/kenya-templates";

function kenyanDoc(id: string, overrides: Partial<BusinessDoc> = {}): BusinessDoc {
  const starter = KENYA_DOC_STARTERS.find((s) => s.id === id)!;
  const row = kenyaStarterRow(starter, "2026-12-14", {
    kra_pin: "P051234567X",
    mpesa_paybill: "522522",
  });
  return { ...DEFAULT_DOC, ...row, doc_number: "ACME-20261214-0001", ...overrides };
}

describe("DocumentPreview for Kenyan documents", () => {
  afterEach(cleanup);

  it.each(DOC_TEMPLATES.map((t) => t.id).filter((id) => id !== "delivery_simple"))(
    "shows the KRA PIN, VAT and M-Pesa details on the %s template",
    (template) => {
      render(<DocumentPreview doc={kenyanDoc("ke-invoice", { template })} />);
      expect(screen.getByText("KRA PIN: P051234567X")).toBeTruthy();
      expect(screen.getByText("VAT (16%)")).toBeTruthy();
      expect(screen.getByText("How to pay")).toBeTruthy();
      expect(screen.getByText("M-Pesa Paybill: 522522, Account: ACME-20261214-0001")).toBeTruthy();
    },
  );

  it("labels a quotation's end date as valid until, in day-month-year form", () => {
    render(<DocumentPreview doc={kenyanDoc("ke-quotation")} />);
    expect(screen.getByText("Valid until:")).toBeTruthy();
    expect(screen.getByText("13 Jan 2027")).toBeTruthy();
  });

  it("titles a proforma invoice and asks for payment by its due date", () => {
    render(<DocumentPreview doc={kenyanDoc("ke-proforma")} />);
    expect(screen.getByText("PROFORMA INVOICE")).toBeTruthy();
    expect(screen.getByText("Due:")).toBeTruthy();
    expect(screen.getByText("How to pay")).toBeTruthy();
  });

  it("does not ask for payment on a receipt", () => {
    render(<DocumentPreview doc={kenyanDoc("ke-receipt")} />);
    expect(screen.queryByText("How to pay")).toBeNull();
  });
});
