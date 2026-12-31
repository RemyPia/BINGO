// Succès des joueurs. Fonction pure, comme le moteur de points : tout se déduit des listes, des décès et des points
// calculés, donc un décès corrigé ou supprimé corrige aussi les succès. Aucun point n'est attribué ici.

import { parisDay } from "../dates";
import type { SuccesCode } from "../succes";
import { asListed, distinctNationalities, isFalseStart } from "./criteria";
import { CELLS, completedLines } from "./lines";
import { ageAt, chehPassed, findAgeBracket, NORMIE_MIN, rank } from "./engine";
import type { ScoringInput, ScoringResult } from "./types";

/** Une liste rendue. `validated` : acceptée par un admin (sinon, encore à valider). */
export interface ListSubmission {
  userId: string;
  /** Instant ISO. */
  submittedAt: string;
  validated: boolean;
}

export interface UnlockedAchievement {
  userId: string;
  code: SuccesCode;
  /** Jour où la condition a été remplie (AAAA-MM-JJ). */
  date: string;
}

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.abs(Date.parse(b) - Date.parse(a)) / DAY;

const DEATH_STEPS: [number, SuccesCode][] = [
  [1, "premiere_pelletee"],
  [3, "caveau_familial"],
  [5, "fosse_commune"],
  [10, "hecatombe"],
];
/** Carton : 4 colonnes × 5 lignes. */

export function computeAchievements(
  input: ScoringInput,
  result: ScoringResult,
  lists: { submissions: ListSubmission[]; deadline: string | null },
): UnlockedAchievement[] {
  const { season } = input;
  const players = new Set(input.participants);
  const unlocked = new Map<string, UnlockedAchievement>();
  /** Garde le premier jour où la condition est remplie. */
  const unlock = (userId: string, code: SuccesCode, date: string) => {
    const key = `${userId}:${code}`;
    const known = unlocked.get(key);
    if (players.has(userId) && (!known || date < known.date)) unlocked.set(key, { userId, code, date });
  };

  const people = new Map(input.personalities.map((p) => [p.id, p]));
  const selections = input.selections.filter((s) => players.has(s.userId));
  const selectionById = new Map(selections.map((s) => [s.id, s]));
  // Comme pour les points, les Zombies (morts avant la saison) ne comptent pas comme des décès. Mais ils ont leur jeton
  // sur le carton : ils aident à remplir une ligne ou le carton, qu'un décès de la saison doit venir compléter.
  const zombies = new Set(input.events.filter((e) => e.deathDate < season.start).map((e) => e.personalityId));
  const events = input.events
    .filter((e) => e.deathDate >= season.start && e.deathDate <= season.end && people.has(e.personalityId))
    .sort((a, b) => a.deathDate.localeCompare(b.deathDate));
  const eventByPerson = new Map(events.map((e) => [e.personalityId, e]));
  const holders = new Map<string, number>();
  for (const s of selections) holders.set(s.personalityId, (holders.get(s.personalityId) ?? 0) + 1);

  // 1. Ma liste
  const submittedOn = new Map(lists.submissions.map((s) => [s.userId, parisDay(s.submittedAt)]));
  // La première liste rendue attend sa validation : en attendant, personne d'autre ne prend sa place
  const firstAt = Math.min(...lists.submissions.map((s) => Date.parse(s.submittedAt)));
  const deadline = lists.deadline ? Date.parse(lists.deadline) : null;
  for (const s of lists.submissions) {
    if (!s.validated) continue;
    const at = Date.parse(s.submittedAt);
    if (at === firstAt) unlock(s.userId, "presse", parisDay(s.submittedAt));
    if (deadline !== null && at >= deadline - DAY && at <= deadline) unlock(s.userId, "dernieres_volontes", parisDay(s.submittedAt));
  }
  const bonuses = new Set(input.ruleSet.criteria.filter((c) => c.points > 0).map((c) => c.code));
  for (const line of result.scores) {
    if (line.kind !== "selection") continue;
    const codes = (line.detail.criteria as string[] | undefined) ?? [];
    if (codes.filter((c) => bonuses.has(c)).length >= 5) unlock(line.userId, "cumulard", submittedOn.get(line.userId) ?? season.start);
  }
  const normieMin = input.ruleSet.modifiers.find((m) => m.code === "normie")?.params?.min ?? NORMIE_MIN;
  // Âge des candidats au début de la saison, comme la tuile « Âge moyen des listes » des Stats (Zombies compris)
  for (const userId of players) {
    const mine = selections.filter((s) => s.userId === userId && people.has(s.personalityId));
    if (!mine.length) continue;
    const on = submittedOn.get(userId) ?? season.start;
    const average = mine.reduce((sum, s) => sum + ageAt(people.get(s.personalityId)!.birthDate, season.start), 0) / mine.length;
    if (average > 80) unlock(userId, "ehpad", on);
    if (average < 50) unlock(userId, "kamikaze", on);
    // Faux départ : pas un Zombie. Daté du jour où le décès a été enregistré
    const falseStarts = new Map(input.events.filter((e) => isFalseStart(e, input.validatedAt?.[userId], season.start)).map((e) => [e.personalityId, e.recordedAt!]));
    if (mine.filter((s) => zombies.has(s.personalityId) && !falseStarts.has(s.personalityId)).length >= 3) unlock(userId, "necromancien", on);
    for (const s of mine) if (falseStarts.has(s.personalityId)) unlock(userId, "faux_depart", parisDay(falseStarts.get(s.personalityId)!));
    // Consensuel : chaque candidat est sur au moins une autre liste. Daté du jour où le dernier a été cité ailleurs
    if (mine.every((s) => (holders.get(s.personalityId) ?? 0) >= 2)) {
      const citedOn = mine.map(
        (m) =>
          selections
            .filter((s) => s.personalityId === m.personalityId && s.userId !== userId)
            .map((s) => submittedOn.get(s.userId) ?? season.start)
            .sort()[0],
      );
      unlock(userId, "consensuel", [on, ...citedOn].sort().at(-1)!);
    }
    // Normie fait des vidéos : 5 Normies (même seuil que le barème). Daté du jour où le 5e est devenu Normie
    const normieOn = mine
      .filter((m) => (holders.get(m.personalityId) ?? 0) >= normieMin)
      .map(
        (m) =>
          selections
            .filter((s) => s.personalityId === m.personalityId)
            .map((s) => submittedOn.get(s.userId) ?? season.start)
            .sort()[normieMin - 1],
      )
      .sort();
    if (normieOn.length >= 5) unlock(userId, "super_normie", [on, normieOn[4]].sort()[1]);
    // Copier-coller : 10 candidats en commun avec un même joueur. Daté du jour où la seconde des deux listes a été rendue
    const myPeople = new Set(mine.map((s) => s.personalityId));
    for (const other of players) {
      if (other === userId) continue;
      const common = selections.filter((s) => s.userId === other && myPeople.has(s.personalityId)).length;
      if (common >= 10) unlock(userId, "copier_coller", [on, submittedOn.get(other) ?? season.start].sort()[1]);
    }
    // Club des cent : âge au début de la saison, ou à sa mort pour un candidat déjà mort
    const hundreds = mine.filter((s) => {
      const diedBefore = input.events.find((e) => e.personalityId === s.personalityId && e.deathDate < season.start)?.deathDate;
      return ageAt(people.get(s.personalityId)!.birthDate, diedBefore ?? season.start) >= 100;
    });
    if (hundreds.length >= 4) unlock(userId, "club_des_cent", on);
    // Soldat inconnu : au moins 15 candidats de sa liste, absents de la base, dont il a créé la fiche
    if (mine.filter((s) => people.get(s.personalityId)!.createdBy === userId).length >= 15) unlock(userId, "soldat_inconnu", on);
    // Toujours debout : une fois la saison finie. Les Zombies ne sont pas des morts de la saison
    if (input.today > season.end && !mine.some((s) => eventByPerson.has(s.personalityId))) unlock(userId, "toujours_debout", season.end);
  }

  // 2. Les décès et le tableau de chasse
  const pointsOn = new Map<string, number>();
  for (const line of result.scores) {
    if (!line.eventId) continue;
    const key = `${line.userId}:${line.eventId}`;
    pointsOn.set(key, (pointsOn.get(key) ?? 0) + line.points);
  }
  for (const [key, points] of pointsOn) {
    if (points < 50) continue;
    const [userId, ...id] = key.split(":");
    const event = events.find((e) => e.id === id.join(":"));
    if (event) unlock(userId, "jackpot", event.deathDate);
  }
  for (const userId of players) {
    const dead = selections
      .filter((s) => s.userId === userId && eventByPerson.has(s.personalityId))
      .map((s) => {
        const event = eventByPerson.get(s.personalityId)!;
        const person = asListed(s, people.get(s.personalityId)!);
        const category = s.categoryId ?? person.categoryId;
        return { slot: s.slot, event, person, category, date: event.deathDate, age: ageAt(person.birthDate, event.deathDate) };
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const covered = selections.filter((s) => s.userId === userId && zombies.has(s.personalityId));
    const full = completedLines(dead.map((d) => ({ slot: d.slot, date: d.date, item: d })), covered.map((s) => s.slot));
    if (full[0]) unlock(userId, "quine", full[0].date);
    if (full[1]) unlock(userId, "double_quine", full[1].date);
    dead.forEach((d, i) => {
      const soFar = dead.slice(0, i + 1);
      for (const [count, code] of DEATH_STEPS) if (soFar.length === count) unlock(userId, code, d.date);
      if (covered.length + soFar.length === CELLS) unlock(userId, "carton_plein", d.date);

      if (holders.get(d.person.id) === 1) unlock(userId, "nez_creux", d.date);
      if (d.age >= 100) unlock(userId, "vin_de_garde", d.date);
      if (d.age < 40) unlock(userId, "parti_trop_tot", d.date);
      if (soFar.some((o) => Math.abs(o.age - d.age) >= 50)) unlock(userId, "grand_ecart", d.date);
      // Génération bingo : les tranches d'âge du barème
      const brackets = new Set(soFar.map((o) => findAgeBracket(input.ruleSet.ageBrackets, o.age)?.code).filter(Boolean));
      if (brackets.size >= 4) unlock(userId, "generation_bingo", d.date);
      // Double nationalité : une seule retenue par candidat, comme pour Auberge espagnole
      if (distinctNationalities(soFar.map((o) => o.person.nationalities)) >= 5) unlock(userId, "tour_du_monde", d.date);
      if (i >= 2 && daysBetween(dead[i - 2].date, d.date) <= 30) unlock(userId, "loi_des_series", d.date);
      if ((pointsOn.get(`${userId}:${d.event.id}`) ?? 0) < 2) unlock(userId, "tout_ca_pour_ca", d.date);
      if (soFar.some((o) => o !== d && o.date === d.date)) unlock(userId, "double", d.date);
      if (d.person.birthDate.slice(5) === d.date.slice(5)) unlock(userId, "bon_anniversaire", d.date);
      if (d.date.slice(5) === "12-31") unlock(userId, "sur_le_fil", d.date);
      if (d.category && soFar.filter((o) => o.category === d.category).length >= 3) unlock(userId, "tir_groupe", d.date);
      // Double nationalité : celle choisie par le joueur, sinon le candidat compte s'il est aussi français
      if (soFar.filter((o) => o.person.nationalities.includes("FR")).length >= 5) unlock(userId, "cocorico", d.date);
      if (chehPassed(input, d.event)) unlock(userId, "cheh", d.date);
    });
  }

  // Spare et Strike : parmi les morts cités (sur au moins une liste), deux ou trois qui se suivent sont tous sur la liste
  // du joueur. Un mort que personne n'avait ne compte pas et ne casse pas la série.
  const holdersOf = new Map<string, Set<string>>();
  for (const s of selections) holdersOf.set(s.personalityId, (holdersOf.get(s.personalityId) ?? new Set()).add(s.userId));
  const inOrder = events.filter((e) => holdersOf.has(e.personalityId)).sort((a, b) => a.deathDate.localeCompare(b.deathDate) || a.id.localeCompare(b.id));
  for (let i = 1; i < inOrder.length; i++) {
    const before = holdersOf.get(inOrder[i - 1].personalityId);
    const twoBefore = i >= 2 ? holdersOf.get(inOrder[i - 2].personalityId) : undefined;
    for (const userId of holdersOf.get(inOrder[i].personalityId) ?? []) {
      if (!before?.has(userId)) continue;
      unlock(userId, "spare", inOrder[i].deathDate);
      if (twoBefore?.has(userId)) unlock(userId, "strike", inOrder[i].deathDate);
    }
  }

  // 3. Jokers
  const paid = new Map<string, string[]>();
  for (const line of result.scores) {
    if (line.kind !== "joker" || !line.date) continue;
    if (line.detail.joker === "countdown") unlock(line.userId, "madame_irma", line.date);
    if (line.detail.joker === "creve" && !line.detail.survived) unlock(line.userId, "voeu_exauce", line.date);
    if (line.detail.joker === "creve" && line.detail.survived) unlock(line.userId, "increvable", line.date);
    if (line.detail.joker === "complicite" && line.points > 0 && typeof line.detail.holder === "string") unlock(line.detail.holder, "complice_malgre_lui", line.date);
    if (line.detail.joker === "complicite" && line.points > 0) paid.set(line.userId, [...(paid.get(line.userId) ?? []), line.date]);
  }
  for (const [userId, dates] of paid) if (dates.length >= 2) unlock(userId, "bons_comptes", dates.sort()[1]);
  for (const j of input.jokers) {
    const target = selectionById.get(j.targetSelectionId);
    const event = target && eventByPerson.get(target.personalityId);
    if (!event) continue;
    if (j.type === "jeando") unlock(j.userId, "coup_de_poignard", event.deathDate);
    if (j.type === "countdown" && j.predictedDate && target.userId === j.userId) {
      const days = [event.deathDate, event.announcedDate].filter((d): d is string => !!d).map((d) => daysBetween(j.predictedDate!, d));
      const missedBy = Math.min(...days);
      if (missedBy > 0 && missedBy <= 3) unlock(j.userId, "trois_jours_pres", event.deathDate);
    }
  }

  // 4. Classement, rejoué jour par jour. Avant le premier décès, il ne tient qu'aux bonus de sélection : pas de trône.
  const rankingOn = (day: string | null) =>
    rank(
      input.participants,
      result.scores.filter((s) => s.date === null || (day !== null && s.date <= day)),
      day === null ? [] : events.filter((e) => e.deathDate <= day),
      selectionById,
    );
  const dated = (kind?: string) => result.scores.filter((s) => s.date !== null && (!kind || s.kind === kind)).map((s) => s.date!);
  const firstDeath = dated("death").sort()[0];
  let previous = new Map(rankingOn(null).map((r) => [r.userId, r.rank]));
  for (const day of [...new Set(dated())].sort()) {
    const ranking = rankingOn(day);
    for (const r of ranking) {
      if (r.rank === 1 && firstDeath && day >= firstDeath) unlock(r.userId, "sur_le_trone", day);
      if (previous.get(r.userId)! - r.rank >= 15) unlock(r.userId, "remontada", day);
    }
    previous = new Map(ranking.map((r) => [r.userId, r.rank]));
  }
  if (input.today > season.end) {
    for (const r of result.rankings) {
      if (r.rank === 1) unlock(r.userId, "grande_faucheuse", season.end);
      if (r.rank === 2) unlock(r.userId, "poulidor", season.end);
    }
  }

  return [...unlocked.values()];
}
