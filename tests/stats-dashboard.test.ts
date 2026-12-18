import { describe, expect, it } from "vitest";
import { annualDeathProbability, deathProbabilityWithin } from "@/lib/mortality";
import { ageBin, ageHistogram, alpha3, daysBetween, deathStreak, listAverageAges, projectRanking } from "@/lib/stats-dashboard";

describe("Tables de mortalité", () => {
  it("la probabilité monte avec l'âge, plus forte pour les hommes, moyenne si le sexe est inconnu", () => {
    expect(annualDeathProbability(80, "M")).toBeGreaterThan(annualDeathProbability(70, "M"));
    expect(annualDeathProbability(80, "M")).toBeGreaterThan(annualDeathProbability(80, "F"));
    expect(annualDeathProbability(80, null)).toBeCloseTo((annualDeathProbability(80, "M") + annualDeathProbability(80, "F")) / 2);
    expect(annualDeathProbability(10, "F")).toBe(annualDeathProbability(15, "F"));
    expect(annualDeathProbability(120, "M")).toBe(0.5);
  });

  it("sur une durée : 0 jour = 0, un an = le quotient annuel", () => {
    expect(deathProbabilityWithin(90, "F", 0)).toBe(0);
    expect(deathProbabilityWithin(90, "F", 365)).toBeCloseTo(annualDeathProbability(90, "F"));
    expect(deathProbabilityWithin(90, "F", 100)).toBeLessThan(annualDeathProbability(90, "F"));
  });
});

describe("Tableau de bord des Stats", () => {
  it("jours sans décès, record et 30 derniers jours", () => {
    const s = deathStreak(["2027-01-10", "2027-03-01", "2027-03-01", "2026-12-20"], "2027-01-01", "2027-03-12");
    expect(s.current).toBe(11);
    expect(s.record).toBe(50); // du 10 janvier au 1er mars
    expect(s.last).toBe("2027-03-01");
    expect(s.last30).toHaveLength(30);
    expect(s.last30.filter(Boolean)).toHaveLength(1);
    expect(s.last30[29 - 11]).toBe(true);
    // Aucun décès : on compte depuis le début de la saison
    expect(deathStreak([], "2027-01-01", "2027-01-31").current).toBe(30);
    expect(daysBetween("2027-12-31", "2028-01-01")).toBe(1);
  });

  it("tranches d'âge", () => {
    expect([12, 39, 40, 49, 95, 100, 104].map(ageBin)).toEqual([0, 0, 1, 1, 6, 7, 7]);
    expect(ageHistogram([45, 85, 86, 101])).toEqual([0, 25, 0, 0, 0, 50, 0, 25]);
    expect(ageHistogram([])).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("âge moyen des listes, de la plus vieille à la plus jeune", () => {
    expect(listAverageAges([{ userId: "a", age: 60 }, { userId: "b", age: 90 }, { userId: "a", age: 80 }])).toEqual([
      { userId: "b", average: 90 },
      { userId: "a", average: 70 },
    ]);
  });

  it("classement projeté : les candidats âgés font remonter, écart avec le rang actuel", () => {
    const players = [
      { userId: "a", pseudo: "A", rank: 1, points: 100 },
      { userId: "b", pseudo: "B", rank: 2, points: 90 },
    ];
    const picks = [
      { userId: "b", age: 99, sex: "M" as const, points: 50 },
      { userId: "a", age: 30, sex: "F" as const, points: 50 },
    ];
    const r = projectRanking(players, picks, 365);
    expect(r.map((p) => p.userId)).toEqual(["b", "a"]);
    expect(r[0]).toMatchObject({ projectedRank: 1, delta: 1 });
    expect(r[1]).toMatchObject({ projectedRank: 2, delta: -1 });
    expect(r[0].expectedDeaths).toBeGreaterThan(0.3);
    // Saison terminée : plus rien à espérer
    expect(projectRanking(players, picks, 0).map((p) => p.projected)).toEqual([100, 90]);
  });

  it("codes pays en 3 lettres", () => {
    expect(["FR", "us", "ZZ"].map(alpha3)).toEqual(["FRA", "USA", "ZZ"]);
  });
});
