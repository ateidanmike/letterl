import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Wand2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LetterheadPreview } from "@/components/letterhead/LetterheadPreview";
import {
  DEFAULT_LETTERHEAD,
  TEMPLATES,
  type Brand,
  type Letterhead,
  type TemplateId,
} from "@/lib/letterhead/types";
import { DEFAULT_COLORS } from "@/lib/letterhead/brand-colors";
import { extractPalette } from "@/lib/letterhead/color-extract";
import { skipOnboarding, uploadLogo } from "@/lib/brand-setup";

export const Route = createFileRoute("/_authenticated/onboarding")({
  component: Onboarding,
  head: () => ({ meta: [{ title: "Set up your brand - Zuridoc" }] }),
});

type Step = 0 | 1 | 2;
const STEPS = ["Logo", "Details", "Look"] as const;

type Form = {
  company_name: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  logo_path: string | null;
  primary_color: string;
  accent_color: string;
};

const SAMPLE: Letterhead = {
  ...DEFAULT_LETTERHEAD,
  recipient: "Jane Wanjiru\nProcurement Manager\nAcme Supplies Ltd",
  subject: "Partnership proposal",
  body: "<p>Dear Jane,</p><p>Thank you for meeting with us last week. As discussed, we are pleased to share our proposal for supplying your Nairobi and Mombasa branches.</p><p>We look forward to working with you.</p>",
  signature_name: "Your name",
  signature_title: "Managing Director",
};

const SWATCHES = [
  "#0067ec",
  "#011b43",
  "#16a34a",
  "#dc2626",
  "#ea580c",
  "#7c3aed",
  "#0f766e",
  "#0f172a",
];

function Onboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<Form>({
    company_name: "",
    email: user?.email ?? "",
    phone: "",
    website: "",
    address: "",
    logo_path: null,
    ...DEFAULT_COLORS,
  });
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const [template, setTemplate] = useState<TemplateId>("classic");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [previewScale, setPreviewScale] = useState(0.5);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewShellRef = useRef<HTMLDivElement>(null);

  // Start from the brand they already have, if they come back to change it.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("brands")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (data) {
        setForm({
          company_name: data.company_name ?? "",
          email: data.email ?? "",
          phone: data.phone ?? "",
          website: data.website ?? "",
          address: data.address ?? "",
          logo_path: data.logo_path,
          primary_color: data.primary_color,
          accent_color: data.accent_color,
        });
        if (data.logo_path) {
          const { data: signed } = await supabase.storage
            .from("logos")
            .createSignedUrl(data.logo_path, 3600);
          if (!cancelled) setLogoUrl(signed?.signedUrl ?? null);
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const shell = previewShellRef.current;
    if (!shell) return;
    // Leave room for the border and offset shadow around the page.
    const update = () => setPreviewScale(Math.min(0.75, (shell.clientWidth - 12) / 794));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [loading]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const handleFile = async (file: File | undefined) => {
    if (!file || !user) return;
    if (!file.type.startsWith("image/"))
      return toast.error("Choose an image file (PNG, JPG or SVG).");
    if (file.size > 5 * 1024 * 1024)
      return toast.error("That image is over 5 MB. Try a smaller one.");
    setUploading(true);
    try {
      const { path, url, palette: colors } = await uploadLogo(user.id, file);
      setForm((f) => ({
        ...f,
        logo_path: path,
        ...(colors ? { primary_color: colors.primary, accent_color: colors.accent } : {}),
      }));
      setLogoUrl(url);
      if (colors) setPalette([colors.primary, colors.accent]);
      toast.success(colors ? "Logo added. We picked your colours from it." : "Logo added.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const recolor = async () => {
    if (!logoUrl) return;
    const colors = await extractPalette(logoUrl);
    if (!colors) return toast.error("Couldn't read colours from this logo.");
    setForm((f) => ({ ...f, primary_color: colors.primary, accent_color: colors.accent }));
    setPalette([colors.primary, colors.accent]);
  };

  const skip = () => {
    if (user) skipOnboarding(user.id);
    navigate({ to: "/dashboard" });
  };

  const finish = async (createLetter: boolean) => {
    if (!user) return;
    if (!form.company_name.trim()) {
      setStep(1);
      return toast.error("Add your company name first.");
    }
    setSaving(true);
    const { error } = await supabase
      .from("brands")
      .upsert(
        { user_id: user.id, ...form, company_name: form.company_name.trim() },
        { onConflict: "user_id" },
      );
    if (error) {
      setSaving(false);
      return toast.error(error.message);
    }
    if (!createLetter) {
      setSaving(false);
      toast.success("Brand saved");
      navigate({ to: "/dashboard" });
      return;
    }
    const { data, error: letterError } = await supabase
      .from("letterheads")
      .insert({
        user_id: user.id,
        title: "My first letter",
        template,
        primary_color: form.primary_color,
        accent_color: form.accent_color,
      })
      .select("id")
      .single();
    setSaving(false);
    if (letterError) {
      toast.error(letterError.message);
      navigate({ to: "/dashboard" });
      return;
    }
    toast.success("Brand saved. Here's your first letter.");
    navigate({ to: "/editor", search: { id: data.id } });
  };

  const next = () => {
    if (step === 1 && !form.company_name.trim())
      return toast.error("Add your company name to continue.");
    setStep((s) => Math.min(2, s + 1) as Step);
  };

  const brand: Brand = {
    company_name: form.company_name || "Your Company",
    phone: form.phone,
    email: form.email,
    website: form.website,
    address: form.address,
    logo_url: logoUrl,
    primary_color: form.primary_color,
    accent_color: form.accent_color,
  };
  const letter: Letterhead = {
    ...SAMPLE,
    template,
    primary_color: form.primary_color,
    accent_color: form.accent_color,
  };

  if (loading) return <p className="p-10 text-muted-foreground">Loading…</p>;

  return (
    <div className="ambient-bg min-h-screen">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Step {step + 1} of {STEPS.length}
            </p>
            <button
              type="button"
              onClick={skip}
              className="text-sm font-semibold underline underline-offset-4"
            >
              Skip for now
            </button>
          </div>
          <ol className="mt-3 grid grid-cols-3 gap-2" aria-label="Progress">
            {STEPS.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() =>
                    i <= step || form.company_name.trim() ? setStep(i as Step) : undefined
                  }
                  className="w-full text-left"
                  aria-current={i === step ? "step" : undefined}
                >
                  <span
                    className={`block h-2 border-2 border-[var(--nb-ink)] ${i <= step ? "bg-primary" : "bg-card"}`}
                  />
                  <span
                    className={`mt-1 block text-xs font-bold ${i === step ? "" : "text-muted-foreground"}`}
                  >
                    {label}
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <div className="glass mt-6 p-5 sm:p-7">
            {step === 0 && (
              <section aria-labelledby="ob-logo">
                <h1 id="ob-logo" className="text-3xl leading-tight sm:text-4xl">
                  Let's set up your brand
                </h1>
                <p className="mt-2 text-muted-foreground">
                  Add your logo once and every letter you make carries it. We'll match your letter
                  colours to it.
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    void handleFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`mt-6 flex min-h-48 w-full flex-col items-center justify-center gap-3 border-2 border-dashed p-6 text-center transition-colors ${
                    dragging
                      ? "border-primary bg-primary/5"
                      : "border-[var(--nb-ink)] bg-card hover:bg-muted/40"
                  }`}
                >
                  {uploading ? (
                    <Loader2 className="h-8 w-8 animate-spin" />
                  ) : logoUrl ? (
                    <>
                      <img
                        src={logoUrl}
                        alt="Your logo"
                        className="max-h-28 max-w-full object-contain"
                      />
                      <span className="text-sm font-semibold underline underline-offset-4">
                        Choose a different logo
                      </span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-10 w-10" />
                      <span className="font-bold">Drop your logo here, or click to choose</span>
                      <span className="text-xs text-muted-foreground">
                        PNG, JPG or SVG, up to 5 MB
                      </span>
                    </>
                  )}
                </button>
              </section>
            )}

            {step === 1 && (
              <section aria-labelledby="ob-details" className="space-y-4">
                <div>
                  <h1 id="ob-details" className="text-3xl leading-tight sm:text-4xl">
                    Your company details
                  </h1>
                  <p className="mt-2 text-muted-foreground">
                    These go in the header and footer of your letters.
                  </p>
                </div>
                <div>
                  <Label htmlFor="ob-name">Company name</Label>
                  <Input
                    id="ob-name"
                    autoFocus
                    value={form.company_name}
                    onChange={(e) => set("company_name", e.target.value)}
                    placeholder="e.g. Alpha3 Designs"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="ob-email">Email</Label>
                    <Input
                      id="ob-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="ob-phone">Phone</Label>
                    <Input
                      id="ob-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => set("phone", e.target.value)}
                      placeholder="+254 7…"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="ob-web">Website</Label>
                    <Input
                      id="ob-web"
                      value={form.website}
                      onChange={(e) => set("website", e.target.value)}
                      placeholder="www.example.co.ke"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="ob-address">Address</Label>
                    <Textarea
                      id="ob-address"
                      rows={2}
                      value={form.address}
                      onChange={(e) => set("address", e.target.value)}
                      placeholder="Street, building, city"
                    />
                  </div>
                </div>
              </section>
            )}

            {step === 2 && (
              <section aria-labelledby="ob-look" className="space-y-5">
                <div>
                  <h1 id="ob-look" className="text-3xl leading-tight sm:text-4xl">
                    Pick your look
                  </h1>
                  <p className="mt-2 text-muted-foreground">
                    You can change these on any letter later.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ColorPick
                    label="Main colour"
                    value={form.primary_color}
                    onChange={(v) => set("primary_color", v)}
                    swatches={[...palette, ...SWATCHES]}
                  />
                  <ColorPick
                    label="Second colour"
                    value={form.accent_color}
                    onChange={(v) => set("accent_color", v)}
                    swatches={[...palette, ...SWATCHES]}
                  />
                </div>
                {logoUrl && (
                  <Button variant="ghost" size="sm" onClick={() => void recolor()}>
                    <Wand2 className="mr-2 h-4 w-4" /> Use my logo's colours
                  </Button>
                )}
                <div>
                  <Label>Layout</Label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    {TEMPLATES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTemplate(t.id)}
                        aria-pressed={template === t.id}
                        className={`rounded-md border p-2.5 text-left text-xs transition ${
                          template === t.id
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "hover:border-foreground/30"
                        }`}
                      >
                        <div className="font-semibold">{t.name}</div>
                        <div className="text-muted-foreground">{t.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              {step > 0 ? (
                <Button variant="ghost" onClick={() => setStep((s) => (s - 1) as Step)}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Back
                </Button>
              ) : (
                <span />
              )}
              {step < 2 ? (
                <Button onClick={next} disabled={uploading}>
                  {step === 0 && !logoUrl ? "Continue without a logo" : "Continue"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row sm:flex-wrap sm:justify-end">
                  <Button variant="outline" onClick={() => void finish(false)} disabled={saving}>
                    Save and go to dashboard
                  </Button>
                  <Button onClick={() => void finish(true)} disabled={saving}>
                    {saving ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="mr-2 h-4 w-4" />
                    )}
                    Write my first letter
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live preview */}
        <div className="min-w-0">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Live preview
          </p>
          <div ref={previewShellRef} className="w-full overflow-hidden">
            <div
              className="pointer-events-none mx-auto w-fit border-2 border-[var(--nb-ink)] shadow-[6px_6px_0_0_var(--nb-ink)]"
              style={{ maxHeight: 1123 * previewScale * 0.62, overflow: "hidden" }}
              aria-hidden
            >
              <LetterheadPreview brand={brand} letter={letter} scale={previewScale} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ColorPick({
  label,
  value,
  onChange,
  swatches,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  swatches: string[];
}) {
  const unique = Array.from(new Set(swatches.map((c) => c.toLowerCase()))).slice(0, 8);
  return (
    <div>
      <Label>{label}</Label>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="h-10 w-12 cursor-pointer rounded border"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono text-xs"
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {unique.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            aria-label={`${label} ${c}`}
            onClick={() => onChange(c)}
            className={`h-6 w-6 rounded-full border-2 ${value.toLowerCase() === c ? "border-[var(--nb-ink)] ring-2 ring-offset-1" : "border-black/10"}`}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}
