import { env } from './env';
import { secureStorage } from './secureStorage';

/**
 * The only way the app talks to the practice's server (server/ in this repository).
 *
 * What a signed-in person may read or change is decided there, by the rules in the
 * database, never by this app: anything the app hides from a patient must also be
 * refused by the server.
 *
 * Nothing here throws. Every answer has an `error`, which is null when it worked.
 */
export type BackendError = { code: string; message: string };
type Failed = { error: BackendError | null };

export type Session = {
  access_token: string;
  user: { id: string; email: string };
  /** aal2: a code from the authenticator app was typed on this device. */
  aal: 'aal1' | 'aal2';
  amr: { method: string; timestamp: number }[];
  /** The person's authenticator app, once it works. */
  factor_id: string | null;
  /** An emailed code was accepted, and a new password has to be chosen now. */
  recovery: boolean;
};

/**
 * This device is locked to a few forms, for patients to fill in. The token stands for the device, not for a person:
 * the server gives it the questions and takes answers, and refuses everything else.
 */
export type FormsDevice = { token: string; name: string };
export type FormToSend = {
  template_id: string;
  /** The same for every try at sending the same answers, so the server keeps them once. */
  attempt: string;
  first_names: string; surname: string; birth_date: string; answers: Record<string, unknown>; signed_name: string | null;
};

const STORAGE_KEY = 'nns.session';
const NO_CONNECTION: BackendError = { code: 'no_connection', message: 'network request failed' };
const TOO_SLOW: BackendError = { code: 'too_slow', message: 'network request timed out' };
/** The server may have saved it: "try again" could do it twice. */
const NO_ANSWER: BackendError = {
  code: 'no_answer', message: 'No answer came back, so this may or may not have been saved. Check your internet connection, then look before you do it again.',
};
const unanswered = (error: BackendError | null) => error === NO_CONNECTION || error === TOO_SLOW;
/** Doing these twice changes nothing. */
const REPEATABLE = ['available_slots', 'log_patient_view', 'mark_thread_read', 'dismiss_reminder', 'update_my_details'];

// ------------------------------------------------------------------ session

let session: Session | null = null;
/** Never together with a session: whoever is signed in is gone before patients get the device. */
let formsDevice: FormsDevice | null = null;
let restoring: Promise<void> | null = null;
/** A code from the authenticator app replaces the token; other requests wait for that before they judge a refusal. */
let replacing: Promise<unknown> | null = null;
const listeners = new Set<(next: Session | null, device: FormsDevice | null) => void>();

/** Reads what is kept on the device, once: the session, or that it is locked to forms. */
const restored = () =>
  (restoring ??= secureStorage.getItem(STORAGE_KEY).then(
    (text) => {
      const kept = text ? (JSON.parse(text) as Session | { forms_mode: FormsDevice }) : null;
      if (session || formsDevice || !kept) return;
      if ('forms_mode' in kept) formsDevice = kept.forms_mode;
      else session = kept;
    },
  ).catch(() => undefined)); // Unreadable: signed out.

/** Saving takes several steps, so one waits for the other: a late save must never bring back who signed out. */
let saving: Promise<void> = Promise.resolve();

async function keep(next: Session | null, device: FormsDevice | null) {
  session = next;
  formsDevice = device;
  listeners.forEach((tell) => tell(next, device));
  const kept = device ? { forms_mode: device } : next;
  saving = saving
    .then(() => (kept ? secureStorage.setItem(STORAGE_KEY, JSON.stringify(kept)) : secureStorage.removeItem(STORAGE_KEY)))
    // Not saved: the person stays signed in until the app closes.
    .catch(() => undefined);
  await saving;
}
const setSession = (next: Session | null) => keep(next, null);

// ----------------------------------------------------------------- requests

type Answer = { body: any; error: BackendError | null };
type Options = {
  method?: 'GET' | 'POST'; body?: unknown; bytes?: ArrayBuffer; mimeType?: string; seconds?: number;
  /** This request is the one that replaces the token, so it must not wait for itself. */
  replaces?: boolean;
};

async function once(path: string, token: string | null, o: Options): Promise<Answer> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), (o.seconds ?? 30) * 1000);
  try {
    const answer = await fetch(`${env.apiUrl}/api/${path}`, {
      method: o.method ?? 'POST',
      headers: {
        ...(o.method === 'GET' ? {} : { 'Content-Type': o.mimeType ?? 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: o.method === 'GET' ? undefined : (o.bytes ?? JSON.stringify(o.body ?? {})),
      signal: stop.signal,
    });
    const body = await answer.json().catch(() => null);
    if (answer.ok && body) return { body, error: null };
    // `body` goes along: a refusal can carry more than words.
    return { body, error: body?.error ?? { code: 'server_error', message: 'Something went wrong. Please try again.' } };
  } catch {
    return { body: null, error: stop.signal.aborted ? TOO_SLOW : NO_CONNECTION };
  } finally {
    clearTimeout(timer);
  }
}

async function ask(path: string, options: Options = {}): Promise<Answer> {
  await restored();
  const asked = session;
  const answer = await once(path, asked?.access_token ?? null, options);
  if (answer.error?.code !== 'session_expired') return answer;
  if (!options.replaces) await replacing;
  if (session && session.access_token !== asked?.access_token) {
    // The token was replaced while this request was on its way. Never again as someone else who signed in since.
    return session.user.id === asked?.user.id ? once(path, session.access_token, options) : answer;
  }
  if (session) await setSession(null);
  return answer;
}

/** For screens before sign-in, where an old token has no business. */
const askAsNobody = (path: string, body: unknown) => once(path, null, { body });

// ------------------------------------------------------------------ queries

type Filter = { op: string; column?: string; columns?: string[]; value?: unknown };
type QueryAnswer = { data: any; error: BackendError | null; count: number | null };

/** Describes a query. It runs when it is awaited. */
class Query implements PromiseLike<QueryAnswer> {
  private action = 'select';
  private columns: string | null = null;
  private values: unknown;
  private filters: Filter[] = [];
  private sorting: { column: string; ascending: boolean }[] = [];
  private most: number | undefined;
  private counting = false;
  private rows: 'all' | 'one' | 'one or none' = 'all';

  private readonly table: string;
  constructor(table: string) {
    this.table = table;
  }

  /** The columns wanted, with those of linked tables: "id, patients(surname)". After a change: what to read back. */
  select(columns = '*') {
    this.columns = columns;
    return this;
  }
  /** Only how many rows there are. */
  count() {
    this.counting = true;
    return this;
  }
  insert(values: object | object[]) {
    return this.change('insert', values);
  }
  update(values: object) {
    return this.change('update', values);
  }
  delete() {
    return this.change('delete');
  }
  private change(action: string, values?: unknown) {
    this.action = action;
    this.values = values;
    return this;
  }

  eq(column: string, value: unknown) { return this.filter({ op: 'eq', column, value }); }
  neq(column: string, value: unknown) { return this.filter({ op: 'neq', column, value }); }
  gte(column: string, value: unknown) { return this.filter({ op: 'gte', column, value }); }
  lt(column: string, value: unknown) { return this.filter({ op: 'lt', column, value }); }
  in(column: string, value: unknown[]) { return this.filter({ op: 'in', column, value }); }
  isNull(column: string) { return this.filter({ op: 'is_null', column }); }
  notNull(column: string) { return this.filter({ op: 'not_null', column }); }
  /** Like SQL's ilike: % stands for anything. */
  ilike(column: string, value: string) { return this.filter({ op: 'ilike', column, value }); }
  /** The same pattern in any of these columns. */
  search(columns: string[], value: string) { return this.filter({ op: 'search', columns, value }); }
  private filter(f: Filter) {
    this.filters.push(f);
    return this;
  }

  order(column: string, { ascending = true } = {}) {
    this.sorting.push({ column, ascending });
    return this;
  }
  limit(rows: number) {
    this.most = rows;
    return this;
  }
  /** One row, and an error when there is none. */
  single() {
    this.rows = 'one';
    return this;
  }
  maybeSingle() {
    this.rows = 'one or none';
    return this;
  }

  private async run(): Promise<QueryAnswer> {
    const { body, error } = await ask('data', {
      body: {
        table: this.table, action: this.action, select: this.columns, filters: this.filters,
        order: this.sorting, limit: this.most, count: this.counting, values: this.values,
      },
    });
    if (error) return { data: null, error: this.action === 'insert' && unanswered(error) ? NO_ANSWER : error, count: null };
    if (this.counting) return { data: null, error: null, count: body.count };
    if (this.rows === 'all') return { data: body.data, error: null, count: null };
    const found = (body.data ?? []) as unknown[];
    if (found.length === 1 || (found.length === 0 && this.rows === 'one or none')) return { data: found[0] ?? null, error: null, count: null };
    return { data: null, count: null, error: { code: 'not_one_row', message: 'This could not be found, or you may not see it.' } };
  }

  then<A = QueryAnswer, B = never>(
    done?: ((value: QueryAnswer) => A | PromiseLike<A>) | null,
    failed?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(done, failed);
  }
}

// ------------------------------------------------------------------ sign-in

/** Proves that the code from an email is typed on the device that asked for it. Kept only while the app is open. */
let asker: string | null = null;

const auth = {
  /** The session kept on this device. */
  async getSession(): Promise<Session | null> {
    await restored();
    return session;
  },

  /** Called after every change: signed in, signed out, locked to forms, authenticator code accepted, new password saved. */
  onChange(tell: (next: Session | null, device: FormsDevice | null) => void): () => void {
    listeners.add(tell);
    return () => listeners.delete(tell);
  },

  /** Asks the server whether the session still stands. Without a connection nothing changes. */
  async refresh(): Promise<Failed> {
    const { body, error } = await ask('auth/session', { method: 'GET' });
    if (!error && session?.access_token === body.session.access_token) await setSession(body.session);
    return { error };
  },

  async signUp(email: string, password: string, fullName: string): Promise<Failed> {
    const { body, error } = await askAsNobody('auth/sign-up', { email, password, full_name: fullName });
    if (!error) asker = body.asker;
    return { error };
  },

  async signIn(email: string, password: string): Promise<Failed> {
    const { body, error } = await askAsNobody('auth/sign-in', { email, password });
    if (error?.code === 'email_not_confirmed') asker = body.error.asker;
    if (!error) await setSession(body.session);
    return { error };
  },

  async forgotPassword(email: string): Promise<Failed> {
    const { body, error } = await askAsNobody('auth/recover', { email });
    if (!error) asker = body.asker;
    return { error };
  },

  /** A new code for what was asked last. */
  async sendCodeAgain(email: string): Promise<Failed> {
    const { error } = await askAsNobody('auth/resend', { email, asker });
    return { error };
  },

  /** The code from the email. It signs the person in. */
  async typeCode(code: string): Promise<Failed> {
    const { body, error } = await askAsNobody('auth/verify', { asker, code });
    if (error) return { error };
    asker = null;
    await setSession(body.session);
    return { error: null };
  },

  /** After "forgot your password". The server signs every other device out. */
  async choosePassword(password: string): Promise<Failed> {
    const { error } = await ask('auth/password', { body: { password } });
    if (!error && session) await setSession({ ...session, recovery: false });
    return { error };
  },

  /** Starts setting up an authenticator app. */
  async newAuthenticator(): Promise<{ data: { id: string; secret: string; uri: string } | null; error: BackendError | null }> {
    const { body, error } = await ask('auth/second-step/new');
    return { data: error ? null : body, error };
  },

  /** A code from the authenticator app. */
  async secondStep(factorId: string, code: string): Promise<Failed> {
    await restored();
    const before = session?.access_token;
    const work = ask('auth/second-step', { body: { factor_id: factorId, code }, replaces: true }).then(async ({ body, error }): Promise<Failed> => {
      if (error) return { error };
      if (session?.access_token === before) {
        await setSession(body.session);
        return { error: null };
      }
      // Signed out while the code was being checked: it must not sign this device in again.
      void once('auth/sign-out', body.session.access_token, { body: {} });
      return { error: { code: 'session_expired', message: 'You are signed out. Sign in again.' } };
    });
    replacing = work;
    const result = await work;
    if (replacing === work) replacing = null;
    return result;
  },

  /** This device only. It works without a connection: the session is removed here before the server is told. */
  async signOut(): Promise<void> {
    await restored();
    if (formsDevice) return;
    const token = session?.access_token;
    asker = null;
    await setSession(null);
    if (token) void once('auth/sign-out', token, { body: {} });
  },
};

// --------------------------------------------------------------- forms mode

const asDevice = (path: string, body: unknown = {}) => once(`forms-mode/${path}`, formsDevice?.token ?? null, { body });

const formsMode = {
  /** Set while this device is locked to forms. */
  async device(): Promise<FormsDevice | null> {
    await restored();
    return formsDevice;
  },

  /**
   * Locks this device to some forms. The server ends the staff session in the same step, so nothing on the device
   * can reach a patient file any more, whatever the app shows.
   */
  async lock(password: string, name: string, forms: string[]): Promise<Failed> {
    const work = ask('forms-mode/lock', { body: { password, name, forms }, replaces: true }).then(async ({ body, error }): Promise<Failed> => {
      if (!error) await keep(null, body.forms_mode);
      return { error };
    });
    // Other requests on their way are refused from now on: they wait, and then find nobody signed in.
    replacing = work;
    const result = await work;
    if (replacing === work) replacing = null;
    // It may have been locked all the same. Then nobody is signed in any more, and the app must show that now.
    if (unanswered(result.error)) await auth.refresh();
    return result;
  },

  /** Gives the whole app back, to anyone who works at the practice. */
  async unlock(email: string, password: string, code: string): Promise<Failed> {
    const { body, error } = await asDevice('unlock', { email, password, code });
    if (!error) await setSession(body.session);
    return { error };
  },

  async forms(): Promise<{ data: any[] | null; error: BackendError | null }> {
    const { body, error } = await asDevice('list');
    return { data: error ? null : body.forms, error };
  },

  async send(form: FormToSend): Promise<{ reference: string | null; error: BackendError | null }> {
    const { body, error } = await asDevice('send', form);
    return { reference: error ? null : body.reference, error };
  },
};

// -------------------------------------------------------------------- files

const files = {
  /** Waits as long as a weak mobile connection needs. */
  async upload(path: string, bytes: ArrayBuffer, mimeType: string): Promise<Failed> {
    const { error } = await ask(`files/${path}`, { bytes, mimeType, seconds: 60 + Math.ceil(bytes.byteLength / 25_000) });
    return { error };
  },
  /** Where a file can be fetched from, and the header that shows who is asking. */
  source: (path: string) => ({
    url: `${env.apiUrl}/api/files/${path}`,
    headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
  }),
};

export const backend = {
  from: (table: string) => new Query(table),
  async rpc(name: string, args: Record<string, unknown> = {}): Promise<{ data: any; error: BackendError | null }> {
    const { body, error } = await ask(`rpc/${name}`, { body: args });
    if (unanswered(error) && !REPEATABLE.includes(name)) return { data: null, error: NO_ANSWER };
    return { data: error ? null : body.data, error };
  },
  /** The payment provider's page for one payment request. */
  async startPayment(id: string): Promise<{ url: string | null; error: BackendError | null }> {
    const { body, error } = await ask('payments/checkout', { body: { payment_request_id: id } });
    return { url: error ? null : body.checkout_url, error };
  },
  auth,
  formsMode,
  files,
};
