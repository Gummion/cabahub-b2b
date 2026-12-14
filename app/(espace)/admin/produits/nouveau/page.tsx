import { ProductForm } from '@/components/ProductForm';
import { fetchProductInfo, saveProduct } from '@/app/actions/catalog';
import { Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { productFormData } from '@/lib/productAdmin';

export const metadata = { title: 'Nouveau produit' };

export default async function NewProduct({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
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
