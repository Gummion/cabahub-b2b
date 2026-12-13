import { OrdersTable } from '@/components/OrdersTable';
import { Empty, Flash, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { ordersWhere } from '@/lib/queries';

export const metadata = { title: 'Mes commandes' };

export default async function ImpOrders({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser(['importer']);
  const orders = await ordersWhere('o.importer_id = $1', [u.id]);
  return (
    <>
      <PageHeader title="Mes commandes" subtitle="Les commandes qui vous sont proposées ou que vous avez acceptées." />
      <Flash sp={sp} />
      {orders.length === 0 ? <Empty title="Aucune commande" /> : <OrdersTable rows={orders} money="importer" show="importer" />}
    </>
  );
}
