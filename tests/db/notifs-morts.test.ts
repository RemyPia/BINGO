import { expect, it } from "vitest";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const id = (n: number) => `00000000-0000-0000-0000-0000000000f${n}`;
const [ADMIN, AVEC, SANS, TOUTES, COUPEE] = [1, 2, 3, 4, 5].map(id);

it("une mort prévient ceux qui l'avaient, et ceux qui ont coché « Toutes les morts »", async () => {
  const db = await createDb();
  for (const u of [ADMIN, AVEC, SANS, TOUTES, COUPEE]) await signUp(db, u, { pseudo: `J${u.slice(-1)}` });
  await asSuperuser(db);
  const season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  const person = (await db.query<{ id: string }>(`insert into personalities (display_name, name_normalized, birth_date) values ('X', 'x', '1950-01-01') returning id`)).rows[0].id;
  for (const u of [AVEC, COUPEE]) await db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, 1)`, [season, u, person]);
  expect((await db.query(`select 1 from notification_settings where all_deaths or not deaths`)).rows).toEqual([]);

  // Chacun règle le sien, comme dans l'appli
  await asUser(db, TOUTES);
  await db.query(`update notification_settings set all_deaths = true where user_id = $1`, [TOUTES]);
  await asUser(db, COUPEE);
  await db.query(`update notification_settings set deaths = false where user_id = $1`, [COUPEE]);

  await asSuperuser(db);
  await db.query(`insert into events (personality_id, season_id, death_date, status) values ($1, $2, '2027-03-12', 'confirmed')`, [person, season]);
  const got = (await db.query<{ user_id: string }>(`select user_id from notifications where type = 'death' order by user_id`)).rows.map((r) => r.user_id);
  expect(got).toEqual([AVEC, TOUTES]);
}, 60_000);
