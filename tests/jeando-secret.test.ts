import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// Faux client Supabase : filtre les lignes avec eq / in / lte, comme l'API
const tables: Record<string, Record<string, unknown>[]> = {};
function query(table: string) {
  let rows = tables[table] ?? [];
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
    in: (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
    lte: (k: string, v: string) => ((rows = rows.filter((r) => String(r[k]) <= v)), q),
    maybeSingle: async () => ({ data: rows[0] ?? null }),
    then: (ok: (r: { data: unknown[] }) => unknown) => Promise.resolve({ data: rows }).then(ok),
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: query }) }));
vi.mock("@/lib/lists", () => ({
  getFullList: async () => ({
    candidates: [{ selectionId: "s1", slot: 1, personalityId: "p1", name: "Candidat", birthDate: "1950-01-01", nationalities: [], deathDate: null }],
    participant: null,
    rules: null,
    categories: [],
  }),
}));

import { getCarton, getPlayerJokers } from "@/lib/carton";
import type { Season } from "@/lib/data";

const season = { id: "2027", starts_at: "2026-12-31T23:00:00Z", ends_at: "2027-12-31T22:59:59Z" } as Season;
const death = { id: "e1", season_id: "2027", personality_id: "p1", death_date: "2027-03-12", status: "confirmed" };

beforeEach(() => {
  tables.events = [];
  // Ce que lit l'auteur du Jeand'O : la base lui montre le sien, même avant le décès
  tables.jokers = [
    { id: "j1", season_id: "2027", user_id: "auteur", type: "jeando", target_selection_id: "s1", predicted_date: null, selections: { user_id: "victime", personality_id: "p1", personalities: { display_name: "Candidat" } } },
  ];
  tables.profiles = [{ id: "victime", pseudo: "Victime", first_name: null, last_name: null, avatar_path: null }];
});

describe("Jeand'O secret", () => {
  it("n'apparaît pas sur le carton de la victime tant que le candidat vit", async () => {
    expect((await getCarton(season, "victime")).items[0].jokers).toEqual([]);
    expect((await getPlayerJokers("2027", "auteur"))[0].secret).toBe(true);
  });

  it("un décès encore à vérifier ne le révèle pas", async () => {
    tables.events = [{ ...death, status: "to_verify" }];
    expect((await getCarton(season, "victime")).items[0].jokers).toEqual([]);
    expect((await getPlayerJokers("2027", "auteur"))[0].secret).toBe(true);
  });

  it("se révèle au décès confirmé", async () => {
    tables.events = [death];
    expect((await getCarton(season, "victime")).items[0].jokers).toEqual(["jeando"]);
    expect((await getPlayerJokers("2027", "auteur"))[0].secret).toBe(false);
  });
});
