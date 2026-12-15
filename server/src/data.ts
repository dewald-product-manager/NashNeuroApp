import { become, type Tx } from './db.ts';
import type { Context } from './env.ts';
import { ApiError, json, readJson } from './http.ts';
import { FUNCTIONS, LINKS, TABLES } from './schema.gen.ts';
import { asPerson } from './sessions.ts';

// The app describes a query; this turns it into SQL and runs it as the person who asks.
//
// It is not what protects the data: the rules in the database are (grants and row-level security). What it must
// never do is let a request write SQL. So every name is looked up in a list made from the database itself
// (schema.gen.ts), and every value is a parameter, sent as text and converted by Postgres to the column's type.

const MAX_ROWS = 1000;
const OPERATORS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', ilike: 'ilike' } as const;

type Filter = { column?: unknown; op?: unknown; value?: unknown; columns?: unknown };
export type Plan = {
  table: string; action: string; select: string | null; filters: Filter[]; order: unknown[]; limit: unknown; count: boolean; values: unknown;
};

const bad = (what: string) => new ApiError(400, 'bad_query', `This request could not be read: ${what}.`);

class Sql {
  readonly params: string[] = [];

  value(v: unknown, type: string): string {
    if (v === null) return 'null';
    let asText: string;
    if (type === 'jsonb' || type === 'json') asText = JSON.stringify(v);
    else if (typeof v === 'string') asText = v;
    else if (typeof v === 'number' || typeof v === 'boolean') asText = String(v);
    else throw bad('a value');
    this.params.push(asText);
    return `($${this.params.length}::text)::${type}`;
  }

  json(v: unknown): string {
    this.params.push(JSON.stringify(v));
    return `($${this.params.length}::text)::json`;
  }
}

const known = (table: string) => Object.hasOwn(TABLES, table);

function columnType(table: string, column: unknown): string {
  const columns = known(table) ? TABLES[table]! : {};
  if (typeof column !== 'string' || !Object.hasOwn(columns, column)) throw bad(`${table}.${String(column).slice(0, 40)}`);
  return columns[column]!;
}

/** Splits "a, b(c, d), e" on its outer commas. */
function outer(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let part = '';
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(part.trim());
      part = '';
    } else part += ch;
  }
  return [...out, part.trim()].filter(Boolean);
}

/** The columns of one table, and the rows of the tables it is linked to: "id, patients(surname)". */
function select(table: string, list: string, alias: string, depth = 0): { sql: string; required: string[] } {
  const parts: string[] = [];
  const required: string[] = [];
  for (const item of outer(list)) {
    const embed = /^([a-z_]+)(!inner)?\((.*)\)$/s.exec(item);
    if (!embed) {
      if (item !== '*') columnType(table, item);
      parts.push(item === '*' ? `${alias}.*` : `${alias}."${item}"`);
      continue;
    }
    const [, other = '', inner, columns = ''] = embed;
    const up = LINKS.find((l) => l.from === table && l.to === other);
    const down = LINKS.find((l) => l.from === other && l.to === table);
    const link = up ?? down;
    if (!known(other) || !link || depth > 1) throw bad(`${table} and ${other}`);
    const below = `${alias}_${parts.length}`;
    const nested = select(other, columns, below, depth + 1);
    const on = up
      ? `${below}."${link.toColumn}" = ${alias}."${link.column}"`
      : `${below}."${link.column}" = ${alias}."${link.toColumn}"`;
    const rows = `select ${nested.sql} from public."${other}" ${below} where ${[on, ...nested.required].join(' and ')}`;
    parts.push(up
      ? `(select to_json(x) from (${rows} limit 1) x) as "${other}"`
      : `(select coalesce(json_agg(x), '[]') from (${rows} limit ${MAX_ROWS}) x) as "${other}"`);
    if (inner) required.push(`exists (${rows})`);
  }
  if (!parts.length) throw bad('no columns');
  return { sql: parts.join(', '), required };
}

function condition(sql: Sql, table: string, alias: string, f: Filter): string {
  const { op, value } = f;
  if (op === 'search') {
    // The same pattern in any of several columns.
    if (!Array.isArray(f.columns) || !f.columns.length || f.columns.length > 5) throw bad('a search');
    return `(${f.columns.map((column) => condition(sql, table, alias, { column, op: 'ilike', value })).join(' or ')})`;
  }
  const dot = typeof f.column === 'string' ? f.column.indexOf('.') : -1;
  if (dot > 0) {
    // "form_templates.slug": a column of the row this one points to.
    const other = (f.column as string).slice(0, dot);
    const link = LINKS.find((l) => l.from === table && l.to === other);
    if (!link) throw bad((f.column as string).slice(0, 60));
    const below = `${alias}_f`;
    const inner = condition(sql, other, below, { ...f, column: (f.column as string).slice(dot + 1) });
    return `exists (select 1 from public."${other}" ${below} where ${below}."${link.toColumn}" = ${alias}."${link.column}" and ${inner})`;
  }
  const type = columnType(table, f.column);
  const column = `${alias}."${f.column as string}"`;
  if (op === 'is_null') return `${column} is null`;
  if (op === 'not_null') return `${column} is not null`;
  if (op === 'in') {
    if (!Array.isArray(value) || value.length > MAX_ROWS) throw bad('a list');
    return value.length ? `${column} in (${value.map((v) => sql.value(v, type)).join(', ')})` : 'false';
  }
  if (typeof op !== 'string' || !Object.hasOwn(OPERATORS, op) || value === null || value === undefined) throw bad('a filter');
  return `${column} ${OPERATORS[op as keyof typeof OPERATORS]} ${sql.value(value, type)}`;
}

function rowsToWrite(table: string, values: unknown): { columns: string[]; rows: Record<string, unknown>[] } {
  const rows = (Array.isArray(values) ? values : [values]) as Record<string, unknown>[];
  if (!rows.length || rows.length > 100 || rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) throw bad('nothing to save');
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  if (!columns.length) throw bad('nothing to save');
  for (const c of columns) columnType(table, c);
  // A column that one row leaves out would be saved as empty instead of getting its default.
  if (rows.some((r) => Object.keys(r).length !== columns.length)) throw bad('rows that differ');
  return { columns, rows };
}

export function build(plan: Plan): { text: string; params: string[] } {
  const { table, action } = plan;
  if (!known(table)) throw bad('which table');
  const sql = new Sql();
  const where = plan.filters.map((f) => condition(sql, table, 't', f ?? {}));
  const names = (columns: string[], alias = '') => columns.map((c) => `${alias}"${c}"`).join(', ');

  if (action === 'select') {
    const picked = select(table, plan.select ?? '*', 't');
    const all = [...where, ...picked.required];
    const from = `from public."${table}" t${all.length ? ` where ${all.join(' and ')}` : ''}`;
    if (plan.count) return { text: `select count(*)::text as data ${from}`, params: sql.params };
    const order = plan.order.map((o) => {
      const { column, ascending } = (o ?? {}) as { column?: unknown; ascending?: unknown };
      columnType(table, column);
      return `t."${column as string}" ${ascending === false ? 'desc nulls first' : 'asc nulls last'}`;
    });
    const limit = Number.isInteger(plan.limit) && (plan.limit as number) > 0 ? Math.min(plan.limit as number, MAX_ROWS) : MAX_ROWS;
    const rows = `select ${picked.sql} ${from}${order.length ? ` order by ${order.join(', ')}` : ''} limit ${limit}`;
    return { text: `select coalesce(json_agg(r), '[]')::text as data from (${rows}) r`, params: sql.params };
  }

  let write: string;
  if (action === 'insert') {
    const { columns, rows } = rowsToWrite(table, plan.values);
    write = `insert into public."${table}" as t (${names(columns)})
      select ${names(columns)} from json_populate_recordset(null::public."${table}", ${sql.json(rows)})`;
  } else if (action === 'update' || action === 'delete') {
    // Never every row at once, whatever the rules would allow.
    if (!where.length) throw bad('which rows');
    if (action === 'delete') write = `delete from public."${table}" t where ${where.join(' and ')}`;
    else {
      const { columns, rows } = rowsToWrite(table, plan.values);
      write = `update public."${table}" t set ${columns.map((c) => `"${c}" = v."${c}"`).join(', ')}
        from json_populate_record(null::public."${table}", ${sql.json(rows[0])}) v where ${where.join(' and ')}`;
    }
  } else throw bad('what to do');

  // Without "returning", nothing has to be readable: a patient may send what only staff can see.
  if (plan.select === null) return { text: write, params: sql.params };
  const back = outer(plan.select);
  if (!back.length) throw bad('no columns');
  for (const c of back) columnType(table, c);
  return {
    text: `with w as (${write} returning ${names(back, 't.')}) select coalesce(json_agg(w), '[]')::text as data from w`,
    params: sql.params,
  };
}

export function planOf(body: Record<string, unknown>): Plan {
  const list = (v: unknown): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > 30) throw bad('a list');
    return v;
  };
  if (body.select !== undefined && body.select !== null && (typeof body.select !== 'string' || body.select.length > 4000)) throw bad('which columns');
  return {
    table: String(body.table), action: String(body.action), select: (body.select as string | undefined) ?? null,
    filters: list(body.filters) as Filter[], order: list(body.order), limit: body.limit, count: body.count === true, values: body.values,
  };
}

/** What the database refused, in a form the app can show. Its own sentences pass; details and hints never do. */
export function explain(error: unknown): never {
  const { code, message } = error as { code?: string; message?: string };
  if (error instanceof ApiError || typeof code !== 'string') throw error;
  if (code === '42501') {
    // Our own functions raise sentences for people with this code too. Postgres's own name tables.
    const own = message && !/^(permission denied|must |new row violates|query would be affected)/i.test(message);
    throw new ApiError(403, code, own ? message : 'permission denied');
  }
  if (code === '57014') throw new ApiError(503, code, 'This took too long. Please try again.');
  // Bad values quote what was typed; the app says "something in this form is not right" for these.
  if (code.startsWith('22')) throw new ApiError(400, code, 'invalid input');
  // Broken rules, and the sentences our own functions raise for people.
  if (/^(23...|28000|P0001|P0002)$/.test(code)) throw new ApiError(400, code, message ?? '');
  throw error;
}

async function run(ctx: Context, req: Request, open: boolean, query: { text: string; params: string[] }): Promise<unknown> {
  const work = async (tx: Tx) => (await tx.query<{ data: string | null }>(query.text, query.params)).rows[0]?.data ?? null;
  const found = await (open && !req.headers.has('authorization')
    ? ctx.db.transaction(async (tx) => {
        await become(tx, 'anon');
        return work(tx);
      })
    : asPerson(ctx, req, work)
  ).catch(explain);
  return found === null ? null : JSON.parse(found);
}

export async function data(ctx: Context, req: Request): Promise<Response> {
  const plan = planOf(await readJson(req, 1_000_000));
  const query = build(plan);
  const found = await run(ctx, req, false, query);
  return json(200, plan.count && plan.action === 'select' ? { data: null, count: found } : { data: found });
}

/** Functions anyone may call without an account. */
const OPEN = new Set(['verify_document']);

export async function rpc(ctx: Context, req: Request, name: string): Promise<Response> {
  const fn = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name]! : null;
  if (!fn) throw new ApiError(404, 'not_found', 'Not found.');
  const args = await readJson(req, 1_000_000);
  const sql = new Sql();
  const passed = Object.entries(args).map(([key, value]) => {
    if (!Object.hasOwn(fn.args, key)) throw bad(`${name}(${key.slice(0, 40)})`);
    return `"${key}" => ${sql.value(value, fn.args[key]!)}`;
  });
  const call = `public."${name}"(${passed.join(', ')})`;
  const query = fn.returns === 'rows'
    ? `select coalesce(json_agg(r), '[]')::text as data from (select * from ${call} limit ${MAX_ROWS}) r`
    : fn.returns === 'nothing' ? `select null::text as data, ${call}` : `select to_json(${call})::text as data`;
  return json(200, { data: await run(ctx, req, OPEN.has(name), { text: query, params: sql.params }) });
}
