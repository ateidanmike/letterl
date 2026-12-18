import { DEFAULT_DOC, type BusinessDoc, type DocumentStatus, type LineItem } from "./types";

/** Key inside from_party where the QR code and company stamp settings are kept. */
export const DOCUMENT_ASSETS_KEY = "__document_assets";

/** A business_documents row (or a shared-invoice payload) as a full BusinessDoc. */
export function normalizeDocument(raw: Record<string, unknown>): BusinessDoc {
  const items = Array.isArray(raw.items) ? (raw.items as LineItem[]) : [];
  const fromParty = { ...DEFAULT_DOC.from_party, ...((raw.from_party as object) ?? {}) } as Record<
    string,
    unknown
  >;
  const assets = fromParty[DOCUMENT_ASSETS_KEY] as Partial<BusinessDoc> | undefined;
  return {
    ...DEFAULT_DOC,
    ...(raw as unknown as BusinessDoc),
    status: (raw.status as DocumentStatus | undefined) ?? "draft",
    items: items.length ? items : DEFAULT_DOC.items,
    show_qr: Boolean(assets?.show_qr),
    qr_text: typeof assets?.qr_text === "string" ? assets.qr_text : "",
    show_company_stamp: Boolean(assets?.show_company_stamp),
    company_stamp_data:
      typeof assets?.company_stamp_data === "string" ? assets.company_stamp_data : null,
    from_party: fromParty as BusinessDoc["from_party"],
    to_party: { ...DEFAULT_DOC.to_party, ...((raw.to_party as object) ?? {}) },
  };
}
