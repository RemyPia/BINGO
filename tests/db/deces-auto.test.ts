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
  const record = async (rows: unknown[]) => (await db.query<{ u: string[] }>(`select record_deaths('s3cret', $1) u`, [JSON.stringify(rows)])).rows[0].u;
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
  expect(await record(rows)).toEqual([]);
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

it("dans la base mais chez personne : confirmé tout seul, ou daté sur la fiche avant la saison", async () => {
  const { db, day, person, mort, record, events, notifs } = await setup();
  const a = await person("Personne Seul", "1950-03-04", "Q1");
  const b = await person("Avant Saison", "1950-03-04", "Q2");
  const c = await person("Sans Date", "1950-03-04", "Q3");
  const avant = await day(40);
  await record([mort("Q1", "Personne Seul", "1950-03-04", await day(1)), mort("Q2", "Avant Saison", "1950-03-04", avant), mort("Q3", "Sans Date", "1950-03-04", null)]);
  expect(await events()).toEqual([{ personality_id: a, status: "confirmed" }]);
  expect((await db.query(`select death_date::text d from personalities where id = $1`, [b])).rows).toEqual([{ d: avant }]);
  expect(await notifs()).toEqual([]);
  // La date arrive plus tard sur Wikidata : il n'avait pas été oublié
  await record([mort("Q3", "Sans Date", "1950-03-04", await day(0))]);
  expect((await events()).map((e) => e.personality_id)).toContain(c);
}, 60_000);

it("décès déjà saisi : rien de plus ; personne privée homonyme : jamais rapprochée", async () => {
  const { db, day, person, pick, mort, record, events } = await setup();
  const a = await person("Deja Saisi", "1950-03-04", "Q1");
  await db.query(`insert into events (personality_id, season_id, death_date, status) select $1, id, now()::date, 'confirmed' from seasons where year = 2027`, [a]);
  await pick(await person("Mon Voisin", "1960-01-02", null, true));
  expect(await record([mort("Q1", "Deja Saisi", "1950-03-04", await day(0)), mort("Q9", "Mon Voisin", "1960-01-02", await day(0))])).toEqual(["Q9"]);
  expect(await events()).toHaveLength(1);
}, 60_000);

it("hors base : seuls les connus sont signalés, AJOUTER crée la fiche et le brouillon", async () => {
  const { db, day, mort, record, notifs } = await setup();
  const hier = await day(1);
  const x = mort("Q7", "Bernard Bosquier", "1942-06-19", hier);
  const y = mort("Q8", "Obscur Inconnu", "1942-06-19", hier);
  expect(await record([x, y, mort("Q6", "Mort Ancien", "1942-06-19", await day(20))])).toEqual(["Q7", "Q8"]);
  const rows = JSON.stringify([
    { ...x, views: 1200, sex: "M", category: "Sport", description: "footballeur français", countries: ["FR"] },
    { ...y, views: 12, countries: [] },
  ]);
  expect((await db.query(`select record_unknown_deaths('s3cret', $1, 600) n`, [rows])).rows).toEqual([{ n: 1 }]);
  expect((await notifs()).map((n) => [n.user_id, n.type, n.payload.names])).toEqual([[ADMIN, "admin_unknown", "Bernard Bosquier"]]);
  expect(await record([x, y])).toEqual([]);

  await asUser(db, JOUEUR);
  expect((await db.query(`select * from death_watch`)).rows).toEqual([]);
  await expect(db.query(`select add_watched_death('Q7')`)).rejects.toThrow(/admin_only/);
  await asUser(db, ADMIN);
  await db.query(`select add_watched_death('Q7')`);
  await expect(db.query(`select add_watched_death('Q7')`)).rejects.toThrow(/not_pending/);
  await asSuperuser(db);
  expect(
    (await db.query(`select e.status::text, p.display_name, c.name cat, n.country_code pays from events e join personalities p on p.id = e.personality_id
      left join categories c on c.id = p.category_id left join personality_nationalities n on n.personality_id = p.id`)).rows,
  ).toEqual([{ status: "to_verify", display_name: "Bernard Bosquier", cat: "Sport", pays: "FR" }]);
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
