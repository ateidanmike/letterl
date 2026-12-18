import {
  amountDueNow,
  balance,
  daysBetween,
  effectiveDueDate,
  netPaid,
  nextInstalment,
  parsePayments,
  round2,
  type PaymentMethod,
  type RecurrenceInterval,
} from "../../../supabase/functions/_shared/invoice-core.ts";
import {
  calcTotals,
  formatDocDate,
  formatMoney,
  paymentLines,
  type BusinessDoc,
  type DocType,
  type DocumentStatus,
} from "./types";

export type {
  Credit,
  Instalment,
  InstalmentState,
  Payment,
  PaymentMethod,
  Recurrence,
  RecurrenceInterval,
  ReminderSettings,
} from "../../../supabase/functions/_shared/invoice-core.ts";
export {
  DEFAULT_REMINDER_SETTINGS,
  addInterval,
  daysBetween,
  instalmentStates,
  nextInstalment,
  parseCredits,
  parseInstalments,
  parsePayments,
  parseRecurrence,
  splitInstalments,
  totalCredited,
  totalRefunded,
} from "../../../supabase/functions/_shared/invoice-core.ts";

/** How a customer paid. Kenyan methods first, since most Zuridoc users bill in KES. */
export const PAYMENT_METHODS: { id: PaymentMethod; name: string }[] = [
  { id: "mpesa", name: "M-Pesa" },
  { id: "bank", name: "Bank transfer" },
  { id: "cash", name: "Cash" },
  { id: "card", name: "Card" },
  { id: "cheque", name: "Cheque" },
  { id: "other", name: "Other" },
];

export const RECURRENCE_INTERVALS: { id: RecurrenceInterval; name: string }[] = [
  { id: "weekly", name: "Every week" },
  { id: "monthly", name: "Every month" },
  { id: "quarterly", name: "Every 3 months" },
  { id: "yearly", name: "Every year" },
];

/** Status shown on the Invoicing page. "overdue" is worked out from the due date, never stored. */
export type CollectionStatus = "draft" | "open" | "partial" | "overdue" | "paid" | "void";

export const COLLECTION_STATUS_LABEL: Record<CollectionStatus, string> = {
  draft: "Draft",
  open: "Open",
  partial: "Part paid",
  overdue: "Overdue",
  paid: "Paid",
  void: "Archived",
};

/** Document types that bill a customer and so appear on the Invoicing page. */
export function isBillable(docType: DocType) {
  return docType === "invoice" || docType === "proforma";
}

export type InvoiceLike = Pick<
  BusinessDoc,
  "items" | "tax_rate" | "discount" | "status" | "due_date" | "currency"
> & { payments?: unknown; instalments?: unknown; credits?: unknown };

/** Money received, net of refunds. */
export function amountPaid(doc: InvoiceLike) {
  return netPaid(doc);
}

/** What the client still owes, after payments, refunds and credit notes. */
export function balanceDue(doc: InvoiceLike) {
  return balance(doc);
}

/** What the client should pay now: the next instalment on a payment plan, else the balance. */
export function dueNow(doc: InvoiceLike) {
  return amountDueNow(doc);
}

/** The due date that counts: the next unpaid instalment's, or the invoice's. */
export function currentDueDate(doc: InvoiceLike) {
  return effectiveDueDate(doc);
}

/** Today's date as YYYY-MM-DD in the user's own time zone. */
export function todayIso(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Days past the due date; 0 when not yet due or no due date. */
export function daysOverdue(doc: InvoiceLike, today = todayIso()) {
  const due = effectiveDueDate(doc);
  if (!due) return 0;
  return Math.max(0, daysBetween(due, today));
}

export function collectionStatus(doc: InvoiceLike, today = todayIso()): CollectionStatus {
  if (doc.status === "archived") return "void";
  if (doc.status === "draft") return "draft";
  if (balanceDue(doc) <= 0) return "paid";
  if (daysOverdue(doc, today) > 0) return "overdue";
  return amountPaid(doc) > 0 || doc.status === "partial" ? "partial" : "open";
}

/** The status to store after a payment is recorded or removed. */
export function statusAfterPayments(doc: InvoiceLike): DocumentStatus {
  if (doc.status === "draft") return "draft";
  const settled = { ...doc, status: "sent" };
  if (balance(settled) <= 0) return "paid";
  return round2(calcTotals(doc).total - balance(settled)) > 0 ? "partial" : "sent";
}

export type AgingBucket = "current" | "1_30" | "31_60" | "61_90" | "90_plus";

export const AGING_BUCKETS: { id: AgingBucket; name: string }[] = [
  { id: "current", name: "Not yet due" },
  { id: "1_30", name: "1-30 days late" },
  { id: "31_60", name: "31-60 days late" },
  { id: "61_90", name: "61-90 days late" },
  { id: "90_plus", name: "90+ days late" },
];

export function agingBucket(doc: InvoiceLike, today = todayIso()): AgingBucket {
  const days = daysOverdue(doc, today);
  if (days <= 0) return "current";
  if (days <= 30) return "1_30";
  if (days <= 60) return "31_60";
  if (days <= 90) return "61_90";
  return "90_plus";
}

export type CollectionsSummary = {
  currency: string;
  outstanding: number;
  overdue: number;
  overdueCount: number;
  dueSoon: number;
  dueSoonCount: number;
  collected30d: number;
  aging: Record<AgingBucket, number>;
};

/**
 * Totals for one currency. Invoices in other currencies are left out, since
 * amounts in different currencies can't be added up.
 */
export function summarize(
  docs: InvoiceLike[],
  currency: string,
  today = todayIso(),
): CollectionsSummary {
  const summary: CollectionsSummary = {
    currency,
    outstanding: 0,
    overdue: 0,
    overdueCount: 0,
    dueSoon: 0,
    dueSoonCount: 0,
    collected30d: 0,
    aging: { current: 0, "1_30": 0, "31_60": 0, "61_90": 0, "90_plus": 0 },
  };
  for (const doc of docs) {
    if (doc.currency !== currency) continue;
    for (const p of parsePayments(doc.payments)) {
      if (p.date && daysBetween(p.date, today) <= 30 && daysBetween(p.date, today) >= 0) {
        summary.collected30d += p.kind === "refund" ? -p.amount : p.amount;
      }
    }
    const status = collectionStatus(doc, today);
    if (status === "draft" || status === "void" || status === "paid") continue;
    const balance = balanceDue(doc);
    summary.outstanding += balance;
    summary.aging[agingBucket(doc, today)] += balance;
    if (status === "overdue") {
      summary.overdue += balance;
      summary.overdueCount += 1;
    } else if (effectiveDueDate(doc)) {
      const daysLeft = daysBetween(today, effectiveDueDate(doc) as string);
      if (daysLeft >= 0 && daysLeft <= 7) {
        summary.dueSoon += balance;
        summary.dueSoonCount += 1;
      }
    }
  }
  for (const key of Object.keys(summary) as (keyof CollectionsSummary)[]) {
    const value = summary[key];
    if (typeof value === "number") (summary[key] as number) = round2(value);
  }
  return summary;
}

/** The currency most of the user's invoices are in, for the summary cards. */
export function mainCurrency(docs: Pick<BusinessDoc, "currency">[], fallback = "KES") {
  const counts = new Map<string, number>();
  for (const d of docs) counts.set(d.currency, (counts.get(d.currency) ?? 0) + 1);
  let best = fallback;
  let bestCount = 0;
  for (const [currency, count] of counts) {
    if (count > bestCount) {
      best = currency;
      bestCount = count;
    }
  }
  return best;
}

type ReminderDoc = InvoiceLike &
  Pick<BusinessDoc, "doc_number" | "from_party" | "to_party" | "doc_type">;

/** A polite payment reminder, with the client link and how to pay. */
export function reminderMessage(doc: ReminderDoc, invoiceUrl: string | null, today = todayIso()) {
  const owed = formatMoney(balanceDue(doc), doc.currency);
  const instalment = nextInstalment(doc);
  const amount = instalment ? formatMoney(dueNow(doc), doc.currency) : owed;
  const what = instalment
    ? `the instalment of ${amount} on invoice ${doc.doc_number}`
    : `invoice ${doc.doc_number} for ${owed}`;
  const late = daysOverdue(doc, today);
  const client = doc.to_party.name?.trim() || "there";
  const sender = doc.from_party.name?.trim() || "us";
  const dueIso = currentDueDate(doc);
  const due = dueIso ? formatDocDate(dueIso, doc) : null;
  const subject =
    late > 0
      ? `Overdue: invoice ${doc.doc_number} (${amount})`
      : `Reminder: invoice ${doc.doc_number} (${amount})`;

  const lines = [`Hi ${client},`, ""];
  if (late > 0 && due) {
    lines.push(
      `This is a friendly reminder that ${what} was due on ${due} and is now ${late} day${late === 1 ? "" : "s"} overdue.`,
    );
  } else if (due) {
    lines.push(`This is a friendly reminder that ${what} is due on ${due}.`);
  } else {
    lines.push(`This is a friendly reminder that ${what} is awaiting payment.`);
  }
  if (instalment) lines.push(`The total balance on the invoice is ${owed}.`);
  if (invoiceUrl) lines.push("", `View and download the invoice: ${invoiceUrl}`);
  const pay = paymentLines(doc);
  if (pay.length) lines.push("", "How to pay:", ...pay.map((l) => `- ${l}`));
  lines.push("", "If you have already paid, please ignore this message. Thank you!", "", sender);
  return { subject, body: lines.join("\n") };
}

/** The first message sent with a new invoice. */
export function invoiceMessage(doc: ReminderDoc, invoiceUrl: string | null) {
  const total = formatMoney(balanceDue(doc), doc.currency);
  const client = doc.to_party.name?.trim() || "there";
  const sender = doc.from_party.name?.trim() || "us";
  const due = doc.due_date ? ` It is due on ${formatDocDate(doc.due_date, doc)}.` : "";
  const label = doc.doc_type === "proforma" ? "proforma invoice" : "invoice";
  const lines = [`Hi ${client},`, "", `Please find ${label} ${doc.doc_number} for ${total}.${due}`];
  if (invoiceUrl) lines.push("", `View and download it here: ${invoiceUrl}`);
  const pay = paymentLines(doc);
  if (pay.length) lines.push("", "How to pay:", ...pay.map((l) => `- ${l}`));
  lines.push("", "Thank you for your business.", "", sender);
  return {
    subject: `${label[0].toUpperCase()}${label.slice(1)} ${doc.doc_number} from ${sender}`,
    body: lines.join("\n"),
  };
}

export function mailtoLink(to: string, message: { subject: string; body: string }) {
  const params = `subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.body)}`;
  return `mailto:${encodeURIComponent(to.trim())}?${params}`;
}

/** Kenyan numbers like 0712 345 678 or +254 712 345 678 become 254712345678 for wa.me. */
export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9)
    return `254${digits}`;
  return digits;
}

export function whatsappLink(phone: string, message: { body: string }) {
  const number = whatsappNumber(phone);
  return `https://wa.me/${number}?text=${encodeURIComponent(message.body)}`;
}

/** A random, unguessable token for a client invoice link. */
export function newShareToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
