import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductForm } from '@/components/ProductForm';
import { duplicateProduct, fetchProductInfo, saveProduct } from '@/app/actions/catalog';
import { Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { productFormData } from '@/lib/productAdmin';
import { dt } from '@/lib/format';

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
  const history = await qp(`SELECT * FROM product_price_history WHERE product_id = $1 ORDER BY created_at DESC LIMIT 30`, [p.id]);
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
      {p.source_url && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
          <span>
            Prix fournisseur {p.price_checked_at ? <>vérifié le <b>{dt(p.price_checked_at)}</b></> : <b>jamais vérifié</b>}. Pour le revérifier : ouvrez la fiche d’origine et cliquez sur
            votre bouton « Importer dans CabaHub » : cette page s’ouvrira avec les écarts.
          </span>
          <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">Ouvrir la fiche d’origine</a>
        </div>
      )}
      <ProductForm saveAction={saveProduct} fetchInfo={fetchProductInfo} p={p} {...data} />
      {history.length > 0 && (
        <div className="card mt-6 p-5">
          <h3 className="font-semibold">Historique du prix fournisseur</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="table">
              <thead><tr><th>Date</th><th>Prix</th><th>Paliers</th><th>Minimum</th><th>Origine</th><th>Changement</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className={h.changed ? 'bg-amber-50' : ''}>
                    <td className="whitespace-nowrap text-xs">{dt(h.created_at)}</td>
                    <td className="font-semibold">{Number(h.unit_price)}{h.price_max != null ? ` – ${Number(h.price_max)}` : ''} {h.price_currency}</td>
                    <td className="text-xs">{((h.price_tiers ?? []) as { min: number; price: number }[]).map((t) => `${t.min}+ : ${t.price}`).join(' · ') || '—'}</td>
                    <td>{Number(h.moq_units)}</td>
                    <td className="text-xs">{h.source === 'verification' ? 'Vérification sur le site' : h.source === 'import' ? 'Import' : 'Modification'}</td>
                    <td className="text-xs">{h.changed ? <span className="font-semibold text-amber-800">Oui · {h.note}</span> : 'Non'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
