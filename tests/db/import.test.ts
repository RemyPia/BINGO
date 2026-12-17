import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000000e1";
const JOUEUR = "00000000-0000-0000-0000-0000000000e2";
const LOT = "00000000-0000-0000-0000-0000000000f1";

let db: PGlite;
const row = (qid: string, name: string, over: Record<string, unknown> = {}) => ({
  wikidata_id: qid, display_name: name, first_name: null, last_name: name, name_normalized: name.toLowerCase(), birth_date: "1950-01-01", death_date: null,
  sex: "F", category_id: null, description: "Nouvelle", photo_path: "https://x/new", photo_source_url: "https://x/s", notoriety: 500, countries: ["FR", "BE", "CH"], ...over,
});
const load = (rows: unknown[]) => db.query<{ n: number }>(`select import_personalities($1, $2) n`, [LOT, JSON.stringify(rows)]);
const names = async () => (await db.query<{ display_name: string }>(`select display_name from personalities order by 1`)).rows.map((r) => r.display_name);

beforeAll(async () => {
  db = await createDb({ demo: true });
  await signUp(db, ADMIN, { pseudo: "Chef", demo_role: "admin" });
  await signUp(db, JOUEUR, { pseudo: "Joueur", demo_role: "user" });
  await asSuperuser(db);
  await db.query(
    `insert into personalities (wikidata_id, display_name, name_normalized, birth_date, created_by, last_verified_at, description) values
      ('Q1', 'Connue', 'connue', '1950-01-01', null, null, 'Ancienne'),
      ('Q2', 'Oubliee', 'oubliee', '1950-01-01', null, null, null),
      ('Q3', 'Choisie', 'choisie', '1950-01-01', null, null, null),
      ('Q4', 'Corrigee', 'corrigee', '1950-01-01', null, now(), 'Corrigée'),
      (null, 'Ajoutee', 'ajoutee', '1950-01-01', $1, null, null)`,
    [JOUEUR],
  );
  await db.query(`insert into selections (season_id, user_id, personality_id, slot) select s.id, $1, p.id, 1 from seasons s, personalities p where p.wikidata_id = 'Q3'`, [JOUEUR]);
});

describe("refonte de la base", () => {
  it("est réservée aux admins", async () => {
    await asUser(db, JOUEUR);
    await expect(load([row("Q9", "Pirate")])).rejects.toThrow(/admin_only/);
    await expect(db.query(`select finish_import($1, 1)`, [LOT])).rejects.toThrow(/admin_only/);
  });

  it("crée et met à jour sans doublon ni toucher aux corrections", async () => {
    await asUser(db, ADMIN);
    const out = await load([row("Q1", "Connue"), row("Q4", "Corrigee"), row("Q5", "Nouvelle"), row("Q6", "Ajoutee")]);
    expect(out.rows[0].n).toBe(4);
    const rows = (await db.query(`select display_name, description, notoriety from personalities where import_batch is not null order by 1`)).rows;
    expect(rows).toEqual([
      { display_name: "Ajoutee", description: null, notoriety: 500 },
      { display_name: "Connue", description: "Nouvelle", notoriety: 500 },
      { display_name: "Corrigee", description: "Corrigée", notoriety: 500 },
      { display_name: "Nouvelle", description: "Nouvelle", notoriety: 500 },
    ]);
    const nats = (await db.query<{ c: string }>(`select string_agg(country_code, ',' order by country_code) c from personality_nationalities n join personalities p on p.id = n.personality_id where p.wikidata_id = 'Q5'`)).rows[0];
    expect(nats.c).toBe("BE,FR");
  });

  it("ne supprime rien si l'import est incomplet", async () => {
    await expect(db.query(`select finish_import($1, 100)`, [LOT])).rejects.toThrow(/import_incomplete/);
    expect(await names()).toContain("Oubliee");
  });

  it("supprime seulement les fiches non retenues et libres", async () => {
    const out = await db.query<{ n: number }>(`select finish_import($1, 4) n`, [LOT]);
    expect(out.rows[0].n).toBe(1);
    expect(await names()).toEqual(["Ajoutee", "Choisie", "Connue", "Corrigee", "Nouvelle"]);
    const logs = (await db.query(`select action, after from audit_logs where entity = 'personalities'`)).rows;
    expect(logs).toEqual([{ action: "import", after: { kept: 4, removed: 1 } }]);
    // Une correction à la main reste journalisée
    await db.query(`update personalities set description = 'x' where wikidata_id = 'Q5'`);
    expect((await db.query(`select 1 from audit_logs where entity = 'personalities'`)).rows).toHaveLength(2);
  });
});
