import { notFound } from 'next/navigation';
import { PublicHeader } from '@/components/brand';
import { HelpBox } from '@/components/HelpBox';
import { Flash } from '@/components/ui';
import { Badge, StatusBadge } from '@/components/ui';
import { getUser } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, dt, ORDER_STATUS, ORDER_TYPES } from '@/lib/format';
import { steps } from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Suivi de commande', robots: { index: false } };

export default async function Suivi({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const o = await one(
    `SELECT o.id, o.number, o.status, o.type, o.created_at, o.product_id, r.origin_city, r.dest_city, t.depart_date, t.arrive_date, t.flight_number
     FROM orders o JOIN routes r ON r.id = o.route_id LEFT JOIN trips t ON t.id = o.trip_id WHERE o.public_token = $1`,
    [token],
  );
  if (!o) notFound();
  const [user, events] = await Promise.all([
    getUser(),
    qp('SELECT status, created_at FROM order_events WHERE order_id = $1 AND status IS NOT NULL ORDER BY created_at', [o.id]),
  ]);
  const flow = steps(o.type);
  const cur = flow.indexOf(o.status);
  return (
    <>
      <PublicHeader loggedIn={!!user} />
      <main className="mx-auto max-w-xl px-4 py-10">
        <Flash sp={sp} />
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Suivi CabaHub</div>
              <h1 className="h1">{o.number}</h1>
            </div>
            <StatusBadge map={ORDER_STATUS} value={o.status} />
          </div>
          <p className="muted mt-2">
            {o.origin_city} → {o.dest_city} · {ORDER_TYPES[o.type]}
            {o.depart_date && <> · départ {d(o.depart_date)}, arrivée prévue {d(o.arrive_date)}</>}
            {o.flight_number && <> · vol {o.flight_number}</>}
          </p>
          {o.status === 'cancelled' && (
            <div role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200">
              <b>Commande annulée.</b> N’effectuez plus aucun paiement, ni à l’importateur ni au fournisseur. Si vous aviez déjà payé, CabaHub vous contacte pour le traitement.
            </div>
          )}
          <ol className="mt-6 space-y-3">
            {flow.map((s, i) => {
              const ev = events.filter((e) => e.status === s).at(-1);
              const done = !!ev || (cur >= 0 && i <= cur);
              return (
                <li key={s} className="flex items-center gap-3">
                  <span className={`h-3 w-3 rounded-full ${done ? 'bg-brand-600' : 'bg-slate-300'}`} />
                  <span className={done ? 'font-medium' : 'text-ink-soft'}>{ORDER_STATUS[s]?.label}</span>
                  {ev && <span className="text-xs text-ink-soft">{dt(ev.created_at)}</span>}
                </li>
              );
            })}
          </ol>
          <div className="mt-6 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            <Badge tone="green">Document authentique</Badge> <span className="ml-1">Cette commande existe bien sur CabaHub (créée le {d(o.created_at)}).</span>
          </div>
        </div>
        {o.product_id && !['completed', 'cancelled'].includes(o.status) && (
          <div className="mt-6">
            <HelpBox token={token} back={`/suivi/${token}`} kinds={o.type === 'buy_paid' ? undefined : ['autre', 'traduire']} />
            <p className="mt-2 text-center text-xs text-ink-soft">Connectez-vous à votre espace pour voir les messages et votre kit d’achat.</p>
          </div>
        )}
      </main>
    </>
  );
}
