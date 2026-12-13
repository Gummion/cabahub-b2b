import { DecisionButton } from '@/components/DecisionButton';
import Link from 'next/link';
import { decideContact } from '@/app/actions/admin';
import { Empty, Flash, PageHeader, StatusBadge } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt, REQ_STATUS } from '@/lib/format';

export const metadata = { title: 'Partage de contacts' };

export default async function Contacts({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const rows = await qp(
    `SELECT cr.*, o.number, o.status AS order_status, u.company, u.role FROM contact_requests cr
     JOIN orders o ON o.id = cr.order_id JOIN users u ON u.id = cr.requested_by
     ORDER BY CASE WHEN cr.status = 'pending' THEN 0 ELSE 1 END, cr.created_at DESC LIMIT 200`,
  );
  return (
    <>
      <PageHeader title="Partage de coordonnées" subtitle="Client et importateur ne voient les coordonnées de l’autre qu’avec votre accord." />
      <Flash sp={sp} />
      {rows.length === 0 ? <Empty title="Aucune demande" /> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Commande</th><th>Demandé par</th><th>Motif</th><th>Date</th><th>Décision</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/commandes/${r.order_id}`} className="link">{r.number}</Link></td>
                  <td>{r.company} <span className="text-xs text-ink-soft">({r.role === 'importer' ? 'importateur' : 'client'})</span></td>
                  <td className="text-sm">{r.reason ?? '—'}</td>
                  <td className="text-xs">{dt(r.created_at)}</td>
                  <td>
                    {r.status === 'pending' ? (
                      <form action={decideContact} className="flex gap-2">
                        <input type="hidden" name="id" value={r.id} />
                        <DecisionButton value="approve" className="btn-primary btn-sm">Autoriser</DecisionButton>
                        <DecisionButton value="reject" className="btn-secondary btn-sm">Refuser</DecisionButton>
                      </form>
                    ) : <StatusBadge map={REQ_STATUS} value={r.status} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
