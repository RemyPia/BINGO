import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

import { obtainedBonuses, type Candidate } from "@/lib/lists";
import { DEFAULT_RULE_SET as rules } from "@/lib/scoring/defaults";

const START = "2027-01-01";
const cats = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, name: `Catégorie ${i}` }));
/** 20 candidats sans point commun : ni année, ni mois, ni lettre, ni pays, 5 catégories sur 6. */
const list = (f: (i: number) => Partial<Candidate> = () => ({})) =>
  Array.from({ length: 20 }, (_, i) => ({
    selectionId: `s${i}`,
    personalityId: `p${i}`,
    name: `P${i} ${String.fromCharCode(97 + i)}nom`,
    lastName: `${String.fromCharCode(97 + i)}nom`,
    birthDate: `19${30 + i}-0${(i % 9) + 1}-11`,
    sex: i % 2 ? "F" : "M",
    categoryId: `c${i % 5}`,
    nationalities: [i % 2 ? "FR" : "BE"],
    chosenNationality: null,
    isInsider: false,
    deathDate: null,
    falseStart: false,
    ...f(i),
  })) as Candidate[];
const run = (l: Candidate[], codes: string[] = [], scored: string[] = []) =>
  obtainedBonuses(rules, l, cats, START, { awards: codes.map((c) => ({ userId: "u", criterionCode: c, awarded: true })), scored });
const pts = (code: string) => rules.criteria.find((c) => c.code === code)!.points;

describe("bonus de sélection du profil joueur", () => {
  it("rien d'acquis : liste vide", () => {
    expect(run(list())).toMatchObject({ items: [], total: 0, capped: false });
  });

  it("ne montre que l'acquis, avec ce qui réunit les candidats", () => {
    const r = run(list((i) => (i < 10 ? { birthDate: `1945-0${(i % 9) + 1}-${10 + i}` } : {})));
    expect(r.items.map((b) => [b.code, b.detail, b.points])).toEqual([["millesime", "Année 1945", pts("millesime")]]);
  });

  it("compte un malus par Zombie, pas pour un Précoce", () => {
    const r = run(list((i) => (i < 3 ? { deathDate: "2026-05-01", falseStart: i === 2 } : {})));
    expect(r.items).toMatchObject([{ code: "zombie", points: 2 * pts("zombie") }]);
    expect(r.total).toBe(2 * pts("zombie"));
  });

  it("ajoute les décisions des admins et les critères entre listes du dernier calcul, pas les autres", () => {
    const r = run(list(), ["aptonymes"], ["hipster", "girl_power"]);
    expect(r.items.map((b) => b.code).sort()).toEqual(["aptonymes", "hipster"]);
    expect(r.total).toBe(pts("aptonymes") + pts("hipster"));
  });
});
