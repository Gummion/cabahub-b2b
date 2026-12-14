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
  const sup = p.supplier_id ? await one('SELECT id, name, validated FROM suppliers WHERE id = $1', [p.supplier_id]) : null;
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
            <Link href={`/produits/${p.slug}`} target="_blank" className="btn-primary">{p.status === 'published' ? 'Voir la page client' : 'Aperçu de la page client'}</Link>
          </div>
        }
      />
      <Flash sp={sp} />
      {sup && !sup.validated && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200">
          <span>
            <b>Fournisseur F-{String(sup.id).padStart(3, '0')} à valider.</b> {p.publish_on_validation ? 'Ce produit sera publié automatiquement dès la validation de sa fiche.' : 'Validez sa fiche pour pouvoir publier ce produit.'}
          </span>
          <Link href={`/admin/fournisseurs/${sup.id}`} className="btn-primary btn-sm">Vérifier et valider la fiche</Link>
        </div>
      )}
      {p.status !== 'published' && <p className="mb-4 text-sm text-ink-soft">Brouillon : seul un administrateur voit la page client (avec un bandeau « Aperçu »).</p>}
      <ProductForm saveAction={saveProduct} fetchInfo={fetchProductInfo} p={p} {...data} />
    </>
  );
}
