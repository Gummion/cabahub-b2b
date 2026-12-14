import { one, qp } from './db';
import { getSettings, resolvePricing } from './pricing';
import { tripsWhere } from './queries';
import { quote, type ProductCalc } from './catalog-shared';
export * from './catalog-shared';

export const PRODUCT_SELECT = `SELECT p.*, s.name AS supplier_name, s.trust_level, s.city AS supplier_city, s.kind AS supplier_kind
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

/** Contexte complet d’un produit : voyage, prix, capacité restante, dates. */
export async function productContext(p: Record<string, any>) {
  const settings = await getSettings();
  const [trip] = p.trip_id ? await tripsWhere('t.id = $1', [p.trip_id]) : [];
  const supplier = p.supplier_id ? await one('SELECT * FROM suppliers WHERE id = $1', [p.supplier_id]) : null;
  const stats = supplier ? await supplierStats(supplier.id) : null;
  if (!trip) return { trip: null, supplier, stats, calc: null, open: false, reason: 'Aucun voyage prévu pour ce produit pour le moment.' } as const;
  const pricing = await resolvePricing({ routeId: trip.route_id, importerId: trip.importer_id, clientId: null, settings });
  const rates = await qp('SELECT code, rate_da FROM currencies');
  const rate = (c: string) => Number(rates.find((r) => r.code === c)?.rate_da ?? 0);
  const priceRateDa = rate(p.price_currency) || pricing!.rateDa;
  const unitPriceRoute = (Number(p.unit_price) * priceRateDa) / pricing!.rateDa;
  const feePct = p.payment_fee_pct != null ? Number(p.payment_fee_pct) : supplier ? Number(supplier.card_fee_pct) : settings.payment_fee_pct ?? 3;
  const leftKg = Math.max(0, Number(trip.capacity_kg) - Number(trip.reserved_kg));
  const imp = await one('SELECT purchase_cap_eur FROM users WHERE id = $1', [trip.importer_id]);
  const used = await one(
    `SELECT COALESCE(SUM(goods_est_foreign),0) AS s FROM orders WHERE trip_id = $1 AND type = 'buy_advance' AND status <> 'cancelled'`,
    [trip.id],
  );
  const buyLeft = Math.max(0, Math.min(Number(trip.buy_budget_eur ?? 0), Number(imp?.purchase_cap_eur ?? 0)) - Number(used?.s ?? 0));
  const unitWeight = Math.max(0.001, Number(p.unit_weight_kg));
  const perUnitBudget = unitPriceRoute * (1 + feePct / 100);
  const caps = [Math.floor(leftKg / unitWeight), perUnitBudget > 0 ? Math.floor(buyLeft / perUnitBudget) : 0];
  if (p.max_units != null) caps.push(Number(p.max_units));
  const step = Math.max(1, Number(p.step_units) || 1);
  const maxUnits = Math.max(0, Math.floor(Math.min(...caps) / step) * step);
  const moq = Math.max(step, Number(p.moq_units) || 1);
  const today = new Date().toISOString().slice(0, 10);
  const deadlineOk = new Date(trip.order_deadline).toISOString().slice(0, 10) >= today;
  const open = trip.status === 'published' && deadlineOk && trip.accepts_buy && maxUnits >= moq && p.status === 'published' && supplier?.trust_level !== 'bloque';
  const reason = !deadlineOk || trip.status !== 'published'
    ? 'Les commandes pour ce départ sont closes. Le prochain départ arrive bientôt.'
    : maxUnits < moq
      ? 'Ce départ est complet pour ce produit.'
      : '';
  const calc: ProductCalc = {
    pricing: pricing!,
    routeCurrency: trip.currency,
    priceCurrency: p.price_currency,
    unitPrice: Number(p.unit_price),
    unitPriceRoute,
    priceRateDa,
    feePct,
    unitWeight,
    unitLabel: p.unit_label,
    moq,
    step,
    maxUnits,
  };
  return { trip, supplier, stats, calc, open, reason, deliveryDate: p.delivery_date ?? trip.arrive_date } as const;
}

/** Produits publiés prêts à afficher en carte (prix par unité calculé pour une quantité de référence). */
export async function catalogCards(where = 'TRUE', params: unknown[] = [], limit = 60) {
  const rows = await qp(
    `${PRODUCT_SELECT} WHERE p.status = 'published' AND COALESCE(s.trust_level, 'nouveau') <> 'bloque' AND ${where}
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
      delivery: ctx.calc ? (ctx as { deliveryDate?: string }).deliveryDate ?? null : null,
      trust: p.trust_level ?? undefined,
      open: ctx.open,
      tripId: p.trip_id as number | null,
    });
  }
  return out;
}
