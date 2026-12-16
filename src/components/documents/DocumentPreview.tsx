import { forwardRef, useEffect, useState } from "react";
import {
  DOC_TYPES,
  calcTotals,
  formatDocDate,
  formatMoney,
  asksForPayment,
  paymentLines,
  taxLabel,
  type BusinessDoc,
} from "@/lib/documents/types";
import { makeQrDataUrl } from "@/lib/letterhead/qr";

const A4_W = 794;
const A4_H = 1123;

type Props = { doc: BusinessDoc; scale?: number };

export const DocumentPreview = forwardRef<HTMLDivElement, Props>(function DocumentPreview(
  { doc, scale = 1 },
  ref,
) {
  const label = DOC_TYPES.find((t) => t.id === doc.doc_type)?.label ?? "DOCUMENT";
  const totals = calcTotals(doc);
  const fmt = (n: number) => formatMoney(n, doc.currency);

  return (
    <div style={{ width: A4_W * scale, minHeight: A4_H * scale, display: "inline-block", maxWidth: "100%" }}>
      <div
        ref={ref}
        id="letterhead-page"
        style={{
          width: A4_W,
          minHeight: A4_H,
          boxSizing: "border-box",
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          background: "#ffffff",
          color: "#0f172a",
          fontFamily: "Inter, system-ui, sans-serif",
          fontSize: 12,
          position: "relative",
          boxShadow: "0 10px 40px rgba(0,0,0,0.08)",
        }}
      >
        {doc.template === "modern" && <ModernTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "classic" && <ClassicTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "minimal" && <MinimalTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "bold" && <BoldTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "delivery_simple" && doc.doc_type === "delivery_note" && (
          <DeliverySimpleTemplate doc={doc} label={label} totals={totals} fmt={fmt} />
        )}
        {doc.template === "delivery_simple" && doc.doc_type !== "delivery_note" && (
          <ModernTemplate doc={doc} label={label} totals={totals} fmt={fmt} />
        )}
      </div>
    </div>
  );
});

type TplProps = {
  doc: BusinessDoc;
  label: string;
  totals: ReturnType<typeof calcTotals>;
  fmt: (n: number) => string;
};

function Header({ doc }: { doc: BusinessDoc }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      {doc.logo_url ? (
        <img src={doc.logo_url} alt="" style={{ maxHeight: 56, maxWidth: 160, objectFit: "contain" }} />
      ) : null}
      <div>
        <div style={{ fontWeight: 700, fontSize: 18 }}>{doc.from_party.name || "Your Company"}</div>
        <div style={{ fontSize: 11, color: "#64748b", whiteSpace: "pre-line" }}>
          {[doc.from_party.address, doc.from_party.website].filter(Boolean).join("\n")}
        </div>
        <SellerPin doc={doc} />
      </div>
    </div>
  );
}

function Meta({ doc, label, color }: { doc: BusinessDoc; label: string; color: string }) {
  return (
    <div style={{ textAlign: "right" }}>
      <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: 1, color }}>{label}</div>
      <div style={{ fontSize: 11, color: "#475569", marginTop: 6 }}>
        <div><b>No.</b> {doc.doc_number}</div>
        <DateLines doc={doc} />
      </div>
    </div>
  );
}

function SellerPin({ doc, color = "#64748b" }: { doc: BusinessDoc; color?: string }) {
  const pin = doc.from_party.kra_pin?.trim();
  if (!pin) return null;
  return <div style={{ fontSize: 11, color, fontWeight: 600 }}>KRA PIN: {pin}</div>;
}

function DateLines({ doc }: { doc: BusinessDoc }) {
  const dueLabel =
    doc.doc_type === "quotation"
      ? "Valid until:"
      : doc.doc_type === "invoice" || doc.doc_type === "proforma"
        ? "Due:"
        : null;
  return (
    <>
      {doc.issue_date && <div><b>Date:</b> {formatDocDate(doc.issue_date, doc)}</div>}
      {doc.due_date && dueLabel && <div><b>{dueLabel}</b> {formatDocDate(doc.due_date, doc)}</div>}
    </>
  );
}

function ItemsTable({ doc, fmt, color }: { doc: BusinessDoc; fmt: (n: number) => string; color: string }) {
  const showQty = doc.doc_type !== "receipt";
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginTop: 16 }}>
      <thead>
        <tr style={{ background: color, color: "#fff" }}>
          <th style={th}>#</th>
          <th style={{ ...th, textAlign: "left" }}>Description</th>
          {showQty && <th style={th}>Qty</th>}
          {showQty && <th style={th}>Price</th>}
          <th style={{ ...th, textAlign: "right" }}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {doc.items.map((it, i) => (
          <tr key={it.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
            <td style={td}>{String(i + 1).padStart(2, "0")}</td>
            <td style={{ ...td, textAlign: "left" }}>{it.description}</td>
            {showQty && <td style={td}>{it.quantity}</td>}
            {showQty && <td style={td}>{fmt(it.price)}</td>}
            <td style={{ ...td, textAlign: "right", fontWeight: 600 }}>{fmt(it.quantity * it.price)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Totals({ doc, totals, fmt, color }: TplProps & { color: string }) {
  if (doc.doc_type === "delivery_note") return null;
  return (
    <div style={{ marginTop: 16, marginLeft: "auto", width: 280, fontSize: 12 }}>
      <Row label="Subtotal" value={fmt(totals.subtotal)} />
      {totals.discount > 0 && <Row label="Discount" value={`- ${fmt(totals.discount)}`} />}
      {doc.tax_rate > 0 && <Row label={taxLabel(doc)} value={fmt(totals.tax)} />}
      <div style={{ background: color, color: "#fff", padding: "10px 12px", borderRadius: 6, marginTop: 6, display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
        <span>{doc.doc_type === "receipt" ? "Amount Paid" : "Total"}</span>
        <span>{fmt(totals.total)}</span>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: "1px dashed #e2e8f0" }}>
      <span style={{ color: "#64748b" }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
}

function BillTo({ doc }: { doc: BusinessDoc }) {
  const heading = doc.doc_type === "delivery_note" ? "Deliver To" : doc.doc_type === "quotation" ? "Prepared For" : "Bill To";
  return (
    <div>
      <div style={{ fontSize: 10, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>{heading}</div>
      <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{doc.to_party.name || "Recipient name"}</div>
      <div style={{ fontSize: 11, color: "#64748b", whiteSpace: "pre-line" }}>{doc.to_party.address}</div>
      {doc.to_party.email && <div style={{ fontSize: 11, color: "#64748b" }}>{doc.to_party.email}</div>}
      {doc.to_party.phone && <div style={{ fontSize: 11, color: "#64748b" }}>{doc.to_party.phone}</div>}
      {doc.to_party.kra_pin?.trim() && (
        <div style={{ fontSize: 11, color: "#64748b" }}>KRA PIN: {doc.to_party.kra_pin.trim()}</div>
      )}
    </div>
  );
}

function Footer({ doc }: { doc: BusinessDoc }) {
  const [qrData, setQrData] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const text = doc.qr_text?.trim();
    if (doc.show_qr && text) {
      makeQrDataUrl(text, 112).then((dataUrl) => {
        if (!cancelled) setQrData(dataUrl);
      });
    } else {
      setQrData(null);
    }
    return () => {
      cancelled = true;
    };
  }, [doc.show_qr, doc.qr_text]);

  const showStamp = doc.show_company_stamp && doc.company_stamp_data;
  const showSignature = doc.signature_name || doc.signature_data || showStamp;
  const showAssets = showSignature || qrData;
  const payment =
    asksForPayment(doc.doc_type) ? paymentLines(doc) : [];

  return (
    <div style={{ marginTop: 28, fontSize: 10.5, color: "#475569" }}>
      {payment.length > 0 && (
        <div
          style={{
            marginBottom: 12,
            padding: "8px 12px",
            border: `1px solid ${doc.primary_color}`,
            borderRadius: 6,
            color: "#0f172a",
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 2 }}>How to pay</div>
          {payment.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      )}
      {doc.notes && (<div><b>Notes:</b> {doc.notes}</div>)}
      {doc.terms && (<div style={{ marginTop: 4 }}><b>Terms:</b> {doc.terms}</div>)}
      {showAssets && (
        <div style={{ marginTop: 30, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24 }}>
          <div>
            {qrData && (
              <div style={{ textAlign: "center", color: "#64748b", fontSize: 9 }}>
                <img src={qrData} alt="QR code" style={{ width: 76, height: 76, display: "block" }} />
                <div style={{ marginTop: 2 }}>Scan for details</div>
              </div>
            )}
          </div>
          <div style={{ textAlign: "right", minWidth: 220 }}>
            {showStamp && (
              <img
                src={doc.company_stamp_data ?? ""}
                alt="company stamp"
                style={{ maxHeight: 72, maxWidth: 150, objectFit: "contain", display: "inline-block", marginRight: 8 }}
              />
            )}
            {doc.signature_data && (
              <img src={doc.signature_data} alt="signature" style={{ height: 44, maxWidth: 200, objectFit: "contain", objectPosition: "right bottom", display: "inline-block" }} />
            )}
            {(doc.signature_name || doc.signature_title || doc.signature_data) && (
              <div style={{ borderTop: "1px solid #94a3b8", display: "inline-block", paddingTop: 4, marginTop: 4, minWidth: 180 }}>
                <div style={{ fontWeight: 700 }}>{doc.signature_name}</div>
                <div style={{ color: "#64748b" }}>{doc.signature_title}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const th: React.CSSProperties = { padding: "10px 8px", fontSize: 10.5, textAlign: "center", textTransform: "uppercase", letterSpacing: 0.5 };
const td: React.CSSProperties = { padding: "10px 8px", textAlign: "center" };

/* ----------- Templates ----------- */

function ModernTemplate({ doc, label, totals, fmt }: TplProps) {
  return (
    <div style={{ padding: 48 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <Header doc={doc} />
        <Meta doc={doc} label={label} color={doc.primary_color} />
      </div>
      <div style={{ marginTop: 28 }}>
        <BillTo doc={doc} />
      </div>
      <ItemsTable doc={doc} fmt={fmt} color={doc.primary_color} />
      <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={doc.primary_color} />
      <Footer doc={doc} />
    </div>
  );
}

function ClassicTemplate({ doc, label, totals, fmt }: TplProps) {
  return (
    <div style={{ padding: 48 }}>
      <div style={{ textAlign: "center", borderBottom: `3px double ${doc.primary_color}`, paddingBottom: 16 }}>
        {doc.logo_url && <img src={doc.logo_url} alt="" style={{ maxHeight: 64, maxWidth: 200, objectFit: "contain" }} />}
        <div style={{ fontWeight: 700, fontSize: 22, marginTop: 8 }}>{doc.from_party.name || "Your Company"}</div>
        <div style={{ fontSize: 11, color: "#64748b" }}>{doc.from_party.address}</div>
        <SellerPin doc={doc} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 24 }}>
        <BillTo doc={doc} />
        <Meta doc={doc} label={label} color={doc.primary_color} />
      </div>
      <ItemsTable doc={doc} fmt={fmt} color={doc.primary_color} />
      <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={doc.primary_color} />
      <Footer doc={doc} />
    </div>
  );
}

function MinimalTemplate({ doc, label, totals, fmt }: TplProps) {
  return (
    <div style={{ padding: 56 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ fontSize: 28, fontWeight: 300, letterSpacing: 4, color: doc.primary_color }}>{label}</div>
        <div style={{ fontSize: 11, color: "#64748b", textAlign: "right" }}>
          <div>{doc.from_party.name}</div>
          <div>{doc.from_party.email}</div>
          {doc.from_party.website && <div>{doc.from_party.website}</div>}
          <SellerPin doc={doc} />
        </div>
      </div>
      <div style={{ borderTop: `1px solid ${doc.primary_color}`, marginTop: 8 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginTop: 28 }}>
        <BillTo doc={doc} />
        <div style={{ fontSize: 11, color: "#475569" }}>
          <div><b>No.</b> {doc.doc_number}</div>
          <DateLines doc={doc} />
        </div>
      </div>
      <ItemsTable doc={doc} fmt={fmt} color="#0f172a" />
      <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={doc.primary_color} />
      <Footer doc={doc} />
    </div>
  );
}


function DeliverySimpleTemplate({ doc, label }: TplProps) {
  const color = doc.primary_color || "#4f46a5";
  const addressLines = [
    doc.to_party.name || "NAME",
    doc.to_party.address || "FULL ADDRESS\nCITY, STATE\nZIP/POSTAL CODE/COUNTRY",
  ].filter(Boolean).join("\n");
  const companyAddress = doc.from_party.address || "ADDRESS\nCITY/STATE/PROVINCE\nZIP/POSTAL CODE/COUNTRY";

  return (
    <div style={{ padding: "48px 64px 38px", color: "#1f2937", fontSize: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {doc.logo_url ? (
            <img src={doc.logo_url} alt="" style={{ width: 52, height: 52, objectFit: "contain" }} />
          ) : (
            <div style={{ width: 48, height: 48, border: `5px solid ${color}`, display: "grid", placeItems: "center" }}>
              <div style={{ width: 27, height: 27, border: `4px solid ${color}`, display: "grid", placeItems: "center" }}>
                <div style={{ width: 10, height: 10, border: `3px solid ${color}` }} />
              </div>
            </div>
          )}
          <div style={{ color, fontSize: 18, fontWeight: 700, lineHeight: 1.1 }}>
            <div>Logo</div>
            <div>Name</div>
          </div>
        </div>
        <div style={{ color, fontSize: 22, fontWeight: 800, marginTop: 34 }}>{label}</div>
      </div>

      <div style={{ marginTop: 26, color, fontWeight: 800 }}>Delivery Address</div>
      <div style={{ marginTop: 18, whiteSpace: "pre-line", lineHeight: 1.18, fontWeight: 700 }}>
        {addressLines}
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 44, tableLayout: "fixed" }}>
        <tbody>
          <tr>
            <DeliveryMetaCell label="DATE" />
            <DeliveryMetaCell value={doc.issue_date ? formatDocDate(doc.issue_date, doc) : ""} />
            <DeliveryMetaCell label="ORDER #" />
            <DeliveryMetaCell value={doc.doc_number} />
          </tr>
          <tr>
            <DeliveryMetaCell label="SHIPPING DATE" />
            <DeliveryMetaCell value={doc.due_date ? formatDocDate(doc.due_date, doc) : ""} />
            <DeliveryMetaCell label="SHIPPING TIME" />
            <DeliveryMetaCell value="" />
          </tr>
        </tbody>
      </table>

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 36, tableLayout: "fixed" }}>
        <thead>
          <tr>
            <DeliveryTh width="24%">ITEM CODE</DeliveryTh>
            <DeliveryTh width="58%">ITEM DESCRIPTION</DeliveryTh>
            <DeliveryTh width="18%">TOTAL</DeliveryTh>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.max(6, doc.items.length) }).map((_, i) => {
            const item = doc.items[i];
            return (
              <tr key={item?.id ?? i} style={{ background: i % 2 === 0 ? "#f5f5f5" : "#ffffff" }}>
                <DeliveryTd>{item ? String(i + 1).padStart(3, "0") : ""}</DeliveryTd>
                <DeliveryTd align="left">{item?.description ?? ""}</DeliveryTd>
                <DeliveryTd>{item ? item.quantity : ""}</DeliveryTd>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ marginTop: 34, lineHeight: 1.8, fontSize: 11, fontWeight: 600 }}>
        <div>Thank you for your order!</div>
        <div>Please check all items carefully and notify us of any discrepancy within 24 hours.</div>
      </div>

      <div style={{ marginTop: 16, fontSize: 11 }}>Items Received by:</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.5fr", gap: 54, marginTop: 54, fontSize: 10 }}>
        <SignatureLine label="Signature" />
        <SignatureLine label="Print" />
        <SignatureLine label="Date" />
      </div>

      <Footer doc={doc} />

      <div style={{ marginTop: 42, textAlign: "center", fontSize: 9, lineHeight: 1.15, fontWeight: 700 }}>
        <div>{doc.from_party.name || "COMPANY NAME"}</div>
        <div style={{ whiteSpace: "pre-line", fontWeight: 600 }}>{companyAddress}</div>
      </div>
    </div>
  );
}

function DeliveryMetaCell({ label, value }: { label?: string; value?: string }) {
  return (
    <td style={{ border: "2px solid #9ca3af", height: 30, textAlign: "center", verticalAlign: "middle", fontSize: 11, fontWeight: label ? 800 : 600, color: label ? "#4f46a5" : "#111827" }}>
      {label ?? value}
    </td>
  );
}

function DeliveryTh({ children, width }: { children: React.ReactNode; width: string }) {
  return (
    <th style={{ border: "2px solid #9ca3af", width, height: 34, textAlign: "center", color: "#4f46a5", fontSize: 11, fontWeight: 800 }}>
      {children}
    </th>
  );
}

function DeliveryTd({ children, align = "center" }: { children: React.ReactNode; align?: "left" | "center" }) {
  return (
    <td style={{ borderLeft: "2px solid #9ca3af", borderRight: "2px solid #9ca3af", height: 43, padding: "4px 10px", textAlign: align, verticalAlign: "middle", fontSize: 11 }}>
      {children}
    </td>
  );
}

function SignatureLine({ label }: { label: string }) {
  return (
    <div>
      <div style={{ borderTop: "2px solid #9ca3af", height: 4 }} />
      <div>{label}</div>
    </div>
  );
}

function BoldTemplate({ doc, label, totals, fmt }: TplProps) {
  return (
    <div>
      <div style={{ background: doc.primary_color, color: "#fff", padding: "32px 48px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          {doc.logo_url && <img src={doc.logo_url} alt="" style={{ maxHeight: 48, filter: "brightness(0) invert(1)" }} />}
          <div style={{ fontWeight: 700, fontSize: 18, marginTop: 6 }}>{doc.from_party.name || "Your Company"}</div>
          <div style={{ fontSize: 11, opacity: 0.85 }}>{doc.from_party.email} · {doc.from_party.phone}</div>
          <SellerPin doc={doc} color="inherit" />
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 38, fontWeight: 800, letterSpacing: 1 }}>{label}</div>
          <div style={{ fontSize: 11, opacity: 0.9, marginTop: 6 }}>
            <div>No. {doc.doc_number}</div>
            {doc.issue_date && <div>Date: {formatDocDate(doc.issue_date, doc)}</div>}
          </div>
        </div>
      </div>
      <div style={{ padding: 48 }}>
        <BillTo doc={doc} />
        <ItemsTable doc={doc} fmt={fmt} color={doc.accent_color} />
        <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={doc.accent_color} />
        <Footer doc={doc} />
      </div>
    </div>
  );
}
