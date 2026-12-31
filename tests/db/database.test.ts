import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-00000000000a";
const ZOE = "00000000-0000-0000-0000-00000000000b";
const TONTON = "00000000-0000-0000-0000-00000000000c";
const INTRUS = "00000000-0000-0000-0000-00000000000d";

let db: PGlite;
let seasonId: string;
const persons: string[] = [];

async function one<T>(sql: string, params: unknown[] = []) {
  const res = await db.query<T>(sql, params);
  return res.rows[0];
}

beforeAll(async () => {
  db = await createDb();
  seasonId = (await one<{ id: string }>(`select id from seasons where year = 2027`)).id;

  // Le premier compte devient admin, sans code
  await signUp(db, ADMIN, { pseudo: "Zombie Zoé Admin" });
  await asUser(db, ADMIN);
  await db.query(`update seasons set registrations_open = true where id = $1`, [seasonId]);
  await db.query(`select set_access_code($1, 'mort-2027')`, [seasonId]);

  await signUp(db, ZOE, { pseudo: "Zombie Zoé", access_code: "MORT-2027", first_name: "Zoé" });
  await signUp(db, TONTON, { pseudo: "Tonton Thanatos", access_code: " mort-2027 " });

  await asSuperuser(db);
  for (let i = 0; i < 22; i++) {
    const row = await one<{ id: string }>(
      `insert into personalities (display_name, name_normalized, birth_date, sex)
       values ($1, $2, $3, 'M') returning id`,
      [`Candidat ${i}`, `candidat ${i}`, `19${40 + i}-03-0${(i % 9) + 1}`],
    );
    persons.push(row.id);
  }
}, 60_000);

describe("inscription", () => {
  it("le premier compte est admin, les suivants sont joueurs", async () => {
    await asSuperuser(db);
    const rows = (await db.query<{ id: string; role: string }>(`select id, role from profiles order by id`)).rows;
    expect(rows).toEqual([
      { id: ADMIN, role: "admin" },
      { id: ZOE, role: "user" },
      { id: TONTON, role: "user" },
    ]);
  });

  it("refuse une inscription sans le bon code", async () => {
    await expect(signUp(db, INTRUS, { pseudo: "Intrus", access_code: "faux" })).rejects.toThrow(/invalid_access_code/);
    await expect(signUp(db, INTRUS, { pseudo: "Intrus" })).rejects.toThrow(/invalid_access_code/);
  });

  it("inscrit le joueur à la saison en cours", async () => {
    await asSuperuser(db);
    const n = await one<{ n: number }>(`select count(*)::int n from season_participants where season_id = $1`, [seasonId]);
    expect(n.n).toBe(3);
  });

  it("un joueur ne peut pas se nommer admin", async () => {
    await asUser(db, ZOE);
    await expect(db.query(`update profiles set role = 'admin' where id = $1`, [ZOE])).rejects.toThrow(/admin_only/);
  });
});

describe("listes", () => {
  it("accepte 20 candidats et refuse le 21e", async () => {
    await asUser(db, ZOE);
    for (let slot = 1; slot <= 20; slot++) {
      await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, $4)`, [
        seasonId,
        ZOE,
        persons[slot - 1],
        slot,
      ]);
    }
    await expect(
      db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 21)`, [
        seasonId,
        ZOE,
        persons[20],
      ]),
    ).rejects.toThrow();
  });

  it("refuse deux fois la même personnalité dans une liste", async () => {
    await asUser(db, TONTON);
    await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 1)`, [
      seasonId,
      TONTON,
      persons[0],
    ]);
    await expect(
      db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 2)`, [
        seasonId,
        TONTON,
        persons[0],
      ]),
    ).rejects.toThrow();
  });

  it("cache la liste d'un autre joueur avant la révélation", async () => {
    await asUser(db, TONTON);
    const n = await one<{ n: number }>(`select count(*)::int n from selections where user_id = $1`, [ZOE]);
    expect(n.n).toBe(0);
    await asUser(db, ADMIN);
    const m = await one<{ n: number }>(`select count(*)::int n from selections where user_id = $1`, [ZOE]);
    expect(m.n).toBe(20);
  });

  it("montre les listes après la révélation", async () => {
    await asUser(db, ADMIN);
    await db.query(`update seasons set reveal_at = now() - interval '1 minute' where id = $1`, [seasonId]);
    await asUser(db, TONTON);
    const n = await one<{ n: number }>(`select count(*)::int n from selections where user_id = $1`, [ZOE]);
    expect(n.n).toBe(20);
  });

  it("refuse Complicité sur sa propre liste", async () => {
    await asUser(db, ZOE);
    const sel = await one<{ id: string }>(`select id from selections where user_id = $1 and slot = 1`, [ZOE]);
    await expect(
      db.query(`insert into jokers (season_id, user_id, type, target_selection_id) values ($1, $2, 'complicite', $3)`, [
        seasonId,
        ZOE,
        sel.id,
      ]),
    ).rejects.toThrow(/joker_not_on_own_list/);
  });
});

describe("message joint à la liste", () => {
  const write = (userId: string, message: string) =>
    db.query(
      `insert into list_messages (season_id, user_id, message) values ($1, $2, $3)
       on conflict (season_id, user_id) do update set message = excluded.message`,
      [seasonId, userId, message],
    );
  const read = async () => (await db.query<{ message: string }>(`select message from list_messages`)).rows.map((r) => r.message);
  const status = async (value: string) => {
    await asSuperuser(db);
    await db.query(`update season_participants set list_status = $1 where season_id = $2 and user_id = $3`, [value, seasonId, ZOE]);
  };

  it("visible par son auteur et les admins seulement", async () => {
    await asUser(db, ZOE);
    await write(ZOE, "Nepo baby : 10 enfants de chanteurs");
    expect(await read()).toEqual(["Nepo baby : 10 enfants de chanteurs"]);
    await asUser(db, TONTON);
    expect(await read()).toEqual([]);
    await expect(write(ZOE, "Piraté")).rejects.toThrow(/row-level security/);
    await asUser(db, ADMIN);
    expect(await read()).toHaveLength(1);
  });

  it("figé une fois la liste soumise, modifiable après un refus", async () => {
    await status("submitted");
    await asUser(db, ZOE);
    await expect(write(ZOE, "Trop tard")).rejects.toThrow(/row-level security/);
    await db.query(`delete from list_messages`);
    expect(await read()).toEqual(["Nepo baby : 10 enfants de chanteurs"]);
    await status("refused");
    await asUser(db, ZOE);
    await write(ZOE, "Corrigé");
    expect(await read()).toEqual(["Corrigé"]);
    await status("draft");
  });
});

describe("décès", () => {
  it("refuse le même décès deux fois", async () => {
    await asUser(db, ADMIN);
    await db.query(`insert into events (personality_id, season_id, death_date, status) values ($1, $2, '2027-03-12', 'confirmed')`, [
      persons[0],
      seasonId,
    ]);
    await expect(
      db.query(`insert into events (personality_id, season_id, death_date) values ($1, $2, '2027-03-12')`, [persons[0], seasonId]),
    ).rejects.toThrow();
  });

  it("un joueur ne peut pas créer de décès", async () => {
    await asUser(db, ZOE);
    await expect(
      db.query(`insert into events (personality_id, season_id, death_date) values ($1, $2, '2027-03-12')`, [persons[1], seasonId]),
    ).rejects.toThrow();
  });

  it("vote Cheh : possible seulement si l'admin l'a lancé, et jusqu'à sa fin", async () => {
    const vote = () => db.query(`insert into cheh_votes (event_id, user_id, vote) select id, $1, true from events where personality_id = $2`, [ZOE, persons[0]]);
    const until = async (end: string) => {
      await asSuperuser(db);
      await db.query(`update events set cheh_closes_at = ${end} where personality_id = $1`, [persons[0]]);
      await asUser(db, ZOE);
    };
    await until("null");
    await expect(vote()).rejects.toThrow(/row-level security/);
    await until("now() - interval '1 minute'");
    await expect(vote()).rejects.toThrow(/row-level security/);
    await until("now() + interval '1 day'");
    expect((await vote()).affectedRows).toBe(1);
  });

  it("une fleur par joueur et par décès, visible par tous, modifiable par son auteur seulement", async () => {
    const poser = (user: string, fleur: string) =>
      db.query(
        `insert into event_flowers (event_id, user_id, flower) select id, $1, $2 from events where personality_id = $3
         on conflict (event_id, user_id) do update set flower = excluded.flower`,
        [user, fleur, persons[0]],
      );
    await asUser(db, ZOE);
    await poser(ZOE, "rose");
    await poser(ZOE, "ortie");
    await expect(poser(ZOE, "cactus")).rejects.toThrow(/check constraint/);
    await expect(poser(TONTON, "rose")).rejects.toThrow(/row-level security/);
    await asUser(db, TONTON);
    await poser(TONTON, "tulipe");
    const res = await db.query(`update event_flowers set flower = 'rose' where user_id = $1`, [ZOE]);
    expect(res.affectedRows ?? 0).toBe(0);
    const rows = (await db.query<{ flower: string }>(`select flower from event_flowers order by flower`)).rows;
    expect(rows.map((r) => r.flower)).toEqual(["ortie", "tulipe"]);
    // Décès pas encore confirmé : pas de fleur
    await asUser(db, ADMIN);
    await db.query(`update events set status = 'to_verify' where personality_id = $1`, [persons[0]]);
    const id = await one<{ id: string }>(`select id from events where personality_id = $1`, [persons[0]]);
    await expect(db.query(`insert into event_flowers (event_id, user_id, flower) values ($1, $2, 'rose')`, [id.id, ADMIN])).rejects.toThrow(/row-level security/);
    await db.query(`update events set status = 'confirmed' where personality_id = $1`, [persons[0]]);
  });

  it("trace les actions dans le journal d'audit, qui ne se modifie pas", async () => {
    await asSuperuser(db);
    const n = await one<{ n: number }>(`select count(*)::int n from audit_logs where entity = 'events'`);
    expect(n.n).toBeGreaterThan(0);
    await expect(db.query(`delete from audit_logs`)).rejects.toThrow(/audit_log_append_only/);
  });
});

describe("barème", () => {
  it("se modifie en brouillon puis se fige à l'activation", async () => {
    await asUser(db, ADMIN);
    const rs = await one<{ id: string }>(`select rule_set_id id from seasons where id = $1`, [seasonId]);
    await db.query(`update age_brackets set multiplier = 0.5 where rule_set_id = $1 and code = 'schnock'`, [rs.id]);
    await db.query(`update rule_sets set combine_mode = 'add' where id = $1`, [rs.id]);
    await db.query(`select activate_rule_set($1)`, [rs.id]);
    await expect(
      db.query(`update age_brackets set multiplier = 0.4 where rule_set_id = $1 and code = 'schnock'`, [rs.id]),
    ).rejects.toThrow(/rule_set_locked/);
    const copy = await one<{ id: string }>(`select copy_rule_set($1) id`, [rs.id]);
    const v = await one<{ version: number; combine_mode: string }>(`select version, combine_mode from rule_sets where id = $1`, [copy.id]);
    expect(v).toEqual({ version: 2, combine_mode: "add" });
  });

  it("un joueur ne peut ni modifier le barème ni écrire de scores", async () => {
    await asUser(db, ZOE);
    const res = await db.query(`update rule_sets set base_points = 1000`);
    expect(res.affectedRows ?? 0).toBe(0);
    await expect(db.query(`select write_score_run($1, $1, 'x', '[]', '[]')`, [seasonId])).rejects.toThrow();
  });
});
