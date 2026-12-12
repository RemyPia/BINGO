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

  it("crée les données de démo puis les efface", async () => {
    await asSuperuser(db);
    await expect(db.query(`select seed_demo()`)).rejects.toThrow(/not_enough_personalities/);
    for (let i = 0; i < 170; i++) {
      await db.query(
        `insert into personalities (display_name, name_normalized, birth_date, sex, photo_path, notoriety)
         values ($1, $2, $3, $4, 'https://x/p.jpg', $5)`,
        [`Star ${i}`, `star ${i}`, `19${30 + (i % 60)}-05-0${(i % 9) + 1}`, i % 2 ? "F" : "M", 200 - i],
      );
    }
    const out = await db.query<{ seed_demo: string }>(`select seed_demo()`);
    expect(out.rows[0].seed_demo).toMatch(/8 faux joueurs/);

    const status = await db.query<{ list_status: string; n: number }>(
      `select sp.list_status, count(s.id)::int n from season_participants sp
       join profiles p on p.id = sp.user_id
       left join selections s on s.season_id = sp.season_id and s.user_id = sp.user_id
       where p.pseudo in ('La Faucheuse', 'Zombie Zoé', 'Croque-Mort', 'Mamie Requiem')
       group by p.pseudo, sp.list_status order by p.pseudo`,
    );
    expect(status.rows).toEqual([
      { list_status: "refused", n: 20 },
      { list_status: "submitted", n: 20 },
      { list_status: "draft", n: 7 },
      { list_status: "submitted", n: 20 },
    ]);
    const events = await db.query<{ n: number }>(`select count(*)::int n from events where notes = 'DÉMO'`);
    expect(events.rows[0].n).toBe(4);
    const season = await db.query<{ status: string }>(`select status from seasons where year = 2027`);
    expect(season.rows[0].status).toBe("registrations");

    // Relancer ne duplique rien
    await db.query(`select seed_demo()`);
    const players = await db.query<{ n: number }>(`select count(*)::int n from auth.users where raw_user_meta_data ->> 'demo' = 'true'`);
    expect(players.rows[0].n).toBe(8);

    await db.query(`select clear_demo()`);
    const left = await db.query<{ n: number }>(`select count(*)::int n from profiles`);
    expect(left.rows[0].n).toBe(3);
  });
});
