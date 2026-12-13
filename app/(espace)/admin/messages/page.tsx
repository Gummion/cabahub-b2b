import Link from 'next/link';
import { Badge, Empty, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';

export const metadata = { title: 'Messages surveillés' };

export default async function Messages({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const all = sp.tous === '1';
  const rows = await qp(
    `SELECT m.*, o.number, u.company, u.role, u.contact_violations FROM messages m JOIN orders o ON o.id = m.order_id JOIN users u ON u.id = m.sender_id
     ${all ? '' : 'WHERE m.masked'} ORDER BY m.created_at DESC LIMIT 300`,
  );
  return (
    <>
      <PageHeader
        title="Messages surveillés"
        subtitle="Toutes les tentatives de partage de coordonnées sont masquées pour les utilisateurs et visibles ici."
        action={<Link href={all ? '/admin/messages' : '/admin/messages?tous=1'} className="btn-secondary btn-sm">{all ? 'Seulement les masqués' : 'Tous les messages'}</Link>}
      />
      {rows.length === 0 ? <Empty title="Rien à signaler" /> : (
        <div className="card divide-y divide-slate-100">
          {rows.map((m) => (
            <div key={m.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                <Link href={`/commandes/${m.order_id}`} className="link">{m.number}</Link> · <Link href={`/admin/utilisateurs/${m.sender_id}`} className="link">{m.company}</Link> ({m.role}) · {dt(m.created_at)}
                {m.masked && <Badge tone="red">masqué</Badge>}
                {m.contact_violations > 1 && <Badge tone="amber">{m.contact_violations} tentatives au total</Badge>}
              </div>
              <div className="mt-1 text-sm">{m.original_body ?? m.body}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
