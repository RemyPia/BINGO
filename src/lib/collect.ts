// Collecte complète, dans le navigateur de l'admin : viviers Wikidata, notoriété Wikipédia, choix des 20 000.
import { fetchViews } from "./pageviews";
import { OTHERS, quotas, select, shortlist, type Selection } from "./selection";
import { BATCHES, ENDPOINTS, buildQuery, deathRange, parseResults, type PoolRow } from "./wikidata";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** QLever limite le nombre d'appels (429) : on patiente et on réessaie. Le service officiel, trop lent pour les grands pays, vient en dernier. */
async function fetchBatch(query: string) {
  const errors = new Set<string>();
  let pause = 0;
  for (const endpoint of [...Array<string>(6).fill(ENDPOINTS[0]), ENDPOINTS[1]]) {
    if (pause) await wait(pause);
    pause += 5000;
    try {
      const res = await fetch(`${endpoint}?format=json&query=${encodeURIComponent(query)}`, {
        headers: { Accept: "application/sparql-results+json" },
      });
      if (res.ok) return await res.json();
      errors.add(`${new URL(endpoint).host} ${res.status}`);
    } catch (e) {
      errors.add(`${new URL(endpoint).host} : ${(e as Error).message}`);
    }
  }
  throw new Error([...errors].join(", "));
}

/** Un vivier qui échoue arrête tout : les quotas seraient faux et le ménage effacerait trop de fiches. */
export async function collect(on: { log: (line: string) => void; progress: (share: number) => void }): Promise<Selection> {
  const range = deathRange(new Date().toISOString().slice(0, 10));
  const quota = quotas();
  const pool = new Map<string, PoolRow>();
  for (const [i, batch] of BATCHES.entries()) {
    const json = await fetchBatch(buildQuery(batch, range)).catch((e: Error) => {
      throw new Error(`${batch.label} : ${e.message}`);
    });
    const rows = parseResults(json.results.bindings);
    const kept = shortlist(rows, batch.iso ? quota.get(batch.iso)! : OTHERS, batch.reach);
    for (const r of kept) if (!pool.has(r.wikidataId)) pool.set(r.wikidataId, r);
    on.log(`${batch.label} : ${kept.length} candidats`);
    on.progress((0.2 * (i + 1)) / BATCHES.length);
  }
  const rows = [...pool.values()];
  const views = await fetchViews(
    rows.map((r) => r.title),
    (done, total) => on.progress(0.2 + (0.8 * done) / total),
  );
  const silent = rows.filter((r) => !views.has(r.title)).sort((a, b) => b.sitelinks - a.sitelinks);
  if (silent.length) on.log(`${silent.length} pages sans réponse de Wikipédia, comptées à 0 : ${silent.slice(0, 20).map((r) => r.name).join(", ")}`);
  for (const r of rows) r.views = views.get(r.title) ?? 0;
  return select(rows);
}
