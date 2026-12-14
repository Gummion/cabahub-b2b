import { qp } from './db';
import { d } from './format';
import { getSettings, resolvePricing } from './pricing';

/** Données des listes déroulantes du formulaire produit. */
export async function productFormData() {
  const settings = await getSettings();
  const [suppliers, tripRows, cur] = await Promise.all([
    qp(`SELECT id, name, trust_level, card_fee_pct, store_url, validated FROM suppliers WHERE trust_level <> 'bloque' ORDER BY validated, name`),
    qp(
      `SELECT t.id, t.route_id, t.importer_id, t.depart_date, t.arrive_date, t.order_deadline, r.origin_city, r.dest_city, r.currency, u.company
       FROM trips t JOIN routes r ON r.id = t.route_id JOIN users u ON u.id = t.importer_id
       WHERE t.accepts_buy AND t.status IN ('published','draft','pending') AND t.order_deadline >= CURRENT_DATE ORDER BY t.depart_date`,
    ),
    qp('SELECT code, rate_da FROM currencies ORDER BY code'),
  ]);
  const routeRows = await qp(`SELECT r.id, r.origin_city, r.dest_city, r.currency FROM routes r WHERE r.active ORDER BY r.origin_city`);
  const routes = [];
  for (const r of routeRows) {
    const pr = await resolvePricing({ routeId: r.id, importerId: null, clientId: null, settings });
    if (!pr) continue;
    routes.push({
      id: r.id,
      label: `${r.origin_city} → ${r.dest_city} (${r.currency})`,
      pricing: { rateDa: pr.rateDa, importerRateDa: pr.importerRateDa, marginPct: pr.marginPct, purchasePct: pr.purchasePct, purchaseMinDa: pr.purchaseMinDa, serviceFeeDa: pr.serviceFeeDa, minKg: pr.minKg },
      currency: r.currency,
    });
  }
  const trips = [];
  for (const t of tripRows) {
    const pricing = await resolvePricing({ routeId: t.route_id, importerId: t.importer_id, clientId: null, settings });
    if (!pricing) continue;
    trips.push({
      id: t.id,
      routeId: t.route_id,
      label: `V-${String(t.id).padStart(4, '0')} · ${t.origin_city} → ${t.dest_city} · départ ${d(t.depart_date)} · commandes jusqu’au ${d(t.order_deadline)} · ${t.company} (CB-${String(t.importer_id).padStart(3, '0')})`,
      pricing: { rateDa: pricing.rateDa, importerRateDa: pricing.importerRateDa, marginPct: pricing.marginPct, purchasePct: pricing.purchasePct, purchaseMinDa: pricing.purchaseMinDa, serviceFeeDa: pricing.serviceFeeDa, minKg: pricing.minKg },
      currency: t.currency,
      arrive: d(t.arrive_date),
    });
  }
  const rates: Record<string, number> = {};
  for (const c of cur) rates[c.code] = Number(c.rate_da);
  return {
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name, trust_level: s.trust_level, card_fee_pct: Number(s.card_fee_pct), store_url: s.store_url, validated: s.validated })),
    trips,
    routes,
    rates,
    defaultFee: settings.payment_fee_pct ?? 3,
  };
}
