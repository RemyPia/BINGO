import { describe, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, signUp } from "./setup";

const ADMIN = "00000000-0000-0000-0000-0000000000e1";
const JOUEUR = "00000000-0000-0000-0000-0000000000e2";
const AUTRE = "00000000-0000-0000-0000-0000000000e3";
const PHONE = "https://push.example/telephone-joueur";

interface Call {
  url: string;
  body: { items: { endpoint: string; body: string; url: string; title: string }[] };
  headers: Record<string, string>;
}

async function setup() {
  const db = await createDb();
  await signUp(db, ADMIN, { pseudo: "Admin" });
  await signUp(db, JOUEUR, { pseudo: "Joueur" });
  await signUp(db, AUTRE, { pseudo: "Autre" });
  await asSuperuser(db);
  await db.exec(`insert into vault.decrypted_secrets values ('push_secret', 's3cret'), ('push_url', 'https://bingo.test/api/push')`);
  const calls = async () => {
    await asSuperuser(db);
    return (await db.query<Call>(`select url, body, headers from net.calls order by id`)).rows;
  };
  return { db, calls };
}

describe("notifs sur l'écran verrouillé", () => {
  it("envoie un message d'admin aux seuls téléphones abonnés, en un appel", async () => {
    const { db, calls } = await setup();
    await asUser(db, JOUEUR);
    await db.query(`select push_subscribe($1, 'cle', 'auth')`, [PHONE]);
    expect((await db.query(`select * from push_subscriptions`)).rows).toEqual([]); // illisible en direct
    await asUser(db, ADMIN);
    await db.query(`select admin_send_notification('all', 'Plus que 3 jours !')`);
    const [call, ...rest] = await calls();
    expect(rest).toEqual([]);
    expect(call.url).toBe("https://bingo.test/api/push");
    expect(call.headers.Authorization).toBe("Bearer s3cret");
    expect(call.body.items).toEqual([expect.objectContaining({ endpoint: PHONE, body: "Plus que 3 jours !", url: "/accueil", title: "Bingo de la Mort" })]);
  });

  it("ne fait pas sonner les points, et rien ne part sans abonné ni réglages", async () => {
    const { db, calls } = await setup();
    await asSuperuser(db);
    expect((await db.query(`select push_message('points', '{"gain": 3}') m`)).rows[0]).toEqual({ m: null });
    expect((await db.query<{ m: { body: string } }>(`select push_message('list', '{"status": "refused", "reason": "doublon"}') m`)).rows[0].m.body).toBe(
      "Ta liste est refusée : doublon",
    );
    await asUser(db, ADMIN);
    await db.query(`select admin_send_notification('all', 'Personne abonné')`);
    expect(await calls()).toEqual([]);
    await asUser(db, JOUEUR);
    await db.query(`select push_subscribe($1, 'cle', 'auth')`, [PHONE]);
    await asSuperuser(db);
    await db.exec(`delete from vault.decrypted_secrets`);
    await asUser(db, ADMIN);
    await db.query(`select admin_send_notification('player', 'Sans réglages', $1)`, [JOUEUR]);
    expect(await calls()).toEqual([]);
    await asSuperuser(db);
    expect((await db.query(`select 1 from notifications where payload->>'text' = 'Sans réglages'`)).rows).toHaveLength(1);
  });

  it("une panne d'envoi ne bloque pas la notification", async () => {
    const { db } = await setup();
    await asUser(db, JOUEUR);
    await db.query(`select push_subscribe($1, 'cle', 'auth')`, [PHONE]);
    await asSuperuser(db);
    await db.exec(`create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
      returns bigint language plpgsql as $$ begin raise exception 'panne'; end $$`);
    await asUser(db, ADMIN);
    await db.query(`select admin_send_notification('all', 'Malgré la panne')`);
    await asSuperuser(db);
    expect((await db.query(`select 1 from notifications where payload->>'text' = 'Malgré la panne'`)).rows).toHaveLength(3);
  });

  it("change de compte avec le téléphone, se désabonne, et n'oublie qu'avec le bon secret", async () => {
    const { db } = await setup();
    await asUser(db, JOUEUR);
    await db.query(`select push_subscribe($1, 'cle', 'auth')`, [PHONE]);
    await asUser(db, AUTRE);
    await db.query(`select push_subscribe($1, 'cle2', 'auth2')`, [PHONE]);
    await asSuperuser(db);
    expect((await db.query(`select user_id from push_subscriptions`)).rows).toEqual([{ user_id: AUTRE }]);
    await asUser(db, JOUEUR);
    await db.query(`select push_unsubscribe($1)`, [PHONE]); // pas le sien : rien ne bouge
    await asUser(db, null);
    await expect(db.query(`select push_subscribe($1, 'c', 'a')`, [PHONE])).rejects.toThrow();
    await expect(db.query(`select push_forget('faux', array[$1])`, [PHONE])).rejects.toThrow(/forbidden/);
    await asSuperuser(db);
    expect((await db.query(`select 1 from push_subscriptions`)).rows).toHaveLength(1);
    await db.query(`select push_forget('s3cret', array[$1])`, [PHONE]);
    expect((await db.query(`select 1 from push_subscriptions`)).rows).toHaveLength(0);
  });
});
