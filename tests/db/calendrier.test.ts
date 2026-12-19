import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000000c0";
const ZOE = "00000000-0000-0000-0000-0000000000c1";
let db: PGlite;
let season: string;
let person: string;

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];

beforeAll(async () => {
  db = await createDb();
  await asSuperuser(db);
  season = (await one<{ id: string }>(`select id from seasons where year = 2027`)).id;
  await signUp(db, ADMIN, { pseudo: "Admin" });
  await db.query(`update seasons set registrations_open = true, access_code_hash = extensions.crypt('X', extensions.gen_salt('bf')) where id = $1`, [season]);
  await signUp(db, ZOE, { pseudo: "Zoé", access_code: "X" });
  await asSuperuser(db);
  person = (await one<{ id: string }>(`insert into personalities (display_name, name_normalized, birth_date) values ('p', 'p', '1950-01-01') returning id`)).id;
}, 60_000);

describe("calendrier 2027", () => {
  it("dates de la saison à l'heure de Paris", async () => {
    const d = await one<Record<string, string>>(
      `select to_char(submission_deadline at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') sub,
              to_char(reveal_at at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') rev,
              to_char(complicite_deadline at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') comp,
              to_char(jeando_deadline at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') jea
       from seasons where id = $1`,
      [season],
    );
    expect(d).toEqual({ sub: "2026-12-31 23:59", rev: "2027-01-01 18:00", comp: "2027-01-10 23:59", jea: "2027-01-20 23:59" });
  });

  it("après la clôture, un brouillon ne se modifie plus et ne se soumet plus", async () => {
    await asSuperuser(db);
    await db.query(`update seasons set submission_deadline = now() - interval '1 minute' where id = $1`, [season]);
    await asUser(db, ZOE);
    const res = await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 1)`, [season, ZOE, person]).catch((e) => e);
    expect(res).toBeInstanceOf(Error);
    await db.query(`update season_participants set list_status = 'submitted' where season_id = $1 and user_id = $2`, [season, ZOE]);
    await asSuperuser(db);
    expect((await one<{ s: string }>(`select list_status s from season_participants where season_id = $1 and user_id = $2`, [season, ZOE])).s).toBe("draft");
  });

  it("une liste refusée reste corrigeable jusqu'à la révélation", async () => {
    await asSuperuser(db);
    await db.query(`update season_participants set list_status = 'refused' where season_id = $1 and user_id = $2`, [season, ZOE]);
    await asUser(db, ZOE);
    await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 1)`, [season, ZOE, person]);
    await asSuperuser(db);
    await db.query(`update seasons set reveal_at = now() - interval '1 minute' where id = $1`, [season]);
    await asUser(db, ZOE);
    await db.query(`delete from selections where season_id = $1 and user_id = $2`, [season, ZOE]);
    await asSuperuser(db);
    expect((await one<{ n: number }>(`select count(*)::int n from selections where season_id = $1 and user_id = $2`, [season, ZOE])).n).toBe(1);
  });

  it("nouvelle saison sans dates : clôture le 31 décembre à 23h59, révélation le 1er janvier à 18h", async () => {
    await asSuperuser(db);
    const d = await one<Record<string, string>>(
      `insert into seasons (year, starts_at, ends_at) values (2099, '2099-01-01', '2099-12-31')
       returning to_char(submission_deadline at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') sub,
                 to_char(reveal_at at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') rev`,
    );
    expect(d).toEqual({ sub: "2098-12-31 23:59", rev: "2099-01-01 18:00" });
  });
});
