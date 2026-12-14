import Link from 'next/link';
import { updateProductRequest } from '@/app/actions/catalog';
import { Badge, Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';
import { SITE_URL, waLink } from '@/lib/site';

export const metadata = { title: 'Demandes par lien' };
const ST: Record<string, [string, string]> = { new: ['Nouvelle', 'amber'], in_progress: ['En cours', 'blue'], quoted: ['Produit créé', 'green'], refused: ['Refusée', 'red'] };

export default async function ProductRequests({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const rows = await qp(
    `SELECT r.*, p.slug, p.status AS product_status FROM product_requests r LEFT JOIN products p ON p.id = r.product_id
     ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, r.created_at DESC LIMIT 200`,
  );
  return (
    <>
      <PageHeader title="Demandes de produits par lien" subtitle="Les clients envoient un lien ou une photo. Vous vérifiez le fournisseur, créez le produit avec son prix tout compris, puis vous les prévenez sur WhatsApp." />
      <Flash sp={sp} />
      {rows.length === 0 && <div className="card p-8 text-center muted">Aucune demande pour l’instant.</div>}
      <div className="grid gap-3">
        {rows.map((r) => {
          const msg = r.slug
            ? `Bonjour ${r.name}, ici CabaHub. Votre produit est disponible avec son prix tout compris livré en Algérie : ${SITE_URL}/produits/${r.slug}`
            : `Bonjour ${r.name}, ici CabaHub. Nous avons bien reçu votre demande « ${r.title ?? r.url} ». Nous vérifions le fournisseur et revenons vers vous avec le prix tout compris.`;
          const wa = waLink(r.phone, msg);
          return (
            <div key={r.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><b>{r.title || 'Produit par lien'}</b><Badge tone={ST[r.status][1]}>{ST[r.status][0]}</Badge></div>
                  {r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="link block truncate text-sm">{r.url}</a>}
                  <div className="text-sm text-ink-soft">{r.name} · {r.phone} · {r.wilaya ?? '-'} · {dt(r.created_at)}</div>
                  <div className="text-sm">{[r.quantity && `Quantité : ${r.quantity}`, r.budget && `Budget : ${r.budget}`, r.notes].filter(Boolean).join(' · ')}</div>
                  {r.file_id && <a href={`/api/files/${r.file_id}`} target="_blank" className="link text-sm">Photo jointe</a>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#25D366] px-3 py-1.5 text-sm font-semibold text-white">WhatsApp</a>}
                  {r.slug ? (
                    <Link href={`/produits/${r.slug}`} target="_blank" className="btn-secondary btn-sm">Voir le produit</Link>
                  ) : (
                    <Link href={`/admin/produits/nouveau?demande=${r.id}`} className="btn-primary btn-sm">Créer le produit</Link>
                  )}
                  {r.status === 'new' && (
                    <form action={updateProductRequest}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="in_progress" /><button className="btn-secondary btn-sm">Je m’en occupe</button></form>
                  )}
                  {!['refused', 'quoted'].includes(r.status) && (
                    <form action={updateProductRequest}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="refused" /><button className="btn-ghost btn-sm">Refuser</button></form>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
