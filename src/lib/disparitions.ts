// Morts du mois, d'après la catégorie « Décès en [mois] [année] » de Wikipédia en français (page Wikipédia obligatoire, donc)
// et les dates de Wikidata. Lu par la route /api/deces, appelée toutes les 4 heures par la base.
import { normalizeName } from "./names";
import type { Entite } from "./photos-wikidata";

const WIKIPEDIA = "https://fr.wikipedia.org/w/api.php";
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const HEADERS = { "User-Agent": "BingoDeLaMort/2.0 (https://bingodelamort.netlify.app)" };
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Morts examinés à chaque passage, les derniers ajoutés d'abord : le reste attend le passage suivant. */
export const PAR_PASSAGE = 150;

/** Fenêtre de l'API Wikipédia, en jours : une mort plus ancienne ne peut plus être mesurée. */
const FENETRE = 60;
/** Il faut au moins une semaine de consultations avant la mort pour juger. */
const JOURS_MIN = 7;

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
/** Décès : au jour près seulement (précision 11), « décembre 2026 » ne suffit pas. */
function jour(e: Entite, p: string): string | null {
  const v = valeurs(e, p).find((x) => typeof x === "object" && x.precision === 11);
  return typeof v === "object" && v.time ? v.time.slice(1, 11) : null;
}
/** Naissance : à défaut du jour, le 1er janvier de l'année (comme dans la base), pour avoir un âge. */
function naissance(e: Entite): string | null {
  const annee = valeurs(e, "P569").find((x) => typeof x === "object" && (x.precision ?? 0) >= 9);
  return jour(e, "P569") ?? (typeof annee === "object" && annee.time ? `${annee.time.slice(1, 5)}-01-01` : null);
}
const texte = (t?: Record<string, { value: string }>) => (t?.fr ?? t?.mul ?? t?.en)?.value;

/** null : pas une personne (duo, animal…). */
export function lireMort(page: Page, e: Entite): Mort | null {
  if (!ids(e, "P31").includes("Q5")) return null;
  const name = texte(e.labels) ?? page.title.replace(/\s*\([^)]*\)$/, "");
  return { wikidata_id: page.id, title: page.title, name, name_normalized: normalizeName(name), birth_date: naissance(e), death_date: jour(e, "P570") };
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

export interface AMesurer {
  wikidata_id: string;
  title: string;
  death_date: string;
}

/** Consultations avant la mort, ramenées à 60 jours. La ruée qui suit la mort ne compte pas. null : pas assez de jours. */
export function vuesAvant(pageviews: Record<string, number | null>, death: string): number | null {
  // Les jours sans aucune consultation, ou pas encore publiés, sont « null » : avant la mort, c'est zéro
  const avant = Object.entries(pageviews).filter(([d]) => d < death);
  if (avant.length < JOURS_MIN) return null;
  return Math.round((avant.reduce((s, [, n]) => s + (n ?? 0), 0) / avant.length) * FENETRE);
}

/** Notoriété en France, à peu près : consultations de la page Wikipédia en français. Une page sans réponse est absente du résultat. */
export async function notoriete(morts: AMesurer[]): Promise<{ wikidata_id: string; views: number }[]> {
  const out: { wikidata_id: string; views: number }[] = [];
  for (const lot of lots(morts, 14)) {
    const json = await api<{ query?: { normalized?: { from: string; to: string }[]; pages?: { title: string; pageviews?: Record<string, number | null> }[] } }>(WIKIPEDIA, {
      action: "query",
      prop: "pageviews",
      pvipdays: String(FENETRE),
      titles: lot.map((m) => m.title).join("|"),
    });
    const demande = new Map((json.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of json.query?.pages ?? []) {
      const m = lot.find((x) => x.title === (demande.get(p.title) ?? p.title));
      const views = m && p.pageviews ? vuesAvant(p.pageviews, m.death_date) : null;
      if (m && views !== null) out.push({ wikidata_id: m.wikidata_id, views });
    }
  }
  return out;
}

export async function entites(list: string[]): Promise<Map<string, Entite>> {
  const out = new Map<string, Entite>();
  for (const lot of lots(list, 50)) {
    const { entities } = await api<{ entities?: Record<string, Entite> }>(WIKIDATA, { action: "wbgetentities", ids: lot.join("|"), props: "labels|claims", languages: "fr|en|mul" });
    // Une page fusionnée répond sous son nouvel identifiant : on garde celui demandé
    for (const [id, e] of Object.entries(entities ?? {})) out.set(id, e);
  }
  return out;
}
