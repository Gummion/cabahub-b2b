import { DecisionButton } from '@/components/DecisionButton';
import Link from 'next/link';
import { decidePriceRequest } from '@/app/actions/admin';
import { Empty, Flash, PageHeader, StatusBadge } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, n, PRICE_FIELDS, REQ_STATUS } from '@/lib/format';

export const metadata = { title: 'Demandes de prix' };

export default async function PriceRequests({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const rows = await qp(
    `SELECT pr.*, r.origin_city, r.dest_city, u.company,
       (SELECT COUNT(*) FROM price_requests p2 WHERE p2.route_id = pr.route_id AND p2.status IN ('accepted','counter_accepted'))::int AS accepted_on_route
     FROM price_requests pr JOIN routes r ON r.id = pr.route_id JOIN users u ON u.id = pr.importer_id
     ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.created_at DESC`,
  );
  return (
    <>
      <PageHeader title="Demandes de changement de prix" subtitle="Réponse attendue sous 48 h. Sans réponse, le prix de la grille s’applique." />
      <Flash sp={sp} />
      {rows.length === 0 ? <Empty title="Aucune demande" /> : (
        <div className="space-y-4">
          {rows.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{r.origin_city} → {r.dest_city} · {PRICE_FIELDS[r.field]}</div>
                  <div className="muted"><Link className="link" href={`/admin/utilisateurs/${r.importer_id}`}>{r.company}</Link> · {d(r.created_at)} · {r.scope === 'route' ? 'révision de la grille' : 'pour lui seulement'}</div>
                </div>
                <StatusBadge map={REQ_STATUS} value={r.status} />
              </div>
              <div className="mt-3 text-lg">{n(r.current_value, 2)} → <b>{n(r.requested_value, 2)}</b> <span className="text-sm text-ink-soft">({r.reason_category})</span></div>
              {r.justification && <p className="mt-1 text-sm">{r.justification}</p>}
              {r.file_id && <a href={`/api/files/${r.file_id}`} target="_blank" className="link text-sm">Voir le justificatif</a>}
              {r.accepted_on_route >= 2 && <p className="mt-2 text-xs text-amber-700">{r.accepted_on_route} demandes déjà acceptées sur ce trajet : pensez à revoir la grille.</p>}
              {r.status === 'pending' && (
                <form action={decidePriceRequest} className="mt-4 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input name="note" placeholder="Message à l’importateur" className="input max-w-xs" />
                  <DecisionButton value="accept" className="btn-primary btn-sm">Accepter</DecisionButton>
                  <input name="counter_value" placeholder="Contre-proposition" className="input max-w-[150px]" />
                  <DecisionButton value="counter" className="btn-secondary btn-sm">Contre-proposer</DecisionButton>
                  <DecisionButton value="refuse" className="btn-danger btn-sm">Refuser</DecisionButton>
                </form>
              )}
              {r.admin_note && r.status !== 'pending' && <p className="mt-2 text-sm text-ink-soft">Réponse : {r.admin_note}</p>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
