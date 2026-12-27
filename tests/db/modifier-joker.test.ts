import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const id = (n: number) => `00000000-0000-0000-0000-0000000000f${n}`;
const [ADMIN, ZOE, TONTON, C] = [0, 1, 2, 3].map(id);
let db: PGlite;
let season: string;
const people: string[] = [];
const sels: Record<string, string[]> = {};

const play = async (user: string, type: string, sel: string, date: string | null = null) => {
  await asUser(db, user);
  return (await db.query<{ id: string }>(`insert into jokers (season_id, user_id, type, target_selection_id, predicted_date) values ($1, $2, $3, $4, $5) returning id`, [season, user, type, sel, date])).rows[0].id;
};
const change = async (user: string, joker: string, sel: string, date: string | null = null) => {
  await asUser(db, user);
  return db.query(`select change_joker($1, $2, $3)`, [joker, sel, date]);
};
const read = async (joker: string) => {
  await asSuperuser(db);
  return (await db.query<{ t: string; d: string | null }>(`select target_selection_id t, predicted_date::text d from jokers where id = $1`, [joker])).rows[0];
};
const admin = async (sql: string, params: unknown[] = []) => {
  await asSuperuser(db);
  return db.query<{ n: number }>(sql, params);
};

beforeAll(async () => {
  db = await createDb();
  await asSuperuser(db);
  season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  for (const u of [ADMIN, ZOE, TONTON, C]) await signUp(db, u, { pseudo: `J${u.slice(-1)}`, ...(u === ADMIN && { role: "admin" }) });
  // Dates relatives : le test doit passer avant, pendant et après janvier 2027
  await admin(`update seasons set starts_at = now() - interval '5 days', ends_at = now() + interval '300 days', submission_deadline = now() - interval '6 days', reveal_at = now() - interval '4 days', complicite_deadline = now() + interval '1 day', jeando_deadline = now() + interval '2 days' where id = $1`, [season]);
  for (let i = 0; i < 6; i++)
    people.push((await db.query<{ id: string }>(`insert into personalities (display_name, name_normalized, birth_date) values ($1, $1, '1950-01-01') returning id`, [`p${i}`])).rows[0].id);
  for (const u of [ZOE, TONTON, C]) {
    sels[u] = [];
    for (let i = 0; i < 6; i++)
      sels[u].push((await db.query<{ id: string }>(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, $4) returning id`, [season, u, people[i], i + 1])).rows[0].id);
  }
}, 60_000);

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

const notifs = async () => (await admin(`select count(*)::int n from notifications where payload ->> 'joker' = 'complicite'`)).rows[0].n;

describe("modifier un joker", () => {
  let bernadette: string, complicite: string;

  it("Bernadette : candidat et date, sur sa propre liste", async () => {
    bernadette = await play(ZOE, "countdown", sels[ZOE][0], day(30));
    await change(ZOE, bernadette, sels[ZOE][1], day(40));
    expect(await read(bernadette)).toEqual({ t: sels[ZOE][1], d: day(40) });
    await expect(change(ZOE, bernadette, sels[TONTON][1], day(40))).rejects.toThrow(/own_list_only/);
    await expect(change(ZOE, bernadette, sels[ZOE][1], day(-3))).rejects.toThrow(/joker_bad_date/);
    await expect(change(ZOE, bernadette, sels[ZOE][1])).rejects.toThrow(/joker_bad_date/);
  });

  it("seulement les siens, et jamais en direct dans la table", async () => {
    await expect(change(TONTON, bernadette, sels[TONTON][0], day(40))).rejects.toThrow(/joker_not_found/);
    await asUser(db, ZOE);
    expect((await db.query(`update jokers set predicted_date = $2 where id = $1`, [bernadette, day(50)])).affectedRows).toBe(0);
  });

  it("Complicité : se déplace, jamais deux fois sur le même candidat, sans prévenir personne avant l'échéance", async () => {
    complicite = await play(ZOE, "complicite", sels[TONTON][2]);
    await change(ZOE, complicite, sels[C][3]);
    expect((await read(complicite)).t).toBe(sels[C][3]);
    await play(ZOE, "complicite", sels[TONTON][4]);
    await expect(change(ZOE, complicite, sels[C][4])).rejects.toThrow(/complicite_same_candidate/);
    expect(await notifs()).toBe(0);
  });

  it("jokers cachés à tous avant l'échéance, admins compris, sauf si le candidat est mort", async () => {
    const seen = async (u: string) => {
      await asUser(db, u);
      return (await db.query<{ n: number }>(`select count(*)::int n from jokers`)).rows[0].n;
    };
    expect([await seen(ZOE), await seen(ADMIN), await seen(C)]).toEqual([3, 0, 0]);
    const e = (await admin(`insert into events (personality_id, season_id, death_date, status) values ($1, $2, current_date, 'confirmed') returning id n`, [people[4], season])).rows[0].n;
    expect([await seen(ADMIN), await seen(C)]).toEqual([1, 1]);
    await admin(`delete from events where id = $1`, [e]);
    await admin(`select announce_complicites()`);
    expect(await notifs()).toBe(0);
  });

  it("bloqué dès qu'un décès est signalé, même pas encore confirmé", async () => {
    await admin(`insert into events (personality_id, season_id, death_date, status) values ($1, $2, current_date, 'to_verify')`, [people[1], season]);
    await expect(change(ZOE, bernadette, sels[ZOE][0], day(40))).rejects.toThrow(/joker_locked/);
    const creve = await play(ZOE, "creve", sels[ZOE][0]);
    await expect(change(ZOE, creve, sels[ZOE][1])).rejects.toThrow(/joker_target_dead/);
  });

  it("Bernadette bloqué une fois sa date arrivée", async () => {
    const b = await play(TONTON, "countdown", sels[TONTON][0], day(30));
    await admin(`update jokers set predicted_date = (now() at time zone 'Europe/Paris')::date where id = $1`, [b]);
    await expect(change(TONTON, b, sels[TONTON][0], day(40))).rejects.toThrow(/joker_locked/);
  });

  it("plus rien après l'échéance ; le Jeand'O a la sienne", async () => {
    await admin(`update seasons set complicite_deadline = now() - interval '1 minute' where id = $1`, [season]);
    await expect(change(ZOE, complicite, sels[TONTON][5])).rejects.toThrow(/joker_deadline_passed/);
    // L'échéance passée, tout le monde voit les jokers et les joueurs visés sont prévenus, une seule fois
    await asUser(db, C);
    expect((await db.query<{ n: number }>(`select count(*)::int n from jokers where user_id = $1`, [ZOE])).rows[0].n).toBe(4);
    await admin(`select announce_complicites()`);
    await admin(`select announce_complicites()`);
    expect(await notifs()).toBe(2);
    const jeando = await play(C, "jeando", sels[TONTON][5]);
    await change(C, jeando, sels[TONTON][0]);
    expect((await read(jeando)).t).toBe(sels[TONTON][0]);
    await expect(change(C, jeando, sels[TONTON][4])).rejects.toThrow(/already_jokered/);
    await admin(`update seasons set jeando_deadline = now() - interval '1 second' where id = $1`, [season]);
    await expect(change(C, jeando, sels[TONTON][5])).rejects.toThrow(/joker_deadline_passed/);
  });
});
