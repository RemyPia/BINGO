import { afterEach, expect, it, vi } from "vitest";
import { fetchViews } from "@/lib/pageviews";

afterEach(() => vi.unstubAllGlobals());

it("additionne les jours et redemande les pages laissées sans réponse", async () => {
  const calls: string[][] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const titles = new URL(url).searchParams.get("titles")!.split("|");
    calls.push(titles);
    return {
      ok: true,
      json: async () => ({
        query: {
          normalized: titles.includes("b b") ? [{ from: "b b", to: "B b" }] : [],
          pages: titles.map((t) => (t === "A" && calls.length === 1 ? { title: t } : t === "Z" ? { title: t, missing: true } : { title: t === "b b" ? "B b" : t, pageviews: { j1: 10, j2: null, j3: 5 } })),
        },
      }),
    };
  });
  const views = await fetchViews(["A", "b b", "Z", "A"]);
  expect([...views].sort()).toEqual([["A", 15], ["Z", 0], ["b b", 15]]);
  expect(calls).toEqual([["A", "b b", "Z"], ["A"]]);
});
