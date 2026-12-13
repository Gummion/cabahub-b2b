import { neon } from '@neondatabase/serverless';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

type Runner = (text: string, params: unknown[]) => Promise<Row[]>;

let runner: Runner;

if (process.env.LOCAL_PG_URL) {
  // Local testing only: plain Postgres protocol (e.g. PGlite socket server).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.LOCAL_PG_URL, max: 1 });
  runner = async (text, params) => (await pool.query(text, params)).rows;
} else {
  const client = neon(process.env.DATABASE_URL!);
  runner = async (text, params) => (await client.query(text, params)) as Row[];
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
