// Photos proposées pour les fiches sans photo : recherche sur Wikidata depuis le navigateur de l'admin (appels CORS acceptés).
// Rien n'est enregistré ici : l'admin valide chaque photo.
import { normalizeName } from "./names";

const API = "https://www.wikidata.org/w/api.php";

export interface Cherche {
  id: string;
  name: string;
  birthDate: string;
}
export interface Proposition {
  photo: string;
  /** Date de naissance identique au jour près ; sinon l'année seulement, à vérifier. */
  sure: boolean;
  /** Nom et description Wikidata, pour vérifier que c'est la bonne personne. */
  qui: string;
}

type Claim = { rank?: string; mainsnak?: { datavalue?: { value: unknown } } };
export interface Entite {
  id: string;
  labels?: Record<string, { value: string }>;
  descriptions?: Record<string, { value: string }>;
  claims?: Record<string, Claim[]>;
}

/** « Dave - Wouter Levenbach » se cherche en entier, puis morceau par morceau ; les surnoms entre guillemets sont retirés. */
export function variantes(name: string): string[] {
  const net = name.replace(/["«“][^"»”]*["»”]/g, " ").replace(/\s+/g, " ").trim();
  const sansDoublon = net.split(" ").filter((m, i, t) => m !== t[i - 1]).join(" ");
  return [...new Set([name.trim(), net, sansDoublon, ...net.split(/\s+[-–]\s+/)])].filter((v) => normalizeName(v).length >= 3).slice(0, 5);
}

const valeurs = (e: Entite, p: string) =>
  (e.claims?.[p] ?? [])
    .filter((c) => c.rank !== "deprecated" && c.mainsnak?.datavalue)
    .sort((a, b) => Number(b.rank === "preferred") - Number(a.rank === "preferred"))
    .map((c) => c.mainsnak!.datavalue!.value);

/** Première personne née le même jour ; à défaut, la seule née la même année. Homonymes d'un autre âge écartés. */
export function choisir(birthDate: string, entites: Entite[]): Proposition | null {
  const humains = entites.filter((e) => valeurs(e, "P31").some((v) => (v as { id?: string }).id === "Q5"));
  const naissances = (e: Entite) => valeurs(e, "P569").map((v) => (v as { time: string }).time.slice(1, 11));
  const jour = humains.filter((e) => naissances(e).includes(birthDate));
  const annee = humains.filter((e) => naissances(e).some((d) => d.slice(0, 4) === birthDate.slice(0, 4)));
  // 1er janvier : souvent une date inconnue, saisie par défaut
  const sure = jour.length === 1 && !birthDate.endsWith("-01-01");
  const e = jour.length === 1 ? jour[0] : jour.length === 0 && annee.length === 1 ? annee[0] : null;
  const fichier = e && (valeurs(e, "P18")[0] as string | undefined);
  if (!e || !fichier) return null;
  const texte = (t?: Record<string, { value: string }>) => (t?.fr ?? t?.mul ?? t?.en)?.value;
  return {
    photo: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fichier)}?width=500`,
    sure,
    qui: [texte(e.labels) ?? e.id, texte(e.descriptions)].filter(Boolean).join(", "),
  };
}

async function api<T>(params: Record<string, string>): Promise<T> {
  for (let essai = 0; ; essai++) {
    const res = await fetch(`${API}?${new URLSearchParams({ ...params, format: "json", formatversion: "2", origin: "*" })}`);
    if (res.ok) {
      const json = await res.json();
      if (!json.error) return json as T;
    }
    if (essai === 2) throw new Error("wikidata");
    await new Promise((r) => setTimeout(r, 1500 * (essai + 1)));
  }
}

export async function chercherPhoto(p: Cherche): Promise<Proposition | null> {
  const ids = new Set<string>();
  for (const v of variantes(p.name)) {
    const [noms, texte] = await Promise.all([
      api<{ search?: { id: string }[] }>({ action: "wbsearchentities", search: v, language: "fr", uselang: "fr", type: "item", limit: "10" }),
      api<{ query?: { search: { title: string }[] } }>({ action: "query", list: "search", srsearch: `${v.replace(/[":]/g, " ")} haswbstatement:P31=Q5`, srlimit: "10" }),
    ]);
    for (const h of noms.search ?? []) ids.add(h.id);
    for (const h of texte.query?.search ?? []) ids.add(h.title);
  }
  if (!ids.size) return null;
  const { entities } = await api<{ entities?: Record<string, Entite> }>({
    action: "wbgetentities",
    ids: [...ids].slice(0, 50).join("|"),
    props: "labels|descriptions|claims",
    languages: "fr|en|mul",
  });
  return choisir(p.birthDate, Object.values(entities ?? {}));
}
