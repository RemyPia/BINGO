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
      if (p.get("generator")) {
        // Deux lots : la suite est bien demandée
        if (!p.get("gcmtitle")!.includes("décembre")) return Response.json({ batchcomplete: true });
        return p.get("gcmcontinue")
          ? Response.json({ query: { pages: [{ title: "Inconnue", pageprops: { wikibase_item: "Q2" } }, { title: "Sans fiche" }] } })
          : Response.json({ continue: { gcmcontinue: "x", continue: "gcmcontinue||" }, query: { pages: [{ title: "Connu (acteur)", pageprops: { wikibase_item: "Q1" } }] } });
      }
      if (p.get("prop") === "pageviews") return Response.json({ query: { pages: [{ title: "Connu (acteur)", pageviews: { "2026-12-20": 700, "2026-12-22": 9999 } }, { title: "Inconnue", pageviews: { "2026-12-20": 3 } }] } });
      if (p.get("props") === "claims") return Response.json({ entities: { Q142: { claims: { P297: [val("FR")] } } } });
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

it("lit la catégorie du mois, puis signale les absents de la base avec leur notoriété d'avant la mort", async () => {
  rpc.mockImplementation(async (name: string) => ({ data: name === "record_unknown_deaths" ? 1 : ["Q1", "Q2"], error: null }));
  const res = await call("s3cret");
  expect(await res.json()).toEqual({ examined: 2, reported: 1 });
  expect(rpc.mock.calls.map((c) => c[0])).toEqual(["deaths_unseen", "record_deaths", "record_unknown_deaths"]);
  const rows = rpc.mock.calls[2][1].p_rows;
  expect(rows.map((r: { name: string; views: number; countries: string[] }) => [r.name, r.views, r.countries])).toEqual([
    ["Connu", 700, ["FR"]],
    ["Inconnue", 3, ["FR"]],
  ]);
});

it("refuse sans le secret, et passe sans connexion", async () => {
  expect((await call("faux")).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
  expect(new RegExp(`^${config.matcher[0]}$`).test("/api/deces")).toBe(false);
});
