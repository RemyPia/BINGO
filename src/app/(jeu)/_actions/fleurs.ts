"use server";

import { getCurrentProfile } from "@/lib/data";
import { isFleur, type FleurCode } from "@/lib/fleurs";
import { createClient } from "@/lib/supabase/server";

/** Fleurs déposées devant une tombe : celles des autres dans leur ordre d'arrivée, et la mienne. null : illisibles. */
export async function lireFleurs(eventId: string): Promise<{ autres: FleurCode[]; mienne: FleurCode | null } | null> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("event_flowers").select("user_id, flower").eq("event_id", eventId).order("placed_at").order("user_id");
  if (error) return null;
  const rows = data as { user_id: string; flower: FleurCode }[];
  return {
    autres: rows.filter((r) => r.user_id !== profile.id).map((r) => r.flower),
    mienne: rows.find((r) => r.user_id === profile.id)?.flower ?? null,
  };
}

/** Dépose ma fleur, ou change celle que j'ai déjà posée (une par joueur et par décès). */
export async function deposerFleur(eventId: string, fleur: string): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!isFleur(fleur)) return { error: "Cette fleur n'existe pas." };
  const supabase = await createClient();
  const { error } = await supabase.from("event_flowers").upsert({ event_id: eventId, user_id: profile.id, flower: fleur }, { onConflict: "event_id,user_id" });
  return error ? { error: "Ta fleur n'a pas été posée. Réessaie." } : {};
}
