import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (actual) => ({ ...(await actual<typeof import("react")>()), cache: <T>(f: T) => f }));

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
// Faux client Supabase : filtre et trie les lignes comme l'API
function query(table: string) {
  let rows = [...(tables[table] ?? [])];
  const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => keep((r) => r[k] === v),
    neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
    in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
    lt: (k: string, v: string) => keep((r) => String(r[k]) < v),
    order: (k: string, o?: { ascending: boolean }) => ((rows = rows.sort((a, b) => (Number(a[k]) - Number(b[k])) * (o?.ascending === false ? -1 : 1))), q),
    limit: (n: number) => ((rows = rows.slice(0, n)), q),
    single: async () => ({ data: rows[0] ?? null }),
    then: (ok: (r: { data: Row[] }) => unknown) => Promise.resolve({ data: rows }).then(ok),
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: query, rpc: async () => ({ data: [] }) }) }));

import { getCurrentSeason, getListSeason, getNextSeason, loadScoringInput, seasonFromParam } from "@/lib/data";
import { computeScores } from "@/lib/scoring/engine";

const season = (year: number, status: string) => ({
  id: String(year), year, status, rule_set_id: "rs", cheh_mode: "vote",
  starts_at: `${year - 1}-12-31T23:00:00Z`, ends_at: `${year}-12-31T22:59:59Z`,
});

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  tables.seasons = [season(2028, "preparation"), season(2026, "archived"), season(2027, "running")];
});

describe("saison en cours et saison à venir", () => {
  it("2027 reste en cours, les listes se font pour 2028", async () => {
    expect((await getCurrentSeason())?.year).toBe(2027);
    expect((await getNextSeason())?.year).toBe(2028);
    expect((await getListSeason())?.year).toBe(2028);
  });

  it("une seule saison ouverte : elle sert partout", async () => {
    tables.seasons = [season(2026, "archived"), season(2027, "running")];
    expect((await getListSeason())?.year).toBe(2027);
    expect(await getNextSeason()).toBeNull();
  });

  it("?saison= ne donne accès qu'aux saisons ouvertes", async () => {
    const current = await getCurrentSeason();
    expect((await seasonFromParam("2028", current))?.year).toBe(2028);
    expect((await seasonFromParam("2026", current))?.year).toBe(2027);
    expect((await seasonFromParam(undefined, current))?.year).toBe(2027);
  });
});

describe("mort en 2027, encore dans une liste 2028", () => {
  it("est un Zombie, sans point de mort", async () => {
    tables.rule_sets = [{ id: "rs", base_points: 10, combine_mode: "multiply", selection_cap: 39, countdown_points: 101, countdown_adds_to_death: true, cheh_threshold: 0.5, cheh_base: "players", cheh_bonus_includes_holder: true }];
    tables.selection_criteria = [{ id: "c", rule_set_id: "rs", code: "zombie", label: "Zombie", points: -1, evaluation: "auto", params: {}, sort_order: 1 }];
    tables.season_participants = [{ season_id: "2028", user_id: "zoe", list_status: "validated" }];
    tables.selections = [{ id: "s", season_id: "2028", user_id: "zoe", personality_id: "p", category_id: null, is_insider: false }];
    tables.personalities = [{ id: "p", display_name: "P", last_name: "P", birth_date: "1940-01-01", sex: "M", category_id: null, personality_nationalities: [] }];
    tables.events = [
      { id: "e", season_id: "2027", personality_id: "p", death_date: "2027-12-20", status: "confirmed" },
      { id: "autre", season_id: "2027", personality_id: "hors-liste", death_date: "2027-05-01", status: "confirmed" },
    ];
    const loaded = await loadScoringInput((await getNextSeason())!);
    expect(loaded!.input.events.map((e) => e.id)).toEqual(["e"]);
    const { rankings } = computeScores({ ...loaded!.input, today: "2028-02-01" });
    expect(rankings[0]).toMatchObject({ userId: "zoe", totalPoints: -1, deathPoints: 0, deathsCount: 0 });

    // Même résultat quand seule la fiche connaît le décès (import Wikidata), et jamais deux fois le malus
    tables.personalities[0].death_date = "2019-05-01";
    expect((await loadScoringInput((await getNextSeason())!))!.input.events.map((e) => e.id)).toEqual(["e"]);
    tables.events = [];
    const known = await loadScoringInput((await getNextSeason())!);
    expect(known!.input.events).toMatchObject([{ personalityId: "p", deathDate: "2019-05-01" }]);
    expect(computeScores({ ...known!.input, today: "2028-02-01" }).rankings[0]).toMatchObject({ totalPoints: -1, deathsCount: 0 });

    // Fiche datée d'après le début de la saison : pas un Zombie, le décès doit être saisi par un admin
    tables.personalities[0].death_date = "2028-01-15";
    expect((await loadScoringInput((await getNextSeason())!))!.input.events).toEqual([]);
  });
});
