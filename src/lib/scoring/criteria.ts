// Points de sélection : chaque critère est évalué sur une liste.
// Les seuils (10 candidats, 12 nationalités…) viennent des params du barème.

import type { AdminAward, Personality, RuleSet, Selection, SelectionCriterion } from "./types";
import { normalizeName } from "../names";

export interface ListEntry {
  selection: Selection;
  person: Personality;
}

type Evaluator = (entries: ListEntry[], params: Record<string, number>, ctx: { categoriesCount: number }) => boolean;

const maxCount = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return Math.max(0, ...counts.values());
};

const categoryOf = (e: ListEntry) => e.selection.categoryId ?? e.person.categoryId;

const lastNameInitial = (p: Personality) => {
  const name = normalizeName(p.lastName || p.displayName.split(" ").slice(-1)[0] || "");
  return name.charAt(0);
};

export const EVALUATORS: Record<string, Evaluator> = {
  girl_power: (e) => e.length > 0 && e.every((x) => x.person.sex === "F"),
  boys_band: (e) => e.length > 0 && e.every((x) => x.person.sex === "M"),
  millesime: (e, p) => maxCount(e.map((x) => x.person.birthDate.slice(0, 4))) >= (p.min ?? 10),
  astrologie: (e) => e.length > 0 && new Set(e.map((x) => x.person.birthDate.slice(5, 7))).size === 1,
  panel: (e, _p, ctx) => ctx.categoriesCount > 0 && new Set(e.map(categoryOf).filter(Boolean)).size >= ctx.categoriesCount,
  nationalisme: (e) => e.length > 0 && new Set(e.flatMap((x) => x.person.nationalities)).size === 1,
  auberge_espagnole: (e, p) => new Set(e.flatMap((x) => x.person.nationalities)).size >= (p.min ?? 12),
  bonne_etoile: (e, p) => maxCount(e.map((x) => x.person.birthDate)) >= (p.min ?? 2),
  cas_k: (e, p) => maxCount(e.map((x) => lastNameInitial(x.person)).filter(Boolean)) >= (p.min ?? 10),
  entresoi: (e, p) => e.length > 0 && new Set(e.map(categoryOf).filter(Boolean)).size <= (p.max ?? 3),
};

export function evaluateCriteria(
  rules: RuleSet,
  entries: ListEntry[],
  categoriesCount: number,
  awards: AdminAward[],
): { awarded: SelectionCriterion[]; warnings: string[] } {
  const awarded: SelectionCriterion[] = [];
  const warnings: string[] = [];
  for (const criterion of rules.criteria) {
    if (criterion.evaluation === "admin") {
      if (awards.some((a) => a.criterionCode === criterion.code && a.awarded)) awarded.push(criterion);
      continue;
    }
    const evaluator = EVALUATORS[criterion.code];
    if (!evaluator) {
      warnings.push(`unknown_criterion:${criterion.code}`);
      continue;
    }
    if (entries.length > 0 && evaluator(entries, criterion.params, { categoriesCount })) awarded.push(criterion);
  }
  return { awarded, warnings };
}
