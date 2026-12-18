// Invoice money maths shared by the app (src/lib/documents/invoicing.ts) and the
// invoicing-cron edge function. Plain TypeScript with no imports, so it runs in
// the browser, in Deno and under the project's unit tests.

export type CoreLineItem = { quantity: number; price: number };

export type PaymentMethod = "mpesa" | "bank" | "cash" | "card" | "cheque" | "other";

/** A payment received, or a refund paid back to the client (kind "refund"). */
export type Payment = {
  id: string;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  method: PaymentMethod;
  /** M-Pesa code, bank reference or cheque number. */
  reference: string;
  kind?: "payment" | "refund";
};

/** One part of a payment plan. */
export type Instalment = { id: string; due_date: string; amount: number };

/** A credit note applied to an invoice. */
export type Credit = {
  id: string;
  credit_note_id: string | null;
  credit_note_number: string;
  amount: number;
  date: string;
  reason: string;
};

export type RecurrenceInterval = "weekly" | "monthly" | "quarterly" | "yearly";

export type Recurrence = {
  interval: RecurrenceInterval;
  /** Date the next copy is created, YYYY-MM-DD. */
  next_date: string;
  /** Last date a copy may be created; null runs until stopped. */
  end_date: string | null;
  /** Email each new copy to the client as soon as it is created. */
  auto_send: boolean;
  active: boolean;
  /** How many copies have been created so far. */
  count: number;
};

export type InvoiceCore = {
  items: CoreLineItem[];
  tax_rate: number;
  discount: number;
  status: string;
  due_date: string | null;
  payments?: unknown;
  instalments?: unknown;
  credits?: unknown;
};

const PAYMENT_METHOD_IDS: PaymentMethod[] = ["mpesa", "bank", "cash", "card", "cheque", "other"];

export const round2 = (n: number) => Math.round(n * 100) / 100;

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function invoiceTotal(doc: Pick<InvoiceCore, "items" | "tax_rate" | "discount">) {
  const items = Array.isArray(doc.items) ? doc.items : [];
  const subtotal = items.reduce(
    (s, i) => s + (Number(i.quantity) || 0) * (Number(i.price) || 0),
    0,
  );
  const taxBase = Math.max(0, subtotal - (Number(doc.discount) || 0));
  return round2(taxBase + (taxBase * (Number(doc.tax_rate) || 0)) / 100);
}

/** Payments and refunds from the database, ignoring anything malformed. */
export function parsePayments(raw: unknown): Payment[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((p) => {
    if (!p || typeof p !== "object") return [];
    const r = p as Record<string, unknown>;
    const amount = Number(r.amount);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    const method = PAYMENT_METHOD_IDS.includes(r.method as PaymentMethod)
      ? (r.method as PaymentMethod)
      : "other";
    return [
      {
        id: typeof r.id === "string" ? r.id : uid(),
        amount,
        date: typeof r.date === "string" ? r.date : "",
        method,
        reference: typeof r.reference === "string" ? r.reference : "",
        kind: r.kind === "refund" ? "refund" : "payment",
      } satisfies Payment,
    ];
  });
}

export function parseInstalments(raw: unknown): Instalment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((p) => {
      if (!p || typeof p !== "object") return [];
      const r = p as Record<string, unknown>;
      const amount = Number(r.amount);
      if (!Number.isFinite(amount) || amount <= 0 || !isIsoDate(r.due_date)) return [];
      return [{ id: typeof r.id === "string" ? r.id : uid(), due_date: r.due_date, amount }];
    })
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export function parseCredits(raw: unknown): Credit[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((p) => {
    if (!p || typeof p !== "object") return [];
    const r = p as Record<string, unknown>;
    const amount = Number(r.amount);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    return [
      {
        id: typeof r.id === "string" ? r.id : uid(),
        credit_note_id: typeof r.credit_note_id === "string" ? r.credit_note_id : null,
        credit_note_number: typeof r.credit_note_number === "string" ? r.credit_note_number : "",
        amount,
        date: typeof r.date === "string" ? r.date : "",
        reason: typeof r.reason === "string" ? r.reason : "",
      },
    ];
  });
}

export function parseRecurrence(raw: unknown): Recurrence | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const intervals: RecurrenceInterval[] = ["weekly", "monthly", "quarterly", "yearly"];
  if (!intervals.includes(r.interval as RecurrenceInterval) || !isIsoDate(r.next_date)) return null;
  return {
    interval: r.interval as RecurrenceInterval,
    next_date: r.next_date,
    end_date: isIsoDate(r.end_date) ? r.end_date : null,
    auto_send: Boolean(r.auto_send),
    active: r.active !== false,
    count: Number(r.count) || 0,
  };
}

/** Money received, net of refunds. */
export function netPaid(doc: Pick<InvoiceCore, "payments">) {
  return round2(
    parsePayments(doc.payments).reduce(
      (sum, p) => sum + (p.kind === "refund" ? -p.amount : p.amount),
      0,
    ),
  );
}

export function totalRefunded(doc: Pick<InvoiceCore, "payments">) {
  return round2(
    parsePayments(doc.payments)
      .filter((p) => p.kind === "refund")
      .reduce((sum, p) => sum + p.amount, 0),
  );
}

export function totalCredited(doc: Pick<InvoiceCore, "credits">) {
  return round2(parseCredits(doc.credits).reduce((sum, c) => sum + c.amount, 0));
}

/**
 * What the client still owes. An invoice marked paid by hand, with nothing
 * recorded against it, owes nothing.
 */
export function balance(doc: InvoiceCore) {
  const recorded = parsePayments(doc.payments).length > 0 || parseCredits(doc.credits).length > 0;
  if (doc.status === "paid" && !recorded) return 0;
  return Math.max(0, round2(invoiceTotal(doc) - totalCredited(doc) - netPaid(doc)));
}

export type InstalmentState = Instalment & { settled: number; remaining: number };

/** Payments and credits are applied to instalments oldest first. */
export function instalmentStates(doc: InvoiceCore): InstalmentState[] {
  let pool = Math.max(0, netPaid(doc) + totalCredited(doc));
  if (doc.status === "paid" && balance(doc) === 0) pool = Number.POSITIVE_INFINITY;
  return parseInstalments(doc.instalments).map((inst) => {
    const settled = round2(Math.min(inst.amount, pool));
    pool = pool === Number.POSITIVE_INFINITY ? pool : round2(pool - settled);
    return { ...inst, settled, remaining: round2(inst.amount - settled) };
  });
}

/** The next unpaid instalment, if the invoice has a payment plan. */
export function nextInstalment(doc: InvoiceCore): InstalmentState | null {
  return instalmentStates(doc).find((i) => i.remaining > 0) ?? null;
}

/** The date that decides whether the invoice is late: the next instalment's, or the due date. */
export function effectiveDueDate(doc: InvoiceCore): string | null {
  const plan = parseInstalments(doc.instalments);
  if (plan.length) return nextInstalment(doc)?.due_date ?? plan[plan.length - 1].due_date;
  return doc.due_date;
}

/** Amount the client should pay by the effective due date. */
export function amountDueNow(doc: InvoiceCore) {
  const next = nextInstalment(doc);
  return next ? Math.min(next.remaining, balance(doc)) : balance(doc);
}

/** Whole days between two YYYY-MM-DD dates (b - a). */
export function daysBetween(a: string, b: string) {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Adds whole months, keeping the day where it can (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function addInterval(date: string, interval: RecurrenceInterval, times = 1) {
  switch (interval) {
    case "weekly":
      return addDays(date, 7 * times);
    case "monthly":
      return addMonths(date, times);
    case "quarterly":
      return addMonths(date, 3 * times);
    case "yearly":
      return addMonths(date, 12 * times);
  }
}

/** Splits a total into equal instalments; the last one takes the rounding. */
export function splitInstalments(
  total: number,
  count: number,
  firstDate: string,
  interval: RecurrenceInterval = "monthly",
): Instalment[] {
  const n = Math.max(1, Math.floor(count));
  const each = Math.floor((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => ({
    id: uid(),
    due_date: addInterval(firstDate, interval, i),
    amount: i === n - 1 ? round2(total - each * (n - 1)) : each,
  }));
}

export type ReminderSettings = {
  enabled: boolean;
  /** Days before the due date to send a heads-up; 0 or less sends none. */
  before_days: number;
  /** Days after the due date to send overdue reminders. */
  after_days: number[];
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  before_days: 3,
  after_days: [1, 7, 14],
};

export type DueReminder = {
  /** Unique per invoice, due date and step, so a reminder never goes out twice. */
  key: string;
  dueDate: string;
  /** Negative before the due date. */
  daysLate: number;
};

/**
 * The automatic reminder an invoice should get today, if any. A step that was
 * missed (the job didn't run that day) is still sent up to 2 days late, but a
 * step is skipped once a later one is due.
 */
export function dueReminder(
  doc: InvoiceCore & { id: string },
  settings: ReminderSettings,
  today: string,
  alreadySent: Set<string>,
): DueReminder | null {
  if (!settings.enabled) return null;
  if (doc.status !== "sent" && doc.status !== "partial") return null;
  if (balance(doc) <= 0) return null;
  const due = effectiveDueDate(doc);
  if (!due) return null;
  const daysLate = daysBetween(due, today);
  const steps = [
    ...(settings.before_days > 0 ? [-Math.floor(settings.before_days)] : []),
    ...settings.after_days.filter((d) => d > 0).map(Math.floor),
  ].sort((a, b) => a - b);
  const reached = steps.filter((s) => daysLate >= s && daysLate - s <= 2);
  const step = reached[reached.length - 1];
  if (step === undefined) return null;
  const key = `${doc.id}:${due}:${step}`;
  return alreadySent.has(key) ? null : { key, dueDate: due, daysLate };
}

/** Recurring invoices whose next copy should be created today. */
export function recurrenceIsDue(recurrence: Recurrence | null, today: string) {
  if (!recurrence || !recurrence.active) return false;
  if (recurrence.end_date && recurrence.next_date > recurrence.end_date) return false;
  return recurrence.next_date <= today;
}
