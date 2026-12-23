import { expect, it } from "vitest";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const id = (n: number) => `00000000-0000-0000-0000-0000000000d${n}`;
const [ADMIN, JOUEUR] = [1, 2].map(id);

async function setup() {
  const db = await createDb();
  await signUp(db, ADMIN, { pseudo: "Admin" });
  await signUp(db, JOUEUR, { pseudo: "Joueur" });
  await asSuperuser(db);
  await db.exec(`insert into vault.decrypted_secrets values ('push_secret', 's3cret'), ('push_url', 'https://bingo.test/api/push')`);
  // Saison déjà commencée, quel que soit le jour du test
  await db.exec(`update seasons set starts_at = now() - interval '30 days', ends_at = now() + interval '300 days' where year = 2027`);
  const season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  const day = async (ago: number) => (await db.query<{ d: string }>(`select (paris_date(now()) - $1::int)::text d`, [ago])).rows[0].d;
  const person = async (name: string, birth: string, wd: string | null, prive = false) =>
    (await db.query<{ id: string }>(`insert into personalities (display_name, name_normalized, birth_date, wikidata_id, is_private) values ($1, lower($1), $2, $3, $4) returning id`, [name, birth, wd, prive])).rows[0].id;
  let slot = 0;
  const pick = (pid: string) => db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, $4)`, [season, JOUEUR, pid, ++slot]);
  const mort = (wikidata_id: string, name: string, birth_date: string | null, death_date: string | null) => ({ wikidata_id, title: name, name, name_normalized: name.toLowerCase(), birth_date, death_date });
  const record = async (rows: unknown[]) => (await db.query<{ u: number }>(`select record_deaths('s3cret', $1) u`, [JSON.stringify(rows)])).rows[0].u;
  const events = async () => (await db.query<{ personality_id: string; status: string }>(`select personality_id, status::text from events order by declared_at, status`)).rows;
  const notifs = async () => (await db.query<{ user_id: string; type: string; payload: Record<string, unknown> }>(`select user_id, type, payload from notifications order by created_at`)).rows;
  return { db, day, person, pick, mort, record, events, notifs };
}

it("candidat d'un joueur : brouillon et notif aux admins seulement, une seule fois", async () => {
  const { db, day, person, pick, mort, record, events, notifs } = await setup();
  const a = await person("Timothee Chalamet", "1950-03-04", "Q1");
  const b = await person("dupont jean", "1940-05-06", null); // fiche d'un joueur : sans Wikidata, nom à l'envers
  await pick(a);
  await pick(b);
  const rows = [mort("Q1", "Timothee Chalamet", "1950-03-04", await day(1)), mort("Q2", "Jean Dupont", "1940-05-06", null)];
  expect(await record(rows)).toBe(2);
  expect(await events()).toEqual([
    { personality_id: a, status: "to_verify" },
    { personality_id: b, status: "to_verify" },
  ]);
  expect((await notifs()).map((n) => [n.user_id, n.type, n.payload.name, n.payload.no_date])).toEqual([
    [ADMIN, "admin_death", "Timothee Chalamet", false],
    [ADMIN, "admin_death", "dupont jean", true],
  ]);
  // Brouillon supprimé par un admin : il ne revient pas
  await db.exec(`delete from events`);
  await record(rows);
  expect(await events()).toEqual([]);
  expect(await notifs()).toHaveLength(2);
}, 60_000);

const outside = `select wikidata_id from death_watch where state = 'outside' order by 1`;

it("dans la base mais chez personne : confirmé tout seul, dès le mois d'avant la saison, sans prévenir les admins", async () => {
  const { db, day, person, mort, record, events, notifs } = await setup();
  await db.query(`update notification_settings set all_deaths = true where user_id = $1`, [JOUEUR]);
  const recent = await person("Mort Hier", "1950-03-04", "Q1");
  const decembre = await person("Mois Avant", "1950-03-04", "Q2"); // déjà daté par l'import
  await db.query(`update personalities set death_date = $2 where id = $1`, [decembre, await day(40)]);
  const ancien = await person("Trop Ancien", "1950-03-04", "Q3");
  const sansDate = await person("Sans Date", "1950-03-04", "Q4");
  expect(await record([mort("Q1", "Mort Hier", "1950-03-04", await day(1)), mort("Q2", "Mois Avant", "1950-03-04", await day(40)), mort("Q3", "Trop Ancien", "1950-03-04", await day(80)), mort("Q4", "Sans Date", "1950-03-04", null)])).toBe(0);
  const got = await events();
  expect(got.every((e) => e.status === "confirmed")).toBe(true);
  expect(got.map((e) => e.personality_id).sort()).toEqual([recent, decembre].sort());
  expect((await db.query(`select death_date::text d from personalities where id = $1`, [ancien])).rows).toEqual([{ d: await day(80) }]);
  // « Toutes les morts » : la mort récente seulement, pas le rattrapage
  expect((await notifs()).map((n) => [n.user_id, n.type, n.payload.name])).toEqual([[JOUEUR, "death", "Mort Hier"]]);
  // La date arrive plus tard sur Wikidata : il n'avait pas été oublié
  await record([mort("Q4", "Sans Date", "1950-03-04", await day(0))]);
  expect((await events()).map((e) => e.personality_id)).toContain(sansDate);
}, 60_000);

it("Zombie connu d'une liste : laissé tel quel (sinon il deviendrait Précoce)", async () => {
  const { db, day, person, pick, mort, record, events, notifs } = await setup();
  const z = await person("Deja Mort", "1950-03-04", "Q1");
  await db.query(`update personalities set death_date = $2 where id = $1`, [z, await day(40)]);
  await pick(z);
  expect(await record([mort("Q1", "Deja Mort", "1950-03-04", await day(40))])).toBe(0);
  expect(await events()).toEqual([]);
  expect(await notifs()).toEqual([]);
}, 60_000);

it("absent de la base : pour le Hall of Fame seulement, sans notif, ni fiche, ni décès", async () => {
  const { db, day, person, pick, mort, record, events, notifs } = await setup();
  await db.query(`update notification_settings set all_deaths = true`);
  const a = await person("Deja Saisi", "1950-03-04", "Q1");
  await db.query(`insert into events (personality_id, season_id, death_date, status) select $1, id, now()::date, 'to_verify' from seasons where year = 2027`, [a]);
  await pick(await person("Mon Voisin", "1960-01-02", null, true)); // personne privée : jamais rapprochée par le nom
  const before = (await db.query(`select 1 from personalities`)).rows.length;
  await record([mort("Q1", "Deja Saisi", "1950-03-04", await day(0)), mort("Q9", "Mon Voisin", "1960-01-02", await day(0)), mort("Q8", "Obscur Inconnu", null, await day(2)), mort("Q7", "Trop Vieux", "1950-01-01", await day(90))]);
  await asUser(db, JOUEUR);
  expect((await db.query(outside)).rows).toEqual([{ wikidata_id: "Q8" }, { wikidata_id: "Q9" }]);
  await expect(db.query(`insert into death_watch (wikidata_id, state, title, name) values ('Q0', 'outside', 'x', 'x')`)).rejects.toThrow();
  await asSuperuser(db);
  expect(await events()).toHaveLength(1);
  expect(await notifs()).toEqual([]);
  expect((await db.query(`select 1 from personalities`)).rows).toHaveLength(before);
}, 60_000);

it("refuse sans le secret, et la tâche appelle la bonne route", async () => {
  const { db } = await setup();
  await asUser(db, JOUEUR);
  await expect(db.query(`select record_deaths('faux', '[]')`)).rejects.toThrow(/forbidden/);
  await expect(db.query(`select check_deaths()`)).rejects.toThrow();
  await asSuperuser(db);
  await db.exec(`select check_deaths()`);
  expect((await db.query(`select url from net.calls`)).rows).toEqual([{ url: "https://bingo.test/api/deces" }]);
  expect((await db.query(`select push_message('admin_death', '{"event_id":"e","name":"X","players":2}')->>'body' b`)).rows).toEqual([{ b: "Décès à confirmer : X, dans 2 listes." }]);
}, 60_000);

it("notoriété des absents de la base : à mesurer une seule fois, lisible par les joueurs", async () => {
  const { db, day, mort, record } = await setup();
  await record([mort("Q8", "Star Oubliee", "1940-01-01", await day(2)), mort("Q9", "Obscur Inconnu", null, await day(1))]);
  const todo = async () => (await db.query<{ t: { wikidata_id: string }[] }>(`select deaths_unmeasured('s3cret') t`)).rows[0].t;
  expect((await todo()).map((m) => m.wikidata_id)).toEqual(["Q8", "Q9"]);
  await db.query(`select record_death_views('s3cret', $1)`, [JSON.stringify([{ wikidata_id: "Q8", views: 20000 }, { wikidata_id: "Q9", views: 12 }])]);
  expect(await todo()).toEqual([]);
  await expect(db.query(`select deaths_unmeasured('faux')`)).rejects.toThrow("forbidden");
  await expect(db.query(`select record_death_views('faux', '[]')`)).rejects.toThrow("forbidden");
  await asUser(db, JOUEUR);
  expect((await db.query(`select wikidata_id from death_watch where state = 'outside' and views >= 1000`)).rows).toEqual([{ wikidata_id: "Q8" }]);
}, 60_000);
