import { one, qp, Row } from './db';
import { buildPricing, getSettings, Pricing, resolvePricing } from './pricing';
import { tripsWhere } from './queries';
import { tripState } from './tripStatus';
import { quote, type ProductCalc } from './catalog-shared';
export * from './catalog-shared';

export const PRODUCT_SELECT = `SELECT p.*, s.name AS supplier_name, s.trust_level, s.validated AS supplier_validated, s.city AS supplier_city, s.kind AS supplier_kind
  FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id`;

export async function supplierStats(id: number) {
  const r = await one(
    `SELECT
       (SELECT COUNT(*) FROM orders WHERE supplier_id = $1 AND status IN ('delivered','completed'))::int AS delivered,
       (SELECT COUNT(*) FROM orders WHERE supplier_id = $1 AND status NOT IN ('cancelled'))::int AS orders,
       (SELECT ROUND(AVG((quality + reliability + communication) / 3.0)::numeric, 1) FROM supplier_ratings WHERE supplier_id = $1) AS rating,
       (SELECT COUNT(*) FROM supplier_ratings WHERE supplier_id = $1)::int AS ratings`,
    [id],
  );
  return { delivered: Number(r?.delivered ?? 0), orders: Number(r?.orders ?? 0), rating: r?.rating ? Number(r.rating) : null, ratings: Number(r?.ratings ?? 0) };
}

function computeProductContext(
  p: Record<string, any>,
  deps: {
    trip: Row | null;
    route: Row | null;
    supplier: Row | null;
    stats: { delivered: number; orders: number; rating: number | null; ratings: number } | null;
    pricing: Pricing | null;
    rateMap: Map<string, number>;
    settings: Record<string, number>;
    buyLeft: number;
  },
) {
  const { trip, route, supplier, stats, pricing, rateMap, settings, buyLeft } = deps;
  const base = { trip, route, supplier, stats };
  if (!pricing || !route) return { ...base, calc: null, open: false, reason: 'Prix en préparation.', deliveryDate: p.delivery_date ?? null };
  const priceRateDa = rateMap.get(p.price_currency) || pricing.rateDa;
  const tiers = ((p.price_tiers ?? []) as { min: number; price: number }[]).map((t) => ({ min: Number(t.min), price: Number(t.price) })).filter((t) => t.min > 0 && t.price > 0);
  const basePrice = tiers.length ? Math.max(...tiers.map((t) => t.price)) : Number(p.unit_price);
  const unitPriceRoute = (basePrice * priceRateDa) / pricing.rateDa;
  const feePct = p.payment_fee_pct != null ? Number(p.payment_fee_pct) : supplier ? Number(supplier.card_fee_pct) : settings.payment_fee_pct ?? 3;
  const unitWeight = Math.max(0.001, Number(p.unit_weight_kg));
  const step = Math.max(1, Number(p.step_units) || 1);
  const moq = Math.max(step, Number(p.moq_units) || 1);
  const caps: number[] = [p.max_units != null ? Number(p.max_units) : 9999];
  let deadlineOk = true;
  if (trip) {
    const leftKg = Math.max(0, Number(trip.capacity_kg) - Number(trip.reserved_kg));
    const perUnitBudget = unitPriceRoute * (1 + feePct / 100);
    caps.push(Math.floor(leftKg / unitWeight), perUnitBudget > 0 ? Math.floor(buyLeft / perUnitBudget) : 0);
    deadlineOk = tripState(trip).daysToDeadline >= 0 && trip.status === 'published' && Boolean(trip.accepts_buy);
  }
  const maxUnits = Math.max(0, Math.floor(Math.min(...caps) / step) * step);
  const supplierOk = !!supplier && supplier.validated && supplier.trust_level !== 'bloque';
  const open = p.status === 'published' && supplierOk && route.active !== false && deadlineOk && maxUnits >= moq;
  const reason = !deadlineOk
    ? 'Les commandes pour ce départ sont closes. Le prochain départ arrive bientôt.'
    : maxUnits < moq
      ? 'Ce départ est complet pour ce produit.'
      : '';
  const calc: ProductCalc = {
    pricing,
    routeCurrency: pricing.currency,
    priceCurrency: p.price_currency,
    unitPrice: basePrice,
    unitPriceRoute,
    tiers,
    priceRateDa,
    feePct,
    unitWeight,
    unitLabel: p.unit_label,
    moq,
    step,
    maxUnits,
  };
  return { ...base, calc, open, reason, deliveryDate: p.delivery_date ?? trip?.arrive_date ?? null };
}

/** Contexte complet d’un produit : voyage (facultatif), prix par trajet, capacité restante, dates. */
export async function productContext(p: Record<string, any>) {
  const settings = await getSettings();
  const [trip] = p.trip_id ? await tripsWhere('t.id = $1', [p.trip_id]) : [];
  const supplier = p.supplier_id ? await one('SELECT * FROM suppliers WHERE id = $1', [p.supplier_id]) : null;
  const stats = supplier ? await supplierStats(supplier.id) : null;
  const routeId = trip?.route_id ?? p.route_id;
  const route = routeId ? await one('SELECT * FROM routes WHERE id = $1', [routeId]) : null;
  const pricing = route ? await resolvePricing({ routeId: route.id, importerId: trip?.importer_id ?? null, clientId: null, settings }) : null;
  const rates = await qp('SELECT code, rate_da FROM currencies');
  const rateMap = new Map(rates.map((r) => [String(r.code), Number(r.rate_da)]));
  let buyLeft = 0;
  if (trip) {
    const imp = await one('SELECT purchase_cap_eur FROM users WHERE id = $1', [trip.importer_id]);
    const used = await one(
      `SELECT COALESCE(SUM(goods_est_foreign),0) AS s FROM orders WHERE trip_id = $1 AND type = 'buy_advance' AND status <> 'cancelled'`,
      [trip.id],
    );
    buyLeft = Math.max(0, Math.min(Number(trip.buy_budget_eur ?? 0), Number(imp?.purchase_cap_eur ?? 0)) - Number(used?.s ?? 0));
  }
  return computeProductContext(p, {
    trip: trip ?? null,
    route,
    supplier,
    stats,
    pricing,
    rateMap,
    settings,
    buyLeft,
  });
}

/** Produits publiés prêts à afficher en carte (requêtes groupées, sans boucle N+1). */
export async function catalogCards(where = 'TRUE', params: unknown[] = [], limit = 60) {
  const rows = await qp(
    `${PRODUCT_SELECT} WHERE p.status = 'published' AND COALESCE(s.trust_level, 'nouveau') <> 'bloque' AND COALESCE(s.validated, false) AND ${where}
     ORDER BY p.featured DESC, p.created_at DESC LIMIT ${limit}`,
    params,
  );
  if (!rows.length) return [];

  const tripIds = [...new Set(rows.map((p) => Number(p.trip_id)).filter(Boolean))];
  const supplierIds = [...new Set(rows.map((p) => Number(p.supplier_id)).filter(Boolean))];
  const [settings, ratesRows, tripsRows, suppliersRows, tripUsedRows] = await Promise.all([
    getSettings(),
    qp('SELECT code, rate_da FROM currencies'),
    tripIds.length ? tripsWhere('t.id = ANY($1::int[])', [tripIds]) : Promise.resolve([]),
    supplierIds.length ? qp('SELECT * FROM suppliers WHERE id = ANY($1::int[])', [supplierIds]) : Promise.resolve([]),
    tripIds.length
      ? qp(
          `SELECT trip_id, COALESCE(SUM(goods_est_foreign), 0) AS s FROM orders WHERE trip_id = ANY($1::int[]) AND type = 'buy_advance' AND status <> 'cancelled' GROUP BY trip_id`,
          [tripIds],
        )
      : Promise.resolve([]),
  ]);

  const tripMap = new Map(tripsRows.map((t) => [Number(t.id), t]));
  const supplierMap = new Map(suppliersRows.map((s) => [Number(s.id), s]));
  const rateMap = new Map(ratesRows.map((r) => [String(r.code), Number(r.rate_da)]));
  const usedMap = new Map(tripUsedRows.map((r) => [Number(r.trip_id), Number(r.s ?? 0)]));

  const routeIds = [...new Set([...rows.map((p) => Number(p.route_id)), ...tripsRows.map((t) => Number(t.route_id))].filter(Boolean))];
  const importerIds = [...new Set(tripsRows.map((t) => Number(t.importer_id)).filter(Boolean))];
  const [routesRows, overridesRows, impRows] = await Promise.all([
    routeIds.length ? qp('SELECT r.*, c.rate_da FROM routes r JOIN currencies c ON c.code = r.currency WHERE r.id = ANY($1::int[])', [routeIds]) : Promise.resolve([]),
    routeIds.length
      ? qp(
          `SELECT * FROM price_overrides WHERE active AND (route_id IS NULL OR route_id = ANY($1::int[])) AND client_id IS NULL AND (starts_on IS NULL OR starts_on <= CURRENT_DATE) AND (ends_on IS NULL OR ends_on >= CURRENT_DATE)`,
          [routeIds],
        )
      : Promise.resolve([]),
    importerIds.length ? qp('SELECT id, purchase_cap_eur FROM users WHERE id = ANY($1::int[])', [importerIds]) : Promise.resolve([]),
  ]);

  const routeMap = new Map(routesRows.map((r) => [Number(r.id), r]));
  const impCapMap = new Map(impRows.map((u) => [Number(u.id), Number(u.purchase_cap_eur ?? 0)]));

  return rows.map((p) => {
    const trip = p.trip_id ? tripMap.get(Number(p.trip_id)) ?? null : null;
    const supplier = p.supplier_id ? supplierMap.get(Number(p.supplier_id)) ?? null : null;
    const routeId = trip?.route_id ?? p.route_id;
    const route = routeId ? routeMap.get(Number(routeId)) ?? null : null;
    const pricing = route ? buildPricing(route, settings, overridesRows, { importerId: trip?.importer_id ?? null, clientId: null }) : null;
    const buyLeft = trip
      ? Math.max(0, Math.min(Number(trip.buy_budget_eur ?? 0), impCapMap.get(Number(trip.importer_id)) ?? 0) - (usedMap.get(Number(trip.id)) ?? 0))
      : 0;
    const ctx = computeProductContext(p, { trip, route, supplier, stats: null, pricing, rateMap, settings, buyLeft });
    const ref = ctx.calc ? Math.max(ctx.calc.moq, Math.min(10, ctx.calc.maxUnits || ctx.calc.moq)) : 0;
    const q = ctx.calc ? quote(ctx.calc, ref) : null;
    return {
      slug: p.slug as string,
      title: p.title as string,
      image: (p.images as number[])[0],
      category: p.category ?? undefined,
      unit: p.unit_label as string,
      perUnit: q ? q.perUnit : 0,
      refQty: ref,
      minQty: ctx.calc?.moq ?? Number(p.moq_units),
      delivery: ctx.deliveryDate ?? null,
      withTrip: !!ctx.trip,
      price: q ? q.perUnit : 0,
      supplierId: p.supplier_id as number | null,
      createdAt: p.created_at,
      trust: p.trust_level ?? undefined,
      open: ctx.open,
      tripId: p.trip_id as number | null,
    };
  });
}

/** Vitrines publiques des fournisseurs validés (identité masquée : code F-xxx). */
export async function publicSuppliers(where = 'TRUE', params: unknown[] = []) {
  return qp(
    `SELECT s.id, s.city, s.country, s.kind, s.trust_level, s.public_note, s.license_checked, s.docs_lab, s.docs_proforma, s.docs_invoice,
       s.custom_labels, s.hotel_delivery, s.created_at, s.source_info,
       (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id AND p.status = 'published')::int AS products,
       (SELECT COUNT(*) FROM orders o WHERE o.supplier_id = s.id AND o.status IN ('delivered','completed'))::int AS delivered,
       (SELECT ROUND(AVG((quality + reliability + communication) / 3.0)::numeric, 1) FROM supplier_ratings r WHERE r.supplier_id = s.id) AS rating,
       (SELECT string_agg(DISTINCT p.category, ', ') FROM products p WHERE p.supplier_id = s.id AND p.status = 'published') AS categories,
       (SELECT p.images[1] FROM products p WHERE p.supplier_id = s.id AND p.status = 'published' AND array_length(p.images,1) > 0 ORDER BY p.featured DESC, p.created_at DESC LIMIT 1) AS cover
     FROM suppliers s WHERE s.validated AND s.trust_level <> 'bloque' AND ${where}
     ORDER BY CASE s.trust_level WHEN 'partenaire' THEN 0 WHEN 'verifie' THEN 1 ELSE 2 END, s.created_at`,
    params,
  );
}
