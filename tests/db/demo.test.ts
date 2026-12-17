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
    // Les plus connus de tous sont morts il y a des années : la démo ne doit pas les piocher
    await db.query(
      `insert into personalities (display_name, name_normalized, birth_date, death_date, sex, photo_path, notoriety)
       select 'Mort ' || i, 'mort ' || i, '1950-05-01', '2019-05-01', 'M', 'https://x/p.jpg', 900 from generate_series(1, 40) i`,
    );
    const out = await db.query<{ seed_demo: string }>(`select seed_demo()`);
    const ghosts = await db.query<{ n: number }>(`select count(*)::int n from selections s join personalities p on p.id = s.personality_id where p.death_date is not null`);
    expect(ghosts.rows[0].n).toBe(0);
    expect(out.rows[0].seed_demo).toMatch(/8 faux joueurs/);

    const lists = await db.query<{ list_status: string; n: number }>(
      `select sp.list_status, count(s.id)::int n from season_participants sp
       join auth.users u on u.id = sp.user_id and u.raw_user_meta_data ->> 'demo' = 'true'
       left join selections s on s.season_id = sp.season_id and s.user_id = sp.user_id
       group by sp.user_id, sp.list_status`,
    );
    expect(lists.rows).toHaveLength(8);
    expect(lists.rows.every((r) => r.list_status === "locked" && r.n === 20)).toBe(true);

    // 10 décès + la grand-tante de Zoé, tous dans des listes
    const events = await db.query<{ n: number; orphans: number }>(
      `select count(*)::int n,
              count(*) filter (where not exists (select 1 from selections s where s.personality_id = e.personality_id))::int orphans
       from events e where notes = 'DÉMO'`,
    );
    expect(events.rows[0]).toEqual({ n: 11, orphans: 0 });
    // Cheh : case cochée par l'admin sur un seul décès, aucun vote ouvert
    const cheh = await db.query<{ coches: number; ouverts: number; votes: number }>(
      `select count(*) filter (where cheh_admin_checked)::int coches, count(cheh_closes_at)::int ouverts, (select count(*)::int from cheh_votes) votes from events where notes = 'DÉMO'`,
    );
    expect(cheh.rows[0]).toEqual({ coches: 1, ouverts: 0, votes: 0 });
    expect((await db.query<{ m: string }>(`select cheh_mode::text m from seasons`)).rows.every((r) => r.m === "admin")).toBe(true);
    const holders = await db.query<{ pseudo: string; n: number }>(
      `select p.pseudo, count(e.id)::int n from profiles p
       join selections s on s.user_id = p.id
       left join events e on e.personality_id = s.personality_id and e.notes = 'DÉMO'
       where p.pseudo in ('Corbeau Noir', 'Zombie Zoé', 'Mamie Requiem')
       group by p.pseudo order by p.pseudo`,
    );
    expect(holders.rows).toEqual([
      { pseudo: "Corbeau Noir", n: 4 },
      { pseudo: "Mamie Requiem", n: 0 },
      { pseudo: "Zombie Zoé", n: 2 },
    ]);
    const jokers = await db.query<{ type: string }>(`select type::text from jokers order by type`);
    expect(jokers.rows.map((j) => j.type)).toEqual(["complicite", "complicite", "creve", "creve", "jeando"]);
    const season = await db.query<{ status: string }>(`select status from seasons where year = 2027`);
    expect(season.rows[0].status).toBe("running");

    // Relancer ne duplique rien
    await db.query(`select seed_demo()`);
    const players = await db.query<{ n: number }>(`select count(*)::int n from auth.users where raw_user_meta_data ->> 'demo' = 'true'`);
    expect(players.rows[0].n).toBe(8);

    await db.query(`select clear_demo()`);
    const left = await db.query<{ n: number }>(`select count(*)::int n from profiles`);
    expect(left.rows[0].n).toBe(3);
    const after = await db.query<{ status: string }>(`select status from seasons where year = 2027`);
    expect(after.rows[0].status).toBe("registrations");
    // La saison de démo commençait 60 jours plus tôt : le 1er janvier est rétabli
    const start = await db.query<{ ok: boolean }>(`select starts_at = timestamptz '2027-01-01 00:00 Europe/Paris' ok from seasons where year = 2027`);
    expect(start.rows[0].ok).toBe(true);
  });
});
