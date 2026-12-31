/** Données d'un candidat affiché sur un carton, une liste ou dans le panneau candidat. Partagé serveur / navigateur. */

export type JokerType = "countdown" | "complicite" | "jeando" | "creve";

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
  /** Emojis jokers affichés sur la case (⌚ et 😡 sur son propre candidat ; 🤝 et ¿ joués par d'autres, ¿ seulement après le décès). */
  jokers: JokerType[];
  pickers: PlayerChip[];
  /** Nombre de joueurs qui l'ont choisi (peut dépasser les puces visibles avant la révélation). */
  pickCount: number;
  dead: null | {
    eventId: string | null;
    date: string;
    /** Zombie : mort avant la saison, avec le malus (pas un Précoce). Jeton rouge à part. */
    zombie?: boolean;
    /** Points gagnés par le joueur sur ce décès (dernier calcul). */
    points: number | null;
  };
  /** Rang du décès sur ce carton, Zombies à part (couleur du jeton). */
  deathIndex: number;
}

/** Détail d'un décès dans la fiche : circonstances, points rapportés, vote Cheh. */
export interface DeathDetail {
  /** Tranche d'âge et circonstances retenues dans le calcul. */
  tags: { code: string; label: string; x: number }[];
  /** null : pas de vote. `closesAt` null : vote clos. */
  cheh: null | { closesAt: string | null; myVote: boolean | null; yes: number; players: number; threshold: number };
  /** Points rapportés à qui l'avait, sans les bonus propres à un joueur (jokers, En famille…). null : personne n'en a gagné. */
  earned: number | null;
}

/** Page du décès : ce que chaque joueur a gagné. */
export interface DeathLine {
  userId: string;
  pseudo: string;
  avatar: string | null;
  points: number;
  formula: string;
  me: boolean;
}

export const JOKER_EMOJI: Record<JokerType, string> = { countdown: "⌚", complicite: "🤝", jeando: "¿", creve: "😡" };
export const JOKER_LABEL: Record<JokerType, string> = { countdown: "Le Bernadette", complicite: "Complicité", jeando: "Syndrome Jeand'O", creve: "Crève, salaud.e !" };
/** Jokers posés sur sa propre liste (les autres visent la liste d'un autre joueur). */
export const OWN_LIST_JOKERS: JokerType[] = ["countdown", "creve"];

/** Décès qui comptent pour le joueur : pendant la saison. Un Zombie ou un Précoce (mort avant) n'y est pas. */
export const seasonDeathsCount = (items: Pick<CandidateView, "dead">[], seasonStart: string) => items.filter((i) => i.dead && i.dead.date >= seasonStart).length;

export const fmtPts = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
export const fmtX = (n: number) => String(n).replace(".", ",");
export const fmtMult = (m: number | null) => (m === null ? "×[m]" : `×${String(m).replace(".", ",")}`);

export { countryName } from "./identity";

export function ageAt(birth: string, ref: string) {
  const b = new Date(birth);
  const r = new Date(ref);
  let a = r.getFullYear() - b.getFullYear();
  if (r.getMonth() < b.getMonth() || (r.getMonth() === b.getMonth() && r.getDate() < b.getDate())) a--;
  return a;
}
