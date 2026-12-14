import Link from 'next/link';
import { updateHelpRequest } from '@/app/actions/help';
import { DecisionButton } from '@/components/DecisionButton';
import { Empty, Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';
import { HELP_KINDS, HELP_STATUS } from '@/lib/selfbuy';

export const metadata = { title: 'Demandes d’aide' };

export default async function HelpRequests({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const rows = await qp(
    `SELECT h.*, o.number, o.type, o.status AS order_status, u.full_name, u.company, u.phone, p.title AS product
     FROM help_requests h LEFT JOIN orders o ON o.id = h.order_id LEFT JOIN users u ON u.id = h.user_id LEFT JOIN products p ON p.id = h.product_id
     ORDER BY CASE h.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, h.created_at DESC LIMIT 200`,
  );
  return (
    <>
      <PageHeader title="Demandes d’aide des acheteurs" subtitle="Négociation, vérification de facture, traduction, paiement, passage à « CabaHub achète pour moi ». Votre réponse est envoyée dans la messagerie de la commande." />
      <Flash sp={sp} />
      {rows.length === 0 ? <Empty title="Aucune demande d’aide" /> : (
        <div className="space-y-3">
          {rows.map((h) => (
            <form key={h.id} action={updateHelpRequest} className={`card p-4 ${h.status === 'new' ? 'ring-2 ring-amber-300' : ''}`}>
              <input type="hidden" name="id" value={h.id} />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{HELP_KINDS[h.kind]?.label ?? h.kind}</div>
                  <div className="text-sm text-ink-soft">
                    {h.order_id ? <Link href={`/commandes/${h.order_id}`} className="link">{h.number}</Link> : '—'} · {h.full_name || h.company} {h.phone && <a className="link" href={`https://wa.me/${String(h.phone).replace('+', '')}`} target="_blank" rel="noopener noreferrer">{h.phone}</a>} · {h.product ?? ''} · {dt(h.created_at)}
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${h.status === 'done' ? 'bg-emerald-100 text-emerald-800' : h.status === 'in_progress' ? 'bg-brand-100 text-brand-800' : 'bg-amber-100 text-amber-800'}`}>{HELP_STATUS[h.status]}</span>
              </div>
              {h.details && <p className="mt-2 text-sm">« {h.details} »</p>}
              {h.admin_note && <p className="mt-1 text-sm text-ink-soft">Réponse : {h.admin_note}</p>}
              {h.status !== 'done' && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input name="admin_note" className="input max-w-xl flex-1" placeholder="Réponse au client (envoyée dans la messagerie de la commande)" />
                  {h.status === 'new' && <DecisionButton value="in_progress" className="btn-secondary btn-sm">Je m’en occupe</DecisionButton>}
                  <DecisionButton value="done" className="btn-primary btn-sm">Marquer traitée</DecisionButton>
                  {['basculer', 'paiement'].includes(h.kind) && h.type === 'buy_paid' && <Link href={`/commandes/${h.order_id}`} className="btn-ghost btn-sm">Convertir la commande →</Link>}
                </div>
              )}
            </form>
          ))}
        </div>
      )}
    </>
  );
}
