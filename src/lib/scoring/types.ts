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
  /** source « auto_shared » : { min } = nombre de joueurs à partir duquel il s'applique. */
  params?: Record<string, number>;
}

export interface SelectionCriterion {
  code: string;
  label: string;
  points: number;
  evaluation: "auto" | "admin";
  params: Record<string, number>;
}

/** Événement spécial (First Blood, Trick or treat…) : les points d'un malus sont négatifs. */
export interface SpecialEvent {
  code: string;
  label: string;
  points: number;
}

export interface RuleSet {
  basePoints: number;
  combineMode: CombineMode;
  /** null = pas de plafond */
  selectionCap: number | null;
  countdownPoints: number;
  /** true : les points du Compte à rebours s'ajoutent à ceux du décès ; false : ils les remplacent. */
  countdownAddsToDeath: boolean;
  /** Crève, salaud.e ! : points si le candidat meurt / s'il finit l'année (négatif). */
  creveBonus: number;
  creveMalus: number;
  /** Nombre de Complicités par joueur. */
  complicitePerPlayer: number;
  /** Nombre maximum de Jeand'O posés sur la liste d'un même joueur. */
  jeandoMaxPerList: number;
  /** Seuil strict : le Cheh passe au-dessus de ce ratio (0,5 = plus de 50 %). */
  chehThreshold: number;
  chehBase: "players" | "voters";
  chehBonusIncludesHolder: boolean;
  ageBrackets: AgeBracket[];
  modifiers: Modifier[];
  criteria: SelectionCriterion[];
  specialEvents: SpecialEvent[];
}

export interface Personality {
  id: string;
  displayName: string;
  lastName?: string | null;
  birthDate: string; // AAAA-MM-JJ
  sex: "F" | "M" | "X" | null;
  categoryId: string | null;
  nationalities: string[];
  /** Joueur qui a créé la fiche (null : elle vient de la base). Succès Soldat inconnu. */
  createdBy?: string | null;
}

export interface Selection {
  id: string;
  userId: string;
  personalityId: string;
  /** Catégorie choisie par le joueur (sinon celle de la personnalité). */
  categoryId?: string | null;
  /** Nationalité retenue par le joueur quand le candidat en a plusieurs. */
  nationality?: string | null;
  isInsider: boolean;
  /** Case du carton, de 1 à 20 (succès Quine). */
  slot?: number;
}

export interface Joker {
  userId: string;
  type: "countdown" | "complicite" | "jeando" | "creve";
  targetSelectionId: string;
  predictedDate?: string | null;
}

export interface DeathEvent {
  id: string;
  personalityId: string;
  deathDate: string; // AAAA-MM-JJ
  /** Instant ISO où un admin a confirmé le décès (Faux départ). */
  recordedAt?: string | null;
  /** Date de l'annonce officielle : compte aussi pour Le Bernadette. */
  announcedDate?: string | null;
  /** « En famille » : le décès du proche mort avant. Le bonus ne va qu'aux joueurs qui ont les deux. */
  relativeEventId?: string | null;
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

/** Événement spécial accordé par un admin (Anonyme mais pourtant : un homonyme anonyme est mort, coupure de presse à l'appui). */
export interface SpecialAward {
  userId: string;
  code: string;
  /** Jour où les points tombent. */
  date: string;
}

export interface ScoringInput {
  ruleSet: RuleSet;
  chehMode: "vote" | "admin";
  participants: string[];
  /** Instant ISO où la liste de chaque joueur a été validée (Faux départ). */
  validatedAt?: Record<string, string | null>;
  personalities: Personality[];
  selections: Selection[];
  jokers: Joker[];
  /** Décès confirmés uniquement. */
  events: DeathEvent[];
  adminAwards: AdminAward[];
  /** Événements spéciaux accordés par un admin (un par joueur et par code). */
  specialAwards?: SpecialAward[];
  /** Nombre de catégories actives (pour le critère Panel). */
  categoriesCount: number;
  /** Calendrier de la saison, en jours de Paris (AAAA-MM-JJ). */
  season: { year: number; start: string; end: string };
  /** Jour du calcul : les événements datés ne tombent qu'une fois leur date passée. */
  today: string;
  /** Anniversaires des joueurs (AAAA-MM-JJ). */
  birthdays?: Record<string, string | null>;
}

export type ScoreKind = "selection" | "death" | "joker" | "cheh_bonus" | "special";

export interface ScoreLine {
  userId: string;
  kind: ScoreKind;
  /** Jour où les points tombent (null : points de sélection, acquis dès le départ). */
  date: string | null;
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
