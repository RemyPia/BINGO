import { NextResponse } from "next/server";
import { getProfiles } from "@/lib/carton";
import { JOKER_LABEL, type JokerType } from "@/lib/carton-types";
import { getCurrentProfile, getCurrentSeason, getRanking } from "@/lib/data";
import { JOURNAL_VISIBLE } from "@/lib/options";
import { readAll } from "@/lib/supabase/read-all";
import { createClient } from "@/lib/supabase/server";

const csv = (rows: (string | number | null | undefined)[][]) =>
  "﻿" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");

/** Exports CSV (admins) : classement, listes, décès, votes Cheh, jokers. */
export async function GET(_: Request, ctx: RouteContext<"/admin-export/[type]">) {
  if (!JOURNAL_VISIBLE) return new NextResponse("Page introuvable.", { status: 404 });
  const { type } = await ctx.params;
  const profile = await getCurrentProfile();
  if (profile.role !== "admin") return new NextResponse("Réservé aux admins.", { status: 403 });
  const season = await getCurrentSeason();
  if (!season) return new NextResponse("Aucune saison en cours.", { status: 404 });
  const supabase = await createClient();
  let rows: (string | number | null)[][] = [];

  if (type === "classement") {
    const ranking = await getRanking(season.id);
    rows = [["Rang", "Joueur", "Points", "Points de décès", "Décès"], ...ranking.map((r) => [r.rank, r.pseudo, Number(r.total_points), Number(r.death_points), r.deaths_count])];
  } else if (type === "listes") {
    const { data } = await readAll(() => supabase.from("selections").select("user_id, slot, is_insider, personalities (display_name, birth_date)", { count: "exact" }).eq("season_id", season.id).order("user_id").order("slot").order("id"));
    const list = (data ?? []) as unknown as { user_id: string; slot: number; is_insider: boolean; personalities: { display_name: string; birth_date: string } }[];
    const p = await getProfiles([...new Set(list.map((s) => s.user_id))]);
    rows = [["Joueur", "Case", "Candidat", "Naissance", "Délit d'initié"], ...list.map((s) => [p.get(s.user_id)?.pseudo ?? "?", s.slot, s.personalities.display_name, s.personalities.birth_date, s.is_insider ? "oui" : ""])];
  } else if (type === "deces") {
    const { data: run } = await supabase.from("score_runs").select("id").eq("season_id", season.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const { data: evs } = await supabase.from("events").select("id, death_date, status, personalities (display_name)").eq("season_id", season.id).order("death_date");
    const { data: scores } = run ? await readAll(() => supabase.from("scores").select("event_id, user_id, kind, points", { count: "exact" }).eq("score_run_id", run.id).not("event_id", "is", null).order("id")) : { data: [] };
    const p = await getProfiles([...new Set((scores ?? []).map((s) => s.user_id))]);
    const e = (evs ?? []) as unknown as { id: string; death_date: string; status: string; personalities: { display_name: string } }[];
    rows = [["Date", "Personnalité", "État", "Joueur", "Type", "Points"]];
    for (const ev of e) {
      const sc = (scores ?? []).filter((s) => s.event_id === ev.id);
      if (!sc.length) rows.push([ev.death_date, ev.personalities.display_name, ev.status, "", "", ""]);
      for (const s of sc) rows.push([ev.death_date, ev.personalities.display_name, ev.status, p.get(s.user_id)?.pseudo ?? "?", s.kind, Number(s.points)]);
    }
  } else if (type === "cheh") {
    const { data } = await readAll(() => supabase.from("cheh_votes").select("user_id, vote, voted_at, events!inner (season_id, personalities (display_name))", { count: "exact" }).eq("events.season_id", season.id).order("event_id").order("user_id"));
    const list = (data ?? []) as unknown as { user_id: string; vote: boolean; voted_at: string; events: { personalities: { display_name: string } } }[];
    const p = await getProfiles([...new Set(list.map((v) => v.user_id))]);
    rows = [["Décès", "Joueur", "Vote", "Date"], ...list.map((v) => [v.events.personalities.display_name, p.get(v.user_id)?.pseudo ?? "?", v.vote ? "oui" : "non", v.voted_at])];
  } else if (type === "jokers") {
    const { data } = await readAll(() => supabase.from("jokers").select("user_id, type, predicted_date, selections!jokers_target_selection_id_fkey (user_id, personality_id, personalities (display_name))", { count: "exact" }).eq("season_id", season.id).order("id"));
    const { data: evs } = await supabase.from("events").select("personality_id").eq("season_id", season.id).eq("status", "confirmed");
    const dead = new Set((evs ?? []).map((e) => e.personality_id));
    // Le fichier circule : pas de Jeand'O encore secret, même celui de l'admin qui exporte
    const list = ((data ?? []) as unknown as { user_id: string; type: JokerType; predicted_date: string | null; selections: { user_id: string; personality_id: string; personalities: { display_name: string } } }[]).filter(
      (j) => j.type !== "jeando" || dead.has(j.selections.personality_id),
    );
    const p = await getProfiles([...new Set(list.flatMap((j) => [j.user_id, j.selections.user_id]))]);
    rows = [["Joueur", "Joker", "Candidat", "Liste de", "Date prédite"], ...list.map((j) => [p.get(j.user_id)?.pseudo ?? "?", JOKER_LABEL[j.type], j.selections.personalities.display_name, p.get(j.selections.user_id)?.pseudo ?? "?", j.predicted_date])];
  } else {
    return new NextResponse("Export inconnu.", { status: 404 });
  }
  return new NextResponse(csv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bingo-${season.year}-${type}.csv"` },
  });
}
