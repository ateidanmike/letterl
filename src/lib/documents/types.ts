export type DocType =
  | "invoice"
  | "proforma"
  | "receipt"
  | "quotation"
  | "delivery_note"
  | "credit_note";
export type DocumentStatus = "draft" | "sent" | "paid" | "partial" | "archived";

export const DOCUMENT_STATUSES: { id: DocumentStatus; name: string }[] = [
  { id: "draft", name: "Draft" },
  { id: "sent", name: "Sent" },
  { id: "paid", name: "Paid" },
  { id: "partial", name: "Partial" },
  { id: "archived", name: "Archived" },
];

export const DOC_TYPES: { id: DocType; name: string; label: string; description: string }[] = [
  { id: "invoice", name: "Invoice", label: "INVOICE", description: "Bill clients for products or services" },
  { id: "proforma", name: "Proforma Invoice", label: "PROFORMA INVOICE", description: "Bill in advance, before goods or services are supplied" },
  { id: "receipt", name: "Receipt", label: "RECEIPT", description: "Confirm payments received" },
  { id: "quotation", name: "Quotation", label: "QUOTATION", description: "Send price estimates and proposals" },
  { id: "delivery_note", name: "Delivery Note", label: "DELIVERY NOTE", description: "Confirm goods shipped or delivered" },
  { id: "credit_note", name: "Credit Note", label: "CREDIT NOTE", description: "Reduce what a client owes on an invoice" },
];

export type Party = {
  name: string;
  address: string;
  email: string;
  phone: string;
  website?: string;
  /** KRA PIN, e.g. P051234567X. */
  kra_pin?: string;
  /** Seller's M-Pesa paybill number. */
  mpesa_paybill?: string;
  /** Paybill account number; left empty, customers use the document number. */
  mpesa_account?: string;
  /** Seller's M-Pesa Buy Goods till number. */
  mpesa_till?: string;
  /** Bank name, branch and account, free text. */
  bank_details?: string;
};

export type LineItem = {
  id: string;
  description: string;
  quantity: number;
  price: number;
};

export type DocTemplateId =
  | "modern"
  | "classic"
  | "minimal"
  | "bold"
  | "sidebar"
  | "label_band"
  | "mono"
  | "vertical"
  | "geometric"
  | "delivery_simple";

export const DOC_TEMPLATES: { id: DocTemplateId; name: string }[] = [
  { id: "modern", name: "Modern" },
  { id: "classic", name: "Classic" },
  { id: "minimal", name: "Minimal" },
  { id: "bold", name: "Bold" },
  { id: "sidebar", name: "Sidebar" },
  { id: "label_band", name: "Label & Band" },
  { id: "mono", name: "Monochrome" },
  { id: "vertical", name: "Vertical Tab" },
  { id: "geometric", name: "Geometric" },
  { id: "delivery_simple", name: "Delivery Note" },
];

export type BusinessDoc = {
  id?: string;
  doc_type: DocType;
  doc_number: string;
  title: string;
  template: DocTemplateId;
  issue_date: string | null;
  due_date: string | null;
  currency: string;
  from_party: Party;
  to_party: Party;
  items: LineItem[];
  tax_rate: number;
  discount: number;
  notes: string;
  terms: string;
  primary_color: string;
  accent_color: string;
  show_qr: boolean;
  qr_text: string;
  show_company_stamp: boolean;
  company_stamp_data?: string | null;
  signature_name: string;
  signature_title: string;
  signature_data?: string | null;
  status: DocumentStatus;
  logo_url?: string | null;
};

export const DEFAULT_DOC: BusinessDoc = {
  doc_type: "invoice",
  doc_number: "0001",
  title: "Untitled document",
  template: "modern",
  issue_date: new Date().toISOString().slice(0, 10),
  due_date: null,
  currency: "USD",
  from_party: { name: "", address: "", email: "", phone: "" },
  to_party: { name: "", address: "", email: "", phone: "" },
  items: [{ id: crypto.randomUUID(), description: "Service or product", quantity: 1, price: 0 }],
  tax_rate: 0,
  discount: 0,
  notes: "",
  terms: "Payment due within 30 days.",
  primary_color: "#0067ec",
  accent_color: "#011b43",
  show_qr: false,
  qr_text: "",
  show_company_stamp: false,
  company_stamp_data: null,
  signature_name: "",
  signature_title: "",
  status: "draft",
};

export function calcTotals(doc: Pick<BusinessDoc, "items" | "tax_rate" | "discount">) {
  const subtotal = doc.items.reduce((s, i) => s + i.quantity * i.price, 0);
  const discount = Number(doc.discount) || 0;
  const taxBase = Math.max(0, subtotal - discount);
  const tax = (taxBase * (Number(doc.tax_rate) || 0)) / 100;
  const total = taxBase + tax;
  return { subtotal, discount, tax, total };
}

export function formatMoney(n: number, currency = "USD") {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export const CURRENCIES = ["USD", "EUR", "GBP", "KES", "NGN", "ZAR", "INR", "CAD", "AUD", "JPY"];

/** Kenyan documents (priced in KES) show dates as "14 Dec 2026" and tax as VAT. */
export function isKenyanDoc(doc: Pick<BusinessDoc, "currency">) {
  return doc.currency === "KES";
}

/** A stored YYYY-MM-DD date as shown on the document. */
export function formatDocDate(isoDate: string, doc: Pick<BusinessDoc, "currency">) {
  if (!isKenyanDoc(doc)) return isoDate;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, y, m, d] = match;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(m) - 1];
  return month ? `${Number(d)} ${month} ${y}` : isoDate;
}

export function taxLabel(doc: Pick<BusinessDoc, "currency" | "tax_rate">) {
  return `${isKenyanDoc(doc) ? "VAT" : "Tax"} (${doc.tax_rate}%)`;
}

/** Documents that ask the customer to pay, and so show a due date and payment details. */
export function asksForPayment(docType: DocType) {
  return docType === "invoice" || docType === "proforma" || docType === "quotation";
}

/** Lines for the "How to pay" box; empty when no payment details are set. */
export function paymentLines(doc: Pick<BusinessDoc, "from_party" | "doc_number">): string[] {
  const p = doc.from_party;
  const lines: string[] = [];
  if (p.mpesa_paybill?.trim()) {
    const account = p.mpesa_account?.trim() || doc.doc_number;
    lines.push(`M-Pesa Paybill: ${p.mpesa_paybill.trim()}, Account: ${account}`);
  }
  if (p.mpesa_till?.trim()) lines.push(`M-Pesa Buy Goods Till: ${p.mpesa_till.trim()}`);
  if (p.bank_details?.trim()) lines.push(`Bank: ${p.bank_details.trim()}`);
  return lines;
}
