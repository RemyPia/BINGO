import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { DEFAULT_RULE_SET } from "../../src/lib/scoring/defaults";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const id = (n: number) => `00000000-0000-0000-0000-0000000000e${n}`;
const [ADMIN, ZOE, TONTON, C, D, E] = [0, 1, 2, 3, 4, 5].map(id);

let db: PGlite;
let season: string;
const sels: Record<string, string[]> = {};

const joker = (user: string, type: string, sel: string, date: string | null = null) =>
  db.query(`insert into jokers (season_id, user_id, type, target_selection_id, predicted_date) values ($1, $2, $3, $4, $5)`, [season, user, type, sel, date]);
const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(sql, params)).rows[0].n;

beforeAll(async () => {
  db = await createDb();
  await asSuperuser(db);
  season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  await signUp(db, ADMIN, { pseudo: "Admin" });
  await db.query(`update seasons set registrations_open = true, access_code_hash = extensions.crypt('X', extensions.gen_salt('bf')), reveal_at = now() - interval '1 day' where id = $1`, [season]);
  for (const u of [ZOE, TONTON, C, D, E]) await signUp(db, u, { pseudo: `Joueur ${u.slice(-1)}`, access_code: "X" });
  await asSuperuser(db);
  const people: string[] = [];
  for (let i = 0; i < 4; i++)
    people.push((await db.query<{ id: string }>(`insert into personalities (display_name, name_normalized, birth_date) values ($1, $1, '1950-01-01') returning id`, [`p${i}`])).rows[0].id);
  for (const u of [ADMIN, ZOE, TONTON, C, D, E]) {
    sels[u] = [];
    for (let i = 0; i < 4; i++)
      sels[u].push((await db.query<{ id: string }>(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, $4) returning id`, [season, u, people[i], i + 1])).rows[0].id);
  }
}, 60_000);

describe("barème 2027", () => {
  it("la base contient les mêmes valeurs que le moteur", async () => {
    await asSuperuser(db);
    const rs = (await db.query<Record<string, unknown>>(`select r.* from rule_sets r join seasons s on s.rule_set_id = r.id where s.id = $1`, [season])).rows[0];
    expect([Number(rs.base_points), Number(rs.selection_cap), Number(rs.countdown_points), Number(rs.creve_bonus), Number(rs.creve_malus), rs.complicite_per_player, rs.jeando_max_per_list, rs.cheh_bonus_includes_holder]).toEqual([10, 39, 101, 10, -10, 2, 3, DEFAULT_RULE_SET.chehBonusIncludesHolder]);
    expect((await db.query<{ d: string }>(`select description d from modifiers where rule_set_id = $1 and code = 'cheh'`, [rs.id])).rows[0].d).toBe("Détesté.e par une grande majorité : ×2 pour qui l'a dans sa liste, 1 point pour tous les autres");
    const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql, [rs.id])).rows;
    const n = (v: unknown) => (v === null ? null : Number(v));
    expect((await rows(`select * from age_brackets where rule_set_id = $1 order by sort_order`)).map((b) => ({ code: b.code, label: b.label, minAge: b.min_age, maxAge: b.max_age, multiplier: n(b.multiplier), stackGroup: b.stack_group }))).toEqual(DEFAULT_RULE_SET.ageBrackets);
    expect((await rows(`select * from modifiers where rule_set_id = $1 order by sort_order`)).map((m) => [m.code, m.label, n(m.multiplier), n(m.bonus_points_all), m.source, m.stack_group, m.stack_policy, m.params])).toEqual(
      DEFAULT_RULE_SET.modifiers.map((m) => [m.code, m.label, m.multiplier, m.bonusPointsAll, m.source, m.stackGroup, m.stackPolicy, m.params ?? {}]),
    );
    expect((await rows(`select * from selection_criteria where rule_set_id = $1 order by sort_order`)).map((c) => ({ code: c.code, label: c.label, points: n(c.points), evaluation: c.evaluation, params: c.params }))).toEqual(DEFAULT_RULE_SET.criteria);
    expect((await rows(`select * from special_events where rule_set_id = $1 order by sort_order`)).map((e) => ({ code: e.code, label: e.label, points: n(e.points) }))).toEqual(DEFAULT_RULE_SET.specialEvents);
  });

  it("Complicité jusqu'au 10 janvier, Jeand'O jusqu'au 20", async () => {
    const s = (await db.query<{ c: string; j: string }>(`select to_char(complicite_deadline at time zone 'Europe/Paris', 'DD/MM HH24:MI') c, to_char(jeando_deadline at time zone 'Europe/Paris', 'DD/MM HH24:MI') j from seasons where id = $1`, [season])).rows[0];
    expect(s).toEqual({ c: "10/01 23:59", j: "20/01 23:59" });
  });
});

describe("jokers 2027", () => {
  it("deux Complicités par joueur, sur deux candidats différents", async () => {
    // Dates relatives : le test doit passer avant comme après janvier 2027
    await asSuperuser(db);
    await db.query(`update seasons set complicite_deadline = now() + interval '1 day', jeando_deadline = now() + interval '2 days' where id = $1`, [season]);
    await asUser(db, ZOE);
    await joker(ZOE, "complicite", sels[TONTON][0]);
    await expect(joker(ZOE, "complicite", sels[C][0])).rejects.toThrow(/complicite_same_candidate/);
    await joker(ZOE, "complicite", sels[C][1]);
    await expect(joker(ZOE, "complicite", sels[D][2])).rejects.toThrow(/complicite_limit/);
  });

  it("Crève, salaud.e ! et Le Bernadette : un seul, sur sa propre liste", async () => {
    await asUser(db, ZOE);
    await expect(joker(ZOE, "creve", sels[TONTON][1])).rejects.toThrow(/own_list_only/);
    await joker(ZOE, "creve", sels[ZOE][0]);
    await expect(joker(ZOE, "creve", sels[ZOE][1])).rejects.toThrow();
    await asUser(db, TONTON);
    await joker(TONTON, "countdown", sels[TONTON][2], "2027-05-01");
  });

  it("le Jeand'O ouvre après les premiers jokers, évite les candidats protégés, 3 au plus par liste", async () => {
    await asUser(db, ZOE);
    await expect(joker(ZOE, "jeando", sels[TONTON][3])).rejects.toThrow(/jeando_not_open/);
    await asSuperuser(db);
    await db.query(`update seasons set complicite_deadline = now() - interval '1 hour' where id = $1`, [season]);
    await asUser(db, C);
    await expect(joker(C, "complicite", sels[TONTON][3])).rejects.toThrow(/joker_deadline_passed/);
    await expect(joker(C, "jeando", sels[TONTON][0])).rejects.toThrow(/already_jokered/);
    // Protégés : Complicité ou Crève, salaud.e ! (le Bernadette ne protège plus, règles en bleu du 19 déc.)
    await expect(joker(C, "jeando", sels[ZOE][0])).rejects.toThrow(/already_jokered/);
    await joker(C, "jeando", sels[TONTON][3]);
    await asUser(db, D);
    await joker(D, "jeando", sels[TONTON][1]);
    await asUser(db, E);
    await joker(E, "jeando", sels[TONTON][3]);
    await asUser(db, ZOE);
    await expect(joker(ZOE, "jeando", sels[TONTON][1])).rejects.toThrow(/jeando_list_full/);
  });

  it("le Jeand'O reste secret, même pour un admin, puis se révèle au décès", async () => {
    const seen = `select count(*)::int n from jokers where type = 'jeando'`;
    const notif = `select count(*)::int n from notifications where user_id = $1 and payload ->> 'joker' = 'jeando'`;
    for (const u of [ADMIN, TONTON]) {
      await asUser(db, u);
      expect(await count(seen)).toBe(0);
    }
    await asUser(db, C);
    expect(await count(seen)).toBe(1);
    await asSuperuser(db);
    expect(await count(notif, [TONTON])).toBe(0);

    await asUser(db, ADMIN);
    await db.query(`insert into events (personality_id, season_id, death_date, status) select personality_id, season_id, '2027-03-12', 'confirmed' from selections where id = $1`, [sels[TONTON][3]]);
    expect(await count(seen)).toBe(2);
    await asUser(db, TONTON);
    expect(await count(seen)).toBe(2);
    expect(await count(notif, [TONTON])).toBe(2);
  });

  it("refuse un joker sur un candidat déjà mort, et un joueur ne retire pas le sien", async () => {
    await asUser(db, ZOE);
    await expect(joker(ZOE, "jeando", sels[D][3])).rejects.toThrow(/joker_target_dead/);
    const res = await db.query(`delete from jokers where user_id = $1`, [ZOE]);
    expect(res.affectedRows ?? 0).toBe(0);
  });
});
