import { describe, expect, it } from "vitest";
import { ageAt, combine, computeScores } from "./engine";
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
    ruleSet: { ...DEFAULT_RULE_SET, criteria: [] },
    chehMode: "vote",
    participants: ["zoe", "tonton"],
    personalities: [],
    selections: [],
    jokers: [],
    events: [],
    adminAwards: [],
    categoriesCount: 10,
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
  it("multiplie en mode multiply : 35 ans assassiné = 10 × 3 × 5 = 150", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1992-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["pas_naturel"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(150);
  });

  it("additionne les écarts en mode add (hypothèse provisoire)", () => {
    expect(combine([3, 5], "add")).toBe(7);
    expect(combine([0.8], "add")).toBeCloseTo(0.8);
    expect(combine([], "add")).toBe(1);
  });

  it("change de résultat sans toucher au code quand le barème change", () => {
    const rules: RuleSet = { ...DEFAULT_RULE_SET, criteria: [], combineMode: "add", basePoints: 20 };
    const r = computeScores(
      baseInput({
        ruleSet: rules,
        personalities: [person("p", "1992-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01", { modifierCodes: ["pas_naturel"] })],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(140);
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
    expect(deathPoints(r, "zoe")).toBe(3);
  });

  it("signale la tranche 90-99 ans non arrêtée et applique ×1", () => {
    const r = computeScores(
      baseInput({
        personalities: [person("p", "1932-01-01")],
        selections: [sel("s", "zoe", "p")],
        events: [death("p", "2027-05-01")],
      }),
    );
    expect(deathPoints(r, "zoe")).toBe(10);
    expect(r.warnings).toContain("age_bracket_undefined:nonagenaire");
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
        ruleSet: { ...DEFAULT_RULE_SET, criteria: [], countdownAddsToDeath: false },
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

  it("au-dessus de 50 % : ×2 et 1 point pour chacun", () => {
    const r = computeScores(input(3, 1));
    expect(total(r, "a")).toBe(21);
    expect(total(r, "b")).toBe(1);
  });

  it("en mode « l'admin coche », seule la case compte", () => {
    const r = computeScores({
      ...input(0, 4),
      chehMode: "admin",
      events: [death("p", "2027-05-01", { chehAdminChecked: true })],
    });
    expect(total(r, "a")).toBe(21);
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
    // Girl Power 3 + Millésimé 3 + Astrologie 4 + Nationalisme 2 + Bonne étoile 3 = 15, plafonné à 5
    expect(line.base).toBe(15);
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
        ruleSet: { ...DEFAULT_RULE_SET, criteria: [] },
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
