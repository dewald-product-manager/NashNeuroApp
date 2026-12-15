// Writes server/src/schema.gen.ts: the tables, columns, links and functions the app may name in a request.
// It is made from the migrations themselves. Run `npm run db:schema` after changing them; a test checks it is current.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = join(import.meta.dirname, '..', '..');

export async function schemaText() {
  const db = await PGlite.create();
  const folder = join(root, 'db', 'migrations');
  for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(join(folder, file), 'utf8'));
  // With an empty search path, names that are not Postgres's own come with their schema in front.
  await db.exec(`set search_path = ''`);
  const all = async (sql: string) => (await db.query<any>(sql)).rows;

  const tables: Record<string, Record<string, string>> = {};
  for (const r of await all(`
    select c.relname as t, a.attname as c, format_type(a.atttypid, null) as type
    from pg_catalog.pg_class c join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (has_any_column_privilege('authenticated', c.oid, 'select, insert, update') or has_table_privilege('authenticated', c.oid, 'delete'))
    order by c.relname, a.attnum`)) (tables[r.t] ??= {})[r.c] = r.type;

  const links = (await all(`
    select c.conrelid::regclass::text as f, c.confrelid::regclass::text as t, a.attname as c, b.attname as tc
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_catalog.pg_attribute b on b.attrelid = c.confrelid and b.attnum = c.confkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1
      and c.connamespace = 'public'::regnamespace and c.confrelid::regclass::text like 'public.%'
    order by 1, 3`))
    .map((r) => ({ from: r.f.replace('public.', ''), column: r.c, to: r.t.replace('public.', ''), toColumn: r.tc }))
    .filter((l) => l.from in tables && l.to in tables);

  const functions: Record<string, { args: Record<string, string>; returns: string }> = {};
  for (const r of await all(`
    select p.proname as name, p.prorettype::regtype::text as returns, p.proretset as many, p.oid::regprocedure::text as signature,
      (select coalesce(json_agg(json_build_array(p.proargnames[i], format_type(p.proargtypes[i - 1], null)) order by i), '[]')
       from generate_series(1, p.pronargs) i) as args
    from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'pg_catalog.trigger'::regtype
      and has_function_privilege('authenticated', p.oid, 'execute')
    order by p.proname`)) {
    if (functions[r.name]) throw new Error(`Two functions called ${r.name}: the server could not tell them apart`);
    functions[r.name] = { args: Object.fromEntries(r.args), returns: r.many ? 'rows' : r.returns === 'void' ? 'nothing' : 'value' };
  }
  await db.close();

  return `// Made by server/scripts/schema.ts from db/migrations. Do not edit: run \`npm run db:schema\`.

/** Tables a signed-in person has any right to, with the type of each column. Which rows: the database decides. */
export const TABLES: Record<string, Record<string, string>> = ${JSON.stringify(tables, null, 2)};

/** Columns that point to a row of another table. */
export const LINKS: { from: string; column: string; to: string; toColumn: string }[] = ${JSON.stringify(links, null, 2)};

/** Functions a signed-in person may call. */
export const FUNCTIONS: Record<string, { args: Record<string, string>; returns: 'rows' | 'value' | 'nothing' }> = ${JSON.stringify(functions, null, 2)};
`;
}

if (import.meta.main) {
  writeFileSync(join(root, 'server', 'src', 'schema.gen.ts'), await schemaText());
  console.log('server/src/schema.gen.ts is up to date');
}
