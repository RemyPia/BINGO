import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-00000000000a";
const ZOE = "00000000-0000-0000-0000-00000000000b";
const TONTON = "00000000-0000-0000-0000-00000000000c";
let db: PGlite;
let season: string;
const row = (user_id: string, code: string, unlocked_on = "2027-02-01") => ({ user_id, code, unlocked_on });
const write = (rows: object[]) => db.query(`select write_achievements($1, $2)`, [season, JSON.stringify(rows)]);
const seen = async () => (await db.query<{ k: string }>(`select pseudo || ':' || code k from achievements join profiles on profiles.id = user_id order by 1`)).rows.map((r) => r.k);

beforeAll(async () => {
  db = await createDb({ demo: true });
  season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  await signUp(db, ADMIN, { pseudo: "Admin", demo_role: "admin" });
  await signUp(db, ZOE, { pseudo: "Zoé" });
  await signUp(db, TONTON, { pseudo: "Tonton" });
}, 60_000);

describe("succès en base", () => {
  it("seul un admin les enregistre", async () => {
    await asUser(db, ZOE);
    await expect(write([row(ZOE, "quine")])).rejects.toThrow(/admin_only/);
    await expect(db.query(`insert into achievements (season_id, user_id, code, unlocked_on) values ($1, $2, 'quine', '2027-02-01')`, [season, ZOE])).rejects.toThrow(/row-level security/);
  });

  it("chaque calcul remplace le précédent", async () => {
    await asUser(db, ADMIN);
    await write([row(ZOE, "quine"), row(ZOE, "jackpot"), row(TONTON, "jackpot")]);
    await write([row(ZOE, "quine", "2027-03-01"), row(TONTON, "jackpot"), row("00000000-0000-0000-0000-0000000000ff", "quine")]);
    expect(await seen()).toEqual(["Tonton:jackpot", "Zoé:quine"]);
    expect((await db.query(`select unlocked_on::text d from achievements where code = 'quine'`)).rows).toEqual([{ d: "2027-03-01" }]);
  });

  it("ceux des autres restent cachés jusqu'à la révélation", async () => {
    await asUser(db, ZOE);
    expect(await seen()).toEqual(["Zoé:quine"]);
    await asSuperuser(db);
    await db.query(`update seasons set reveal_at = now() - interval '1 day' where id = $1`, [season]);
    await asUser(db, ZOE);
    expect(await seen()).toEqual(["Tonton:jackpot", "Zoé:quine"]);
  });

  it("partent avec le joueur, et ne bougent plus une fois la saison archivée", async () => {
    await asUser(db, ADMIN);
    await db.query(`select delete_player($1)`, [TONTON]);
    expect(await seen()).toEqual(["Zoé:quine"]);
    await asSuperuser(db);
    await db.query(`update seasons set status = 'archived' where id = $1`, [season]);
    await asUser(db, ADMIN);
    await expect(write([])).rejects.toThrow(/season_archived/);
  });
});
