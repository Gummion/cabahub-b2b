import { qp, Row } from './db';
import { getSettings } from './pricing';

export async function activeRoutes(): Promise<Row[]> {
  const s = await getSettings();
  const rows = await qp(
    `SELECT r.*, c.rate_da, c.name AS currency_name FROM routes r JOIN currencies c ON c.code = r.currency
     WHERE r.active ORDER BY r.origin_city`,
  );
  return rows.map((r) => {
    const margin = r.margin_pct != null ? Number(r.margin_pct) : s.margin_pct;
    return { ...r, client_rate_da: Math.round(Number(r.importer_rate_da) * (1 + margin / 100)) };
  });
}

const TRIP_SELECT = `
  SELECT t.*, r.origin_city, r.origin_country, r.dest_city, r.currency,
    u.company AS importer_company, u.verified AS importer_verified,
    COALESCE((SELECT SUM(COALESCE(o.final_weight_kg, o.est_weight_kg)) FROM orders o
              WHERE o.trip_id = t.id AND o.status NOT IN ('cancelled')),0) AS reserved_kg,
    (SELECT ROUND(AVG(rating)::numeric,1) FROM orders o WHERE o.importer_id = t.importer_id AND rating IS NOT NULL) AS importer_rating,
    (SELECT COUNT(*) FROM trips t2 WHERE t2.importer_id = t.importer_id AND t2.status = 'delivered') AS importer_trips
  FROM trips t JOIN routes r ON r.id = t.route_id JOIN users u ON u.id = t.importer_id`;

export async function publicTrips(routeId?: number): Promise<Row[]> {
  return qp(
    `${TRIP_SELECT} WHERE t.status = 'published' AND t.order_deadline >= (now() AT TIME ZONE 'Africa/Algiers')::date ${routeId ? 'AND t.route_id = $1' : ''}
     ORDER BY t.depart_date ASC LIMIT 60`,
    routeId ? [routeId] : [],
  );
}

export async function tripsWhere(where: string, params: unknown[] = [], order = 't.depart_date DESC'): Promise<Row[]> {
  return qp(`${TRIP_SELECT} WHERE ${where} ORDER BY ${order}`, params);
}

export async function unreadCount(userId: number): Promise<number> {
  const r = await qp('SELECT COUNT(*)::int AS c FROM notifications WHERE user_id = $1 AND NOT read', [userId]);
  return r[0]?.c ?? 0;
}

const ORDER_SELECT = `
  SELECT o.*, r.origin_city, r.dest_city, t.depart_date, t.arrive_date, t.flight_number AS trip_flight,
    c.company AS client_company, i.company AS importer_company
  FROM orders o JOIN routes r ON r.id = o.route_id
  LEFT JOIN trips t ON t.id = o.trip_id
  JOIN users c ON c.id = o.client_id
  LEFT JOIN users i ON i.id = o.importer_id`;

export async function ordersWhere(where: string, params: unknown[] = [], limit = 200): Promise<Row[]> {
  return qp(`${ORDER_SELECT} WHERE ${where} ORDER BY o.created_at DESC LIMIT ${limit}`, params);
}

export async function settingsRaw(): Promise<Row[]> {
  return qp('SELECT * FROM settings ORDER BY key');
}
