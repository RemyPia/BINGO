import { describe, expect, it } from "vitest";
import { FLEUR_CODES, FLEURS, isFleur, placerFleurs, type FleurCode } from "@/lib/fleurs";

describe("fleurs devant la tombe", () => {
  const cent: FleurCode[] = Array.from({ length: 100 }, (_, i) => FLEUR_CODES[i % FLEUR_CODES.length]);

  it("reste dans la scène, même à 100 fleurs", () => {
    for (const f of placerFleurs(cent)) {
      expect(f.x).toBeGreaterThanOrEqual(24);
      expect(f.x).toBeLessThanOrEqual(366);
      expect(f.y).toBeLessThanOrEqual(490);
    }
  });

  it("une fleur de plus ne déplace pas les autres", () => {
    const avant = placerFleurs(cent.slice(0, 30));
    const apres = new Map(placerFleurs(cent.slice(0, 31)).map((f) => [f.id, f]));
    for (const f of avant) expect(apres.get(f.id)).toEqual(f);
  });

  it("refuse un code inconnu", () => {
    expect(isFleur("ortie")).toBe(true);
    expect(isFleur("cactus")).toBe(false);
    expect(Object.keys(FLEURS)).toEqual([...FLEUR_CODES]);
  });
});
