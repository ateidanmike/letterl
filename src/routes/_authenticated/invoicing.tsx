import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlarmClock,
  BellRing,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDocDate, formatMoney, calcTotals, type BusinessDoc } from "@/lib/documents/types";
import { normalizeDocument } from "@/lib/documents/normalize";
import { documentSlug } from "@/lib/documents/slug";
import {
  AGING_BUCKETS,
  COLLECTION_STATUS_LABEL,
  PAYMENT_METHODS,
  amountPaid,
  balanceDue,
  collectionStatus,
  daysBetween,
  daysOverdue,
  invoiceMessage,
  mailtoLink,
  mainCurrency,
  newShareToken,
  parsePayments,
  reminderMessage,
  statusAfterPayments,
  summarize,
  todayIso,
  whatsappLink,
  type CollectionStatus,
  type Payment,
  type PaymentMethod,
} from "@/lib/documents/invoicing";

export const Route = createFileRoute("/_authenticated/invoicing")({
  component: InvoicingPage,
  head: () => ({ meta: [{ title: "Invoicing - Zuridoc" }] }),
});

type Invoice = BusinessDoc & {
  id: string;
  payments: Payment[];
  sent_at: string | null;
  last_reminder_at: string | null;
  share_token: string | null;
};

type View = "all" | "outstanding" | "overdue" | "paid" | "draft";

const VIEWS: { id: View; name: string }[] = [
  { id: "all", name: "All" },
  { id: "outstanding", name: "Outstanding" },
  { id: "overdue", name: "Overdue" },
  { id: "paid", name: "Paid" },
  { id: "draft", name: "Drafts" },
];

const STATUS_STYLE: Record<CollectionStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-[#dbeafe] text-[#011b43]",
  partial: "bg-[#fef3c7] text-[#78350f]",
  overdue: "bg-[#fee2e2] text-[#991b1b]",
  paid: "bg-[#dcfce7] text-[#14532d]",
  void: "bg-muted text-muted-foreground",
};

const AGING_COLOR: Record<string, string> = {
  current: "#0067ec",
  "1_30": "#f59e0b",
  "31_60": "#f97316",
  "61_90": "#ef4444",
  "90_plus": "#991b1b",
};

function toInvoice(raw: Record<string, unknown>): Invoice {
  const doc = normalizeDocument(raw);
  return {
    ...doc,
    id: String(raw.id),
    payments: parsePayments(raw.payments),
    sent_at: (raw.sent_at as string | null | undefined) ?? null,
    last_reminder_at: (raw.last_reminder_at as string | null | undefined) ?? null,
    share_token: (raw.share_token as string | null | undefined) ?? null,
  };
}

function invoiceUrl(token: string) {
  return `${window.location.origin}/invoice/${token}`;
}

function matchesView(status: CollectionStatus, view: View) {
  switch (view) {
    case "all":
      return status !== "void";
    case "outstanding":
      return status === "open" || status === "partial" || status === "overdue";
    case "overdue":
      return status === "overdue";
    case "paid":
      return status === "paid";
    case "draft":
      return status === "draft";
  }
}

function InvoicingPage() {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>("outstanding");
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState<string | null>(null);
  const [paymentFor, setPaymentFor] = useState<Invoice | null>(null);
  const [messageFor, setMessageFor] = useState<{
    invoice: Invoice;
    kind: "send" | "remind";
  } | null>(null);
  const today = todayIso();

  const load = async () => {
    const { data, error } = await supabase
      .from("business_documents")
      .select("*")
      .in("doc_type", ["invoice", "proforma"])
      .order("due_date", { ascending: true, nullsFirst: false });
    if (error) toast.error(error.message);
    else setInvoices(((data ?? []) as unknown as Record<string, unknown>[]).map(toInvoice));
    setLoading(false);
  };

  useEffect(() => {
    if (user) load();
  }, [user]);

  const currencies = useMemo(
    () => Array.from(new Set(invoices.map((i) => i.currency))).sort(),
    [invoices],
  );
  const activeCurrency = currency ?? mainCurrency(invoices);
  const summary = useMemo(
    () => summarize(invoices, activeCurrency, today),
    [invoices, activeCurrency, today],
  );
  const fmt = (n: number) => formatMoney(n, activeCurrency);

  const counts = useMemo(() => {
    const result: Record<View, number> = { all: 0, outstanding: 0, overdue: 0, paid: 0, draft: 0 };
    for (const inv of invoices) {
      const status = collectionStatus(inv, today);
      for (const v of VIEWS) if (matchesView(status, v.id)) result[v.id] += 1;
    }
    return result;
  }, [invoices, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (!matchesView(collectionStatus(inv, today), view)) return false;
      if (!q) return true;
      return [inv.doc_number, inv.title, inv.to_party.name, inv.to_party.email].some((v) =>
        v?.toLowerCase().includes(q),
      );
    });
  }, [invoices, view, search, today]);

  const patch = async (id: string, values: Record<string, unknown>) => {
    const { error } = await supabase
      .from("business_documents")
      .update(values as never)
      .eq("id", id);
    if (error) {
      toast.error(
        /payments|share_token|sent_at|last_reminder_at/.test(error.message)
          ? "Invoicing isn't set up on the database yet. Run the latest Supabase migration."
          : error.message,
      );
      return false;
    }
    setInvoices((current) =>
      current.map((inv) => (inv.id === id ? toInvoice({ ...inv, ...values }) : inv)),
    );
    return true;
  };

  const ensureShareToken = async (inv: Invoice) => {
    if (inv.share_token) return inv.share_token;
    const token = newShareToken();
    const ok = await patch(inv.id, { share_token: token });
    return ok ? token : null;
  };

  const copyClientLink = async (inv: Invoice) => {
    if (inv.status === "draft") {
      toast.error("Send the invoice first. Client links don't open drafts.");
      return;
    }
    const token = await ensureShareToken(inv);
    if (!token) return;
    await navigator.clipboard.writeText(invoiceUrl(token));
    toast.success("Client link copied");
  };

  return (
    <div className="ambient-bg min-h-screen">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl">Invoicing</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Send invoices, record M-Pesa and bank payments, and chase what's overdue.
            </p>
          </div>
          <div className="flex gap-2">
            {currencies.length > 1 && (
              <Select value={activeCurrency} onValueChange={setCurrency}>
                <SelectTrigger className="h-10 w-28" aria-label="Currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button asChild>
              <Link to="/documents">
                <Plus className="h-4 w-4" /> New invoice
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon={Wallet}
            label="Outstanding"
            value={fmt(summary.outstanding)}
            hint="Sent and not yet paid"
          />
          <StatCard
            icon={AlarmClock}
            label="Overdue"
            value={fmt(summary.overdue)}
            hint={`${summary.overdueCount} invoice${summary.overdueCount === 1 ? "" : "s"} past due`}
            tone={summary.overdue > 0 ? "danger" : undefined}
          />
          <StatCard
            icon={BellRing}
            label="Due in 7 days"
            value={fmt(summary.dueSoon)}
            hint={`${summary.dueSoonCount} invoice${summary.dueSoonCount === 1 ? "" : "s"}`}
          />
          <StatCard
            icon={CheckCircle2}
            label="Collected, last 30 days"
            value={fmt(summary.collected30d)}
            hint="From recorded payments"
            tone="good"
          />
        </div>

        <AgingBar summary={summary} fmt={fmt} />

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter invoices">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={`border-2 px-3 py-1.5 text-sm font-bold transition ${
                  view === v.id
                    ? "border-[var(--nb-ink)] bg-secondary text-secondary-foreground shadow-[3px_3px_0_0_var(--nb-ink)]"
                    : "border-transparent hover:border-[var(--nb-ink)]"
                }`}
              >
                {v.name} <span className="ml-1 text-xs opacity-70">{counts[v.id]}</span>
              </button>
            ))}
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search number or client..."
            className="sm:max-w-xs"
          />
        </div>

        {loading ? (
          <p className="mt-8 text-muted-foreground">Loading...</p>
        ) : filtered.length === 0 ? (
          <Card className="mt-4 glass">
            <CardContent className="px-4 py-12 text-center text-muted-foreground">
              {invoices.length === 0 ? (
                <>
                  No invoices yet.{" "}
                  <Link to="/documents" className="font-bold text-primary underline">
                    Create your first invoice
                  </Link>
                </>
              ) : (
                "No invoices in this view."
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="mt-4 overflow-hidden border-2 border-[var(--nb-ink)] bg-card shadow-[4px_4px_0_0_var(--nb-ink)]">
            <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr_auto] gap-3 border-b-2 border-[var(--nb-ink)] bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted-foreground md:grid">
              <span>Invoice</span>
              <span>Due</span>
              <span className="text-right">Amount</span>
              <span className="text-right">Balance</span>
              <span className="w-[360px] text-right">Actions</span>
            </div>
            {filtered.map((inv) => (
              <InvoiceRow
                key={inv.id}
                inv={inv}
                today={today}
                onSend={() => setMessageFor({ invoice: inv, kind: "send" })}
                onRemind={() => setMessageFor({ invoice: inv, kind: "remind" })}
                onPay={() => setPaymentFor(inv)}
                onCopyLink={() => copyClientLink(inv)}
              />
            ))}
          </div>
        )}
      </div>

      {paymentFor && (
        <PaymentDialog
          invoice={invoices.find((i) => i.id === paymentFor.id) ?? paymentFor}
          onClose={() => setPaymentFor(null)}
          onSave={async (payments) => {
            const current = invoices.find((i) => i.id === paymentFor.id) ?? paymentFor;
            const status = statusAfterPayments({ ...current, payments });
            return patch(current.id, {
              payments: payments as unknown as Json,
              status: current.status === "archived" ? "archived" : status,
            });
          }}
        />
      )}

      {messageFor && (
        <MessageDialog
          invoice={messageFor.invoice}
          kind={messageFor.kind}
          today={today}
          getLink={() => ensureShareToken(messageFor.invoice)}
          onClose={() => setMessageFor(null)}
          onSent={async () => {
            const inv = messageFor.invoice;
            const now = new Date().toISOString();
            if (messageFor.kind === "send") {
              await patch(inv.id, {
                sent_at: now,
                status: inv.status === "draft" ? "sent" : inv.status,
              });
            } else {
              await patch(inv.id, { last_reminder_at: now });
            }
          }}
        />
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint: string;
  tone?: "danger" | "good";
}) {
  const color = tone === "danger" ? "text-[#b91c1c]" : tone === "good" ? "text-[#15803d]" : "";
  return (
    <div className="border-2 border-[var(--nb-ink)] bg-card p-4 shadow-[4px_4px_0_0_var(--nb-ink)]">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-4 w-4" /> {label}
      </div>
      <div className={`mt-2 text-2xl font-extrabold tabular-nums ${color}`}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}

function AgingBar({
  summary,
  fmt,
}: {
  summary: ReturnType<typeof summarize>;
  fmt: (n: number) => string;
}) {
  const total = summary.outstanding;
  return (
    <div className="mt-4 border-2 border-[var(--nb-ink)] bg-card p-4 shadow-[4px_4px_0_0_var(--nb-ink)]">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold">Outstanding by age</h2>
        <span className="text-xs text-muted-foreground">{fmt(total)} total</span>
      </div>
      <div
        className="mt-3 flex h-4 w-full overflow-hidden border-2 border-[var(--nb-ink)] bg-muted"
        role="img"
        aria-label="Outstanding balance by how late it is"
      >
        {total > 0 &&
          AGING_BUCKETS.map((b) =>
            summary.aging[b.id] > 0 ? (
              <div
                key={b.id}
                style={{
                  width: `${(summary.aging[b.id] / total) * 100}%`,
                  background: AGING_COLOR[b.id],
                }}
                title={`${b.name}: ${fmt(summary.aging[b.id])}`}
              />
            ) : null,
          )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        {AGING_BUCKETS.map((b) => (
          <div key={b.id} className="flex items-start gap-2">
            <span
              className="mt-0.5 inline-block h-3 w-3 shrink-0 border border-[var(--nb-ink)]"
              style={{ background: AGING_COLOR[b.id] }}
            />
            <div>
              <div className="text-muted-foreground">{b.name}</div>
              <div className="font-bold tabular-nums">{fmt(summary.aging[b.id])}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function InvoiceRow({
  inv,
  today,
  onSend,
  onRemind,
  onPay,
  onCopyLink,
}: {
  inv: Invoice;
  today: string;
  onSend: () => void;
  onRemind: () => void;
  onPay: () => void;
  onCopyLink: () => void;
}) {
  const status = collectionStatus(inv, today);
  const total = calcTotals(inv).total;
  const balance = balanceDue(inv);
  const late = daysOverdue(inv, today);
  const fmt = (n: number) => formatMoney(n, inv.currency);
  const dueLabel = inv.due_date ? formatDocDate(inv.due_date, inv) : "No due date";
  let dueHint = "";
  if (status === "overdue") dueHint = `${late} day${late === 1 ? "" : "s"} late`;
  else if (inv.due_date && (status === "open" || status === "partial")) {
    const left = daysBetween(today, inv.due_date);
    dueHint = left === 0 ? "Due today" : `In ${left} day${left === 1 ? "" : "s"}`;
  }
  const outstanding = status === "open" || status === "partial" || status === "overdue";

  return (
    <div className="grid gap-3 border-b border-border px-4 py-3 last:border-b-0 md:grid-cols-[1.6fr_1fr_1fr_1fr_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/document/$slug"
            params={{ slug: documentSlug(inv) }}
            className="truncate font-bold hover:underline"
          >
            {inv.to_party.name || "No client name"}
          </Link>
          <span className={`px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[status]}`}>
            {COLLECTION_STATUS_LABEL[status]}
          </span>
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {inv.doc_type === "proforma" ? "Proforma" : "Invoice"} #{inv.doc_number}
          {inv.last_reminder_at
            ? ` · reminded ${formatDocDate(inv.last_reminder_at.slice(0, 10), inv)}`
            : inv.sent_at
              ? ` · sent ${formatDocDate(inv.sent_at.slice(0, 10), inv)}`
              : ""}
        </div>
      </div>
      <div className="text-sm">
        <div>{dueLabel}</div>
        {dueHint && (
          <div
            className={`text-xs ${status === "overdue" ? "font-bold text-[#b91c1c]" : "text-muted-foreground"}`}
          >
            {dueHint}
          </div>
        )}
      </div>
      <div className="text-sm tabular-nums md:text-right">
        <span className="text-xs text-muted-foreground md:hidden">Amount </span>
        {fmt(total)}
        {amountPaid(inv) > 0 && (
          <div className="text-xs text-muted-foreground">{fmt(amountPaid(inv))} paid</div>
        )}
      </div>
      <div className="text-sm font-bold tabular-nums md:text-right">
        <span className="text-xs font-normal text-muted-foreground md:hidden">Balance </span>
        {fmt(balance)}
      </div>
      <div className="flex flex-wrap gap-1.5 md:w-[360px] md:flex-nowrap md:justify-end">
        {status === "draft" ? (
          <Button size="sm" onClick={onSend}>
            <Send className="h-3.5 w-3.5" /> Send
          </Button>
        ) : outstanding ? (
          <>
            <Button size="sm" onClick={onPay}>
              <Wallet className="h-3.5 w-3.5" /> Record payment
            </Button>
            <Button size="sm" variant="outline" onClick={onRemind} aria-label="Send reminder">
              <BellRing className="h-3.5 w-3.5" /> Remind
            </Button>
          </>
        ) : (
          <Button size="sm" variant="outline" onClick={onPay}>
            <Wallet className="h-3.5 w-3.5" /> Payments
          </Button>
        )}
        {status !== "draft" && (
          <Button size="sm" variant="ghost" onClick={onCopyLink} aria-label="Copy client link">
            <Copy className="h-3.5 w-3.5" />
          </Button>
        )}
        <Button size="sm" variant="ghost" asChild aria-label="Edit invoice">
          <Link to="/document/$slug" params={{ slug: documentSlug(inv) }}>
            <Pencil className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function PaymentDialog({
  invoice,
  onClose,
  onSave,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSave: (payments: Payment[]) => Promise<boolean>;
}) {
  const balance = balanceDue(invoice);
  const [amount, setAmount] = useState(balance > 0 ? balance.toFixed(2) : "");
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>("mpesa");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const fmt = (n: number) => formatMoney(n, invoice.currency);

  const add = async () => {
    const value = Number(amount.replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter the amount received");
      return;
    }
    setBusy(true);
    const ok = await onSave([
      ...invoice.payments,
      { id: crypto.randomUUID(), amount: value, date, method, reference: reference.trim() },
    ]);
    setBusy(false);
    if (ok) {
      toast.success(value >= balance ? "Invoice marked as paid" : "Payment recorded");
      onClose();
    }
  };

  const removePayment = async (id: string) => {
    setBusy(true);
    const ok = await onSave(invoice.payments.filter((p) => p.id !== id));
    setBusy(false);
    if (ok) toast.success("Payment removed");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Payments for #{invoice.doc_number}</DialogTitle>
          <DialogDescription>
            {invoice.to_party.name || "Client"} · total {fmt(calcTotals(invoice).total)} · balance{" "}
            <strong>{fmt(balance)}</strong>
          </DialogDescription>
        </DialogHeader>

        {invoice.payments.length > 0 && (
          <ul className="divide-y border-2 border-[var(--nb-ink)] text-sm">
            {invoice.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <div className="font-bold tabular-nums">{fmt(p.amount)}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {p.date ? formatDocDate(p.date, invoice) : "No date"} ·{" "}
                    {PAYMENT_METHODS.find((m) => m.id === p.method)?.name}
                    {p.reference ? ` · ${p.reference}` : ""}
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => removePayment(p.id)}
                  disabled={busy}
                  aria-label="Remove payment"
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        {balance > 0 && (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="pay-amount">Amount ({invoice.currency})</Label>
                <Input
                  id="pay-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pay-date">Date received</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Method</Label>
                <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pay-ref">{method === "mpesa" ? "M-Pesa code" : "Reference"}</Label>
                <Input
                  id="pay-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value.toUpperCase())}
                  placeholder={method === "mpesa" ? "e.g. SLK4H7XQ2P" : "Optional"}
                />
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {balance > 0 && (
            <Button onClick={add} disabled={busy}>
              {busy ? "Saving..." : "Record payment"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MessageDialog({
  invoice,
  kind,
  today,
  getLink,
  onClose,
  onSent,
}: {
  invoice: Invoice;
  kind: "send" | "remind";
  today: string;
  getLink: () => Promise<string | null>;
  onClose: () => void;
  onSent: () => Promise<void>;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState(invoice.to_party.email ?? "");
  const [phone, setPhone] = useState(invoice.to_party.phone ?? "");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // A draft gets its link now; the public page only opens it once it's marked sent.
      const token = await getLink();
      if (cancelled) return;
      const link = token ? invoiceUrl(token) : null;
      setUrl(link);
      const message =
        kind === "send" ? invoiceMessage(invoice, link) : reminderMessage(invoice, link, today);
      setSubject(message.subject);
      setBody(message.body);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // Build the message once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async () => {
    await onSent();
    toast.success(kind === "send" ? "Invoice marked as sent" : "Reminder logged");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {kind === "send"
              ? `Send invoice #${invoice.doc_number}`
              : `Remind ${invoice.to_party.name || "client"}`}
          </DialogTitle>
          <DialogDescription>
            Opens in your own email app or WhatsApp, so it comes from you. Edit the message first if
            you like.
          </DialogDescription>
        </DialogHeader>
        {!ready ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Preparing message...</p>
        ) : (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="msg-email">Client email</Label>
                <Input id="msg-email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="msg-phone">WhatsApp number</Label>
                <Input id="msg-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="msg-subject">Subject</Label>
              <Input
                id="msg-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="msg-body">Message</Label>
              <Textarea
                id="msg-body"
                rows={9}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="text-sm"
              />
            </div>
            {url && invoice.status !== "draft" && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-primary underline"
              >
                <ExternalLink className="h-3 w-3" /> Preview the client page
              </a>
            )}
          </div>
        )}
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Button
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(body);
              toast.success("Message copied");
            }}
            disabled={!ready}
          >
            <Copy className="h-4 w-4" /> Copy
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!ready || !phone.trim()}
              onClick={async () => {
                window.open(whatsappLink(phone, { body }), "_blank", "noopener");
                await finish();
              }}
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </Button>
            <Button
              disabled={!ready || !email.trim()}
              onClick={async () => {
                window.location.href = mailtoLink(email, { subject, body });
                await finish();
              }}
            >
              <Mail className="h-4 w-4" /> Email
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
