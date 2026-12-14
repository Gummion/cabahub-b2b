import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductForm } from '@/components/ProductForm';
import { duplicateProduct, fetchProductInfo, saveProduct } from '@/app/actions/catalog';
import { Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { productFormData } from '@/lib/productAdmin';

export const metadata = { title: 'Produit' };

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const p = await one('SELECT * FROM products WHERE id = $1', [Number(id) || 0]);
  if (!p) notFound();
  const [data, orders] = await Promise.all([
    productFormData(),
    qp(`SELECT id, number, status FROM orders WHERE product_id = $1 ORDER BY created_at DESC LIMIT 20`, [p.id]),
  ]);
  return (
    <>
      <PageHeader
        title={p.title}
        subtitle={<>P-{p.id} · {orders.length} commande(s) {orders.slice(0, 5).map((o) => <Link key={o.id} href={`/commandes/${o.id}`} className="link ml-2">{o.number}</Link>)}</>}
        action={
          <div className="flex gap-2">
            <form action={duplicateProduct}><input type="hidden" name="id" value={p.id} /><button className="btn-secondary">Copier pour un autre départ</button></form>
            <Link href={`/produits/${p.slug}`} target="_blank" className="btn-primary">Voir la page client</Link>
          </div>
        }
      />
      <Flash sp={sp} />
      <ProductForm saveAction={saveProduct} fetchInfo={fetchProductInfo} p={p} {...data} />
    </>
  );
}
