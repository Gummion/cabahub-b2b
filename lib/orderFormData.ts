import { d } from './format';
import { getSettings, resolvePricing } from './pricing';
import { activeRoutes, publicTrips } from './queries';

export async function orderFormData(clientId: number | null) {
  const settings = await getSettings();
  const routes = await activeRoutes();
  const trips = await publicTrips();
  const routeOpts = [];
  for (const r of routes) {
    const p = await resolvePricing({ routeId: r.id, clientId, settings });
    if (p) routeOpts.push({ id: r.id, name: `${r.origin_city} → ${r.dest_city}`, currency: r.currency, pricing: p });
  }
  const tripOpts = [];
  for (const t of trips) {
    const p = await resolvePricing({ routeId: t.route_id, importerId: t.importer_id, clientId, settings });
    if (p)
      tripOpts.push({
        id: t.id,
        route_id: t.route_id,
        label: `Départ ${d(t.depart_date)} · Importateur CB-${String(t.importer_id).padStart(3, '0')}`,
        left_kg: Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg)),
        accepts_transport: t.accepts_transport,
        accepts_buy: t.accepts_buy,
        pricing: p,
      });
  }
  return { routes: routeOpts, trips: tripOpts };
}
