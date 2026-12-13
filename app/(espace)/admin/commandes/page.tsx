import Link from 'next/link';
import { OrdersTable } from '@/components/OrdersTable';
import { Empty, Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { ORDER_STATUS } from '@/lib/format';
import { ordersWhere } from '@/lib/queries';

export const metadata = { title: 'Commandes' };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const where: string[] = ['TRUE'];
  const params: unknown[] = [];
  if (sp.statut && ORDER_STATUS[sp.statut]) {
    params.push(sp.statut);
    where.push(`o.status = $${params.length}`);
  }
  if (sp.q) {
    params.push('%' + sp.q + '%');
    where.push(`(o.number ILIKE $${params.length} OR c.company ILIKE $${params.length} OR i.company ILIKE $${params.length} OR c.phone ILIKE $${params.length})`);
  }
  const orders = await ordersWhere(where.join(' AND '), params, 300);
  return (
    <>
      <PageHeader title="Commandes" action={<Link href="/admin/commandes/nouvelle" className="btn-primary">Créer pour un client</Link>} />
      <Flash sp={sp} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ''} placeholder="N°, société, téléphone…" className="input max-w-xs" />
        <select name="statut" defaultValue={sp.statut ?? ''} className="input max-w-xs">
          <option value="">Tous les statuts</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button className="btn-secondary">Filtrer</button>
      </form>
      {orders.length === 0 ? <Empty title="Aucune commande" /> : <OrdersTable rows={orders} show="admin" money="admin" />}
    </>
  );
}
