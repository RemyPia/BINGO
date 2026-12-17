"use server";

import { getCurrentProfile, getCurrentSeason } from "@/lib/data";
import { recalculateSeason } from "@/lib/recalculate";

export type ActionState = { error?: string; ok?: string } | undefined;

/** Recalcule tous les points de la saison en cours. */
export async function recalculate(): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  const season = await getCurrentSeason();
  if (!season) return { error: "Aucune saison en cours." };
  return recalculateSeason(season);
}
