import { expect, it } from "vitest";
import { categories, lireInconnu, lireMort, vuesAvant } from "@/lib/disparitions";
import type { Entite } from "@/lib/photos-wikidata";

const val = (value: unknown, rank = "normal") => ({ rank, mainsnak: { datavalue: { value } } });
const day = (d: string, rank?: string, precision = 11) => val({ time: `+${d}T00:00:00Z`, precision }, rank);
// Extrait réel de Wikidata (23 déc. 2026) : deux dates de décès, celle du faire-part est « préférée »
const bosquier = {
  id: "Q822332",
  labels: { fr: { value: "Bernard Bosquier" } },
  descriptions: { fr: { value: "footballeur français (1942-2026)" } },
  claims: {
    P31: [val({ id: "Q5" })],
    P21: [val({ id: "Q6581097" })],
    P27: [val({ id: "Q142" })],
    P18: [val("Bernard Bosquier.jpg")],
    P569: [day("1942-06-19")],
    P570: [day("2026-12-22"), day("2026-12-21", "preferred")],
  },
} as unknown as Entite;
const page = { id: "Q822332", title: "Bernard Bosquier" };

it("lit le mois en cours et le précédent, même en janvier", () => {
  expect(categories("2027-01-02")).toEqual(["Catégorie:Décès en janvier 2027", "Catégorie:Décès en décembre 2026"]);
});

it("prend la date préférée et prépare une fiche complète, sans trahir la mort dans la description", () => {
  const m = lireMort(page, bosquier)!;
  expect(m).toMatchObject({ name_normalized: "bernard bosquier", birth_date: "1942-06-19", death_date: "2026-12-21" });
  expect(lireInconnu(m, bosquier, 1200, new Map([["Q142", "FR"]]))).toMatchObject({ sex: "M", category: "Sport", description: "footballeur français", countries: ["FR"], views: 1200 });
});

it("écarte ce qui n'est pas une personne et les dates imprécises", () => {
  expect(lireMort(page, { ...bosquier, claims: { P31: [val({ id: "Q10648343" })] } } as unknown as Entite)).toBeNull();
  const flou = { ...bosquier, claims: { ...bosquier.claims, P570: [day("2026-12-01", "normal", 10)] } } as unknown as Entite;
  expect(lireMort(page, flou)!.death_date).toBeNull();
});

it("ne compte que les consultations d'avant la mort", () => {
  expect(vuesAvant({ "2026-12-19": 15, "2026-12-20": 35, "2026-12-21": 22, "2026-12-22": 10460, "2026-12-23": null }, "2026-12-21")).toBe(50);
});
