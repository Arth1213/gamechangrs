import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createTestDatabase } = require('../../bay-area-u15/apps/worker/test/helpers/learningTestDb');

test('contact submission recovery keeps private messages service-role only', async () => {
  const db = await createTestDatabase();
  try {
    await db.client.query(await fs.readFile(new URL('../../supabase/migrations/20251210000000_create_contact_submissions.sql', import.meta.url), 'utf8'));
    await db.client.query("grant usage on schema public to anon,authenticated,service_role; grant select on public.contact_submissions to anon,authenticated; insert into public.contact_submissions(name,email,subject,message) values('Local test','local@example.invalid','Recovery','Synthetic private test')");
    // Prove the historical policy is permissive before exercising the fix.
    await db.client.query('set role anon');
    assert.equal((await db.client.query('select count(*)::int n from public.contact_submissions')).rows[0].n, 1);
    await db.client.query('reset role');
    await db.client.query(await fs.readFile(new URL('../../supabase/migrations/20261127044000_restrict_contact_submissions.sql', import.meta.url), 'utf8'));
    for (const role of ['anon', 'authenticated']) {
      await db.client.query(`set role ${role}`);
      await assert.rejects(db.client.query('select * from public.contact_submissions'), /permission denied/);
      await db.client.query('reset role');
    }
    await db.client.query('set role service_role');
    assert.equal((await db.client.query('select count(*)::int n from public.contact_submissions')).rows[0].n, 1);
    await db.client.query('reset role');
  } finally { await db.close(); }
});
