import { normalizeDocument } from "@/lib/documents/normalize";
import type { BusinessDoc } from "@/lib/documents/types";
import {
  parseCredits,
  parseInstalments,
  parsePayments,
  parseRecurrence,
  type Credit,
  type Instalment,
  type Payment,
  type Recurrence,
} from "@/lib/documents/invoicing";

/** An invoice as the Invoicing page works with it. */
export type Invoice = BusinessDoc & {
  id: string;
  payments: Payment[];
  instalments: Instalment[];
  credits: Credit[];
  recurrence: Recurrence | null;
  recurring_source_id: string | null;
  auto_remind: boolean;
  sent_at: string | null;
  last_reminder_at: string | null;
  share_token: string | null;
};

const str = (v: unknown) => (typeof v === "string" ? v : null);

export function toInvoice(raw: Record<string, unknown>): Invoice {
  const doc = normalizeDocument(raw);
  return {
    ...doc,
    id: String(raw.id),
    payments: parsePayments(raw.payments),
    instalments: parseInstalments(raw.instalments),
    credits: parseCredits(raw.credits),
    recurrence: parseRecurrence(raw.recurrence),
    recurring_source_id: str(raw.recurring_source_id),
    auto_remind: raw.auto_remind !== false,
    sent_at: str(raw.sent_at),
    last_reminder_at: str(raw.last_reminder_at),
    share_token: str(raw.share_token),
  };
}

export function invoiceUrl(token: string) {
  return `${window.location.origin}/invoice/${token}`;
}
