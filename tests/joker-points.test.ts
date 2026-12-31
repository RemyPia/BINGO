import { describe, expect, it } from "vitest";
import { jokerPoints, jokersTotal } from "@/lib/joker-points";

const j = (type: "countdown" | "complicite" | "jeando" | "creve", predictedDate: string | null = null, deathDate: string | null = null) => ({ type, predictedDate, deathDate });

describe("points des jokers", () => {
  it("reprend les points du calcul, malus compris", () => {
    expect(jokerPoints(j("countdown", "2027-03-01", "2027-03-01"), 101, "2027-03-02")).toBe(101);
    // Date de l'annonce officielle : le calcul l'emporte sur la date du décès
    expect(jokerPoints(j("countdown", "2027-03-02", "2027-03-01"), 101, "2027-03-03")).toBe(101);
    expect(jokerPoints(j("complicite", null, "2027-03-01"), 27, "2027-03-02")).toBe(27);
    expect(jokerPoints(j("creve"), -10, "2028-01-01")).toBe(-10);
  });
  it("n'affiche rien tant que le joker n'est pas joué", () => {
    expect(jokerPoints(j("countdown", "2027-03-01"), undefined, "2027-02-01")).toBeNull();
    expect(jokerPoints(j("complicite"), undefined, "2027-02-01")).toBeNull();
    expect(jokerPoints(j("creve"), undefined, "2027-02-01")).toBeNull();
  });
  it("Bernadette raté : 0, mais pas avant que le décès ait pu être confirmé", () => {
    expect(jokerPoints(j("countdown", "2027-03-01", "2027-02-10"), undefined, "2027-02-11")).toBe(0);
    expect(jokerPoints(j("countdown", "2027-03-01"), undefined, "2027-03-03")).toBeNull();
    expect(jokerPoints(j("countdown", "2027-03-01"), undefined, "2027-03-04")).toBe(0);
  });
  it("Jeand'O : jamais de points", () => {
    expect(jokerPoints(j("jeando", null, "2027-03-01"), undefined, "2027-03-02")).toBeNull();
  });
  it("total des jokers joués", () => {
    expect(jokersTotal([{ points: null }])).toBeNull();
    expect(jokersTotal([{ points: 101 }, { points: -10 }, { points: null }])).toBe(91);
  });
});
