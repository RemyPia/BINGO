// Import de la base de personnalités depuis Wikidata, dans le navigateur de l'admin (appels CORS acceptés).
// 1. Viviers par nationalité (QLever) ; 2. notoriété de chacun = consultations de sa page Wikipédia en français ;
// 3. choix des plus connus selon les quotas (src/lib/selection.ts) ; 4. envoi par paquets au serveur.

export interface WikidataBatch {
  label: string;
  countries?: string[]; // QID des pays de nationalité (aucun : le monde, moins `except`)
  except?: string[];
  iso?: string; // code ISO du pays quand il a son propre quota
  /** Part de cette nationalité (tableau de Rémy, 17 déc. 2026). */
  weight?: number;
  minSitelinks: number;
  /** Vivier examiné : `reach` fois le quota, en commençant par les pages Wikipédia les plus traduites. */
  reach: number;
  from: number; // année de naissance
  to: number;
}

const born = { from: 1915, to: 2006 };
const country = (label: string, qid: string, iso: string, weight: number, minSitelinks: number, reach: number): WikidataBatch => ({ label, countries: [qid], iso, weight, minSitelinks, reach, ...born });

/** Ordre = nationalité retenue pour un binational (il compte une seule fois). */
const QUOTA_BATCHES: WikidataBatch[] = [
  country("France", "Q142", "FR", 290, 2, 2),
  country("Belgique", "Q31", "BE", 6, 3, 5),
  country("Canada", "Q16", "CA", 22, 3, 4),
  country("Royaume-Uni", "Q145", "GB", 37, 15, 2.5),
  country("Italie", "Q38", "IT", 9, 12, 3),
  country("Espagne", "Q29", "ES", 11, 12, 3),
  country("Allemagne", "Q183", "DE", 10, 12, 3),
  country("Brésil", "Q155", "BR", 6, 10, 3),
  country("Japon", "Q17", "JP", 6, 12, 3),
  country("Australie", "Q408", "AU", 5, 12, 3),
  country("Chine", "Q148", "CN", 5, 10, 3),
  country("Suède", "Q34", "SE", 5, 10, 3),
  country("États-Unis", "Q30", "US", 159, 12, 1.7),
  country("Israël", "Q801", "IL", 4, 5, 4),
];

export const BATCHES: WikidataBatch[] = [
  ...QUOTA_BATCHES,
  // Suisse, Luxembourg, Monaco, Maroc, Algérie, Tunisie, Sénégal, Côte d'Ivoire, Cameroun, RD Congo, Mali, Haïti, Liban
  { label: "Autres pays francophones", countries: ["Q39", "Q32", "Q235", "Q1028", "Q262", "Q948", "Q1041", "Q1008", "Q1009", "Q974", "Q912", "Q790", "Q822"], minSitelinks: 5, reach: 1.2, ...born },
  { label: "Reste du monde", except: QUOTA_BATCHES.flatMap((b) => b.countries!), minSitelinks: 25, reach: 2, ...born },
];

// QLever (miroir Wikidata de l'université de Fribourg) : quelques secondes par pays,
// là où le service officiel de Wikidata dépasse son délai de 60 s.
export const ENDPOINTS = ["https://qlever.dev/api/wikidata", "https://query.wikidata.org/sparql"];

const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <http://schema.org/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;

/** Morts des 10 dernières années seulement : au-delà, plus personne ne se fait piéger. */
export const DEAD_YEARS = 10;

export interface DeathRange {
  from: string; // AAAA-MM-JJ
  to: string;
}

export function deathRange(today: string): DeathRange {
  return { from: `${Number(today.slice(0, 4)) - DEAD_YEARS}${today.slice(4).replace("-02-29", "-02-28")}`, to: today };
}

/** Les vivants et les morts de la période, en un seul appel par pays (QLever limite leur nombre). Page Wikipédia en français obligatoire (`title`). */
export function buildQuery(b: WikidataBatch, dead: DeathRange) {
  const ids = (qids: string[]) => qids.map((q) => `wd:${q}`).join(" ");
  const country = b.countries
    ? `VALUES ?in { ${ids(b.countries)} } ?p wdt:P27 ?in .`
    : "";
  const except = b.except ? `MINUS { VALUES ?out { ${ids(b.except)} } ?p wdt:P27 ?out }` : "";
  return `${PREFIXES}SELECT ?p ?birth ?death ?image ?sl ?title ?gender ?label ?labelMul ?labelEn ?desc
  (GROUP_CONCAT(DISTINCT ?iso; separator=",") AS ?isos)
  (GROUP_CONCAT(DISTINCT ?occLabel; separator="|") AS ?occs)
WHERE {
  { SELECT ?p (MIN(?b) AS ?birth) (MIN(?d) AS ?death) (SAMPLE(?img) AS ?image) (MAX(?s) AS ?sl) WHERE {
      ${country}
      ?p wdt:P31 wd:Q5 ; wdt:P569 ?b ; wdt:P18 ?img .
      ?p wikibase:sitelinks ?s . FILTER(?s >= ${b.minSitelinks})
      FILTER(?b >= "${b.from}-01-01T00:00:00Z"^^xsd:dateTime && ?b <= "${b.to}-12-31T23:59:59Z"^^xsd:dateTime)
      OPTIONAL { ?p wdt:P570 ?d }
      FILTER(!BOUND(?d) || (?d >= "${dead.from}T00:00:00Z"^^xsd:dateTime && ?d <= "${dead.to}T23:59:59Z"^^xsd:dateTime))
      ${except}
    } GROUP BY ?p }
  ?page schema:about ?p ; schema:isPartOf <https://fr.wikipedia.org/> ; schema:name ?title .
  OPTIONAL { ?p wdt:P21 ?gender }
  OPTIONAL { ?p wdt:P27 ?c . ?c wdt:P297 ?iso }
  OPTIONAL { ?p wdt:P106 ?occ . ?occ rdfs:label ?occLabel FILTER(lang(?occLabel) = "fr") }
  OPTIONAL { ?p rdfs:label ?label FILTER(lang(?label) = "fr") }
  OPTIONAL { ?p rdfs:label ?labelMul FILTER(lang(?labelMul) = "mul") }
  OPTIONAL { ?p rdfs:label ?labelEn FILTER(lang(?labelEn) = "en") }
  OPTIONAL { ?p schema:description ?desc FILTER(lang(?desc) = "fr") }
}
GROUP BY ?p ?birth ?death ?image ?sl ?title ?gender ?label ?labelMul ?labelEn ?desc`;
}

export interface ImportRow {
  wikidataId: string;
  name: string;
  birthDate: string;
  /** Absente pour les vivants. */
  deathDate?: string;
  sex: "F" | "M" | "X" | null;
  photo: string;
  photoPage: string;
  description: string | null;
  countries: string[];
  category: string | null;
  /** Consultations de la page Wikipédia en français sur 60 jours (0 tant qu'elles ne sont pas lues). */
  views: number;
}

/** Ligne du vivier, avec ce qui sert au choix. */
export interface PoolRow extends ImportRow {
  title: string;
  sitelinks: number;
  footballer: boolean;
}

// Catégories du jeu, déduites des métiers Wikidata (libellés en français). Ordre = priorité.
const CATEGORY_RULES: [string, RegExp][] = [
  ["Religion", /prêtre|évêque|pape|rabbin|imam|religieu|théologien|cardinal|moine|pasteur|archevêque|lama|missionnaire/],
  ["Justice / criminel / victime", /criminel|avocat|juge|magistrat|procureur|policier|terroriste|tueur|escroc|gangster/],
  ["Politique / géopolitique", /politique|politicien|diplomate|militaire|officier|président|ministre|monarque|souverain|roi\b|reine|prince|princesse|syndicaliste|militant|député|sénateur|maire|activiste/],
  ["Sport", /football|joueu|athlète|cycliste|nageu|pilote|boxeu|tennis|basket|rugby|skieu|entraîneu|sporti|judoka|escrimeu|golfeu|handball|gymnaste|alpiniste|navigat|cavalier|lutteu|catcheu|patineu|marathon|sprinteu|haltérophile|karatéka|surfeu|arbitre/],
  ["Musique", /chanteu|musicien|compositeu|rappeu|pianiste|guitariste|batteu|chef d'orchestre|disc-jockey|\bdj\b|parolier|violon|saxophon|producteur de musique|bassiste|organiste|trompettiste|interprète/],
  ["Cinéma / théâtre", /(?<!\p{L})acteu|actrice|comédien|réalisat|cinéaste|scénariste|metteu|humoriste|producteur de cinéma|dramaturge|doubleu|cascadeu/u],
  ["Médias", /journaliste|animat|présentat|chroniqueu|éditorialiste|youtubeu|influenceu|vidéaste|reporter|personnalité de la télévision|producteur de télévision|blogueu|podcasteu/],
  ["Industrie / économie / finance", /entrepreneu|homme d'affaires|femme d'affaires|chef d'entreprise|économiste|banquier|investisseu|industriel|financier|cuisinier|chef cuisinier|pâtissier|dirigeant/],
  ["Sciences / sciences humaines", /physicien|chimiste|mathématicien|biologiste|médecin|scientifique|philosophe|historien|sociologue|astronaute|astronome|chercheu|psych|anthropologue|géographe|linguiste|universitaire|professeu|informaticien|inventeu|explorateu|archéologue|ingénieu|généticien|botaniste|zoologiste|climatologue|chirurgien/],
  ["Autres arts", /écrivain|romancier|poète|peintre|sculpteu|photographe|dessinat|bande dessinée|architecte|styliste|couturier|mode|danseu|mannequin|artiste|illustrat|plasticien|essayiste|auteu|graphiste|designer|chorégraphe|scénographe/],
];

/** D'abord la description (« footballeur français » : son premier métier), plus fiable que l'ordre des métiers Wikidata. */
export function categoryFor(occupations: string[], desc?: string | null): string | null {
  const d = (desc ?? "").toLowerCase().replace(/auteure?s?-comp/g, "comp");
  let best: { cat: string; at: number } | null = null;
  for (const [cat, re] of CATEGORY_RULES) {
    const at = d.search(re);
    if (at >= 0 && (!best || at < best.at)) best = { cat, at };
  }
  if (best) return best.cat;
  const text = occupations.join(" | ").toLowerCase();
  if (!text) return null;
  // Le premier métier listé l'emporte quand plusieurs règles collent
  for (const occ of occupations.map((o) => o.toLowerCase())) {
    for (const [cat, re] of CATEGORY_RULES) if (re.test(occ)) return cat;
  }
  return null;
}

/** Description d'un mort sans rien qui le trahisse : « acteur français (1943-2021) » devient « acteur français ». */
export function neutralDescription(desc: string | null): string | null {
  if (!desc) return null;
  const s = desc
    .replace(/\s*\([^)]*\d{4}[^)]*\)/g, "")
    .replace(/[\s,;]+$/, "")
    .trim();
  return !s || /\d{4}|†|(?<!\p{L})(morte?s?|mourut|meurt|décès|décédée?s?|défunte?s?|feue?|assassinée?s?|tuée?s?|suicidée?s?)(?!\p{L})/iu.test(s) ? null : s;
}

interface SparqlBinding {
  [k: string]: { value: string } | undefined;
}

// Le football américain, australien… reste dans le quota sport, pas dans celui du football
const FOOTBALL = /football(?!\s+(américain|australien|gaélique|canadien))/i;
/** États disparus : gardés seulement si la personne n'a pas d'autre nationalité. */
const FORMER = new Set(["SU", "DD", "CS", "YU", "AN", "ZR"]);

function cleanCountries(isos: string) {
  const all = [...new Set(isos.split(",").filter((c) => /^[A-Z]{2}$/.test(c)))].sort();
  const current = all.filter((c) => !FORMER.has(c));
  return current.length ? current : all;
}

/** Transforme la réponse SPARQL en lignes prêtes à enregistrer (une par personne). */
export function parseResults(bindings: SparqlBinding[]): PoolRow[] {
  const byId = new Map<string, PoolRow>();
  for (const b of bindings) {
    const uri = b.p?.value ?? "";
    const id = uri.split("/").pop() ?? "";
    // Wikidata range de plus en plus de noms sous « mul » (toutes langues) et retire alors le français et l'anglais ;
    // à défaut, le titre de la page Wikipédia, toujours présent
    const name = b.label?.value ?? b.labelMul?.value ?? b.labelEn?.value ?? b.title?.value.replace(/\s*\([^)]*\)$/, "");
    const birth = b.birth?.value?.slice(0, 10);
    const death = b.death?.value?.slice(0, 10);
    const image = b.image?.value;
    if (!id || !name || !birth || !image || /^Q\d+$/.test(name)) continue;
    if (byId.has(id)) continue;
    const gender = b.gender?.value.split("/").pop();
    const file = decodeURIComponent(image.split("Special:FilePath/").pop() ?? "");
    const occupations = (b.occs?.value ?? "").split("|").filter(Boolean);
    const desc = b.desc?.value ?? null;
    const category = categoryFor(occupations, desc);
    byId.set(id, {
      wikidataId: id,
      name,
      birthDate: birth,
      ...(death ? { deathDate: death } : {}),
      sex: gender === "Q6581072" || gender === "Q1052281" ? "F" : gender === "Q6581097" || gender === "Q2449503" ? "M" : gender ? "X" : null,
      photo: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=300`,
      photoPage: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
      description: death ? neutralDescription(desc) : desc,
      countries: cleanCountries(b.isos?.value ?? ""),
      category,
      views: 0,
      title: b.title?.value ?? name,
      sitelinks: Number(b.sl?.value ?? 0),
      footballer: category === "Sport" && [desc ?? "", ...occupations].some((t) => FOOTBALL.test(t)),
    });
  }
  return [...byId.values()];
}
