import { describe, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000000c1";
const JOUEUR = "00000000-0000-0000-0000-0000000000c2";

describe("code du bingo visible par les admins", () => {
  it("se relit après coup, par les admins seulement, et sert toujours à l'inscription", async () => {
    const db = await createDb();
    await signUp(db, ADMIN, { pseudo: "Admin" });
    await signUp(db, JOUEUR, { pseudo: "Joueur" });
    const season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
    await asUser(db, ADMIN);
    await db.query(`select set_access_code($1, ' 0027 ')`, [season]);
    expect((await db.query<{ c: string }>(`select admin_access_code($1) c`, [season])).rows[0].c).toBe("0027");
    await asUser(db, JOUEUR);
    await expect(db.query(`select admin_access_code($1)`, [season])).rejects.toThrow(/admin_only/);
    expect((await db.query(`select * from season_access_codes`)).rows).toEqual([]); // RLS sans règle : rien à lire
    await asSuperuser(db);
    expect((await db.query<{ ok: boolean }>(`select check_access_code('0027') ok`)).rows[0].ok).toBe(true);
  });
});
