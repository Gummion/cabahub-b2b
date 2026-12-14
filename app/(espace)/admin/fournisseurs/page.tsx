import Link from 'next/link';
import { Badge, Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { PLATFORMS, TRUST } from '@/lib/catalog';
import { qp } from '@/lib/db';

export const metadata = { title: 'Fournisseurs' };

export default async function Suppliers({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const rows = await qp(
    `SELECT s.*,
       (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id AND p.status = 'published')::int AS products,
       (SELECT COUNT(*) FROM orders o WHERE o.supplier_id = s.id AND o.status IN ('delivered','completed'))::int AS delivered,
       (SELECT ROUND(AVG((quality + reliability + communication) / 3.0)::numeric, 1) FROM supplier_ratings r WHERE r.supplier_id = s.id) AS rating
     FROM suppliers s ORDER BY s.validated, CASE s.trust_level WHEN 'partenaire' THEN 0 WHEN 'verifie' THEN 1 WHEN 'nouveau' THEN 2 ELSE 3 END, s.name`,
  );
  return (
    <>
      <PageHeader
        title="Fournisseurs"
        subtitle="Les fournisseurs que CabaHub évalue et recommande. Leur niveau de confiance s’affiche sur chaque produit."
        action={<Link href="/admin/fournisseurs/nouveau" className="btn-primary">Ajouter un fournisseur</Link>}
      />
      <Flash sp={sp} />
      {rows.length === 0 ? (
        <div className="card p-8 text-center muted">Aucun fournisseur. Ajoutez ceux avec qui vous avez échangé (Markin, Mia, Jack Liu…).</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Fournisseur</th><th>Confiance</th><th>Paiement</th><th>Hôtel</th><th>Produits</th><th>Livrées</th><th>Note</th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/admin/fournisseurs/${s.id}`} className="font-semibold hover:text-brand-600">F-{String(s.id).padStart(3, '0')} · {s.name}</Link><div className="text-xs text-ink-soft">{PLATFORMS[s.platform] ?? s.platform} · {s.city ?? s.country}</div></td>
                  <td>{s.validated ? <Badge tone={TRUST[s.trust_level].tone}>{TRUST[s.trust_level].short}</Badge> : <Badge tone="amber">À valider</Badge>}</td>
                  <td className="text-xs">{(s.payment_methods as string[]).join(', ') || '-'}</td>
                  <td>{s.hotel_delivery ? '✓' : '-'}</td>
                  <td>{s.products}</td>
                  <td>{s.delivered}</td>
                  <td>{s.rating ? `${s.rating} / 5` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
