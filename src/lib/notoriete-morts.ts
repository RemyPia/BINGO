// Notoriété des morts récents, pour ne garder que les gens assez connus dans le Hall of Fame. Écrite par /api/deces.
// Rangée dans le stockage du site (Netlify Blobs), pas dans la base ; elle est gardée d'une mise en ligne à l'autre.
import { getStore } from "@netlify/blobs";

/** Identifiant Wikidata -> consultations de la page Wikipédia en français dans les 60 jours avant la mort. */
export type Notorietes = Record<string, number>;

const CLE = "morts";
const store = () => getStore({ name: "notoriete-morts", consistency: "strong" });

export async function lireNotorietes(): Promise<Notorietes> {
  return ((await store().get(CLE, { type: "json" })) as Notorietes | null) ?? {};
}

export async function ecrireNotorietes(n: Notorietes): Promise<void> {
  await store().setJSON(CLE, n);
}
