import { describe, expect, it } from "vitest";
import { CHOICE_CODES, CRITERIA_GROUPS, explain, groupByCode } from "@/lib/explications";
import { DEFAULT_RULE_SET } from "@/lib/scoring/defaults";

describe("règles affichées pendant la composition", () => {
  it("chaque bonus de sélection est rangé une seule fois, sans « Autres »", () => {
    const groups = groupByCode(DEFAULT_RULE_SET.criteria, CRITERIA_GROUPS);
    expect(groups.map((g) => g.title)).not.toContain("Autres");
    expect(groups.flatMap((g) => g.items.map((i) => i.code)).sort()).toEqual(DEFAULT_RULE_SET.criteria.map((c) => c.code).sort());
  });

  it("un bonus ajouté par une migration reste visible dans « Autres »", () => {
    expect(groupByCode([{ code: "nouveau" }], CRITERIA_GROUPS)).toEqual([{ title: "Autres", items: [{ code: "nouveau" }] }]);
  });

  it("les règles liées au choix des candidats existent dans le barème", () => {
    const codes = [...DEFAULT_RULE_SET.modifiers, ...(DEFAULT_RULE_SET.specialEvents ?? [])].map((x) => x.code);
    for (const code of CHOICE_CODES) expect(codes).toContain(code);
  });

  it("les seuils viennent du barème, et la description de la feuille sert par défaut", () => {
    expect(explain("normie", { min: 8 }, null)).toContain("8 joueur.ses");
    expect(explain("panel", {}, "Les 10 catégories représentées")).toBe("Les 10 catégories représentées");
  });
});
