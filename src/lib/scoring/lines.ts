// Lignes du carton (4 colonnes × 5 lignes), pour l'événement spécial Quine et les succès Quine / Double quine.

export const COLUMNS = 4;
export const CELLS = 20;
export const lineOf = (slot: number) => Math.floor((slot - 1) / COLUMNS);

/**
 * Lignes complétées, dans l'ordre où elles le sont. `deaths` : décès de la saison, triés par date. `covered` : cases des
 * candidats morts avant la saison (Zombie, Éjaculateur précoce) ; elles comptent, mais une ligne se complète toujours
 * par un décès de la saison : une ligne de morts d'avant la saison ne donne rien.
 */
export function completedLines<T>(deaths: { slot?: number; date: string; item: T }[], covered: (number | undefined)[]) {
  const counts = new Map<number, number>();
  for (const slot of covered) if (slot) counts.set(lineOf(slot), (counts.get(lineOf(slot)) ?? 0) + 1);
  const done: { line: number; date: string; item: T }[] = [];
  for (const d of deaths) {
    if (!d.slot) continue;
    const line = lineOf(d.slot);
    const n = (counts.get(line) ?? 0) + 1;
    counts.set(line, n);
    if (n === COLUMNS) done.push({ line, date: d.date, item: d.item });
  }
  return done;
}
