/** Données d'un candidat affiché sur un carton, une liste ou dans le panneau candidat. Partagé serveur / navigateur. */

export type JokerType = "countdown" | "complicite" | "jeando";

export interface PlayerChip {
  id: string;
  pseudo: string;
  avatar: string | null;
}

export interface CandidateView {
  selectionId: string;
  slot: number;
  personalityId: string;
  name: string;
  photo: string | null;
  categoryName: string | null;
  countries: string[];
  birthDate: string;
  sex: "F" | "M" | "X" | null;
  /** Âge au début de la saison (vivant) ou au décès. */
  age: number;
  multiplier: number | null;
  potential: number;
  description: string | null;
  isInsider: boolean;
  /** Emojis jokers affichés sur la case (⌚ sur son propre candidat ; 🤝 et ¿ joués par d'autres). */
  jokers: JokerType[];
  pickers: PlayerChip[];
  /** Nombre de joueurs qui l'ont choisi (peut dépasser les puces visibles avant la révélation). */
  pickCount: number;
  dead: null | {
    eventId: string | null;
    date: string;
    /** Points gagnés par le joueur sur ce décès (dernier calcul). */
    points: number | null;
  };
  /** Rang du décès sur ce carton (couleur du jeton). */
  deathIndex: number;
}

export const JOKER_EMOJI: Record<JokerType, string> = { countdown: "⌚", complicite: "🤝", jeando: "¿" };
export const JOKER_LABEL: Record<JokerType, string> = { countdown: "Compte à rebours", complicite: "Complicité", jeando: "Jeand'O" };

export const fmtPts = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
export const fmtMult = (m: number | null) => (m === null ? "×[m]" : `×${String(m).replace(".", ",")}`);

export { countryName } from "./identity";

export function ageAt(birth: string, ref: string) {
  const b = new Date(birth);
  const r = new Date(ref);
  let a = r.getFullYear() - b.getFullYear();
  if (r.getMonth() < b.getMonth() || (r.getMonth() === b.getMonth() && r.getDate() < b.getDate())) a--;
  return a;
}
