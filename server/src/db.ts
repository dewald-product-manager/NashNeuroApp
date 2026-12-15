import { Client } from 'pg';

export interface Tx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Db {
  /** Commits when `work` resolves, undoes everything when it throws. */
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

/** Postgres through Hyperdrive. Connects only when a request needs the database, and once for that request. */
export function postgres(connectionString: string): Db & { close: () => Promise<void> } {
  let opened: Promise<Client> | null = null;
  // One connection runs one transaction at a time.
  let queue: Promise<unknown> = Promise.resolve();

  const open = () => (opened ??= (async () => {
    const client = new Client({ connectionString });
    // An idle connection that drops must not take the Worker down; the next query reports it.
    client.on('error', () => undefined);
    await client.connect();
    return client;
  })());

  return {
    transaction<T>(work: (tx: Tx) => Promise<T>) {
      const run = async () => {
        const client = await open();
        await client.query('begin');
        try {
          const result = await work({ query: async (sql, params) => (await client.query(sql, params)) as never });
          await client.query('commit');
          return result;
        } catch (error) {
          await client.query('rollback').catch(() => undefined);
          throw error;
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
    async close() {
      await queue;
      if (opened) await opened.then((client) => client.end()).catch(() => undefined);
    },
  };
}

export type Role = 'anon' | 'authenticated' | 'service_role' | 'auth_service' | 'forms_device';

/** Until the transaction ends, every query runs as this role, and the rules in the database see these claims. */
export async function become(tx: Tx, role: Role, claims: Record<string, unknown> = { role }, headers: Record<string, string> = {}) {
  await tx.query(
    `select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true),
            set_config('statement_timeout', '15s', true), set_config('role', $3, true)`,
    [JSON.stringify(claims), JSON.stringify(headers), role],
  );
}
