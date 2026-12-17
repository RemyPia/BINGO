"use server";

import { revalidatePath } from "next/cache";
import { computeScores } from "@/lib/scoring/engine";
import { getCurrentProfile, getCurrentSeason, loadScoringInput } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string } | undefined;

async function requireAdmin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  return profile;
}

/** Recalcule tous les points de la saison avec le barème courant et archive le calcul. */
export async function recalculate(): Promise<ActionState> {
  await requireAdmin();
  const season = await getCurrentSeason();
  if (!season) return { error: "Aucune saison en cours." };
  const loaded = await loadScoringInput(season).catch(() => null);
  if (!loaded) return { error: "Barème ou décès illisibles." };

  const result = computeScores(loaded.input);
  const supabase = await createClient();
  const { error } = await supabase.rpc("write_score_run", {
    p_season_id: season.id,
    p_rule_set_id: loaded.ruleSetId,
    p_trigger: "manual",
    p_scores: result.scores.map((s) => ({
      user_id: s.userId,
      selection_id: s.selectionId ?? "",
      event_id: s.eventId ?? "",
      kind: s.kind,
      base: s.base,
      multiplier: s.multiplier,
      points: s.points,
      detail: s.detail,
    })),
    p_rankings: result.rankings.map((r) => ({
      user_id: r.userId,
      rank: r.rank,
      total_points: r.totalPoints,
      death_points: r.deathPoints,
      deaths_count: r.deathsCount,
    })),
    p_warnings: result.warnings,
  });
  if (error) return { error: "Le calcul n'a pas pu être enregistré." };
  revalidatePath("/classement");
  revalidatePath("/accueil");
  const warn = result.warnings.length ? ` Attention : ${result.warnings.join(", ")}.` : "";
  return { ok: `Points recalculés pour ${result.rankings.length} joueurs.${warn}` };
}
