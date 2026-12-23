// Morts du mois, d'après la catégorie « Décès en [mois] [année] » de Wikipédia en français (page Wikipédia obligatoire, donc)
// et les dates de Wikidata. Lu par la route /api/deces, appelée toutes les heures par la base.
import { normalizeName } from "./names";
import type { Entite } from "./photos-wikidata";
import { categoryFor, neutralDescription } from "./wikidata";

const WIKIPEDIA = "https://fr.wikipedia.org/w/api.php";
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const HEADERS = { "User-Agent": "BingoDeLaMort/2.0 (https://bingodelamort.netlify.app)" };
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « Connu » : autant de consultations en 60 jours, avant sa mort, que les noms les moins consultés de la base. */
export const VUES_MIN = 600;
/** Morts examinés à chaque passage, les derniers ajoutés d'abord : le reste attend l'heure suivante. */
export const PAR_PASSAGE = 150;

export interface Page {
  id: string;
  title: string;
}
export interface Mort {
  wikidata_id: string;
  title: string;
  name: string;
  name_normalized: string;
  birth_date: string | null;
  death_date: string | null;
}
export interface MortInconnu extends Mort {
  sex: "F" | "M" | "X" | null;
  category: string | null;
  description: string | null;
  photo: string | null;
  photo_page: string | null;
  countries: string[];
  views: number;
}

/** Mois en cours et mois précédent (une mort peut s'apprendre plus tard). `day` : AAAA-MM-JJ. */
export function categories(day: string): string[] {
  const [y, m] = day.split("-").map(Number);
  return [[y, m], m === 1 ? [y - 1, 12] : [y, m - 1]].map(([a, b]) => `Catégorie:Décès en ${MOIS[b - 1]} ${a}`);
}

type Valeur = { time?: string; precision?: number; id?: string } | string;
type Declaration = { rank?: string; mainsnak?: { datavalue?: { value: unknown } } };

/** Valeurs retenues par Wikidata : les « préférées » s'il y en a, sinon les normales. */
function valeurs(e: Entite, p: string): Valeur[] {
  const all = ((e.claims?.[p] ?? []) as Declaration[]).filter((c) => c.rank !== "deprecated" && c.mainsnak?.datavalue);
  const best = all.filter((c) => c.rank === "preferred");
  return (best.length ? best : all).map((c) => c.mainsnak!.datavalue!.value as Valeur);
}
const ids = (e: Entite, p: string) => valeurs(e, p).flatMap((v) => (typeof v === "object" && v.id ? [v.id] : []));
/** Date au jour près seulement (précision 11) : « décembre 2026 » ne suffit pas. */
function jour(e: Entite, p: string): string | null {
  const v = valeurs(e, p).find((x) => typeof x === "object" && x.precision === 11);
  return typeof v === "object" && v.time ? v.time.slice(1, 11) : null;
}
const texte = (t?: Record<string, { value: string }>) => (t?.fr ?? t?.mul ?? t?.en)?.value;

/** null : pas une personne (duo, animal…). */
export function lireMort(page: Page, e: Entite): Mort | null {
  if (!ids(e, "P31").includes("Q5")) return null;
  const name = texte(e.labels) ?? page.title.replace(/\s*\([^)]*\)$/, "");
  return { wikidata_id: page.id, title: page.title, name, name_normalized: normalizeName(name), birth_date: jour(e, "P569"), death_date: jour(e, "P570") };
}

/** De quoi créer la fiche en un tap. `iso` : pays Wikidata → code à deux lettres. */
export function lireInconnu(mort: Mort, e: Entite, views: number, iso: Map<string, string>): MortInconnu {
  const genre = ids(e, "P21")[0];
  const file = valeurs(e, "P18")[0];
  const desc = e.descriptions?.fr?.value ?? null;
  return {
    ...mort,
    views,
    sex: genre === "Q6581072" || genre === "Q1052281" ? "F" : genre === "Q6581097" || genre === "Q2449503" ? "M" : genre ? "X" : null,
    category: categoryFor([], desc),
    description: neutralDescription(desc),
    photo: typeof file === "string" ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=300` : null,
    photo_page: typeof file === "string" ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}` : null,
    countries: [...new Set(ids(e, "P27").flatMap((c) => iso.get(c) ?? []))].slice(0, 2),
  };
}

/** Consultations avant la mort : la ruée qui suit ne rend pas célèbre. */
export function vuesAvant(pageviews: Record<string, number | null>, death: string): number {
  return Object.entries(pageviews).reduce((s, [d, n]) => (d < death ? s + (n ?? 0) : s), 0);
}

async function api<T>(url: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${url}?${new URLSearchParams({ ...params, format: "json", formatversion: "2" })}`, { headers: HEADERS, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} : ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`${new URL(url).hostname} : ${json.error.code}`);
  return json as T;
}

const lots = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** Pages de la catégorie, les dernières ajoutées d'abord. */
export async function pagesDuMois(category: string): Promise<Page[]> {
  // Par lots de 50 : dans un lot, l'API trie par numéro de page, mais les lots se suivent du plus récent au plus ancien
  const out: Page[] = [];
  let suite: Record<string, string> = {};
  do {
    const base = { action: "query", generator: "categorymembers", gcmtitle: category, gcmsort: "timestamp", gcmdir: "desc", gcmnamespace: "0", gcmlimit: "50", prop: "pageprops", ppprop: "wikibase_item" };
    const json = await api<{ continue?: Record<string, string>; query?: { pages?: { title: string; pageprops?: { wikibase_item?: string } }[] } }>(WIKIPEDIA, { ...base, ...suite });
    for (const p of json.query?.pages ?? []) if (p.pageprops?.wikibase_item) out.push({ id: p.pageprops.wikibase_item, title: p.title });
    suite = json.continue ?? {};
  } while (suite.gcmcontinue && out.length < 2000);
  return out;
}

export async function entites(list: string[], props = "labels|descriptions|claims"): Promise<Map<string, Entite>> {
  const out = new Map<string, Entite>();
  for (const lot of lots(list, 50)) {
    const { entities } = await api<{ entities?: Record<string, Entite> }>(WIKIDATA, { action: "wbgetentities", ids: lot.join("|"), props, languages: "fr|en|mul" });
    // Une page fusionnée répond sous son nouvel identifiant : on garde celui demandé
    for (const [id, e] of Object.entries(entities ?? {})) out.set(id, e);
  }
  return out;
}

export async function codesPays(qids: string[]): Promise<Map<string, string>> {
  const found = await entites([...new Set(qids)], "claims");
  return new Map([...found].flatMap(([id, e]): [string, string][] => {
    const code = valeurs(e, "P297")[0];
    return typeof code === "string" ? [[id, code]] : [];
  }));
}
export const paysDe = (e: Entite) => ids(e, "P27");

/** Consultations avant la mort, par page. Une page sans réponse de l'API est absente : elle repassera à l'heure suivante. */
export async function notoriete(morts: Mort[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const lot of lots(morts.filter((m) => m.death_date), 14)) {
    const json = await api<{ query?: { pages?: { title: string; pageviews?: Record<string, number | null> }[] } }>(WIKIPEDIA, {
      action: "query",
      prop: "pageviews",
      pvipdays: "60",
      titles: lot.map((m) => m.title).join("|"),
    });
    for (const p of json.query?.pages ?? []) {
      const m = lot.find((x) => x.title === p.title);
      if (m && p.pageviews && Object.keys(p.pageviews).length) out.set(m.wikidata_id, vuesAvant(p.pageviews, m.death_date!));
    }
  }
  return out;
}
