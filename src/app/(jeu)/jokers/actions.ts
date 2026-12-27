"use server";

import { revalidatePath } from "next/cache";
import type { JokerType } from "@/lib/carton-types";
import { getCurrentProfile, getOpenSeasons } from "@/lib/data";
import { jokerDeadlines } from "@/lib/calendar";
import { createClient } from "@/lib/supabase/server";

const ERRORS: Record<string, string> = {
  countdown_own_list_only: "Ce joker se pose sur un candidat de ta liste.",
  joker_not_on_own_list: "Ce joker se joue sur le candidat d'un autre joueur.",
  joker_target_dead: "Trop tard, ce candidat est déjà mort.",
  joker_deadline_passed: "La date limite est passée.",
  jeando_not_open: "Le Jeand'O se pose une fois les Complicités closes.",
  jeando_target_already_jokered: "Ce candidat porte une Complicité ou un Crève, salaud.e ! : choisis-en un autre.",
  jeando_list_full: "Ce carton a déjà ses 3 Jeand'O : choisis un autre joueur.",
  complicite_same_candidate: "Tu as déjà une Complicité sur ce candidat.",
  joker_locked: "Trop tard, ce joker ne peut plus être modifié.",
  joker_bad_date: "Choisis une date à venir, pendant la saison.",
  complicite_limit: "Tu as déjà joué toutes tes Complicités.",
};

/** Joue un joker, modifiable jusqu'à son échéance : la base vérifie le nombre, la cible et les dates. */
export async function playJoker(type: JokerType, selectionId: string, predictedDate?: string) {
  const profile = await getCurrentProfile();
  if (!selectionId) return { error: "Choisis un candidat." };
  if (type === "countdown" && !predictedDate) return { error: "Choisis une date." };
  const supabase = await createClient();
  // Le joker se joue dans la saison du candidat visé (en cours ou à venir)
  const { data: target } = await supabase.from("selections").select("season_id").eq("id", selectionId).maybeSingle();
  const season = (await getOpenSeasons()).find((s) => s.id === target?.season_id);
  if (!season) return { error: "Aucune saison en cours." };
  const deadline = jokerDeadlines(season)[type];
  if (deadline && new Date(deadline).getTime() < Date.now()) return { error: ERRORS.joker_deadline_passed };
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

/** Modifie un joker déjà posé : la base vérifie l'échéance, la cible et que le pari n'est pas déjà joué. */
export async function changeJoker(jokerId: string, type: JokerType, selectionId: string, predictedDate?: string) {
  await getCurrentProfile();
  if (!selectionId) return { error: "Choisis un candidat." };
  if (type === "countdown" && !predictedDate) return { error: "Choisis une date." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_joker", {
    p_joker: jokerId,
    p_selection: selectionId,
    p_date: type === "countdown" ? predictedDate : null,
  });
  if (error) {
    const key = Object.keys(ERRORS).find((k) => error.message.includes(k));
    return { error: key ? ERRORS[key] : "Impossible de modifier ce joker." };
  }
  revalidatePath("/", "layout");
  return {};
}
