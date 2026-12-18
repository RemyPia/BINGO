/**
 * Quotients de mortalité (probabilité de mourir dans l'année) par âge et sexe, France.
 * Valeurs arrondies des tables INSEE récentes, relevées tous les 5 ans ; entre deux relevés, interpolation
 * géométrique. Sert au classement projeté des Stats : c'est une espérance, pas une prédiction.
 * Pour les remplacer par la table complète, voir README, section Stats.
 */
const KNOTS: [age: number, men: number, women: number][] = [
  [15, 0.00025, 0.00012],
  [20, 0.0006, 0.00022],
  [25, 0.00075, 0.00025],
  [30, 0.00085, 0.00032],
  [35, 0.0011, 0.0005],
  [40, 0.0016, 0.00085],
  [45, 0.0025, 0.0014],
  [50, 0.0039, 0.0022],
  [55, 0.0062, 0.0034],
  [60, 0.0093, 0.0048],
  [65, 0.013, 0.0065],
  [70, 0.019, 0.0098],
  [75, 0.029, 0.0155],
  [80, 0.047, 0.0275],
  [85, 0.083, 0.054],
  [90, 0.15, 0.11],
  [95, 0.255, 0.21],
  [100, 0.38, 0.34],
  [105, 0.5, 0.47],
];

export type Sex = "F" | "M" | "X" | null;

function knot(i: number, sex: Sex) {
  const [, m, f] = KNOTS[i];
  if (sex === "M") return m;
  if (sex === "F") return f;
  return (m + f) / 2;
}

/** Probabilité de mourir dans l'année à cet âge (sexe inconnu : moyenne hommes / femmes). */
export function annualDeathProbability(age: number, sex: Sex): number {
  if (age <= KNOTS[0][0]) return knot(0, sex);
  const last = KNOTS.length - 1;
  if (age >= KNOTS[last][0]) return knot(last, sex);
  const i = KNOTS.findIndex(([a], k) => age >= a && age < KNOTS[k + 1][0]);
  const [a0] = KNOTS[i];
  const [a1] = KNOTS[i + 1];
  const t = (age - a0) / (a1 - a0);
  return knot(i, sex) * Math.pow(knot(i + 1, sex) / knot(i, sex), t);
}

/** Probabilité de mourir dans les `days` jours qui viennent. */
export function deathProbabilityWithin(age: number, sex: Sex, days: number): number {
  if (days <= 0) return 0;
  const q = annualDeathProbability(age, sex);
  return 1 - Math.pow(1 - q, days / 365);
}
