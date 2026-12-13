import { neon } from '@neondatabase/serverless';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

const client = neon(process.env.DATABASE_URL!);

/** Tagged-template query: q`select * from users where id = ${id}` */
export async function q(strings: TemplateStringsArray, ...values: unknown[]): Promise<Row[]> {
  return (await client(strings, ...values)) as Row[];
}

/** Parametrised query with $1, $2… placeholders. */
export async function qp(text: string, params: unknown[] = []): Promise<Row[]> {
  return (await client.query(text, params)) as Row[];
}

export async function one(text: string, params: unknown[] = []): Promise<Row | null> {
  const r = await qp(text, params);
  return r[0] ?? null;
}

/** Several statements in one transaction. */
export async function tx(statements: { text: string; params?: unknown[] }[]): Promise<Row[][]> {
  return (await client.transaction(statements.map((s) => client.query(s.text, s.params ?? [])))) as Row[][];
}
