import "server-only";
import { redirect } from "next/navigation";
import { getCurrentProfile, getCurrentSeason, getRuleSet } from "@/lib/data";
import type { BracketDef, ModDef } from "./death-form";

/** Contexte des écrans Décès (admin) : saison et barème, en forme pour le formulaire. */
export async function loadDeathContext() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const season = await getCurrentSeason();
  if (!season) redirect("/admin");
  const rs = season.rule_set_id ? await getRuleSet(season.rule_set_id) : null;
  const rules = rs?.rules;
  const mods: ModDef[] = (rules?.modifiers ?? [])
    .filter((m) => m.source === "admin")
    .map((m) => ({ code: m.code, label: m.label, description: (m as { description?: string | null }).description ?? null, multiplier: m.multiplier, stackGroup: m.stackGroup, stackPolicy: m.stackPolicy }));
  const ev = rules?.modifiers.find((m) => m.source === "auto_shared");
  const evidence: ModDef | null = ev ? { code: ev.code, label: ev.label, description: null, multiplier: ev.multiplier, stackGroup: ev.stackGroup, stackPolicy: ev.stackPolicy } : null;
  const brackets: BracketDef[] = (rules?.ageBrackets ?? []).map((b) => ({ label: b.label, minAge: b.minAge, maxAge: b.maxAge, multiplier: b.multiplier, stackGroup: b.stackGroup }));
  return { season, mods, evidence, brackets, basePoints: rules?.basePoints ?? 10, combineMode: rules?.combineMode ?? ("multiply" as const) };
}
