import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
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
  created_at timestamptz,
  updated_at timestamptz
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
`;

const GRANTS = `
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function auth.uid() to anon, authenticated;
`;

export async function createDb({ demo = false }: { demo?: boolean } = {}) {
  const db = await PGlite.create({ extensions: { pg_trgm, pgcrypto } });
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
  if (!demo) await db.exec(`update public.app_settings set demo_mode = false`);
  return db;
}

export async function signUp(db: PGlite, id: string, meta: Record<string, string>) {
  await asSuperuser(db);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    `${id.slice(0, 4)}@test.fr`,
    JSON.stringify(meta),
  ]);
}

export async function asUser(db: PGlite, id: string | null) {
  await db.exec(`reset role`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id ?? ""]);
  if (id) await db.exec(`set role authenticated`);
}

export async function asSuperuser(db: PGlite) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`);
}
