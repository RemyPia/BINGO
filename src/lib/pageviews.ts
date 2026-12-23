// Notoriété : consultations de la page Wikipédia en français sur 60 jours.
// L'API en donne une douzaine par appel et laisse parfois des pages sans réponse : elles repassent dans la file.

const API = "https://fr.wikipedia.org/w/api.php";
const PER_CALL = 14;
const PARALLEL = 3;
const MAX_TRIES = 12;
/** À partir de là, peu de pages par appel et une pause : l'API finit par répondre. */
const SLOW_AFTER = 3;
const SLOW_PER_CALL = 3;

interface ViewsResponse {
  error?: { code: string };
  query?: {
    normalized?: { from: string; to: string }[];
    pages?: { title: string; missing?: boolean; pageviews?: Record<string, number | null> }[];
  };
}

// Les résultats sont gardés dans le navigateur : un import interrompu reprend où il en était
// (« 2 » : l'ancien cache comptait à 0 les pages sans réponse)
const CACHE = "bingo-import-consultations-2";
const CACHE_DAYS = 7;

function readCache(): Map<string, number> {
  try {
    const { at, views } = JSON.parse(localStorage.getItem(CACHE) ?? "{}");
    if (Date.now() - at < CACHE_DAYS * 86_400_000) return new Map(Object.entries(views));
  } catch {
    // Stockage indisponible ou illisible : on repart de zéro
  }
  return new Map();
}

function writeCache(views: Map<string, number>) {
  try {
    localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), views: Object.fromEntries(views) }));
  } catch {
    // Pas de place : l'import continue, sans reprise possible
  }
}

export function clearViewsCache() {
  try {
    localStorage.removeItem(CACHE);
  } catch {
    // Rien à effacer
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Une page restée sans réponse est absente du résultat (jamais comptée à 0 : une star passerait pour une inconnue). */
export async function fetchViews(titles: string[], onProgress?: (done: number, total: number) => void): Promise<Map<string, number>> {
  const wanted = new Set(titles);
  const all = [...wanted];
  const views = new Map([...readCache()].filter(([title]) => wanted.has(title)));
  const queue = all.filter((title) => !views.has(title)).map((title) => ({ title, tries: 0 }));
  let pause = 0;
  let failures = 0;
  let saved = views.size;

  async function worker() {
    while (queue.length) {
      if (pause > Date.now()) await wait(pause - Date.now());
      const tries = queue[0]?.tries ?? 0;
      const slow = tries >= SLOW_AFTER;
      const batch = queue.splice(0, slow ? SLOW_PER_CALL : PER_CALL);
      if (!batch.length) return;
      if (slow) await wait(500 * (tries - SLOW_AFTER + 1));
      let json: ViewsResponse | null = null;
      try {
        const res = await fetch(`${API}?action=query&format=json&formatversion=2&origin=*&prop=pageviews&pvipdays=60&titles=${encodeURIComponent(batch.map((b) => b.title).join("|"))}`);
        if (res.ok) json = (await res.json()) as ViewsResponse;
        // Trop d'appels : tout le monde attend
        else if (res.status === 429 || res.status === 503) pause = Date.now() + 1000 * Math.min(60, Number(res.headers.get("retry-after")) || 5);
      } catch {
        // Réseau : on réessaie
      }
      if (!json?.query) {
        if (++failures > 60) throw new Error("Wikipédia ne répond plus, relance l'import dans quelques minutes");
        await wait(1000);
        queue.push(...batch);
        continue;
      }
      failures = 0;
      const original = new Map((json.query.normalized ?? []).map((n) => [n.to, n.from]));
      const found = new Map<string, number>();
      for (const p of json.query.pages ?? []) {
        const total = p.pageviews ? Object.values(p.pageviews).reduce<number>((s, n) => s + (n ?? 0), 0) : p.missing ? 0 : null;
        if (total !== null) found.set(original.get(p.title) ?? p.title, total);
      }
      for (const b of batch) {
        const n = found.get(b.title);
        if (n !== undefined) views.set(b.title, n);
        else if (b.tries + 1 < MAX_TRIES) queue.push({ title: b.title, tries: b.tries + 1 });
      }
      if (views.size - saved >= 1000) {
        saved = views.size;
        writeCache(views);
      }
      onProgress?.(views.size, all.length);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  writeCache(views);
  return views;
}
