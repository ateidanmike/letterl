-- Invoicing: record payments against invoices, track when an invoice was sent
-- or a reminder went out, and give each invoice an optional client link.

ALTER TABLE public.business_documents
  ADD COLUMN IF NOT EXISTS payments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_reminder_at timestamptz,
  ADD COLUMN IF NOT EXISTS share_token text;

CREATE UNIQUE INDEX IF NOT EXISTS business_documents_share_token_key
  ON public.business_documents (share_token)
  WHERE share_token IS NOT NULL;

-- Public invoice page: anyone with the token sees that one invoice and the
-- fields the page needs, nothing else. Drafts and archived invoices are hidden.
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
      'payments', d.payments
    ),
    'brand', CASE WHEN b.id IS NULL THEN NULL ELSE jsonb_build_object(
      'company_name', b.company_name,
      'logo_path', b.logo_path
    ) END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_invoice(text) TO anon, authenticated;
