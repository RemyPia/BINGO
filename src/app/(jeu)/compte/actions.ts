"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/data";
import { lockedMessage, pinSchema, type PinResult } from "@/lib/pin";
import { createClient } from "@/lib/supabase/server";

export type CompteState = { error?: string; ok?: string } | undefined;

/** Pseudo, prénom, nom. */
export async function saveIdentity(_: CompteState, form: FormData): Promise<CompteState> {
  const profile = await getCurrentProfile();
  const pseudo = String(form.get("pseudo") ?? "").trim();
  if (pseudo.length < 2 || pseudo.length > 28) return { error: "Le pseudo fait entre 2 et 28 caractères." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      pseudo,
      first_name: String(form.get("first_name") ?? "").trim() || null,
      last_name: String(form.get("last_name") ?? "").trim() || null,
    })
    .eq("id", profile.id);
  if (error) return { error: error.code === "23505" ? "Ce pseudo est déjà pris." : "Enregistrement impossible." };
  revalidatePath("/", "layout");
  return { ok: "Enregistré." };
}

/** Nouveau code à 4 chiffres, en redonnant l'actuel. */
export async function changePin(_: CompteState, form: FormData): Promise<CompteState> {
  const current = pinSchema.safeParse(form.get("current"));
  const next = pinSchema.safeParse(form.get("next"));
  if (!current.success || !next.success) return { error: "Le code fait 4 chiffres." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("change_my_pin", { p_current: current.data, p_new: next.data });
  if (error) return { error: "Enregistrement impossible." };
  const result = data as PinResult;
  if (result.status === "locked") return { error: lockedMessage(result) };
  if (result.status !== "ok") return { error: "Code actuel incorrect." };
  return { ok: "Code changé." };
}

/** Avatar : photo déjà recadrée et convertie en WebP par le navigateur (data URL), ou null pour les initiales. */
export async function saveAvatar(dataUrl: string | null) {
  const profile = await getCurrentProfile();
  if (dataUrl && (!dataUrl.startsWith("data:image/webp;base64,") || dataUrl.length > 120_000)) return { error: "Image non valide." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ avatar_path: dataUrl }).eq("id", profile.id);
  if (error) return { error: "Enregistrement impossible." };
  revalidatePath("/", "layout");
  return {};
}

/** Suppression du compte (fonction de la base delete_my_account). */
export async function deleteAccount() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: "Suppression impossible pour le moment : demande à un admin." };
  await supabase.auth.signOut();
  redirect("/connexion");
}
