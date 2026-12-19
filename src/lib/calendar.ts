// Calendrier de la saison : clôture et révélation des listes, échéances des jokers.
// Fonctions pures, utilisables côté serveur comme dans les tests.
import type { JokerType } from "./carton-types";
import { parisMoment } from "./dates";

export interface SeasonDates {
  submission_deadline: string | null;
  reveal_at: string | null;
  complicite_deadline: string | null;
  jeando_deadline: string | null;
}

const future = (iso: string | null, now: number) => !!iso && new Date(iso).getTime() > now;

/**
 * La liste peut-elle encore bouger ? Brouillon : jusqu'à la clôture des listes.
 * Refusée : jusqu'à la révélation, le temps de la corriger. Toujours en mode démo.
 */
export function listEditable(status: string | null | undefined, season: SeasonDates, demo: boolean, now = Date.now()): boolean {
  const st = status ?? "draft";
  if (st !== "draft" && st !== "refused") return false;
  if (demo) return true;
  const limit = st === "draft" ? season.submission_deadline : season.reveal_at;
  return !limit || new Date(limit).getTime() > now;
}

/** Échéance de chaque joker. Bernadette, Crève et Complicité : premiers jokers (10 janvier). Jeand'O : ensuite (20 janvier). */
export function jokerDeadlines(season: SeasonDates): Record<JokerType, string | null> {
  const first = season.complicite_deadline;
  return { countdown: first, creve: first, complicite: first, jeando: season.jeando_deadline };
}

export interface Countdown {
  label: string;
  /** « Le 31 décembre à 23h59 », « Bernadette et Complicité jusqu'au 10 janvier à 23h59 » */
  detail: string;
  until: string;
  href?: string;
}

const JOKERS: [JokerType, string][] = [
  ["countdown", "Bernadette"],
  ["creve", "Crève, salaud.e !"],
  ["complicite", "Complicité"],
];

const join = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l.at(-1)}` : l[0]);

/**
 * Prochaine échéance à afficher en compte à rebours, dans l'ordre de la saison :
 * clôture des listes → révélation des listes → premiers jokers → Jeand'O.
 * Une échéance de jokers disparaît une fois ses jokers joués. `left` : jokers qu'il reste à jouer, par type.
 */
export function nextCountdown(season: SeasonDates, left: Record<JokerType, number>, now = Date.now()): Countdown | null {
  if (future(season.submission_deadline, now)) {
    return { label: "Clôture des listes", detail: `Le ${parisMoment(season.submission_deadline!)}`, until: season.submission_deadline!, href: "/ma-liste" };
  }
  if (future(season.reveal_at, now)) {
    return { label: "Révélation des listes", detail: `Le ${parisMoment(season.reveal_at!)}`, until: season.reveal_at! };
  }
  const deadlines = jokerDeadlines(season);
  if (future(deadlines.complicite, now)) {
    const open = JOKERS.filter(([t]) => left[t] > 0).map(([, l]) => l);
    if (open.length) {
      return { label: "Premiers jokers", detail: `${join(open)} jusqu'au ${parisMoment(deadlines.complicite!)}`, until: deadlines.complicite!, href: "/jokers" };
    }
  }
  // Le Jeand'O n'ouvre qu'après la clôture des premiers jokers
  if (!future(deadlines.complicite, now) && future(deadlines.jeando, now) && left.jeando > 0) {
    return { label: "Jeand'O", detail: `Jusqu'au ${parisMoment(deadlines.jeando!)}`, until: deadlines.jeando!, href: "/jokers" };
  }
  return null;
}
