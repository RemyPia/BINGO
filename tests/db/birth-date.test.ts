import { describe, expect, it } from "vitest";
import { asSuperuser, createDb, signUp } from "./setup";

const ids = ["b", "c", "d", "e"].map((c) => `00000000-0000-0000-0000-00000000b00${c}`);

describe("date d'anniversaire à l'inscription", () => {
  it("est enregistrée sur le profil, et ignorée si illisible ou hors bornes", async () => {
    const db = await createDb({ demo: true });
    await signUp(db, ids[0], { pseudo: "Mortimer", birth_date: "1988-03-14" });
    await signUp(db, ids[1], { pseudo: "Sans date" });
    await signUp(db, ids[2], { pseudo: "Faux", birth_date: "1988-02-31" });
    await signUp(db, ids[3], { pseudo: "Futur", birth_date: "2999-01-01" });
    await asSuperuser(db);
    const { rows } = await db.query<{ id: string; birth_date: string | null }>(
      `select id, to_char(birth_date, 'YYYY-MM-DD') as birth_date from profiles where id = any($1) order by id`,
      [ids],
    );
    expect(rows.map((r) => r.birth_date)).toEqual(["1988-03-14", null, null, null]);
  });
});
