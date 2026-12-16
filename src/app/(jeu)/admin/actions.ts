"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { computeScores } from "@/lib/scoring/engine";
import { getCurrentProfile, getCurrentSeason, loadScoringInput } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string } | undefined;

async function requireAdmin() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") throw new Error("admin_only");
  return profile;
}

/** Nombre décimal à la française (« 1,5 ») ; vide = null. */
const decimal = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v.replace(",", "."))))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0), "Valeur invalide");

/** Comme decimal, mais un malus peut être négatif (Zombie, Clitis Wood, Crève salaud.e). */
const signed = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v.replace(",", ".").replace("−", "-"))))
  .refine((v) => v === null || Number.isFinite(v), "Valeur invalide");
const count = z.coerce.number().int().min(1, "Il faut au moins 1");

const settingsSchema = z.object({
  rule_set_id: z.uuid(),
  base_points: decimal,
  combine_mode: z.enum(["multiply", "add"]),
  selection_cap: decimal,
  countdown_points: decimal,
  countdown_adds_to_death: z.enum(["true", "false"]),
  creve_bonus: signed,
  creve_malus: signed,
  complicite_per_player: count,
  jeando_max_per_list: count,
  cheh_threshold: decimal,
  cheh_base: z.enum(["players", "voters"]),
  cheh_bonus_includes_holder: z.enum(["true", "false"]),
});

/** Enregistre le barème brouillon. Les valeurs vides restent « à définir ». */
export async function saveRuleSet(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = settingsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const s = parsed.data;
  if (s.base_points === null || s.countdown_points === null || s.cheh_threshold === null || s.creve_bonus === null || s.creve_malus === null) {
    return { error: "Base, jokers et seuil Cheh sont obligatoires." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("rule_sets")
    .update({
      base_points: s.base_points,
      combine_mode: s.combine_mode,
      selection_cap: s.selection_cap,
      countdown_points: s.countdown_points,
      countdown_adds_to_death: s.countdown_adds_to_death === "true",
      creve_bonus: s.creve_bonus,
      creve_malus: s.creve_malus,
      complicite_per_player: s.complicite_per_player,
      jeando_max_per_list: s.jeando_max_per_list,
      cheh_threshold: s.cheh_threshold,
      cheh_base: s.cheh_base,
      cheh_bonus_includes_holder: s.cheh_bonus_includes_holder === "true",
    })
    .eq("id", s.rule_set_id);
  if (error) return { error: error.message.includes("rule_set_locked") ? "Ce barème est verrouillé." : error.message };

  const updates: PromiseLike<{ error: unknown }>[] = [];
  for (const [key, raw] of form.entries()) {
    const [table, id] = key.split(":");
    if (!id || typeof raw !== "string") continue;
    const value = (table === "criterion" || table === "special" ? signed : decimal).safeParse(raw);
    if (!value.success) return { error: `Valeur invalide : ${raw}` };
    if (table === "bracket") updates.push(supabase.from("age_brackets").update({ multiplier: value.data }).eq("id", id));
    if (table === "modifier") updates.push(supabase.from("modifiers").update({ multiplier: value.data }).eq("id", id));
    if (table === "criterion") {
      if (value.data === null) return { error: "Chaque critère de sélection doit avoir des points." };
      updates.push(supabase.from("selection_criteria").update({ points: value.data }).eq("id", id));
    }
    if (table === "special") {
      if (value.data === null) return { error: "Chaque événement spécial doit avoir des points." };
      updates.push(supabase.from("special_events").update({ points: value.data }).eq("id", id));
    }
  }
  const results = await Promise.all(updates);
  if (results.some((r) => r.error)) return { error: "Une partie du barème n'a pas pu être enregistrée." };

  revalidatePath("/admin/bareme");
  revalidatePath("/regles");
  return { ok: "Barème enregistré." };
}

/** Active le barème : il devient non modifiable. */
export async function activateRuleSet(form: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(form.get("rule_set_id"));
  const supabase = await createClient();
  await supabase.rpc("activate_rule_set", { p_rule_set_id: id });
  revalidatePath("/admin/bareme");
}

/** Crée une nouvelle version brouillon à partir du barème actif. */
export async function newRuleSetVersion(form: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(form.get("rule_set_id"));
  const supabase = await createClient();
  const { data } = await supabase.rpc("copy_rule_set", { p_rule_set_id: id });
  if (data) {
    const { data: rs } = await supabase.from("rule_sets").select("season_id").eq("id", data).single();
    if (rs) await supabase.from("seasons").update({ rule_set_id: data }).eq("id", rs.season_id);
  }
  revalidatePath("/admin/bareme");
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
