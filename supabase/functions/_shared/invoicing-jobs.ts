// The daily invoicing job: creates recurring invoices and sends automatic
// payment reminders. Database and email access are passed in, so the logic runs
// under the project's unit tests as well as in the invoicing-cron edge function.

import {
  DEFAULT_REMINDER_SETTINGS,
  addDays,
  addInterval,
  amountDueNow,
  balance,
  daysBetween,
  dueReminder,
  invoiceTotal,
  nextInstalment,
  parseRecurrence,
  recurrenceIsDue,
  type Recurrence,
  type ReminderSettings,
} from "./invoice-core.ts";

export type PartyLite = {
  name?: string;
  email?: string;
  phone?: string;
  mpesa_paybill?: string;
  mpesa_account?: string;
  mpesa_till?: string;
  bank_details?: string;
  [key: string]: unknown;
};

/** The business_documents columns the job reads and copies. */
export type JobDocument = {
  id: string;
  user_id: string;
  brand_id: string | null;
  doc_type: string;
  doc_number: string;
  title: string;
  template: string;
  issue_date: string | null;
  due_date: string | null;
  currency: string;
  from_party: PartyLite;
  to_party: PartyLite;
  items: { id?: string; description?: string; quantity: number; price: number }[];
  tax_rate: number;
  discount: number;
  notes: string;
  terms: string;
  primary_color: string;
  accent_color: string;
  signature_name: string;
  signature_title: string;
  signature_data: string | null;
  status: string;
  payments: unknown;
  instalments: unknown;
  credits: unknown;
  recurrence: unknown;
  auto_remind: boolean;
  share_token: string | null;
};

export type SettingsRow = {
  user_id: string;
  auto_reminders: boolean;
  remind_before_days: number;
  remind_after_days: number[];
  reply_to_email: string | null;
};

export type OutgoingInvoiceEmail = {
  to: string;
  from: string;
  reply_to?: string;
  subject: string;
  html: string;
  text: string;
};

export type JobDeps = {
  today: string;
  siteUrl: string;
  /** Address the emails come from, e.g. invoices@zuridoc.com. */
  fromAddress: string;
  listDueRecurring: (today: string) => Promise<JobDocument[]>;
  insertDocument: (row: Omit<JobDocument, "id">) => Promise<JobDocument>;
  updateDocument: (id: string, values: Partial<JobDocument> & Record<string, unknown>) => Promise<void>;
  listReminderSettings: () => Promise<SettingsRow[]>;
  listOpenInvoices: (userIds: string[]) => Promise<JobDocument[]>;
  sentKeys: (documentIds: string[]) => Promise<Set<string>>;
  /** Records an email before it is sent; false when the key was already used. */
  claimEmail: (entry: {
    user_id: string;
    document_id: string;
    kind: "reminder" | "invoice";
    dedupe_key: string;
    sent_to: string;
  }) => Promise<boolean>;
  releaseEmail: (dedupeKey: string) => Promise<void>;
  sendEmail: (email: OutgoingInvoiceEmail, idempotencyKey: string) => Promise<void>;
  newToken: () => string;
  log?: (message: string) => void;
};

export type JobResult = {
  recurringCreated: number;
  invoicesEmailed: number;
  remindersSent: number;
  errors: string[];
};

// ---------------------------------------------------------------- formatting

export function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "code",
    })
      .format(amount)
      .replace(/\u00a0/g, " ");
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : iso;
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const isEmail = (v: unknown): v is string =>
  typeof v === "string" && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v.trim());

function payLines(doc: JobDocument) {
  const p = doc.from_party ?? {};
  const lines: string[] = [];
  if (p.mpesa_paybill?.trim()) {
    lines.push(
      `M-Pesa Paybill: ${p.mpesa_paybill.trim()}, Account: ${p.mpesa_account?.trim() || doc.doc_number}`,
    );
  }
  if (p.mpesa_till?.trim()) lines.push(`M-Pesa Buy Goods Till: ${p.mpesa_till.trim()}`);
  if (p.bank_details?.trim()) lines.push(`Bank: ${p.bank_details.trim()}`);
  return lines;
}

function senderName(doc: JobDocument) {
  return doc.from_party?.name?.trim() || "Your supplier";
}

/** "Acme Ltd via Zuridoc <invoices@zuridoc.com>", with characters that break headers removed. */
export function fromHeader(doc: JobDocument, address: string) {
  const name = senderName(doc).replace(/["<>\r\n]/g, "").slice(0, 60);
  return `"${name} via Zuridoc" <${address}>`;
}

function renderEmail(paragraphs: string[], pay: string[], url: string, button: string) {
  const text = [...paragraphs, "", `${button}: ${url}`];
  if (pay.length) text.push("", "How to pay:", ...pay.map((l) => `- ${l}`));
  const html = `<!doctype html><html><body style="margin:0;background:#f6f7fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#ffffff;border:2px solid #011b43;padding:28px">
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${escapeHtml(p)}</p>`).join("\n")}
<p style="margin:22px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#0067ec;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border:2px solid #011b43">${escapeHtml(button)}</a></p>
${
  pay.length
    ? `<div style="border-top:2px solid #011b43;padding-top:14px"><p style="margin:0 0 6px;font-weight:bold;font-size:13px;text-transform:uppercase">How to pay</p>${pay
        .map((l) => `<p style="margin:0 0 4px;font-size:14px">${escapeHtml(l)}</p>`)
        .join("")}</div>`
    : ""
}
</div>
<p style="font-size:12px;color:#64748b;text-align:center;margin-top:16px">Sent with Zuridoc. Reply to this email to reach the sender.</p>
</div></body></html>`;
  return { html, text: text.join("\n") };
}

export function invoiceUrl(siteUrl: string, token: string) {
  return `${siteUrl.replace(/\/$/, "")}/invoice/${token}`;
}

/** Automatic payment reminder. */
export function buildReminderEmail(doc: JobDocument, url: string, today: string) {
  const owed = formatMoney(balance(doc), doc.currency);
  const instalment = nextInstalment(doc);
  const amount = instalment ? formatMoney(amountDueNow(doc), doc.currency) : owed;
  const due = instalment?.due_date ?? doc.due_date;
  const late = due ? daysBetween(due, today) : 0;
  const what = instalment
    ? `the instalment of ${amount} on invoice ${doc.doc_number}`
    : `invoice ${doc.doc_number} for ${owed}`;
  const client = doc.to_party?.name?.trim() || "there";
  const paragraphs = [`Hi ${client},`];
  if (due && late > 0) {
    paragraphs.push(
      `This is a friendly reminder that ${what} was due on ${formatDate(due)} and is now ${late} day${late === 1 ? "" : "s"} overdue.`,
    );
  } else if (due && late === 0) {
    paragraphs.push(`This is a friendly reminder that ${what} is due today.`);
  } else if (due) {
    paragraphs.push(`This is a friendly reminder that ${what} is due on ${formatDate(due)}.`);
  } else {
    paragraphs.push(`This is a friendly reminder that ${what} is awaiting payment.`);
  }
  if (instalment) paragraphs.push(`The total balance on the invoice is ${owed}.`);
  paragraphs.push("If you have already paid, please ignore this message. Thank you!", senderName(doc));
  const subject =
    late > 0
      ? `Overdue: invoice ${doc.doc_number} (${amount})`
      : `Reminder: invoice ${doc.doc_number} (${amount})`;
  return { subject, ...renderEmail(paragraphs, payLines(doc), url, "View invoice") };
}

/** A newly created recurring invoice, sent to the client. */
export function buildInvoiceEmail(doc: JobDocument, url: string) {
  const total = formatMoney(invoiceTotal(doc), doc.currency);
  const client = doc.to_party?.name?.trim() || "there";
  const due = doc.due_date ? ` It is due on ${formatDate(doc.due_date)}.` : "";
  const paragraphs = [
    `Hi ${client},`,
    `Please find invoice ${doc.doc_number} for ${total}.${due}`,
    "Thank you for your business.",
    senderName(doc),
  ];
  return {
    subject: `Invoice ${doc.doc_number} from ${senderName(doc)}`,
    ...renderEmail(paragraphs, payLines(doc), url, "View and pay invoice"),
  };
}

// ---------------------------------------------------------------- recurring

/** The new invoice for one run of a recurring invoice, and the schedule after it. */
export function planRecurringCopy(template: JobDocument, recurrence: Recurrence) {
  const issue = recurrence.next_date;
  const termDays =
    template.issue_date && template.due_date
      ? Math.max(0, daysBetween(template.issue_date, template.due_date))
      : null;
  const number = recurrence.count + 2; // the template itself is the first
  const copy: Omit<JobDocument, "id"> & { recurring_source_id: string } = {
    user_id: template.user_id,
    brand_id: template.brand_id,
    doc_type: template.doc_type,
    doc_number: `${template.doc_number}-${String(number).padStart(2, "0")}`,
    title: `${template.title || "Invoice"} (${formatDate(issue)})`,
    template: template.template,
    issue_date: issue,
    due_date: termDays === null ? null : addDays(issue, termDays),
    currency: template.currency,
    from_party: template.from_party,
    to_party: template.to_party,
    items: template.items,
    tax_rate: template.tax_rate,
    discount: template.discount,
    notes: template.notes,
    terms: template.terms,
    primary_color: template.primary_color,
    accent_color: template.accent_color,
    signature_name: template.signature_name,
    signature_title: template.signature_title,
    signature_data: template.signature_data,
    status: "draft",
    payments: [],
    instalments: [],
    credits: [],
    recurrence: null,
    auto_remind: template.auto_remind,
    share_token: null,
    recurring_source_id: template.id,
  };
  const next = addInterval(issue, recurrence.interval);
  const nextRecurrence: Recurrence = {
    ...recurrence,
    next_date: next,
    count: recurrence.count + 1,
    active: !(recurrence.end_date && next > recurrence.end_date),
  };
  return { copy, nextRecurrence };
}

export function settingsFromRow(row: SettingsRow): ReminderSettings {
  return {
    enabled: row.auto_reminders,
    before_days: Number(row.remind_before_days) || 0,
    after_days: Array.isArray(row.remind_after_days)
      ? row.remind_after_days.map(Number).filter((n) => n > 0)
      : DEFAULT_REMINDER_SETTINGS.after_days,
  };
}

// ---------------------------------------------------------------- the job

export async function runInvoicingJobs(deps: JobDeps): Promise<JobResult> {
  const result: JobResult = { recurringCreated: 0, invoicesEmailed: 0, remindersSent: 0, errors: [] };
  const log = deps.log ?? (() => {});

  // 1. Recurring invoices: at most one copy per template per run.
  for (const template of await deps.listDueRecurring(deps.today)) {
    const recurrence = parseRecurrence(template.recurrence);
    if (!recurrenceIsDue(recurrence, deps.today) || !recurrence) continue;
    try {
      const { copy, nextRecurrence } = planRecurringCopy(template, recurrence);
      // Move the schedule on first, so a failure later can't create a duplicate tomorrow.
      await deps.updateDocument(template.id, { recurrence: nextRecurrence });
      const email = copy.to_party?.email?.trim();
      const send = recurrence.auto_send && isEmail(email);
      if (send) {
        copy.status = "sent";
        copy.share_token = deps.newToken();
      }
      const created = await deps.insertDocument({
        ...copy,
        ...(send ? { sent_at: new Date().toISOString() } : {}),
      } as Omit<JobDocument, "id">);
      result.recurringCreated += 1;
      if (send && created.share_token) {
        const key = `invoice:${created.id}`;
        if (
          await deps.claimEmail({
            user_id: created.user_id,
            document_id: created.id,
            kind: "invoice",
            dedupe_key: key,
            sent_to: email as string,
          })
        ) {
          const message = buildInvoiceEmail(created, invoiceUrl(deps.siteUrl, created.share_token));
          try {
            await deps.sendEmail(
              {
                to: email as string,
                from: fromHeader(created, deps.fromAddress),
                ...(isEmail(created.from_party?.email)
                  ? { reply_to: created.from_party.email as string }
                  : {}),
                ...message,
              },
              key,
            );
            result.invoicesEmailed += 1;
          } catch (error) {
            await deps.releaseEmail(key);
            throw error;
          }
        }
      }
    } catch (error) {
      const message = `recurring ${template.id}: ${error instanceof Error ? error.message : String(error)}`;
      log(message);
      result.errors.push(message);
    }
  }

  // 2. Automatic reminders, for users who turned them on.
  const settingsRows = (await deps.listReminderSettings()).filter((s) => s.auto_reminders);
  if (settingsRows.length === 0) return result;
  const settingsByUser = new Map(settingsRows.map((s) => [s.user_id, s]));
  const invoices = (await deps.listOpenInvoices([...settingsByUser.keys()])).filter(
    (d) => d.auto_remind && isEmail(d.to_party?.email),
  );
  const sent = await deps.sentKeys(invoices.map((d) => d.id));

  for (const doc of invoices) {
    const row = settingsByUser.get(doc.user_id);
    if (!row) continue;
    const due = dueReminder(doc, settingsFromRow(row), deps.today, sent);
    if (!due) continue;
    const to = (doc.to_party.email as string).trim();
    try {
      let token = doc.share_token;
      if (!token) {
        token = deps.newToken();
        await deps.updateDocument(doc.id, { share_token: token });
      }
      const key = `reminder:${due.key}`;
      const claimed = await deps.claimEmail({
        user_id: doc.user_id,
        document_id: doc.id,
        kind: "reminder",
        dedupe_key: key,
        sent_to: to,
      });
      if (!claimed) continue;
      const replyTo = isEmail(row.reply_to_email)
        ? row.reply_to_email
        : isEmail(doc.from_party?.email)
          ? (doc.from_party.email as string)
          : undefined;
      try {
        await deps.sendEmail(
          {
            to,
            from: fromHeader(doc, deps.fromAddress),
            ...(replyTo ? { reply_to: replyTo } : {}),
            ...buildReminderEmail(doc, invoiceUrl(deps.siteUrl, token), deps.today),
          },
          key,
        );
      } catch (error) {
        await deps.releaseEmail(key);
        throw error;
      }
      await deps.updateDocument(doc.id, { last_reminder_at: new Date().toISOString() });
      result.remindersSent += 1;
    } catch (error) {
      const message = `reminder ${doc.id}: ${error instanceof Error ? error.message : String(error)}`;
      log(message);
      result.errors.push(message);
    }
  }
  return result;
}
