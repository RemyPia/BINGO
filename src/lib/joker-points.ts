import type { JokerType } from "./carton-types";

/** Un décès met parfois un jour ou deux à être confirmé : un Bernadette n'est affiché perdu qu'après ce délai. */
const DELAI_JOURS = 2;

/**
 * Points d'un joker posé, d'après le dernier calcul. null : pas encore joué, rien à afficher.
 * `scored` : points de la ligne du calcul pour ce joker (absente tant qu'il n'a rien donné).
 */
export function jokerPoints(j: { type: JokerType; predictedDate: string | null; deathDate: string | null }, scored: number | undefined, today: string): number | null {
  // Jeand'O : il annule les points d'un autre, son auteur ne gagne rien
  if (j.type === "jeando") return null;
  if (scored !== undefined) return scored;
  if (j.type !== "countdown" || !j.predictedDate) return null;
  // Bernadette : mort un autre jour, ou date passée sans décès
  if (j.deathDate) return j.deathDate === j.predictedDate ? null : 0;
  const limite = new Date(`${j.predictedDate}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + DELAI_JOURS);
  return today > limite.toISOString().slice(0, 10) ? 0 : null;
}

/** Total des jokers déjà joués. null : aucun pour l'instant. */
export function jokersTotal(jokers: { points: number | null }[]): number | null {
  const played = jokers.filter((j) => j.points !== null);
  return played.length ? played.reduce((s, j) => s + j.points!, 0) : null;
}
