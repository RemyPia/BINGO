import "server-only";
import type { JokerType } from "./carton-types";
import type { Season } from "./data";
import { parisInstant, parisLabel } from "./dates";
import { SUCCES_MAJ, type SuccesCode } from "./succes";
import { createClient } from "./supabase/server";

export interface ChehOpen {
  eventId: string;
  name: string;
  closesAt: string;
}

/** Vote Cheh ouvert sur lequel le joueur n'a pas encore voté (le plus récent). */
export async function getOpenCheh(seasons: Season[], userId: string): Promise<ChehOpen | null> {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, cheh_closes_at, personalities (display_name)")
    .in("season_id", seasons.map((s) => s.id))
    .eq("status", "confirmed")
    .gt("cheh_closes_at", new Date().toISOString())
    .order("cheh_closes_at", { ascending: true });
  const rows = (events ?? []) as unknown as { id: string; cheh_closes_at: string; personalities: { display_name: string } }[];
  if (!rows.length) return null;
  const { data: votes } = await supabase.from("cheh_votes").select("event_id").eq("user_id", userId).in("event_id", rows.map((r) => r.id));
  const voted = new Set((votes ?? []).map((v) => v.event_id));
  const open = rows.find((r) => !voted.has(r.id));
  return open ? { eventId: open.id, name: open.personalities.display_name, closesAt: open.cheh_closes_at } : null;
}

/** Échéance de chaque joker. Ceux de sa propre liste se posent avec elle (à défaut, avec les Complicités). */
export function jokerDeadlines(season: Season): Record<JokerType, string | null> {
  const own = season.submission_deadline ?? season.complicite_deadline;
  return { countdown: own, creve: own, complicite: season.complicite_deadline, jeando: season.jeando_deadline };
}

/** Échéances des jokers encore à jouer (disparaît une fois les jokers joués ou les dates passées). */
export async function getJokerDeadline(season: Season, userId: string, complicites: number): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("jokers").select("type").eq("season_id", season.id).eq("user_id", userId);
  const played = (t: JokerType) => (data ?? []).filter((j) => j.type === t).length;
  const deadlines = jokerDeadlines(season);
  const now = Date.now();
  const LABELS: [JokerType, string, number][] = [
    ["countdown", "Bernadette", 1],
    ["creve", "Crève, salaud.e !", 1],
    ["complicite", "Complicité", complicites],
    ["jeando", "Jeand'O", 1],
  ];
  // Regroupées par date : « Bernadette et Complicité avant le 10 janvier · Jeand'O avant le 20 janvier »
  const byDay = new Map<string, string[]>();
  for (const [type, label, count] of LABELS) {
    const d = deadlines[type];
    if (!d || new Date(d).getTime() <= now || played(type) >= count) continue;
    byDay.set(parisLabel(d), [...(byDay.get(parisLabel(d)) ?? []), label]);
  }
  if (!byDay.size) return null;
  const join = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l.at(-1)}` : l[0]);
  return [...byDay].map(([day, labels]) => `${join(labels)} avant le ${day}`).join(" · ");
}

/**
 * Le classement doit-il être recalculé ? Oui si un vote Cheh s'est fermé, ou si une date d'événement spécial
 * est passée (31 octobre, 25 décembre, fin de la partie), ou si le barème ou la règle d'un succès a changé, depuis le dernier calcul.
 */
export async function isRecalcDue(season: Season): Promise<boolean> {
  const supabase = await createClient();
  const { data: run } = await supabase.from("score_runs").select("created_at").eq("season_id", season.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!run) return false;
  const last = new Date(run.created_at).getTime();
  const now = Date.now();
  const passed = (iso: string) => last < new Date(iso).getTime() && new Date(iso).getTime() <= now;
  if ([parisInstant(`${season.year}-11-01`), parisInstant(`${season.year}-12-25`), season.ends_at, SUCCES_MAJ].some(passed)) return true;
  const [{ count: closed }, { count: rules }] = await Promise.all([
    supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("season_id", season.id)
      .eq("status", "confirmed")
      .gt("cheh_closes_at", run.created_at)
      .lte("cheh_closes_at", new Date(now).toISOString()),
    // Le barème se change par migration SQL : le journal d'audit en garde la trace (« achievements » : mise en place des succès)
    supabase
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .in("entity", ["rule_sets", "age_brackets", "modifiers", "selection_criteria", "special_events", "achievements"])
      .gt("created_at", run.created_at),
  ]);
  return (closed ?? 0) > 0 || (rules ?? 0) > 0;
}

/** Succès débloqués par un joueur pendant une saison : code → jour (AAAA-MM-JJ). Vide si ses succès ne sont pas encore visibles. */
export async function getAchievements(seasonId: string, userId: string): Promise<Map<SuccesCode, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("achievements").select("code, unlocked_on").eq("season_id", seasonId).eq("user_id", userId);
  return new Map((data ?? []).map((a) => [a.code as SuccesCode, a.unlocked_on as string]));
}

/** Évolution du rang d'un joueur entre les deux derniers calculs (positif = gagne des places). */
export async function getRankEvolution(seasonId: string): Promise<Map<string, number>> {
  const supabase = await createClient();
  const { data: runs } = await supabase.from("score_runs").select("id").eq("season_id", seasonId).order("created_at", { ascending: false }).limit(2);
  const evo = new Map<string, number>();
  if (!runs || runs.length < 2) return evo;
  const { data } = await supabase.from("ranking_snapshots").select("score_run_id, user_id, rank").in("score_run_id", [runs[0].id, runs[1].id]);
  const prev = new Map<string, number>();
  const cur = new Map<string, number>();
  for (const r of data ?? []) (r.score_run_id === runs[0].id ? cur : prev).set(r.user_id, r.rank);
  for (const [u, r] of cur) if (prev.has(u)) evo.set(u, prev.get(u)! - r);
  return evo;
}

export function evolutionLabel(n: number | undefined) {
  if (n === undefined || n === 0) return "=";
  return n > 0 ? `▲ ${n} place${n > 1 ? "s" : ""}` : `▼ ${-n} place${n < -1 ? "s" : ""}`;
}
