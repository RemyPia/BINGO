import "server-only";
import type { Season } from "./data";
import { createClient } from "./supabase/server";

export interface ChehOpen {
  eventId: string;
  name: string;
  closesAt: string;
}

/** Vote Cheh ouvert sur lequel le joueur n'a pas encore voté (le plus récent). */
export async function getOpenCheh(season: Season, userId: string): Promise<ChehOpen | null> {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, cheh_closes_at, personalities (display_name)")
    .eq("season_id", season.id)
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

/** Échéances des jokers encore à jouer (disparaît une fois les jokers joués ou les dates passées). */
export async function getJokerDeadline(season: Season, userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("jokers").select("type").eq("season_id", season.id).eq("user_id", userId);
  const played = new Set((data ?? []).map((j) => j.type));
  const now = Date.now();
  const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const pending: { label: string; date: string }[] = [];
  if (!played.has("complicite") && season.complicite_deadline && new Date(season.complicite_deadline).getTime() > now)
    pending.push({ label: "Complicité", date: season.complicite_deadline });
  if (!played.has("jeando") && season.jeando_deadline && new Date(season.jeando_deadline).getTime() > now)
    pending.push({ label: "Jeand'O", date: season.jeando_deadline });
  if (!played.has("countdown") && season.submission_deadline && new Date(season.submission_deadline).getTime() > now)
    pending.unshift({ label: "Compte à rebours", date: season.submission_deadline });
  if (!pending.length) return null;
  const sameDay = pending.every((p) => p.date.slice(0, 10) === pending[0].date.slice(0, 10));
  if (sameDay) return `${pending.map((p) => p.label).join(" et ")} · avant le ${fmt(pending[0].date)}`;
  return pending.map((p) => `${p.label} avant le ${fmt(p.date)}`).join(" · ");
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
