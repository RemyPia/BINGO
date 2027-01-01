import "server-only";
import { createClient } from "./supabase/server";
import { cache } from "react";
import { getRuleSet, type Season } from "./data";
import { gardeCourte } from "./garde-courte";
import { ageAt, findAgeBracket } from "./scoring/engine";
import { asListed, CROSS_LIST_CRITERIA, evaluateCriteria, isFalseStart, selectionTotal, type ListEntry } from "./scoring/criteria";
import { bonusDetail } from "./bonus-detail";
import { explain } from "./explications";
import { criteriaProgress, type CriterionProgress } from "./scoring/progress";
import { isLateDraft, MALUS_RETARD } from "./calendar";
import { parisDay, parisLabel } from "./dates";
import type { AdminAward, RuleSet } from "./scoring/types";

export type ListStatus = "draft" | "submitted" | "refused" | "validated" | "locked";

export interface Category {
  id: string;
  name: string;
}

export interface Candidate {
  selectionId: string | null;
  slot: number | null;
  personalityId: string;
  name: string;
  lastName: string | null;
  birthDate: string;
  age: number;
  sex: "F" | "M" | "X" | null;
  categoryId: string | null;
  categoryName: string | null;
  nationalities: string[];
  /** Nationalité retenue par le joueur (candidat à plusieurs nationalités). */
  chosenNationality: string | null;
  photo: string | null;
  description: string | null;
  isInsider: boolean;
  isPrivate: boolean;
  deathDate: string | null;
  /** Mort avant la saison, enregistrée après la validation de la liste : pas de malus Zombie. */
  falseStart: boolean;
  createdByPlayer: boolean;
  multiplier: number | null;
  points: number;
}

export interface Participant {
  status: ListStatus;
  submittedAt: string | null;
  validatedAt: string | null;
  rejectionReason: string | null;
}

/** Date de référence pour l'âge des candidats : début de la saison. */
export function seasonRefDate(season: Season) {
  return parisDay(season.starts_at);
}

/** Multiplicateur d'âge et points potentiels d'un candidat (base × tranche d'âge). */
export function potential(rules: RuleSet | null, birthDate: string, refDate: string) {
  const age = ageAt(birthDate, refDate);
  if (!rules) return { age, multiplier: null, points: 0 };
  const bracket = findAgeBracket(rules.ageBrackets, age);
  const multiplier = bracket?.multiplier ?? null;
  return { age, multiplier, points: Math.round(rules.basePoints * (multiplier ?? 1) * 10) / 10 };
}

/** Les mêmes pour tous : gardées une minute. */
const categories = gardeCourte(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order");
  return { valeur: (data ?? []) as Category[], complet: !error && !!data?.length };
});
export const getCategories = cache((): Promise<Category[]> => categories("actives"));

const PERSON_FIELDS =
  "id, display_name, last_name, birth_date, death_date, sex, category_id, photo_path, description, is_private, created_by, personality_nationalities (country_code)";

interface PersonRow {
  id: string;
  display_name: string;
  last_name: string | null;
  birth_date: string;
  /** Mort connue par la fiche. Celles survenues en cours de saison passent par events. */
  death_date: string | null;
  sex: "F" | "M" | "X" | null;
  category_id: string | null;
  photo_path: string | null;
  description: string | null;
  is_private: boolean;
  created_by: string | null;
  personality_nationalities: { country_code: string }[];
}

/** Décès confirmés parmi ces personnalités (`until` : jusqu'à ce jour inclus). */
async function confirmedDeaths(ids: string[], until?: string) {
  const deaths = new Map<string, string>();
  /** Instant où chaque décès a été confirmé. */
  const recorded = new Map<string, string | null>();
  if (!ids.length) return { deaths, recorded };
  const supabase = await createClient();
  let query = supabase.from("events").select("personality_id, death_date, validated_at").eq("status", "confirmed").in("personality_id", ids);
  if (until) query = query.lte("death_date", until);
  const { data } = await query;
  for (const e of data ?? []) {
    deaths.set(e.personality_id, e.death_date);
    recorded.set(e.personality_id, e.validated_at);
  }
  return { deaths, recorded };
}

const isRevealed = (status: ListStatus) => status === "validated" || status === "locked";

function toCandidate(
  p: PersonRow,
  ctx: { rules: RuleSet | null; refDate: string; categories: Map<string, string>; deaths: Map<string, string> },
  sel?: { id: string; slot: number; category_id: string | null; nationality: string | null; is_insider: boolean },
): Candidate {
  const pot = potential(ctx.rules, p.birth_date, ctx.refDate);
  // Dans une liste, c'est le joueur qui choisit la catégorie : rien tant qu'il ne l'a pas fait
  const categoryId = sel ? sel.category_id : p.category_id;
  return {
    selectionId: sel?.id ?? null,
    slot: sel?.slot ?? null,
    personalityId: p.id,
    name: p.display_name,
    lastName: p.last_name,
    birthDate: p.birth_date,
    age: pot.age,
    sex: p.sex,
    categoryId,
    categoryName: categoryId ? (ctx.categories.get(categoryId) ?? null) : null,
    nationalities: (p.personality_nationalities ?? []).map((n) => n.country_code),
    chosenNationality: sel?.nationality ?? null,
    photo: p.photo_path,
    description: p.description,
    isInsider: sel?.is_insider ?? false,
    isPrivate: p.is_private,
    deathDate: ctx.deaths.get(p.id) ?? null,
    falseStart: false,
    createdByPlayer: p.created_by !== null,
    multiplier: pot.multiplier,
    points: pot.points,
  };
}

/**
 * Liste complète d'un joueur (lue avec ses droits : la sienne, ou toutes pour un admin).
 * Un candidat mort avant la saison passe pour vivant tant que la liste n'est pas validée : c'est au joueur de
 * le savoir (Zombie). `showZombies` : écran de validation des admins.
 */
export async function getFullList(season: Season, userId: string, { showZombies = false } = {}) {
  const supabase = await createClient();
  const [ruleSet, cats, part, sels] = await Promise.all([
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    getCategories(),
    supabase
      .from("season_participants")
      .select("list_status, submitted_at, validated_at, rejection_reason")
      .eq("season_id", season.id)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("selections")
      .select(`id, slot, category_id, nationality, is_insider, personalities (${PERSON_FIELDS})`)
      .eq("season_id", season.id)
      .eq("user_id", userId)
      .order("slot"),
  ]);
  const rows = (sels.data ?? []) as unknown as {
    id: string;
    slot: number;
    category_id: string | null;
    nationality: string | null;
    is_insider: boolean;
    personalities: PersonRow;
  }[];
  const rules = ruleSet?.rules ?? null;
  const categories = new Map(cats.map((c) => [c.id, c.name]));
  const { deaths, recorded } = await confirmedDeaths(rows.map((r) => r.personalities.id), parisDay(season.ends_at));
  const start = seasonRefDate(season);
  const reveal = showZombies || isRevealed((part.data?.list_status as ListStatus) ?? "draft");
  for (const { personalities: p } of rows) {
    if (!deaths.has(p.id) && p.death_date && p.death_date < start) deaths.set(p.id, p.death_date);
    if (!reveal && (deaths.get(p.id) ?? start) < start) deaths.delete(p.id);
  }
  const ctx = { rules, refDate: seasonRefDate(season), categories, deaths };
  const candidates = rows.map((r) => {
    const c = toCandidate(r.personalities, ctx, r);
    const falseStart = !!c.deathDate && isFalseStart({ deathDate: c.deathDate, recordedAt: recorded.get(c.personalityId) }, part.data?.validated_at, start);
    return { ...c, falseStart };
  });
  const participant: Participant = {
    status: (part.data?.list_status as ListStatus) ?? "draft",
    submittedAt: part.data?.submitted_at ?? null,
    validatedAt: part.data?.validated_at ?? null,
    rejectionReason: part.data?.rejection_reason ?? null,
  };
  return { candidates, participant, rules, categories: cats };
}

/** Message du joueur aux admins, joint à sa liste (lisible par lui et les admins seulement). */
export async function getListMessage(season: Season, userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("list_messages").select("message").eq("season_id", season.id).eq("user_id", userId).maybeSingle();
  return (data?.message as string | undefined) ?? null;
}

/** Avancement de la liste d'un joueur : statut, nombre de candidats, motif d'un refus. */
export async function getListProgress(season: Season, userId: string) {
  const supabase = await createClient();
  const [{ data: part }, { count }] = await Promise.all([
    supabase.from("season_participants").select("list_status, rejection_reason").eq("season_id", season.id).eq("user_id", userId).maybeSingle(),
    supabase.from("selections").select("id", { count: "exact", head: true }).eq("season_id", season.id).eq("user_id", userId),
  ]);
  const status = (part?.list_status as ListStatus) ?? "draft";
  return { status, count: count ?? 0, revealed: isRevealed(status), rejectionReason: (part?.rejection_reason as string | null) ?? null };
}
export type ListProgress = Awaited<ReturnType<typeof getListProgress>>;

/** Où en est la liste d'un joueur, en une ligne : « 14 / 20 · à rendre avant le 10 janvier ». */
export async function getListSummary(season: Season, userId: string) {
  const { status, count } = await getListProgress(season, userId);
  if (status === "submitted") return "Soumise, en attente de validation";
  if (isRevealed(status)) return "Validée";
  const limit = isLateDraft(status, season) ? ` · en retard, −${MALUS_RETARD} points` : season.submission_deadline ? ` · à rendre avant le ${parisLabel(season.submission_deadline)}` : "";
  return `${status === "refused" ? "Refusée, à corriger" : `${count} / 20`}${limit}`;
}

const toEntries = (candidates: Candidate[]): ListEntry[] =>
  candidates.map((c) => {
    const selection = {
      id: c.selectionId ?? c.personalityId,
      userId: "",
      personalityId: c.personalityId,
      categoryId: c.categoryId,
      nationality: c.chosenNationality,
      isInsider: c.isInsider,
    };
    const person = {
      id: c.personalityId,
      displayName: c.name,
      lastName: c.lastName,
      birthDate: c.birthDate,
      sex: c.sex,
      categoryId: c.categoryId,
      nationalities: c.nationalities,
    };
    return { selection, person: asListed(selection, person) };
  });

/** Candidats déjà morts avant le début de la saison (Faux départ exclu). */
const zombiesOf = (candidates: Candidate[], seasonStart: string) =>
  new Set(candidates.filter((c) => c.deathDate && c.deathDate < seasonStart && !c.falseStart).map((c) => c.personalityId));

/** Avancement de chaque bonus de sélection, pour composer sa liste. */
export function selectionProgress(rules: RuleSet | null, candidates: Candidate[], categories: Category[], seasonStart: string): CriterionProgress[] {
  if (!rules) return [];
  return criteriaProgress(rules, toEntries(candidates), { categories: categories.map((c) => c.id), zombies: zombiesOf(candidates, seasonStart) });
}

/**
 * Points de sélection d'une liste, avec le détail des critères obtenus. Les critères qui comparent toutes
 * les listes (Hipster, Midi les zouzous, Des chiffres et des lettres) n'arrivent qu'au calcul des points.
 */
export function selectionPoints(rules: RuleSet | null, candidates: Candidate[], categoriesCount: number, seasonStart: string, awards: AdminAward[] = []) {
  if (!rules) return { total: 0, awarded: [] as { code: string; label: string; points: number }[] };
  const entries = toEntries(candidates);
  const { awarded } = evaluateCriteria(rules, entries, { categoriesCount, zombies: zombiesOf(candidates, seasonStart) }, awards);
  return { total: selectionTotal(rules, awarded).total, awarded: awarded.map((c) => ({ code: c.code, label: c.label, points: c.total })) };
}

export interface ObtainedBonus {
  code: string;
  label: string;
  description: string | null;
  /** Ce qui réunit les candidats : « Année 1945 », « Lettre K »… */
  detail: string | null;
  points: number;
}

/**
 * Bonus et malus de sélection acquis par une liste validée (Profil joueur), dans l'ordre du barème. Lus sur la liste et les
 * décisions des admins ; ceux qui comparent toutes les listes viennent du dernier calcul des points.
 */
export function obtainedBonuses(
  rules: RuleSet,
  candidates: Candidate[],
  categories: Category[],
  seasonStart: string,
  { awards, scored }: { awards: AdminAward[]; scored: string[] },
): { items: ObtainedBonus[]; total: number } {
  const { awarded } = evaluateCriteria(rules, toEntries(candidates), { categoriesCount: categories.length, zombies: zombiesOf(candidates, seasonStart) }, awards);
  const progress = new Map(selectionProgress(rules, candidates, categories, seasonStart).map((b) => [b.code, b]));
  const byCode = new Map(awarded.map((c) => [c.code, c]));
  for (const c of rules.criteria) if (CROSS_LIST_CRITERIA.includes(c.code) && scored.includes(c.code)) byCode.set(c.code, { ...c, total: c.points });
  const all = rules.criteria.flatMap((c) => byCode.get(c.code) ?? []);
  const { total } = selectionTotal(rules, all);
  const items = all.map((c) => {
    const b = progress.get(c.code);
    return {
      code: c.code,
      label: c.label,
      description: explain(c.code, c.params, (c as typeof c & { description?: string | null }).description ?? null),
      detail: b?.state === "obtenu" ? bonusDetail(b, categories) : null,
      points: c.total,
    };
  });
  return { items, total };
}

/** Ce que la liste seule ne dit pas : bonus accordés par un admin, et critères retenus au dernier calcul des points. */
export async function getBonusDecisions(seasonId: string, userId: string) {
  const supabase = await createClient();
  const scoredPromise = supabase
    .from("score_runs")
    .select("id")
    .eq("season_id", seasonId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
    .then(async ({ data: run }) => {
      if (!run) return [];
      const { data } = await supabase.from("scores").select("detail").eq("score_run_id", run.id).eq("user_id", userId).eq("kind", "selection").maybeSingle();
      return ((data?.detail as { criteria?: string[] } | undefined)?.criteria ?? []) as string[];
    });
  const [{ data: rows }, scored] = await Promise.all([
    supabase.from("selection_bonus_awards").select("criterion_code, awarded").eq("season_id", seasonId).eq("user_id", userId),
    scoredPromise,
  ]);
  const awards: AdminAward[] = (rows ?? []).map((a) => ({ userId, criterionCode: a.criterion_code, awarded: a.awarded }));
  return { awards, scored };
}

/**
 * Recherche de personnalités pour « Ajouter un candidat ». Rien ne signale celles mortes avant la saison (Zombie) ;
 * celles mortes depuis son début restent marquées décédées et ne s'ajoutent pas.
 */
export async function searchPersonalities(
  season: Season,
  opts: { q?: string; categoryId?: string; age?: string; nat?: string; sort?: string; limit?: number },
) {
  const supabase = await createClient();
  const [ruleSet, cats] = await Promise.all([
    season.rule_set_id ? getRuleSet(season.rule_set_id) : Promise.resolve(null),
    getCategories(),
  ]);
  const fields = opts.nat === "FR" ? PERSON_FIELDS.replace("personality_nationalities (", "personality_nationalities!inner (") : PERSON_FIELDS;
  let query = supabase.from("personalities").select(fields).eq("is_active", true);
  const q = opts.q?.trim();
  if (q) {
    const norm = q
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .trim();
    query = query.ilike("name_normalized", `%${norm.replace(/\s+/g, "%")}%`);
  }
  if (opts.categoryId) query = query.eq("category_id", opts.categoryId);
  if (opts.nat === "FR") query = query.eq("personality_nationalities.country_code", "FR");
  // Tranches d'âge au début de la saison
  const ref = new Date(seasonRefDate(season));
  const born = (years: number) => new Date(ref.getFullYear() - years, ref.getMonth(), ref.getDate()).toISOString().slice(0, 10);
  const AGES: Record<string, [number, number]> = { "0-39": [0, 39], "40-59": [40, 59], "60-79": [60, 79], "80-89": [80, 89], "90+": [90, 130] };
  const range = opts.age ? AGES[opts.age] : undefined;
  if (range) query = query.lte("birth_date", born(range[0])).gt("birth_date", born(range[1] + 1));
  if (opts.sort === "age") query = query.order("birth_date", { ascending: true });
  else if (opts.sort === "jeunes") query = query.order("birth_date", { ascending: false });
  else if (opts.sort === "az") query = query.order("display_name");
  // Par défaut (et avant le tri par points) : les plus connus d'abord
  else query = query.order("notoriety", { ascending: false }).order("display_name");
  const { data } = await query.limit(opts.nat === "etranger" ? 200 : (opts.limit ?? 40));
  let rows = (data ?? []) as unknown as PersonRow[];
  if (opts.nat === "etranger") rows = rows.filter((r) => !r.personality_nationalities.some((n) => n.country_code === "FR")).slice(0, opts.limit ?? 40);
  const { deaths } = await confirmedDeaths(rows.map((r) => r.id));
  const start = seasonRefDate(season);
  for (const p of rows) {
    if (!deaths.has(p.id) && p.death_date) deaths.set(p.id, p.death_date);
    if ((deaths.get(p.id) ?? start) < start) deaths.delete(p.id);
  }
  const ctx = { rules: ruleSet?.rules ?? null, refDate: seasonRefDate(season), categories: new Map(cats.map((c) => [c.id, c.name])), deaths };
  let results = rows.map((r) => toCandidate(r, ctx));
  if (opts.sort === "points") results = results.sort((a, b) => b.points - a.points);
  return { results, categories: cats };
}

/** Nombre de joueurs ayant choisi chaque personnalité (listes visibles par le lecteur). */
export async function pickCounts(seasonId: string, personalityIds: string[]) {
  const counts = new Map<string, number>();
  if (!personalityIds.length) return counts;
  const supabase = await createClient();
  const { data } = await supabase.from("selections").select("personality_id").eq("season_id", seasonId).in("personality_id", personalityIds);
  for (const s of data ?? []) counts.set(s.personality_id, (counts.get(s.personality_id) ?? 0) + 1);
  return counts;
}

export function formatMult(m: number | null) {
  return m === null ? "×?" : `×${String(m).replace(".", ",")}`;
}

export function formatPts(n: number) {
  return String(n).replace(".", ",");
}
