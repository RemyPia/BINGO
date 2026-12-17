import { countryName } from "./identity";

export interface StatPerson {
  id: string;
  sex: "F" | "M" | "X" | null;
  nationalities: string[];
}

/** Pourcentages entiers dont la somme fait toujours 100 (plus forts restes). */
export function percents(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map((c) => (c * 100) / total);
  const out = exact.map(Math.floor);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  exact
    .map((e, i) => ({ i, rest: e - out[i] }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, missing)
    .forEach(({ i }) => out[i]++);
  return out;
}

/** Chaque personnalité compte une fois, même choisie par plusieurs joueurs. */
const unique = (people: StatPerson[]) => [...new Map(people.map((p) => [p.id, p])).values()];

/** Hommes, femmes, et « Autre » seulement s'il y en a. Les fiches sans sexe renseigné sont ignorées. */
export function genderShares(people: StatPerson[]) {
  const list = unique(people);
  const groups = [
    { key: "M" as const, label: "Hommes" },
    { key: "F" as const, label: "Femmes" },
    { key: "X" as const, label: "Autre" },
  ]
    .map((g) => ({ ...g, count: list.filter((p) => p.sex === g.key).length }))
    .filter((g) => g.key !== "X" || g.count > 0);
  if (!groups.some((g) => g.count)) return [];
  const pct = percents(groups.map((g) => g.count));
  return groups.map((g, i) => ({ ...g, percent: pct[i] }));
}

/** Pays du plus au moins représenté. Un binational compte dans ses deux pays. */
export function nationalityCounts(people: StatPerson[]) {
  const counts = new Map<string, number>();
  for (const p of unique(people)) for (const c of new Set(p.nationalities)) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts]
    .map(([code, count]) => ({ code, name: countryName(code), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}
