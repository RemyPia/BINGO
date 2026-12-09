// Moteur de calcul du Bingo de la Mort.
// Fonction pure : mêmes données en entrée, même résultat. Aucun accès à la base ici.

import type {
  AgeBracket,
  CombineMode,
  DeathEvent,
  Personality,
  RankingRow,
  RuleSet,
  ScoreLine,
  ScoringInput,
  ScoringResult,
  Selection,
  StackPolicy,
} from "./types";
import { evaluateCriteria } from "./criteria";

const round = (n: number) => Math.round(n * 100) / 100;

/** Âge en années révolues au jour du décès. */
export function ageAt(birthDate: string, onDate: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = onDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

export function findAgeBracket(brackets: AgeBracket[], age: number): AgeBracket | undefined {
  return brackets.find((b) => (b.minAge === null || age >= b.minAge) && (b.maxAge === null || age <= b.maxAge));
}

/**
 * Combine les multiplicateurs retenus.
 * - multiply : 10 × 3 × 5 = 150
 * - add : hypothèse provisoire, en attendant la décision des chefs du jeu :
 *   chaque multiplicateur ajoute son écart à 1 (×3 et ×5 → 1 + 2 + 4 = ×7).
 */
export function combine(multipliers: number[], mode: CombineMode): number {
  if (multipliers.length === 0) return 1;
  if (mode === "multiply") return multipliers.reduce((acc, m) => acc * m, 1);
  return Math.max(0, 1 + multipliers.reduce((acc, m) => acc + (m - 1), 0));
}

interface Factor {
  code: string;
  label: string;
  multiplier: number;
  group: string | null;
}

/** Applique les règles de cumul : dans un groupe, on garde le plus favorable ou le plus pénalisant. */
export function applyStacking(factors: Factor[], policies: Map<string, StackPolicy>): Factor[] {
  const kept: Factor[] = [];
  const groups = new Map<string, Factor[]>();
  for (const f of factors) {
    if (!f.group) kept.push(f);
    else groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  }
  for (const [group, list] of groups) {
    const policy = policies.get(group) ?? "best";
    if (policy === "stack") {
      kept.push(...list);
      continue;
    }
    const pick = list.reduce((a, b) =>
      policy === "best" ? (b.multiplier > a.multiplier ? b : a) : b.multiplier < a.multiplier ? b : a,
    );
    kept.push(pick);
  }
  return kept;
}

function groupPolicies(rules: RuleSet): Map<string, StackPolicy> {
  const map = new Map<string, StackPolicy>();
  for (const m of rules.modifiers) {
    if (m.stackGroup && !map.has(m.stackGroup)) map.set(m.stackGroup, m.stackPolicy);
  }
  return map;
}

export function chehPassed(input: ScoringInput, event: DeathEvent): boolean {
  if (input.chehMode === "admin") return event.chehAdminChecked === true;
  if (!event.cheh) return false;
  const { yes, no } = event.cheh;
  const base = input.ruleSet.chehBase === "players" ? input.participants.length : yes + no;
  if (base === 0) return false;
  return yes / base > input.ruleSet.chehThreshold;
}

export function computeScores(input: ScoringInput): ScoringResult {
  const rules = input.ruleSet;
  const warnings = new Set<string>();
  const scores: ScoreLine[] = [];
  const policies = groupPolicies(rules);
  const modifierByCode = new Map(rules.modifiers.map((m) => [m.code, m]));
  const personById = new Map(input.personalities.map((p) => [p.id, p]));
  const participants = new Set(input.participants);
  const selections = input.selections.filter((s) => participants.has(s.userId));
  const selectionById = new Map(selections.map((s) => [s.id, s]));

  // 1. Points de sélection, par liste
  for (const userId of input.participants) {
    const own = selections.filter((s) => s.userId === userId);
    const result = evaluateCriteria(
      rules,
      own.map((s) => ({ selection: s, person: personById.get(s.personalityId) })).filter(
        (x): x is { selection: Selection; person: Personality } => Boolean(x.person),
      ),
      input.categoriesCount,
      input.adminAwards.filter((a) => a.userId === userId),
    );
    result.warnings.forEach((w) => warnings.add(w));
    if (result.awarded.length > 0) {
      const raw = result.awarded.reduce((acc, c) => acc + c.points, 0);
      const points = rules.selectionCap === null ? raw : Math.min(raw, rules.selectionCap);
      scores.push({
        userId,
        kind: "selection",
        base: raw,
        multiplier: 1,
        points,
        detail: { criteria: result.awarded.map((c) => c.code), capped: points < raw },
      });
    }
  }

  // Nombre de joueurs par personnalité (L'évidence même)
  const holders = new Map<string, Selection[]>();
  for (const s of selections) holders.set(s.personalityId, [...(holders.get(s.personalityId) ?? []), s]);

  const jokersByTarget = new Map<string, typeof input.jokers>();
  for (const j of input.jokers) {
    if (!participants.has(j.userId)) continue;
    jokersByTarget.set(j.targetSelectionId, [...(jokersByTarget.get(j.targetSelectionId) ?? []), j]);
  }

  // 2. Points de décès
  for (const event of input.events) {
    const person = personById.get(event.personalityId);
    if (!person) {
      warnings.add(`unknown_personality:${event.personalityId}`);
      continue;
    }
    const age = ageAt(person.birthDate, event.deathDate);
    const bracket = findAgeBracket(rules.ageBrackets, age);
    const cheh = chehPassed(input, event);
    const eventHolders = holders.get(event.personalityId) ?? [];

    for (const selection of eventHolders) {
      const factors: Factor[] = [];
      if (bracket) {
        if (bracket.multiplier === null) warnings.add(`age_bracket_undefined:${bracket.code}`);
        factors.push({
          code: bracket.code,
          label: bracket.label,
          multiplier: bracket.multiplier ?? 1,
          group: bracket.stackGroup,
        });
      }
      const codes = new Set(event.modifierCodes);
      if (selection.isInsider) codes.add("delit_initie");
      if (cheh) codes.add("cheh");
      if (eventHolders.length >= 2) codes.add("evidence");
      for (const code of codes) {
        const m = modifierByCode.get(code);
        if (!m) {
          warnings.add(`unknown_modifier:${code}`);
          continue;
        }
        if (m.multiplier === null) {
          warnings.add(`modifier_undefined:${code}`);
          continue;
        }
        factors.push({ code: m.code, label: m.label, multiplier: m.multiplier, group: m.stackGroup });
      }
      const kept = applyStacking(factors, policies);
      const multiplier = combine(
        kept.map((f) => f.multiplier),
        rules.combineMode,
      );
      let points = round(rules.basePoints * multiplier);
      const detail: Record<string, unknown> = { age, factors: kept.map((f) => ({ code: f.code, x: f.multiplier })) };

      const targeting = jokersByTarget.get(selection.id) ?? [];
      const jeando = targeting.find((j) => j.type === "jeando");
      const countdown = targeting.find((j) => j.type === "countdown" && j.userId === selection.userId);
      const countdownHit = countdown?.predictedDate === event.deathDate;
      if (countdownHit && !rules.countdownAddsToDeath) {
        detail.replacedByCountdown = true;
        points = 0;
      }
      if (jeando) {
        detail.jeandoBy = jeando.userId;
        points = 0;
      }
      scores.push({
        userId: selection.userId,
        kind: "death",
        selectionId: selection.id,
        eventId: event.id,
        base: rules.basePoints,
        multiplier: round(multiplier),
        points,
        detail,
      });

      // Complicité : le complice reçoit les mêmes points, le titulaire garde les siens
      for (const j of targeting.filter((t) => t.type === "complicite")) {
        scores.push({
          userId: j.userId,
          kind: "joker",
          selectionId: selection.id,
          eventId: event.id,
          base: rules.basePoints,
          multiplier: round(multiplier),
          points: round(rules.basePoints * multiplier),
          detail: { joker: "complicite", holder: selection.userId },
        });
      }
      if (countdownHit) {
        scores.push({
          userId: selection.userId,
          kind: "joker",
          selectionId: selection.id,
          eventId: event.id,
          base: rules.countdownPoints,
          multiplier: 1,
          points: rules.countdownPoints,
          detail: { joker: "countdown", date: event.deathDate },
        });
      }
    }

    // Cheh : bonus pour chaque joueur de la saison
    const chehModifier = modifierByCode.get("cheh");
    if (cheh && chehModifier && chehModifier.bonusPointsAll > 0) {
      const holderIds = new Set(eventHolders.map((s) => s.userId));
      for (const userId of input.participants) {
        if (!rules.chehBonusIncludesHolder && holderIds.has(userId)) continue;
        scores.push({
          userId,
          kind: "cheh_bonus",
          eventId: event.id,
          base: chehModifier.bonusPointsAll,
          multiplier: 1,
          points: chehModifier.bonusPointsAll,
          detail: {},
        });
      }
    }
  }

  return { scores, rankings: rank(input.participants, scores, input.events, selectionById), warnings: [...warnings] };
}

/** Classement : total, puis points de décès, puis nombre de candidats décédés. Égalité parfaite = même rang. */
export function rank(
  participants: string[],
  scores: ScoreLine[],
  events: DeathEvent[],
  selectionById: Map<string, Selection>,
): RankingRow[] {
  const deadPersons = new Set(events.map((e) => e.personalityId));
  const rows = participants.map((userId) => {
    const own = scores.filter((s) => s.userId === userId);
    const ownSelections = [...selectionById.values()].filter((s) => s.userId === userId);
    return {
      userId,
      rank: 0,
      totalPoints: round(own.reduce((acc, s) => acc + s.points, 0)),
      deathPoints: round(own.filter((s) => s.kind === "death").reduce((acc, s) => acc + s.points, 0)),
      deathsCount: ownSelections.filter((s) => deadPersons.has(s.personalityId)).length,
    };
  });
  rows.sort(
    (a, b) => b.totalPoints - a.totalPoints || b.deathPoints - a.deathPoints || b.deathsCount - a.deathsCount,
  );
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    const tied =
      prev &&
      prev.totalPoints === row.totalPoints &&
      prev.deathPoints === row.deathPoints &&
      prev.deathsCount === row.deathsCount;
    row.rank = tied ? prev.rank : i + 1;
  });
  return rows;
}
