import { describe, expect, it } from "vitest";
import { OTHER, OTHERS, OTHER_COUNTRY_MAX, TARGET, mainCountryFirst, quotaCountry, quotas, select } from "@/lib/selection";
import { BATCHES, buildQuery, categoryFor, deathRange, parseResults, type PoolRow } from "@/lib/wikidata";

let id = 0;
const row = (over: Partial<PoolRow>): PoolRow => {
  id++;
  return { wikidataId: `Q${id}`, name: `Nom ${id}`, birthDate: "1950-01-01", sex: "M", photo: "https://x/p", photoPage: "https://x/p", description: null, countries: ["FR"], category: "Médias", views: 1, title: `Nom ${id}`, sitelinks: 5, footballer: false, ...over };
};
const many = (n: number, over: (i: number) => Partial<PoolRow>) => Array.from({ length: n }, (_, i) => row(over(i)));

describe("quotas de nationalité", () => {
  it("respectent les proportions du tableau et font 18 000", () => {
    const q = quotas();
    expect([...q.values()].reduce((a, b) => a + b, 0)).toBe(TARGET - OTHERS);
    expect(q.get("FR")! / q.get("US")!).toBeCloseTo(290 / 159, 2);
    expect(q.get("GB")! / q.get("IL")!).toBeCloseTo(37 / 4, 0);
  });

  it("comptent un binational une seule fois, la France d'abord", () => {
    expect(quotaCountry(["US", "FR"])).toBe("FR");
    expect(quotaCountry(["IL", "US"])).toBe("US");
    expect(quotaCountry(["CH"])).toBe(OTHER);
    expect(mainCountryFirst(["BE", "CH", "FR"])).toEqual(["FR", "BE", "CH"]);
  });
});

describe("choix des plus connus", () => {
  it("limite le sport à 25 % et les footballeurs à 5 %, même s'ils sont les plus consultés", () => {
    const fr = quotas().get("FR")!;
    const pool = [
      ...many(4000, (i) => ({ category: "Sport", footballer: true, views: 900_000 - i })),
      ...many(4000, (i) => ({ category: "Sport", views: 500_000 - i })),
      ...many(9000, (i) => ({ views: 10_000 - i })),
    ];
    const { rows, counts } = select(pool);
    expect(counts.find((c) => c.country === "FR")).toMatchObject({ wanted: fr, got: fr });
    const foot = rows.filter((r) => r.footballer);
    expect(foot).toHaveLength(Math.round(fr * 0.05));
    expect(rows.filter((r) => r.category === "Sport")).toHaveLength(Math.round(fr * 0.25));
    expect(Math.min(...foot.map((r) => r.views))).toBe(900_000 - foot.length + 1);
  });

  it("varie les autres nationalités et écarte les doublons", () => {
    const twin = { name: "Jean Même", birthDate: "1940-02-02", countries: ["CH"] };
    const { rows } = select([...many(500, () => ({ countries: ["CH"] })), ...many(50, () => ({ countries: ["MA"] })), row({ ...twin, views: 99 }), row({ ...twin, views: 98 })]);
    expect(rows.filter((r) => r.countries[0] === "CH")).toHaveLength(OTHER_COUNTRY_MAX);
    expect(rows.filter((r) => r.countries[0] === "MA")).toHaveLength(50);
    expect(rows.filter((r) => r.name === "Jean Même").map((r) => r.views)).toEqual([99]);
  });
});

describe("lecture de Wikidata", () => {
  it("devine la catégorie par le premier métier de la description", () => {
    expect(categoryFor(["acteur ou actrice"], "footballeur puis acteur français")).toBe("Sport");
    expect(categoryFor(["footballeur ou footballeuse"], "homme politique français")).toBe("Politique / géopolitique");
    expect(categoryFor([], "auteur-compositeur-interprète belge")).toBe("Musique");
    expect(categoryFor([], "rédacteur")).toBeNull();
    expect(categoryFor(["journaliste"], null)).toBe("Médias");
  });

  it("lit les noms rangés sous « mul », sinon le titre de la page", () => {
    // Cas réel (23 déc. 2026) : Michael Caine n'a plus de nom en français ni en anglais, l'import le sautait
    const v = (value: string) => ({ value });
    const b = { p: v("http://www.wikidata.org/entity/Q123351"), title: v("Michael Caine (acteur)"), birth: v("1933-03-14T00:00:00Z"), image: v("http://commons.wikimedia.org/wiki/Special:FilePath/X.jpg"), isos: v("GB") };
    expect(parseResults([{ ...b, labelMul: v("Michael Caine") }])[0].name).toBe("Michael Caine");
    expect(parseResults([b])[0].name).toBe("Michael Caine");
    expect(buildQuery(BATCHES[0], deathRange("2026-12-17"))).toContain('"mul"');
  });

  it("repère les footballeurs, pas le football américain", () => {
    const v = (value: string) => ({ value });
    const b = (desc: string) => ({ p: v("http://www.wikidata.org/entity/Q1"), label: v("X"), title: v("X (sport)"), birth: v("1990-01-01T00:00:00Z"), image: v("http://commons.wikimedia.org/wiki/Special:FilePath/X.jpg"), desc: v(desc), isos: v("SU,RU") });
    expect(parseResults([b("footballeur russe")])[0]).toMatchObject({ footballer: true, title: "X (sport)", countries: ["RU"] });
    expect(parseResults([b("joueur de football américain")])[0]).toMatchObject({ footballer: false, category: "Sport" });
  });

  it("exige une page Wikipédia en français et exclut les pays à quota du reste du monde", () => {
    const world = buildQuery(BATCHES.at(-1)!, deathRange("2026-12-17"));
    expect(world).toContain("<https://fr.wikipedia.org/>");
    expect(world).toContain("MINUS { VALUES ?out { wd:Q142 ");
  });
});
