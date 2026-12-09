import type { RuleSet } from "./types";

/**
 * Barème 2026 tel qu'inséré par la migration (fill_default_rule_set).
 * Sert aux tests et à l'aperçu ; la source de vérité reste la base.
 */
export const DEFAULT_RULE_SET: RuleSet = {
  basePoints: 10,
  combineMode: "multiply",
  selectionCap: 24,
  countdownPoints: 101,
  countdownAddsToDeath: true,
  chehThreshold: 0.5,
  chehBase: "players",
  chehBonusIncludesHolder: true,
  ageBrackets: [
    { code: "petit_jeune", label: "Petit jeune", minAge: null, maxAge: 39, multiplier: 3, stackGroup: null },
    { code: "pot_de_depart", label: "Pot de départ", minAge: 40, maxAge: 59, multiplier: 1.5, stackGroup: null },
    { code: "standard", label: "Âge standard", minAge: 60, maxAge: 79, multiplier: 1, stackGroup: null },
    { code: "age_de_raison", label: "Âge de raison", minAge: 80, maxAge: 89, multiplier: 0.8, stackGroup: "aging" },
    { code: "nonagenaire", label: "À définir", minAge: 90, maxAge: 99, multiplier: null, stackGroup: "aging" },
    { code: "ride", label: "Ridé·e", minAge: 100, maxAge: null, multiplier: 0.3, stackGroup: "aging" },
  ],
  modifiers: [
    { code: "pas_naturel", label: "Pas naturel", multiplier: 5, bonusPointsAll: 0, source: "admin", stackGroup: "murder", stackPolicy: "best" },
    { code: "deloyal", label: "Déloyal", multiplier: 10, bonusPointsAll: 0, source: "admin", stackGroup: "murder", stackPolicy: "best" },
    { code: "delit_initie", label: "Délit d'initié", multiplier: 3, bonusPointsAll: 0, source: "player", stackGroup: null, stackPolicy: "stack" },
    { code: "cheh", label: "Cheh", multiplier: 2, bonusPointsAll: 1, source: "vote", stackGroup: null, stackPolicy: "stack" },
    { code: "en_famille", label: "En famille", multiplier: 5, bonusPointsAll: 0, source: "admin", stackGroup: null, stackPolicy: "stack" },
    { code: "strike", label: "Strike", multiplier: 5, bonusPointsAll: 0, source: "admin", stackGroup: null, stackPolicy: "stack" },
    { code: "contre_son_camp", label: "Contre-son-camp", multiplier: 2, bonusPointsAll: 0, source: "admin", stackGroup: null, stackPolicy: "stack" },
    { code: "iatrogenese", label: "Iatrogénèse", multiplier: 2, bonusPointsAll: 0, source: "admin", stackGroup: null, stackPolicy: "stack" },
    { code: "en_retard", label: "En retard", multiplier: 2, bonusPointsAll: 0, source: "admin", stackGroup: null, stackPolicy: "stack" },
    { code: "trou_secu", label: "Trou de la sécu", multiplier: 0.8, bonusPointsAll: 0, source: "admin", stackGroup: "aging", stackPolicy: "worst" },
    { code: "evidence", label: "L'évidence même", multiplier: 0.6, bonusPointsAll: 0, source: "auto_shared", stackGroup: null, stackPolicy: "stack" },
  ],
  criteria: [
    { code: "girl_power", label: "Girl Power", points: 3, evaluation: "auto", params: {} },
    { code: "boys_band", label: "Boys Band", points: 1, evaluation: "auto", params: {} },
    { code: "millesime", label: "Millésimé", points: 3, evaluation: "auto", params: { min: 10 } },
    { code: "astrologie", label: "Astrologie", points: 4, evaluation: "auto", params: {} },
    { code: "panel", label: "Panel", points: 3, evaluation: "auto", params: {} },
    { code: "nationalisme", label: "Nationalisme", points: 2, evaluation: "auto", params: {} },
    { code: "auberge_espagnole", label: "Auberge espagnole", points: 3, evaluation: "auto", params: { min: 12 } },
    { code: "alain_rey", label: "Alain Rey", points: 3, evaluation: "admin", params: { min: 5 } },
    { code: "bonne_etoile", label: "Bonne étoile", points: 3, evaluation: "auto", params: { min: 2 } },
    { code: "cas_k", label: "Le cas K", points: 3, evaluation: "auto", params: { min: 10 } },
    { code: "entresoi", label: "Entresoi", points: 2, evaluation: "auto", params: { max: 3 } },
  ],
};
