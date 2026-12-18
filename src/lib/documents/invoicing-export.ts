import { calcTotals, type BusinessDoc } from "./types";
import {
  COLLECTION_STATUS_LABEL,
  PAYMENT_METHODS,
  amountPaid,
  balanceDue,
  collectionStatus,
  parseCredits,
  parsePayments,
  todayIso,
  totalCredited,
  totalRefunded,
} from "./invoicing";

type ExportDoc = BusinessDoc & { payments?: unknown; credits?: unknown; instalments?: unknown };

/** One CSV cell, quoted when needed. Cells that start like a formula are made literal. */
function cell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV with a byte-order mark, so Excel opens it as UTF-8. */
export function toCsv(rows: unknown[][]) {
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

const money = (n: number) => n.toFixed(2);

export function invoicesCsv(docs: ExportDoc[], today = todayIso()) {
  const header = [
    "Invoice number",
    "Type",
    "Client",
    "Client email",
    "Client KRA PIN",
    "Issue date",
    "Due date",
    "Currency",
    "Subtotal",
    "Discount",
    "Tax",
    "Total",
    "Credit notes",
    "Paid",
    "Refunded",
    "Balance",
    "Status",
  ];
  const rows = docs.map((d) => {
    const t = calcTotals(d);
    return [
      d.doc_number,
      d.doc_type === "proforma" ? "Proforma invoice" : "Invoice",
      d.to_party.name,
      d.to_party.email,
      d.to_party.kra_pin ?? "",
      d.issue_date ?? "",
      d.due_date ?? "",
      d.currency,
      money(t.subtotal),
      money(t.discount),
      money(t.tax),
      money(t.total),
      money(totalCredited(d)),
      money(amountPaid(d) + totalRefunded(d)),
      money(totalRefunded(d)),
      money(balanceDue(d)),
      COLLECTION_STATUS_LABEL[collectionStatus(d, today)],
    ];
  });
  return toCsv([header, ...rows]);
}

/** Every payment, refund and credit note, one per line, for reconciling with the bank and M-Pesa. */
export function transactionsCsv(docs: ExportDoc[]) {
  const header = [
    "Date",
    "Type",
    "Invoice number",
    "Client",
    "Method",
    "Reference",
    "Currency",
    "Amount",
  ];
  const rows: unknown[][] = [];
  for (const d of docs) {
    for (const p of parsePayments(d.payments)) {
      rows.push([
        p.date,
        p.kind === "refund" ? "Refund" : "Payment",
        d.doc_number,
        d.to_party.name,
        PAYMENT_METHODS.find((m) => m.id === p.method)?.name ?? p.method,
        p.reference,
        d.currency,
        money(p.kind === "refund" ? -p.amount : p.amount),
      ]);
    }
    for (const c of parseCredits(d.credits)) {
      rows.push([
        c.date,
        "Credit note",
        d.doc_number,
        d.to_party.name,
        "",
        c.credit_note_number || c.reason,
        d.currency,
        money(c.amount),
      ]);
    }
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return toCsv([header, ...rows]);
}

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
