/** Barème de la saison, tel que les écrans de règles l'affichent. */
export interface BaremeData {
  basePoints: number;
  selectionCap: number | null;
  countdownPoints: number;
  creveBonus: number;
  creveMalus: number;
  complicitePerPlayer: number;
  jeandoMaxPerList: number;
  /** Catégories actives, dans l'ordre : le joueur en choisit une par candidat. */
  categories: string[];
  brackets: {
    id: string;
    label: string;
    minAge: number | null;
    maxAge: number | null;
    multiplier: number | null;
  }[];
  modifiers: {
    id: string;
    code: string;
    label: string;
    description: string | null;
    multiplier: number | null;
    source: string;
    params: Record<string, number>;
  }[];
  criteria: {
    id: string;
    code: string;
    label: string;
    description: string | null;
    points: number;
    evaluation: string;
    params: Record<string, number>;
  }[];
  specials: {
    id: string;
    code: string;
    label: string;
    description: string | null;
    emoji: string | null;
    points: number;
  }[];
}

export const fr = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export const ageLabel = (min: number | null, max: number | null) =>
  min === null ? `Moins de ${(max ?? 0) + 1} ans` : max === null ? `${min} ans et plus` : `${min} à ${max} ans`;
