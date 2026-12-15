// The app's queries are plain text, so TypeScript can't tell when a column or a function is misspelt.
// This reads every query in src/ and checks the names against the real migrations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestDb } from './harness.ts';

const SRC = join(import.meta.dirname, '..', '..', 'src');
const SIGNATURE_COLUMNS = readFileSync(join(SRC, 'lib/clinicalHtml.ts'), 'utf8').match(/SIGNATURE_COLUMNS = '([^']+)'/)![1]!;

/** Splits "a, b(c, d), e" on its outer commas. */
function columns(select: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let part = '';
  for (const ch of select) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(part.trim()); part = ''; } else part += ch;
  }
  return [...out, part.trim()].filter(Boolean);
}

test('every table, column, filter and function the app uses exists in the database', async () => {
  const t = await TestDb.create();
  const schema = new Map<string, Set<string>>();
  for (const { table_name, column_name } of (await t.sql<{ table_name: string; column_name: string }>(
    `select table_name, column_name from information_schema.columns where table_schema = 'public'`)).rows) {
    schema.set(table_name, (schema.get(table_name) ?? new Set()).add(column_name));
  }
  const links = new Set((await t.sql<{ pair: string }>(
    `select conrelid::regclass::text || '>' || confrelid::regclass::text as pair from pg_constraint where contype = 'f'`)).rows
    .map((r) => r.pair.replaceAll('public.', '')));
  const functions = new Map((await t.sql<{ proname: string; args: string[] | null }>(
    `select p.proname, array_agg(distinct a) filter (where a is not null) as args
     from pg_proc p left join lateral unnest(p.proargnames) a on true
     where p.pronamespace = 'public'::regnamespace group by 1`)).rows.map((r) => [r.proname, new Set(r.args ?? [])]));
  await t.close();

  const problems: string[] = [];
  let checked = 0;
  const checkSelect = (file: string, table: string, select: string) => {
    for (const item of columns(select)) {
      if (item === '*') continue;
      const embed = item.match(/^(?:\w+:)?(\w+)(?:!\w+)*\((.*)\)$/s);
      if (embed) {
        const other = embed[1]!;
        if (!links.has(`${table}>${other}`) && !links.has(`${other}>${table}`)) problems.push(`${file}: ${table} has no link to ${other}`);
        else checkSelect(file, other, embed[2]!);
      } else {
        checked++;
        const name = item.replace(/^\w+:/, '').split(/::|->/)[0]!;
        if (!schema.get(table)?.has(name)) problems.push(`${file}: ${table}.${name}`);
      }
    }
  };

  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  for (const file of files) {
    const code = readFileSync(join(SRC, file), 'utf8').replaceAll('${SIGNATURE_COLUMNS}', SIGNATURE_COLUMNS);
    for (const part of code.split(/supabase\s*\.from\(/).slice(1)) {
      const table = part.match(/^'(\w+)'/)?.[1];
      if (!table) continue;
      if (!schema.has(table)) { problems.push(`${file}: no table ${table}`); continue; }
      // Up to the end of this statement, or the next query.
      const chain = part.split(/;\s*\n|supabase\b/)[0]!;
      for (const m of chain.matchAll(/\.select\(\s*(['`])([\s\S]*?)\1/g)) checkSelect(file, table, m[2]!);
      for (const m of chain.matchAll(/\.(?:eq|neq|in|is|not|gt|gte|lt|lte|ilike|order)\(\s*'([\w.]+)'/g)) {
        checked++;
        if (!m[1]!.includes('.') && !schema.get(table)!.has(m[1]!)) problems.push(`${file}: filter on ${table}.${m[1]}`);
      }
    }
    for (const m of code.matchAll(/\.rpc\(\s*'(\w+)'(?:\s*,\s*\{([\s\S]*?)\}\s*\))?/g)) {
      checked++;
      const args = functions.get(m[1]!);
      if (!args) { problems.push(`${file}: no function ${m[1]}`); continue; }
      for (const a of (m[2] ?? '').matchAll(/(?:^|[{,\s])(p_\w+)\s*:/g)) if (!args.has(a[1]!)) problems.push(`${file}: ${m[1]}(${a[1]})`);
    }
  }
  assert.deepEqual(problems, []);
  assert.ok(checked > 200, `only ${checked} names were checked`);
});
