import "server-only";
import { revalidatePath } from "next/cache";
import { loadScoringInput, type Season } from "./data";
import { computeAchievements } from "./scoring/achievements";
import { computeScores } from "./scoring/engine";
import type { ScoringResult } from "./scoring/types";
import { createClient } from "./supabase/server";

type Loaded = NonNullable<Awaited<ReturnType<typeof loadScoringInput>>>;

/** Enregistre les succès débloqués. Un échec ne remet pas les points en cause : le prochain calcul les rattrape. */
async function saveAchievements(season: Season, loaded: Loaded, result: ScoringResult) {
  const unlocked = computeAchievements(loaded.input, result, { submissions: loaded.submissions, deadline: season.submission_deadline });
  const supabase = await createClient();
  const { error } = await supabase.rpc("write_achievements", {
    p_season_id: season.id,
    p_rows: unlocked.map((a) => ({ user_id: a.userId, code: a.code, unlocked_on: a.date })),
  });
  if (error) console.error("Succès non enregistrés :", error.message);
}

/** Met à jour les succès sans toucher au classement (une liste vient d'être validée ou refusée). Admins seulement. */
export async function refreshAchievements(season: Season) {
  const loaded = await loadScoringInput(season).catch(() => null);
  if (loaded) await saveAchievements(season, loaded, computeScores(loaded.input));
}

/** Recalcule tous les points d'une saison avec son barème et archive le calcul. La base refuse si l'appelant n'est pas admin. */
export async function recalculateSeason(season: Season): Promise<{ error?: string; ok?: string }> {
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
  await saveAchievements(season, loaded, result);
  revalidatePath("/classement");
  revalidatePath("/accueil");
  const warn = result.warnings.length ? ` Attention : ${result.warnings.join(", ")}.` : "";
  return { ok: `Points recalculés pour ${result.rankings.length} joueurs.${warn}` };
}
