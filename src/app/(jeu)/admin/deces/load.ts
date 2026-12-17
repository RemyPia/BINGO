import "server-only";
import { redirect } from "next/navigation";
import { getCurrentProfile, getOpenSeasons, getRuleSet, type Season } from "@/lib/data";
import { parisDay } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { DeathOption } from "./actions";
import type { AutoModDef, BracketDef, DeathSeason, ModDef } from "./death-form";

/** Contexte des écrans Décès (admin) : saisons ouvertes et leur barème, en forme pour le formulaire. */
export async function loadDeathContext() {
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") redirect("/accueil");
  const open = await getOpenSeasons();
  if (!open.length) redirect("/admin");
  return { ids: open.map((s) => s.id), seasons: await Promise.all(open.map(loadSeason)) };
}

async function loadSeason(season: Season): Promise<DeathSeason> {
  const rs = season.rule_set_id ? await getRuleSet(season.rule_set_id) : null;
  const rules = rs?.rules;
  const mods: ModDef[] = (rules?.modifiers ?? [])
    .filter((m) => m.source === "admin")
    .map((m) => ({ code: m.code, label: m.label, description: (m as { description?: string | null }).description ?? null, multiplier: m.multiplier, stackGroup: m.stackGroup, stackPolicy: m.stackPolicy }));
  // L'évidence même, Normie : selon le nombre de listes où figure le candidat
  const shared: AutoModDef[] = (rules?.modifiers ?? [])
    .filter((m) => m.source === "auto_shared")
    .map((m) => ({ code: m.code, label: m.label, description: null, multiplier: m.multiplier, stackGroup: m.stackGroup, stackPolicy: m.stackPolicy, min: m.params?.min ?? 2 }));
  const brackets: BracketDef[] = (rules?.ageBrackets ?? []).map((b) => ({ label: b.label, minAge: b.minAge, maxAge: b.maxAge, multiplier: b.multiplier, stackGroup: b.stackGroup }));
  const c = rules?.modifiers.find((m) => m.code === "cheh");
  const cheh = c ? { label: c.label, multiplier: c.multiplier ?? 1, bonus: c.bonusPointsAll } : null;
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("id, death_date, personalities (display_name)").eq("season_id", season.id).eq("status", "confirmed").order("death_date", { ascending: false });
  const deaths: DeathOption[] = ((data ?? []) as unknown as { id: string; death_date: string; personalities: { display_name: string } }[]).map((e) => ({
    id: e.id,
    name: e.personalities.display_name,
    date: e.death_date,
  }));
  return { id: season.id, year: season.year, start: parisDay(season.starts_at), end: parisDay(season.ends_at), mods, shared, cheh, vote: { threshold: rules?.chehThreshold ?? 0.5, base: rules?.chehBase ?? ("players" as const) }, deaths, brackets, basePoints: rules?.basePoints ?? 10, combineMode: rules?.combineMode ?? ("multiply" as const) };
}
