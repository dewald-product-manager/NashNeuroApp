import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb } from './harness.ts';

test('every migration applies to a fresh database', async () => {
  const t = await TestDb.create();
  const { rows } = await t.sql<{ n: number }>(
    `select count(*)::int as n from pg_tables where schemaname = 'public'`,
  );
  assert.ok(rows[0]!.n >= 25, `expected the full schema, found ${rows[0]!.n} tables`);
  await t.close();
});

test('every public table has row-level security switched on', async () => {
  const t = await TestDb.create();
  const { rows } = await t.sql<{ relname: string }>(
    `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
  );
  assert.deepEqual(rows.map((r) => r.relname), []);
  await t.close();
});

test('anon has no table privileges beyond app settings', async () => {
  const t = await TestDb.create();
  const { rows } = await t.sql<{ table_name: string; privilege_type: string }>(
    `select table_name, privilege_type from information_schema.role_table_grants
     where grantee = 'anon' and table_schema = 'public' order by 1, 2`,
  );
  assert.deepEqual(rows, [{ table_name: 'app_settings', privilege_type: 'SELECT' }]);
  await t.close();
});

test('nobody signed in can delete clinical rows', async () => {
  const t = await TestDb.create();
  const { rows } = await t.sql<{ table_name: string }>(
    `select table_name from information_schema.role_table_grants
     where grantee = 'authenticated' and table_schema = 'public' and privilege_type = 'DELETE'
     order by 1`,
  );
  // Only working rows that hold no record: draft prescription lines and diary blocks.
  assert.deepEqual(rows.map((r) => r.table_name), ['availability_blocks', 'prescription_items']);
  await t.close();
});
