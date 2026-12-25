import { expect, it, vi } from "vitest";

const get = vi.fn();
vi.mock("@netlify/blobs", () => ({ getStore: () => ({ get }) }));
const { lireNotorietes } = await import("@/lib/notoriete-morts");

it("stockage muet : abandonne vite au lieu de bloquer le Hall of Fame", async () => {
  get.mockReturnValue(new Promise(() => {}));
  await expect(lireNotorietes(50)).rejects.toThrow("muet");
});

it("rien d'enregistré : aucune notoriété", async () => {
  get.mockResolvedValue(null);
  expect(await lireNotorietes()).toEqual({});
});
