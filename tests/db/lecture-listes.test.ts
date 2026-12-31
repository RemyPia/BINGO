import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-00000000000a";
const ZOE = "00000000-0000-0000-0000-00000000000b";
const TOM = "00000000-0000-0000-0000-00000000000c";
let db: PGlite;
let season: string;

const count = async (table: string, user: string) => {
  await asUser(db, user);
  return (await db.query<{ n: number }>(`select count(*)::int n from ${table} where season_id = $1`, [season])).rows[0].n;
};
const reveal = async (sql: string) => {
  await asSuperuser(db);
  await db.query(`update seasons set reveal_at = ${sql} where id = $1`, [season]);
};

beforeAll(async () => {
  db = await createDb();
  season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  await signUp(db, ADMIN, { pseudo: "Admin", role: "admin" });
  await signUp(db, ZOE, { pseudo: "Zoé" });
  await signUp(db, TOM, { pseudo: "Tom" });
  await asSuperuser(db);
  const p = (await db.query<{ id: string }>(`insert into personalities (display_name, name_normalized, birth_date) values ('Test', 'test', '1940-01-01') returning id`)).rows[0].id;
  for (const u of [ZOE, TOM]) {
    await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 1)`, [season, u, p]);
    await db.query(`insert into achievements (season_id, user_id, code, unlocked_on) values ($1, $2, 'quine', '2027-02-01')`, [season, u]);
  }
}, 60_000);

describe.each(["selections", "achievements"])("lecture de %s", (table) => {
  it.each([["dans une heure", "now() + interval '1 hour'"], ["sans date", "null"]])("révélation %s : chacun la sienne, tout pour un admin", async (_, sql) => {
    await reveal(sql);
    expect([await count(table, ZOE), await count(table, TOM), await count(table, ADMIN)]).toEqual([1, 1, 2]);
  });
  it("révélée : tout pour tous", async () => {
    await reveal("now() - interval '1 second'");
    expect([await count(table, ZOE), await count(table, ADMIN)]).toEqual([2, 2]);
  });
});

it("un joueur ne modifie toujours pas la liste d'un autre, même révélée", async () => {
  await asUser(db, ZOE);
  expect((await db.query(`update selections set slot = 2 where user_id = $1 returning id`, [TOM])).rows).toEqual([]);
  expect((await db.query(`delete from selections where user_id = $1 returning id`, [TOM])).rows).toEqual([]);
});
