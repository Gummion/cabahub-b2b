import { isAdmin } from './auth';
import { one, qp, Row } from './db';
import { orderTotals } from './pricing';

export function steps(type: string): string[] {
  const base = ['accepted'];
  if (type === 'buy_advance') base.push('goods_paid', 'purchased');
  if (type === 'buy_paid') base.push('purchased');
  return [...base, 'weighed', 'in_transit', 'arrived', 'ready', 'delivered', 'completed'];
}

/** The next status the importer can move the order to. */
export function nextStatus(o: Row): string | null {
  if (['open', 'cancelled', 'disputed', 'completed', 'delivered'].includes(o.status)) return null;
  const s = steps(o.type);
  const i = s.indexOf(o.status);
  const nxt = s[i + 1];
  if (nxt === 'goods_paid') return null; // set automatically when the payment is confirmed
  return nxt ?? null;
}

export const STEP_HELP: Record<string, string> = {
  purchased: 'Photo du ticket et des articles. Pour un achat avancé, indiquez le montant réellement payé.',
  weighed: 'Photo de la balance avec le poids, colis étiqueté.',
  in_transit: 'Numéro de vol.',
  arrived: 'Vous êtes arrivé avec la marchandise.',
  ready: 'Lieu et créneau de remise proposés au client.',
  delivered: 'Saisissez le code à 4 chiffres que le client vous donne.',
};

export async function loadOrder(id: number): Promise<Row | null> {
  return one(
    `SELECT o.*, r.origin_city, r.origin_country, r.dest_city, t.depart_date, t.arrive_date, t.flight_number AS trip_flight, t.handover_place,
       c.company AS client_company, c.phone AS client_phone, c.email AS client_email, c.activity AS client_activity,
       i.company AS importer_company, i.phone AS importer_phone, i.email AS importer_email, i.payment_info AS importer_payment_info
     FROM orders o JOIN routes r ON r.id = o.route_id LEFT JOIN trips t ON t.id = o.trip_id
     JOIN users c ON c.id = o.client_id LEFT JOIN users i ON i.id = o.importer_id WHERE o.id = $1`,
    [id],
  );
}

export async function canView(u: Row, o: Row): Promise<boolean> {
  if (isAdmin(u)) return true;
  if (u.role === 'client') return o.client_id === u.id;
  if (u.role === 'importer') {
    if (o.importer_id === u.id) return true;
    return o.status === 'open' && !o.importer_id;
  }
  return false;
}

export async function addEvent(orderId: number, status: string | null, note: string | null, actorId: number | null, fileId?: number | null) {
  await qp('INSERT INTO order_events (order_id, status, note, actor_id, file_id) VALUES ($1,$2,$3,$4,$5)', [
    orderId,
    status,
    note,
    actorId,
    fileId ?? null,
  ]);
}

/** Recomputes the totals from frozen prices and syncs payment amounts. */
export async function recalc(orderId: number) {
  const o = await one('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!o) return;
  const t = orderTotals(o);
  await qp('UPDATE orders SET total_client_da=$1, importer_earn_da=$2, cabahub_da=$3, updated_at=now() WHERE id=$4', [
    t.total,
    t.importerEarn,
    t.cabahub,
    orderId,
  ]);
  const pays = await qp('SELECT * FROM payments WHERE order_id = $1', [orderId]);
  const goods = pays.find((p) => p.kind === 'goods');
  if (goods && goods.status !== 'confirmed') {
    await qp('UPDATE payments SET amount_da = $1, updated_at = now() WHERE id = $2', [t.goodsPayment, goods.id]);
  }
  // Le solde déduit l’acompte prévu (ou réellement confirmé) : il ne vaut jamais le total d’un achat avec acompte.
  const goodsPaid = goods ? (goods.status === 'confirmed' ? Number(goods.amount_da) : t.goodsPayment) : 0;
  const final = pays.find((p) => p.kind === 'final');
  if (final && final.status !== 'confirmed') {
    await qp('UPDATE payments SET amount_da = $1, updated_at = now() WHERE id = $2', [t.total - goodsPaid, final.id]);
  }
}

export async function ensurePayments(orderId: number) {
  const o = await one('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!o) return;
  const t = orderTotals(o);
  const has = await qp('SELECT kind FROM payments WHERE order_id = $1', [orderId]);
  const kinds = has.map((h) => h.kind);
  if (o.type === 'buy_advance' && !kinds.includes('goods')) {
    await qp(`INSERT INTO payments (order_id, kind, amount_da) VALUES ($1,'goods',$2)`, [orderId, t.goodsPayment]);
  }
  if (!kinds.includes('final')) {
    await qp(`INSERT INTO payments (order_id, kind, amount_da) VALUES ($1,'final',$2)`, [
      orderId,
      o.type === 'buy_advance' ? t.total - t.goodsPayment : t.total,
    ]);
  }
  await recalc(orderId);
}

export async function tripRemainingKg(tripId: number, excludeOrderId?: number) {
  const r = await one(
    `SELECT t.capacity_kg - COALESCE((SELECT SUM(COALESCE(final_weight_kg, est_weight_kg)) FROM orders
       WHERE trip_id = t.id AND status <> 'cancelled' AND id <> $2),0) AS left_kg FROM trips t WHERE t.id = $1`,
    [tripId, excludeOrderId ?? -1],
  );
  return Number(r?.left_kg ?? 0);
}
