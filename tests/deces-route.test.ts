import { afterEach, beforeEach, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/env", () => ({ SUPABASE_URL: "http://x", SUPABASE_KEY: "k" }));

const { POST } = await import("@/app/api/deces/route");
const { config } = await import("@/proxy");
const call = (secret: string) => POST(new Request("https://bingo.test/api/deces", { method: "POST", headers: { authorization: `Bearer ${secret}` } }));

const val = (value: unknown) => ({ rank: "normal", mainsnak: { datavalue: { value } } });
const day = (d: string) => val({ time: `+${d}T00:00:00Z`, precision: 11 });
const humain = (label: string, death: string) => ({ labels: { fr: { value: label } }, claims: { P31: [val({ id: "Q5" })], P27: [val({ id: "Q142" })], P569: [day("1942-06-19")], P570: [day(death)] } });

beforeEach(() => {
  vi.stubEnv("PUSH_SECRET", "s3cret");
  rpc.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const p = new URL(input).searchParams;
      if (p.get("prop") === "pageviews") {
        const jours = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`2026-12-${String(i + 1).padStart(2, "0")}`, 50]));
        return Response.json({ query: { pages: [{ title: "Inconnue", pageviews: { ...jours, "2026-12-21": 90_000 } }] } });
      }
      if (p.get("generator")) {
        // Deux lots : la suite est bien demandée
        if (!p.get("gcmtitle")!.includes("décembre")) return Response.json({ batchcomplete: true });
        return p.get("gcmcontinue")
          ? Response.json({ query: { pages: [{ title: "Inconnue", pageprops: { wikibase_item: "Q2" } }, { title: "Sans fiche" }] } })
          : Response.json({ continue: { gcmcontinue: "x", continue: "gcmcontinue||" }, query: { pages: [{ title: "Connu (acteur)", pageprops: { wikibase_item: "Q1" } }] } });
      }
      return Response.json({ entities: { Q1: humain("Connu", "2026-12-21"), Q2: humain("Inconnue", "2026-12-21") } });
    }),
  );
  vi.useFakeTimers({ now: new Date("2026-12-23T10:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("lit la catégorie du mois en entier et donne les morts à la base", async () => {
  const data: Record<string, unknown> = { deaths_unseen: ["Q1", "Q2"], record_deaths: 1, deaths_unmeasured: [{ wikidata_id: "Q2", title: "Inconnue", death_date: "2026-12-21" }] };
  rpc.mockImplementation(async (name: string) => ({ data: data[name] ?? null, error: null }));
  const res = await call("s3cret");
  expect(await res.json()).toEqual({ examined: 2, to_confirm: 1, measured: 1 });
  expect(rpc.mock.calls.map((c) => c[0])).toEqual(["deaths_unseen", "record_deaths", "deaths_unmeasured", "record_death_views"]);
  // La ruée du jour de la mort ne compte pas : 50 par jour, ramenés à 60 jours
  expect(rpc.mock.calls[3][1].p_rows).toEqual([{ wikidata_id: "Q2", views: 3000 }]);
  expect(rpc.mock.calls[1][1].p_rows.map((r: { title: string; name: string; death_date: string }) => [r.title, r.name, r.death_date])).toEqual([
    ["Connu (acteur)", "Connu", "2026-12-21"],
    ["Inconnue", "Inconnue", "2026-12-21"],
  ]);
});

it("refuse sans le secret, et passe sans connexion", async () => {
  expect((await call("faux")).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
  expect(new RegExp(`^${config.matcher[0]}$`).test("/api/deces")).toBe(false);
});
