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
        {doc.template === "sidebar" && <SidebarTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "label_band" && <LabelBandTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "mono" && <MonoTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "vertical" && <VerticalTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
        {doc.template === "geometric" && <GeometricTemplate doc={doc} label={label} totals={totals} fmt={fmt} />}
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
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "flex-end", gap: 16 }}>
            {showStamp && (
              <img
                src={doc.company_stamp_data ?? ""}
                alt="company stamp"
                style={{ maxHeight: 72, maxWidth: 150, objectFit: "contain", display: "block" }}
              />
            )}
            {(doc.signature_name || doc.signature_title || doc.signature_data) && (
              // Signature sits centred just above its line, with the name and title centred below.
              <div style={{ width: 220, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
                {doc.signature_data && (
                  <img
                    src={doc.signature_data}
                    alt="signature"
                    style={{ height: 48, maxWidth: 200, objectFit: "contain", objectPosition: "center bottom", display: "block", marginBottom: 2 }}
                  />
                )}
                <div style={{ borderTop: "1px solid #94a3b8", width: "100%", paddingTop: 4 }}>
                  <div style={{ fontWeight: 700 }}>{doc.signature_name}</div>
                  <div style={{ color: "#64748b" }}>{doc.signature_title}</div>
                </div>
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

/* ----------- Design templates ----------- */

function contactLines(doc: BusinessDoc) {
  const p = doc.from_party;
  return [p.phone, p.email, p.website].filter((v): v is string => Boolean(v?.trim()));
}

function Logo({ doc, height = 52, invert = false }: { doc: BusinessDoc; height?: number; invert?: boolean }) {
  if (!doc.logo_url) return null;
  return (
    <img
      src={doc.logo_url}
      alt=""
      style={{ maxHeight: height, maxWidth: 150, objectFit: "contain", display: "block", filter: invert ? "brightness(0) invert(1)" : undefined }}
    />
  );
}

function SidebarTemplate({ doc, label, totals, fmt }: TplProps) {
  const p = doc.primary_color;
  return (
    <div style={{ display: "flex", minHeight: A4_H }}>
      <div style={{ width: 190, background: p, color: "#fff", padding: "40px 22px", display: "flex", flexDirection: "column", gap: 14 }}>
        {doc.logo_url && (
          <div style={{ background: "#fff", borderRadius: 8, padding: 8, alignSelf: "flex-start" }}>
            <Logo doc={doc} height={48} />
          </div>
        )}
        <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.2 }}>{doc.from_party.name || "Your Company"}</div>
        <div style={{ fontSize: 10, opacity: 0.9, whiteSpace: "pre-line", lineHeight: 1.6 }}>
          {[doc.from_party.address, ...contactLines(doc)].filter(Boolean).join("\n")}
        </div>
        {doc.from_party.kra_pin?.trim() && <div style={{ fontSize: 10, fontWeight: 700 }}>KRA PIN: {doc.from_party.kra_pin.trim()}</div>}
        <svg width={146} height={60} viewBox="0 0 146 60" style={{ marginTop: "auto", opacity: 0.35 }}>
          {Array.from({ length: 24 }, (_, i) => (
            <circle key={i} cx={6 + (i % 8) * 19} cy={8 + Math.floor(i / 8) * 20} r={3} fill="#fff" />
          ))}
        </svg>
      </div>
      <div style={{ flex: 1, padding: "44px 40px" }}>
        <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: 2, color: doc.accent_color }}>{label}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 20 }}>
          <BillTo doc={doc} />
          <div style={{ fontSize: 11, color: "#475569", textAlign: "right" }}>
            <div><b>No.</b> {doc.doc_number}</div>
            <DateLines doc={doc} />
          </div>
        </div>
        <ItemsTable doc={doc} fmt={fmt} color={p} />
        <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={p} />
        <Footer doc={doc} />
      </div>
    </div>
  );
}

function LabelBandTemplate({ doc, label, totals, fmt }: TplProps) {
  const p = doc.primary_color;
  const a = doc.accent_color;
  const heading = doc.doc_type === "quotation" ? "Prepared for" : doc.doc_type === "delivery_note" ? "Deliver to" : "Invoice to";
  return (
    <div style={{ minHeight: A4_H, position: "relative", paddingBottom: 90 }}>
      <svg width={120} height={70} viewBox="0 0 120 70" style={{ position: "absolute", top: 0, left: 0 }}>
        <rect x={0} y={0} width={34} height={34} fill={p} />
        <rect x={34} y={0} width={34} height={34} fill={a} opacity={0.5} />
        <rect x={0} y={34} width={34} height={34} fill={a} opacity={0.25} />
        <polygon points="68,0 102,0 68,34" fill={p} opacity={0.6} />
      </svg>
      <div style={{ padding: "56px 48px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ fontSize: 40, fontWeight: 800, color: a, letterSpacing: 0.5, marginTop: 10 }}>{label}</div>
        <div style={{ textAlign: "right" }}>
          <div style={{ display: "flex", justifyContent: "flex-end" }}><Logo doc={doc} height={44} /></div>
          <div style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>{doc.from_party.name || "Your Company"}</div>
          <SellerPin doc={doc} />
        </div>
      </div>
      <div style={{ padding: "24px 48px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", letterSpacing: 1 }}>{heading}</div>
          <div style={{ background: p, color: "#fff", fontWeight: 700, fontSize: 15, padding: "6px 14px", marginTop: 4, display: "inline-block" }}>
            {doc.to_party.name || "Recipient name"}
          </div>
          <div style={{ fontSize: 11, color: "#64748b", whiteSpace: "pre-line", marginTop: 6 }}>
            {[doc.to_party.address, doc.to_party.phone, doc.to_party.email].filter(Boolean).join("\n")}
          </div>
          {doc.to_party.kra_pin?.trim() && <div style={{ fontSize: 11, color: "#64748b" }}>KRA PIN: {doc.to_party.kra_pin.trim()}</div>}
        </div>
        <div style={{ fontSize: 11, color: "#475569", textAlign: "right" }}>
          <div><b>No.</b> {doc.doc_number}</div>
          <DateLines doc={doc} />
        </div>
      </div>
      <div style={{ padding: "0 48px" }}>
        <ItemsTable doc={doc} fmt={fmt} color={a} />
        <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={p} />
        <Footer doc={doc} />
      </div>
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: a, color: "#fff", padding: "16px 48px", display: "flex", justifyContent: "space-between", fontSize: 10, borderTop: `6px solid ${p}` }}>
        {[...contactLines(doc), doc.from_party.address].filter(Boolean).map((line) => (
          <span key={line} style={{ whiteSpace: "pre-line" }}>{line}</span>
        ))}
      </div>
    </div>
  );
}

function MonoTemplate({ doc, label, totals, fmt }: TplProps) {
  const p = doc.primary_color;
  const a = doc.accent_color;
  return (
    <div style={{ minHeight: A4_H, position: "relative", paddingBottom: 100 }}>
      <div style={{ padding: "0 48px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ background: a, color: "#fff", padding: "28px 18px 16px", minWidth: 110, textAlign: "center" }}>
          {doc.logo_url ? (
            <div style={{ display: "flex", justifyContent: "center" }}><Logo doc={doc} height={40} invert /></div>
          ) : null}
          <div style={{ fontSize: 10, fontWeight: 700, marginTop: 6, textTransform: "uppercase", letterSpacing: 1 }}>
            {doc.from_party.name || "Your Company"}
          </div>
        </div>
        <div style={{ fontSize: 34, fontWeight: 300, letterSpacing: 8, color: a, marginTop: 48 }}>{label}</div>
      </div>
      <div style={{ padding: "28px 48px 0", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <BillTo doc={doc} />
        <div style={{ fontSize: 11, color: "#475569", textAlign: "right" }}>
          <div><b>No.</b> {doc.doc_number}</div>
          <DateLines doc={doc} />
          <SellerPin doc={doc} />
        </div>
      </div>
      <div style={{ padding: "0 48px" }}>
        <ItemsTable doc={doc} fmt={fmt} color={a} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          {doc.doc_type !== "delivery_note" ? (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", letterSpacing: 1 }}>
                {doc.doc_type === "receipt" ? "Amount paid" : "Total due"}
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: p }}>{fmt(totals.total)}</div>
            </div>
          ) : <span />}
          <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={a} />
        </div>
        <Footer doc={doc} />
      </div>
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
        <div style={{ margin: "0 48px", borderTop: "1px solid #cbd5e1", padding: "12px 0", display: "flex", justifyContent: "space-between", fontSize: 10, color: "#475569" }}>
          {[...contactLines(doc), doc.from_party.address].filter(Boolean).map((line) => (
            <span key={line} style={{ whiteSpace: "pre-line" }}>{line}</span>
          ))}
        </div>
        <div style={{ height: 28, background: a }} />
      </div>
    </div>
  );
}

function VerticalTemplate({ doc, label, totals, fmt }: TplProps) {
  const p = doc.primary_color;
  const a = doc.accent_color;
  return (
    <div style={{ minHeight: A4_H, position: "relative" }}>
      <div style={{ background: a, color: "#fff", padding: "26px 48px 26px 130px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {doc.logo_url && (
            <div style={{ background: "#fff", borderRadius: 8, padding: 6 }}>
              <Logo doc={doc} height={40} />
            </div>
          )}
          <div style={{ fontWeight: 800, fontSize: 18 }}>{doc.from_party.name || "Your Company"}</div>
        </div>
        <div style={{ fontSize: 10, textAlign: "right", lineHeight: 1.6, opacity: 0.9, whiteSpace: "pre-line" }}>
          {[...contactLines(doc), doc.from_party.address].filter(Boolean).join("\n")}
        </div>
      </div>
      <div style={{ position: "absolute", top: 0, left: 48, width: 58, height: 330, background: p, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 18, borderBottom: `8px solid ${a}` }}>
        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", color: "#fff", fontSize: 26, fontWeight: 800, letterSpacing: 4, whiteSpace: "nowrap" }}>
          {label}
        </div>
      </div>
      <div style={{ padding: "28px 48px 0 130px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", minHeight: 230 }}>
        <BillTo doc={doc} />
        <div style={{ fontSize: 11, color: "#475569", textAlign: "right" }}>
          <div><b>No.</b> {doc.doc_number}</div>
          <DateLines doc={doc} />
          <SellerPin doc={doc} />
        </div>
      </div>
      <div style={{ padding: "0 48px" }}>
        <ItemsTable doc={doc} fmt={fmt} color={a} />
        <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={p} />
        <Footer doc={doc} />
      </div>
    </div>
  );
}

function GeometricTemplate({ doc, label, totals, fmt }: TplProps) {
  const p = doc.primary_color;
  const a = doc.accent_color;
  const shapes = (y: number, flip: boolean) =>
    Array.from({ length: 12 }, (_, i) => {
      const x = i * 66;
      const fill = [p, a, "#ffffff"][(i + (flip ? 1 : 0)) % 3];
      const op = fill === "#ffffff" ? 0.35 : 1;
      if (i % 3 === 0) return <circle key={i} cx={x + 33} cy={y + 33} r={26} fill={fill} opacity={op} />;
      if (i % 3 === 1) return <polygon key={i} points={`${x + 6},${y + 60} ${x + 33},${y + 6} ${x + 60},${y + 60}`} fill={fill} opacity={op} />;
      return <rect key={i} x={x + 8} y={y + 8} width={50} height={50} rx={flip ? 25 : 0} fill={fill} opacity={op} />;
    });
  return (
    <div style={{ minHeight: A4_H, position: "relative", paddingBottom: 90 }}>
      <div style={{ background: p, position: "relative", overflow: "hidden", padding: "30px 48px", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#fff" }}>
        <svg width={794} height={130} viewBox="0 0 794 130" style={{ position: "absolute", top: 0, left: 300, opacity: 0.55 }}>
          {shapes(0, false)}
          {shapes(66, true)}
        </svg>
        <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12 }}>
          {doc.logo_url && (
            <div style={{ background: "#fff", padding: 6, borderRadius: 6 }}><Logo doc={doc} height={40} /></div>
          )}
          <div style={{ fontWeight: 800, fontSize: 17 }}>{doc.from_party.name || "Your Company"}</div>
        </div>
        <div style={{ position: "relative", fontSize: 34, fontWeight: 800, letterSpacing: 1 }}>{label}</div>
      </div>
      <div style={{ padding: "26px 48px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ fontSize: 11, color: "#475569" }}>
          <div><b>No.</b> {doc.doc_number}</div>
          <DateLines doc={doc} />
          <SellerPin doc={doc} />
        </div>
        <div style={{ textAlign: "right" }}><BillTo doc={doc} /></div>
      </div>
      <div style={{ padding: "0 48px" }}>
        <ItemsTable doc={doc} fmt={fmt} color={a} />
        <Totals doc={doc} label={label} totals={totals} fmt={fmt} color={p} />
        <Footer doc={doc} />
      </div>
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
        <div style={{ padding: "0 48px 10px", display: "flex", justifyContent: "space-between", fontSize: 10, color: "#475569" }}>
          {[...contactLines(doc), doc.from_party.address].filter(Boolean).map((line) => (
            <span key={line} style={{ whiteSpace: "pre-line" }}>{line}</span>
          ))}
        </div>
        <svg width="100%" height={40} viewBox="0 0 794 40" preserveAspectRatio="none" style={{ display: "block" }}>
          <rect width={794} height={40} fill={a} />
          {Array.from({ length: 20 }, (_, i) => (
            <polygon key={i} points={`${i * 40},40 ${i * 40 + 20},${i % 2 ? 8 : 16} ${i * 40 + 40},40`} fill={i % 2 ? p : "#ffffff"} opacity={i % 2 ? 1 : 0.3} />
          ))}
        </svg>
      </div>
    </div>
  );
}
