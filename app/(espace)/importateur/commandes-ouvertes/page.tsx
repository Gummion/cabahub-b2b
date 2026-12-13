import Link from 'next/link';
import { Badge, Empty, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, da, kg, n, ORDER_TYPES } from '@/lib/format';
import { orderTotals } from '@/lib/pricing';

export const metadata = { title: 'Commandes ouvertes' };

export default async function OpenOrders() {
  const u = await requireUser(['importer']);
  const rows = await qp(
    `SELECT o.*, r.origin_city, r.dest_city,
       (SELECT COUNT(*) FROM order_items WHERE order_id = o.id)::int AS lines,
       (o.route_id IN (SELECT route_id FROM trips WHERE importer_id = $1 AND status IN ('published','full'))) AS on_my_route
     FROM orders o JOIN routes r ON r.id = o.route_id
     WHERE o.status = 'open' AND o.importer_id IS NULL ORDER BY on_my_route DESC, o.created_at`,
    [u.id],
  );
  return (
    <>
      <PageHeader title="Commandes ouvertes" subtitle="Des clients attendent un importateur. Acceptez au prix de la grille, sans négociation." />
      {rows.length === 0 ? (
        <Empty title="Aucune commande ouverte pour le moment" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((o) => {
            const t = orderTotals(o);
            return (
              <div key={o.id} className="card p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold">{o.origin_city} → {o.dest_city}</div>
                    <div className="muted">{o.number} · {d(o.created_at)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-700">{da(t.importerEarn)}</div>
                    <div className="text-xs text-ink-soft">vos gains nets</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone="blue">{ORDER_TYPES[o.type]}</Badge>
                  <Badge>{kg(o.est_weight_kg)}</Badge>
                  <Badge>{o.lines} ligne(s)</Badge>
                  {o.type === 'buy_advance' && <Badge tone="violet">Achats {n(o.goods_est_foreign, 2)} {o.currency}</Badge>}
                  {o.on_my_route ? <Badge tone="green">Sur votre trajet</Badge> : <Badge tone="gray">Pas de voyage publié sur ce trajet</Badge>}
                </div>
                <Link href={`/commandes/${o.id}`} className="btn-primary mt-4 w-full">Voir et accepter</Link>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
