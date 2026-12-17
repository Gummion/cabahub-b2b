import { neon } from '@neondatabase/serverless';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

type Runner = (text: string, params: unknown[]) => Promise<Row[]>;

let runner: Runner;
let txRunner: (qs: { text: string; params: unknown[] }[]) => Promise<Row[][]>;

if (process.env.LOCAL_PG_URL) {
  // Local testing only: plain Postgres protocol (e.g. PGlite socket server).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.LOCAL_PG_URL, max: 1 });
  runner = async (text, params) => (await pool.query(text, params)).rows;
  txRunner = async (qs) => {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const out: Row[][] = [];
      for (const x of qs) out.push((await c.query(x.text, x.params)).rows);
      await c.query('COMMIT');
      return out;
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  };
} else if (process.env.DATABASE_URL) {
  const client = neon(process.env.DATABASE_URL);
  runner = async (text, params) => (await client.query(text, params)) as Row[];
  txRunner = async (qs) => (await client.transaction(qs.map((x) => client.query(x.text, x.params)))) as Row[][];
} else {
  const missing = () => {
    throw new Error('DATABASE_URL or LOCAL_PG_URL is not configured.');
  };
  runner = missing;
  txRunner = missing;
}

/** Plusieurs requêtes dans une seule transaction (tout ou rien). */
export async function tx(qs: { text: string; params: unknown[] }[]): Promise<Row[][]> {
  return txRunner(qs);
}

/** Tagged-template query: q`select * from users where id = ${id}` */
export async function q(strings: TemplateStringsArray, ...values: unknown[]): Promise<Row[]> {
  const text = strings.reduce((acc, s, i) => acc + s + (i < values.length ? `$${i + 1}` : ''), '');
  return runner(text, values);
}

/** Parametrised query with $1, $2… placeholders. */
export async function qp(text: string, params: unknown[] = []): Promise<Row[]> {
  return runner(text, params);
}

export async function one(text: string, params: unknown[] = []): Promise<Row | null> {
  const r = await qp(text, params);
  return r[0] ?? null;
}
