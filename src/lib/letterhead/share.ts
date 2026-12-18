import { supabase } from "@/integrations/supabase/client";

/** Public address that share links point at, whichever domain the editor runs on. */
export const SITE_URL = "https://www.zuridoc.com";

function randomToken(len = 24) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, len);
}

export type CreateShareOptions = {
  letterheadId: string;
  userId: string;
  /** The letter's title, shown in the link so the reader knows what it is. */
  title?: string | null;
  expiresAt?: string | null;
  allowDownload: boolean;
};

export async function createShareLink(opts: CreateShareOptions) {
  const token = randomToken(20);
  const { error } = await supabase.from("letterhead_shares").insert({
    token,
    letterhead_id: opts.letterheadId,
    user_id: opts.userId,
    expires_at: opts.expiresAt ?? null,
    allow_download: opts.allowDownload,
  });
  if (error) throw error;
  return shareUrl(token, opts.title);
}

/** "Offer Letter – Jane Wanjiku" -> "offer-letter-jane-wanjiku" */
export function titleSlug(title: string | null | undefined) {
  return (title ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

function siteOrigin() {
  if (typeof window === "undefined") return SITE_URL;
  const host = window.location.hostname;
  // Local development keeps working links; everywhere else uses the real domain.
  return host === "localhost" || host === "127.0.0.1" ? window.location.origin : SITE_URL;
}

/** Link to a shared letter: /share/<title-slug>-<token>, or /share/<token> without a title. */
export function shareUrl(token: string, title?: string | null) {
  const slug = titleSlug(title);
  return `${siteOrigin()}/share/${slug ? `${slug}-${token}` : token}`;
}

/** Tokens never contain "-", so the token is whatever follows the last one. */
export function parseShareToken(param: string) {
  return param.slice(param.lastIndexOf("-") + 1);
}
