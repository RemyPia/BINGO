// Page Bernadette : dates pariées à venir, de la plus proche à la plus lointaine. Fonctions pures.

export interface Bernadette {
  id: string;
  /** Date pariée (AAAA-MM-JJ). */
  date: string;
  personalityId: string;
  name: string;
  photo: string | null;
  birthDate: string;
  playerId: string;
  pseudo: string;
  avatar: string | null;
}

/**
 * Prochain Bernadette (plusieurs si des joueurs ont parié sur le même jour), puis les suivants.
 * Un Bernadette disparaît le lendemain de sa date, ou dès que son candidat est mort : il est joué.
 */
export function bernadettesAVenir(all: Bernadette[], dead: Set<string>, today: string): { prochains: Bernadette[]; suivants: Bernadette[] } {
  const list = all
    .filter((b) => b.date >= today && !dead.has(b.personalityId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.pseudo.localeCompare(b.pseudo, "fr") || a.id.localeCompare(b.id));
  const first = list[0]?.date;
  return { prochains: list.filter((b) => b.date === first), suivants: list.filter((b) => b.date !== first) };
}

/** Jours entre deux dates AAAA-MM-JJ. */
export const joursAvant = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

/** « Aujourd'hui », « Demain », « Dans 12 jours » */
export function dansCombien(date: string, today: string): string {
  const n = joursAvant(date, today);
  return n <= 0 ? "Aujourd'hui" : n === 1 ? "Demain" : `Dans ${n} jours`;
}

/** « 1er mars », « 12 janvier » ; en court : « 12 janv. » */
export function jourMois(date: string, month: "long" | "short" = "long"): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  return `${day === 1 ? "1er" : day} ${d.toLocaleDateString("fr-FR", { month, timeZone: "UTC" })}`;
}
