import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { calcTotals, formatDocDate, formatMoney } from "@/lib/documents/types";
import {
  DEFAULT_REMINDER_SETTINGS,
  PAYMENT_METHODS,
  RECURRENCE_INTERVALS,
  addInterval,
  balanceDue,
  instalmentStates,
  splitInstalments,
  todayIso,
  totalRefunded,
  type Credit,
  type Instalment,
  type Payment,
  type PaymentMethod,
  type Recurrence,
  type RecurrenceInterval,
} from "@/lib/documents/invoicing";
import type { Invoice } from "./invoice-model";

const parseAmount = (value: string) => Number(value.replace(/,/g, ""));

// ------------------------------------------------------------ payments and refunds

export function PaymentDialog({
  invoice,
  onClose,
  onSave,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSave: (payments: Payment[]) => Promise<boolean>;
}) {
  const balance = balanceDue(invoice);
  const received = invoice.payments
    .filter((p) => p.kind !== "refund")
    .reduce((s, p) => s + p.amount, 0);
  const refundable = Math.max(0, received - totalRefunded(invoice));
  const [kind, setKind] = useState<"payment" | "refund">(balance > 0 ? "payment" : "refund");
  const [amount, setAmount] = useState(balance > 0 ? balance.toFixed(2) : "");
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>("mpesa");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const fmt = (n: number) => formatMoney(n, invoice.currency);
  const canAdd = kind === "payment" ? balance > 0 : refundable > 0;

  const switchKind = (next: "payment" | "refund") => {
    setKind(next);
    setAmount(next === "payment" ? (balance > 0 ? balance.toFixed(2) : "") : "");
  };

  const add = async () => {
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(kind === "refund" ? "Enter the amount refunded" : "Enter the amount received");
      return;
    }
    if (kind === "refund" && value > refundable + 0.001) {
      toast.error(`You can refund at most ${fmt(refundable)}`);
      return;
    }
    setBusy(true);
    const ok = await onSave([
      ...invoice.payments,
      {
        id: crypto.randomUUID(),
        amount: value,
        date,
        method,
        reference: reference.trim(),
        kind,
      },
    ]);
    setBusy(false);
    if (ok) {
      toast.success(
        kind === "refund"
          ? "Refund recorded"
          : value >= balance
            ? "Invoice marked as paid"
            : "Payment recorded",
      );
      onClose();
    }
  };

  const removePayment = async (id: string) => {
    setBusy(true);
    const ok = await onSave(invoice.payments.filter((p) => p.id !== id));
    setBusy(false);
    if (ok) toast.success("Entry removed");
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

        {(invoice.payments.length > 0 || invoice.credits.length > 0) && (
          <ul className="max-h-48 divide-y overflow-auto border-2 border-[var(--nb-ink)] text-sm">
            {invoice.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <div
                    className={`font-bold tabular-nums ${p.kind === "refund" ? "text-[#b91c1c]" : ""}`}
                  >
                    {p.kind === "refund" ? `Refund −${fmt(p.amount)}` : fmt(p.amount)}
                  </div>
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
                  aria-label="Remove entry"
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </li>
            ))}
            {invoice.credits.map((c) => (
              <li key={c.id} className="px-3 py-2">
                <div className="font-bold tabular-nums">Credit note {fmt(c.amount)}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {c.date ? formatDocDate(c.date, invoice) : ""} · #{c.credit_note_number}
                  {c.reason ? ` · ${c.reason}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Entry type">
          {(["payment", "refund"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => switchKind(k)}
              className={`border-2 px-3 py-1.5 text-sm font-bold ${
                kind === k
                  ? "border-[var(--nb-ink)] bg-secondary text-secondary-foreground"
                  : "border-border text-muted-foreground"
              }`}
            >
              {k === "payment" ? "Payment received" : "Refund paid out"}
            </button>
          ))}
        </div>

        {canAdd ? (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="pay-amount">Amount ({invoice.currency})</Label>
                <Input
                  id="pay-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={kind === "refund" ? `Up to ${refundable.toFixed(2)}` : ""}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pay-date">
                  {kind === "refund" ? "Date refunded" : "Date received"}
                </Label>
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
        ) : (
          <p className="text-sm text-muted-foreground">
            {kind === "payment"
              ? "Nothing left to pay on this invoice."
              : "No payments to refund yet."}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {canAdd && (
            <Button onClick={add} disabled={busy}>
              {busy ? "Saving..." : kind === "refund" ? "Record refund" : "Record payment"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------ payment plan

export function PlanDialog({
  invoice,
  onClose,
  onSave,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSave: (instalments: Instalment[]) => Promise<boolean>;
}) {
  const total = calcTotals(invoice).total;
  const fmt = (n: number) => formatMoney(n, invoice.currency);
  const [count, setCount] = useState(invoice.instalments.length || 3);
  const [interval, setInterval] = useState<RecurrenceInterval>("monthly");
  const [first, setFirst] = useState(
    invoice.instalments[0]?.due_date ?? invoice.due_date ?? todayIso(),
  );
  const [rows, setRows] = useState<Instalment[]>(
    invoice.instalments.length ? invoice.instalments : splitInstalments(total, 3, first),
  );
  const [busy, setBusy] = useState(false);
  const states = instalmentStates({ ...invoice, instalments: rows });
  const sum = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const off = Math.round((sum - total) * 100) / 100;

  const regenerate = (n = count, start = first, every = interval) =>
    setRows(splitInstalments(total, n, start, every));

  const save = async (next: Instalment[]) => {
    if (next.length && Math.abs(off) > 0.009) {
      toast.error(`The instalments add up to ${fmt(sum)}, not ${fmt(total)}`);
      return;
    }
    setBusy(true);
    const ok = await onSave(next);
    setBusy(false);
    if (ok) {
      toast.success(next.length ? "Payment plan saved" : "Payment plan removed");
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Payment plan for #{invoice.doc_number}</DialogTitle>
          <DialogDescription>
            Split {fmt(total)} into instalments. Reminders and the overdue status follow the next
            unpaid instalment.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="plan-count">Instalments</Label>
            <Input
              id="plan-count"
              type="number"
              min={2}
              max={24}
              value={count}
              onChange={(e) => {
                const n = Math.min(24, Math.max(1, Number(e.target.value) || 1));
                setCount(n);
                regenerate(n);
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="plan-first">First due</Label>
            <Input
              id="plan-first"
              type="date"
              value={first}
              onChange={(e) => {
                setFirst(e.target.value);
                if (e.target.value) regenerate(count, e.target.value);
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Then</Label>
            <Select
              value={interval}
              onValueChange={(v) => {
                setInterval(v as RecurrenceInterval);
                regenerate(count, first, v as RecurrenceInterval);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_INTERVALS.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <ul className="max-h-60 divide-y overflow-auto border-2 border-[var(--nb-ink)]">
          {rows.map((row, i) => (
            <li
              key={row.id}
              className="grid grid-cols-[2rem_1fr_1fr_auto] items-center gap-2 px-3 py-2"
            >
              <span className="text-xs font-bold text-muted-foreground">{i + 1}</span>
              <Input
                type="date"
                aria-label={`Instalment ${i + 1} due date`}
                value={row.due_date}
                onChange={(e) =>
                  setRows(
                    rows.map((r) => (r.id === row.id ? { ...r, due_date: e.target.value } : r)),
                  )
                }
              />
              <Input
                inputMode="decimal"
                aria-label={`Instalment ${i + 1} amount`}
                value={String(row.amount)}
                onChange={(e) =>
                  setRows(
                    rows.map((r) =>
                      r.id === row.id ? { ...r, amount: parseAmount(e.target.value) || 0 } : r,
                    ),
                  )
                }
              />
              <span className="w-16 text-right text-xs text-muted-foreground">
                {states[i]?.remaining === 0 ? "Paid" : ""}
              </span>
            </li>
          ))}
        </ul>
        <p
          className={`text-sm ${Math.abs(off) > 0.009 ? "font-bold text-[#b91c1c]" : "text-muted-foreground"}`}
        >
          Total {fmt(sum)}
          {Math.abs(off) > 0.009 ? ` (${off > 0 ? "over" : "short"} by ${fmt(Math.abs(off))})` : ""}
        </p>
        <DialogFooter className="gap-2 sm:justify-between">
          {invoice.instalments.length > 0 ? (
            <Button variant="ghost" onClick={() => save([])} disabled={busy}>
              Remove plan
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => save(rows.filter((r) => r.amount > 0 && r.due_date))}
              disabled={busy}
            >
              Save plan
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------ recurring

export function RecurringDialog({
  invoice,
  onClose,
  onSave,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSave: (recurrence: Recurrence | null) => Promise<boolean>;
}) {
  const current = invoice.recurrence;
  const [interval, setInterval] = useState<RecurrenceInterval>(current?.interval ?? "monthly");
  const [next, setNext] = useState(
    current?.next_date ??
      (() => {
        const start = addInterval(invoice.issue_date ?? todayIso(), "monthly");
        return start > todayIso() ? start : addInterval(todayIso(), "monthly");
      })(),
  );
  const [end, setEnd] = useState(current?.end_date ?? "");
  const [autoSend, setAutoSend] = useState(current?.auto_send ?? Boolean(invoice.to_party.email));
  const [busy, setBusy] = useState(false);

  const save = async (value: Recurrence | null, message: string) => {
    setBusy(true);
    const ok = await onSave(value);
    setBusy(false);
    if (ok) {
      toast.success(message);
      onClose();
    }
  };

  const submit = () => {
    if (!next) return toast.error("Pick the date of the next invoice");
    if (next < todayIso()) return toast.error("The next invoice date can't be in the past");
    if (end && end < next) return toast.error("The end date is before the next invoice");
    void save(
      {
        interval,
        next_date: next,
        end_date: end || null,
        auto_send: autoSend && Boolean(invoice.to_party.email?.trim()),
        active: true,
        count: current?.count ?? 0,
      },
      current ? "Schedule updated" : "Invoice will repeat",
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Repeat invoice #{invoice.doc_number}</DialogTitle>
          <DialogDescription>
            Zuridoc makes a fresh copy on each date, with the same items and payment terms.
            {current ? ` ${current.count} made so far.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>How often</Label>
              <Select value={interval} onValueChange={(v) => setInterval(v as RecurrenceInterval)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RECURRENCE_INTERVALS.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rec-next">Next invoice on</Label>
              <Input
                id="rec-next"
                type="date"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rec-end">Stop after (optional)</Label>
            <Input id="rec-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <label className="flex items-start justify-between gap-3 border-2 border-[var(--nb-ink)] p-3">
            <span>
              <span className="block text-sm font-bold">Email it to the client automatically</span>
              <span className="block text-xs text-muted-foreground">
                {invoice.to_party.email?.trim()
                  ? `Sent to ${invoice.to_party.email} with a link to view and pay. Off keeps each copy as a draft for you to check.`
                  : "Add the client's email to the invoice to turn this on."}
              </span>
            </span>
            <Switch
              checked={autoSend && Boolean(invoice.to_party.email?.trim())}
              onCheckedChange={setAutoSend}
              disabled={!invoice.to_party.email?.trim()}
              aria-label="Email automatically"
            />
          </label>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {current ? (
            <div className="flex gap-2">
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  save(
                    { ...current, active: !current.active },
                    current.active ? "Paused" : "Resumed",
                  )
                }
              >
                {current.active ? "Pause" : "Resume"}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => save(null, "Stopped repeating")}
              >
                Stop
              </Button>
            </div>
          ) : (
            <span />
          )}
          <Button onClick={submit} disabled={busy}>
            {current ? "Save schedule" : "Start repeating"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------ credit note

export function CreditNoteDialog({
  invoice,
  onClose,
  onCreate,
}: {
  invoice: Invoice;
  onClose: () => void;
  onCreate: (
    credit: Omit<Credit, "id" | "credit_note_id" | "credit_note_number">,
  ) => Promise<boolean>;
}) {
  const balance = balanceDue(invoice);
  const fmt = (n: number) => formatMoney(n, invoice.currency);
  const [amount, setAmount] = useState(balance > 0 ? balance.toFixed(2) : "");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(todayIso());
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) return toast.error("Enter the amount to credit");
    if (value > balance + 0.001) {
      return toast.error(
        `You can credit at most the balance, ${fmt(balance)}. To give money back, record a refund.`,
      );
    }
    setBusy(true);
    const ok = await onCreate({ amount: value, reason: reason.trim(), date });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Credit note for #{invoice.doc_number}</DialogTitle>
          <DialogDescription>
            Reduces what {invoice.to_party.name || "the client"} owes and creates a credit note
            document you can send. Balance now {fmt(balance)}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cn-amount">Amount ({invoice.currency})</Label>
              <Input
                id="cn-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cn-date">Date</Label>
              <Input
                id="cn-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cn-reason">Reason</Label>
            <Input
              id="cn-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. 2 chairs returned damaged"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || balance <= 0}>
            {busy ? "Creating..." : "Create credit note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------ automatic reminders

export type ReminderSettingsForm = {
  auto_reminders: boolean;
  remind_before_days: number;
  remind_after_days: number[];
  reply_to_email: string;
};

const AFTER_CHOICES = [1, 3, 7, 14, 30];

export function ReminderSettingsDialog({
  load,
  onClose,
  onSave,
}: {
  load: () => Promise<ReminderSettingsForm | null>;
  onClose: () => void;
  onSave: (settings: ReminderSettingsForm) => Promise<boolean>;
}) {
  const [form, setForm] = useState<ReminderSettingsForm | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load().then((value) => {
      if (cancelled) return;
      setForm(
        value ?? {
          auto_reminders: false,
          remind_before_days: DEFAULT_REMINDER_SETTINGS.before_days,
          remind_after_days: DEFAULT_REMINDER_SETTINGS.after_days,
          reply_to_email: "",
        },
      );
    });
    return () => {
      cancelled = true;
    };
    // Load once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (!form) return;
    const email = form.reply_to_email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return toast.error("Enter a valid reply-to email, or leave it empty");
    }
    setBusy(true);
    const ok = await onSave({ ...form, reply_to_email: email });
    setBusy(false);
    if (ok) {
      toast.success(form.auto_reminders ? "Automatic reminders on" : "Automatic reminders off");
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Automatic reminders</DialogTitle>
          <DialogDescription>
            Zuridoc emails clients about unpaid invoices every morning at 8 AM, from
            invoices@zuridoc.com with your business name. Replies come to you.
          </DialogDescription>
        </DialogHeader>
        {!form ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading...</p>
        ) : (
          <div className="grid gap-4">
            <label className="flex items-center justify-between gap-3 border-2 border-[var(--nb-ink)] p-3">
              <span className="text-sm font-bold">Send reminders automatically</span>
              <Switch
                checked={form.auto_reminders}
                onCheckedChange={(v) => setForm({ ...form, auto_reminders: v })}
                aria-label="Send reminders automatically"
              />
            </label>
            <div className="grid gap-1.5">
              <Label htmlFor="rem-before">Heads-up before the due date (days, 0 for none)</Label>
              <Input
                id="rem-before"
                type="number"
                min={0}
                max={30}
                value={form.remind_before_days}
                onChange={(e) =>
                  setForm({
                    ...form,
                    remind_before_days: Math.min(30, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Overdue reminders, days after the due date</Label>
              <div className="flex flex-wrap gap-2">
                {AFTER_CHOICES.map((d) => {
                  const on = form.remind_after_days.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setForm({
                          ...form,
                          remind_after_days: on
                            ? form.remind_after_days.filter((x) => x !== d)
                            : [...form.remind_after_days, d].sort((a, b) => a - b),
                        })
                      }
                      className={`border-2 px-3 py-1 text-sm font-bold ${
                        on
                          ? "border-[var(--nb-ink)] bg-secondary text-secondary-foreground"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      {d} day{d === 1 ? "" : "s"}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rem-reply">Replies go to (optional)</Label>
              <Input
                id="rem-reply"
                type="email"
                value={form.reply_to_email}
                onChange={(e) => setForm({ ...form, reply_to_email: e.target.value })}
                placeholder="Defaults to the email on each invoice"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Only sent invoices with a client email get reminders. Turn them off for one invoice
              from its ⋯ menu.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!form || busy}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
