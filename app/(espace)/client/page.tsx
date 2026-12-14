import Link from 'next/link';
import { OrdersTable } from '@/components/OrdersTable';
import { Empty, Flash, PageHeader, Stat } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { da } from '@/lib/format';
import { ordersWhere } from '@/lib/queries';

export const metadata = { title: 'Tableau de bord' };

export default async function ClientHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser(['client']);
  const orders = await ordersWhere('o.client_id = $1', [u.id], 8);
  const s = (
    await qp(
      `SELECT
        COUNT(*) FILTER (WHERE status NOT IN ('completed','cancelled'))::int AS active,
        COUNT(*) FILTER (WHERE approval_needed IS NOT NULL)::int AS approvals,
        (SELECT COUNT(*) FROM payments p JOIN orders o2 ON o2.id = p.order_id WHERE o2.client_id = $1 AND p.status = 'due'
           AND ((p.kind = 'goods' AND o2.status = 'accepted') OR (p.kind = 'final' AND o2.status IN ('ready','delivered'))))::int AS to_pay,
        COALESCE(SUM(total_client_da) FILTER (WHERE status = 'completed'),0) AS spent
       FROM orders WHERE client_id = $1`,
      [u.id],
    )
  )[0];
  return (
    <>
      <PageHeader
        title={`Bonjour, ${u.company}`}
        subtitle="Suivez vos commandes et vos paiements."
        action={<Link href="/client/commandes/nouvelle" className="btn-primary">Nouvelle commande</Link>}
      />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Commandes en cours" value={s.active} href="/client/commandes" />
        <Stat label="Accords à donner" value={s.approvals} hint="Poids ou prix modifiés" />
        <Stat label="Paiements à faire" value={s.to_pay} />
        <Stat label="Commandes terminées" value={da(s.spent)} hint="montant total" />
      </div>
      {orders.length === 0 ? (
        <Empty title="Pas encore de commande">
          Choisissez un voyage ou publiez une commande ouverte.{' '}
          <Link href="/client/commandes/nouvelle" className="link">Commander maintenant</Link>
        </Empty>
      ) : (
        <>
          <h2 className="h2 mb-3">Dernières commandes</h2>
          <OrdersTable rows={orders} />
        </>
      )}
    </>
  );
}
