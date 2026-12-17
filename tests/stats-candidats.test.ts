import { describe, expect, it } from "vitest";
import { genderShares, nationalityCounts, percents, type StatPerson } from "@/lib/candidate-stats";

const p = (id: string, sex: StatPerson["sex"], ...nationalities: string[]): StatPerson => ({ id, sex, nationalities });

describe("Stats des candidats", () => {
  it("les pourcentages font toujours 100", () => {
    expect(percents([1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
    expect(percents([46, 112])).toEqual([29, 71]);
    expect(percents([0, 0])).toEqual([0, 0]);
  });

  it("hommes / femmes : un candidat choisi par deux joueurs compte une fois, « Autre » masqué s'il est vide", () => {
    expect(genderShares([p("a", "F"), p("a", "F"), p("b", "M"), p("c", "M"), p("d", "M"), p("e", null)])).toEqual([
      { key: "M", label: "Hommes", count: 3, percent: 75 },
      { key: "F", label: "Femmes", count: 1, percent: 25 },
    ]);
    expect(genderShares([p("a", "X"), p("b", "M")]).map((g) => g.label)).toEqual(["Hommes", "Femmes", "Autre"]);
    expect(genderShares([])).toEqual([]);
  });

  it("nationalités : un binational compte dans ses deux pays, égalités par ordre alphabétique", () => {
    expect(nationalityCounts([p("a", "F", "FR", "BE"), p("a", "F", "FR", "BE"), p("b", "M", "FR"), p("c", "M", "DE")])).toEqual([
      { code: "FR", name: "France", count: 2 },
      { code: "DE", name: "Allemagne", count: 1 },
      { code: "BE", name: "Belgique", count: 1 },
    ]);
  });
});
