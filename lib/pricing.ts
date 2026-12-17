import { cache } from 'react';
import { qp, one, Row } from './db';
import { computeTotals, Totals } from './calc';
export { computeTotals } from './calc';
export type { Totals } from './calc';

const withCache = typeof cache === 'function' ? cache : <T extends (...args: any[]) => any>(fn: T) => fn;

export type Pricing = {
  routeId: number;
  currency: string;
  rateDa: number;
  importerRateDa: number;
  marginPct: number;
  purchasePct: number;
  purchaseMinDa: number;
  serviceFeeDa: number;
  minKg: number;
  advancePct?: number | null;
};

export const getSettings = withCache(async (): Promise<Record<string, number>> => {
  const rows = await qp('SELECT key, value FROM settings');
  const s: Record<string, number> = {};
  for (const r of rows) s[r.key] = Number(r.value);
  return s;
});

const FIELD_MAP: Record<string, keyof Pricing> = {
  importer_rate_da: 'importerRateDa',
  margin_pct: 'marginPct',
  purchase_pct: 'purchasePct',
  service_fee_da: 'serviceFeeDa',
};

/** Applique les surcharges tarifaires déjà chargées (utilisé en unitaire et en lot). */
export function buildPricing(
  route: Row,
  s: Record<string, number>,
  overrides: Row[],
  opts: { importerId?: number | null; clientId?: number | null } = {},
): Pricing {
  const p: Pricing = {
    routeId: route.id,
    currency: route.currency,
    rateDa: Number(route.rate_da),
    importerRateDa: Number(route.importer_rate_da),
    marginPct: route.margin_pct != null ? Number(route.margin_pct) : s.margin_pct,
    purchasePct: route.purchase_pct != null ? Number(route.purchase_pct) : s.purchase_pct,
    purchaseMinDa: s.purchase_min_da,
    serviceFeeDa: route.service_fee_da != null ? Number(route.service_fee_da) : s.service_fee_da,
    minKg: s.min_kg,
    advancePct: s.advance_pct ?? 70,
  };
  const relevant = overrides.filter(
    (o) =>
      (o.route_id == null || Number(o.route_id) === Number(route.id)) &&
      (o.importer_id == null || Number(o.importer_id) === Number(opts.importerId ?? -1)) &&
      (o.client_id == null || Number(o.client_id) === Number(opts.clientId ?? -1)),
  );
  const score = (o: Row) =>
    (o.route_id ? 1 : 0) + (o.starts_on || o.ends_on ? 2 : 0) + (o.importer_id ? 4 : 0) + (o.client_id ? 8 : 0);
  relevant.sort((a, b) => score(a) - score(b) || a.id - b.id);
  for (const o of relevant) {
    const k = FIELD_MAP[o.field];
    if (k) (p as Record<string, number | string>)[k] = Number(o.value);
  }
  return p;
}

/**
 * Resolves the price grid for a route. The most specific rule wins:
 * platform → route → dated period → importer → client.
 */
export async function resolvePricing(opts: {
  routeId: number;
  importerId?: number | null;
  clientId?: number | null;
  settings?: Record<string, number>;
}): Promise<Pricing | null> {
  const s = opts.settings ?? (await getSettings());
  const route = await one(
    'SELECT r.*, c.rate_da FROM routes r JOIN currencies c ON c.code = r.currency WHERE r.id = $1',
    [opts.routeId],
  );
  if (!route) return null;
  const overrides = await qp(
    `SELECT * FROM price_overrides
     WHERE active
       AND (route_id IS NULL OR route_id = $1)
       AND (importer_id IS NULL OR importer_id = $2)
       AND (client_id IS NULL OR client_id = $3)
       AND (starts_on IS NULL OR starts_on <= CURRENT_DATE)
       AND (ends_on IS NULL OR ends_on >= CURRENT_DATE)`,
    [opts.routeId, opts.importerId ?? -1, opts.clientId ?? -1],
  );
  return buildPricing(route, s, overrides, opts);
}

/** Totals for a stored order (uses its frozen prices). */
export function orderTotals(o: Row): Totals {
  return computeTotals(
    {
      rateDa: Number(o.rate_da),
      importerRateDa: Number(o.importer_rate_da),
      marginPct: Number(o.margin_pct),
      purchasePct: Number(o.purchase_pct),
      purchaseMinDa: Number(o.purchase_min_da),
      serviceFeeDa: Number(o.service_fee_da),
      minKg: Number(o.min_kg),
      advancePct: o.advance_pct != null ? Number(o.advance_pct) : null,
    },
    {
      type: o.type,
      weightKg: Number(o.final_weight_kg ?? o.est_weight_kg),
      goodsForeign: Number(o.goods_actual_foreign ?? o.goods_est_foreign),
      adjustmentDa: Number(o.adjustment_da),
    },
  );
}

/** Commission owed by an importer to CabaHub. */
export async function importerBalance(importerId: number, settlementDays: number) {
  const r = await one(
    `SELECT
       COALESCE((SELECT SUM(cabahub_da) FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed')),0) AS owed,
       COALESCE((SELECT SUM(cabahub_da) FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed')
                 AND delivered_at < now() - ($2 || ' days')::interval),0) AS owed_overdue,
       COALESCE((SELECT SUM(amount_da) FROM settlements WHERE importer_id = $1 AND status = 'validated'),0) AS paid,
       COALESCE((SELECT SUM(amount_da) FROM settlements WHERE importer_id = $1 AND status = 'submitted'),0) AS pending`,
    [importerId, String(settlementDays)],
  );
  const owed = Number(r?.owed ?? 0);
  const paid = Number(r?.paid ?? 0);
  const overdue = Math.max(0, Number(r?.owed_overdue ?? 0) - paid);
  return { owed, paid, pending: Number(r?.pending ?? 0), balance: owed - paid, overdue };
}
