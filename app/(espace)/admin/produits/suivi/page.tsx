import Link from 'next/link';
import { Empty, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';
import { PLATFORMS, platformOfUrl } from '@/lib/catalog-shared';

export const metadata = { title: 'Suivi des prix' };

const AGE_DAYS = 14;

/** Produits à revérifier : les sites des fournisseurs bloquent la lecture automatique, la vérification passe par le bouton d’import. */
export default async function PriceWatch() {
  await requireAdmin();
  const rows = await qp(
    `SELECT p.id, p.title, p.status, p.source_url, p.unit_price, p.price_max, p.price_currency, p.price_checked_at, p.created_at,
       (SELECT h.created_at FROM product_price_history h WHERE h.product_id = p.id AND h.changed ORDER BY h.created_at DESC LIMIT 1) AS last_change,
       (SELECT h.note FROM product_price_history h WHERE h.product_id = p.id AND h.changed ORDER BY h.created_at DESC LIMIT 1) AS last_note,
       (SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.status NOT IN ('cancelled','completed'))::int AS open_orders
     FROM products p WHERE p.status <> 'archived' AND p.source_url IS NOT NULL
     ORDER BY p.price_checked_at NULLS FIRST, p.status = 'published' DESC`,
  );
  const now = Date.now();
  const age = (v: unknown) => (v ? Math.floor((now - new Date(String(v)).getTime()) / 86400000) : null);
  const late = rows.filter((r) => { const a = age(r.price_checked_at); return a == null || a >= AGE_DAYS; }).length;
  return (
    <>
      <PageHeader
        title="Suivi des prix fournisseurs"
        subtitle={`${late} produit(s) à revérifier (jamais vérifiés ou vérifiés il y a plus de ${AGE_DAYS} jours). Ouvrez la fiche d’origine puis cliquez sur votre bouton « Importer dans CabaHub » : la fiche CabaHub s’ouvre avec les écarts de prix.`}
      />
      {rows.length === 0 ? (
        <Empty title="Aucun produit importé avec un lien d’origine" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Produit</th><th>Prix actuel</th><th>Dernière vérification</th><th>Dernier changement</th><th>Commandes en cours</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const a = age(r.price_checked_at);
                const tone = a == null || a >= AGE_DAYS ? 'text-amber-700 font-semibold' : 'text-emerald-700';
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/produits/${r.id}`} className="link font-medium">{r.title}</Link>
                      <div className="text-xs text-ink-soft">{PLATFORMS[platformOfUrl(r.source_url)] ?? 'Autre site'} · {r.status === 'published' ? 'publié' : r.status === 'draft' ? 'brouillon' : r.status}</div>
                    </td>
                    <td className="whitespace-nowrap font-semibold">{Number(r.unit_price)}{r.price_max != null ? ` – ${Number(r.price_max)}` : ''} {r.price_currency}</td>
                    <td className={`whitespace-nowrap text-sm ${tone}`}>{r.price_checked_at ? `${dt(r.price_checked_at)} (${a} j)` : 'Jamais'}</td>
                    <td className="text-xs">{r.last_change ? <>{dt(r.last_change)}<div className="text-ink-soft">{r.last_note}</div></> : '—'}</td>
                    <td className="text-center">{r.open_orders || '—'}</td>
                    <td className="whitespace-nowrap">
                      <a href={r.source_url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">Vérifier sur le site</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
