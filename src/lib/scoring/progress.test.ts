import { describe, expect, it } from "vitest";
import { evaluateCriteria, type ListEntry } from "./criteria";
import { DEFAULT_RULE_SET } from "./defaults";
import { criteriaProgress } from "./progress";
import type { Personality } from "./types";

const CATS = ["c0", "c1", "c2", "c3"];
const entry = (i: number, p: Partial<Personality> = {}): ListEntry => ({
  selection: { id: `s${i}`, userId: "u", personalityId: `p${i}`, categoryId: p.categoryId ?? "c0", isInsider: false },
  person: { id: `p${i}`, displayName: `Nom ${i}`, lastName: `Nom${i}`, birthDate: `19${30 + i}-0${(i % 9) + 1}-11`, sex: "F", categoryId: "c0", nationalities: ["FR"], ...p },
});
const list = (n: number, f: (i: number) => Partial<Personality> = () => ({})) => Array.from({ length: n }, (_, i) => entry(i, f(i)));
const run = (entries: ListEntry[], zombies: string[] = []) => {
  const all = criteriaProgress(DEFAULT_RULE_SET, entries, { categories: CATS, zombies: new Set(zombies) });
  return (code: string) => all.find((c) => c.code === code)!;
};

describe("avancement des bonus de sélection", () => {
  it("« tous » : possible tant que la liste tient, hors de portée au premier écart, obtenu à 20", () => {
    expect(run(list(5))("girl_power")).toMatchObject({ state: "possible", done: 5, target: 20 });
    const broken = run(list(5, (i) => (i === 2 ? { sex: "M" } : {})))("girl_power");
    expect(broken).toMatchObject({ state: "hors_portee", done: 4 });
    expect(broken.ids).not.toContain("s2");
    expect(run(list(20))("girl_power").state).toBe("obtenu");
  });

  it("Millésimé : compte l'année la plus fournie et devient hors de portée sans assez de places", () => {
    const year = (k: number) => (i: number) => (i < k ? { birthDate: `1926-0${(i % 9) + 1}-02` } : {});
    expect(run(list(12, year(7)))("millesime")).toMatchObject({ state: "possible", done: 7, target: 10, keys: ["1926"] });
    expect(run(list(18, year(7)))("millesime").state).toBe("hors_portee");
    expect(run(list(18, year(10)))("millesime").state).toBe("obtenu");
  });

  it("Entresoi et Monomaniaque : un maximum de catégories", () => {
    const p = run(list(20, (i) => ({ categoryId: CATS[i % 3] })));
    expect(p("entresoi")).toMatchObject({ state: "obtenu", done: 3, target: 3, isMax: true });
    expect(p("monomaniaque")).toMatchObject({ state: "hors_portee", done: 3, target: 1 });
  });

  it("Nationalisme : une double nationalité ne compte pas", () => {
    expect(run(list(4, (i) => (i === 0 ? { nationalities: ["FR", "BE"] } : {})))("nationalisme")).toMatchObject({ state: "hors_portee", done: 3 });
  });

  it("Zombie n'apparaît que s'il coûte des points ; les bonus admin et inter-listes sont à part", () => {
    expect(run(list(3))("zombie")).toBeUndefined();
    expect(run(list(3), ["p0", "p1"])("zombie")).toMatchObject({ state: "malus", points: -2, ids: ["s0", "s1"] });
    expect(run(list(3))("hipster").state).toBe("listes");
    expect(run(list(3))("aptonymes").state).toBe("admin");
  });

  it("sur une liste complète, « obtenu » correspond exactement au calcul des points", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let k = 0; k < 300; k++) {
      const spread = 1 + (k % 5);
      const entries = list(20, () => ({
        sex: rnd(spread) ? "M" : "F",
        birthDate: `194${rnd(spread)}-0${1 + rnd(spread)}-1${rnd(spread)}`,
        lastName: "ABCDE"[rnd(spread)] + "x",
        categoryId: CATS[rnd(Math.min(4, spread))],
        nationalities: rnd(6) ? [`N${rnd(spread * 4)}`] : ["N1", "N2"],
      }));
      const got = criteriaProgress(DEFAULT_RULE_SET, entries, { categories: CATS, zombies: new Set() }).filter((c) => c.state === "obtenu").map((c) => c.code);
      const want = evaluateCriteria(DEFAULT_RULE_SET, entries, { categoriesCount: CATS.length }, []).awarded.map((c) => c.code);
      expect(got).toEqual(want);
    }
  });
});
