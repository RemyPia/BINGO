import { describe, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000c000a";
const LEA = "00000000-0000-0000-0000-0000000c000b";

describe("carton tiré au hasard à la validation", () => {
  it("garde les 20 mêmes candidats, sur 20 cases différentes, dans un autre ordre", async () => {
    const db = await createDb();
    const seasonId = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
    await signUp(db, ADMIN, { pseudo: "Admin" });
    await asUser(db, ADMIN);
    await db.query(`update seasons set registrations_open = true where id = $1`, [seasonId]);
    await db.query(`select set_access_code($1, 'mort-2027')`, [seasonId]);
    await signUp(db, LEA, { pseudo: "Léa", access_code: "mort-2027" });

    await asSuperuser(db);
    const persons: string[] = [];
    for (let i = 0; i < 20; i++) {
      const { rows } = await db.query<{ id: string }>(
        `insert into personalities (display_name, name_normalized, birth_date, sex) values ($1, $2, '1950-01-01', 'F') returning id`,
        [`Tirage ${i}`, `tirage ${i}`],
      );
      persons.push(rows[0].id);
    }
    await asUser(db, LEA);
    for (let i = 0; i < 20; i++) {
      await db.query(`insert into selections (season_id, user_id, personality_id, slot, nationality) values ($1, $2, $3, $4, $5)`, [
        seasonId,
        LEA,
        persons[i],
        i + 1,
        i === 0 ? "BE" : null,
      ]);
    }
    await expect(
      db.query(`update selections set nationality = 'belge' where user_id = $1 and slot = 1`, [LEA]),
    ).rejects.toThrow();
    await db.query(`update season_participants set list_status = 'submitted' where season_id = $1 and user_id = $2`, [seasonId, LEA]);

    // Soumise : rien ne bouge encore
    const order = async () =>
      (await db.query<{ personality_id: string; slot: number }>(`select personality_id, slot from selections where user_id = $1 order by personality_id`, [LEA])).rows;
    const before = await order();

    await asUser(db, ADMIN);
    await db.query(`update season_participants set list_status = 'validated' where season_id = $1 and user_id = $2`, [seasonId, LEA]);
    const after = await order();

    expect(after.map((r) => r.personality_id)).toEqual(before.map((r) => r.personality_id));
    expect(new Set(after.map((r) => r.slot)).size).toBe(20);
    expect(after.every((r) => r.slot >= 1 && r.slot <= 20)).toBe(true);
    // 1 chance sur 20! de retomber sur le même ordre
    expect(after.map((r) => r.slot)).not.toEqual(before.map((r) => r.slot));
  });
});
