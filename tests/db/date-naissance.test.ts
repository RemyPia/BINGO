import { describe, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000000d1";
const JOUEUR = "00000000-0000-0000-0000-0000000000d2";

describe("date de naissance modifiable une fois par an", () => {
  it("bloque un 2e changement dans l'année, sauf pour un admin qui corrige un joueur", async () => {
    const db = await createDb();
    await signUp(db, ADMIN, { pseudo: "Admin" });
    await signUp(db, JOUEUR, { pseudo: "Joueur", birth_date: "1988-03-14" });
    const birth = async () =>
      (await db.query<{ b: string }>(`select to_char(birth_date, 'YYYY-MM-DD') b from profiles where id = $1`, [JOUEUR])).rows[0].b;

    await asUser(db, JOUEUR);
    await db.query(`update profiles set pseudo = 'Joueur 2' where id = $1`, [JOUEUR]); // le reste reste libre
    await db.query(`update profiles set birth_date = '1988-03-15' where id = $1`, [JOUEUR]);
    await expect(db.query(`update profiles set birth_date = '1988-03-16' where id = $1`, [JOUEUR])).rejects.toThrow(/birth_date_once_a_year/);
    await db.query(`update profiles set pseudo = 'Joueur 3' where id = $1`, [JOUEUR]);
    expect(await birth()).toBe("1988-03-15");

    await asUser(db, ADMIN);
    await db.query(`update profiles set birth_date = '1988-03-16' where id = $1`, [JOUEUR]);
    expect(await birth()).toBe("1988-03-16");

    // Un an plus tard, il peut la changer à nouveau
    await asSuperuser(db);
    await db.exec(`set session_replication_role = replica`);
    await db.query(`update profiles set birth_date_changed_at = now() - interval '366 days' where id = $1`, [JOUEUR]);
    await db.exec(`set session_replication_role = origin`);
    await asUser(db, JOUEUR);
    await db.query(`update profiles set birth_date = '1988-03-17' where id = $1`, [JOUEUR]);
    expect(await birth()).toBe("1988-03-17");
  });
});
