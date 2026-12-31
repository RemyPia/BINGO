import "server-only";
import { getPickers, getProfiles, latestRunId } from "./carton";
import { ageAt, fmtX, JOKER_LABEL, type DeathDetail, type DeathLine, type JokerType, type PlayerChip } from "./carton-types";
import { getCurrentProfile, getRuleSet } from "./data";
import { createClient } from "./supabase/server";

interface Line {
  userId: string;
  points: number;
  formula: string;
}

export interface Death {
  person: { display_name: string; birth_date: string; photo_path: string | null; description: string | null };
  deathDate: string;
  pickers: PlayerChip[];
  detail: DeathDetail;
  lines: DeathLine[];
}

const isFuture = (d: string | null) => !!d && new Date(d).getTime() > Date.now();

/** Tout ce qu'on affiche d'un décès, sur sa page et dans la fiche qui monte. Lu avec les droits du lecteur (RLS). null : introuvable. */
export async function getDeath(eventId: string): Promise<Death | null> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, season_id, personality_id, death_date, cheh_closes_at, status, personalities (display_name, birth_date, photo_path, description)")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev) return null;
  const person = ev.personalities as unknown as { display_name: string; birth_date: string; photo_path: string | null; description: string | null };
  const { data: season } = await supabase.from("seasons").select("rule_set_id, reveal_at").eq("id", ev.season_id).single();
  const [ruleSet, runId, { data: tally }, { data: myVote }, { data: mods }, pickersByPerson] = await Promise.all([
    season?.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    latestRunId(ev.season_id),
    supabase.rpc("cheh_tally", { p_event_id: eventId }),
    supabase.from("cheh_votes").select("vote").eq("event_id", eventId).eq("user_id", profile.id).maybeSingle(),
    supabase.from("event_modifiers").select("modifier_code").eq("event_id", eventId),
    getPickers([ev.season_id], [ev.personality_id]),
  ]);
  const rules = ruleSet?.rules ?? null;
  // Avant la révélation, un joueur ne lit que sa propre liste : le compte serait faux, on ne montre rien
  const revealed = !!season?.reveal_at && new Date(season.reveal_at) <= new Date();
  const pickers = revealed || profile.role === "admin" ? (pickersByPerson.get(ev.personality_id)?.[ev.season_id] ?? []) : [];
  const { data: scores } = runId
    ? await supabase.from("scores").select("user_id, kind, base, multiplier, points, detail").eq("score_run_id", runId).eq("event_id", eventId)
    : { data: [] };
  const rows = (scores ?? []) as { user_id: string; kind: string; base: number; multiplier: number; points: number; detail: Record<string, unknown> }[];
  const profiles = await getProfiles([
    ...new Set(rows.flatMap((r) => [r.user_id, r.detail.jeandoBy as string | undefined, r.detail.holder as string | undefined]).filter((x): x is string => !!x)),
  ]);
  const name = (id?: string) => (id ? (profiles.get(id)?.pseudo ?? "?") : "?");

  // Étiquettes : tranche d'âge et circonstances retenues dans le calcul (malus en rose)
  const labelOf = (code: string) => rules?.ageBrackets.find((b) => b.code === code)?.label ?? rules?.modifiers.find((m) => m.code === code)?.label ?? code;
  const factorMap = new Map<string, number>();
  for (const r of rows) for (const f of ((r.detail.factors as { code: string; x: number }[]) ?? [])) factorMap.set(f.code, f.x);
  if (!factorMap.size) {
    const age = ageAt(person.birth_date, ev.death_date);
    const b = rules?.ageBrackets.find((br) => (br.minAge === null || age >= br.minAge) && (br.maxAge === null || age <= br.maxAge));
    if (b) factorMap.set(b.code, b.multiplier ?? 1);
    for (const m of mods ?? []) {
      const def = rules?.modifiers.find((mm) => mm.code === m.modifier_code);
      if (def) factorMap.set(def.code, def.multiplier ?? 1);
    }
  }

  // Points par joueur
  const lines = new Map<string, Line>();
  for (const r of rows) {
    const cur = lines.get(r.user_id) ?? { userId: r.user_id, points: 0, formula: "" };
    cur.points += Number(r.points);
    if (r.kind === "death") {
      const factors = (r.detail.factors as { x: number }[]) ?? [];
      cur.formula = r.detail.jeandoBy
        ? `Annulé par le Jeand'O de ${name(r.detail.jeandoBy as string)}`
        : r.detail.replacedByCountdown
          ? "Remplacé par Le Bernadette"
          : [fmtX(Number(r.base)), ...factors.map((f) => fmtX(f.x))].join(" × ");
    } else if (r.kind === "joker" && r.detail.joker === "complicite") {
      cur.formula = cur.formula || `Complicité sur la liste de ${name(r.detail.holder as string)}`;
    } else if (r.kind === "joker" || r.kind === "special") {
      const bonus =
        r.kind === "special"
          ? (rules?.specialEvents.find((e) => e.code === r.detail.special)?.label ?? "Événement spécial")
          : JOKER_LABEL[r.detail.joker as JokerType];
      cur.formula = cur.formula ? `${cur.formula} + ${bonus}` : bonus;
    } else if (r.kind === "cheh_bonus" && !cur.formula) {
      cur.formula = "Bonus Cheh";
    }
    lines.set(r.user_id, cur);
  }
  // Même nombre de points pour tous ceux qui l'avaient. En famille et Délit d'initié, propres à un joueur, ne font
  // qu'augmenter : on garde le plus petit. À 0 (Jeand'O, Bernadette qui remplace) : ignoré
  const won = rows.filter((r) => r.kind === "death" && Number(r.points) > 0).map((r) => Number(r.points));
  const open = isFuture(ev.cheh_closes_at);
  const t = (tally as { yes: number; no: number; players: number }[] | null)?.[0] ?? { yes: 0, no: 0, players: 0 };

  return {
    person,
    deathDate: ev.death_date as string,
    pickers,
    detail: {
      tags: [...factorMap.entries()].map(([code, x]) => ({ code, label: labelOf(code), x })),
      cheh:
        ev.cheh_closes_at && (open || t.yes + t.no > 0)
          ? { closesAt: open ? (ev.cheh_closes_at as string) : null, myVote: (myVote?.vote as boolean | undefined) ?? null, yes: t.yes, players: t.players, threshold: rules?.chehThreshold ?? 0.5 }
          : null,
      earned: won.length ? Math.min(...won) : null,
    },
    lines: [...lines.values()]
      .sort((x, y) => y.points - x.points)
      .map((l) => ({ ...l, pseudo: name(l.userId), avatar: profiles.get(l.userId)?.avatar_path ?? null, me: l.userId === profile.id })),
  };
}
