import { describe, expect, it } from "vitest";
import { adressePhoto, avecCadrage, lireCadrage, styleCadrage } from "../src/lib/cadrage";
import { choisir, variantes, type Entite } from "../src/lib/photos-wikidata";

describe("cadrage", () => {
  it("suit l'adresse et se relit", () => {
    const p = avecCadrage("https://a.fr/x.jpg?w=3", { x: 0.25, y: 0.8, zoom: 1.5 });
    expect(lireCadrage(p)).toEqual({ src: "https://a.fr/x.jpg?w=3", cadrage: { x: 0.25, y: 0.8, zoom: 1.5 } });
    expect(avecCadrage(p, { x: 0, y: 0, zoom: 9 })).toBe("https://a.fr/x.jpg?w=3#cadre=0,0,4");
  });
  it("photo sans cadrage : inchangée ; valeurs cassées : bornées", () => {
    expect(lireCadrage("https://a.fr/x.jpg").cadrage).toBeNull();
    expect(lireCadrage("https://a.fr/x.jpg#cadre=a").cadrage).toEqual({ x: 0.5, y: 0.2, zoom: 1 });
    expect(styleCadrage({ x: 0.5, y: 0, zoom: 1 })).toEqual({ objectPosition: "50% 0%" });
  });
  it("n'accepte qu'un lien https", () => {
    expect(adressePhoto(" https://a.fr/x.jpg ")).toBe("https://a.fr/x.jpg");
    expect(adressePhoto("javascript:alert(1)")).toBeNull();
    expect(adressePhoto("Jean")).toBeNull();
  });
});

const humain = (id: string, naissance: string, image?: string): Entite => ({
  id,
  labels: { fr: { value: id } },
  claims: {
    P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } } }],
    P569: [{ mainsnak: { datavalue: { value: { time: `+${naissance}T00:00:00Z` } } } }],
    ...(image ? { P18: [{ mainsnak: { datavalue: { value: image } } }] } : {}),
  },
});

describe("photo proposée", () => {
  it("départage les homonymes par la date de naissance", () => {
    const p = choisir("1985-09-23", [humain("Q1", "1979-02-01", "a.jpg"), humain("Q2", "1985-09-23", "b c.jpg")]);
    expect(p).toMatchObject({ sure: true, qui: "Q2" });
    expect(p?.photo).toContain("b%20c.jpg");
  });
  it("même année seulement : à vérifier ; deux candidats ou aucune photo : rien", () => {
    expect(choisir("1935-10-03", [humain("Q1", "1935-07-03", "a.jpg")])?.sure).toBe(false);
    expect(choisir("1935-10-03", [humain("Q1", "1935-07-03", "a.jpg"), humain("Q2", "1935-01-02", "b.jpg")])).toBeNull();
    expect(choisir("1935-07-03", [humain("Q1", "1935-07-03")])).toBeNull();
    expect(choisir("1950-01-01", [humain("Q1", "1950-01-01", "a.jpg")])?.sure).toBe(false);
  });
  it("nettoie les noms", () => {
    expect(variantes("Dave - Wouter Levenbach")).toContain("Wouter Levenbach");
    expect(variantes("Luisa Luisa González")).toContain("Luisa González");
    expect(variantes('Ivan "El Chapito" Guzmán')).toContain("Ivan Guzmán");
  });
});
