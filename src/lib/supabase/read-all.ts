/**
 * Supabase renvoie 1 000 lignes au plus par lecture, sans prévenir, et refuse les adresses trop longues.
 * Avec 100 joueurs, une saison compte 2 000 candidats : ces lectures passent par ici.
 */

interface Result<T> {
  data: T[] | null;
  error?: { message: string } | null;
  count?: number | null;
}
type Query<T> = PromiseLike<Result<T>> & { range(from: number, to: number): PromiseLike<Result<T>> };

/** data : toujours un tableau, vide en cas d'erreur (jamais une partie des lignes seulement). */
export interface AllRows<T> {
  data: T[];
  error: { message: string } | null;
}

function merge<T>(parts: { data: T[] | null; error?: { message: string } | null }[]): AllRows<T> {
  const error = parts.find((p) => p.error)?.error ?? null;
  return { data: error ? [] : parts.flatMap((p) => p.data ?? []), error };
}

/**
 * Lit toutes les lignes, page par page. La requête doit demander `{ count: "exact" }` et avoir un ordre
 * sans ex æquo (par `id`), sinon une ligne peut manquer d'une page à l'autre.
 */
export async function readAll<T>(query: () => Query<T>): Promise<AllRows<T>> {
  const first = await query();
  const size = first.data?.length ?? 0;
  const total = first.count ?? size;
  if (first.error || !size || size >= total) return merge([first]);
  // La taille d'une page est celle que le serveur vient d'accorder, quel que soit son réglage
  const pages = Array.from({ length: Math.ceil(total / size) - 1 }, (_, i) => query().range((i + 1) * size, (i + 2) * size - 1));
  return merge([first, ...(await Promise.all(pages))]);
}

/** Lit des lignes par identifiants, en plusieurs lots pour que l'adresse reste courte (150 = environ 6 Ko). */
export async function readByIds<T>(ids: string[], query: (batch: string[]) => PromiseLike<Result<T>>, size = 150): Promise<AllRows<T>> {
  const batches = Array.from({ length: Math.ceil(ids.length / size) }, (_, i) => ids.slice(i * size, (i + 1) * size));
  return merge(await Promise.all(batches.map(query)));
}
