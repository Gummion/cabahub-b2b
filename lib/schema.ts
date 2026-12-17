import { tx } from './db';

/**
 * DDL idempotents ajoutés après la création initiale (analytics, vérifications produit, index).
 * Exécutés une seule fois par processus au démarrage ou à la première requête, pour éviter
 * toute intervention manuelle sur la base de production.
 */
export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS analytics_events (
    id BIGSERIAL PRIMARY KEY, ts TIMESTAMPTZ NOT NULL DEFAULT now(),
    vid TEXT NOT NULL, sid TEXT NOT NULL, kind TEXT NOT NULL, name TEXT,
    path TEXT, title TEXT, ref TEXT, ref_host TEXT,
    utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT,
    device TEXT, browser TEXT, os TEXT, country TEXT, city TEXT,
    user_id INT REFERENCES users(id) ON DELETE SET NULL, duration_ms INT, props JSONB
  )`,
  `CREATE INDEX IF NOT EXISTS analytics_events_ts ON analytics_events (ts)`,
  `CREATE INDEX IF NOT EXISTS analytics_events_sid ON analytics_events (sid, ts)`,
  `CREATE INDEX IF NOT EXISTS analytics_events_vid ON analytics_events (vid)`,
  `CREATE INDEX IF NOT EXISTS analytics_events_kind_name ON analytics_events (kind, name, ts)`,
  `CREATE INDEX IF NOT EXISTS orders_status_created ON orders (status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS orders_route ON orders (route_id)`,
  `CREATE INDEX IF NOT EXISTS orders_supplier ON orders (supplier_id)`,
  `CREATE INDEX IF NOT EXISTS trips_status_deadline ON trips (status, order_deadline)`,
  `CREATE INDEX IF NOT EXISTS trips_importer ON trips (importer_id, depart_date DESC)`,
  `CREATE INDEX IF NOT EXISTS trips_route ON trips (route_id)`,
  `CREATE INDEX IF NOT EXISTS products_status_featured ON products (status, featured DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS products_supplier ON products (supplier_id)`,
  `CREATE INDEX IF NOT EXISTS products_trip ON products (trip_id)`,
  `CREATE INDEX IF NOT EXISTS payments_order ON payments (order_id)`,
  `CREATE INDEX IF NOT EXISTS order_events_order ON order_events (order_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS audit_action_created ON audit_log (action, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS product_verifications (
    id SERIAL PRIMARY KEY,
    title TEXT,
    url TEXT,
    details TEXT,
    file_id INT REFERENCES files(id),
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    wilaya TEXT,
    user_id INT REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','allowed','conditional','refused')),
    admin_note TEXT,
    decided_by INT REFERENCES users(id),
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS product_verifications_status ON product_verifications (status, created_at DESC)`,
];

let schemaReady: Promise<boolean> | null = null;

/** Crée les nouvelles tables et index si absents (sans erreur bloquante si droits restreints). */
export function ensureExtraSchema(): Promise<boolean> {
  if (!process.env.DATABASE_URL && !process.env.LOCAL_PG_URL) {
    return Promise.resolve(false);
  }
  if (!schemaReady) {
    schemaReady = tx([
      { text: 'SELECT pg_advisory_xact_lock(7399001)', params: [] },
      ...SCHEMA_STATEMENTS.map((text) => ({ text, params: [] as unknown[] })),
    ])
      .then(() => true)
      .catch((err) => {
        console.error('ensureExtraSchema failed:', err);
        schemaReady = null;
        return false;
      });
  }
  return schemaReady;
}
