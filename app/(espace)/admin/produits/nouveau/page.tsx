import { ProductForm } from '@/components/ProductForm';
import { fetchProductInfo, saveProduct } from '@/app/actions/catalog';
import { Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { redirect } from 'next/navigation';
import { productFormData } from '@/lib/productAdmin';

export const metadata = { title: 'Nouveau produit' };

export default async function NewProduct({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  // Réimport d’un produit déjà au catalogue (même lien d’origine) : on ouvre sa fiche pour comparer les prix (le #import suit la redirection).
  if (sp.source) {
    const src = sp.source.split('?')[0].replace(/\/+$/, '');
    const ex = await one(
      `SELECT id FROM products WHERE rtrim(split_part(source_url, '?', 1), '/') = $1 AND status <> 'archived' ORDER BY (status = 'published') DESC, updated_at DESC LIMIT 1`,
      [src],
    );
    if (ex) redirect(`/admin/produits/${ex.id}?reimport=1`);
  }
  const data = await productFormData();
  const req = sp.demande ? await one('SELECT id, url, title FROM product_requests WHERE id = $1', [Number(sp.demande) || 0]) : null;
  return (
    <>
      <PageHeader title="Nouveau produit" subtitle="Collez le lien, vérifiez les informations, choisissez le fournisseur et le départ : le prix tout compris se calcule seul." />
      <Flash sp={sp} />
      <ProductForm
        saveAction={saveProduct}
        fetchInfo={fetchProductInfo}
        p={null}
        {...data}
        prefill={{ url: req?.url ?? undefined, title: req?.title ?? undefined, supplierId: Number(sp.fournisseur) || undefined, requestId: req?.id }}
      />
    </>
  );
}
