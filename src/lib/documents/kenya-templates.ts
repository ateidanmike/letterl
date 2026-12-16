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
    id: "ke-proforma",
    doc_type: "proforma",
    name: "Proforma invoice (KES)",
    description: "Bill a customer in advance, before you supply",
    title: "Proforma Invoice",
    due_in_days: 14,
    tax_rate: KENYA_VAT_RATE,
    items: [
      { description: "Goods as per your order", quantity: 10, price: 4500 },
      { description: "Delivery and handling", quantity: 1, price: 3000 },
    ],
    notes:
      "Goods will be dispatched once payment is received. A tax invoice will follow on delivery.",
    terms:
      "This proforma invoice is valid for 14 days. Amounts are in Kenya Shillings, with VAT at 16% shown separately. It is not a tax invoice.",
  },
  {
    id: "ke-rent-invoice",
    doc_type: "invoice",
    name: "Rent invoice (residential)",
    description: "Monthly rent and service charge for tenants",
    title: "Rent Invoice",
    due_in_days: 5,
    // Letting of residential premises is VAT-exempt in Kenya.
    tax_rate: 0,
    items: [
      { description: "Rent for [Month Year], House No. [__]", quantity: 1, price: 25000 },
      { description: "Service charge (security, garbage, water)", quantity: 1, price: 2000 },
    ],
    notes: "Please use your house number as the account number when paying.",
    terms:
      "Rent is payable in advance by the 5th of each month. A late payment fee of [10]% applies after that date. Residential rent is exempt from VAT.",
  },
  {
    id: "ke-school-fees-invoice",
    doc_type: "invoice",
    name: "School fees invoice",
    description: "Term fees broken down per vote head",
    title: "School Fees Invoice",
    due_in_days: 14,
    // Educational services are VAT-exempt in Kenya.
    tax_rate: 0,
    items: [
      { description: "Tuition, Term [One] [Year]", quantity: 1, price: 18000 },
      { description: "Lunch programme", quantity: 1, price: 6000 },
      { description: "Transport", quantity: 1, price: 7500 },
      { description: "Activity and trip fee", quantity: 1, price: 1500 },
    ],
    notes:
      "Learner: [Full name], [Grade / Form], Adm. No. [number]. Please use the admission number as the account number when paying.",
    terms:
      "Fees are payable before the start of term. Cash is not accepted at the school. Fees once paid are not refundable.",
  },
  {
    id: "ke-delivery-note",
    doc_type: "delivery_note",
    name: "Delivery note",
    description: "Goods delivered, with space for the customer to sign",
    title: "Delivery Note",
    due_in_days: null,
    tax_rate: 0,
    items: [
      { description: "[Item description, size / model]", quantity: 1, price: 0 },
      { description: "[Item description, size / model]", quantity: 1, price: 0 },
    ],
    notes: "Delivered by: [Driver name], vehicle [KXX 000X]. LPO No. [number].",
    terms: "Goods received in good order and condition. Report any shortages within 24 hours.",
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
  {
    id: "ke-cash-sale",
    doc_type: "receipt",
    name: "Cash sale receipt",
    description: "Over-the-counter sale paid in cash or M-Pesa",
    title: "Cash Sale",
    due_in_days: null,
    tax_rate: 0,
    items: [
      { description: "[Item]", quantity: 1, price: 0 },
      { description: "[Item]", quantity: 1, price: 0 },
    ],
    notes: "Paid by: [Cash / M-Pesa code __________]. Served by: [name].",
    terms: "Goods once sold are not returnable unless faulty. Thank you for shopping with us.",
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
