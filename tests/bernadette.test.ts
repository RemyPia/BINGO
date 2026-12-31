import { describe, expect, it } from "vitest";
import { bernadettesAVenir, dansCombien, jourMois, type Bernadette } from "@/lib/bernadette";

const b = (id: string, date: string, pseudo = id): Bernadette => ({
  id, date, pseudo, personalityId: `p-${id}`, name: id, photo: null, birthDate: "1940-01-01", playerId: `j-${id}`, avatar: null,
});
const ids = (l: Bernadette[]) => l.map((x) => x.id);

describe("page Bernadette", () => {
  it("met le prochain à part, puis les suivants par date", () => {
    const r = bernadettesAVenir([b("c", "2027-12-01"), b("a", "2027-02-10"), b("b", "2027-06-01")], new Set(), "2027-01-11");
    expect([ids(r.prochains), ids(r.suivants)]).toEqual([["a"], ["b", "c"]]);
  });
  it("met en avant tous ceux du même jour", () => {
    const r = bernadettesAVenir([b("a", "2027-02-10", "Zoé"), b("b", "2027-02-10", "Émile"), b("c", "2027-03-01")], new Set(), "2027-01-11");
    expect([ids(r.prochains), ids(r.suivants)]).toEqual([["b", "a"], ["c"]]);
  });
  it("garde celui du jour, retire les dates passées et les candidats morts", () => {
    const r = bernadettesAVenir([b("hier", "2027-02-09"), b("jour", "2027-02-10"), b("mort", "2027-03-01"), b("d", "2027-04-01")], new Set(["p-mort"]), "2027-02-10");
    expect([ids(r.prochains), ids(r.suivants)]).toEqual([["jour"], ["d"]]);
  });
  it("rien à venir", () => {
    expect(bernadettesAVenir([], new Set(), "2027-02-10")).toEqual({ prochains: [], suivants: [] });
  });
  it("écrit les délais et les dates, changement d'heure compris", () => {
    expect(["2027-03-27", "2027-03-28", "2027-03-30"].map((d) => dansCombien(d, "2027-03-27"))).toEqual(["Aujourd'hui", "Demain", "Dans 3 jours"]);
    expect([jourMois("2027-03-01"), jourMois("2027-01-12")]).toEqual(["1er mars", "12 janvier"]);
  });
});
