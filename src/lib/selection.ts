// Choix des personnalités importées : les plus consultées sur Wikipédia en français, par quota de nationalité.
import { BATCHES, type PoolRow } from "./wikidata";
import { normalizeName } from "./names";

export const TARGET = 20_000;
/** Places gardées pour les nationalités sans quota. */
export const OTHERS = 2_000;
/** Maximum par pays parmi elles, pour varier. */
export const OTHER_COUNTRY_MAX = 200;
/** Parts maximales, dans chaque nationalité. Les footballeurs comptent aussi dans le sport. */
export const SPORT_MAX = 0.25;
export const FOOTBALL_MAX = 0.05;

export const OTHER = "autres";

/** Quotas par code ISO, au plus fort reste : leur somme fait exactement `total`. */
export function quotas(total = TARGET - OTHERS): Map<string, number> {
  const rows = BATCHES.filter((b) => b.iso && b.weight).map((b) => ({ iso: b.iso!, weight: b.weight! }));
  const sum = rows.reduce((s, r) => s + r.weight, 0);
  const parts = rows.map((r) => ({ iso: r.iso, exact: (r.weight / sum) * total }));
  let left = total - parts.reduce((s, p) => s + Math.floor(p.exact), 0);
  const extra = new Set<string>();
  for (const p of [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1))) if (left-- > 0) extra.add(p.iso);
  return new Map(parts.map((p) => [p.iso, Math.floor(p.exact) + (extra.has(p.iso) ? 1 : 0)]));
}

const PRIORITY = BATCHES.filter((b) => b.iso).map((b) => b.iso!);

/** Nationalité sur laquelle une personne est comptée (une seule, même pour un binational). */
export function quotaCountry(countries: string[]): string {
  return PRIORITY.find((iso) => countries.includes(iso)) ?? OTHER;
}

/** La base garde 2 nationalités : celle du quota passe en tête pour ne jamais être coupée. */
export function mainCountryFirst(countries: string[]): string[] {
  const main = quotaCountry(countries);
  return [...countries].sort((a, b) => Number(b === main) - Number(a === main));
}

/** Vivier dont on va lire la notoriété : évite d'interroger Wikipédia pour des gens qui n'ont aucune chance. */
export function shortlist(rows: PoolRow[], quota: number, reach: number): PoolRow[] {
  const max = { foot: quota * FOOTBALL_MAX * reach, sport: quota * SPORT_MAX * reach, other: quota * reach };
  const n = { foot: 0, sport: 0, other: 0 };
  return [...rows]
    .sort((a, b) => b.sitelinks - a.sitelinks)
    .filter((r) => {
      const kind = r.footballer ? "foot" : r.category === "Sport" ? "sport" : "other";
      return n[kind]++ < max[kind];
    });
}

const byFame = (a: PoolRow, b: PoolRow) => b.views - a.views || b.sitelinks - a.sitelinks;

/** Les `quota` plus connus, en limitant le sport et le football. */
function pick(rows: PoolRow[], quota: number, countryMax = Infinity): PoolRow[] {
  const sportMax = Math.round(quota * SPORT_MAX);
  const footMax = Math.round(quota * FOOTBALL_MAX);
  const perCountry = new Map<string, number>();
  const out: PoolRow[] = [];
  let sport = 0;
  let foot = 0;
  for (const r of [...rows].sort(byFame)) {
    if (out.length >= quota) break;
    const isSport = r.category === "Sport";
    if (isSport && (sport >= sportMax || (r.footballer && foot >= footMax))) continue;
    const c = r.countries[0] ?? "";
    if ((perCountry.get(c) ?? 0) >= countryMax) continue;
    perCountry.set(c, (perCountry.get(c) ?? 0) + 1);
    if (isSport) sport++;
    if (r.footballer) foot++;
    out.push(r);
  }
  return out;
}

export interface Selection {
  rows: PoolRow[];
  counts: { country: string; wanted: number; got: number }[];
}

/** Sélection finale. Une place non pourvue par une nationalité passe aux autres nationalités. */
export function select(pool: PoolRow[]): Selection {
  // Une même personne (identifiant, ou nom + naissance) ne compte qu'une fois
  const ids = new Set<string>();
  const groups = new Map<string, PoolRow[]>();
  for (const r of [...pool].sort(byFame)) {
    const key = `${normalizeName(r.name)}|${r.birthDate}`;
    if (!r.countries.length || !normalizeName(r.name) || ids.has(r.wikidataId) || ids.has(key)) continue;
    ids.add(r.wikidataId).add(key);
    const c = quotaCountry(r.countries);
    const group = groups.get(c);
    if (group) group.push(r);
    else groups.set(c, [r]);
  }
  const rows: PoolRow[] = [];
  const counts: Selection["counts"] = [];
  for (const [iso, wanted] of quotas()) {
    const got = pick(groups.get(iso) ?? [], wanted);
    rows.push(...got);
    counts.push({ country: iso, wanted, got: got.length });
  }
  const wanted = TARGET - rows.length;
  const others = pick(groups.get(OTHER) ?? [], wanted, OTHER_COUNTRY_MAX);
  rows.push(...others);
  counts.push({ country: OTHER, wanted, got: others.length });
  return { rows, counts };
}
