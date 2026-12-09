// Types du moteur de calcul. Tout ce qui est réglable vit dans RuleSet :
// changer une valeur du barème ne demande jamais de modifier le code.

export type CombineMode = "multiply" | "add";
export type StackPolicy = "best" | "worst" | "stack";
export type ModifierSource = "auto_shared" | "admin" | "player" | "vote";

export interface AgeBracket {
  code: string;
  label: string;
  minAge: number | null;
  maxAge: number | null;
  /** null = valeur pas encore arrêtée : le moteur applique ×1 et le signale. */
  multiplier: number | null;
  stackGroup: string | null;
}

export interface Modifier {
  code: string;
  label: string;
  multiplier: number | null;
  bonusPointsAll: number;
  source: ModifierSource;
  stackGroup: string | null;
  stackPolicy: StackPolicy;
}

export interface SelectionCriterion {
  code: string;
  label: string;
  points: number;
  evaluation: "auto" | "admin";
  params: Record<string, number>;
}

export interface RuleSet {
  basePoints: number;
  combineMode: CombineMode;
  /** null = pas de plafond */
  selectionCap: number | null;
  countdownPoints: number;
  /** true : les points du Compte à rebours s'ajoutent à ceux du décès ; false : ils les remplacent. */
  countdownAddsToDeath: boolean;
  /** Seuil strict : le Cheh passe au-dessus de ce ratio (0,5 = plus de 50 %). */
  chehThreshold: number;
  chehBase: "players" | "voters";
  chehBonusIncludesHolder: boolean;
  ageBrackets: AgeBracket[];
  modifiers: Modifier[];
  criteria: SelectionCriterion[];
}

export interface Personality {
  id: string;
  displayName: string;
  lastName?: string | null;
  birthDate: string; // AAAA-MM-JJ
  sex: "F" | "M" | "X" | null;
  categoryId: string | null;
  nationalities: string[];
}

export interface Selection {
  id: string;
  userId: string;
  personalityId: string;
  /** Catégorie choisie par le joueur (sinon celle de la personnalité). */
  categoryId?: string | null;
  isInsider: boolean;
}

export interface Joker {
  userId: string;
  type: "countdown" | "complicite" | "jeando";
  targetSelectionId: string;
  predictedDate?: string | null;
}

export interface DeathEvent {
  id: string;
  personalityId: string;
  deathDate: string; // AAAA-MM-JJ
  /** Circonstances cochées par l'admin (codes de modificateurs). */
  modifierCodes: string[];
  cheh?: { yes: number; no: number } | null;
  /** Mode « l'admin coche » : décision directe. */
  chehAdminChecked?: boolean | null;
}

export interface AdminAward {
  userId: string;
  criterionCode: string;
  awarded: boolean;
}

export interface ScoringInput {
  ruleSet: RuleSet;
  chehMode: "vote" | "admin";
  participants: string[];
  personalities: Personality[];
  selections: Selection[];
  jokers: Joker[];
  /** Décès confirmés uniquement. */
  events: DeathEvent[];
  adminAwards: AdminAward[];
  /** Nombre de catégories actives (pour le critère Panel). */
  categoriesCount: number;
}

export type ScoreKind = "selection" | "death" | "joker" | "cheh_bonus";

export interface ScoreLine {
  userId: string;
  kind: ScoreKind;
  selectionId?: string;
  eventId?: string;
  base: number;
  multiplier: number;
  points: number;
  detail: Record<string, unknown>;
}

export interface RankingRow {
  userId: string;
  rank: number;
  totalPoints: number;
  deathPoints: number;
  deathsCount: number;
}

export interface ScoringResult {
  scores: ScoreLine[];
  rankings: RankingRow[];
  warnings: string[];
}
