import Link from 'next/link';
import { Badge, Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { TRUST } from '@/lib/catalog-shared';
import { qp } from '@/lib/db';
import { d, n } from '@/lib/format';

export const metadata = { title: 'Produits' };
const ST: Record<string, [string, string]> = { draft: ['Brouillon', 'gray'], published: ['Publié', 'green'], archived: ['Archivé', 'red'] };

export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const rows = await qp(
    `SELECT p.*, s.name AS supplier_name, s.trust_level, t.depart_date, t.order_deadline, r.origin_city, r.dest_city,
       (SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.status <> 'cancelled')::int AS orders
     FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN trips t ON t.id = p.trip_id LEFT JOIN routes r ON r.id = COALESCE(t.route_id, p.route_id)
     ORDER BY CASE p.status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, p.created_at DESC`,
  );
  return (
    <>
      <PageHeader
        title="Produits"
        subtitle="Votre catalogue : chaque produit est rattaché à un fournisseur évalué et à un départ (importateur + date)."
        action={<Link href="/admin/produits/nouveau" className="btn-primary">Ajouter un produit</Link>}
      />
      <Flash sp={sp} />
      {rows.length === 0 ? (
        <div className="card p-8 text-center muted">Aucun produit. Collez un lien Made-in-China, Alibaba ou 1688 pour créer le premier.</div>
      ) : (
        <div className="grid gap-3">
          {rows.map((p) => (
            <Link key={p.id} href={`/admin/produits/${p.id}`} className="card flex items-center gap-4 p-3 hover:ring-brand-300">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images?.[0] ? <img src={`/api/img/${p.images[0]}`} alt="" className="h-16 w-16 rounded-lg object-cover" /> : <div className="h-16 w-16 rounded-lg bg-slate-100" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><b className="truncate">{p.title}</b><Badge tone={ST[p.status][1]}>{ST[p.status][0]}</Badge>{p.featured && <Badge tone="violet">À la une</Badge>}</div>
                <div className="text-xs text-ink-soft">
                  {n(p.unit_price, 2)} {p.price_currency}/{p.unit_label} · {p.supplier_name ? <>{p.supplier_name} ({TRUST[p.trust_level].short})</> : 'sans fournisseur'} ·{' '}
                  {p.trip_id ? `${p.origin_city} → ${p.dest_city}, départ ${d(p.depart_date)}` : p.origin_city ? `${p.origin_city} → ${p.dest_city}, sans départ fixé` : 'sans trajet'} · {p.orders} commande(s)
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
