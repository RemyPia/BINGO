// Notoriété des morts récents, pour ne garder que les gens assez connus dans le Hall of Fame. Écrite par /api/deces.
// Rangée dans le stockage du site (Netlify Blobs), pas dans la base ; elle est gardée d'une mise en ligne à l'autre.
import { getStore } from "@netlify/blobs";

/** Identifiant Wikidata -> consultations de la page Wikipédia en français dans les 60 jours avant la mort. */
export type Notorietes = Record<string, number>;

const CLE = "morts";
const store = () => getStore("notoriete-morts");

/** Le module de Netlify réessaie 5 fois, 5 s à chaque fois, avant d'abandonner : sans limite, la page tournait dans le vide. */
function limite<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const trop = new Promise<never>((_, non) => {
    t = setTimeout(() => non(new Error(`stockage Netlify muet après ${ms} ms`)), ms);
  });
  return Promise.race([p, trop]).finally(() => clearTimeout(t));
}

export async function lireNotorietes(ms = 1500): Promise<Notorietes> {
  return ((await limite(store().get(CLE, { type: "json" }), ms)) as Notorietes | null) ?? {};
}

export async function ecrireNotorietes(n: Notorietes): Promise<void> {
  await limite(store().setJSON(CLE, n), 10_000);
}
