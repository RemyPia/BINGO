"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, getOpenSeasons } from "@/lib/data";
import { recalculateSeason } from "@/lib/recalculate";
import { createClient } from "@/lib/supabase/server";

export type AnonymeState = { error?: string; ok?: string } | undefined;

async function admin(seasonId: string) {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  const season = (await getOpenSeasons()).find((s) => s.id === seasonId);
  if (!season) throw new Error("no_season");
  return { profile, season, supabase: await createClient() };
}

/** Anonyme mais pourtant : un homonyme anonyme d'un candidat est mort, coupure de presse à l'appui. Une fois par liste. */
export async function grantAnonyme(_: AnonymeState, form: FormData): Promise<AnonymeState> {
  const seasonId = String(form.get("season_id") ?? "");
  const selectionId = String(form.get("selection_id") ?? "");
  const date = String(form.get("date") ?? "");
  const proof = String(form.get("proof") ?? "").trim();
  if (!selectionId) return { error: "Choisis le joueur et son candidat." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Indique la date du décès de l'anonyme." };
  if (!proof) return { error: "Colle le lien ou la référence de la coupure de presse." };
  const { profile, season, supabase } = await admin(seasonId);
  const { data: sel } = await supabase.from("selections").select("user_id").eq("id", selectionId).eq("season_id", season.id).maybeSingle();
  if (!sel) return { error: "Candidat introuvable dans cette saison." };
  const { error } = await supabase.from("special_awards").insert({
    season_id: season.id,
    user_id: sel.user_id,
    code: "anonyme",
    awarded_on: date,
    selection_id: selectionId,
    proof,
    decided_by: profile.id,
  });
  if (error) return { error: error.code === "23505" ? "Ce joueur a déjà son Anonyme mais pourtant." : "Enregistrement impossible." };
  const r = await recalculateSeason(season);
  revalidatePath("/admin/anonyme");
  return r.error ? { error: `Accordé, mais le classement n'a pas été recalculé : ${r.error}` } : { ok: "Accordé : +5 points." };
}

export async function revokeAnonyme(seasonId: string, userId: string) {
  const { season, supabase } = await admin(seasonId);
  await supabase.from("special_awards").delete().eq("season_id", season.id).eq("user_id", userId).eq("code", "anonyme");
  await recalculateSeason(season);
  revalidatePath("/admin/anonyme");
}
