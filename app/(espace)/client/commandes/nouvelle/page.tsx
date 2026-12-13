import { redirect } from 'next/navigation';
import { createOrder } from '@/app/actions/orders';
import { OrderForm } from '@/components/OrderForm';
import { Flash, PageHeader } from '@/components/ui';
import { isAdmin, requireUser } from '@/lib/auth';
import { orderFormData } from '@/lib/orderFormData';

export const metadata = { title: 'Nouvelle commande' };

export default async function NewOrder({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser();
  if (isAdmin(u)) redirect('/admin/commandes/nouvelle' + (sp.voyage ? `?voyage=${sp.voyage}` : ''));
  if (u.role !== 'client') redirect('/espace');
  const data = await orderFormData(u.id);
  return (
    <>
      <PageHeader title="Nouvelle commande" subtitle="Le prix est calculé en direct et figé au moment où vous envoyez la commande." />
      <Flash sp={sp} />
      <OrderForm
        action={createOrder}
        routes={data.routes}
        trips={data.trips}
        initialRoute={sp.trajet ? Number(sp.trajet) : undefined}
        initialTrip={sp.voyage ? Number(sp.voyage) : undefined}
        formPath="/client/commandes/nouvelle"
      />
    </>
  );
}
