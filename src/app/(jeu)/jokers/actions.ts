"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

const ERRORS: Record<string, string> = {
  countdown_own_list_only: "Le compte à rebours se pose sur un candidat de ta liste.",
  joker_not_on_own_list: "Ce joker se joue sur le candidat d'un autre joueur.",
  jeando_target_already_jokered: "Ce candidat porte déjà un joker : choisis-en un autre.",
};

/** Joue un joker (une seule fois par type et par saison). */
export async function playJoker(type: "countdown" | "complicite" | "jeando", selectionId: string, predictedDate?: string) {
  const profile = await getCurrentProfile();
  const season = await getCurrentSeason();
  if (!season) return { error: "Aucune saison en cours." };
  if (!selectionId) return { error: "Choisis un candidat." };
  if (type === "countdown" && !predictedDate) return { error: "Choisis une date." };
  const deadline = type === "complicite" ? season.complicite_deadline : type === "jeando" ? season.jeando_deadline : null;
  if (deadline && new Date(deadline).getTime() < Date.now()) return { error: "La date limite est passée." };
  const supabase = await createClient();
  const { error } = await supabase.from("jokers").insert({
    season_id: season.id,
    user_id: profile.id,
    type,
    target_selection_id: selectionId,
    predicted_date: type === "countdown" ? predictedDate : null,
  });
  if (error) {
    if (error.code === "23505") return { error: "Tu as déjà joué ce joker." };
    const key = Object.keys(ERRORS).find((k) => error.message.includes(k));
    return { error: key ? ERRORS[key] : "Impossible de jouer ce joker." };
  }
  revalidatePath("/", "layout");
  return {};
}
