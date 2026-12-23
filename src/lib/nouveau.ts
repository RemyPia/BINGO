// « Du nouveau sur ton carton » (accueil) : un seul message, le plus important du moment. Fonction pure, testée.
// D'abord ce qui vient d'arriver, puis ce qui a une date, puis ce qui dure (une quine possible peut rester vraie des semaines).
import { fmtMult, fmtPts, type CandidateView, type JokerType } from "./carton-types";
import { isBirthday } from "./scoring/engine";
import { COLUMNS, completedLines, lineOf } from "./scoring/lines";
import type { RuleSet } from "./scoring/types";

/** Un événement reste « nouveau » 3 jours ; un Bernadette s'annonce 3 jours avant, un changement de tranche d'âge 2 jours avant. */
export const FRAIS = 3;
const BERNADETTE = 3;
const ANNIVERSAIRE = 2;
/** Crève, salaud.e ! : rappel pendant les 30 derniers jours de la saison. */
const CREVE = 30;

export interface Nouveau {
  text: string;
  /** À droite : points, multiplicateur ou âge. */
  value: string | null;
  tone: "neutre" | "gain" | "perte";
  /** Cases du carton entourées en rose. */
  selectionIds: string[];
}

export interface NouveauInput {
  items: CandidateView[];
  /** Jokers posés sur mes candidats, avec leur auteur. Jeand'O seulement après le décès. */
  jokers: { type: JokerType; selectionId: string; own: boolean; by: string; predictedDate: string | null; createdOn: string }[];
  /** Décès de la saison sur mon carton : jour d'enregistrement, et jour de fermeture du vote Cheh s'il est gagné. */
  deaths: Map<string, { recordedOn: string; chehOn: string | null; chehFactor: number }>;
  rules: RuleSet;
  /** Jours de Paris (AAAA-MM-JJ). */
  today: string;
  start: string;
  end: string;
}

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const inDays = (n: number) => (n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`);
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtPts(Math.abs(n))} pt${Math.abs(n) >= 2 ? "s" : ""}`;

export function pickNouveau({ items, jokers, deaths, rules, today, start, end }: NouveauInput): Nouveau | null {
  const bySel = new Map(items.map((c) => [c.selectionId, c]));
  const fresh = (day: string) => day <= today && daysBetween(day, today) < FRAIS;
  const quinePts = rules.specialEvents.find((e) => e.code === "quine")?.points ?? null;
  const inSeason = (c: CandidateView) => !!c.dead && c.dead.date >= start && c.dead.date <= end;

  // 1. Décès enregistrés ces derniers jours, le plus récent d'abord
  const recent = items
    .filter((c) => inSeason(c) && deaths.has(c.selectionId))
    .map((c) => ({ c, ...deaths.get(c.selectionId)! }))
    .sort((a, b) => b.recordedOn.localeCompare(a.recordedOn) || b.c.dead!.date.localeCompare(a.c.dead!.date));
  const cheh = recent.filter((d) => d.chehOn && fresh(d.chehOn)).sort((a, b) => b.chehOn!.localeCompare(a.chehOn!))[0];
  if (cheh) return { text: `Cheh gagné pour ${cheh.c.name}`, value: fmtMult(cheh.chehFactor), tone: "gain", selectionIds: [cheh.c.selectionId] };

  const news = recent.filter((d) => fresh(d.recordedOn));
  if (quinePts !== null && news.length) {
    const lines = completedLines(
      items.filter(inSeason).map((c) => ({ slot: c.slot, date: c.dead!.date, item: c })).sort((a, b) => a.date.localeCompare(b.date)),
      items.filter((c) => c.dead && c.dead.date < start).map((c) => c.slot),
    );
    const done = news.map((d) => lines.find((l) => l.item === d.c)).find((l) => !!l);
    if (done) {
      return {
        text: `Quine grâce à ${done.item.name}`,
        value: signed(quinePts),
        tone: "gain",
        selectionIds: items.filter((c) => lineOf(c.slot) === done.line).map((c) => c.selectionId),
      };
    }
  }
  if (news[0]) {
    const { c } = news[0];
    const jeando = jokers.find((j) => j.type === "jeando" && !j.own && j.selectionId === c.selectionId);
    if (jeando) return { text: `${jeando.by} avait un Jeand'O sur ${c.name}`, value: "0 pt", tone: "perte", selectionIds: [c.selectionId] };
    const pts = c.dead!.points;
    return { text: `${c.name} est parti${c.sex === "F" ? "e" : ""}`, value: pts === null ? null : signed(pts), tone: "gain", selectionIds: [c.selectionId] };
  }

  if (today > end) return null;
  const alive = items.filter((c) => !c.dead);
  const target = (selectionId: string) => {
    const c = bySel.get(selectionId);
    return c && !c.dead ? c : null;
  };

  // 2. Mon Bernadette approche
  for (const j of jokers) {
    const c = j.type === "countdown" && j.own && j.predictedDate ? target(j.selectionId) : null;
    if (!c) continue;
    const n = daysBetween(today, j.predictedDate!);
    if (n < 0 || n > BERNADETTE) continue;
    return { text: `Ton Bernadette sur ${c.name}, c'est ${inDays(n)}`, value: signed(rules.countdownPoints), tone: "neutre", selectionIds: [c.selectionId] };
  }

  // 3. Anniversaires : d'abord ceux qui changent le multiplicateur, puis ceux du jour. Rien sur un mineur.
  const bracket = (age: number) => rules.ageBrackets.find((b) => (b.minAge === null || age >= b.minAge) && (b.maxAge === null || age <= b.maxAge))?.multiplier ?? 1;
  for (let n = 0; n <= ANNIVERSAIRE; n++) {
    const day = addDays(today, n);
    // Avant le début de la saison, le changement de tranche ne joue pas
    if (day < start || day > end) continue;
    for (const c of alive) {
      if (!isBirthday(c.birthDate, day)) continue;
      const age = Number(day.slice(0, 4)) - Number(c.birthDate.slice(0, 4));
      const [before, after] = [bracket(age - 1), bracket(age)];
      if (age <= 18 || before === after) continue;
      return { text: `${c.name} a ${age} ans ${inDays(n)}`, value: `${fmtMult(before)} → ${fmtMult(after)}`, tone: "neutre", selectionIds: [c.selectionId] };
    }
  }
  const birthday = alive.find((c) => isBirthday(c.birthDate, today) && Number(today.slice(0, 4)) - Number(c.birthDate.slice(0, 4)) > 18);
  if (birthday) {
    const age = Number(today.slice(0, 4)) - Number(birthday.birthDate.slice(0, 4));
    return { text: `C'est l'anniversaire de ${birthday.name}`, value: `${age} ans`, tone: "neutre", selectionIds: [birthday.selectionId] };
  }

  // 4. Complicité posée chez moi par un autre joueur
  const complicite = jokers
    .filter((j) => j.type === "complicite" && !j.own && fresh(j.createdOn) && target(j.selectionId))
    .sort((a, b) => b.createdOn.localeCompare(a.createdOn))[0];
  if (complicite) {
    const c = target(complicite.selectionId)!;
    return { text: `${complicite.by} a posé une Complicité sur ${c.name}`, value: null, tone: "neutre", selectionIds: [c.selectionId] };
  }

  // 5. Quine à un mort près
  if (quinePts !== null) {
    const missing: CandidateView[] = [];
    for (let line = 0; line < 5; line++) {
      const row = items.filter((c) => lineOf(c.slot) === line);
      const left = row.filter((c) => !c.dead);
      if (row.length === COLUMNS && left.length === 1) missing.push(left[0]);
    }
    if (missing.length) {
      const text =
        missing.length > 2
          ? `${missing.length} candidats peuvent te donner une quine`
          : `${missing.map((c) => c.name).join(" ou ")} peut te donner une quine`;
      return { text, value: signed(quinePts), tone: "neutre", selectionIds: missing.map((c) => c.selectionId) };
    }
  }

  // 6. Crève, salaud.e ! : la fin de l'année approche
  const creve = jokers.find((j) => j.type === "creve" && j.own && target(j.selectionId));
  const left = daysBetween(today, end) + 1;
  if (creve && today >= start && left <= CREVE) {
    const c = target(creve.selectionId)!;
    return {
      text: `Crève, salaud.e ! ${c.name} n'a plus que ${left} jour${left > 1 ? "s" : ""}`,
      value: signed(rules.creveMalus),
      tone: "perte",
      selectionIds: [c.selectionId],
    };
  }
  return null;
}
