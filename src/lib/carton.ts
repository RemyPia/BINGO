import "server-only";
import type { Season } from "./data";
import { parisDay } from "./dates";
import { getFullList } from "./lists";
import { jokerPoints } from "./joker-points";
import { shortName } from "./names";
import { readAll, readByIds } from "./supabase/read-all";
import { createClient } from "./supabase/server";
import { ageAt, OWN_LIST_JOKERS, type CandidateView, type JokerType, type PlayerChip } from "./carton-types";

export interface PlayerJoker {
  id: string;
  type: JokerType;
  /** Candidat visé. */
  selectionId: string;
  name: string;
  /** Pour Complicité / Jeand'O : le joueur visé (pseudo). */
  targetPlayer: string | null;
  targetPlayerId: string | null;
  predictedDate: string | null;
  /** Jeand'O dont le candidat vit encore : à ne montrer que dans « Mes jokers » de son auteur. */
  secret: boolean;
  /** Date du décès confirmé du candidat, s'il est mort pendant la saison. */
  deathDate: string | null;
  /** Points donnés par ce joker au dernier calcul (0 : Bernadette raté). null : pas encore joué, ou Jeand'O. */
  points: number | null;
}

/** Identifiant du dernier calcul des points de la saison. */
export async function latestRunId(seasonId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("score_runs")
    .select("id")
    .eq("season_id", seasonId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

/**
 * Carton complet d'un joueur, prêt pour l'affichage : candidats, décès (avec points gagnés),
 * jokers sur les cases, joueurs qui ont choisi chaque candidat. Lu avec les droits du lecteur (RLS).
 */
export async function getCarton(season: Season, userId: string) {
  const supabase = await createClient();
  // Points des décès du joueur : ne dépendent que du dernier calcul, lancés en parallèle de la liste.
  const deathPtsPromise = latestRunId(season.id).then(async (runId) => {
    const pts = new Map<string, number>();
    if (!runId) return pts;
    const { data: scores } = await supabase
      .from("scores")
      .select("selection_id, points")
      .eq("score_run_id", runId)
      .eq("user_id", userId)
      .eq("kind", "death");
    for (const s of scores ?? []) if (s.selection_id) pts.set(s.selection_id, (pts.get(s.selection_id) ?? 0) + Number(s.points));
    return pts;
  });
  const { candidates, participant, rules, categories } = await getFullList(season, userId);
  const personIds = candidates.map((c) => c.personalityId);
  const selIds = candidates.map((c) => c.selectionId!).filter(Boolean);

  const [events, pickRows, jokerRows, deathPts] = await Promise.all([
    personIds.length
      ? supabase.from("events").select("id, personality_id, death_date").eq("status", "confirmed").lte("death_date", parisDay(season.ends_at)).in("personality_id", personIds)
      : Promise.resolve({ data: [] as { id: string; personality_id: string; death_date: string }[] }),
    // Joueurs qui ont choisi les mêmes candidats, puis leurs profils (enchaînés, sans attendre le reste)
    (async () => {
      const { data } = personIds.length
        ? await readAll(() => supabase.from("selections").select("user_id, personality_id", { count: "exact" }).eq("season_id", season.id).in("personality_id", personIds).order("id"))
        : { data: [] };
      const picks = data as { user_id: string; personality_id: string }[];
      const profiles = await getProfiles([...new Set(picks.map((p) => p.user_id))]);
      return { picks, profiles };
    })(),
    selIds.length
      ? supabase.from("jokers").select("user_id, type, target_selection_id, predicted_date").eq("season_id", season.id).in("target_selection_id", selIds)
      : Promise.resolve({ data: [] as { user_id: string; type: JokerType; target_selection_id: string; predicted_date: string | null }[] }),
    deathPtsPromise,
  ]);

  // getFullList tait les morts d'avant la saison tant que la liste n'est pas validée : le carton aussi
  const start = parisDay(season.starts_at);
  const known = new Set(candidates.filter((c) => c.deathDate).map((c) => c.personalityId));
  const eventByPerson = new Map((events.data ?? []).filter((e) => e.death_date >= start || known.has(e.personality_id)).map((e) => [e.personality_id as string, e]));
  const { picks, profiles } = pickRows;
  const pickers = new Map<string, PlayerChip[]>();
  for (const p of picks) {
    const prof = profiles.get(p.user_id);
    const list = pickers.get(p.personality_id) ?? [];
    list.push({ id: p.user_id, pseudo: prof?.pseudo ?? "?", avatar: prof?.avatar_path ?? null });
    pickers.set(p.personality_id, list);
  }
  const personBySel = new Map(candidates.map((c) => [c.selectionId!, c.personalityId]));
  const jokersBySel = new Map<string, JokerType[]>();
  for (const j of (jokerRows.data ?? []) as { user_id: string; type: JokerType; target_selection_id: string }[]) {
    // ⌚ et 😡 : posés par le joueur sur son propre candidat ; 🤝 et ¿ : joués par un autre joueur sur un de ses candidats
    // Jeand'O : invisible tant que le candidat vit, même pour celui qui l'a posé
    if (j.type === "jeando" && !eventByPerson.has(personBySel.get(j.target_selection_id) ?? "")) continue;
    const own = j.user_id === userId;
    const list = jokersBySel.get(j.target_selection_id) ?? [];
    if (own === OWN_LIST_JOKERS.includes(j.type) && !list.includes(j.type)) jokersBySel.set(j.target_selection_id, [...list, j.type]);
  }

  const isZombie = (c: (typeof candidates)[number]) => {
    const date = eventByPerson.get(c.personalityId)?.death_date ?? c.deathDate;
    return !!date && date < start && !c.falseStart;
  };

  // Couleur des jetons : dans l'ordre des décès, sans les Zombies qui ont leur propre jeton
  const deathOrder = candidates
    .filter((c) => (eventByPerson.has(c.personalityId) || c.deathDate) && !isZombie(c))
    .sort((a, b) => (a.deathDate ?? "").localeCompare(b.deathDate ?? "") || a.slot! - b.slot!)
    .map((c) => c.personalityId);

  const items: CandidateView[] = candidates.map((c) => {
    const ev = eventByPerson.get(c.personalityId);
    const deathDate = ev?.death_date ?? c.deathDate;
    const pk = pickers.get(c.personalityId) ?? [];
    return {
      selectionId: c.selectionId!,
      slot: c.slot!,
      personalityId: c.personalityId,
      name: c.name,
      photo: c.photo,
      categoryName: c.categoryName,
      // Nationalité choisie par le joueur en premier : c'est celle que montre la case
      countries: c.chosenNationality ? [c.chosenNationality, ...c.nationalities.filter((n) => n !== c.chosenNationality)] : c.nationalities,
      birthDate: c.birthDate,
      sex: c.sex,
      age: deathDate ? ageAt(c.birthDate, deathDate) : c.age,
      multiplier: c.multiplier,
      potential: c.points,
      description: c.description,
      isInsider: c.isInsider,
      jokers: jokersBySel.get(c.selectionId!) ?? [],
      pickers: pk,
      pickCount: pk.length,
      dead: deathDate ? { eventId: ev?.id ?? null, date: deathDate, zombie: isZombie(c), points: deathPts.get(c.selectionId!) ?? null } : null,
      deathIndex: deathOrder.indexOf(c.personalityId),
    };
  });

  return { items, participant, rules, categories, candidates };
}

/** Joueurs qui ont choisi ces candidats, par ordre alphabétique : candidat → saison → joueurs. Lu avec les droits du lecteur (RLS). */
export async function getPickers(seasonIds: string[], personIds: string[]) {
  const out = new Map<string, Record<string, PlayerChip[]>>();
  if (!seasonIds.length || !personIds.length) return out;
  const supabase = await createClient();
  const { data } = await readAll(() =>
    supabase.from("selections").select("user_id, personality_id, season_id", { count: "exact" }).in("season_id", seasonIds).in("personality_id", personIds).order("id"),
  );
  const picks = data as { user_id: string; personality_id: string; season_id: string }[];
  const profiles = await getProfiles([...new Set(picks.map((p) => p.user_id))]);
  const chips = picks.map((p) => {
    const prof = profiles.get(p.user_id);
    return { ...p, chip: { id: p.user_id, pseudo: prof?.pseudo ?? "?", avatar: prof?.avatar_path ?? null } };
  });
  chips.sort((a, b) => a.chip.pseudo.localeCompare(b.chip.pseudo, "fr"));
  for (const { personality_id, season_id, chip } of chips) {
    const bySeason = out.get(personality_id) ?? {};
    (bySeason[season_id] ??= []).push(chip);
    out.set(personality_id, bySeason);
  }
  return out;
}

/** Pseudos et avatars de plusieurs joueurs. */
export async function getProfiles(ids: string[]) {
  const map = new Map<string, { pseudo: string; avatar_path: string | null; first_name: string | null; last_name: string | null }>();
  if (!ids.length) return map;
  const supabase = await createClient();
  const { data } = await readByIds(ids, (batch) => supabase.from("profiles").select("id, pseudo, avatar_path, first_name, last_name").in("id", batch));
  for (const p of data) map.set(p.id, p);
  return map;
}

/** Jokers joués par un joueur (affichés sur son profil et dans « Mes jokers »). */
export async function getPlayerJokers(seasonId: string, userId: string): Promise<PlayerJoker[]> {
  const supabase = await createClient();
  const scoredPromise = latestRunId(seasonId).then(async (runId) => {
    const pts = new Map<string, number>();
    if (!runId) return pts;
    const { data: scores } = await supabase.from("scores").select("selection_id, points, detail").eq("score_run_id", runId).eq("user_id", userId).eq("kind", "joker");
    for (const s of (scores ?? []) as { selection_id: string; points: number; detail: { joker?: string } | null }[]) pts.set(`${s.detail?.joker}:${s.selection_id}`, Number(s.points));
    return pts;
  });
  const { data } = await supabase
    .from("jokers")
    .select("id, type, target_selection_id, predicted_date, selections!jokers_target_selection_id_fkey (user_id, personality_id, personalities (display_name))")
    .eq("season_id", seasonId)
    .eq("user_id", userId);
  const rows = (data ?? []) as unknown as {
    id: string;
    target_selection_id: string;
    type: JokerType;
    predicted_date: string | null;
    selections: { user_id: string; personality_id: string; personalities: { display_name: string } } | null;
  }[];
  const targets = [...new Set(rows.map((j) => j.selections?.personality_id).filter((x): x is string => !!x))];
  const [profiles, { data: deaths }, scored] = await Promise.all([
    getProfiles([...new Set(rows.map((j) => j.selections?.user_id).filter((x): x is string => !!x))]),
    targets.length
      ? supabase.from("events").select("personality_id, death_date").eq("season_id", seasonId).eq("status", "confirmed").in("personality_id", targets)
      : Promise.resolve({ data: [] as { personality_id: string; death_date: string }[] }),
    scoredPromise,
  ]);
  const today = parisDay();
  const dead = new Map((deaths ?? []).map((e) => [e.personality_id as string, e.death_date as string]));
  const order: JokerType[] = ["countdown", "creve", "complicite", "jeando"];
  return rows
    .map((j) => {
      const target = j.selections?.user_id ?? null;
      const prof = target ? profiles.get(target) : undefined;
      const own = OWN_LIST_JOKERS.includes(j.type);
      const deathDate = dead.get(j.selections?.personality_id ?? "") ?? null;
      return {
        id: j.id,
        selectionId: j.target_selection_id,
        type: j.type,
        name: j.selections?.personalities.display_name ?? "?",
        targetPlayer: own || !prof ? null : shortName(prof.first_name, prof.last_name, prof.pseudo),
        targetPlayerId: own ? null : target,
        predictedDate: j.predicted_date,
        secret: j.type === "jeando" && !dead.has(j.selections?.personality_id ?? ""),
        deathDate,
        points: jokerPoints({ type: j.type, predictedDate: j.predicted_date, deathDate }, scored.get(`${j.type}:${j.target_selection_id}`), today),
      };
    })
    .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}
