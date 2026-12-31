import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DUREE_GARDE, gardeCourte } from "@/lib/garde-courte";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("une seule lecture par minute et par clé", async () => {
  const lire = vi.fn(async (cle: string) => ({ valeur: cle, complet: true }));
  const g = gardeCourte(lire);
  for (let i = 0; i < 50; i++) expect(await g("2027")).toBe("2027");
  expect(await g("2028")).toBe("2028");
  expect(lire).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(DUREE_GARDE);
  await g("2027");
  expect(lire).toHaveBeenCalledTimes(3);
});

it("une lecture incomplète ou en échec n'est pas gardée", async () => {
  const lire = vi.fn<(cle: string) => Promise<{ valeur: number; complet: boolean }>>();
  lire.mockResolvedValueOnce({ valeur: 0, complet: false }).mockRejectedValueOnce(new Error("panne")).mockResolvedValue({ valeur: 1, complet: true });
  const g = gardeCourte(lire);
  expect(await g("x")).toBe(0);
  await expect(g("x")).rejects.toThrow("panne");
  expect(await g("x")).toBe(1);
});
