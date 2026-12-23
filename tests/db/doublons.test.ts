import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000000d1";
const ZOE = "00000000-0000-0000-0000-0000000000d2";
const MAX = "00000000-0000-0000-0000-0000000000d3";
let db: PGlite;
let season: string;
const ids: Record<string, string> = {};

const fiche = async (cle: string, nom: string, naissance: string, wikidata: string | null) => {
  const { rows } = await db.query<{ id: string }>(
    `insert into personalities (display_name, name_normalized, birth_date, wikidata_id) values ($1, $1, $2, $3) returning id`,
    [nom, naissance, wikidata],
  );
  ids[cle] = rows[0].id;
};
const choisir = (joueur: string, cle: string, slot: number) =>
  db.query(`insert into selections (season_id, user_id, personality_id, slot) values ($1, $2, $3, $4)`, [season, joueur, ids[cle], slot]);
const doublons = async () => {
  const { rows } = await db.query<{ a_id: string; b_id: string; motif: string; both_players: string[] }>(`select * from personality_duplicates()`);
  const nom = (id: string) => Object.keys(ids).find((k) => ids[k] === id)!;
  return Object.fromEntries(rows.map((r) => [[nom(r.a_id), nom(r.b_id)].sort().join("+"), r]));
};
const fusion = (from: string, into: string) => db.query(`select merge_personalities($1, $2)`, [ids[from], ids[into]]);

beforeAll(async () => {
  db = await createDb();
  await signUp(db, ADMIN, { pseudo: "Admin" }); // premier inscrit : admin
  await signUp(db, ZOE, { pseudo: "Zoé" });
  await signUp(db, MAX, { pseudo: "Max" });
  await asSuperuser(db);
  season = (await db.query<{ id: string }>(`select id from seasons where year = 2027`)).rows[0].id;
  await fiche("ferguson", "alex ferguson", "1941-12-31", "Q1");
  await fiche("fergusson", "sir alex fergusson", "1941-12-31", null);
  await fiche("grant", "hugh grant", "1960-09-09", "Q2");
  await fiche("grant2", "hugh grant", "1958-03-23", null);
  await fiche("levy", "elisabeth levy", "1964-02-16", "Q3");
  await fiche("levy2", "levy elisabeth", "1970-01-01", null);
  await fiche("brian", "brian johnson", "1947-10-05", "Q4");
  await fiche("bryan", "bryan johnson", "1977-08-22", null);
  await fiche("bill", "bill kaulitz", "1989-09-01", "Q5");
  await fiche("tom", "tom kaulitz", "1989-09-01", "Q6");
  await fiche("autre", "florence parly", "1941-12-31", null);
  await choisir(ZOE, "fergusson", 1);
  await choisir(MAX, "grant", 1);
  await choisir(MAX, "grant2", 2);
}, 60_000);

describe("doublons de personnalités", () => {
  it("propose les noms proches, jamais deux fiches Wikidata ni une simple date commune", async () => {
    await asUser(db, ADMIN);
    const d = await doublons();
    expect(Object.fromEntries(Object.entries(d).map(([k, r]) => [k, r.motif]))).toEqual({
      "ferguson+fergusson": "date",
      "grant+grant2": "nom",
      "levy+levy2": "nom",
      "brian+bryan": "lettre",
    });
    expect(d["grant+grant2"].both_players).toEqual(["Max"]);
  });

  it("une paire écartée n'est plus proposée", async () => {
    await asUser(db, ADMIN);
    const [a, b] = [ids.brian, ids.bryan].sort();
    await db.query(`insert into personality_not_duplicates (a_id, b_id) values ($1, $2)`, [a, b]);
    expect(Object.keys(await doublons())).not.toContain("brian+bryan");
  });

  it("la fusion déplace la liste et désactive l'autre fiche", async () => {
    await asUser(db, ADMIN);
    await fusion("fergusson", "ferguson");
    await asSuperuser(db);
    const { rows } = await db.query<{ p: string }>(`select personality_id p from selections where user_id = $1`, [ZOE]);
    expect(rows).toEqual([{ p: ids.ferguson }]);
    await asUser(db, ADMIN);
    expect(Object.keys(await doublons())).not.toContain("ferguson+fergusson");
  });

  it("refuse la fusion si un joueur a les deux, sans rien changer", async () => {
    await asUser(db, ADMIN);
    await expect(fusion("grant2", "grant")).rejects.toThrow(/merge_same_list/);
    expect((await db.query(`select 1 from selections where user_id = $1`, [MAX])).rows).toHaveLength(2);
  });

  it("refuse la fusion si les deux fiches ont un décès", async () => {
    await asSuperuser(db);
    for (const c of ["levy", "levy2"]) await db.query(`insert into events (personality_id, season_id, death_date) values ($1, $2, '2027-02-01')`, [ids[c], season]);
    await asUser(db, ADMIN);
    await expect(fusion("levy2", "levy")).rejects.toThrow(/merge_two_deaths/);
  });

  it("réservé aux admins", async () => {
    await asUser(db, ZOE);
    await expect(db.query(`select * from personality_duplicates()`)).rejects.toThrow(/admin_only/);
    await expect(fusion("levy2", "levy")).rejects.toThrow(/admin_only/);
    await expect(db.query(`insert into personality_not_duplicates (a_id, b_id) values ($1, $2)`, [ids.levy, ids.levy2].sort())).rejects.toThrow();
  });
});
