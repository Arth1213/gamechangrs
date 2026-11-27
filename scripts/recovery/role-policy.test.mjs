import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createTestDatabase } = require('../../bay-area-u15/apps/worker/test/helpers/learningTestDb');

test('role reads are private while administrator role management still works', async () => {
  const db = await createTestDatabase();
  const user = '00000000-0000-0000-0000-000000000001';
  const other = '00000000-0000-0000-0000-000000000002';
  const admin = '00000000-0000-0000-0000-000000000003';
  const migrate = async name => db.client.query(await fs.readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8'));
  const asUser = async (role, id = '') => {
    await db.client.query('reset role');
    await db.client.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.client.query("select set_config('request.jwt.claim.role', $1, false)", [role]);
    await db.client.query(`set role ${role}`);
  };
  try {
    await db.client.query(`create schema auth;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.role() returns text language sql stable as $$
        select nullif(current_setting('request.jwt.claim.role',true),'') $$;
      grant usage on schema public, auth to anon, authenticated, service_role;
      grant execute on function auth.uid() to anon, authenticated, service_role;`);
    await migrate('20251207004834_f710c299-a358-439d-ae2c-4aa633cba2de.sql');
    await migrate('20251207011557_1c4be5bd-1292-4e0d-be93-3e24689937e5.sql');
    await migrate('20251207030040_d69ed0cd-ce9a-4a7e-9e73-0b4afbc05a60.sql');
    await db.client.query('grant select,insert,update,delete on public.user_roles to anon,authenticated,service_role');
    await db.client.query("insert into auth.users(id,email) values ($1,'one@example.invalid'),($2,'two@example.invalid'),($3,'admin@example.invalid')", [user, other, admin]);
    await db.client.query("insert into public.user_roles(user_id,role) values($1,'admin')", [admin]);
    await asUser('authenticated', user);
    assert.equal((await db.client.query('select count(*)::int n from public.user_roles')).rows[0].n, 4, 'reproduce historical broad read');
    await asUser('service_role');
    await db.client.query('reset role');
    await migrate('20261127190000_restrict_user_role_reads.sql');

    await asUser('authenticated', user);
    assert.deepEqual((await db.client.query('select user_id,role from public.user_roles')).rows, [{user_id:user, role:'user'}]);
    assert.equal((await db.client.query("select public.has_role($1,'admin') allowed", [user])).rows[0].allowed, false);
    assert.equal((await db.client.query("select public.has_role($1,'admin') allowed", [admin])).rows[0].allowed, false, 'ordinary users cannot probe another user through RPC');
    await assert.rejects(db.client.query("insert into public.user_roles(user_id,role) values($1,'admin')", [user]), /row-level security/);
    assert.equal((await db.client.query("update public.user_roles set role='moderator' where user_id=$1", [other])).rowCount, 0);
    assert.equal((await db.client.query('delete from public.user_roles where user_id=$1', [other])).rowCount, 0);
    await asUser('anon');
    assert.equal((await db.client.query('select count(*)::int n from public.user_roles')).rows[0].n, 0);
    await assert.rejects(db.client.query("select public.has_role($1,'admin')", [admin]), /permission denied/);
    await asUser('authenticated', admin);
    assert.equal((await db.client.query('select count(*)::int n from public.user_roles')).rows[0].n, 4);
    assert.equal((await db.client.query("select public.has_role($1,'admin') allowed", [admin])).rows[0].allowed, true);
    assert.equal((await db.client.query("select public.has_role($1,'user') allowed", [other])).rows[0].allowed, true);
    assert.equal((await db.client.query("insert into public.user_roles(user_id,role) values($1,'moderator')", [other])).rowCount, 1);
    assert.equal((await db.client.query("update public.user_roles set role='admin' where user_id=$1 and role='moderator'", [other])).rowCount, 1);
    assert.equal((await db.client.query("delete from public.user_roles where user_id=$1 and role='admin'", [other])).rowCount, 1);
    await asUser('service_role');
    assert.equal((await db.client.query('select count(*)::int n from public.user_roles')).rows[0].n, 4);
    assert.equal((await db.client.query("select public.has_role($1,'admin') allowed", [admin])).rows[0].allowed, true);
  } finally { await db.close(); }
});
