import { describe, expect, it } from "vitest";
import { ageAt, combine, computeScores, isBirthday } from "./engine";
import { distinctNationalities, evaluateCriteria, selectionTotal } from "./criteria";
import { DEFAULT_RULE_SET } from "./defaults";
import type { DeathEvent, Joker, Personality, RuleSet, ScoringInput, Selection } from "./types";

// Fabrique une liste de candidats variés (aucun critère de sélection ne tombe par hasard)
function makePeople(prefix: string, n: number, overrides: Partial<Personality> = {}): Personality[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${prefix}${i}`,
    displayName: `${prefix}${i} ${String.fromCharCode(65 + (i % 26))}nom`,
    lastName: `${String.fromCharCode(65 + (i % 26))}nom`,
    birthDate: `19${String(30 + i).padStart(2, "0")}-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
    sex: i % 2 ? "F" : "M",
    categoryId: `c${i % 5}`,
    nationalities: [i % 3 ? "FR" : "BE"],
    ...overrides,
  }));
}

function baseInput(partial: Partial<ScoringInput> = {}): ScoringInput {
  return {
    ruleSet: { ...DEFAULT_RULE_SET, criteria: [], specialEvents: [] },
    chehMode: "vote",
    participants: ["zoe", "tonton"],
    personalities: [],
    selections: [],
    jokers: [],
    events: [],
    adminAwards: [],
    categoriesCount: 10,
    season: { year: 2027, start: "2027-01-01", end: "2027-12-31" },
    today: "2027-07-01",
    ...partial,
  };
}

const person = (id: string, birthDate: string, extra: Partial<Personality> = {}): Personality => ({
  id,
  displayName: id,
  birthDate,
  sex: "M",
  categoryId: "c1",
  nationalities: ["FR"],
  ...extra,
});
const sel = (id: string, userId: string, personalityId: string, isInsider = false): Selection => ({
  id,
  userId,
  personalityId,
  isInsider,
});
const death = (personalityId: string, deathDate: string, extra: Partial<DeathEvent> = {}): DeathEvent => ({
  id: `e-${personalityId}`,
  personalityId,
  deathDate,
  modifierCodes: [],
  ...extra,
});
const deathPoints = (r: ReturnType<typeof computeScores>, userId: string) =>
  r.scores.filter((s) => s.userId === userId && s.kind === "death").reduce((a, s) => a + s.points, 0);
const total = (r: ReturnType<typeof computeScores>, userId: string) =>
  r.rankings.find((x) => x.userId === userId)!.totalPoints;

describe("âge", () => {
  it("compte les années révolues au jour du décès", () => {
    expect(ageAt("1950-06-15", "2027-06-14")).toBe(76);
    expect(ageAt("1950-06-15", "2027-06-15")).toBe(77);
  });
});

describe("combinaison des multiplicateurs", () => {
  it("multiplie en mode multiply : 35 ans assassiné = 10 × 3 × 3 = 90", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1992-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["pas_naturel"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(90);
  });

  it("additionne les écarts en mode add (hypothèse provisoire)", () => {
    expect(combine([3, 5], "add")).toBe(7);
    expect(combine([0.8], "add")).toBeCloseTo(0.8);
    expect(combine([], "add")).toBe(1);
  });

  it("change de résultat sans toucher au code quand le barème change", () => {
    const rules: RuleSet = { ...DEFAULT_RULE_SET, criteria: [], specialEvents: [], combineMode: "add", basePoints: 20 };
    const r = computeScores(
      baseInput({
        ruleSet: rules,
        personalities: [person("p", "1992-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["pas_naturel"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(100);
  });
});

describe("règles de cumul", () => {
  it("Déloyal et Pas naturel : seul le plus favorable compte", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1960-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["pas_naturel", "deloyal"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(100);
  });

  it("Âge de raison et Trou de la sécu : seul le plus pénalisant compte", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1944-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["trou_secu"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(8);
  });

  it("Ridé·e l'emporte sur Trou de la sécu", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1920-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["trou_secu"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(2);
  });

  it("signale une tranche sans valeur et applique ×1", () => {
    const r = computeScores(
      baseInput({
        ruleSet: { ...DEFAULT_RULE_SET, criteria: [], specialEvents: [], ageBrackets: DEFAULT_RULE_SET.ageBrackets.map((b) => (b.code === "schnock" ? { ...b, multiplier: null } : b)) },
        personalities: [person("p", "1932-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(10);
    expect(r.warnings).toContain("age_bracket_undefined:schnock");
  });

  it("Délit d'initié multiplie par 3", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1960-01-01")],
        selections: [sel("s", "zoe", "p", true)],
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(30);
  });
});

describe("L'évidence même", () => {
  it("s'applique quand 2 joueurs ont le même candidat", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1960-01-01")],
        selections: [sel("s1", "zoe", "p"), sel("s2", "tonton", "p")],
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(6);
    expect(deathPoints(r, "tonton")).toBe(6);
  });

  it("une personnalité choisie par tous meurt : tout le monde marque, à égalité", () => {
    const players = ["a", "b", "c", "d"];
    const r = computeScores(
      baseInput({
        participants: players,
        personalities: [person("p", "1990-01-01")],
        selections: players.map((u) => sel(`s-${u}`, u, "p")),
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(r.rankings.every((row) => row.totalPoints === 18 && row.rank === 1)).toBe(true);
  });
});

describe("jokers", () => {
  const people = [person("p", "1960-01-01"), person("q", "1960-01-01")];
  const selections = [sel("sz", "zoe", "p"), sel("st", "tonton", "q")];

  it("Compte à rebours : 101 points seulement pour la date exacte", () => {
    const jokers: Joker[] = [{ userId: "zoe", type: "countdown", targetSelectionId: "sz", predictedDate: "2027-05-01" }];
    const exact = computeScores(
      baseInput({ personalities: people, selections, jokers, events: [death("p", "2027-05-01")] }),
    );
    expect(total(exact, "zoe")).toBe(111);
    const late = computeScores(
      baseInput({ personalities: people, selections, jokers, events: [death("p", "2027-05-02")] }),
    );
    expect(total(late, "zoe")).toBe(10);
  });

  it("Compte à rebours peut remplacer les points du décès si le barème le dit", () => {
    const jokers: Joker[] = [{ userId: "zoe", type: "countdown", targetSelectionId: "sz", predictedDate: "2027-05-01" }];
    const r = computeScores(
      baseInput({
        ruleSet: { ...DEFAULT_RULE_SET, criteria: [], specialEvents: [], countdownAddsToDeath: false },
        personalities: people,
        selections,
        jokers,
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(total(r, "zoe")).toBe(101);
  });

  it("Complicité : le complice reçoit les mêmes points, le titulaire garde les siens", () => {
    const jokers: Joker[] = [{ userId: "tonton", type: "complicite", targetSelectionId: "sz" }];
    const r = computeScores(
      baseInput({ personalities: people, selections, jokers, events: [death("p", "1990-05-01".replace("1990", "2027"))] }),
    );
    expect(total(r, "zoe")).toBe(10);
    expect(total(r, "tonton")).toBe(10);
  });

  it("Syndrome Jeand'O : seule la ligne du titulaire visé passe à 0", () => {
    const shared = [sel("sz", "zoe", "p"), sel("st", "tonton", "p"), sel("sc", "corbillard", "p")];
    const jokers: Joker[] = [{ userId: "tonton", type: "jeando", targetSelectionId: "sz" }];
    const r = computeScores(
      baseInput({
        participants: ["zoe", "tonton", "corbillard"],
        personalities: people,
        selections: shared,
        jokers,
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(0);
    expect(deathPoints(r, "tonton")).toBe(6);
    expect(deathPoints(r, "corbillard")).toBe(6);
  });
});

describe("Cheh", () => {
  const input = (yes: number, no: number) =>
    baseInput({
      participants: ["a", "b", "c", "d"],
      personalities: [person("p", "1960-01-01")],
      selections: [sel("s", "a", "p")],
      events: [death("p", "2027-05-01", { cheh: { yes, no } })],
    });

  it("à 50 % pile : pas de bonus", () => {
    const r = computeScores(input(2, 2));
    expect(total(r, "a")).toBe(10);
    expect(total(r, "b")).toBe(0);
  });

  it("au-dessus de 50 % : ×2 pour qui l'a, 1 point pour tous les autres", () => {
    const r = computeScores(input(3, 1));
    expect(["a", "b", "c", "d"].map((u) => total(r, u))).toEqual([20, 1, 1, 1]);
  });

  it("plusieurs joueurs ont le candidat : ×2 pour chacun, sans le +1", () => {
    const base = input(3, 1);
    const r = computeScores({ ...base, selections: [sel("s", "a", "p"), sel("t", "b", "p")] });
    // 10 × 2 (Cheh) × 0,6 (L'évidence même)
    expect(["a", "b", "c", "d"].map((u) => total(r, u))).toEqual([12, 12, 1, 1]);
  });

  it("en mode « l'admin coche », seule la case compte", () => {
    const r = computeScores({
      ...input(0, 4),
      chehMode: "admin",
      events: [death("p", "2027-05-01", { chehAdminChecked: true })],
    });
    expect(total(r, "a")).toBe(20);
  });
});

describe("points de sélection", () => {
  it("Girl Power et le plafond", () => {
    const people = makePeople("f", 20, { sex: "F", birthDate: "1950-04-04", nationalities: ["FR"] });
    const r = computeScores(
      baseInput({
        ruleSet: { ...DEFAULT_RULE_SET, selectionCap: 5 },
        participants: ["zoe"],
        personalities: people,
        selections: people.map((p, i) => sel(`s${i}`, "zoe", p.id)),
      }),
    );
    const line = r.scores.find((s) => s.kind === "selection")!;
    // Girl Power 3 + Millésimé 3 + Astrologie 3 + Nationalisme 2 + Bonne étoile 2 + Hipster 2
    // + Midi les zouzous 1 + Des chiffres et des lettres 1 = 17, plafonné à 5
    expect(line.base).toBe(17);
    expect(line.points).toBe(5);
  });

  it("Alain Rey dépend de la décision de l'admin", () => {
    const people = makePeople("x", 20);
    const input = baseInput({
      ruleSet: { ...DEFAULT_RULE_SET, criteria: DEFAULT_RULE_SET.criteria.filter((c) => c.code === "alain_rey") },
      participants: ["zoe"],
      personalities: people,
      selections: people.map((p, i) => sel(`s${i}`, "zoe", p.id)),
    });
    expect(computeScores(input).scores).toHaveLength(0);
    const r = computeScores({ ...input, adminAwards: [{ userId: "zoe", criterionCode: "alain_rey", awarded: true }] });
    expect(total(r, "zoe")).toBe(3);
  });
});

describe("classement", () => {
  it("départage par les points de décès, puis par le nombre de décès", () => {
    const people = [person("p1", "1960-01-01"), person("p2", "1960-01-01"), person("p3", "1990-01-01")];
    const r = computeScores(
      baseInput({
        participants: ["zoe", "tonton", "corbillard"],
        personalities: people,
        selections: [sel("a", "zoe", "p1"), sel("b", "zoe", "p2"), sel("c", "tonton", "p3")],
        events: [death("p1", "2027-02-01"), death("p2", "2027-03-01"), death("p3", "2027-04-01")],
      }),
    );
    // zoe 20 pts (2 décès), tonton 30 pts (1 décès)
    expect(r.rankings.map((x) => [x.userId, x.rank])).toEqual([
      ["tonton", 1],
      ["zoe", 2],
      ["corbillard", 3],
    ]);
  });
});

// ---------------------------------------------------------------------------
// Règles 2027
// ---------------------------------------------------------------------------
const only = (...codes: string[]): RuleSet => ({ ...DEFAULT_RULE_SET, criteria: [], specialEvents: DEFAULT_RULE_SET.specialEvents.filter((e) => codes.includes(e.code)) });
describe("Reboot", () => {
  const reboot = DEFAULT_RULE_SET.criteria.find((c) => c.code === "reboot")!;
  const retard = DEFAULT_RULE_SET.criteria.find((c) => c.code === "retard")!;
  const bonus = DEFAULT_RULE_SET.criteria.find((c) => c.code === "grosses_tetes")!;
  const total = (awarded: string[], cap: number | null) => {
    const rules = { ...DEFAULT_RULE_SET, selectionCap: cap, criteria: [reboot, retard, bonus] };
    return selectionTotal(rules, evaluateCriteria(rules, [], { categoriesCount: 10 }, awarded.map((c) => ({ userId: "zoe", criterionCode: c, awarded: true }))).awarded).total;
  };
  it("démarre à -5, plafond ou non", () => {
    expect(total([], 39)).toBe(0);
    expect(total(["reboot"], 39)).toBe(-5);
    expect(total(["reboot", "grosses_tetes"], 39)).toBe(5);
    expect(total(["reboot", "grosses_tetes"], 8)).toBe(3);
  });
  it("Liste en retard : -2, après le plafond, cumulable avec Reboot", () => {
    expect(total(["retard"], 39)).toBe(-2);
    expect(total(["retard", "grosses_tetes"], 8)).toBe(6);
    expect(total(["retard", "reboot"], 39)).toBe(-7);
  });
});

const withCriteria = (...codes: string[]): RuleSet => ({ ...DEFAULT_RULE_SET, specialEvents: [], criteria: DEFAULT_RULE_SET.criteria.filter((c) => codes.includes(c.code)) });
const specialOf = (r: ReturnType<typeof computeScores>, code: string) =>
  Object.fromEntries(r.scores.filter((s) => s.detail.special === code).map((s) => [s.userId, s.points]));

describe("points de mort 2027", () => {
  const one = (birth: string, codes: string[] = []) =>
    deathPoints(computeScores(baseInput({ personalities: [person("p", birth)], selections: [sel("s", "zoe", "p")], events: [death("p", "2027-06-15", { modifierCodes: codes })] })), "zoe");

  it.each([
    ["2009-06-16", 50], // 17 ans
    ["2009-06-15", 30], // 18 ans ce jour-là
    ["1987-06-16", 30], // 39 ans
    ["1987-06-15", 15], // 40 ans
    ["1967-06-16", 15], // 59 ans
    ["1967-06-15", 10], // 60 ans
    ["1947-06-15", 8], // 80 ans
    ["1937-06-15", 6], // 90 ans
    ["1927-06-15", 2], // 100 ans
  ])("né le %s : %d points", (birth, points) => expect(one(birth)).toBe(points));

  it.each([
    ["pas_naturel", 30],
    ["deloyal", 100],
    ["strike", 50],
    ["contre_son_camp", 30],
    ["iatrogenese", 20],
    ["en_retard", 20],
    ["mourir_sur_scene", 40],
    ["darwin_award", 30],
    ["hubris", 50],
    ["trou_secu", 8],
    ["injection_letale", 0],
  ])("%s à 60 ans : %d points", (code, points) => expect(one("1967-06-15", [code])).toBe(points));

  it("les bonus se combinent, l'injection létale annule tout", () => {
    expect(one("1990-01-01", ["hubris", "mourir_sur_scene"])).toBe(600);
    expect(one("1990-01-01", ["hubris", "injection_letale"])).toBe(0);
    expect(combine([3, 0], "add")).toBe(0);
  });

  it("Normie remplace L'évidence même à partir de 10 joueurs (pas de cumul)", () => {
    const at = (n: number) => {
      const players = Array.from({ length: n }, (_, i) => `j${i}`);
      const r = computeScores(baseInput({ participants: players, personalities: [person("p", "1960-01-01")], selections: players.map((u) => sel(`s-${u}`, u, "p")), events: [death("p", "2027-05-01")] }));
      return deathPoints(r, "j0");
    };
    expect(at(9)).toBe(6);
    expect(at(10)).toBe(3); // 10 × 0,3 (Normie seul)
  });

  it("En famille : seulement pour le joueur qui avait les deux, au second décès", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("pere", "1960-01-01"), person("fils", "1960-01-01")],
        selections: [sel("a", "zoe", "pere"), sel("b", "zoe", "fils"), sel("c", "tonton", "fils")],
        events: [death("pere", "2027-02-01"), death("fils", "2027-03-01", { modifierCodes: ["en_famille"], relativeEventId: "e-pere" })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(10 + 30); // 10 × 5 × 0,6 (L'évidence même)
    expect(deathPoints(r, "tonton")).toBe(6);
  });
});

describe("points de sélection 2027", () => {
  const list = (rules: RuleSet, mine: Personality[], extra: Partial<ScoringInput> = {}) => {
    const r = computeScores(
      baseInput({ ruleSet: rules, participants: ["zoe"], personalities: mine, selections: mine.map((p, i) => sel(`s${i}`, "zoe", p.id)), ...extra }),
    );
    return r.scores.find((s) => s.kind === "selection" && s.userId === "zoe")?.points ?? 0;
  };

  it("Zombie : -1 par candidat mort avant la saison, sans points de mort", () => {
    const people = makePeople("z", 20);
    const input = { events: [death("z0", "2026-12-30"), death("z1", "2020-01-01")] };
    expect(list(withCriteria("zombie"), people, input)).toBe(-2);
    const r = computeScores(baseInput({ participants: ["zoe"], personalities: people, selections: people.map((p, i) => sel(`s${i}`, "zoe", p.id)), ...input }));
    expect(deathPoints(r, "zoe")).toBe(0);
    expect(r.rankings[0].deathsCount).toBe(0);
  });

  it("Monomaniaque se cumule avec Entresoi", () => {
    const rules = withCriteria("monomaniaque", "entresoi");
    expect(list(rules, makePeople("m", 20, { categoryId: "c1" }))).toBe(3);
    expect(list(rules, makePeople("m", 20).map((p, i) => ({ ...p, categoryId: `c${i % 3}` })))).toBe(1);
    expect(list(rules, makePeople("m", 20).map((p, i) => ({ ...p, categoryId: `c${i % 4}` })))).toBe(0);
  });

  it("Hipster, Midi les zouzous, Des chiffres et des lettres comparent toutes les listes", () => {
    const people = [person("jeune", "2005-01-01"), person("vieux", "1925-01-01"), person("milieu", "1960-01-01"), person("autre", "1970-01-01")];
    const r = computeScores(
      baseInput({
        ruleSet: withCriteria("hipster", "midi_zouzous", "chiffres_lettres"),
        participants: ["zoe", "tonton", "corbillard"],
        personalities: people,
        selections: [sel("a", "zoe", "jeune"), sel("b", "zoe", "milieu"), sel("c", "tonton", "vieux"), sel("d", "tonton", "milieu"), sel("e", "corbillard", "autre")],
      }),
    );
    expect(Object.fromEntries(r.scores.map((s) => [s.userId, s.points]))).toEqual({ zoe: 1, tonton: 1, corbillard: 2 });
  });

  it("Auberge espagnole : un binational ne compte que pour une nationalité", () => {
    expect(distinctNationalities([["FR", "BE"], ["FR"], ["BE"]])).toBe(2);
    expect(distinctNationalities([["FR", "BE"], ["FR"]])).toBe(2);
    const six = Array.from({ length: 6 }, (_, i) => person(`d${i}`, "1950-01-01", { nationalities: [`A${i}`, `B${i}`] }));
    expect(list(withCriteria("auberge_espagnole"), six)).toBe(0);
  });

  it("Nationalisme : la nationalité choisie par le joueur pour un binational est la seule qui compte", () => {
    const people = makePeople("n", 20, { nationalities: ["FR"] });
    people[0] = { ...people[0], nationalities: ["FR", "BE"] };
    const selections = people.map((p, i) => sel(`s${i}`, "zoe", p.id));
    const run = (nationality: string | null) =>
      list(withCriteria("nationalisme"), people, { selections: selections.map((s, i) => (i === 0 ? { ...s, nationality } : s)) });
    expect(run(null)).toBe(0);
    expect(run("BE")).toBe(0);
    expect(run("FR")).toBe(2);
    // Une nationalité qu'il n'a pas ne compte pas
    expect(run("IT")).toBe(0);
  });

  it("Homophile : 10 candidats avec le même prénom ou le même nom", () => {
    const named = (first: string, last: string, n: number) =>
      makePeople(`h${first}${last}`, n).map((p) => ({ ...p, displayName: `${first} ${last}`, lastName: last }));
    const rules = withCriteria("homophile");
    expect(list(rules, [...named("Jean", "Dupont", 5), ...named("Jean", "Martin", 5), ...makePeople("x", 10)])).toBe(3);
    expect(list(rules, [...named("Alice", "Ferrand", 5), ...named("Hugo", "Ferrand", 5), ...makePeople("x", 10)])).toBe(3);
    expect(list(rules, [...named("Jean", "Dupont", 9), ...makePeople("x", 11)])).toBe(0);
    // Prénom composé : « Jean-Pierre » n'est pas « Jean »
    expect(list(rules, [...named("Jean-Pierre", "Bacri", 5), ...named("Jean", "Gabin", 5), ...makePeople("x", 10)])).toBe(0);
  });

  it("le total est plafonné à 39", () => {
    expect(DEFAULT_RULE_SET.selectionCap).toBe(39);
  });
});

describe("jokers 2027", () => {
  const people = [person("p", "1960-01-01"), person("q", "1960-01-01")];
  const selections = [sel("sz", "zoe", "p"), sel("st", "tonton", "q")];

  it("Le Bernadette accepte la date de l'annonce officielle", () => {
    const jokers: Joker[] = [{ userId: "zoe", type: "countdown", targetSelectionId: "sz", predictedDate: "2027-05-03" }];
    const events = [death("p", "2027-05-01", { announcedDate: "2027-05-03" })];
    expect(total(computeScores(baseInput({ personalities: people, selections, jokers, events })), "zoe")).toBe(111);
  });

  it("Crève, salaud.e ! : +10 au décès, -10 si le candidat finit l'année", () => {
    const jokers: Joker[] = [{ userId: "zoe", type: "creve", targetSelectionId: "sz" }];
    const base = { personalities: people, selections, jokers };
    expect(total(computeScores(baseInput({ ...base, events: [death("p", "2027-05-01")] })), "zoe")).toBe(20);
    expect(total(computeScores(baseInput({ ...base, today: "2027-12-31" })), "zoe")).toBe(0);
    expect(total(computeScores(baseInput({ ...base, today: "2028-01-01" })), "zoe")).toBe(-10);
  });

  it("Crève, salaud.e ! : +10 aussi sur un Précoce, rien sur un Zombie", () => {
    const jokers: Joker[] = [{ userId: "zoe", type: "creve", targetSelectionId: "sz" }];
    const go = (recordedAt: string, today = "2027-01-01") =>
      computeScores(baseInput({ ruleSet: { ...DEFAULT_RULE_SET, criteria: [], specialEvents: [] }, personalities: people, selections, jokers, today, validatedAt: { zoe: "2026-12-23T14:49:28Z" }, events: [death("p", "2026-12-28", { recordedAt })] }));
    expect(total(go("2026-12-28T19:02:10Z"), "zoe")).toBe(10);
    expect(total(go("2026-12-28T19:02:10Z", "2028-01-01"), "zoe")).toBe(10);
    expect(go("2026-12-28T19:02:10Z").rankings.find((r) => r.userId === "zoe")!.deathsCount).toBe(0);
    expect(total(go("2026-12-20T10:00:00Z"), "zoe")).toBe(0);
  });

  it("deux Complicités rapportent chacune les points du titulaire", () => {
    const jokers: Joker[] = [
      { userId: "corbillard", type: "complicite", targetSelectionId: "sz" },
      { userId: "corbillard", type: "complicite", targetSelectionId: "st" },
    ];
    const r = computeScores(baseInput({ participants: ["zoe", "tonton", "corbillard"], personalities: people, selections, jokers, events: [death("p", "2027-05-01"), death("q", "2027-06-01", { modifierCodes: ["hubris"] })] }));
    expect(total(r, "corbillard")).toBe(60);
  });
});

describe("événements spéciaux", () => {
  it("Quine : 10 points par ligne complète, le jour du décès qui la complète", () => {
    const four = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "z"].map((id) => person(id, "1960-01-01"));
    const mine = four.map((p, i) => ({ ...sel(`s${i}`, "a", p.id), slot: p.id === "z" ? 12 : i + 1 }));
    const go = (evts: DeathEvent[]) => {
      const r = computeScores(baseInput({ ruleSet: only("quine"), participants: ["a"], personalities: four, selections: mine, today: "2027-12-01", events: evts }));
      return r.scores.filter((l) => l.detail.special === "quine").map((l) => [l.date, l.points, l.eventId, l.detail.line]);
    };
    const d = (id: string, day: string) => death(id, day);
    // Ligne 1 complète le 4 avril ; ligne 2 (cases 5-8) incomplète
    expect(go([d("q1", "2027-01-01"), d("q2", "2027-02-01"), d("q4", "2027-04-01"), d("q3", "2027-03-01"), d("q5", "2027-05-01")])).toEqual([["2027-04-01", 10, "e-q4", 1]]);
    expect(go([d("q1", "2027-01-01"), d("q2", "2027-02-01"), d("q3", "2027-03-01")])).toEqual([]);
    // Deux lignes : 20 points
    expect(go(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"].map((id, i) => d(id, `2027-0${(i % 9) + 1}-01`))).map((x) => x[1])).toEqual([10, 10]);
    // Un mort d'avant la saison occupe sa case, mais seul il ne fait rien
    const withZombie = (evts: DeathEvent[]) => {
      const sels = mine.map((s) => (s.personalityId === "z" ? { ...s, slot: 4 } : s.personalityId === "q4" ? { ...s, slot: 12 } : s));
      const r = computeScores(baseInput({ ruleSet: only("quine"), participants: ["a"], personalities: four, selections: sels, today: "2027-12-01", events: evts }));
      return r.scores.filter((l) => l.detail.special === "quine").map((l) => [l.date, l.points]);
    };
    expect(withZombie([d("z", "2026-06-01"), d("q1", "2027-01-01"), d("q2", "2027-02-01"), d("q3", "2027-03-01")])).toEqual([["2027-03-01", 10]]);
    expect(withZombie([d("z", "2026-06-01")])).toEqual([]);
  });

  const players = ["a", "b", "c"];
  const people = ["p1", "p2", "p3"].map((id) => person(id, "1960-01-01"));
  const selections = [sel("sa", "a", "p1"), sel("sb", "b", "p2"), sel("sc", "c", "p3")];
  const run = (code: string, today: string, events: DeathEvent[], extra: Partial<ScoringInput> = {}) =>
    specialOf(computeScores(baseInput({ ruleSet: only(code), participants: players, personalities: people, selections, today, events, ...extra })), code);
  const events = [death("p2", "2027-06-01"), death("p1", "2027-03-01", { modifierCodes: ["hubris"] })];

  it("First Blood au premier mort, Voiture balai au dernier une fois l'année finie", () => {
    expect(run("first_blood", "2027-07-01", events)).toEqual({ a: 5 });
    expect(run("voiture_balai", "2027-12-31", events)).toEqual({});
    expect(run("voiture_balai", "2028-01-01", events)).toEqual({ b: 5 });
  });

  it("Envoie KDO au 81212 : le jour de l'anniversaire du joueur", () => {
    expect(run("kdo", "2027-07-01", events, { birthdays: { a: "1985-03-01", b: "1990-06-02", c: "1990-06-01" } })).toEqual({ a: 10 });
    expect(isBirthday("1992-02-29", "2027-02-28")).toBe(true);
    expect(isBirthday("1992-02-29", "2028-02-28")).toBe(false);
  });

  it("Trick or treat : le dernier à avoir marqué vole 5 points au leader, après le 31 octobre", () => {
    expect(run("trick_or_treat", "2027-10-31", events)).toEqual({});
    expect(run("trick_or_treat", "2027-11-01", events)).toEqual({ b: 5, a: -5 });
    // Un décès de novembre n'y change rien
    expect(run("trick_or_treat", "2027-12-01", [...events, death("p3", "2027-11-15")])).toEqual({ b: 5, a: -5 });
    // Le leader est aussi le dernier à avoir marqué : il ne se vole pas lui-même
    expect(run("trick_or_treat", "2027-11-01", [events[1]])).toEqual({});
  });

  it("Lanterne rouge : le dernier du classement au 25 décembre", () => {
    expect(run("lanterne_rouge", "2027-12-24", events)).toEqual({});
    expect(run("lanterne_rouge", "2027-12-25", events)).toEqual({ c: 5 });
    expect(run("lanterne_rouge", "2027-12-31", [...events, death("p3", "2027-12-28", { modifierCodes: ["deloyal"] })])).toEqual({ c: 5 });
  });

  it("Death Note : le plus de candidats morts, une fois l'année finie (ex æquo : tous)", () => {
    expect(run("death_note", "2027-12-31", events)).toEqual({});
    expect(run("death_note", "2028-01-01", events)).toEqual({ a: 5, b: 5 });
    expect(run("death_note", "2028-01-01", events, { selections: [...selections, sel("sa2", "a", "p3")] , })).toEqual({ a: 5, b: 5 });
    expect(run("death_note", "2028-01-01", [...events, death("p3", "2027-09-01")], { selections: [...selections.slice(0, 2), sel("sa2", "a", "p3")] })).toEqual({ a: 5 });
    expect(run("death_note", "2028-01-01", [])).toEqual({});
  });

  it("Anonyme mais pourtant : accordé par un admin, une fois par joueur, à sa date", () => {
    const specialAwards = [
      { userId: "b", code: "anonyme", date: "2027-04-02" },
      { userId: "b", code: "anonyme", date: "2027-05-02" },
      { userId: "inconnu", code: "anonyme", date: "2027-04-02" },
    ];
    expect(run("anonyme", "2027-07-01", events, { specialAwards })).toEqual({ b: 5 });
    const r = computeScores(baseInput({ ruleSet: only("anonyme"), participants: players, personalities: people, selections, events, specialAwards }));
    expect(r.scores.find((x) => x.detail.special === "anonyme")?.date).toBe("2027-04-02");
  });

  it("Clitis Wood : -5 par Normie encore vivant, une fois l'année finie", () => {
    const ten = Array.from({ length: 10 }, (_, i) => `j${i}`);
    const input = (today: string, ev: DeathEvent[]) =>
      specialOf(computeScores(baseInput({ ruleSet: only("clitis_wood"), participants: [...ten, "seul"], personalities: people, selections: ten.map((u) => sel(`s-${u}`, u, "p1")), today, events: ev })), "clitis_wood");
    expect(input("2027-12-31", [])).toEqual({});
    expect(input("2028-01-01", [])).toEqual(Object.fromEntries(ten.map((u) => [u, -5])));
    expect(input("2028-01-01", [death("p1", "2027-05-01")])).toEqual({});
  });
});

describe("goal-average", () => {
  it("à égalité partout, passe devant celui qui a pris le moins de malus", () => {
    const people = [person("p1", "1960-01-01"), person("p2", "1960-01-01"), person("q", "1960-01-01")];
    const r = computeScores(
      baseInput({
        today: "2028-01-01",
        ruleSet: only("voiture_balai", "first_blood"),
        participants: ["a", "b"],
        personalities: people,
        selections: [sel("a1", "a", "p1"), sel("a2", "a", "q"), sel("b1", "b", "p2")],
        // a : 10 + 5 ; b : 10 + 5. Crève raté de a : -10, compensé par 10 points d'alibi
        jokers: [{ userId: "a", type: "creve", targetSelectionId: "a2" }],
        birthdays: {},
        events: [death("p1", "2027-03-01"), death("p2", "2027-04-01")],
        adminAwards: [{ userId: "a", criterionCode: "grosses_tetes", awarded: true }],
      }),
    );
    expect(r.rankings.map((x) => [x.userId, x.totalPoints])).toEqual([["b", 15], ["a", 5]]);
    const withBonus = computeScores(
      baseInput({
        today: "2028-01-01",
        ruleSet: { ...only("voiture_balai", "first_blood"), criteria: DEFAULT_RULE_SET.criteria.filter((c) => c.code === "grosses_tetes") },
        participants: ["a", "b"],
        personalities: people,
        selections: [sel("a1", "a", "p1"), sel("a2", "a", "q"), sel("b1", "b", "p2")],
        jokers: [{ userId: "a", type: "creve", targetSelectionId: "a2" }],
        events: [death("p1", "2027-03-01"), death("p2", "2027-04-01")],
        adminAwards: [{ userId: "a", criterionCode: "grosses_tetes", awarded: true }],
      }),
    );
    expect(withBonus.rankings.map((x) => [x.userId, x.totalPoints, x.rank])).toEqual([["b", 15, 1], ["a", 15, 2]]);
  });
});
