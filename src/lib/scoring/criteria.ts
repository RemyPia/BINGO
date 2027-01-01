// Points de sélection : chaque critère est évalué sur une liste.
// Les seuils (10 candidats, 12 nationalités…) viennent des params du barème.

import type { AdminAward, Personality, RuleSet, Selection, SelectionCriterion } from "./types";
import { normalizeName } from "../names";

export interface ListEntry {
  selection: Selection;
  person: Personality;
}

/** Ce que la liste seule ne dit pas. `lists` absent (liste en préparation) : les critères qui comparent les listes attendent. */
export interface CriteriaContext {
  categoriesCount: number;
  /** Personnalités déjà mortes avant le début de la saison. */
  zombies?: Set<string>;
  /** Parmi elles, celles dont la mort a été enregistrée une fois cette liste validée : pas de malus Zombie. */
  falseStarts?: Set<string>;
  lists?: {
    /** Nombre de joueurs par personnalité. */
    holders: Map<string, number>;
    /** Dates de naissance du plus jeune et du plus vieux candidat, toutes listes confondues. */
    youngest: string | null;
    oldest: string | null;
  };
}

/**
 * Faux départ : mort avant la saison, mais enregistrée après la validation de la liste. Le joueur ne pouvait plus
 * changer de candidat : pas de malus Zombie (décidé par Rémy le 21 déc. 2026).
 */
export const isFalseStart = (death: { deathDate: string; recordedAt?: string | null }, listValidatedAt: string | null | undefined, seasonStart: string) =>
  death.deathDate < seasonStart && !!death.recordedAt && !!listValidatedAt && Date.parse(death.recordedAt) > Date.parse(listValidatedAt);

/** Vrai / faux, ou un nombre de fois (Zombie : une fois par candidat). */
type Evaluator = (entries: ListEntry[], params: Record<string, number>, ctx: CriteriaContext) => boolean | number;

const maxCount = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return Math.max(0, ...counts.values());
};

/** La personnalité telle que la liste la compte : avec la seule nationalité choisie par le joueur, s'il en a choisi une. */
export function asListed(selection: Selection, person: Personality): Personality {
  const chosen = selection.nationality;
  return chosen && person.nationalities.includes(chosen) ? { ...person, nationalities: [chosen] } : person;
}

export const categoryOf = (e: ListEntry) => e.selection.categoryId ?? e.person.categoryId;

export const lastNameInitial = (p: Personality) => {
  const name = normalizeName(p.lastName || p.displayName.split(" ").slice(-1)[0] || "");
  return name.charAt(0);
};

/**
 * Nationalités représentées quand chaque candidat n'en retient qu'une (double nationalité : on prend celle
 * qui arrange le plus la liste). Couplage biparti : pays → position du candidat retenu.
 */
export function matchNationalities(people: string[][]): Map<string, number> {
  const takenBy = new Map<string, number>();
  const assign = (i: number, seen: Set<string>): boolean => {
    for (const country of people[i]) {
      if (seen.has(country)) continue;
      seen.add(country);
      const other = takenBy.get(country);
      if (other === undefined || assign(other, seen)) {
        takenBy.set(country, i);
        return true;
      }
    }
    return false;
  };
  people.forEach((_, i) => assign(i, new Set()));
  return takenBy;
}

/** Nombre maximum de nationalités représentées. */
export const distinctNationalities = (people: string[][]) => matchNationalities(people).size;

/** Prénom et nom d'un candidat, sans accents ni majuscules (Homophile). */
export function nameParts(p: Personality): { first: string; last: string } {
  const full = p.displayName.trim();
  const last = (p.lastName ?? "").trim();
  const words = full.split(/\s+/);
  const first = last && full.toLowerCase().endsWith(last.toLowerCase()) && full.length > last.length
    ? full.slice(0, full.length - last.length).trim()
    : words.length > 1 ? words[0] : "";
  return { first: normalizeName(first), last: normalizeName(last || (words.length > 1 ? words[words.length - 1] : "")) };
}

const categoriesOf = (e: ListEntry[]) => new Set(e.map(categoryOf).filter(Boolean));

export const EVALUATORS: Record<string, Evaluator> = {
  girl_power: (e) => e.every((x) => x.person.sex === "F"),
  boys_band: (e) => e.every((x) => x.person.sex === "M"),
  millesime: (e, p) => maxCount(e.map((x) => x.person.birthDate.slice(0, 4))) >= (p.min ?? 10),
  astrologie: (e) => new Set(e.map((x) => x.person.birthDate.slice(5, 7))).size === 1,
  panel: (e, _p, ctx) => ctx.categoriesCount > 0 && categoriesOf(e).size >= ctx.categoriesCount,
  nationalisme: (e) => new Set(e.flatMap((x) => x.person.nationalities)).size === 1,
  auberge_espagnole: (e, p) => distinctNationalities(e.map((x) => x.person.nationalities)) >= (p.min ?? 12),
  bonne_etoile: (e, p) => maxCount(e.map((x) => x.person.birthDate)) >= (p.min ?? 2),
  cas_k: (e, p) => maxCount(e.map((x) => lastNameInitial(x.person)).filter(Boolean)) >= (p.min ?? 10),
  entresoi: (e, p) => categoriesOf(e).size > 0 && categoriesOf(e).size <= (p.max ?? 3),
  monomaniaque: (e, p) => categoriesOf(e).size > 0 && categoriesOf(e).size <= (p.max ?? 1),
  homophile: (e, p) => {
    const names = e.map((x) => nameParts(x.person));
    const min = p.min ?? 10;
    return maxCount(names.map((n) => n.first).filter(Boolean)) >= min || maxCount(names.map((n) => n.last).filter(Boolean)) >= min;
  },
  zombie: (e, _p, ctx) => e.filter((x) => ctx.zombies?.has(x.person.id) && !ctx.falseStarts?.has(x.person.id)).length,
  hipster: (e, _p, ctx) => !!ctx.lists && e.every((x) => ctx.lists!.holders.get(x.person.id) === 1),
  midi_zouzous: (e, _p, ctx) => !!ctx.lists?.youngest && e.some((x) => !ctx.zombies?.has(x.person.id) && x.person.birthDate === ctx.lists!.youngest),
  chiffres_lettres: (e, _p, ctx) => !!ctx.lists?.oldest && e.some((x) => !ctx.zombies?.has(x.person.id) && x.person.birthDate === ctx.lists!.oldest),
};

/** Critères qui comparent toutes les listes : calculés quand elles sont validées. */
export const CROSS_LIST_CRITERIA = ["hipster", "midi_zouzous", "chiffres_lettres"];

/** Compte recréé après une liste déjà validée : malus coché par un admin sur « Valider une liste ». */
export const REBOOT = "reboot";

/** Liste soumise après la clôture : posé par la base à la soumission, un admin peut le retirer. */
export const RETARD = "retard";

/** Malus qui ne dépendent pas des candidats : cases de « Valider une liste », retirés après le plafond. */
export const LIST_MALUS: string[] = [REBOOT, RETARD];

export interface AwardedCriterion extends SelectionCriterion {
  /** Total du critère (points × nombre de fois). */
  total: number;
}

export function evaluateCriteria(
  rules: RuleSet,
  entries: ListEntry[],
  ctx: CriteriaContext,
  awards: AdminAward[],
): { awarded: AwardedCriterion[]; warnings: string[] } {
  const awarded: AwardedCriterion[] = [];
  const warnings: string[] = [];
  for (const criterion of rules.criteria) {
    if (criterion.evaluation === "admin") {
      if (awards.some((a) => a.criterionCode === criterion.code && a.awarded)) awarded.push({ ...criterion, total: criterion.points });
      continue;
    }
    const evaluator = EVALUATORS[criterion.code];
    if (!evaluator) {
      warnings.push(`unknown_criterion:${criterion.code}`);
      continue;
    }
    const times = entries.length > 0 ? Number(evaluator(entries, criterion.params, ctx)) : 0;
    if (times > 0) awarded.push({ ...criterion, total: criterion.points * times });
  }
  return { awarded, warnings };
}

/** Total des points de sélection, plafond compris. Reboot et Liste en retard se retirent après le plafond : ils coûtent toujours leurs points. */
export function selectionTotal(rules: RuleSet, awarded: AwardedCriterion[]) {
  const raw = awarded.reduce((acc, c) => acc + c.total, 0);
  const malus = awarded.filter((c) => LIST_MALUS.includes(c.code)).reduce((acc, c) => acc + c.total, 0);
  return { raw, total: rules.selectionCap === null ? raw : Math.min(raw - malus, rules.selectionCap) + malus };
}
