-- Invoicing, part 2: refunds (in payments), payment plans, credit notes,
-- recurring invoices and automatic reminders.

ALTER TABLE public.business_documents
  -- Payment plan: [{id, due_date, amount}]
  ADD COLUMN IF NOT EXISTS instalments jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Credit notes applied: [{id, credit_note_id, credit_note_number, amount, date, reason}]
  ADD COLUMN IF NOT EXISTS credits jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Repeat schedule: {interval, next_date, end_date, auto_send, active, count}
  ADD COLUMN IF NOT EXISTS recurrence jsonb,
  -- The recurring invoice a copy was made from.
  ADD COLUMN IF NOT EXISTS recurring_source_id uuid
    REFERENCES public.business_documents (id) ON DELETE SET NULL,
  -- For a credit note: the invoice it credits.
  ADD COLUMN IF NOT EXISTS related_document_id uuid
    REFERENCES public.business_documents (id) ON DELETE SET NULL,
  -- Per-invoice switch for automatic reminders.
  ADD COLUMN IF NOT EXISTS auto_remind boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS business_documents_recurring_idx
  ON public.business_documents ((recurrence->>'next_date'))
  WHERE recurrence IS NOT NULL;

-- Each user's automatic reminder settings. Off until the user turns it on.
CREATE TABLE IF NOT EXISTS public.invoicing_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  auto_reminders boolean NOT NULL DEFAULT false,
  remind_before_days integer NOT NULL DEFAULT 3 CHECK (remind_before_days BETWEEN 0 AND 30),
  remind_after_days integer[] NOT NULL DEFAULT '{1,7,14}',
  reply_to_email text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.invoicing_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own invoicing settings" ON public.invoicing_settings;
CREATE POLICY "Users manage own invoicing settings" ON public.invoicing_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Every automatic email the invoicing job sends, so none goes out twice.
-- Written only by the job (service role); users can read their own.
CREATE TABLE IF NOT EXISTS public.invoice_email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.business_documents (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('reminder', 'invoice')),
  dedupe_key text NOT NULL UNIQUE,
  sent_to text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invoice_email_log_document_idx
  ON public.invoice_email_log (document_id);

ALTER TABLE public.invoice_email_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own invoice emails" ON public.invoice_email_log;
CREATE POLICY "Users read own invoice emails" ON public.invoice_email_log
  FOR SELECT USING (auth.uid() = user_id);

-- The client invoice page also shows the payment plan and credit notes.
CREATE OR REPLACE FUNCTION public.get_shared_invoice(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  d record;
  b record;
BEGIN
  IF _token IS NULL OR length(_token) < 20 THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  SELECT * INTO d FROM public.business_documents
    WHERE share_token = _token
      AND doc_type IN ('invoice', 'proforma')
      AND status NOT IN ('draft', 'archived');
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;

  SELECT * INTO b FROM public.brands
    WHERE user_id = d.user_id
      AND (d.brand_id IS NULL OR id = d.brand_id)
    ORDER BY is_default DESC NULLS LAST
    LIMIT 1;

  RETURN jsonb_build_object(
    'document', jsonb_build_object(
      'doc_type', d.doc_type,
      'doc_number', d.doc_number,
      'title', d.title,
      'template', d.template,
      'issue_date', d.issue_date,
      'due_date', d.due_date,
      'currency', d.currency,
      'from_party', d.from_party,
      'to_party', d.to_party,
      'items', d.items,
      'tax_rate', d.tax_rate,
      'discount', d.discount,
      'notes', d.notes,
      'terms', d.terms,
      'primary_color', d.primary_color,
      'accent_color', d.accent_color,
      'signature_name', d.signature_name,
      'signature_title', d.signature_title,
      'signature_data', d.signature_data,
      'status', d.status,
      'payments', d.payments,
      'instalments', d.instalments,
      'credits', d.credits
    ),
    'brand', CASE WHEN b.id IS NULL THEN NULL ELSE jsonb_build_object(
      'company_name', b.company_name,
      'logo_path', b.logo_path
    ) END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_invoice(text) TO anon, authenticated;
