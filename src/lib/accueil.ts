import "server-only";
import { getProfiles, latestRunId } from "./carton";
import { ageAt, type CandidateView, type JokerType } from "./carton-types";
import type { Season } from "./data";
import { parisDay } from "./dates";
import { pickNouveau, type Nouveau } from "./nouveau";
import type { RuleSet } from "./scoring/types";
import { readByIds } from "./supabase/read-all";
import { createClient } from "./supabase/server";

/** Message « Du nouveau sur ton carton » du joueur, ou null s'il n'y a rien à dire. */
export async function getNouveau(season: Season, userId: string, items: CandidateView[], rules: RuleSet): Promise<Nouveau | null> {
  if (!items.length) return null;
  const supabase = await createClient();
  const selIds = items.map((c) => c.selectionId);
  const eventIds = items.map((c) => c.dead?.eventId).filter((x): x is string => !!x);
  const [jokerRows, events, factors] = await Promise.all([
    supabase.from("jokers").select("user_id, type, target_selection_id, predicted_date, created_at").eq("season_id", season.id).in("target_selection_id", selIds),
    eventIds.length
      ? supabase.from("events").select("id, declared_at, validated_at, cheh_closes_at").in("id", eventIds)
      : Promise.resolve({ data: [] as { id: string; declared_at: string; validated_at: string | null; cheh_closes_at: string | null }[] }),
    // Cheh gagné : le ×2 figure dans le dernier calcul des points
    (async () => {
      const out = new Map<string, number>();
      const runId = eventIds.length ? await latestRunId(season.id) : null;
      if (!runId) return out;
      const { data } = await supabase.from("scores").select("selection_id, detail").eq("score_run_id", runId).eq("user_id", userId).eq("kind", "death");
      for (const s of (data ?? []) as { selection_id: string | null; detail: { factors?: { code: string; x: number }[] } }[]) {
        const f = s.detail.factors?.find((x) => x.code === "cheh");
        if (f && s.selection_id) out.set(s.selection_id, f.x);
      }
      return out;
    })(),
  ]);
  const jokers = (jokerRows.data ?? []) as { user_id: string; type: JokerType; target_selection_id: string; predicted_date: string | null; created_at: string }[];
  const profiles = await getProfiles([...new Set(jokers.filter((j) => j.user_id !== userId).map((j) => j.user_id))]);
  const eventById = new Map((events.data ?? []).map((e) => [e.id as string, e]));
  const now = new Date().toISOString();
  const deaths = new Map<string, { recordedOn: string; chehOn: string | null; chehFactor: number }>();
  for (const c of items) {
    const e = c.dead?.eventId ? eventById.get(c.dead.eventId) : undefined;
    if (!e) continue;
    const x = factors.get(c.selectionId);
    const closed = e.cheh_closes_at && new Date(e.cheh_closes_at).toISOString() <= now;
    deaths.set(c.selectionId, { recordedOn: parisDay(e.validated_at ?? e.declared_at), chehOn: x && closed ? parisDay(e.cheh_closes_at!) : null, chehFactor: x ?? 1 });
  }
  return pickNouveau({
    items,
    jokers: jokers.map((j) => ({
      type: j.type,
      selectionId: j.target_selection_id,
      own: j.user_id === userId,
      by: profiles.get(j.user_id)?.pseudo ?? "?",
      predictedDate: j.predicted_date,
      createdOn: parisDay(j.created_at),
    })),
    deaths,
    rules,
    today: parisDay(),
    start: parisDay(season.starts_at),
    end: parisDay(season.ends_at),
  });
}

export interface DernierParti {
  eventId: string;
  name: string;
  photo: string | null;
  birthDate: string;
  deathDate: string;
  age: number;
  /** « aujourd'hui », « hier », « il y a 3 jours » */
  ago: string;
}

/** Dernier mort confirmé de la saison présent sur la liste d'au moins un joueur (demandé par Rémy le 31 déc.). */
export async function getDernierParti(season: Season): Promise<DernierParti | null> {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, personality_id, death_date, personalities (display_name, birth_date, photo_path)")
    .eq("season_id", season.id)
    .eq("status", "confirmed")
    .gte("death_date", parisDay(season.starts_at))
    .order("death_date", { ascending: false })
    .order("declared_at", { ascending: false });
  if (!events?.length) return null;
  // Beaucoup de morts ne sont chez personne (décès automatiques) : on ne garde que ceux d'une liste
  const { data: picks } = await readByIds([...new Set(events.map((e) => e.personality_id as string))], (batch) =>
    supabase.from("selections").select("personality_id").eq("season_id", season.id).in("personality_id", batch),
  );
  const listed = new Set(picks.map((s) => s.personality_id as string));
  const data = events.find((e) => listed.has(e.personality_id));
  if (!data) return null;
  const p = data.personalities as unknown as { display_name: string; birth_date: string; photo_path: string | null };
  const days = Math.max(0, Math.round((Date.parse(parisDay()) - Date.parse(data.death_date)) / 86_400_000));
  return {
    eventId: data.id,
    name: p.display_name,
    photo: p.photo_path,
    birthDate: p.birth_date,
    deathDate: data.death_date,
    age: ageAt(p.birth_date, data.death_date),
    ago: days === 0 ? "aujourd'hui" : days === 1 ? "hier" : `il y a ${days} jours`,
  };
}
