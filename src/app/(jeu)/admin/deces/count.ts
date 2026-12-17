/** Nombre de listes par saison. */
export function countBySeason(rows: { season_id: string }[]) {
  const n: Record<string, number> = {};
  for (const r of rows) n[r.season_id] = (n[r.season_id] ?? 0) + 1;
  return n;
}
