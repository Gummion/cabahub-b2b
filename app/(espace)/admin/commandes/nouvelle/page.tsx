import Link from 'next/link';
import { createOrder } from '@/app/actions/orders';
import { OrderForm } from '@/components/OrderForm';
import { Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { orderFormData } from '@/lib/orderFormData';

export const metadata = { title: 'Commande assistée' };

export default async function AdminNewOrder({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const clients = await qp(`SELECT id, company, phone FROM users WHERE role = 'client' AND status = 'active' ORDER BY company`);
  const data = await orderFormData(null);
  return (
    <>
      <PageHeader
        title="Commande assistée"
        subtitle="Saisissez une commande reçue par téléphone ou WhatsApp. Le client est prévenu et la voit dans son espace."
        action={<Link href="/admin/utilisateurs?nouveau=client" className="btn-secondary btn-sm">Créer un compte client</Link>}
      />
      <Flash sp={sp} />
      <OrderForm
        action={createOrder}
        routes={data.routes}
        trips={data.trips}
        initialTrip={sp.voyage ? Number(sp.voyage) : undefined}
        clients={clients.map((c) => ({ id: c.id, label: `${c.company} · ${c.phone ?? ''}` }))}
        formPath="/admin/commandes/nouvelle"
      />
    </>
  );
}
