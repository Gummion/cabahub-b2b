import Link from 'next/link';
import { OrdersTable } from '@/components/OrdersTable';
import { Alert, Empty, Flash, PageHeader, Stat } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { da } from '@/lib/format';
import { getSettings, importerBalance } from '@/lib/pricing';
import { ordersWhere } from '@/lib/queries';

export const metadata = { title: 'Tableau de bord' };

export default async function ImporterHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser(['importer']);
  const s = await getSettings();
  const [bal, orders, stats] = await Promise.all([
    importerBalance(u.id, s.settlement_days),
    ordersWhere(`o.importer_id = $1 AND o.status NOT IN ('completed','cancelled')`, [u.id], 10),
    qp(
      `SELECT
        (SELECT COUNT(*) FROM orders WHERE importer_id = $1 AND status = 'open')::int AS to_accept,
        (SELECT COUNT(*) FROM orders o WHERE o.status = 'open' AND o.importer_id IS NULL AND o.route_id IN (SELECT route_id FROM trips WHERE importer_id = $1 AND status IN ('published','full')))::int AS open_on_routes,
        (SELECT COUNT(*) FROM trips WHERE importer_id = $1 AND status IN ('pending','published','full','in_transit'))::int AS trips,
        (SELECT COALESCE(SUM(importer_earn_da),0) FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed')) AS earned`,
      [u.id],
    ),
  ]);
  const st = stats[0];
  return (
    <>
      <PageHeader
        title={`Bonjour, ${u.company}`}
        subtitle="Vos voyages, vos commandes et vos gains."
        action={<Link href="/importateur/voyages/nouveau" className="btn-primary">Publier un voyage</Link>}
      />
      <Flash sp={sp} />
      {!u.verified && (
        <div className="mb-4"><Alert tone="amber">Votre identité n’est pas encore vérifiée : vos voyages seront publiés après validation par CabaHub. Ajoutez votre carte d’identité dans <Link href="/profil" className="underline">votre profil</Link>.</Alert></div>
      )}
      {bal.overdue > 0 && (
        <div className="mb-4"><Alert tone="red">Votre solde CabaHub de {da(bal.overdue)} est en retard. Vous ne pouvez plus publier de voyage ni accepter de commande tant qu’il n’est pas réglé. <Link href="/importateur/solde" className="underline">Régler</Link></Alert></div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Commandes à accepter" value={st.to_accept} href="/importateur/commandes" />
        <Stat label="Commandes ouvertes sur vos trajets" value={st.open_on_routes} href="/importateur/commandes-ouvertes" />
        <Stat label="Gains nets (commandes remises)" value={da(st.earned)} />
        <Stat label="Solde dû à CabaHub" value={da(bal.balance)} hint={bal.pending ? `${da(bal.pending)} en validation` : undefined} href="/importateur/solde" />
      </div>
      <h2 className="h2 mb-3">Commandes en cours</h2>
      {orders.length === 0 ? (
        <Empty title="Aucune commande en cours">Publiez un voyage pour recevoir des commandes, ou prenez une commande ouverte.</Empty>
      ) : (
        <OrdersTable rows={orders} money="importer" />
      )}
    </>
  );
}
