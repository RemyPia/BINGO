import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (actual) => ({ ...(await actual<typeof import("react")>()), cache: <T>(f: T) => f }));

/** Faux Supabase avec les deux limites du vrai : 1 000 lignes par lecture, et refus des listes d'identifiants trop longues. */
const MAX_ROWS = 1000;
const MAX_IDS = 200;
type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
let failing: string | null = null;
function query(table: string) {
  let rows = [...(tables[table] ?? [])];
  let exact = false;
  let from = 0;
  let to = Infinity;
  let error: { message: string } | null = null;
  const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
  const result = () => {
    if (failing === table && from > 0) error = { message: "coupure" };
    const data = error ? null : rows.slice(from, Math.min(to + 1, from + MAX_ROWS));
    return { data, error, count: exact && !error ? rows.length : null };
  };
  const q = {
    select: (_: string, o?: { count?: string }) => ((exact = o?.count === "exact"), q),
    order: (k: string) => (rows.sort((a, b) => String(a[k]).localeCompare(String(b[k]))), q),
    range: (a: number, b: number) => ((from = a), (to = b), q),
    eq: (k: string, v: unknown) => keep((r) => r[k] === v),
    neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
    lt: (k: string, v: string) => keep((r) => String(r[k]) < v),
    in: (k: string, v: unknown[]) => {
      if (v.length > MAX_IDS) error = { message: "URI too long" };
      return keep((r) => v.includes(r[k]));
    },
    single: async () => ({ data: rows[0] ?? null }),
    then: (ok: (r: ReturnType<typeof result>) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve().then(result).then(ok, ko),
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: query, rpc: async () => ({ data: [] }) }) }));

import { loadScoringInput, type Season } from "@/lib/data";
import { computeScores } from "@/lib/scoring/engine";

const PLAYERS = 100;
const season = { id: "2027", year: 2027, rule_set_id: "r", cheh_mode: "vote", starts_at: "2026-12-31T23:00:00Z", ends_at: "2027-12-31T22:59:59Z" } as unknown as Season;
const players = Array.from({ length: PLAYERS }, (_, i) => `joueur-${String(i).padStart(3, "0")}`);
const picks = players.flatMap((user_id, p) =>
  Array.from({ length: 20 }, (_, i) => ({ id: `s-${p}-${i}`, season_id: "2027", user_id, personality_id: `p-${p}-${i}`, category_id: null, is_insider: false, slot: i + 1 })),
);
tables.rule_sets = [{ id: "r", base_points: 100, combine_mode: "multiply", selection_cap: null, countdown_points: 101, countdown_adds_to_death: true, cheh_threshold: 0.5, cheh_base: "players", cheh_bonus_includes_holder: false }];
tables.season_participants = players.map((user_id) => ({ season_id: "2027", user_id, list_status: "validated", submitted_at: null }));
tables.selections = picks;
tables.personalities = picks.map((s) => ({ id: s.personality_id, display_name: s.personality_id, last_name: null, birth_date: "1940-01-01", death_date: null, sex: "M", category_id: null, personality_nationalities: [] }));
// Un décès dans la liste de chaque joueur
tables.events = players.map((_, p) => ({ id: `e-${p}`, season_id: "2027", personality_id: `p-${p}-19`, death_date: "2027-03-01", announced_on: null, status: "confirmed", event_modifiers: [] }));

describe("une saison à 100 joueurs, 2 000 candidats tous différents", () => {
  it("toutes les listes et toutes les fiches sont lues, une seule fois chacune", async () => {
    const { input } = (await loadScoringInput(season))!;
    expect(input.participants).toHaveLength(PLAYERS);
    expect(new Set(input.selections.map((s) => s.id)).size).toBe(2000);
    expect(input.selections).toHaveLength(2000);
    expect(new Set(input.personalities.map((p) => p.id)).size).toBe(2000);
  });

  it("chaque joueur marque le décès de sa liste", async () => {
    const { input } = (await loadScoringInput(season))!;
    const { rankings } = computeScores(input);
    expect(rankings).toHaveLength(PLAYERS);
    expect(rankings.filter((r) => r.deathsCount === 1)).toHaveLength(PLAYERS);
  });

  it("une page illisible arrête le calcul au lieu de fausser les points", async () => {
    failing = "selections";
    await expect(loadScoringInput(season)).rejects.toThrow("coupure");
    failing = null;
  });
});
