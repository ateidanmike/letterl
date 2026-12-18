import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { runInvoicingJobs, type JobDocument } from "../_shared/invoicing-jobs.ts";

// Daily job, called by pg_cron (see the schedule_invoicing_job migration).
// Creates recurring invoices and sends automatic payment reminders through Resend.
// Not callable by users: the request must carry INVOICING_CRON_SECRET.

const DOC_COLUMNS =
  "id,user_id,brand_id,doc_type,doc_number,title,template,issue_date,due_date,currency,from_party,to_party,items,tax_rate,discount,notes,terms,primary_color,accent_color,signature_name,signature_title,signature_data,status,payments,instalments,credits,recurrence,auto_remind,share_token";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function newToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Today in Nairobi, where the job's 08:00 run is meant to land. */
function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const secret = Deno.env.get("INVOICING_CRON_SECRET");
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!secret || secret.length < 16 || !timingSafeEqual(given, secret)) {
    return json({ error: "Unauthorized" }, 401);
  }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!apiKey || !url || !serviceKey) return json({ error: "Not configured" }, 500);

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const today = todayIn(Deno.env.get("INVOICING_TIME_ZONE") ?? "Africa/Nairobi");

  const result = await runInvoicingJobs({
    today,
    siteUrl: Deno.env.get("SITE_URL") ?? "https://zuridoc.com",
    fromAddress: Deno.env.get("INVOICE_EMAIL_ADDRESS") ?? "invoices@zuridoc.com",
    newToken,
    log: (m) => console.error(m),

    async listDueRecurring(day) {
      const { data, error } = await db
        .from("business_documents")
        .select(DOC_COLUMNS)
        .not("recurrence", "is", null)
        .lte("recurrence->>next_date", day)
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as JobDocument[];
    },

    async insertDocument(row) {
      const { data, error } = await db
        .from("business_documents")
        .insert(row)
        .select(DOC_COLUMNS)
        .single();
      if (error) throw error;
      return data as unknown as JobDocument;
    },

    async updateDocument(id, values) {
      const { error } = await db.from("business_documents").update(values).eq("id", id);
      if (error) throw error;
    },

    async listReminderSettings() {
      const { data, error } = await db
        .from("invoicing_settings")
        .select("user_id,auto_reminders,remind_before_days,remind_after_days,reply_to_email")
        .eq("auto_reminders", true);
      if (error) throw error;
      return data ?? [];
    },

    async listOpenInvoices(userIds) {
      const rows: JobDocument[] = [];
      for (let i = 0; i < userIds.length; i += 100) {
        const { data, error } = await db
          .from("business_documents")
          .select(DOC_COLUMNS)
          .in("user_id", userIds.slice(i, i + 100))
          .in("doc_type", ["invoice", "proforma"])
          .in("status", ["sent", "partial"])
          .eq("auto_remind", true);
        if (error) throw error;
        rows.push(...((data ?? []) as unknown as JobDocument[]));
      }
      return rows;
    },

    async sentKeys(documentIds) {
      const keys = new Set<string>();
      for (let i = 0; i < documentIds.length; i += 200) {
        const { data, error } = await db
          .from("invoice_email_log")
          .select("dedupe_key")
          .in("document_id", documentIds.slice(i, i + 200));
        if (error) throw error;
        for (const row of data ?? []) keys.add(String(row.dedupe_key).replace(/^reminder:/, ""));
      }
      return keys;
    },

    async claimEmail(entry) {
      const { error } = await db.from("invoice_email_log").insert(entry);
      if (!error) return true;
      if (error.code === "23505") return false; // already sent
      throw error;
    },

    async releaseEmail(key) {
      await db.from("invoice_email_log").delete().eq("dedupe_key", key);
    },

    async sendEmail(email, idempotencyKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(email),
      });
      if (!res.ok) throw new Error(`Resend returned ${res.status}: ${await res.text()}`);
    },
  });

  console.log("invoicing-cron", today, JSON.stringify(result));
  return json(result, result.errors.length ? 207 : 200);
});
