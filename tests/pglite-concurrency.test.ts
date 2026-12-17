import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { SCHEMA_STATEMENTS } from '@/lib/schema';

const SCHEMA = fs.readFileSync(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8');

const ORDER_INSERT_SQL = `
WITH next_id AS (
  SELECT nextval(pg_get_serial_sequence('orders', 'id')) AS id
),
ins AS (
  INSERT INTO orders (
    id, number, public_token, client_id, route_id, trip_id, importer_id, type, status,
    est_weight_kg, goods_est_foreign, currency, rate_da, importer_rate_da, margin_pct,
    purchase_pct, purchase_min_da, service_fee_da, min_kg, total_client_da, importer_earn_da,
    cabahub_da, delivery_code, supplier_info, notes, created_by,
    advance_pct, source, guest_name, guest_wilaya, local_fees_foreign,
    supplier_contact, supplier_address, product_id, supplier_id
  )
  SELECT
    n.id, 'CB-' || lpad(n.id::text, 5, '0'), $1, $2, $3, $4::int, $5, $6, 'open',
    $7::numeric, $8::numeric, $9, $10, $11, $12,
    $13, $14, $15, $16, $17, $18,
    $19, $20, $21, $22, $23,
    $24, $25, $26, $27, $28,
    $29, $30, $31, $32
  FROM next_id n
  WHERE $4::int IS NULL OR EXISTS (
    SELECT 1 FROM trips t
    WHERE t.id = $4::int
      AND t.status = 'published'
      AND (
        t.capacity_kg - COALESCE((SELECT SUM(COALESCE(final_weight_kg, est_weight_kg)) FROM orders WHERE trip_id = t.id AND status <> 'cancelled'), 0)
      ) >= $7::numeric
      AND (
        $6 <> 'buy_advance' OR (
          LEAST(t.buy_budget_eur, COALESCE((SELECT purchase_cap_eur FROM users WHERE id = t.importer_id), 0))
          - COALESCE((SELECT SUM(goods_est_foreign) FROM orders WHERE trip_id = t.id AND type = 'buy_advance' AND status <> 'cancelled'), 0)
        ) >= $8::numeric
      )
  )
  RETURNING id, number, public_token
),
ins_items AS (
  INSERT INTO order_items (order_id, label, url, qty, unit_price, details, replacement_ok)
  SELECT ins.id, x.label, NULLIF(x.url, ''), x.qty, x.unit_price, NULLIF(x.details, ''), x.replacement_ok
  FROM ins
  CROSS JOIN jsonb_to_recordset($33::jsonb) AS x(label text, url text, qty numeric, unit_price numeric, details text, replacement_ok boolean)
  RETURNING id
)
SELECT id, number, public_token FROM ins`;

const ORDER_ACCEPT_SQL = `
UPDATE orders o
SET importer_id = $1, trip_id = $2, status = 'accepted', updated_at = now()
WHERE o.id = $3
  AND o.status = 'open'
  AND (o.importer_id IS NULL OR o.importer_id = $1 OR $4::boolean)
  AND (
    SELECT t.capacity_kg - COALESCE((SELECT SUM(COALESCE(final_weight_kg, est_weight_kg)) FROM orders WHERE trip_id = t.id AND status <> 'cancelled' AND id <> o.id), 0)
    FROM trips t WHERE t.id = $2 AND t.status IN ('published', 'full')
  ) >= o.est_weight_kg
  AND (
    o.type <> 'buy_advance' OR (
      SELECT LEAST(t.buy_budget_eur, COALESCE(u.purchase_cap_eur, 0))
             - COALESCE((SELECT SUM(goods_est_foreign) FROM orders WHERE trip_id = t.id AND type = 'buy_advance' AND status <> 'cancelled' AND id <> o.id), 0)
      FROM trips t JOIN users u ON u.id = $1 WHERE t.id = $2
    ) >= o.goods_est_foreign
  )
RETURNING o.id`;

describe('PGlite schema + atomic trip booking & budget guards', () => {
  it('enforces capacity and purchase budget atomically and blocks double acceptance', async () => {
    const db = new PGlite();
    await db.exec(SCHEMA);

    await db.query(`INSERT INTO currencies (code, name, rate_da) VALUES ('EUR', 'Euro', 260) ON CONFLICT (code) DO NOTHING`);
    const route = (await db.query<{ id: number }>(
      `INSERT INTO routes (origin_city, origin_country, dest_city, currency, importer_rate_da) VALUES ('Guangzhou','Chine','Alger','EUR',1200) RETURNING id`,
    )).rows[0];
    const imp = (await db.query<{ id: number }>(
      `INSERT INTO users (role, company, phone, password_hash, verified, status, purchase_cap_eur) VALUES ('importer','ImpCo','+213550000001','hash',true,'active',400) RETURNING id`,
    )).rows[0];
    const client = (await db.query<{ id: number }>(
      `INSERT INTO users (role, company, phone, password_hash, verified, status) VALUES ('client','CliCo','+213550000002','hash',true,'active') RETURNING id`,
    )).rows[0];
    const trip = (await db.query<{ id: number }>(
      `INSERT INTO trips (importer_id, route_id, depart_date, arrive_date, order_deadline, capacity_kg, buy_budget_eur, status)
       VALUES ($1,$2,'2099-05-10','2099-05-15','2099-05-05',10,500,'published') RETURNING id`,
      [imp.id, route.id],
    )).rows[0];

    const baseParams = (token: string, weight: number, goods: number) => [
      token, client.id, route.id, trip.id, imp.id, 'buy_advance',
      weight, goods, 'EUR', 260, 1200, 20, 5, 1000, 500, 1, 10000, 5000, 1000, '1234', null, null, client.id,
      70, 'app', null, null, 0, null, null, null, null,
      JSON.stringify([{ label: 'Article A', url: '', qty: 2, unit_price: 100, details: '', replacement_ok: false }]),
    ];

    // 1. First buy_advance order (6 kg, 300 EUR): fits capacity (10) & effective cap min(500, 400)=400
    const r1 = await db.query<{ id: number; number: string }>(ORDER_INSERT_SQL, baseParams('tok1', 6, 300));
    expect(r1.rows).toHaveLength(1);
    expect(r1.rows[0].number).toMatch(/^CB-\d{5}$/);
    const items1 = await db.query('SELECT label FROM order_items WHERE order_id = $1', [r1.rows[0].id]);
    expect(items1.rows).toHaveLength(1);

    // 2. Exceeds effective purchase cap (300 + 150 > 400) even though weight (6 + 2 <= 10) fits
    const r2 = await db.query(ORDER_INSERT_SQL, baseParams('tok2', 2, 150));
    expect(r2.rows).toHaveLength(0);

    // 3. Exceeds remaining kilos (6 + 5 > 10) even though budget (300 + 50 <= 400) fits
    const r3 = await db.query(ORDER_INSERT_SQL, baseParams('tok3', 5, 50));
    expect(r3.rows).toHaveLength(0);

    // 4. Within both limits (6 + 4 = 10 kg, 300 + 100 = 400 EUR): succeeds
    const r4 = await db.query(ORDER_INSERT_SQL, baseParams('tok4', 4, 100));
    expect(r4.rows).toHaveLength(1);

    // 5. Open order atomic acceptOrder: first accept succeeds, duplicate accept returns 0 rows
    await db.query(
      `UPDATE trips SET capacity_kg = 20, buy_budget_eur = 1000 WHERE id = $1`,
      [trip.id],
    );
    await db.query(`UPDATE users SET purchase_cap_eur = 1000 WHERE id = $1`, [imp.id]);
    const openOrd = (await db.query<{ id: number }>(
      `INSERT INTO orders (number, public_token, client_id, route_id, type, status, est_weight_kg, goods_est_foreign, currency, rate_da, importer_rate_da, margin_pct, purchase_pct, purchase_min_da, service_fee_da, min_kg, total_client_da, importer_earn_da, cabahub_da, delivery_code)
       VALUES ('CB-OPEN1','tokopen',$1,$2,'transport','open',5,0,'EUR',260,1200,20,5,1000,500,1,5000,3000,2000,'9999') RETURNING id`,
      [client.id, route.id],
    )).rows[0];

    const a1 = await db.query(ORDER_ACCEPT_SQL, [imp.id, trip.id, openOrd.id, false]);
    expect(a1.rows).toHaveLength(1);
    const a2 = await db.query(ORDER_ACCEPT_SQL, [imp.id, trip.id, openOrd.id, false]);
    expect(a2.rows).toHaveLength(0);

    await db.close();
  }, 15000);

  it('applies SCHEMA_STATEMENTS idempotently on an existing pre-analytics database', async () => {
    const db = new PGlite();
    const baseSchema = SCHEMA.split('-- Statistiques de fréquentation')[0];
    await db.exec(baseSchema);

    for (let pass = 0; pass < 2; pass++) {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(7399001)');
      for (const stmt of SCHEMA_STATEMENTS) {
        await db.query(stmt);
      }
      await db.query('COMMIT');
    }

    const ins = await db.query<{ id: number }>(
      `INSERT INTO product_verifications (title, name, phone) VALUES ('Batterie 10000 mAh', 'Amine', '+213555000111') RETURNING id`,
    );
    expect(ins.rows).toHaveLength(1);
    await db.close();
  }, 15000);
});
