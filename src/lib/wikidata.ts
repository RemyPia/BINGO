// Import unique de la base de personnalités depuis Wikidata.
// La requête part du navigateur de l'admin (Wikidata accepte les appels CORS),
// puis les lignes sont envoyées par paquets au serveur qui les enregistre.

export interface WikidataBatch {
  label: string;
  country?: string; // QID du pays de nationalité
  iso?: string; // code ISO du pays, mis en premier dans les nationalités
  minSitelinks: number;
  from: number; // année de naissance
  to: number;
}

/** Personnalités avec photo et date de naissance, filtrées par notoriété (nombre de pages Wikipédia). */
export const BATCHES: WikidataBatch[] = [
  { label: "France", country: "Q142", iso: "FR", minSitelinks: 22, from: 1915, to: 2006 },
  { label: "Belgique", country: "Q31", iso: "BE", minSitelinks: 18, from: 1915, to: 2006 },
  { label: "Suisse", country: "Q39", iso: "CH", minSitelinks: 25, from: 1915, to: 2006 },
  { label: "Canada", country: "Q16", iso: "CA", minSitelinks: 45, from: 1915, to: 2006 },
  { label: "États-Unis", country: "Q30", iso: "US", minSitelinks: 75, from: 1915, to: 2006 },
  { label: "Royaume-Uni", country: "Q145", iso: "GB", minSitelinks: 60, from: 1915, to: 2006 },
  { label: "Allemagne", country: "Q183", iso: "DE", minSitelinks: 60, from: 1915, to: 2006 },
  { label: "Italie", country: "Q38", iso: "IT", minSitelinks: 60, from: 1915, to: 2006 },
  { label: "Espagne", country: "Q29", iso: "ES", minSitelinks: 60, from: 1915, to: 2006 },
  { label: "Portugal", country: "Q45", iso: "PT", minSitelinks: 60, from: 1915, to: 2006 },
  { label: "Brésil", country: "Q155", iso: "BR", minSitelinks: 70, from: 1915, to: 2006 },
  { label: "Argentine", country: "Q414", iso: "AR", minSitelinks: 70, from: 1915, to: 2006 },
  { label: "Maroc", country: "Q1028", iso: "MA", minSitelinks: 35, from: 1915, to: 2006 },
  { label: "Algérie", country: "Q262", iso: "DZ", minSitelinks: 35, from: 1915, to: 2006 },
  { label: "Sénégal", country: "Q1041", iso: "SN", minSitelinks: 35, from: 1915, to: 2006 },
  { label: "Russie", country: "Q159", iso: "RU", minSitelinks: 80, from: 1915, to: 2006 },
  { label: "Japon", country: "Q17", iso: "JP", minSitelinks: 80, from: 1915, to: 2006 },
  { label: "Monde (très connus)", minSitelinks: 100, from: 1915, to: 2006 },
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

/** Sans `dead` : les vivants. Avec : les morts de cette période. */
export function buildQuery(b: WikidataBatch, dead?: DeathRange) {
  const country = b.country ? `?p wdt:P27 wd:${b.country} .` : "";
  return `${PREFIXES}SELECT ?p ?birth ${dead ? "?death " : ""}?image ?sl ?gender ?label ?labelEn ?desc
  (GROUP_CONCAT(DISTINCT ?iso; separator=",") AS ?isos)
  (GROUP_CONCAT(DISTINCT ?occLabel; separator="|") AS ?occs)
WHERE {
  { SELECT ?p (MIN(?b) AS ?birth) ${dead ? "(MIN(?d) AS ?death) " : ""}(SAMPLE(?img) AS ?image) (MAX(?s) AS ?sl) WHERE {
      ${country}
      ?p wdt:P31 wd:Q5 ; wdt:P569 ?b ; wdt:P18 ?img .
      ?p wikibase:sitelinks ?s . FILTER(?s >= ${b.minSitelinks})
      FILTER(?b >= "${b.from}-01-01T00:00:00Z"^^xsd:dateTime && ?b <= "${b.to}-12-31T23:59:59Z"^^xsd:dateTime)
      ${
        dead
          ? `?p wdt:P570 ?d . FILTER(?d >= "${dead.from}T00:00:00Z"^^xsd:dateTime && ?d <= "${dead.to}T23:59:59Z"^^xsd:dateTime)`
          : "FILTER NOT EXISTS { ?p wdt:P570 ?d }"
      }
    } GROUP BY ?p }
  OPTIONAL { ?p wdt:P21 ?gender }
  OPTIONAL { ?p wdt:P27 ?c . ?c wdt:P297 ?iso }
  OPTIONAL { ?p wdt:P106 ?occ . ?occ rdfs:label ?occLabel FILTER(lang(?occLabel) = "fr") }
  OPTIONAL { ?p rdfs:label ?label FILTER(lang(?label) = "fr") }
  OPTIONAL { ?p rdfs:label ?labelEn FILTER(lang(?labelEn) = "en") }
  OPTIONAL { ?p schema:description ?desc FILTER(lang(?desc) = "fr") }
}
GROUP BY ?p ?birth ${dead ? "?death " : ""}?image ?sl ?gender ?label ?labelEn ?desc`;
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
  sitelinks: number;
}

// Catégories du jeu, déduites des métiers Wikidata (libellés en français). Ordre = priorité.
const CATEGORY_RULES: [string, RegExp][] = [
  ["Religion", /prêtre|évêque|pape|rabbin|imam|religieu|théologien|cardinal|moine|pasteur|archevêque|lama|missionnaire/],
  ["Justice / criminel / victime", /criminel|avocat|juge|magistrat|procureur|policier|terroriste|tueur|escroc|gangster/],
  ["Politique / géopolitique", /politique|politicien|diplomate|militaire|officier|président|ministre|monarque|souverain|roi\b|reine|prince|princesse|syndicaliste|militant|député|sénateur|maire|activiste/],
  ["Sport", /football|joueu|athlète|cycliste|nageu|pilote|boxeu|tennis|basket|rugby|skieu|entraîneu|sporti|judoka|escrimeu|golfeu|handball|gymnaste|alpiniste|navigat|cavalier|lutteu|catcheu|patineu|marathon|sprinteu|haltérophile|karatéka|surfeu|arbitre/],
  ["Musique", /chanteu|musicien|compositeu|rappeu|pianiste|guitariste|batteu|chef d'orchestre|disc-jockey|\bdj\b|parolier|violon|saxophon|producteur de musique|bassiste|organiste|trompettiste|interprète/],
  ["Cinéma / théâtre", /acteu|actrice|comédien|réalisat|cinéaste|scénariste|metteu|humoriste|producteur de cinéma|dramaturge|doubleu|cascadeu/],
  ["Médias", /journaliste|animat|présentat|chroniqueu|éditorialiste|youtubeu|influenceu|vidéaste|reporter|personnalité de la télévision|producteur de télévision|blogueu|podcasteu/],
  ["Industrie / économie / finance", /entrepreneu|homme d'affaires|femme d'affaires|chef d'entreprise|économiste|banquier|investisseu|industriel|financier|cuisinier|chef cuisinier|pâtissier|dirigeant/],
  ["Sciences / sciences humaines", /physicien|chimiste|mathématicien|biologiste|médecin|scientifique|philosophe|historien|sociologue|astronaute|astronome|chercheu|psych|anthropologue|géographe|linguiste|universitaire|professeu|informaticien|inventeu|explorateu|archéologue|ingénieu|généticien|botaniste|zoologiste|climatologue|chirurgien/],
  ["Autres arts", /écrivain|romancier|poète|peintre|sculpteu|photographe|dessinat|bande dessinée|architecte|styliste|couturier|mode|danseu|mannequin|artiste|illustrat|plasticien|essayiste|auteu|graphiste|designer|chorégraphe|scénographe/],
];

export function categoryFor(occupations: string[]): string | null {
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

/** Transforme la réponse SPARQL en lignes prêtes à enregistrer (une par personne). */
export function parseResults(bindings: SparqlBinding[]): ImportRow[] {
  const byId = new Map<string, ImportRow>();
  for (const b of bindings) {
    const uri = b.p?.value ?? "";
    const id = uri.split("/").pop() ?? "";
    const name = b.label?.value ?? b.labelEn?.value;
    const birth = b.birth?.value?.slice(0, 10);
    const death = b.death?.value?.slice(0, 10);
    const image = b.image?.value;
    if (!id || !name || !birth || !image || /^Q\d+$/.test(name)) continue;
    if (byId.has(id)) continue;
    const gender = b.gender?.value.split("/").pop();
    const file = decodeURIComponent(image.split("Special:FilePath/").pop() ?? "");
    const occupations = (b.occs?.value ?? "").split("|").filter(Boolean);
    byId.set(id, {
      wikidataId: id,
      name,
      birthDate: birth,
      ...(death ? { deathDate: death } : {}),
      sex: gender === "Q6581072" || gender === "Q1052281" ? "F" : gender === "Q6581097" || gender === "Q2449503" ? "M" : gender ? "X" : null,
      photo: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=300`,
      photoPage: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
      description: death ? neutralDescription(b.desc?.value ?? null) : (b.desc?.value ?? null),
      countries: (b.isos?.value ?? "").split(",").filter((c) => /^[A-Z]{2}$/.test(c)),
      category: categoryFor(occupations),
      sitelinks: Number(b.sl?.value ?? 0),
    });
  }
  return [...byId.values()];
}
