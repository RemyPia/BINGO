import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, createDb, signUp } from "./setup";

const A = "00000000-0000-0000-0000-0000000000d1";
const B = "00000000-0000-0000-0000-0000000000d2";
const C = "00000000-0000-0000-0000-0000000000d3";

let db: PGlite;

beforeAll(async () => {
  db = await createDb({ demo: true });
});

describe("mode démo", () => {
  it("entre sans code d'accès, avec le rôle choisi", async () => {
    await signUp(db, A, { pseudo: "Rémy", demo_role: "user" });
    await signUp(db, B, { pseudo: "Agathe", demo_role: "admin" });
    await asSuperuser(db);
    const rows = (await db.query<{ pseudo: string; role: string }>(`select pseudo, role from profiles order by id`)).rows;
    expect(rows).toEqual([
      { pseudo: "Rémy", role: "user" },
      { pseudo: "Agathe", role: "admin" },
    ]);
  });

  it("numérote un pseudo déjà pris", async () => {
    await signUp(db, C, { pseudo: "rémy", demo_role: "user" });
    await asSuperuser(db);
    const row = (await db.query<{ pseudo: string }>(`select pseudo from profiles where id = $1`, [C])).rows[0];
    expect(row.pseudo).toBe("rémy 2");
  });

  it("inscrit les joueurs à la saison en cours", async () => {
    await asSuperuser(db);
    const n = (await db.query<{ n: number }>(`select count(*)::int n from season_participants`)).rows[0];
    expect(n.n).toBe(3);
  });
});
