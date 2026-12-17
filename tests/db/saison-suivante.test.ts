import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-00000000000a";
const ZOE = "00000000-0000-0000-0000-00000000000b";
const NOUVEAU = "00000000-0000-0000-0000-00000000000c";
const TARDIF = "00000000-0000-0000-0000-00000000000d";
const FAUX = "00000000-0000-0000-0000-00000000000e";

let db: PGlite;
let s2027: string;
let s2028: string;
const persons: string[] = [];

async function one<T>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows[0];
}
const paris = (col: string) => `to_char(${col} at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI')`;

beforeAll(async () => {
  db = await createDb();
  s2027 = (await one<{ id: string }>(`select id from seasons where year = 2027`)).id;
  await signUp(db, ADMIN, { pseudo: "Admin" });
  await asUser(db, ADMIN);
  await db.query(`update seasons set registrations_open = true where id = $1`, [s2027]);
  await db.query(`select set_access_code($1, 'MORT-2027')`, [s2027]);
  await signUp(db, ZOE, { pseudo: "Zoé", access_code: "MORT-2027" });
  await signUp(db, FAUX, { pseudo: "Faux joueur", access_code: "MORT-2027", demo: "true" });
  await asSuperuser(db);
  for (let i = 0; i < 3; i++) {
    const row = await one<{ id: string }>(
      `insert into personalities (display_name, name_normalized, birth_date) values ($1, $1, '1940-01-01') returning id`,
      [`candidat ${i}`],
    );
    persons.push(row.id);
  }
  // Un barème retouché et un calendrier réglé par les admins en 2027
  await db.query(`update rule_sets set base_points = 12 where season_id = $1`, [s2027]);
  await db.query(`update special_events set points = 7 where code = 'first_blood'`);
  await db.query(
    `update seasons set submission_deadline = '2027-01-10 23:59:59 Europe/Paris', reveal_at = '2027-01-11 00:00 Europe/Paris',
       starts_at = '2027-01-15 00:00 Europe/Paris' where id = $1`,
    [s2027],
  );
}, 60_000);

describe("préparer la saison suivante", () => {
  it("attend que la saison en cours ait commencé", async () => {
    await asSuperuser(db);
    await db.query(`update seasons set starts_at = now() + interval '1 day' where id = $1`, [s2027]);
    await asUser(db, ADMIN);
    await expect(db.query(`select create_season(2028)`)).rejects.toThrow(/season_not_started/);
  });

  it("est réservée aux admins", async () => {
    await asUser(db, ZOE);
    await expect(db.query(`select create_season(2028)`)).rejects.toThrow(/admin_only/);
  });

  it("reprend le barème, le calendrier et les joueurs", async () => {
    await asSuperuser(db);
    // On joue la scène « décembre 2027 » : 2027 a commencé, un décès de janvier 2028 est déjà saisi
    await db.query(`update seasons set starts_at = now() - interval '30 days' where id = $1`, [s2027]);
    await db.query(`insert into events (personality_id, season_id, death_date, status) values ($1, $2, '2027-12-30', 'confirmed'), ($3, $2, '2028-01-02', 'confirmed')`, [persons[0], s2027, persons[1]]);
    await asUser(db, ADMIN);
    s2028 = (await one<{ id: string }>(`select create_season(2028) id`)).id;

    const s = await one(`select ${paris("starts_at")} starts, ${paris("submission_deadline")} submission, ${paris("reveal_at")} reveal,
      ${paris("complicite_deadline")} complicite, ${paris("jeando_deadline")} jeando, ${paris("ends_at")} ends from seasons where id = $1`, [s2028]);
    expect(s).toEqual({
      starts: "2028-01-01 00:00", // 2027 avancée pour le test, comme en démo : on garde le 1er janvier
      submission: "2028-01-10 23:59",
      reveal: "2028-01-11 00:00",
      complicite: "2028-01-10 23:59",
      jeando: "2028-01-20 23:59",
      ends: "2028-12-31 23:59",
    });

    const rs = await one(`select r.version, r.status, r.base_points::float base, (select points::float from special_events e where e.rule_set_id = r.id and code = 'first_blood') fb,
      (select count(*)::int from modifiers m where m.rule_set_id = r.id) mods from rule_sets r join seasons s on s.rule_set_id = r.id where s.id = $1`, [s2028]);
    expect(rs).toEqual({ version: 1, status: "draft", base: 12, fb: 7, mods: 16 });

    const parts = (await db.query<{ user_id: string; list_status: string }>(`select user_id, list_status from season_participants where season_id = $1 order by user_id`, [s2028])).rows;
    expect(parts).toEqual([ADMIN, ZOE].map((user_id) => ({ user_id, list_status: "draft" })));
  });

  it("laisse 2027 en cours et range le décès de janvier en 2028", async () => {
    await asSuperuser(db);
    expect((await one<{ id: string }>(`select current_season_id() id`)).id).toBe(s2027);
    const ev = (await db.query<{ season_id: string }>(`select season_id from events order by death_date`)).rows.map((e) => e.season_id);
    expect(ev).toEqual([s2027, s2028]);
  });

  it("un ancien joueur compose et soumet sa liste 2028", async () => {
    await asUser(db, ZOE);
    await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 1)`, [s2028, ZOE, persons[2]]);
    const res = await db.query(`update season_participants set list_status = 'submitted' where season_id = $1 and user_id = $2`, [s2028, ZOE]);
    expect(res.affectedRows).toBe(1);
  });

  it("ne crée pas une troisième saison ouverte", async () => {
    await asUser(db, ADMIN);
    await expect(db.query(`select create_season(2029)`)).rejects.toThrow(/next_season_exists/);
  });

  it("le code 2028 inscrit à 2028, le code 2027 ne marche plus", async () => {
    await asUser(db, ADMIN);
    await db.query(`update seasons set registrations_open = true where id = $1`, [s2028]);
    await db.query(`select set_access_code($1, 'MORT-2028')`, [s2028]);
    await expect(signUp(db, NOUVEAU, { pseudo: "Nouveau", access_code: "MORT-2027" })).rejects.toThrow(/invalid_access_code/);
    await signUp(db, NOUVEAU, { pseudo: "Nouveau", access_code: "mort-2028" });
    const rows = (await db.query<{ season_id: string }>(`select season_id from season_participants where user_id = $1`, [NOUVEAU])).rows;
    expect(rows).toEqual([{ season_id: s2028 }]);
  });

  it("un joueur sans participation peut rejoindre, mais ni valider sa liste ni inscrire un autre", async () => {
    await signUp(db, TARDIF, { pseudo: "Tardif", access_code: "MORT-2028" });
    await asSuperuser(db);
    await db.query(`delete from season_participants where user_id = $1`, [TARDIF]);
    await asUser(db, TARDIF);
    await expect(db.query(`insert into season_participants (season_id, user_id, list_status) values ($1, $2, 'validated')`, [s2028, TARDIF])).rejects.toThrow(/row-level security/);
    await expect(db.query(`insert into season_participants (season_id, user_id) values ($1, $2)`, [s2027, FAUX])).rejects.toThrow();
    await db.query(`insert into season_participants (season_id, user_id) values ($1, $2)`, [s2028, TARDIF]);
  });

  it("2028 prend le relais une fois 2027 archivée", async () => {
    await asUser(db, ADMIN);
    await db.query(`update seasons set status = 'archived' where id = $1`, [s2027]);
    await asSuperuser(db);
    expect((await one<{ id: string }>(`select current_season_id() id`)).id).toBe(s2028);
    await asUser(db, TARDIF);
    await expect(db.query(`insert into season_participants (season_id, user_id) values ($1, $2)`, [s2027, TARDIF])).rejects.toThrow(/row-level security/);
  });
});
