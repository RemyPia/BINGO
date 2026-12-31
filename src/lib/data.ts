import "server-only";
import { cache } from "react";
import { gardeCourte } from "./garde-courte";
import { redirect } from "next/navigation";
import { parisDay } from "./dates";
import { readAll, readByIds } from "./supabase/read-all";
import { createClient } from "./supabase/server";
import type { ListSubmission } from "./scoring/achievements";
import type {
  AgeBracket,
  DeathEvent,
  Modifier,
  Personality,
  RuleSet,
  ScoringInput,
  SelectionCriterion,
  SpecialEvent,
} from "./scoring/types";

export interface Profile {
  id: string;
  pseudo: string;
  first_name: string | null;
  last_name: string | null;
  avatar_path: string | null;
  role: "user" | "admin";
  /** Fin de l'onboarding (règles vues). null : nouveau joueur, renvoyé vers /bienvenue. */
  onboarded_at: string | null;
}

export interface Season {
  id: string;
  year: number;
  status: string;
  starts_at: string;
  ends_at: string;
  rule_set_id: string | null;
  reveal_at: string | null;
  submission_deadline: string | null;
  complicite_deadline: string | null;
  jeando_deadline: string | null;
  cheh_mode: "vote" | "admin";
  registrations_open: boolean;
}

export interface RuleSetRow {
  id: string;
  season_id: string;
  version: number;
  status: "draft" | "active" | "archived";
  base_points: number;
  combine_mode: "multiply" | "add";
  selection_cap: number | null;
  countdown_points: number;
  countdown_adds_to_death: boolean;
  cheh_threshold: number;
  cheh_base: "players" | "voters";
  cheh_bonus_includes_holder: boolean;
  creve_bonus: number;
  creve_malus: number;
  complicite_per_player: number;
  jeando_max_per_list: number;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Joueur connecté. Redirige vers la connexion sinon. */
export const getCurrentProfile = cache(async (): Promise<Profile> => {
  // Presque chaque écran lit ensuite la saison : on lance sa requête tout de suite, en parallèle
  // (cache() renvoie la même promesse au prochain `await getCurrentSeason()`). Un aller-retour de gagné.
  void getCurrentSeason().catch(() => {});
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/connexion");
  const { data } = await supabase
    .from("profiles")
    .select("id, pseudo, first_name, last_name, avatar_path, role, onboarded_at")
    .eq("id", userId)
    .single();
  if (!data) redirect("/connexion");
  return data as Profile;
});

/**
 * Saisons ouvertes (non archivées), de la plus ancienne à la plus récente : la saison en cours,
 * puis la suivante quand un admin l'a créée pour que les joueurs préparent leur liste.
 */
export const getOpenSeasons = cache(async (): Promise<Season[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("seasons")
    .select(
      "id, year, status, starts_at, ends_at, rule_set_id, reveal_at, submission_deadline, complicite_deadline, jeando_deadline, cheh_mode, registrations_open",
    )
    .neq("status", "archived")
    .order("year", { ascending: true })
    .limit(2);
  return (data as Season[] | null) ?? [];
});

/** Saison qui se joue : classement, accueil, décès, votes. */
export const getCurrentSeason = cache(async (): Promise<Season | null> => (await getOpenSeasons())[0] ?? null);

/** Saison à venir, dont les listes se préparent pendant que l'autre se termine. */
export const getNextSeason = cache(async (): Promise<Season | null> => (await getOpenSeasons())[1] ?? null);

/** Saison dont on compose, soumet et valide les listes : la suivante si elle existe, sinon celle en cours. */
export const getListSeason = cache(async (): Promise<Season | null> => (await getOpenSeasons()).at(-1) ?? null);

/**
 * Le joueur voit-il le jeu (classement, stats, listes des autres) ? Oui pour un admin, ou une fois sa liste de la saison
 * en cours validée. Un nouveau joueur ne voit que sa liste tant qu'elle n'est pas validée.
 */
export const canSeeGame = cache(async (): Promise<boolean> => {
  const profile = await getCurrentProfile();
  if (profile.role === "admin") return true;
  const season = await getCurrentSeason();
  if (!season) return false;
  const supabase = await createClient();
  const { data } = await supabase.from("season_participants").select("list_status").eq("season_id", season.id).eq("user_id", profile.id).maybeSingle();
  return data?.list_status === "validated" || data?.list_status === "locked";
});

/** Écran réservé aux joueurs dont la liste est validée : les autres retournent à leur liste. */
export async function requireGameAccess() {
  if (!(await canSeeGame())) redirect("/ma-liste");
}

/** Saison choisie dans l'adresse (?saison=2028), parmi les saisons ouvertes. */
export async function seasonFromParam(value: unknown, fallback: Season | null) {
  return (await getOpenSeasons()).find((s) => String(s.year) === value) ?? fallback;
}

/**
 * Barème lu dans la base. Pour afficher une page, passer par getRuleSet ; le calcul des points, lui, lit toujours
 * la base : un barème d'il y a une minute donnerait un classement faux.
 */
async function readRuleSet(ruleSetId: string) {
  const supabase = await createClient();
  const [rs, brackets, modifiers, criteria, specials] = await Promise.all([
    supabase.from("rule_sets").select("*").eq("id", ruleSetId).single(),
    supabase.from("age_brackets").select("*").eq("rule_set_id", ruleSetId).order("sort_order"),
    supabase.from("modifiers").select("*").eq("rule_set_id", ruleSetId).order("sort_order"),
    supabase.from("selection_criteria").select("*").eq("rule_set_id", ruleSetId).order("sort_order"),
    supabase.from("special_events").select("*").eq("rule_set_id", ruleSetId).order("sort_order"),
  ]);
  const complet = ![rs, brackets, modifiers, criteria, specials].some((r) => r.error);
  if (!rs.data) return { valeur: null, complet: false };
  const row = rs.data as RuleSetRow;
  const rules: RuleSet = {
    basePoints: Number(row.base_points),
    combineMode: row.combine_mode,
    selectionCap: num(row.selection_cap),
    countdownPoints: Number(row.countdown_points),
    countdownAddsToDeath: row.countdown_adds_to_death,
    creveBonus: Number(row.creve_bonus ?? 10),
    creveMalus: Number(row.creve_malus ?? -10),
    complicitePerPlayer: Number(row.complicite_per_player ?? 2),
    jeandoMaxPerList: Number(row.jeando_max_per_list ?? 3),
    chehThreshold: Number(row.cheh_threshold),
    chehBase: row.cheh_base,
    chehBonusIncludesHolder: row.cheh_bonus_includes_holder,
    ageBrackets: (brackets.data ?? []).map(
      (b): AgeBracket & { id: string } => ({
        id: b.id,
        code: b.code,
        label: b.label,
        minAge: b.min_age,
        maxAge: b.max_age,
        multiplier: num(b.multiplier),
        stackGroup: b.stack_group,
      }),
    ),
    modifiers: (modifiers.data ?? []).map(
      (m): Modifier & { id: string; description: string | null } => ({
        id: m.id,
        code: m.code,
        label: m.label,
        description: m.description,
        multiplier: num(m.multiplier),
        bonusPointsAll: Number(m.bonus_points_all),
        source: m.source,
        stackGroup: m.stack_group,
        stackPolicy: m.stack_policy,
        params: m.params ?? {},
      }),
    ),
    criteria: (criteria.data ?? []).map(
      (c): SelectionCriterion & { id: string; description: string | null } => ({
        id: c.id,
        code: c.code,
        label: c.label,
        description: c.description,
        points: Number(c.points),
        evaluation: c.evaluation,
        params: c.params ?? {},
      }),
    ),
    specialEvents: (specials.data ?? []).map(
      (e): SpecialEvent & { id: string; description: string | null; emoji: string | null } => ({
        id: e.id,
        code: e.code,
        label: e.label,
        description: e.description,
        emoji: e.emoji,
        points: Number(e.points),
      }),
    ),
  };
  return { valeur: { row, rules }, complet };
}

/** Barème de la saison, pour l'affichage : le même pour tous, gardé une minute (lu par presque chaque page). */
const ruleSets = gardeCourte(readRuleSet);
export const getRuleSet = cache((ruleSetId: string) => ruleSets(ruleSetId));

export interface ListItem {
  slot: number;
  selectionId: string;
  personalityId: string;
  name: string;
  birthDate: string;
  photoPath: string | null;
  deathDate: string | null;
}

/** Liste d'un joueur pour la saison, avec les décès confirmés. */
export async function getList(seasonId: string, userId: string): Promise<ListItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("selections")
    .select("id, slot, personality_id, personalities (display_name, birth_date, photo_path)")
    .eq("season_id", seasonId)
    .eq("user_id", userId)
    .order("slot");
  const rows = (data ?? []) as unknown as {
    id: string;
    slot: number;
    personality_id: string;
    personalities: { display_name: string; birth_date: string; photo_path: string | null };
  }[];
  const ids = rows.map((r) => r.personality_id);
  const deaths = new Map<string, string>();
  if (ids.length) {
    const { data: events } = await supabase
      .from("events")
      .select("personality_id, death_date")
      .eq("status", "confirmed")
      .in("personality_id", ids);
    for (const e of events ?? []) deaths.set(e.personality_id, e.death_date);
  }
  return rows.map((r) => ({
    slot: r.slot,
    selectionId: r.id,
    personalityId: r.personality_id,
    name: r.personalities.display_name,
    birthDate: r.personalities.birth_date,
    photoPath: r.personalities.photo_path,
    deathDate: deaths.get(r.personality_id) ?? null,
  }));
}

export interface RankingEntry {
  user_id: string;
  rank: number;
  total_points: number;
  death_points: number;
  deaths_count: number;
  pseudo: string;
  avatar_path: string | null;
}

export async function getRanking(seasonId: string): Promise<RankingEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("current_ranking")
    .select("user_id, rank, total_points, death_points, deaths_count, pseudo, avatar_path")
    .eq("season_id", seasonId)
    .order("rank");
  if (data && data.length) return data as RankingEntry[];
  // Avant le premier calcul : tous les joueurs à 0
  const { data: players } = await supabase
    .from("season_participants")
    .select("user_id, profiles!season_participants_user_id_fkey (pseudo, avatar_path)")
    .eq("season_id", seasonId);
  return ((players ?? []) as unknown as { user_id: string; profiles: { pseudo: string; avatar_path: string | null } }[])
    .map((p) => ({
      user_id: p.user_id,
      rank: 1,
      total_points: 0,
      death_points: 0,
      deaths_count: 0,
      pseudo: p.profiles.pseudo,
      avatar_path: p.profiles.avatar_path,
    }))
    .sort((a, b) => a.pseudo.localeCompare(b.pseudo, "fr"));
}

/** Toutes les données d'une saison, dans le format attendu par le moteur. (Admin : lit toutes les listes.) */
export async function loadScoringInput(season: Season): Promise<{ input: ScoringInput; ruleSetId: string; submissions: ListSubmission[] } | null> {
  if (!season.rule_set_id) return null;
  const supabase = await createClient();
  const { valeur: ruleSet, complet } = await readRuleSet(season.rule_set_id);
  if (!ruleSet) return null;
  // Un barème lu à moitié fausserait tous les points
  if (!complet) throw new Error("barème incomplet");

  const start = parisDay(season.starts_at);
  const [participants, selections, jokers, events, awards, specialAwards, categories, birthdays, earlier] = await Promise.all([
    supabase.from("season_participants").select("user_id, list_status, submitted_at, validated_at").eq("season_id", season.id),
    readAll(() => supabase.from("selections").select("id, user_id, personality_id, category_id, nationality, is_insider, slot", { count: "exact" }).eq("season_id", season.id).order("id")),
    readAll(() => supabase.from("jokers").select("user_id, type, target_selection_id, predicted_date", { count: "exact" }).eq("season_id", season.id).order("id")),
    supabase
      .from("events")
      .select("id, personality_id, death_date, validated_at, announced_on, relative_event_id, cheh_admin_checked, cheh_closes_at, event_modifiers (modifier_code)")
      .eq("season_id", season.id)
      .eq("status", "confirmed"),
    readAll(() => supabase.from("selection_bonus_awards").select("user_id, criterion_code, awarded", { count: "exact" }).eq("season_id", season.id).order("user_id").order("criterion_code")),
    supabase.from("special_awards").select("user_id, code, awarded_on").eq("season_id", season.id),
    supabase.from("categories").select("id").eq("is_active", true),
    supabase.from("profiles").select("id, birth_date"),
    // Morts d'une saison précédente : Zombies s'ils sont encore dans une liste
    supabase.from("events").select("id, personality_id, death_date, validated_at").neq("season_id", season.id).eq("status", "confirmed").lt("death_date", start),
  ]);
  // Sans les décès ou les listes au complet, un calcul effacerait ou fausserait les points
  const failed = events.error ?? earlier.error ?? participants.error ?? selections.error ?? jokers.error ?? awards.error ?? specialAwards.error;
  if (failed) throw new Error(failed.message);

  // Seules les listes validées ou verrouillées comptent
  const isCounted = (p: { list_status: string }) => p.list_status === "validated" || p.list_status === "locked";
  const counted = (participants.data ?? []).filter(isCounted).map((p) => p.user_id as string);
  // Une liste refusée ou reprise n'est plus rendue
  const submissions = (participants.data ?? [])
    .filter((p) => p.submitted_at && (p.list_status === "submitted" || isCounted(p)))
    .map((p) => ({ userId: p.user_id as string, submittedAt: p.submitted_at as string, validated: isCounted(p) }));

  const personalityIds = [...new Set(selections.data.map((s) => s.personality_id as string))];
  const people: Personality[] = [];
  // Morts avant la saison d'après leur fiche (import Wikidata, correction d'un admin)
  const knownDeaths = new Map<string, string>();
  if (personalityIds.length) {
    const { data, error } = await readByIds(personalityIds, (batch) =>
      supabase
        .from("personalities")
        .select("id, display_name, last_name, birth_date, death_date, sex, category_id, created_by, personality_nationalities (country_code)")
        .in("id", batch),
    );
    if (error) throw new Error(error.message);
    for (const p of data) {
      if (p.death_date && p.death_date < start) knownDeaths.set(p.id, p.death_date);
      people.push({
        id: p.id,
        displayName: p.display_name,
        lastName: p.last_name,
        birthDate: p.birth_date,
        sex: p.sex,
        categoryId: p.category_id,
        nationalities: (p.personality_nationalities ?? []).map((n: { country_code: string }) => n.country_code),
        createdBy: p.created_by,
      });
    }
  }

  // Votes Cheh de tous les décès en parallèle (avant : un aller-retour par décès, l'un après l'autre)
  const tallies = await Promise.all((events.data ?? []).map((e) => (e.cheh_closes_at ? supabase.rpc("cheh_tally", { p_event_id: e.id }) : { data: null })));
  const deathEvents: DeathEvent[] = [];
  for (const [i, e] of (events.data ?? []).entries()) {
    const t = (tallies[i].data as { yes: number; no: number }[] | null)?.[0];
    deathEvents.push({
      id: e.id,
      personalityId: e.personality_id,
      deathDate: e.death_date,
      recordedAt: e.validated_at,
      announcedDate: e.announced_on,
      relativeEventId: e.relative_event_id,
      modifierCodes: (e.event_modifiers ?? []).map((m: { modifier_code: string }) => m.modifier_code),
      // Pas de vote lancé (ou vote annulé par un admin) : pas de Cheh, même s'il reste des voix
      cheh: t && e.cheh_closes_at ? { yes: t.yes, no: t.no } : null,
      chehAdminChecked: e.cheh_admin_checked,
    });
  }

  const picked = new Set(personalityIds);
  const before = (id: string, personalityId: string, deathDate: string, recordedAt: string | null = null) =>
    deathEvents.push({ id, personalityId, deathDate, recordedAt, announcedDate: null, relativeEventId: null, modifierCodes: [], cheh: null, chehAdminChecked: null });
  for (const e of earlier.data ?? []) if (picked.has(e.personality_id)) before(e.id, e.personality_id, e.death_date, e.validated_at);
  // Un décès saisi dans l'appli l'emporte sur la date de la fiche
  const recorded = new Set(deathEvents.map((e) => e.personalityId));
  for (const [id, date] of knownDeaths) if (!recorded.has(id)) before(`fiche:${id}`, id, date);

  return {
    ruleSetId: season.rule_set_id,
    submissions,
    input: {
      ruleSet: ruleSet.rules,
      chehMode: season.cheh_mode,
      participants: counted,
      validatedAt: Object.fromEntries((participants.data ?? []).map((p) => [p.user_id as string, p.validated_at as string | null])),
      personalities: people,
      selections: selections.data.map((s) => ({
        id: s.id,
        userId: s.user_id,
        personalityId: s.personality_id,
        categoryId: s.category_id,
        nationality: s.nationality,
        isInsider: s.is_insider,
        slot: s.slot,
      })),
      jokers: jokers.data.map((j) => ({
        userId: j.user_id,
        type: j.type,
        targetSelectionId: j.target_selection_id,
        predictedDate: j.predicted_date,
      })),
      events: deathEvents,
      adminAwards: awards.data.map((a) => ({
        userId: a.user_id,
        criterionCode: a.criterion_code,
        awarded: a.awarded,
      })),
      specialAwards: (specialAwards.data ?? []).map((a) => ({ userId: a.user_id, code: a.code, date: a.awarded_on })),
      categoriesCount: (categories.data ?? []).length,
      season: { year: season.year, start, end: parisDay(season.ends_at) },
      today: parisDay(),
      birthdays: Object.fromEntries((birthdays.data ?? []).map((p) => [p.id, p.birth_date])),
    },
  };
}
