import Link from 'next/link';
import { OrdersTable } from '@/components/OrdersTable';
import { Empty, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { ordersWhere } from '@/lib/queries';

export const metadata = { title: 'Mes commandes' };

export default async function ClientOrders() {
  const u = await requireUser(['client']);
  const orders = await ordersWhere('o.client_id = $1', [u.id]);
  return (
    <>
      <PageHeader title="Mes commandes" action={<Link href="/client/commandes/nouvelle" className="btn-primary">Nouvelle commande</Link>} />
      {orders.length === 0 ? <Empty title="Aucune commande" /> : <OrdersTable rows={orders} />}
    </>
  );
}
