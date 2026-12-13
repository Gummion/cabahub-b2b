import { PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';

export const metadata = { title: 'Journal' };

export default async function Journal({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const params: unknown[] = [];
  let where = 'TRUE';
  if (sp.q) {
    params.push('%' + sp.q + '%');
    where = `(a.action ILIKE $1 OR u.company ILIKE $1 OR a.details::text ILIKE $1)`;
  }
  const rows = await qp(
    `SELECT a.*, u.company, u.role FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id WHERE ${where} ORDER BY a.created_at DESC LIMIT 500`,
    params,
  );
  return (
    <>
      <PageHeader title="Journal" subtitle="Toutes les actions de tout le monde, avec la date et l’auteur. Rien ne peut y être effacé." />
      <form className="mb-4 flex gap-2"><input name="q" defaultValue={sp.q ?? ''} placeholder="Rechercher…" className="input max-w-sm" /><button className="btn-secondary">Rechercher</button></form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Date</th><th>Auteur</th><th>Action</th><th>Objet</th><th>Détails</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs">{dt(r.created_at)}</td>
                <td className="text-xs">{r.company ?? 'Système'}<div className="text-ink-soft">{r.role}</div></td>
                <td className="text-sm">{r.action.replace(/_/g, ' ')}</td>
                <td className="text-xs">{r.entity ? `${r.entity} #${r.entity_id ?? ''}` : ''}</td>
                <td className="max-w-md truncate text-xs text-ink-soft" title={r.details ? JSON.stringify(r.details) : ''}>{r.details ? JSON.stringify(r.details) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
