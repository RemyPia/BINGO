import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asSuperuser, asUser, createDb, TEST_CODE } from "./setup";

type Result = { status: string; minutes?: number; email?: string; secret?: string };

let db: PGlite;

async function asAnon() {
  await asSuperuser(db);
  await db.exec(`set role anon`);
}
async function create(pseudo: string, pin: string, extra: { code?: string; role?: string } = {}) {
  await asAnon();
  const { rows } = await db.query<{ r: Result }>(
    `select create_player(p_pseudo => $1, p_pin => $2, p_birth_date => '1988-03-14', p_access_code => $3) r`,
    [pseudo, pin, extra.code ?? TEST_CODE],
  );
  if (extra.role === "admin") {
    await asSuperuser(db);
    await db.exec(`set session_replication_role = replica`);
    await db.query(`update profiles set role = 'admin' where lower(pseudo) = lower($1)`, [pseudo.trim()]);
    await db.exec(`set session_replication_role = origin`);
  }
  return rows[0].r;
}
async function login(pseudo: string, pin: string) {
  await asAnon();
  return (await db.query<{ r: Result }>(`select pin_login($1, $2) r`, [pseudo, pin])).rows[0].r;
}
async function idOf(pseudo: string) {
  await asSuperuser(db);
  return (await db.query<{ id: string }>(`select id from profiles where pseudo = $1`, [pseudo])).rows[0].id;
}
/** Le mot de passe interne renvoyé est bien celui du compte. */
async function secretWorks(r: Result) {
  await asSuperuser(db);
  const { rows } = await db.query<{ ok: boolean }>(
    `select encrypted_password = extensions.crypt($2, encrypted_password) ok from auth.users where email = $1`,
    [r.email, r.secret],
  );
  return rows[0]?.ok;
}

describe("pseudo + code à 4 chiffres", () => {
  beforeEach(async () => {
    db = await createDb();
  });

  it("crée le compte puis reconnecte le même joueur", async () => {
    const created = await create("Rémy", "0042", { role: "admin" });
    expect(await secretWorks(created)).toBe(true);
    const again = await login("  rémy ", "0042");
    expect(again.status).toBe("ok");
    expect(again.email).toBe(created.email);
    expect(await secretWorks(again)).toBe(true);
    expect(await secretWorks(created)).toBe(false); // usage unique
    await asSuperuser(db);
    const { rows } = await db.query(`select pseudo, role, to_char(birth_date, 'YYYY-MM-DD') b from profiles`);
    expect(rows).toEqual([{ pseudo: "Rémy", role: "admin", b: "1988-03-14" }]);
  });

  it("refuse un pseudo déjà pris, un code ou un pseudo mal formé", async () => {
    await create("Rémy", "1111");
    await expect(create("RÉMY", "2222")).rejects.toThrow(/pseudo_taken/);
    await expect(create("Agathe", "12a4")).rejects.toThrow(/invalid_pin/);
    await expect(create("Agathe", "12345")).rejects.toThrow(/invalid_pin/);
    await expect(create("A", "1234")).rejects.toThrow(/invalid_pseudo/);
  });

  it("bloque après 5 essais ratés, même avec le bon code, puis rouvre", async () => {
    await create("Rémy", "1111");
    for (let i = 0; i < 4; i++) expect((await login("Rémy", "9999")).status).toBe("invalid");
    expect(await login("Rémy", "9999")).toEqual({ status: "locked", minutes: 5 });
    expect((await login("Rémy", "1111")).status).toBe("locked");
    await asSuperuser(db);
    await db.query(`update player_pins set locked_until = now() - interval '1 second'`);
    expect(await login("Rémy", "9999")).toEqual({ status: "locked", minutes: 10 });
    await asSuperuser(db);
    await db.query(`update player_pins set locked_until = now() - interval '1 second'`);
    expect((await login("Rémy", "1111")).status).toBe("ok");
    expect((await login("Rémy", "9999")).status).toBe("invalid"); // compteur remis à zéro
    expect((await login("Inconnu", "1111")).status).toBe("invalid");
  });

  it("change son code avec l'ancien", async () => {
    await create("Rémy", "1111");
    await asUser(db, await idOf("Rémy"));
    const change = async (a: string, b: string) => (await db.query<{ r: Result }>(`select change_my_pin($1, $2) r`, [a, b])).rows[0].r.status;
    expect(await change("2222", "3333")).toBe("invalid");
    expect(await change("1111", "3333")).toBe("ok");
    expect((await login("Rémy", "1111")).status).toBe("invalid");
    expect((await login("Rémy", "3333")).status).toBe("ok");
  });

  it("laisse un admin, et lui seul, redonner un code", async () => {
    await create("Chef", "1111", { role: "admin" });
    await create("Agathe", "2222");
    const [chef, agathe] = [await idOf("Chef"), await idOf("Agathe")];
    for (let i = 0; i < 5; i++) await login("Agathe", "9999");
    await asUser(db, agathe);
    await expect(db.query(`select reset_player_pin($1)`, [chef])).rejects.toThrow(/admin_only/);
    await asUser(db, chef);
    const pin = (await db.query<{ p: string }>(`select reset_player_pin($1) p`, [agathe])).rows[0].p;
    expect(pin).toMatch(/^\d{4}$/);
    const logs = await db.query<{ after: unknown }>(`select after from audit_logs where entity = 'player_pins'`);
    expect(logs.rows).toEqual([{ after: { user_id: agathe } }]);
    expect((await login("Agathe", pin)).status).toBe("ok");
  });

  it("montre tous les codes aux admins, et à eux seuls", async () => {
    await create("Chef", "1111", { role: "admin" });
    await create("Agathe", "0042");
    const [chef, agathe] = [await idOf("Chef"), await idOf("Agathe")];
    const codes = async () => {
      await asUser(db, chef);
      const { rows } = await db.query<{ user_id: string; pin: string | null }>(`select * from admin_player_pins()`);
      return Object.fromEntries(rows.map((r) => [r.user_id, r.pin]));
    };
    expect(await codes()).toEqual({ [chef]: "1111", [agathe]: "0042" });

    // Changé par le joueur, puis redonné par un admin
    await asUser(db, agathe);
    await db.query(`select change_my_pin('0042', '3333')`);
    expect((await codes())[agathe]).toBe("3333");
    const pin = (await db.query<{ p: string }>(`select reset_player_pin($1) p`, [agathe])).rows[0].p;
    expect((await codes())[agathe]).toBe(pin);

    // Compte d'avant la migration : un mauvais code ne remplit rien, le bon oui
    await asSuperuser(db);
    await db.query(`update player_pins set pin = null where user_id = $1`, [agathe]);
    await login("Agathe", pin === "9999" ? "8888" : "9999");
    expect((await codes())[agathe]).toBeNull();
    await login("Agathe", pin);
    expect((await codes())[agathe]).toBe(pin);

    await asUser(db, agathe);
    await expect(db.query(`select * from admin_player_pins()`)).rejects.toThrow(/admin_only/);
    await asAnon();
    await expect(db.query(`select * from admin_player_pins()`)).rejects.toThrow(/permission denied/);
  });

  it("ne montre ni les codes ni les fonctions internes", async () => {
    await create("Rémy", "1111");
    const id = await idOf("Rémy");
    await asUser(db, id);
    expect((await db.query(`select * from player_pins`)).rows).toEqual([]);
    await expect(db.query(`select issue_login($1)`, [id])).rejects.toThrow(/permission denied/);
    await expect(db.query(`select verify_pin($1, '1111')`, [id])).rejects.toThrow(/permission denied/);
    await asAnon();
    await expect(db.query(`select issue_login($1)`, [id])).rejects.toThrow(/permission denied/);
    await expect(db.query(`select reset_player_pin($1)`, [id])).rejects.toThrow(/permission denied/);
  });

  it("efface le code avec le compte", async () => {
    await create("Rémy", "1111");
    await asUser(db, await idOf("Rémy"));
    await db.query(`select delete_my_account()`);
    await asSuperuser(db);
    expect((await db.query(`select * from player_pins`)).rows).toEqual([]);
    expect((await login("Rémy", "1111")).status).toBe("invalid");
  });
});

describe("suppression d'un joueur par un admin", () => {
  beforeEach(async () => {
    db = await createDb();
    await create("Chef", "1111", { role: "admin" });
    await create("Agathe", "2222");
    await create("Tom", "3333", { role: "admin" });
  });

  it("efface le joueur, sa liste et les jokers qui la visaient, et garde le reste", async () => {
    const [chef, agathe, tom] = [await idOf("Chef"), await idOf("Agathe"), await idOf("Tom")];
    await db.query(
      `with p as (insert into personalities (display_name, name_normalized, birth_date, sex, created_by) values ('Star', 'star', '1950-01-01', 'M', $1) returning id),
            s as (select id from seasons limit 1)
       insert into selections (season_id, user_id, personality_id, slot) select s.id, u, p.id, 1 from p, s, unnest(array[$1, $2]::uuid[]) u`,
      [agathe, chef],
    );
    await db.query(`update season_participants set validated_by = $1 where user_id = $2`, [agathe, chef]);
    await db.query(
      `insert into jokers (season_id, user_id, type, target_selection_id) select season_id, $1, 'complicite', id from selections where user_id = $2`,
      [chef, agathe],
    );
    await db.query(`insert into hall_of_fame (year, user_id, player_name, rank) values (2026, $1, 'Agathe', 1)`, [agathe]);

    await asUser(db, chef);
    await db.query(`select delete_player($1)`, [agathe]);
    await asSuperuser(db);
    const all = async (sql: string) => (await db.query(sql)).rows;
    expect(await all(`select pseudo from profiles order by pseudo`)).toEqual([{ pseudo: "Chef" }, { pseudo: "Tom" }]);
    expect(await all(`select user_id from selections`)).toEqual([{ user_id: chef }]);
    expect(await all(`select id from jokers`)).toEqual([]);
    expect(await all(`select display_name, created_by from personalities where display_name = 'Star'`)).toEqual([{ display_name: "Star", created_by: null }]);
    expect(await all(`select player_name, user_id from hall_of_fame where year = 2026 and rank = 1`)).toContainEqual({ player_name: "Agathe", user_id: null });
    expect(await all(`select actor_id, before from audit_logs where entity = 'profiles' and action = 'delete'`)).toEqual([
      { actor_id: chef, before: { id: agathe, pseudo: "Agathe" } },
    ]);
    expect((await login("Agathe", "2222")).status).toBe("invalid");

    // Un autre admin aussi, mais pas deux fois
    await asUser(db, chef);
    await db.query(`select delete_player($1)`, [tom]);
    await expect(db.query(`select delete_player($1)`, [tom])).rejects.toThrow(/unknown_player/);
  });

  it("refuse un joueur, un visiteur et son propre compte", async () => {
    const [chef, agathe] = [await idOf("Chef"), await idOf("Agathe")];
    await asUser(db, agathe);
    await expect(db.query(`select delete_player($1)`, [chef])).rejects.toThrow(/admin_only/);
    await asUser(db, chef);
    await expect(db.query(`select delete_player($1)`, [chef])).rejects.toThrow(/own_account/);
    await asAnon();
    await expect(db.query(`select delete_player($1)`, [agathe])).rejects.toThrow(/permission denied/);
    await asSuperuser(db);
    expect((await db.query(`select id from profiles`)).rows).toHaveLength(3);
  });
});

describe("inscription avec le code du bingo", () => {
  it("l'exige après le premier compte, qui devient admin, et ne le garde pas en clair", async () => {
    db = await createDb();
    await create("Chef", "1111");
    await asSuperuser(db);
    await db.query(
      `update seasons set registrations_open = true, access_code_hash = extensions.crypt('MORT-2027', extensions.gen_salt('bf'))`,
    );
    await expect(create("Agathe", "2222", { code: "FAUX" })).rejects.toThrow(/invalid_access_code/);
    await expect(create("Chef", "2222")).rejects.toThrow(/invalid_access_code/);
    await create("Agathe", "2222", { code: "mort-2027" });
    await asSuperuser(db);
    const { rows } = await db.query(`select pseudo, role from profiles order by pseudo`);
    expect(rows).toEqual([
      { pseudo: "Agathe", role: "user" },
      { pseudo: "Chef", role: "admin" },
    ]);
    const leaks = await db.query(`select id from auth.users where raw_user_meta_data ? 'access_code'`);
    expect(leaks.rows).toEqual([]);
  });
});
