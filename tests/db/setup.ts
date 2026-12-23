import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { fuzzystrmatch } from "@electric-sql/pglite/contrib/fuzzystrmatch";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Reproduit le minimum de Supabase (schéma auth, rôles) pour tester les migrations
// sans Docker. Les tests passent ensuite d'un utilisateur à l'autre avec asUser().
const SUPABASE_STUB = `
create schema if not exists auth;
create schema if not exists extensions;
create table auth.users (
  id uuid primary key,
  instance_id uuid,
  aud text,
  role text,
  email text,
  raw_user_meta_data jsonb,
  raw_app_meta_data jsonb,
  is_anonymous boolean default false,
  encrypted_password text,
  email_confirmed_at timestamptz,
  confirmation_token text,
  recovery_token text,
  email_change text,
  email_change_token_new text,
  created_at timestamptz,
  updated_at timestamptz
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  identity_data jsonb not null,
  provider text not null,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  unique (provider_id, provider)
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
do $$ begin
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
-- Coffre (Vault) et pg_net de Supabase : les appels à la route d'envoi des notifs sont notés dans net.calls
create schema if not exists vault;
create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
create schema if not exists net;
create table net.calls (id serial primary key, url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
returns bigint language sql as $$ insert into net.calls (url, body, headers) values (url, body, headers) returning id::bigint $$;
`;

const GRANTS = `
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function auth.uid() to anon, authenticated;
`;

/** Code du bingo de la saison 2027 dans les tests (inscriptions ouvertes). */
export const TEST_CODE = "TEST";

export async function createDb() {
  const db = await PGlite.create({ extensions: { fuzzystrmatch, pg_trgm, pgcrypto } });
  await db.exec(SUPABASE_STUB);
  const dir = join(process.cwd(), "supabase", "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(join(dir, file), "utf8"));
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`);
    }
  }
  await db.exec(GRANTS);
  await db.query(
    `update public.seasons set registrations_open = true, access_code_hash = extensions.crypt($1, extensions.gen_salt('bf')) where year = 2027`,
    [TEST_CODE],
  );
  return db;
}

/** Inscription avec le code du bingo de test ; role: "admin" nomme le joueur admin juste après. */
export async function signUp(db: PGlite, id: string, { role, ...meta }: Record<string, string>) {
  await asSuperuser(db);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    `${id.slice(0, 4)}@test.fr`,
    JSON.stringify({ access_code: TEST_CODE, ...meta }),
  ]);
  // Le garde-fou des rôles ne laisse qu'un admin connecté nommer un admin : on le contourne ici.
  if (role === "admin") {
    await db.exec(`set session_replication_role = replica`);
    await db.query(`update public.profiles set role = 'admin' where id = $1`, [id]);
    await db.exec(`set session_replication_role = origin`);
  }
}

export async function asUser(db: PGlite, id: string | null) {
  await db.exec(`reset role`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id ?? ""]);
  if (id) await db.exec(`set role authenticated`);
}

export async function asSuperuser(db: PGlite) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`);
}
