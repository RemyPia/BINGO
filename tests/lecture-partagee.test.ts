import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Season } from "@/lib/data";

vi.mock("server-only", () => ({}));
const taches: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (f: () => Promise<unknown>) => void taches.push(f()) }));
const blobs = new Map<string, string>();
let panne: "non" | "erreur" | "muet" = "non";
let appels = 0;
const acces = <T>(f: () => T): Promise<T> => {
  appels++;
  return panne === "muet" ? new Promise<T>(() => {}) : panne === "erreur" ? Promise.reject(new Error("panne")) : Promise.resolve(f());
};
vi.mock("@netlify/blobs", () => ({
  getStore: () => ({
    get: (k: string) => acces(() => JSON.parse(blobs.get(k) ?? "null")),
    setJSON: (k: string, v: unknown) => acces(() => void blobs.set(k, JSON.stringify(v))),
  }),
}));

const REVELATION = "2027-01-01T17:00:00Z";
const season = { id: "2027", rule_set_id: "r", reveal_at: REVELATION } as Season;
/** Un nouveau serveur : mémoire vide, même stockage. */
const serveur = async () => {
  vi.resetModules();
  return (await import("@/lib/lecture-partagee")).lecturePartagee;
};
const base = (complet = true) => vi.fn(async () => ({ valeur: { n: 1 }, complet }));
const ecrit = () => Promise.all(taches.splice(0));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-01T18:00:00Z") });
  vi.spyOn(console, "error").mockImplementation(() => {});
  blobs.clear();
  taches.length = 0;
  panne = "non";
  appels = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("lecture partagée", () => {
  it("100 visites dans la minute : une seule lecture, puis une nouvelle après une minute", async () => {
    const lire = base();
    const l = await serveur();
    for (let i = 0; i < 100; i++) expect((await l("stats", season, lire)).valeur).toEqual({ n: 1 });
    expect(lire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(lire).toHaveBeenCalledTimes(1);
    await l("stats", season, lire);
    expect(lire).toHaveBeenCalledTimes(2);
  });

  it("un autre serveur reprend la lecture du premier", async () => {
    await (await serveur())("stats", season, base());
    await ecrit();
    const lire = base();
    expect((await (await serveur())("stats", season, lire)).valeur).toEqual({ n: 1 });
    expect(lire).not.toHaveBeenCalled();
  });

  it("rien n'est gardé avant la révélation, ni dans les 30 s qui suivent, ni sans date", async () => {
    for (const [heure, reveal_at] of [["2027-01-01T16:59:00Z", REVELATION], ["2027-01-01T17:00:10Z", REVELATION], ["2027-01-01T18:00:00Z", null]] as const) {
      vi.setSystemTime(new Date(heure));
      const lire = base();
      const l = await serveur();
      await l("stats", { ...season, reveal_at }, lire);
      await l("stats", { ...season, reveal_at }, lire);
      expect(lire).toHaveBeenCalledTimes(2);
    }
    expect(appels).toBe(0);
  });

  it("une lecture incomplète n'est pas gardée", async () => {
    const lire = base(false);
    const l = await serveur();
    await l("stats", season, lire);
    await l("stats", season, lire);
    expect(lire).toHaveBeenCalledTimes(2);
    expect(blobs.size).toBe(0);
  });

  it("révélation ou barème changés : on relit", async () => {
    const lire = base();
    const l = await serveur();
    await l("stats", season, lire);
    await l("stats", { ...season, rule_set_id: "r2" }, lire);
    await l("stats", { ...season, reveal_at: "2027-01-01T16:00:00Z" }, lire);
    expect(lire).toHaveBeenCalledTimes(3);
  });

  it.each(["erreur", "muet"] as const)("stockage en panne (%s) : la page lit la base, puis laisse le stockage tranquille", async (p) => {
    panne = p;
    const lire = base();
    const l = await serveur();
    const page = l("stats", season, lire);
    await vi.advanceTimersByTimeAsync(600);
    expect((await page).valeur).toEqual({ n: 1 });
    await l("hall-of-fame", season, base());
    expect(appels).toBe(1);
  });
});
