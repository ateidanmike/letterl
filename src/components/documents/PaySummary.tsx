import { Copy } from "lucide-react";
import { toast } from "sonner";
import { calcTotals, formatDocDate, formatMoney, type BusinessDoc } from "@/lib/documents/types";
import {
  COLLECTION_STATUS_LABEL,
  PAYMENT_METHODS,
  amountPaid,
  balanceDue,
  collectionStatus,
  currentDueDate,
  daysOverdue,
  dueNow,
  instalmentStates,
  totalCredited,
  type Credit,
  type Instalment,
  type Payment,
} from "@/lib/documents/invoicing";

/** The "amount due / how to pay" panel on the client invoice page. */
export function PaySummary({
  doc,
  company,
  today,
}: {
  doc: BusinessDoc & { payments: Payment[]; instalments?: Instalment[]; credits?: Credit[] };
  company: string;
  today?: string;
}) {
  const status = collectionStatus(doc, today);
  const balance = balanceDue(doc);
  const paid = amountPaid(doc);
  const total = calcTotals(doc).total;
  const late = daysOverdue(doc, today);
  const plan = instalmentStates(doc);
  const credited = totalCredited(doc);
  const nowDue = dueNow(doc);
  const dueDate = currentDueDate(doc);
  const fmt = (n: number) => formatMoney(n, doc.currency);
  const p = doc.from_party;
  const account = p.mpesa_account?.trim() || doc.doc_number;

  const payRows: { label: string; value: string }[] = [];
  if (p.mpesa_paybill?.trim()) {
    payRows.push({ label: "M-Pesa Paybill", value: p.mpesa_paybill.trim() });
    payRows.push({ label: "Account number", value: account });
  }
  if (p.mpesa_till?.trim()) payRows.push({ label: "Buy Goods Till", value: p.mpesa_till.trim() });

  const badge =
    status === "paid"
      ? "bg-[#dcfce7] text-[#14532d]"
      : status === "overdue"
        ? "bg-[#fee2e2] text-[#991b1b]"
        : "bg-[#dbeafe] text-[#011b43]";

  return (
    <aside className="border-[3px] border-[#011B43] bg-white p-6 shadow-[6px_6px_0_0_#011B43]">
      <p className="text-sm font-bold">
        {company ? `Invoice from ${company}` : "Invoice"} · #{doc.doc_number}
      </p>
      <span className={`mt-3 inline-block px-2 py-0.5 text-xs font-extrabold ${badge}`}>
        {status === "open" ? "Awaiting payment" : COLLECTION_STATUS_LABEL[status]}
      </span>
      <div className="mt-4 text-sm font-bold text-[#011B43]/70">
        {status === "paid" ? "Paid in full" : plan.length ? "Next instalment" : "Amount due"}
      </div>
      <div className="text-4xl font-extrabold tabular-nums">
        {fmt(status === "paid" ? total - credited : plan.length ? nowDue : balance)}
      </div>
      {dueDate && status !== "paid" && (
        <p className={`mt-1 text-sm font-bold ${late > 0 ? "text-[#b91c1c]" : ""}`}>
          {late > 0
            ? `Was due ${formatDocDate(dueDate, doc)} (${late} day${late === 1 ? "" : "s"} ago)`
            : `Due ${formatDocDate(dueDate, doc)}`}
        </p>
      )}
      {status !== "paid" && plan.length > 0 && (
        <p className="mt-1 text-sm">Total balance {fmt(balance)}</p>
      )}
      {paid > 0 && status !== "paid" && (
        <p className="mt-1 text-sm">
          {fmt(paid)} of {fmt(total)} already paid
        </p>
      )}
      {credited > 0 && <p className="mt-1 text-sm">{fmt(credited)} credited</p>}

      {plan.length > 0 && (
        <div className="mt-6 border-t-2 border-[#011B43] pt-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wide">Payment plan</h2>
          <ol className="mt-2 grid gap-1 text-sm">
            {plan.map((inst, i) => (
              <li key={inst.id} className="flex justify-between gap-2">
                <span>
                  {i + 1}. {formatDocDate(inst.due_date, doc)}
                </span>
                <span className="tabular-nums">
                  {inst.remaining === 0 ? (
                    <span className="font-bold text-[#15803d]">Paid</span>
                  ) : (
                    <span className="font-bold">{fmt(inst.remaining)}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {status !== "paid" && (payRows.length > 0 || p.bank_details?.trim()) && (
        <div className="mt-6 border-t-2 border-[#011B43] pt-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wide">How to pay</h2>
          <dl className="mt-3 grid gap-2">
            {payRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3">
                <dt className="text-sm">{row.label}</dt>
                <dd className="flex items-center gap-1 font-mono text-base font-bold">
                  {row.value}
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(row.value);
                      toast.success(`${row.label} copied`);
                    }}
                    className="p-1 hover:bg-[#FFF7E3]"
                    aria-label={`Copy ${row.label}`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </dd>
              </div>
            ))}
          </dl>
          {p.bank_details?.trim() && (
            <p className="mt-3 whitespace-pre-line text-sm">
              <span className="font-bold">Bank: </span>
              {p.bank_details.trim()}
            </p>
          )}
          {payRows.length > 0 && (
            <p className="mt-3 text-xs text-[#011B43]/70">
              Pay {fmt(plan.length ? nowDue : balance)} and keep your M-Pesa confirmation message as
              proof of payment.
            </p>
          )}
        </div>
      )}

      {doc.payments.length > 0 && (
        <div className="mt-6 border-t-2 border-[#011B43] pt-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wide">Payments received</h2>
          <ul className="mt-2 grid gap-1 text-sm">
            {doc.payments.map((pay) => (
              <li key={pay.id} className="flex justify-between gap-2">
                <span>
                  {pay.date ? formatDocDate(pay.date, doc) : ""}{" "}
                  <span className="text-[#011B43]/70">
                    {PAYMENT_METHODS.find((m) => m.id === pay.method)?.name}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{fmt(pay.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
