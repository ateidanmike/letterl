import type { BusinessDoc, DocType, LineItem, Party } from "./types";

/** Kenya's standard VAT rate (VAT Act 2013, s.5). */
export const KENYA_VAT_RATE = 16;

/** Seller details that Kenyan documents carry and that we copy between documents. */
export const KENYA_SELLER_FIELDS = [
  "kra_pin",
  "mpesa_paybill",
  "mpesa_account",
  "mpesa_till",
  "bank_details",
] as const satisfies readonly (keyof Party)[];

export type KenyaDocStarter = {
  id: string;
  doc_type: DocType;
  name: string;
  description: string;
  title: string;
  /** Days from the issue date to the due / valid-until date; null leaves it empty. */
  due_in_days: number | null;
  tax_rate: number;
  items: Omit<LineItem, "id">[];
  notes: string;
  terms: string;
};

export const KENYA_DOC_STARTERS: KenyaDocStarter[] = [
  {
    id: "ke-invoice",
    doc_type: "invoice",
    name: "Tax invoice (KES, 16% VAT)",
    description: "KRA PIN, VAT at 16% and M-Pesa paybill details",
    title: "Tax Invoice",
    due_in_days: 30,
    tax_rate: KENYA_VAT_RATE,
    items: [
      { description: "Professional services", quantity: 1, price: 25000 },
      { description: "Materials and supplies", quantity: 2, price: 3500 },
    ],
    notes: "Thank you for your business. Please quote the invoice number when paying.",
    terms:
      "Payment due within 30 days of the invoice date. Amounts are in Kenya Shillings, with VAT at 16% shown separately. Goods remain the property of the seller until paid for in full.",
  },
  {
    id: "ke-quotation",
    doc_type: "quotation",
    name: "Quotation (KES, valid 30 days)",
    description: "Priced in KES with VAT, valid for 30 days",
    title: "Quotation",
    due_in_days: 30,
    tax_rate: KENYA_VAT_RATE,
    items: [
      { description: "Supply of goods as specified", quantity: 1, price: 50000 },
      { description: "Delivery within Nairobi", quantity: 1, price: 2500 },
      { description: "Installation and setup", quantity: 1, price: 7500 },
    ],
    notes:
      "We look forward to working with you. Contact us with any questions about this quotation.",
    terms:
      "This quotation is valid for 30 days from the date above. Prices are in Kenya Shillings, with VAT at 16% shown separately. A 50% deposit confirms the order and the balance is due on delivery.",
  },
  {
    id: "ke-receipt",
    doc_type: "receipt",
    name: "Payment receipt (M-Pesa)",
    description: "Confirms a payment with its M-Pesa code",
    title: "Payment Receipt",
    due_in_days: null,
    // A receipt records the amount actually paid, which already includes any VAT.
    tax_rate: 0,
    items: [{ description: "Payment received for invoice no. ____", quantity: 1, price: 0 }],
    notes: "Paid via M-Pesa. Transaction code: __________",
    terms: "Thank you for your payment. Please keep this receipt for your records.",
  },
];

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Kenyan seller details (KRA PIN, M-Pesa, bank) from an earlier document's from_party. */
export function pickKenyaSellerFields(fromParty: unknown): Partial<Party> {
  if (!fromParty || typeof fromParty !== "object") return {};
  const source = fromParty as Record<string, unknown>;
  const out: Partial<Party> = {};
  for (const key of KENYA_SELLER_FIELDS) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) out[key] = value;
  }
  return out;
}

/**
 * Columns for a new business_documents row made from a Kenyan starter.
 * `previousSeller` carries the KRA PIN and payment details the user entered last time.
 */
export function kenyaStarterRow(
  starter: KenyaDocStarter,
  issueDate: string,
  previousSeller: Partial<Party> = {},
): Pick<
  BusinessDoc,
  | "doc_type"
  | "title"
  | "currency"
  | "tax_rate"
  | "discount"
  | "issue_date"
  | "due_date"
  | "items"
  | "notes"
  | "terms"
  | "from_party"
> {
  return {
    doc_type: starter.doc_type,
    title: starter.title,
    currency: "KES",
    tax_rate: starter.tax_rate,
    discount: 0,
    issue_date: issueDate,
    due_date: starter.due_in_days === null ? null : addDays(issueDate, starter.due_in_days),
    items: starter.items.map((item) => ({ ...item, id: crypto.randomUUID() })),
    notes: starter.notes,
    terms: starter.terms,
    // Name, address and contacts are filled from the brand when the editor opens.
    from_party: { name: "", address: "", email: "", phone: "", ...previousSeller },
  };
}
