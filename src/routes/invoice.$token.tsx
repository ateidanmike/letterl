import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DocumentPreview } from "@/components/documents/DocumentPreview";
import { exportPdf } from "@/lib/letterhead/pdf-export";
import { normalizeDocument } from "@/lib/documents/normalize";
import type { BusinessDoc } from "@/lib/documents/types";
import {
  parseCredits,
  parseInstalments,
  parsePayments,
  type Credit,
  type Instalment,
  type Payment,
} from "@/lib/documents/invoicing";
import { PaySummary } from "@/components/documents/PaySummary";

export const Route = createFileRoute("/invoice/$token")({
  component: ClientInvoicePage,
  head: () => ({
    meta: [{ title: "Invoice - Zuridoc" }, { name: "robots", content: "noindex, nofollow" }],
  }),
});

type SharedInvoicePayload = {
  error?: "not_found";
  document?: Record<string, unknown>;
  brand?: { company_name?: string | null; logo_path?: string | null } | null;
};

type ViewState =
  | { status: "loading" }
  | { status: "error"; title: string; message: string }
  | {
      status: "ready";
      doc: BusinessDoc & { payments: Payment[]; instalments: Instalment[]; credits: Credit[] };
      company: string;
    };

const PAGE_WIDTH = 794;
const A4_HEIGHT = 1123;

function ClientInvoicePage() {
  const { token } = Route.useParams();
  const [view, setView] = useState<ViewState>({ status: "loading" });
  const [scale, setScale] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("get_shared_invoice", { _token: token });
      if (cancelled) return;
      const payload = (data ?? null) as SharedInvoicePayload | null;
      if (error || !payload) {
        setView({
          status: "error",
          title: "Couldn't load this invoice",
          message: "Check your connection and try opening the link again.",
        });
        return;
      }
      if (payload.error || !payload.document) {
        setView({
          status: "error",
          title: "Invoice not found",
          message: "This link is not valid, or the invoice has been withdrawn.",
        });
        return;
      }
      const logoUrl = payload.brand?.logo_path
        ? supabase.storage.from("logos").getPublicUrl(payload.brand.logo_path).data.publicUrl
        : null;
      const doc = normalizeDocument(payload.document);
      setView({
        status: "ready",
        doc: {
          ...doc,
          logo_url: logoUrl,
          payments: parsePayments(payload.document.payments),
          instalments: parseInstalments(payload.document.instalments),
          credits: parseCredits(payload.document.credits),
        },
        company: payload.brand?.company_name || doc.from_party.name || "",
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || view.status !== "ready") return;
    const update = () => {
      const width = shell.clientWidth;
      // Leave room for the 3px border on each side of the page box.
      if (width) setScale(Math.min(1, (width - 6) / PAGE_WIDTH));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [view.status]);

  const download = async () => {
    if (view.status !== "ready" || !previewRef.current) return;
    setDownloading(true);
    try {
      await exportPdf(previewRef.current, `Invoice ${view.doc.doc_number}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "PDF export failed");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="landing nb-dots flex min-h-screen flex-col bg-[#FFF7E3] text-[#011B43]">
      <header className="border-b-[3px] border-[#011B43] bg-[#FFF7E3]">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Link to="/" className="nb-focus flex items-center" aria-label="Zuridoc home">
            <img src="/logo to use.png" alt="Zuridoc" className="h-14 w-auto object-contain" />
          </Link>
          {view.status === "ready" && (
            <button
              type="button"
              onClick={download}
              disabled={downloading}
              className="nb-btn inline-flex h-11 items-center gap-2 bg-[#0067EC] px-5 text-[15px] font-extrabold text-white"
            >
              <Download className="h-4 w-4" strokeWidth={3} />
              {downloading ? "Preparing…" : "Download PDF"}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        {view.status === "loading" && (
          <p className="landing-hand animate-pulse text-center text-4xl">fetching your invoice…</p>
        )}

        {view.status === "error" && (
          <div className="nb-box-lg mx-auto max-w-md bg-white p-8 text-center">
            <h1 className="text-3xl">{view.title}</h1>
            <p className="mt-3 text-lg font-medium">{view.message}</p>
          </div>
        )}

        {view.status === "ready" && (
          <div className="grid gap-8 lg:grid-cols-[340px_1fr] lg:items-start">
            <PaySummary doc={view.doc} company={view.company} />
            <div ref={shellRef} className="w-full min-w-0 max-w-[794px]">
              <div
                className="w-fit overflow-hidden border-[3px] border-[#011B43] shadow-[8px_8px_0_0_#011B43]"
                style={{ height: Math.ceil(A4_HEIGHT * scale) + 6 }}
              >
                <DocumentPreview ref={previewRef} doc={view.doc} scale={scale} />
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t-[3px] border-[#011B43] px-4 py-5 text-center text-sm font-bold">
        Made with{" "}
        <Link to="/" className="underline decoration-[3px] underline-offset-4">
          Zuridoc
        </Link>
      </footer>
    </div>
  );
}
