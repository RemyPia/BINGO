import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (actual) => ({ ...(await actual<typeof import("react")>()), cache: <T>(f: T) => f }));

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
function query(table: string) {
  let rows = [...(tables[table] ?? [])];
  const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (k: string, v: unknown) => keep((r) => r[k] === v),
    in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
    lte: (k: string, v: string) => keep((r) => String(r[k]) <= v),
    maybeSingle: async () => ({ data: rows[0] ?? null }),
    then: (ok: (r: { data: Row[] }) => unknown) => Promise.resolve({ data: rows }).then(ok),
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: query }) }));

import { getCarton } from "@/lib/carton";
import { seasonDeathsCount } from "@/lib/carton-types";
import type { Season } from "@/lib/data";
import { getFullList, searchPersonalities } from "@/lib/lists";
import { buildQuery, deathRange, neutralDescription, parseResults, BATCHES } from "@/lib/wikidata";

const season = { id: "2027", year: 2027, rule_set_id: null, starts_at: "2026-12-31T23:00:00Z", ends_at: "2027-12-31T22:59:59Z" } as unknown as Season;
const person = (id: string, death_date: string | null) => ({ id, display_name: id, last_name: id, birth_date: "1940-01-01", death_date, sex: "M", category_id: null, photo_path: null, description: null, is_private: false, created_by: null, is_active: true, personality_nationalities: [] });
const people = [person("vivant", null), person("fiche", "2019-05-01"), person("saisi", null), person("en-saison", null)];

beforeEach(() => {
  tables.personalities = people;
  tables.events = [
    { id: "e1", personality_id: "saisi", death_date: "2026-11-02", status: "confirmed" },
    { id: "e2", personality_id: "en-saison", death_date: "2027-02-03", status: "confirmed" },
  ];
  tables.selections = people.map((p, i) => ({ id: `s${i}`, slot: i + 1, season_id: "2027", user_id: "zoe", personality_id: p.id, category_id: null, is_insider: false, personalities: p }));
  tables.profiles = [{ id: "zoe", pseudo: "Zoé" }];
});
const status = (list_status: string) => (tables.season_participants = [{ season_id: "2027", user_id: "zoe", list_status }]);
const dead = async () => (await getCarton(season, "zoe")).items.filter((i) => i.dead).map((i) => i.name);

describe("candidats déjà morts", () => {
  it.each(["draft", "submitted", "refused"])("liste %s : rien ne trahit les morts d'avant la saison", async (s) => {
    status(s);
    expect(await dead()).toEqual(["en-saison"]);
  });

  it.each(["validated", "locked"])("liste %s : ils apparaissent", async (s) => {
    status(s);
    expect(await dead()).toEqual(["fiche", "saisi", "en-saison"]);
  });

  it("ils apparaissent sur le carton mais ne comptent pas dans le nombre de décès", async () => {
    status("validated");
    const { items } = await getCarton(season, "zoe");
    expect(items.filter((i) => i.dead)).toHaveLength(3);
    expect(seasonDeathsCount(items, "2027-01-01")).toBe(1);
  });

  it("l'admin les voit à la validation", async () => {
    status("submitted");
    const { candidates } = await getFullList(season, "zoe", { showZombies: true });
    expect(candidates.filter((c) => c.deathDate).map((c) => c.name)).toEqual(["fiche", "saisi", "en-saison"]);
  });

  it("la recherche ne marque que les morts de la saison", async () => {
    const { results } = await searchPersonalities(season, {});
    expect(results.filter((r) => r.deathDate).map((r) => r.name)).toEqual(["en-saison"]);
  });
});

describe("import des morts récents", () => {
  it("s'arrête à 10 ans", () => {
    expect(deathRange("2026-12-17")).toEqual({ from: "2016-12-17", to: "2026-12-17" });
    expect(deathRange("2028-02-29").from).toBe("2018-02-28");
    const q = buildQuery(BATCHES[0], deathRange("2026-12-17"));
    expect(q).toContain('?d >= "2016-12-17T00:00:00Z"');
    // Les vivants viennent dans le même appel
    expect(q).toContain("!BOUND(?d)");
  });

  it("garde la date, pas les indices dans la description", () => {
    const v = (value: string) => ({ value });
    const row = { p: v("http://www.wikidata.org/entity/Q1"), label: v("X"), birth: v("1943-01-01T00:00:00Z"), death: v("2021-09-06T00:00:00Z"), image: v("http://commons.wikimedia.org/wiki/Special:FilePath/X.jpg"), desc: v("acteur français (1943-2021)") };
    expect(parseResults([row])[0]).toMatchObject({ deathDate: "2021-09-06", description: "acteur français" });
    expect(parseResults([{ ...row, death: undefined }])[0]).not.toHaveProperty("deathDate");
    expect(neutralDescription("chanteuse morte en scène")).toBeNull();
    expect(neutralDescription("président de 1995 à 2007")).toBeNull();
    expect(neutralDescription("mortier et feuilles, auteur")).toBe("mortier et feuilles, auteur");
  });
});
