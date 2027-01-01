// Moteur de calcul du Bingo de la Mort.
// Fonction pure : mêmes données en entrée, même résultat. Aucun accès à la base ici.

import type {
  AgeBracket,
  CombineMode,
  DeathEvent,
  RankingRow,
  RuleSet,
  ScoreLine,
  ScoringInput,
  ScoringResult,
  Selection,
  StackPolicy,
} from "./types";
import { asListed, evaluateCriteria, isFalseStart, selectionTotal, type ListEntry } from "./criteria";
import { completedLines } from "./lines";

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
 * - add : hypothèse provisoire, en attendant la décision des admins :
 *   chaque multiplicateur ajoute son écart à 1 (×3 et ×5 → 1 + 2 + 4 = ×7).
 * Un ×0 (Injection létale) annule tout, quel que soit le mode.
 */
export function combine(multipliers: number[], mode: CombineMode): number {
  if (multipliers.length === 0) return 1;
  if (multipliers.includes(0)) return 0;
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

export const NORMIE_MIN = 10;

/** Anniversaire fêté ce jour-là ? (29 février : le 28 les années non bissextiles.) */
export function isBirthday(birthDate: string, day: string): boolean {
  const md = birthDate.slice(5);
  if (md !== "02-29") return md === day.slice(5);
  const y = Number(day.slice(0, 4));
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return day.slice(5) === (leap ? "02-29" : "02-28");
}

export function computeScores(input: ScoringInput): ScoringResult {
  const rules = input.ruleSet;
  const { season, today } = input;
  const finished = today > season.end;
  const warnings = new Set<string>();
  const scores: ScoreLine[] = [];
  const policies = groupPolicies(rules);
  const modifierByCode = new Map(rules.modifiers.map((m) => [m.code, m]));
  const specials = new Map((rules.specialEvents ?? []).map((e) => [e.code, e]));
  const personById = new Map(input.personalities.map((p) => [p.id, p]));
  const participants = new Set(input.participants);
  const selections = input.selections.filter((s) => participants.has(s.userId));
  const selectionById = new Map(selections.map((s) => [s.id, s]));

  // Mort avant la saison = Zombie (malus de sélection, aucun point de mort) ; mort après = hors jeu.
  const zombies = new Set(input.events.filter((e) => e.deathDate < season.start).map((e) => e.personalityId));
  const events = input.events
    .filter((e) => e.deathDate >= season.start && e.deathDate <= season.end)
    .sort((a, b) => a.deathDate.localeCompare(b.deathDate));
  const eventByPerson = new Map(events.map((e) => [e.personalityId, e]));

  const holders = new Map<string, Selection[]>();
  for (const s of selections) holders.set(s.personalityId, [...(holders.get(s.personalityId) ?? []), s]);

  // 1. Points de sélection, par liste
  const births = selections
    .filter((s) => !zombies.has(s.personalityId))
    .map((s) => personById.get(s.personalityId)?.birthDate)
    .filter((d): d is string => !!d)
    .sort();
  const criteriaContext = {
    categoriesCount: input.categoriesCount,
    zombies,
    lists: {
      holders: new Map([...holders].map(([id, list]) => [id, list.length])),
      youngest: births[births.length - 1] ?? null,
      oldest: births[0] ?? null,
    },
  };
  for (const userId of input.participants) {
    const own = selections.filter((s) => s.userId === userId);
    const result = evaluateCriteria(
      rules,
      own.flatMap((s): ListEntry[] => {
        const person = personById.get(s.personalityId);
        return person ? [{ selection: s, person: asListed(s, person) }] : [];
      }),
      {
        ...criteriaContext,
        falseStarts: new Set(input.events.filter((e) => isFalseStart(e, input.validatedAt?.[userId], season.start)).map((e) => e.personalityId)),
      },
      input.adminAwards.filter((a) => a.userId === userId),
    );
    result.warnings.forEach((w) => warnings.add(w));
    if (result.awarded.length > 0) {
      const { raw, total } = selectionTotal(rules, result.awarded);
      scores.push({
        userId,
        kind: "selection",
        date: null,
        base: raw,
        multiplier: 1,
        points: total,
        detail: { criteria: result.awarded.map((c) => c.code), capped: total < raw },
      });
    }
  }

  const jokersByTarget = new Map<string, typeof input.jokers>();
  for (const j of input.jokers) {
    if (!participants.has(j.userId)) continue;
    jokersByTarget.set(j.targetSelectionId, [...(jokersByTarget.get(j.targetSelectionId) ?? []), j]);
  }

  // 2. Points de mort
  for (const event of events) {
    const person = personById.get(event.personalityId);
    const date = event.deathDate;
    if (!person) {
      warnings.add(`unknown_personality:${event.personalityId}`);
      continue;
    }
    const age = ageAt(person.birthDate, date);
    const bracket = findAgeBracket(rules.ageBrackets, age);
    const cheh = chehPassed(input, event);
    const eventHolders = holders.get(event.personalityId) ?? [];
    const relative = events.find((e) => e.id === event.relativeEventId);
    if (event.modifierCodes.includes("en_famille") && !relative) warnings.add("en_famille_sans_proche");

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
      // L'évidence même, Normie : selon le nombre de joueurs qui ont ce candidat.
      // Ne se cumulent pas : seul le seuil le plus haut atteint compte (Normie remplace L'évidence même)
      const shared = rules.modifiers
        .filter((m) => m.source === "auto_shared" && eventHolders.length >= (m.params?.min ?? 2))
        .sort((a, b) => (b.params?.min ?? 2) - (a.params?.min ?? 2))[0];
      if (shared) codes.add(shared.code);
      // En famille : seulement pour le joueur qui avait aussi le proche déjà mort
      const hasRelative = !!relative && (holders.get(relative.personalityId) ?? []).some((s) => s.userId === selection.userId);
      if (!hasRelative) codes.delete("en_famille");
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
      const creve = targeting.find((j) => j.type === "creve" && j.userId === selection.userId);
      // Le Bernadette : date réelle de la mort ou date de l'annonce officielle
      const countdownHit = !!countdown?.predictedDate && [date, event.announcedDate].includes(countdown.predictedDate);
      if (countdownHit && !rules.countdownAddsToDeath) {
        detail.replacedByCountdown = true;
        points = 0;
      }
      if (jeando) {
        detail.jeandoBy = jeando.userId;
        points = 0;
      }
      const line = { date, selectionId: selection.id, eventId: event.id };
      scores.push({
        ...line,
        userId: selection.userId,
        kind: "death",
        base: rules.basePoints,
        multiplier: round(multiplier),
        points,
        detail,
      });

      // Complicité : le complice reçoit les mêmes points, le titulaire garde les siens
      for (const j of targeting.filter((t) => t.type === "complicite")) {
        scores.push({
          ...line,
          userId: j.userId,
          kind: "joker",
          base: rules.basePoints,
          multiplier: round(multiplier),
          points: round(rules.basePoints * multiplier),
          detail: { joker: "complicite", holder: selection.userId },
        });
      }
      const flat = (points: number, detail: Record<string, unknown>) =>
        scores.push({ ...line, userId: selection.userId, kind: "joker", base: points, multiplier: 1, points, detail });
      if (countdownHit) flat(rules.countdownPoints, { joker: "countdown", date: countdown.predictedDate });
      if (creve) flat(rules.creveBonus, { joker: "creve" });

      // Envoie KDO au 81212 : mort le jour de l'anniversaire du joueur
      const kdo = specials.get("kdo");
      const birthday = input.birthdays?.[selection.userId];
      if (kdo && birthday && isBirthday(birthday, date)) {
        scores.push({ ...line, userId: selection.userId, kind: "special", base: kdo.points, multiplier: 1, points: kdo.points, detail: { special: "kdo" } });
      }
    }

    // Cheh : bonus pour chaque joueur de la saison, sauf ceux qui ont le candidat (ils ont déjà le ×2)
    const chehModifier = modifierByCode.get("cheh");
    if (cheh && chehModifier && chehModifier.bonusPointsAll > 0) {
      const holderIds = new Set(eventHolders.map((s) => s.userId));
      for (const userId of input.participants) {
        if (!rules.chehBonusIncludesHolder && holderIds.has(userId)) continue;
        scores.push({
          userId,
          kind: "cheh_bonus",
          date,
          eventId: event.id,
          base: chehModifier.bonusPointsAll,
          multiplier: 1,
          points: chehModifier.bonusPointsAll,
          detail: {},
        });
      }
    }
  }

  // Crève, salaud.e ! sur un Précoce (mort avant la saison, décès enregistré après la validation de la liste) :
  // le joker est gagné, même si le décès lui-même ne rapporte rien (demandé par Rémy le 1er janv. 2027 pour Jean Jean).
  for (const j of input.jokers) {
    const target = selectionById.get(j.targetSelectionId);
    if (j.type !== "creve" || !target || target.userId !== j.userId) continue;
    const event = input.events.find((e) => e.personalityId === target.personalityId && isFalseStart(e, input.validatedAt?.[j.userId], season.start));
    if (!event) continue;
    scores.push({
      userId: j.userId,
      kind: "joker",
      date: event.deathDate,
      selectionId: target.id,
      eventId: event.id,
      base: rules.creveBonus,
      multiplier: 1,
      points: rules.creveBonus,
      detail: { joker: "creve" },
    });
  }

  // 3. Événements spéciaux et fin d'année. Les ex æquo gagnent tous.
  const special = (code: string, userId: string, points: number, date: string, extra: Partial<ScoreLine> = {}, detail: Record<string, unknown> = {}) =>
    scores.push({ userId, kind: "special", date, base: points, multiplier: 1, points, detail: { special: code, ...detail }, ...extra });
  const rankingUntil = (day: string) =>
    rank(
      input.participants,
      scores.filter((s) => s.date === null || s.date <= day),
      events.filter((e) => e.deathDate <= day),
      selectionById,
    );
  const held = events.filter((e) => holders.has(e.personalityId));
  const awardDay = (code: string, day: string | undefined) => {
    const rule = specials.get(code);
    if (!rule || !day) return;
    for (const e of held.filter((x) => x.deathDate === day)) {
      for (const s of holders.get(e.personalityId)!) {
        // Deux candidats morts ce jour-là : le bonus ne compte qu'une fois
        if (scores.some((l) => l.userId === s.userId && l.detail.special === code)) continue;
        special(code, s.userId, rule.points, day, { eventId: e.id, selectionId: s.id });
      }
    }
  };

  // Accordés par un admin (Anonyme mais pourtant) : une fois par joueur, le jour retenu
  const granted = new Set<string>();
  for (const a of input.specialAwards ?? []) {
    const rule = specials.get(a.code);
    const key = `${a.userId}:${a.code}`;
    if (!rule || !participants.has(a.userId) || granted.has(key) || a.date < season.start || a.date > season.end) continue;
    granted.add(key);
    special(a.code, a.userId, rule.points, a.date);
  }

  awardDay("first_blood", held[0]?.deathDate);

  // Quine : chaque ligne complète du carton rapporte, le jour du décès qui la complète (décidé par Rémy le 21 déc. 2026).
  // Rattachée à ce décès : elle compte dans ses points (page du décès, succès Jackpot). Un Jeand'O ne l'annule pas.
  const quine = specials.get("quine");
  if (quine) {
    for (const userId of input.participants) {
      const own = selections.filter((s) => s.userId === userId);
      const deaths = own
        .filter((s) => eventByPerson.has(s.personalityId))
        .map((s) => ({ slot: s.slot, date: eventByPerson.get(s.personalityId)!.deathDate, item: s }))
        .sort((a, b) => a.date.localeCompare(b.date));
      for (const l of completedLines(deaths, own.filter((s) => zombies.has(s.personalityId)).map((s) => s.slot))) {
        special("quine", userId, quine.points, l.date, { eventId: eventByPerson.get(l.item.personalityId)!.id, selectionId: l.item.id }, { line: l.line + 1 });
      }
    }
  }

  // Trick or treat, le 31 octobre à 23h59 : les derniers à avoir marqué volent le leader
  const halloween = `${season.year}-10-31`;
  const trick = specials.get("trick_or_treat");
  if (trick && today > halloween) {
    const scored = scores.filter((s) => s.date !== null && s.date <= halloween && s.points > 0 && s.kind !== "cheh_bonus");
    const lastDay = scored.map((s) => s.date!).sort().at(-1);
    const leaders = rankingUntil(halloween).filter((r) => r.rank === 1).map((r) => r.userId);
    const thieves = [...new Set(scored.filter((s) => s.date === lastDay).map((s) => s.userId))].filter((u) => !leaders.includes(u));
    if (thieves.length) {
      for (const u of thieves) special("trick_or_treat", u, trick.points, halloween, {}, { from: leaders });
      for (const u of leaders) special("trick_or_treat", u, -trick.points, halloween, {}, { by: thieves });
    }
  }

  // Lanterne rouge, le 25 décembre à minuit (soit tout ce qui compte jusqu'au 24 inclus)
  const lantern = specials.get("lanterne_rouge");
  if (lantern && today >= `${season.year}-12-25`) {
    const ranking = rankingUntil(`${season.year}-12-24`);
    const last = Math.max(0, ...ranking.map((r) => r.rank));
    if (last > 1) for (const r of ranking.filter((x) => x.rank === last)) special("lanterne_rouge", r.userId, lantern.points, `${season.year}-12-25`);
  }

  if (finished) {
    awardDay("voiture_balai", held.at(-1)?.deathDate);
    const alive = (personalityId: string) => !eventByPerson.has(personalityId) && !zombies.has(personalityId);

    // Crève, salaud.e ! : le candidat a fini l'année
    for (const j of input.jokers) {
      const target = selectionById.get(j.targetSelectionId);
      if (j.type !== "creve" || !target || target.userId !== j.userId || !alive(target.personalityId)) continue;
      scores.push({
        userId: j.userId,
        kind: "joker",
        date: season.end,
        selectionId: target.id,
        base: rules.creveMalus,
        multiplier: 1,
        points: rules.creveMalus,
        detail: { joker: "creve", survived: true },
      });
    }

    // Death Note : le plus de candidats morts dans l'année (ex æquo : tous)
    const deathNote = specials.get("death_note");
    if (deathNote) {
      const ranking = rankingUntil(season.end);
      const most = Math.max(0, ...ranking.map((r) => r.deathsCount));
      if (most > 0) for (const r of ranking.filter((x) => x.deathsCount === most)) special("death_note", r.userId, deathNote.points, season.end, {}, { deaths: most });
    }

    // Clitis Wood : chaque Normie encore vivant coûte des points à ceux qui l'ont choisi
    const clitis = specials.get("clitis_wood");
    const normieMin = modifierByCode.get("normie")?.params?.min ?? NORMIE_MIN;
    if (clitis) {
      for (const [personalityId, list] of holders) {
        if (list.length < normieMin || !alive(personalityId)) continue;
        for (const s of list) special("clitis_wood", s.userId, clitis.points, season.end, { selectionId: s.id });
      }
    }
  }

  return { scores, rankings: rank(input.participants, scores, events, selectionById), warnings: [...warnings] };
}

/**
 * Classement : total, puis points de mort, puis nombre de candidats morts, puis goal-average
 * (points gagnés / points perdus : à total égal, celui qui a pris le moins de malus). Égalité parfaite = même rang.
 */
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
      lost: round(own.reduce((acc, s) => acc + Math.max(0, -s.points), 0)),
      row: {
        userId,
        rank: 0,
        totalPoints: round(own.reduce((acc, s) => acc + s.points, 0)),
        deathPoints: round(own.filter((s) => s.kind === "death").reduce((acc, s) => acc + s.points, 0)),
        deathsCount: ownSelections.filter((s) => deadPersons.has(s.personalityId)).length,
      },
    };
  });
  const compare = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    b.row.totalPoints - a.row.totalPoints ||
    b.row.deathPoints - a.row.deathPoints ||
    b.row.deathsCount - a.row.deathsCount ||
    a.lost - b.lost;
  rows.sort(compare);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.row.rank = prev && compare(prev, r) === 0 ? prev.row.rank : i + 1;
  });
  return rows.map((r) => r.row);
}
