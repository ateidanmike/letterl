import { supabase } from "@/integrations/supabase/client";
import { extractPalette } from "@/lib/letterhead/color-extract";

/** Upload a logo to the user's folder; returns its storage path and a viewable URL. */
export async function uploadLogo(userId: string, file: File) {
  const ext = (file.name.split(".").pop() || "png").toLowerCase();
  const path = `${userId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("logos").upload(path, file, { upsert: true });
  if (error) throw new Error(error.message);
  const { data: signed } = await supabase.storage.from("logos").createSignedUrl(path, 3600);
  const url = signed?.signedUrl ?? null;
  const palette = url ? await extractPalette(url) : null;
  return { path, url, palette };
}

const skipKey = (userId: string) => `zuridoc:onboarding-skipped:${userId}`;

/** True once the user chose "skip for now"; they are not sent to onboarding again. */
export function onboardingSkipped(userId: string) {
  try {
    return window.localStorage.getItem(skipKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function skipOnboarding(userId: string) {
  try {
    window.localStorage.setItem(skipKey(userId), "1");
  } catch {
    // Private mode: they may be asked again next time, which is harmless.
  }
}
