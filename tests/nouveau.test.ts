import { describe, expect, it } from "vitest";
import type { CandidateView } from "@/lib/carton-types";
import { pickNouveau, type NouveauInput } from "@/lib/nouveau";
import type { RuleSet } from "@/lib/scoring/types";

const rules = {
  countdownPoints: 101,
  creveMalus: -10,
  specialEvents: [{ code: "quine", label: "Quine", points: 10 }],
  ageBrackets: [
    { code: "a", label: "", minAge: null, maxAge: 17, multiplier: 5, stackGroup: null },
    { code: "b", label: "", minAge: 18, maxAge: 39, multiplier: 3, stackGroup: null },
    { code: "c", label: "", minAge: 40, maxAge: 79, multiplier: 1, stackGroup: null },
    { code: "d", label: "", minAge: 80, maxAge: null, multiplier: 0.8, stackGroup: null },
  ],
} as unknown as RuleSet;

const card = (over: Record<number, Partial<CandidateView>> = {}) =>
  Array.from({ length: 20 }, (_, i) => ({ selectionId: `s${i + 1}`, slot: i + 1, name: `N${i + 1}`, birthDate: "1960-11-11", sex: "M", dead: null, ...over[i + 1] }) as CandidateView);
const dead = (date: string, points: number | null = 8) => ({ dead: { eventId: "e", date, points } });
const rec = (recordedOn: string, chehOn: string | null = null) => ({ recordedOn, chehOn, chehFactor: chehOn ? 2 : 1 });
const run = (o: Partial<NouveauInput>) => pickNouveau({ items: card(), jokers: [], deaths: new Map(), rules, today: "2027-05-10", start: "2027-01-01", end: "2027-12-31", ...o });
const joker = (o: Partial<NouveauInput["jokers"][number]>) => ({ type: "countdown" as const, selectionId: "s1", own: true, by: "Zoé", predictedDate: null, createdOn: "2027-01-05", ...o });

describe("Du nouveau sur ton carton", () => {
  it("se tait quand il n'y a rien à dire", () => expect(run({})).toBeNull());

  it("quine à un mort près : nomme le candidat, deux candidats, puis les compte", () => {
    const row = (l: number) => Object.fromEntries([1, 2, 3].map((i) => [l * 4 + i, dead("2027-02-01")]));
    expect(run({ items: card(row(0)) })).toMatchObject({ text: "N4 peut te donner une quine", value: "+10 pts", selectionIds: ["s4"] });
    expect(run({ items: card({ ...row(0), ...row(1) }) })?.text).toBe("N4 ou N8 peut te donner une quine");
    expect(run({ items: card({ ...row(0), ...row(1), ...row(2) }) })?.text).toBe("3 candidats peuvent te donner une quine");
  });

  it("quine obtenue : les morts d'avant la saison occupent leur case, la ligne est entourée", () => {
    const items = card({ 1: dead("2026-12-20"), 2: dead("2027-02-01"), 3: dead("2027-03-01"), 4: dead("2027-05-08") });
    const deaths = new Map([["s4", rec("2027-05-09")]]);
    expect(run({ items, deaths })).toMatchObject({ text: "Quine grâce à N4", tone: "gain", selectionIds: ["s1", "s2", "s3", "s4"] });
  });

  it("décès : 3 jours après l'enregistrement, accordé, puis plus rien ; jamais un mort d'avant la saison", () => {
    const items = card({ 5: { ...dead("2027-05-01"), sex: "F" } });
    expect(run({ items, deaths: new Map([["s5", rec("2027-05-08")]]) })).toMatchObject({ text: "N5 est partie", value: "+8 pts" });
    expect(run({ items, deaths: new Map([["s5", rec("2027-05-07")]]) })).toBeNull();
    expect(run({ items: card({ 5: dead("2026-12-30") }), deaths: new Map([["s5", rec("2027-05-10")]]) })).toBeNull();
  });

  it("Jeand'O révélé et Cheh gagné passent devant le décès", () => {
    const items = card({ 5: dead("2027-05-09", 0) });
    const jokers = [joker({ type: "jeando", selectionId: "s5", own: false })];
    expect(run({ items, jokers, deaths: new Map([["s5", rec("2027-05-10")]]) })).toMatchObject({ text: "Zoé avait un Jeand'O sur N5", value: "0 pt", tone: "perte" });
    expect(run({ items, deaths: new Map([["s5", rec("2027-05-09", "2027-05-10")]]) })).toMatchObject({ text: "Cheh gagné pour N5", value: "×2" });
  });

  it("Bernadette : de 3 jours avant jusqu'au jour dit, sur un vivant", () => {
    const at = (predictedDate: string) => run({ jokers: [joker({ predictedDate })] })?.text;
    expect(at("2027-05-13")).toBe("Ton Bernadette sur N1, c'est dans 3 jours");
    expect(at("2027-05-10")).toBe("Ton Bernadette sur N1, c'est aujourd'hui");
    expect(at("2027-05-14")).toBeUndefined();
    expect(at("2027-05-09")).toBeUndefined();
  });

  it("anniversaires : changement de tranche avant celui du jour, 29 février, mineurs et veille de saison ignorés", () => {
    expect(run({ items: card({ 2: { birthDate: "1960-05-10" }, 3: { birthDate: "1947-05-12" } }) })).toMatchObject({ text: "N3 a 80 ans dans 2 jours", value: "×1 → ×0,8" });
    expect(run({ items: card({ 2: { birthDate: "1960-05-10" } }) })).toMatchObject({ text: "C'est l'anniversaire de N2", value: "67 ans" });
    expect(run({ today: "2027-02-28", items: card({ 2: { birthDate: "1960-02-29" } }) })?.value).toBe("67 ans");
    expect(run({ items: card({ 2: { birthDate: "2009-05-10" } }) })).toBeNull();
    expect(run({ today: "2026-12-29", items: card({ 2: { birthDate: "1946-12-30" } }) })).toBeNull();
  });

  it("Complicité posée chez moi, pas la mienne", () => {
    const j = { type: "complicite" as const, createdOn: "2027-05-09" };
    expect(run({ jokers: [joker({ ...j, own: false })] })?.text).toBe("Zoé a posé une Complicité sur N1");
    expect(run({ jokers: [joker(j)] })).toBeNull();
  });

  it("Crève : les 30 derniers jours seulement", () => {
    const jokers = [joker({ type: "creve" })];
    expect(run({ jokers, today: "2027-12-01" })).toBeNull();
    expect(run({ jokers, today: "2027-12-02" })).toMatchObject({ text: "Crève, salaud.e ! N1 n'a plus que 30 jours", value: "−10 pts" });
    expect(run({ jokers, today: "2027-12-31" })?.text).toContain("1 jour");
    expect(run({ jokers, today: "2028-01-02" })).toBeNull();
  });
});
