// Avancement des bonus de sélection pendant la composition d'une liste :
// où en est chaque critère, et quels candidats y comptent.

import { explain } from "../explications";
import { categoryOf, CROSS_LIST_CRITERIA, lastNameInitial, matchNationalities, LIST_MALUS, nameParts, type ListEntry } from "./criteria";
import type { RuleSet } from "./types";

const LIST_SIZE = 20;

/**
 * obtenu : acquis avec la liste actuelle ; possible : encore jouable avec les places restantes ;
 * hors_portee : il faut remplacer des candidats ; malus : points perdus (Zombie) ;
 * admin : jugé par un admin ; listes : dépend des listes des autres joueurs.
 */
export type ProgressState = "obtenu" | "possible" | "hors_portee" | "malus" | "admin" | "listes";

export interface CriterionProgress {
  code: string;
  label: string;
  description: string | null;
  points: number;
  state: ProgressState;
  done: number;
  target: number;
  /** La cible est un maximum à ne pas dépasser (Entresoi, Monomaniaque). */
  isMax: boolean;
  /** Candidats qui comptent pour ce bonus (identifiants de sélection). */
  ids: string[];
  /** Ce qui les réunit : année, mois, date, pays, lettre ou catégories selon le critère. */
  keys: string[];
}

interface Measure {
  entries: ListEntry[];
  done?: number;
  target: number;
  isMax?: boolean;
  keys?: string[];
}

/** Regroupe les candidats par valeur, du groupe le plus fourni au moins fourni. */
function groups(entries: ListEntry[], key: (e: ListEntry) => string | null | undefined): [string, ListEntry[]][] {
  const map = new Map<string, ListEntry[]>();
  for (const e of entries) {
    const k = key(e);
    if (k) map.set(k, [...(map.get(k) ?? []), e]);
  }
  return [...map].sort((a, b) => b[1].length - a[1].length);
}

const biggest = (entries: ListEntry[], target: number, key: (e: ListEntry) => string | null | undefined): Measure => {
  const top = groups(entries, key)[0];
  return { entries: top?.[1] ?? [], target, keys: top ? [top[0]] : [] };
};

const atMost = (entries: ListEntry[], max: number): Measure => {
  const cats = groups(entries, categoryOf);
  return { entries: cats.slice(0, max).flatMap((c) => c[1]), done: cats.length, target: max, isMax: true, keys: cats.map((c) => c[0]) };
};

type Measurer = (entries: ListEntry[], params: Record<string, number>, categories: string[]) => Measure;

const MEASURES: Record<string, Measurer> = {
  girl_power: (e) => ({ entries: e.filter((x) => x.person.sex === "F"), target: LIST_SIZE }),
  boys_band: (e) => ({ entries: e.filter((x) => x.person.sex === "M"), target: LIST_SIZE }),
  millesime: (e, p) => biggest(e, p.min ?? 10, (x) => x.person.birthDate.slice(0, 4)),
  astrologie: (e) => biggest(e, LIST_SIZE, (x) => x.person.birthDate.slice(5, 7)),
  bonne_etoile: (e, p) => biggest(e, p.min ?? 2, (x) => x.person.birthDate.slice(0, 10)),
  cas_k: (e, p) => biggest(e, p.min ?? 10, (x) => lastNameInitial(x.person)),
  panel: (e, _p, categories) => {
    const cats = groups(e, categoryOf);
    return { entries: cats.flatMap((c) => c[1]), done: cats.length, target: categories.length, keys: cats.map((c) => c[0]) };
  },
  // Une double nationalité fait perdre le bonus : seuls les candidats à nationalité unique comptent
  nationalisme: (e) => biggest(e, LIST_SIZE, (x) => (x.person.nationalities.length === 1 ? x.person.nationalities[0] : null)),
  auberge_espagnole: (e, p) => {
    const taken = matchNationalities(e.map((x) => x.person.nationalities));
    return { entries: [...taken.values()].map((i) => e[i]), target: p.min ?? 12, keys: [...taken.keys()] };
  },
  // Même prénom ou même nom : le groupe le plus fourni des deux
  homophile: (e, p) => {
    const byFirst = biggest(e, p.min ?? 10, (x) => nameParts(x.person).first);
    const byLast = biggest(e, p.min ?? 10, (x) => nameParts(x.person).last);
    return byLast.entries.length >= byFirst.entries.length ? byLast : byFirst;
  },
  entresoi: (e, p) => atMost(e, p.max ?? 3),
  monomaniaque: (e, p) => atMost(e, p.max ?? 1),
};

export function criteriaProgress(rules: RuleSet, entries: ListEntry[], ctx: { categories: string[]; zombies: Set<string> }): CriterionProgress[] {
  const free = Math.max(0, LIST_SIZE - entries.length);
  return rules.criteria.flatMap((c): CriterionProgress[] => {
    // Ne dépend pas de la liste : rien à montrer pendant la composition
    if (LIST_MALUS.includes(c.code)) return [];
    const base = {
      code: c.code,
      label: c.label,
      description: explain(c.code, c.params, (c as typeof c & { description?: string | null }).description ?? null),
      points: c.points,
      done: 0,
      target: 0,
      isMax: false,
      ids: [] as string[],
      keys: [] as string[],
    };
    if (c.evaluation === "admin") return [{ ...base, state: "admin" }];
    if (CROSS_LIST_CRITERIA.includes(c.code)) return [{ ...base, state: "listes" }];
    if (c.code === "zombie") {
      // Un malus par candidat déjà mort : ne s'affiche que s'il coûte des points
      const ids = entries.filter((e) => ctx.zombies.has(e.person.id)).map((e) => e.selection.id);
      return ids.length ? [{ ...base, state: "malus", points: c.points * ids.length, done: ids.length, ids }] : [];
    }
    const measure = MEASURES[c.code]?.(entries, c.params, ctx.categories);
    if (!measure) return [];
    const done = measure.done ?? measure.entries.length;
    const { target, isMax = false } = measure;
    const state: ProgressState = isMax
      ? done > target
        ? "hors_portee"
        : free === 0 && done > 0
          ? "obtenu"
          : "possible"
      : target > 0 && done >= target
        ? "obtenu"
        : done + free < target
          ? "hors_portee"
          : "possible";
    return [{ ...base, state, done, target, isMax, ids: measure.entries.map((e) => e.selection.id), keys: measure.keys ?? [] }];
  });
}
