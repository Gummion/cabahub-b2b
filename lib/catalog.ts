import { one, qp } from './db';
import { getSettings, resolvePricing } from './pricing';
import { tripsWhere } from './queries';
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

/** Contexte complet d’un produit : voyage (facultatif), prix par trajet, capacité restante, dates. */
export async function productContext(p: Record<string, any>) {
  const settings = await getSettings();
  const [trip] = p.trip_id ? await tripsWhere('t.id = $1', [p.trip_id]) : [];
  const supplier = p.supplier_id ? await one('SELECT * FROM suppliers WHERE id = $1', [p.supplier_id]) : null;
  const stats = supplier ? await supplierStats(supplier.id) : null;
  const routeId = trip?.route_id ?? p.route_id;
  const route = routeId ? await one('SELECT * FROM routes WHERE id = $1', [routeId]) : null;
  const pricing = route ? await resolvePricing({ routeId: route.id, importerId: trip?.importer_id ?? null, clientId: null, settings }) : null;
  const base = { trip: trip ?? null, route, supplier, stats };
  if (!pricing || !route) return { ...base, calc: null, open: false, reason: 'Prix en préparation.', deliveryDate: p.delivery_date ?? null };
  const rates = await qp('SELECT code, rate_da FROM currencies');
  const rate = (c: string) => Number(rates.find((r) => r.code === c)?.rate_da ?? 0);
  const priceRateDa = rate(p.price_currency) || pricing.rateDa;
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
    const imp = await one('SELECT purchase_cap_eur FROM users WHERE id = $1', [trip.importer_id]);
    const used = await one(
      `SELECT COALESCE(SUM(goods_est_foreign),0) AS s FROM orders WHERE trip_id = $1 AND type = 'buy_advance' AND status <> 'cancelled'`,
      [trip.id],
    );
    const buyLeft = Math.max(0, Math.min(Number(trip.buy_budget_eur ?? 0), Number(imp?.purchase_cap_eur ?? 0)) - Number(used?.s ?? 0));
    const perUnitBudget = unitPriceRoute * (1 + feePct / 100);
    caps.push(Math.floor(leftKg / unitWeight), perUnitBudget > 0 ? Math.floor(buyLeft / perUnitBudget) : 0);
    deadlineOk = new Date(trip.order_deadline).toISOString().slice(0, 10) >= new Date().toISOString().slice(0, 10) && trip.status === 'published' && trip.accepts_buy;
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

/** Produits publiés prêts à afficher en carte (prix par unité calculé pour une quantité de référence). */
export async function catalogCards(where = 'TRUE', params: unknown[] = [], limit = 60) {
  const rows = await qp(
    `${PRODUCT_SELECT} WHERE p.status = 'published' AND COALESCE(s.trust_level, 'nouveau') <> 'bloque' AND COALESCE(s.validated, false) AND ${where}
     ORDER BY p.featured DESC, p.created_at DESC LIMIT ${limit}`,
    params,
  );
  const out = [];
  for (const p of rows) {
    const ctx = await productContext(p);
    const ref = ctx.calc ? Math.max(ctx.calc.moq, Math.min(10, ctx.calc.maxUnits || ctx.calc.moq)) : 0;
    const q = ctx.calc ? quote(ctx.calc, ref) : null;
    out.push({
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
    });
  }
  return out;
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
